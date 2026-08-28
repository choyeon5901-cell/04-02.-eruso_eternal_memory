# app/api/consultation.py
import os, re, uuid, shutil, logging
from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, UploadFile
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session
from pydantic import BaseModel, Field, model_validator
from typing import Optional, List
from datetime import datetime

from app.core.timezone import now_kst

UPLOAD_DIR = os.path.join(os.path.dirname(__file__), "..", "..", "uploads", "consultations")
os.makedirs(UPLOAD_DIR, exist_ok=True)
log = logging.getLogger("eruso.api")

from app.db import get_db
from app.models.consultation import Consultation
from app.models.user import User
from app.services.consultation_flow import (
    apply_member_match,
    bind_consultation_applicant,
    clear_invalid_member_link,
    is_operator_login_id,
    is_operator_user,
    is_real_applicant_member,
    needs_membership,
    process_step_for,
    send_room_opened_alerts,
    send_signup_invite,
)

router = APIRouter(prefix="/api/consultations", tags=["consultations"])
_bearer_opt = HTTPBearer(auto_error=False)
_VIDEO_URL_IN_MSG = re.compile(r"영상\s*URL\s*[:：]\s*(\S+)", re.I)


def _normalize_external_video_url(raw: Optional[str]) -> Optional[str]:
    if not raw:
        return None
    url = str(raw).strip().strip('"').strip("'")
    if not url:
        return None
    lower = url.lower()
    if not (lower.startswith("http://") or lower.startswith("https://")):
        if (
            lower.startswith("www.")
            or lower.startswith("youtu.be/")
            or lower.startswith("youtube.com/")
            or lower.startswith("m.youtube.com/")
        ):
            url = "https://" + url.lstrip("/")
            lower = url.lower()
        else:
            return None
    if not (lower.startswith("http://") or lower.startswith("https://")):
        return None
    if len(url) > 500:
        url = url[:500]
    return url


def _video_url_from_message(message: Optional[str]) -> Optional[str]:
    if not message:
        return None
    m = _VIDEO_URL_IN_MSG.search(str(message))
    if not m:
        return None
    return _normalize_external_video_url(m.group(1))


# -- 스키마 -----------------------------------------------------------
class ConsultationCreate(BaseModel):
    name:               str  = Field(..., max_length=100)
    phone:              Optional[str] = Field(None, max_length=50)   # 선택사항
    email:              Optional[str] = Field(None, max_length=255)
    service_type:       str  = Field(..., max_length=100)
    package_type:       Optional[str] = Field(None, max_length=100)
    memorial_name:      Optional[str] = Field(None, max_length=100)
    description:        Optional[str] = None
    middle_description: Optional[str] = None
    photo_url:          Optional[str] = Field(None, max_length=500)
    video_url:          Optional[str] = Field(None, max_length=500)
    message:            Optional[str] = None
    user_id:            Optional[int] = None

class ConsultationStatusUpdate(BaseModel):
    status:     Optional[str] = None
    admin_note: Optional[str] = None
    room_id:    Optional[int] = None   # 추모관 생성 완료 시 알림용
    room_title: Optional[str] = None  # 추모관 이름 알림용

class ConsultationOut(BaseModel):
    id:                 int
    user_id:            Optional[int]
    user_login_id:      Optional[str]
    name:               str
    phone:              Optional[str]
    email:              Optional[str]
    service_type:       str
    package_type:       Optional[str]
    memorial_name:      Optional[str]
    description:        Optional[str]
    middle_description: Optional[str]
    photo_url:          Optional[str]
    video_url:          Optional[str]
    message:            Optional[str]
    status:             str
    admin_note:         Optional[str]
    is_member:          bool = False
    process_step:       Optional[str] = None  # skip | invite | approve | open | done
    created_at:         datetime
    updated_at:         datetime

    @model_validator(mode="after")
    def _hide_operator_member(self):
        if is_operator_login_id(self.user_login_id) or not self.user_id or not self.user_login_id:
            self.user_id = None
            self.user_login_id = None
            self.is_member = False
        else:
            self.is_member = True
        if not needs_membership(self.service_type):
            self.process_step = "skip"
        elif not self.is_member:
            self.process_step = "invite"
        elif self.status == "done":
            self.process_step = "done"
        elif self.status == "approved":
            self.process_step = "open"
        else:
            self.process_step = "approve"
        return self

    class Config:
        from_attributes = True

class ConsultationListOut(BaseModel):
    items: List[ConsultationOut]
    total: int
    page:  int
    pages: int


# -- 내 상담 조회: 휴대폰 조회 금지 — 로그인 회원(user_id)만 -----------------
class MyConsultationQuery(BaseModel):
    user_id: Optional[int] = None
    phone: Optional[str] = None  # 하위호환: 무시(거절)
    status: Optional[str] = None
    page:   int = 1
    size:   int = 20


def _resolve_consultation_user(
    credentials: HTTPAuthorizationCredentials | None,
    db: Session,
) -> User:
    if not credentials:
        raise HTTPException(status_code=401, detail="로그인이 필요합니다. 상담 내역은 회원 아이디로만 조회할 수 있습니다.")
    from app.services.jwt_service import verify_token
    try:
        payload = verify_token(credentials.credentials, "access")
        uid = int(payload["sub"])
    except Exception:
        raise HTTPException(status_code=401, detail="로그인이 필요합니다. 상담 내역은 회원 아이디로만 조회할 수 있습니다.")
    user = db.query(User).filter(User.id == uid).first()
    if not user:
        raise HTTPException(status_code=401, detail="사용자를 찾을 수 없습니다.")
    return user


@router.post("/search", response_model=ConsultationListOut)
def search_my_consultations(
    body: MyConsultationQuery,
    db: Session = Depends(get_db),
    credentials: HTTPAuthorizationCredentials | None = Depends(_bearer_opt),
):
    """내 상담 조회 — 휴대폰 번호 금지, 로그인 회원 user_id만."""
    if body.phone and str(body.phone).strip():
        raise HTTPException(
            status_code=400,
            detail="휴대폰 번호로는 상담 내역을 조회할 수 없습니다. 로그인 후 회원 계정으로 조회해 주세요.",
        )
    actor = _resolve_consultation_user(credentials, db)
    qs = db.query(Consultation).filter(Consultation.user_id == actor.id)
    if body.status:
        qs = qs.filter(Consultation.status == body.status)
    qs = qs.order_by(Consultation.created_at.desc())
    total = qs.count()
    size  = min(body.size, 100)
    items = qs.offset((body.page - 1) * size).limit(size).all()
    pages = max(1, (total + size - 1) // size)
    return {"items": items, "total": total, "page": body.page, "pages": pages}


# -- 공개: 상담 신청 --------------------------------------------------
@router.post("/", response_model=ConsultationOut, status_code=201)
def create_consultation(body: ConsultationCreate, db: Session = Depends(get_db)):
    video_url = _normalize_external_video_url(body.video_url) or _video_url_from_message(body.message)
    obj = Consultation(
        user_id=None,
        user_login_id=None,
        name=body.name,
        phone=body.phone,
        email=body.email,
        service_type=body.service_type,
        package_type=body.package_type,
        memorial_name=body.memorial_name,
        description=body.description,
        middle_description=body.middle_description,
        photo_url=body.photo_url,
        video_url=video_url,
        message=body.message,
        status="pending",
    )
    db.add(obj)
    db.flush()
    bind_consultation_applicant(db, obj, claimed_user_id=body.user_id)
    db.commit()
    db.refresh(obj)
    # 관리자 알림 (실패해도 응답 영향 없음)
    try:
        from app.services.notify import notify_admin_new_consultation
        notify_admin_new_consultation(obj)
    except Exception:
        pass
    return obj


# -- 공개: 상담 신청 (JSON + base64 파일) — Cloudflare WAF 우회 ------
class ConsultationWithFilesCreate(BaseModel):
    name:               str
    phone:              Optional[str]  = None
    email:              Optional[str]  = None
    service_type:       str
    package_type:       Optional[str]  = None
    memorial_name:      Optional[str]  = None
    description:        Optional[str]  = None
    middle_description: Optional[str]  = None
    message:            Optional[str]  = None
    user_id:            Optional[int]  = None
    photo_b64:          Optional[str]  = None   # "data:image/jpeg;base64,..." 또는 순수 base64
    photo_ext:          Optional[str]  = None   # "jpg", "png" 등
    video_b64:          Optional[str]  = None
    video_ext:          Optional[str]  = None
    video_url:          Optional[str]  = None   # 외부 URL (YouTube·직접 링크 등) — 파일과 택일

@router.post("/upload", response_model=ConsultationOut, status_code=201)
async def create_consultation_with_files(body: ConsultationWithFilesCreate, db: Session = Depends(get_db)):
    import base64 as _b64

    def save_b64(data: str, subfolder: str, ext: str) -> Optional[str]:
        # data URI or raw base64
        if data.startswith("data:"):
            _, encoded = data.split(",", 1)
        else:
            encoded = data
        try:
            raw = _b64.b64decode(encoded)
        except Exception:
            return None
        safe_ext = (ext or "bin").lstrip(".").lower()[:10]
        fname = uuid.uuid4().hex + "." + safe_ext
        dest  = os.path.join(UPLOAD_DIR, subfolder, fname)
        os.makedirs(os.path.dirname(dest), exist_ok=True)
        with open(dest, "wb") as f:
            f.write(raw)
        return f"/uploads/consultations/{subfolder}/{fname}"

    photo_url = save_b64(body.photo_b64, "photos", body.photo_ext or "jpg") if body.photo_b64 else None
    video_url = save_b64(body.video_b64, "videos", body.video_ext or "mp4") if body.video_b64 else None
    if not video_url:
        video_url = _normalize_external_video_url(body.video_url) or _video_url_from_message(body.message)

    obj = Consultation(
        user_id=None, user_login_id=None,
        name=body.name, phone=body.phone, email=body.email,
        service_type=body.service_type, package_type=body.package_type,
        memorial_name=body.memorial_name, description=body.description,
        middle_description=body.middle_description, photo_url=photo_url,
        video_url=video_url, message=body.message, status="pending",
    )
    db.add(obj)
    db.flush()
    bind_consultation_applicant(db, obj, claimed_user_id=body.user_id)
    db.commit()
    db.refresh(obj)
    # 관리자 알림
    try:
        from app.services.notify import notify_admin_new_consultation
        notify_admin_new_consultation(obj)
    except Exception:
        pass
    return obj


# -- 목록 조회: phone 있으면 내 상담, 없으면 관리자 전체 조회 --------
@router.get("/", response_model=ConsultationListOut)
def list_consultations(
    phone:   Optional[str] = Query(None),
    status:  Optional[str] = Query(None),
    q:       Optional[str] = Query(None),
    name:    Optional[str] = Query(None),
    author:  Optional[str] = Query(None),
    service_type: Optional[str] = Query(None),
    date_from: Optional[str] = Query(None),
    date_to:   Optional[str] = Query(None),
    page:    int = Query(1, ge=1),
    size:    int = Query(20, ge=1, le=100),
    db: Session = Depends(get_db),
):
    """관리자 상담 목록.
    - q: 제목/내용형 키워드(이름·연락처·이메일·문의유형·메시지·고인명·아이디 포함 검색)
    - name / author / phone / service_type / status / date_from·date_to
    """
    from datetime import timedelta
    from sqlalchemy import or_

    qs = db.query(Consultation)
    # 휴대폰 단독 조회 금지(사용자 본인조회는 /my-consultations + 로그인)
    if phone and not (q or name or author or status or service_type or date_from or date_to):
        raise HTTPException(
            status_code=400,
            detail="휴대폰 번호로는 상담 내역을 조회할 수 없습니다. 로그인 후 회원 계정으로 조회해 주세요.",
        )
    if phone:
        qs = qs.filter(Consultation.phone.ilike(f"%{phone.strip()}%"))

    if status and status.strip() and status.strip() != "all":
        qs = qs.filter(Consultation.status == status.strip())

    if service_type and service_type.strip():
        qs = qs.filter(Consultation.service_type == service_type.strip())

    if name and name.strip():
        qs = qs.filter(Consultation.name.ilike(f"%{name.strip()}%"))

    if author and author.strip():
        like_a = f"%{author.strip()}%"
        qs = qs.filter(
            or_(
                Consultation.user_login_id.ilike(like_a),
                Consultation.name.ilike(like_a),
                Consultation.phone.ilike(like_a),
                Consultation.email.ilike(like_a),
            )
        )

    keyword = (q or "").strip()
    if keyword:
        # 공백 구분 다중 키워드 AND — 각 토큰이 여러 필드 중 하나에 포함
        tokens = [t for t in keyword.split() if t]
        for tok in tokens:
            like = f"%{tok}%"
            qs = qs.filter(
                or_(
                    Consultation.name.ilike(like),
                    Consultation.phone.ilike(like),
                    Consultation.email.ilike(like),
                    Consultation.service_type.ilike(like),
                    Consultation.user_login_id.ilike(like),
                    Consultation.message.ilike(like),
                    Consultation.memorial_name.ilike(like),
                    Consultation.admin_note.ilike(like),
                )
            )

    def _parse_day(s: Optional[str]):
        raw = (s or "").strip()[:10]
        if not raw:
            return None
        try:
            return datetime.strptime(raw, "%Y-%m-%d")
        except Exception:
            return None

    start = _parse_day(date_from)
    end_day = _parse_day(date_to)
    if start:
        qs = qs.filter(Consultation.created_at >= start)
    if end_day:
        qs = qs.filter(Consultation.created_at < end_day + timedelta(days=1))

    qs = qs.order_by(Consultation.created_at.desc())
    total = qs.count()
    items = qs.offset((page - 1) * size).limit(size).all()
    pages = max(1, (total + size - 1) // size)
    stripped = 0
    for obj in items:
        if clear_invalid_member_link(db, obj):
            stripped += 1
    if stripped:
        db.commit()
        for obj in items:
            db.refresh(obj)
    return {"items": items, "total": total, "page": page, "pages": pages}


# -- 단건 조회 --------------------------------------------------------
@router.get("/{cid}", response_model=ConsultationOut)
def get_consultation(cid: int, db: Session = Depends(get_db)):
    obj = db.query(Consultation).filter(Consultation.id == cid).first()
    if not obj:
        raise HTTPException(404, "상담 건을 찾을 수 없습니다.")
    if clear_invalid_member_link(db, obj):
        db.commit()
        db.refresh(obj)
    return obj


# -- 상태/메모 변경 ---------------------------------------------------
@router.patch("/{cid}", response_model=ConsultationOut)
def update_consultation(cid: int, body: ConsultationStatusUpdate, db: Session = Depends(get_db)):
    obj = db.query(Consultation).filter(Consultation.id == cid).first()
    if not obj:
        raise HTTPException(404, "상담 건을 찾을 수 없습니다.")
    prev_status = obj.status
    next_status = body.status if body.status is not None else obj.status
    if (
        next_status == "approved"
        and prev_status != "approved"
        and needs_membership(obj.service_type)
    ):
        member = apply_member_match(db, obj)
        if not member:
            raise HTTPException(
                status_code=400,
                detail="신청자 회원이 확인되지 않았습니다. 1.회원가입 확인 후 ③사용승인해 주세요.",
            )
    if body.status is not None:
        obj.status = body.status
    if body.admin_note is not None:
        obj.admin_note = body.admin_note
    clear_invalid_member_link(db, obj)
    # room_id 정보가 있으면 저장 (추모관 생성 연동용)
    room_id    = getattr(body, "room_id",    None)
    room_title = getattr(body, "room_title", None)
    obj.updated_at = now_kst()
    db.commit()
    db.refresh(obj)

    # 상태가 done으로 바뀌면 알림 전송 (실패해도 응답 영향 없음)
    if prev_status != "done" and obj.status == "done":
        try:
            from app.services.notify import notify_status_done
            if room_id and room_title:
                send_room_opened_alerts(db, obj, int(room_id), room_title)
                db.commit()
            else:
                notify_status_done(obj)
        except Exception:
            pass

    return obj


class ConsultationActionOut(BaseModel):
    consultation: ConsultationOut
    matched: bool = False
    email_sent: bool = False
    sms_sent: bool = False
    sms_status: Optional[str] = None
    message: str = ""
    step: Optional[str] = None  # confirm | invite | approve


@router.post("/{cid}/match-member", response_model=ConsultationActionOut)
def match_consultation_member(cid: int, db: Session = Depends(get_db)):
    """1단계: 신청자 이름·휴대폰으로 실회원 여부를 확인한다. 운영자 계정은 회원으로 보지 않는다."""
    obj = db.query(Consultation).filter(Consultation.id == cid).first()
    if not obj:
        raise HTTPException(404, "상담 건을 찾을 수 없습니다.")
    if not needs_membership(obj.service_type):
        return {
            "consultation": obj,
            "matched": False,
            "step": "skip",
            "message": "이 상담은 회원가입이 필요하지 않습니다.",
        }
    user = apply_member_match(db, obj)
    obj.updated_at = now_kst()
    db.commit()
    db.refresh(obj)
    step = process_step_for(obj, user)
    if user:
        return {
            "consultation": obj,
            "matched": True,
            "step": step,
            "message": f"신청자 회원 확인: {user.login_id}. ③사용승인을 진행해 주세요.",
        }
    return {
        "consultation": obj,
        "matched": False,
        "step": "invite",
        "message": "신청자는 아직 회원이 아닙니다. 2.회원가입 안내 메일·SMS를 보내 주세요.",
    }


@router.post("/{cid}/signup-invite", response_model=ConsultationActionOut)
def send_consultation_signup_invite(cid: int, db: Session = Depends(get_db)):
    """2단계: 미가입 신청자에게만 안내 메일·SMS를 보낸다. 운영자 계정은 가입으로 치지 않는다."""
    obj = db.query(Consultation).filter(Consultation.id == cid).first()
    if not obj:
        raise HTTPException(404, "상담 건을 찾을 수 없습니다.")
    if not needs_membership(obj.service_type):
        raise HTTPException(
            status_code=400,
            detail="온라인 추모관 개설만 회원가입 안내가 필요합니다. 이 상담은 가입 없이 처리합니다.",
        )
    user = apply_member_match(db, obj)
    if user and (is_operator_user(user) or is_operator_login_id(user.login_id)):
        log.warning("[consultation] INVITE skip-blocked operator cid=%s login=%s", cid, user.login_id)
        user = None
        obj.user_id = None
        obj.user_login_id = None
    if user and is_real_applicant_member(user):
        db.commit()
        db.refresh(obj)
        return {
            "consultation": obj,
            "matched": True,
            "step": "approve",
            "email_sent": False,
            "sms_sent": False,
            "message": (
                f"신청자 회원({user.login_id})이 이름·연락처로 확인되었습니다. "
                "회원가입 안내는 보내지 않습니다. ③사용승인을 진행해 주세요."
            ),
        }
    obj.user_id = None
    obj.user_login_id = None
    log.info("[consultation] INVITE_SEND start cid=%s email=%s phone=%s", cid, bool(obj.email), bool(obj.phone))
    result = send_signup_invite(obj)
    db.commit()
    db.refresh(obj)
    email_ok = bool(result.get("email"))
    sms_ok = bool(result.get("sms"))
    sms_st = str(result.get("sms_status") or "")
    log.info("[consultation] INVITE_SEND done cid=%s email=%s sms=%s status=%s", cid, email_ok, sms_ok, sms_st)
    if email_ok:
        email_part = "이메일을 보냈습니다"
    else:
        reason = str(result.get("email_detail") or "").strip()
        email_part = f"이메일은 발송되지 않았습니다 ({reason})" if reason else "이메일은 주소가 없거나 발송되지 않았습니다"
    if sms_ok:
        sms_part = "문자를 보냈습니다"
    elif sms_st == "queued_no_key":
        sms_part = "문자는 발송 계정(SMS 키)이 없어 나가지 않았습니다"
    elif sms_st == "no_phone":
        sms_part = "연락처가 없어 문자를 보내지 못했습니다"
    else:
        detail = result.get("sms_detail") or sms_st or "실패"
        sms_part = f"문자는 발송되지 않았습니다 ({detail})"
    return {
        "consultation": obj,
        "matched": False,
        "step": "invite",
        "email_sent": email_ok,
        "sms_sent": sms_ok,
        "sms_status": result.get("sms_status"),
        "message": f"미가입 신청자에게 안내를 발송했습니다. {email_part}. {sms_part}.",
    }


# -- 삭제 -------------------------------------------------------------
@router.delete("/{cid}", status_code=204)
def delete_consultation(cid: int, db: Session = Depends(get_db)):
    obj = db.query(Consultation).filter(Consultation.id == cid).first()
    if not obj:
        raise HTTPException(404, "상담 건을 찾을 수 없습니다.")
    db.delete(obj)
    db.commit()


# -- 별도 prefix로 내 상담 조회 라우터 (Cloudflare path 충돌 우회) ----
from fastapi import APIRouter as _AR
router_my = _AR(prefix="/api/my-consultations", tags=["my-consultations"])

@router_my.get("/", response_model=ConsultationListOut)
def my_consultations_v2(
    phone:      Optional[str]  = Query(None),
    user_id:    Optional[int]  = Query(None),
    status:     Optional[str]  = Query(None),
    date_from:  Optional[str]  = Query(None),
    date_to:    Optional[str]  = Query(None),
    keyword:    Optional[str]  = Query(None),
    name:       Optional[str]  = Query(None),
    page:       int            = Query(1, ge=1),
    size:       int            = Query(20, ge=1, le=100),
    db: Session = Depends(get_db),
    credentials: HTTPAuthorizationCredentials | None = Depends(_bearer_opt),
):
    """내 상담 내역 — 휴대폰 조회 금지. 로그인 회원(user_id)만."""
    from datetime import datetime as _dt

    if phone and str(phone).strip():
        raise HTTPException(
            status_code=400,
            detail="휴대폰 번호로는 상담 내역을 조회할 수 없습니다. 로그인 후 회원 계정으로 조회해 주세요.",
        )

    actor = _resolve_consultation_user(credentials, db)
    # 클라이언트 user_id는 무시하고 토큰 사용자만 사용 (타인 내역 조회 방지)
    qs = db.query(Consultation).filter(Consultation.user_id == actor.id)
    if status:
        qs = qs.filter(Consultation.status == status)
    if name:
        qs = qs.filter(Consultation.name.like(f"%{name}%"))
    if date_from:
        try:
            df = _dt.strptime(date_from, "%Y-%m-%d")
            qs = qs.filter(Consultation.created_at >= df)
        except Exception:
            pass
    if date_to:
        try:
            dt_ = _dt.strptime(date_to, "%Y-%m-%d")
            from datetime import timedelta
            qs = qs.filter(Consultation.created_at < dt_ + timedelta(days=1))
        except Exception:
            pass
    if keyword:
        like = f"%{keyword}%"
        qs = qs.filter(Consultation.message.like(like))
    qs = qs.order_by(Consultation.created_at.desc())
    total = qs.count()
    size  = min(size, 100)
    items = qs.offset((page - 1) * size).limit(size).all()
    pages = max(1, (total + size - 1) // size)
    return {"items": items, "total": total, "page": page, "pages": pages}
