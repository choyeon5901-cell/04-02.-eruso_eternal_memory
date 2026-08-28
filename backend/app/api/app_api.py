"""
app/api/app_api.py
B2C 앱 전용 API — React Native 앱에서 호출

엔드포인트:
  POST /api/app/register          회원가입 + 추모관 자동 생성 (원스텝)
  POST /api/app/memorial/create   추모관 생성 (로그인 후)
  GET  /api/app/my-memorial       내 추모관 목록 + 상세
  PUT  /api/app/memorial/{id}     추모관 기본정보 수정
  POST /api/app/memorial/{id}/photo  사진 업로드
  GET  /api/app/profile           내 프로필
  PUT  /api/app/profile           프로필 수정
"""
import os
import hashlib
import uuid
from datetime import datetime, date
from typing import Optional, List

from fastapi import APIRouter, Depends, HTTPException, status, UploadFile, File, Form
from pydantic import BaseModel, validator
from sqlalchemy.orm import Session

from app.db import get_db
from app.models.user import User
from app.models.memorial_room import MemorialRoom
from app.models.deceased import Deceased
from app.services.jwt_service import (
    create_access_token, create_refresh_token,
    get_current_user_id,
)
from app.services.password_hash import hash_password
from app.services.auth_service import verify_password
from app.services.aes256_crypto import encrypt_text, decrypt_text
from app.api.auth import get_role_by_user_id
from app.services.pricing.usage_gate_service import enforce_usage_gate

router = APIRouter(prefix="/api/app", tags=["app-b2c"])

# ── 업로드 경로 ────────────────────────────────────────────────────
UPLOAD_DIR = os.path.join(os.path.dirname(__file__), "..", "..", "uploads", "memorial_photos")
os.makedirs(UPLOAD_DIR, exist_ok=True)

# 허용 확장자 → 저장 확장자 매핑
ALLOWED_EXTENSIONS = {
    "jpg": "jpg", "jpeg": "jpg", "png": "png",
    "gif": "gif", "webp": "webp", "heic": "jpg", "heif": "jpg",
    "bmp": "jpg", "tiff": "jpg", "tif": "jpg",
}
MAX_UPLOAD_BYTES = 8 * 1024 * 1024  # 8MB (저사양 오픈 트래픽 방어)



def _require_room_photo_access(db: Session, room_id: int, user_id: int) -> MemorialRoom:
    """소유자·관리자·활성 가족 구성원 — 사진갤러리 추가/수정/삭제."""
    from app.core.account_permissions import is_active_family_of_owner

    room = db.query(MemorialRoom).filter(MemorialRoom.id == room_id).first()
    if not room:
        raise HTTPException(status_code=404, detail="추모관을 찾을 수 없습니다.")
    role = get_role_by_user_id(user_id)
    if role == "admin":
        return room
    if room.owner_user_id is not None and int(room.owner_user_id) == int(user_id):
        return room
    if room.owner_user_id and is_active_family_of_owner(
        db, owner_user_id=int(room.owner_user_id), member_user_id=int(user_id)
    ):
        return room
    raise HTTPException(status_code=403, detail="사진갤러리 관리 권한이 없습니다.")


class PhotoUpdateRequest(BaseModel):
    caption: Optional[str] = None
    sort_order: Optional[int] = None



def _parse_date(s: Optional[str]) -> Optional[date]:
    if not s:
        return None
    for fmt in ("%Y-%m-%d", "%Y%m%d", "%Y.%m.%d"):
        try:
            return datetime.strptime(s.strip(), fmt).date()
        except Exception:
            pass
    return None


def _decrypt_safe(v: Optional[str]) -> str:
    if not v:
        return ""
    try:
        return decrypt_text(v)
    except Exception:
        return v


# ── Pydantic 스키마 ────────────────────────────────────────────────
class AppRegisterRequest(BaseModel):
    """회원가입 + 추모관 자동 생성 (원스텝)"""
    # 계정 정보
    login_id:        str
    password:        str
    name:            str
    email:           str
    phone:           Optional[str] = None

    # 고인 정보 (필수)
    deceased_name:       str
    deceased_birth_date: Optional[str] = None
    deceased_death_date: Optional[str] = None
    deceased_relation:   Optional[str] = None   # 유족과의 관계

    # 추모관 정보
    room_description: Optional[str] = None      # 봉안 위치 등

    # 약관 동의
    agree_service_terms: bool = False
    agree_privacy_policy: bool = False
    agree_privacy: bool = False
    agree_marketing: bool = False
    terms_version: Optional[str] = None

    @validator("login_id")
    def login_id_length(cls, v):
        v = v.strip()
        if len(v) < 4:
            raise ValueError("아이디는 4자 이상이어야 합니다.")
        return v

    @validator("password")
    def password_length(cls, v):
        if len(v) < 6:
            raise ValueError("비밀번호는 6자 이상이어야 합니다.")
        return v

    @validator("deceased_name")
    def deceased_name_required(cls, v):
        if not v or not v.strip():
            raise ValueError("고인 성함을 입력해주세요.")
        return v.strip()


class AppMemorialCreateRequest(BaseModel):
    """추모관 생성 (로그인 후)"""
    deceased_name:       str
    deceased_birth_date: Optional[str] = None
    deceased_death_date: Optional[str] = None
    deceased_relation:   Optional[str] = None
    room_description:    Optional[str] = None


class AppProfileUpdateRequest(BaseModel):
    name:  Optional[str] = None
    phone: Optional[str] = None


class AppMemorialUpdateRequest(BaseModel):
    description:     Optional[str] = None
    deceased_name:   Optional[str] = None
    birth_date:      Optional[str] = None
    death_date:      Optional[str] = None
    home_layout:     Optional[str] = None


ALLOWED_HOME_LAYOUTS = {"monument", "gallery", "cathedral", "yeongjeong", "bugo", "binso", "hansik"}


# ── 헬퍼: 추모관 직렬화 ────────────────────────────────────────────
def _serialize_room(room: MemorialRoom, db: Session) -> dict:
    deceased = room.deceased
    # D-day 계산
    d_day = None
    if deceased and deceased.death_date:
        today = date.today()
        anniversary = deceased.death_date.replace(year=today.year)
        if anniversary < today:
            anniversary = anniversary.replace(year=today.year + 1)
        d_day = (anniversary - today).days

    return {
        "id":                 room.id,
        "owner_user_id":      room.owner_user_id,
        "deceased_id":        room.deceased_id,
        "title":              room.title,
        "description":        room.description,
        "middle_description": getattr(room, "middle_description", None),
        "memorial_name":      getattr(room, "memorial_name",      None),
        "deceased_name":      deceased.name if deceased else None,              # flat (앱 HomeScreen)
        "birth_date":         str(deceased.birth_date) if deceased and deceased.birth_date else None,  # flat
        "death_date":         str(deceased.death_date) if deceased and deceased.death_date else None,  # flat
        "image_url":          room.image_url,
        "bg_image_url":       getattr(room, "bg_image_url", None),
        "portrait_url":        deceased.portrait_url if deceased and hasattr(deceased, "portrait_url") else None,
        "portrait_style":      getattr(room, "portrait_style", "morning-mist") or "morning-mist",
        "home_layout":         getattr(room, "home_layout", "monument") or "monument",
        "bg_video_url":        getattr(room, "bg_video_url",        None),
        "bg_video_poster_url": getattr(room, "bg_video_poster_url", None),
        "bg_video_duration":   float(getattr(room, "bg_video_duration", None) or 0) or None,
        "bg_video_status":     getattr(room, "bg_video_status",     "none"),
        "template":            room.template,
        "created_at":         room.created_at.isoformat() if room.created_at else None,
        "deceased": {
            "id":         deceased.id   if deceased else None,
            "name":       deceased.name if deceased else None,
            "birth_date": str(deceased.birth_date) if deceased and deceased.birth_date else None,
            "death_date": str(deceased.death_date) if deceased and deceased.death_date else None,
            "biography":    deceased.biography      if deceased else None,
            "portrait_url": deceased.portrait_url if deceased and hasattr(deceased,"portrait_url") else None,
        } if deceased else None,
        "d_day": d_day,
        "is_public": bool(room.is_public) if room.is_public is not None else False,
    }


# ══════════════════════════════════════════════════════════════════
# 1) 원스텝 회원가입 + 추모관 자동 생성
# ══════════════════════════════════════════════════════════════════
@router.post("/register", status_code=status.HTTP_201_CREATED)
def app_register(body: AppRegisterRequest, db: Session = Depends(get_db)):
    """
    앱 전용 원스텝 가입:
    1. 계정 생성
    2. 고인 정보 + 추모관 자동 생성
    3. JWT 발급 후 반환 (별도 로그인 불필요)
    """
    # 중복 체크
    if db.query(User).filter(User.login_id == body.login_id.strip()).first():
        raise HTTPException(status_code=409, detail="이미 사용 중인 아이디입니다.")

    email_norm = body.email.strip().lower()
    email_hash = hashlib.sha256(email_norm.encode()).hexdigest()
    if db.query(User).filter(User.email_hash == email_hash).first():
        raise HTTPException(status_code=409, detail="이미 가입된 이메일입니다.")
    if not body.agree_service_terms or not body.agree_privacy_policy or not body.agree_privacy:
        raise HTTPException(
            status_code=400,
            detail="필수 약관(서비스 이용약관, 개인정보 처리방침, 개인정보 수집·이용)에 동의해 주세요.",
        )

    now = datetime.utcnow()
    # 사용자 생성
    user = User(
        login_id=body.login_id.strip(),
        password=hash_password(body.password),
        name=encrypt_text(body.name.strip()),
        email=encrypt_text(email_norm),
        phone=encrypt_text(body.phone.strip()) if body.phone else None,
        user_type="visitor",
        email_hash=email_hash,
        terms_agreed_at=now,
        privacy_agreed_at=now,
        marketing_agreed_at=now if body.agree_marketing else None,
        terms_version=(body.terms_version or "").strip() or None,
        created_at=now,
    )
    db.add(user)
    db.flush()  # user.id 확보

    # 고인 정보 생성
    deceased = Deceased(
        name=body.deceased_name.strip(),
        birth_date=_parse_date(body.deceased_birth_date),
        death_date=_parse_date(body.deceased_death_date),
        biography=body.deceased_relation or None,
        owner_id=user.id,
    )
    db.add(deceased)
    db.flush()

    # 추모관 자동 생성
    from app.api.memorial_room import normalize_hero_description
    room_title = f"{body.deceased_name.strip()} 추모관"
    room_desc  = normalize_hero_description(
        body.room_description or f"{body.deceased_name.strip()} 님을 기억합니다."
    )
    room = MemorialRoom(
        title=room_title,
        description=room_desc,
        owner_user_id=user.id,
        deceased_id=deceased.id,
        template="classic",
        created_at=datetime.utcnow(),
        columbarium_name=None,
        columbarium_kind=None,
        columbarium_zone=None,
        columbarium_floor=None,
        columbarium_row=None,
        columbarium_col=None,
    )
    db.add(room)
    db.flush()

    # 기본 추모관으로 설정
    user.default_room_id = room.id
    db.commit()
    db.refresh(user)
    db.refresh(room)

    # JWT 발급
    role         = get_role_by_user_id(user.id, user)
    access_token = create_access_token(user.id, role)
    refresh_token = create_refresh_token(user.id)

    return {
        "message": "가입 및 추모관 생성이 완료되었습니다.",
        "user": {
            "id":       user.id,
            "login_id": user.login_id,
            "name":     body.name.strip(),
            "role":     role,
            "access_token":  access_token,
            "refresh_token": refresh_token,
        },
        "memorial": _serialize_room(room, db),
    }


# ══════════════════════════════════════════════════════════════════
# 2) 추모관 추가 생성 (로그인 후)
# ══════════════════════════════════════════════════════════════════
@router.post("/memorial/create", status_code=status.HTTP_201_CREATED)
def app_create_memorial(
    body: AppMemorialCreateRequest,
    db: Session = Depends(get_db),
    user_id: int = Depends(get_current_user_id),
):
    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="사용자를 찾을 수 없습니다.")

    # 요금제 추모관 수 한도 (FREE=1 등) — 초과 시 403
    enforce_usage_gate(db, user_id=user_id, memorial_id=None, action="MEMORIAL_CREATE")

    deceased = Deceased(
        name=body.deceased_name.strip(),
        birth_date=_parse_date(body.deceased_birth_date),
        death_date=_parse_date(body.deceased_death_date),
        biography=body.deceased_relation or None,
        owner_id=user_id,
    )
    db.add(deceased)
    db.flush()

    room_title = f"{body.deceased_name.strip()} 추모관"
    from app.api.memorial_room import normalize_hero_description
    room_desc  = normalize_hero_description(
        body.room_description or f"{body.deceased_name.strip()} 님을 기억합니다."
    )
    room = MemorialRoom(
        title=room_title,
        description=room_desc,
        owner_user_id=user_id,
        deceased_id=deceased.id,
        template="classic",
        created_at=datetime.utcnow(),
        columbarium_name=None,
        columbarium_kind=None,
        columbarium_zone=None,
        columbarium_floor=None,
        columbarium_row=None,
        columbarium_col=None,
    )
    db.add(room)
    db.commit()
    db.refresh(room)

    return {
        "message": "추모관이 생성되었습니다.",
        "memorial": _serialize_room(room, db),
    }


# ══════════════════════════════════════════════════════════════════
# 3) 내 추모관 목록
# ══════════════════════════════════════════════════════════════════
@router.get("/my-memorial")
def app_my_memorial(
    db: Session = Depends(get_db),
    user_id: int = Depends(get_current_user_id),
):
    rooms = (
        db.query(MemorialRoom)
        .filter(MemorialRoom.owner_user_id == user_id)
        .order_by(MemorialRoom.id.desc())
        .all()
    )
    return {
        "count":    len(rooms),
        "memorials": [_serialize_room(r, db) for r in rooms],
    }


# ══════════════════════════════════════════════════════════════════
# 4) 추모관 기본정보 수정
# ══════════════════════════════════════════════════════════════════
@router.put("/memorial/{room_id}")
def app_update_memorial(
    room_id: int,
    body: AppMemorialUpdateRequest,
    db: Session = Depends(get_db),
    user_id: int = Depends(get_current_user_id),
):
    room = db.query(MemorialRoom).filter(
        MemorialRoom.id == room_id,
        MemorialRoom.owner_user_id == user_id,
    ).first()
    if not room:
        raise HTTPException(status_code=404, detail="추모관을 찾을 수 없습니다.")

    if body.description is not None:
        from app.api.memorial_room import normalize_hero_description
        room.description = normalize_hero_description(body.description)

    if body.home_layout is not None:
        next_layout = (body.home_layout or "").strip()
        if next_layout not in ALLOWED_HOME_LAYOUTS:
            raise HTTPException(status_code=400, detail="지원하지 않는 홈 레이아웃입니다.")
        room.home_layout = next_layout

    if room.deceased:
        if body.deceased_name:  room.deceased.name       = body.deceased_name.strip()
        if body.birth_date:     room.deceased.birth_date = _parse_date(body.birth_date)
        if body.death_date:     room.deceased.death_date = _parse_date(body.death_date)

    db.commit()
    db.refresh(room)
    return {"message": "수정되었습니다.", "memorial": _serialize_room(room, db)}


# ══════════════════════════════════════════════════════════════════
# 5) 사진 업로드
# ══════════════════════════════════════════════════════════════════
@router.post("/memorial/{room_id}/photo")
async def app_upload_photo(
    room_id: int,
    file: UploadFile = File(...),
    confirm: bool = Form(False),
    db: Session = Depends(get_db),
    user_id: int = Depends(get_current_user_id),
):
    room = _require_room_photo_access(db, room_id, user_id)

    # ── 파일 검증 (게이트 전에 실패시켜 카운터 낭비 방지) ──────────
    original_name = file.filename or "image.jpg"
    raw_ext = os.path.splitext(original_name)[1].lstrip(".").lower()
    save_ext = ALLOWED_EXTENSIONS.get(raw_ext)
    if not save_ext:
        raise HTTPException(
            status_code=415,
            detail=f"지원하지 않는 파일 형식입니다: .{raw_ext}  허용: jpg, png, gif, webp, heic"
        )
    content = await file.read()
    if len(content) > MAX_UPLOAD_BYTES:
        raise HTTPException(status_code=413, detail="파일 크기가 8MB를 초과합니다.")

    if len(content) == 0:
        raise HTTPException(status_code=400, detail="빈 파일입니다.")

    # 요금제 사진 한도 — 소유자 플랜 기준 / 포인트 차감은 실제 업로더(가족 포함)
    # confirm=True 이면 업로더 포인트 차감 후 한도 예외(quota_source=points)로 등록
    from app.core.account_permissions import is_family_member_user
    from app.models.user import User as _User

    plan_user_id = room.owner_user_id or user_id
    actor = db.query(_User).filter(_User.id == int(user_id)).first()
    payer_user_id = int(user_id) if is_family_member_user(actor) else int(plan_user_id)
    gate = enforce_usage_gate(
        db,
        user_id=int(plan_user_id),
        memorial_id=room_id,
        action="PHOTO_UPLOAD",
        confirm=bool(confirm),
        payer_user_id=payer_user_id,
    )
    quota_source = gate.get("quota_source") or ("points" if gate.get("charged") else "plan")

    filename  = f"{uuid.uuid4().hex}.{save_ext}"
    save_path = os.path.join(UPLOAD_DIR, filename)
    with open(save_path, "wb") as fp:
        fp.write(content)

    rel_url = f"/uploads/memorial_photos/{filename}"

    from app.models.memorial_photo import MemorialPhoto
    from sqlalchemy import func as sqlfunc
    max_order = db.query(sqlfunc.max(MemorialPhoto.sort_order)).filter(
        MemorialPhoto.room_id == room_id
    ).scalar() or 0
    photo = MemorialPhoto(
        room_id=room_id,
        image_url=rel_url,
        sort_order=max_order + 1,
        caption=original_name[:200],
        quota_source=quota_source,
    )
    db.add(photo)
    # 앨범 사진은 memorial_photos 테이블에만 저장 (배경 이미지 덮어쓰기 금지)
    db.commit()
    db.refresh(photo)
    return {
        "message": "사진이 업로드되었습니다."
            + (" (포인트 등록 · 요금제 한도 제외)" if quota_source == "points" else ""),
        "image_url": rel_url,
        "photo_id": photo.id,
        "id": photo.id,
        "caption": photo.caption,
        "sort_order": photo.sort_order,
        "quota_source": quota_source,
        "charged": bool(gate.get("charged")),
        "cost": gate.get("cost"),
    }


@router.patch("/memorial/{room_id}/photo/{photo_id}")
def app_update_photo(
    room_id: int,
    photo_id: int,
    body: PhotoUpdateRequest,
    db: Session = Depends(get_db),
    user_id: int = Depends(get_current_user_id),
):
    """사진 캡션/정렬 수정 — 소유자 또는 관리자"""
    _require_room_photo_access(db, room_id, user_id)
    from app.models.memorial_photo import MemorialPhoto
    photo = db.query(MemorialPhoto).filter(
        MemorialPhoto.id == photo_id,
        MemorialPhoto.room_id == room_id,
    ).first()
    if not photo:
        raise HTTPException(status_code=404, detail="사진을 찾을 수 없습니다.")

    data = body.model_dump(exclude_unset=True) if hasattr(body, "model_dump") else body.dict(exclude_unset=True)
    if "caption" in data:
        next_caption = data.get("caption")
        photo.caption = (str(next_caption).strip() if next_caption is not None else "")[:200] or None
    if data.get("sort_order") is not None:
        try:
            photo.sort_order = int(data["sort_order"])
        except (TypeError, ValueError) as exc:
            raise HTTPException(status_code=400, detail="sort_order가 올바르지 않습니다.") from exc

    db.commit()
    db.refresh(photo)
    return {
        "message": "사진이 수정되었습니다.",
        "photo_id": photo.id,
        "id": photo.id,
        "caption": photo.caption,
        "sort_order": photo.sort_order,
        "image_url": photo.image_url,
    }


@router.delete("/memorial/{room_id}/photo/{photo_id}")
def app_delete_photo(
    room_id: int,
    photo_id: int,
    db: Session = Depends(get_db),
    user_id: int = Depends(get_current_user_id),
):
    """사진 삭제 — 소유자 또는 관리자"""
    room = _require_room_photo_access(db, room_id, user_id)

    from app.models.memorial_photo import MemorialPhoto
    photo = db.query(MemorialPhoto).filter(
        MemorialPhoto.id == photo_id,
        MemorialPhoto.room_id == room_id,
    ).first()
    if not photo:
        raise HTTPException(status_code=404, detail="사진을 찾을 수 없습니다.")

    # 실제 파일 삭제
    file_path = os.path.join(
        os.path.dirname(__file__), "..", "..",
        photo.image_url.lstrip("/").replace("/", os.sep)
    )
    if os.path.exists(file_path):
        os.remove(file_path)

    # 대표이미지였으면 다음 사진으로 교체
    if room.image_url == photo.image_url:
        next_photo = db.query(MemorialPhoto).filter(
            MemorialPhoto.room_id == room_id,
            MemorialPhoto.id != photo_id,
        ).order_by(MemorialPhoto.sort_order.asc()).first()
        room.image_url = next_photo.image_url if next_photo else None

    db.delete(photo)
    db.commit()
    return {"message": "사진이 삭제되었습니다.", "photo_id": photo_id}


@router.get("/profile")
def app_get_profile(
    db: Session = Depends(get_db),
    user_id: int = Depends(get_current_user_id),
):
    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="사용자를 찾을 수 없습니다.")
    return {
        "id":       user.id,
        "login_id": user.login_id,
        "name":     _decrypt_safe(user.name),
        "email":    _decrypt_safe(user.email),
        "phone":    _decrypt_safe(user.phone) if user.phone else None,
        "user_type": user.user_type,
        "created_at": user.created_at.isoformat() if user.created_at else None,
    }


@router.put("/profile")
def app_update_profile(
    body: AppProfileUpdateRequest,
    db: Session = Depends(get_db),
    user_id: int = Depends(get_current_user_id),
):
    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="사용자를 찾을 수 없습니다.")
    if body.name  is not None: user.name  = encrypt_text(body.name.strip())
    if body.phone is not None: user.phone = encrypt_text(body.phone.strip())
    db.commit()
    return {"message": "프로필이 수정되었습니다."}


@router.get("/memorial/{room_id}/photos")
def app_get_photos(
    room_id: int,
    db: Session = Depends(get_db),
    user_id: int = Depends(get_current_user_id),
):
    """추모관 사진 목록 조회"""
    from app.models.memorial_photo import MemorialPhoto
    photos = db.query(MemorialPhoto).filter(
        MemorialPhoto.room_id == room_id
    ).order_by(MemorialPhoto.sort_order.asc(), MemorialPhoto.id.asc()).all()
    return [
        {
            "photo_url":    p.image_url,
            "id":           p.id,
            "url":          p.image_url,
            "file_path":    p.image_url,
            "sort_order":   p.sort_order,
            "caption":      getattr(p, "caption", None),
            "restored_url": getattr(p, "restored_url", None),
            "restore_mode": getattr(p, "restore_mode", None),
            "restored_at":  (
                p.restored_at.isoformat()
                if getattr(p, "restored_at", None)
                else None
            ),
            "created_at":   p.created_at.isoformat() if getattr(p, "created_at", None) else None,
        }
        for p in photos
    ]

# ──────────────────────────────────────────────
# 공개 추모관 관련
# ──────────────────────────────────────────────

@router.patch("/memorial/{room_id}/public")
def app_set_public(
    room_id: int,
    body: dict,
    db: Session = Depends(get_db),
    user_id: int = Depends(get_current_user_id),
):
    """공개/비공개 전환 { is_public: true/false }"""
    room = db.query(MemorialRoom).filter(
        MemorialRoom.id == room_id,
        MemorialRoom.owner_user_id == user_id,
    ).first()
    if not room:
        raise HTTPException(status_code=404, detail="추모관을 찾을 수 없습니다.")
    room.is_public = bool(body.get("is_public", False))
    db.commit()
    return {"is_public": room.is_public, "share_url": f"/memorial/{room_id}"}


@router.get("/memorial/{room_id}/public")
def app_get_public_memorial(room_id: int, db: Session = Depends(get_db)):
    """공개 추모관 조회 (비로그인 가능)"""
    room = db.query(MemorialRoom).filter(
        MemorialRoom.id == room_id,
        MemorialRoom.is_public == True,
    ).first()
    if not room:
        raise HTTPException(status_code=404, detail="공개된 추모관이 아닙니다.")

    from app.models.memorial_photo import MemorialPhoto
    photos = db.query(MemorialPhoto).filter(
        MemorialPhoto.room_id == room_id
    ).order_by(MemorialPhoto.id.desc()).all()

    return {
        "id": room.id,
        "title": room.title,
        "description": room.description,
        "image_url": room.image_url,
        "is_public": room.is_public,
        "photos": [{"id": p.id, "url": p.image_url} for p in photos],
        "deceased": {
            "name": room.deceased.name if room.deceased else None,
            "birth_date": room.deceased.birth_date.isoformat() if room.deceased and room.deceased.birth_date else None,
            "death_date": room.deceased.death_date.isoformat() if room.deceased and room.deceased.death_date else None,
        } if room.deceased else None,
    }


@router.get("/public-memorials")
def app_list_public_memorials(
    page: int = 1,
    limit: int = 20,
    db: Session = Depends(get_db),
):
    """공개 추모관 목록 (비로그인 가능)"""
    offset = (page - 1) * limit
    rooms = db.query(MemorialRoom).filter(
        MemorialRoom.is_public == True
    ).order_by(MemorialRoom.id.desc()).offset(offset).limit(limit).all()

    return [
        {
            "id": r.id,
            "title": r.title,
            "image_url": r.image_url,
            "deceased_name": r.deceased.name if r.deceased else None,
        }
        for r in rooms
    ]


# ─────────────────────────────────────────────────────────────
#  앱 전용 추가 API (추모공간 배경 이미지 업로드 + 웹 공유)
# ─────────────────────────────────────────────────────────────
from fastapi.responses import HTMLResponse
from app.models.memorial_photo import MemorialPhoto

ALLOWED_BG_EXT = {"jpg","jpeg","png","webp","heic","heif"}
MAX_BG_BYTES   = 8 * 1024 * 1024    # 8 MB



@router.post("/memorial/{room_id}/background")
async def app_upload_background(
    room_id: int,
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    user_id: int = Depends(get_current_user_id),
):
    """추모관 배경 이미지 업로드 (사용자 커스텀)"""
    room = db.query(MemorialRoom).filter(
        MemorialRoom.id == room_id,
        MemorialRoom.owner_user_id == user_id,
    ).first()
    if not room:
        raise HTTPException(status_code=404, detail="추모관을 찾을 수 없습니다.")

    raw = await file.read()
    if len(raw) == 0:
        raise HTTPException(status_code=400, detail="빈 파일입니다.")
    if len(raw) > MAX_BG_BYTES:
        raise HTTPException(status_code=413, detail="파일 크기가 8MB를 초과합니다.")


    ext = (file.filename or "").rsplit(".", 1)[-1].lower()
    if ext not in ALLOWED_BG_EXT:
        raise HTTPException(status_code=415, detail=f"지원하지 않는 형식: {ext}")

    # 저장
    save_dir = os.path.join("uploads", "backgrounds")
    os.makedirs(save_dir, exist_ok=True)
    fname    = f"bg_{room_id}_{uuid.uuid4().hex[:8]}.{ext}"
    fpath    = os.path.join(save_dir, fname)
    with open(fpath, "wb") as fp:
        fp.write(raw)

    url = f"/uploads/backgrounds/{fname}"
    room.bg_image_url = url   # 배경 전용 컬럼에 저장
    db.commit()
    db.refresh(room)
    return {"image_url": url, "bg_image_url": url}




@router.post("/memorial/{room_id}/portrait")
async def app_upload_portrait(
    room_id: int,
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    user_id: int = Depends(get_current_user_id),
):
    """고인 대표 사진 업로드 (추모관 상단 인물 사진)"""
    room = db.query(MemorialRoom).filter(
        MemorialRoom.id == room_id,
        MemorialRoom.owner_user_id == user_id,
    ).first()
    if not room:
        raise HTTPException(status_code=404, detail="추모관을 찾을 수 없습니다.")
    if not room.deceased:
        raise HTTPException(status_code=400, detail="고인 정보가 없습니다.")

    raw = await file.read()
    if len(raw) == 0:
        raise HTTPException(status_code=400, detail="빈 파일입니다.")
    if len(raw) > MAX_BG_BYTES:
        raise HTTPException(status_code=413, detail="파일 크기가 8MB를 초과합니다.")

    ext = (file.filename or "").rsplit(".", 1)[-1].lower()
    if ext not in {"jpg","jpeg","png","webp"}:
        raise HTTPException(status_code=415, detail=f"지원하지 않는 형식: {ext}")

    save_dir = os.path.join("uploads", "portraits")
    os.makedirs(save_dir, exist_ok=True)
    fname = f"portrait_{room_id}_{uuid.uuid4().hex[:8]}.{ext}"
    fpath = os.path.join(save_dir, fname)
    with open(fpath, "wb") as fp:
        fp.write(raw)

    url = f"/uploads/portraits/{fname}"
    room.deceased.portrait_url = url
    # 하위 호환: image_url에도 저장 (앱 구버전 대응)
    room.image_url = url
    db.commit()
    return {"image_url": url, "portrait_url": url}

@router.get("/memorial/{room_id}/share", response_class=HTMLResponse)
def app_memorial_share_page(room_id: int, db: Session = Depends(get_db)):
    """
    공유 링크용 웹 추모공간 페이지
    앱 없이 브라우저에서 열어도 추모관이 보임
    """
    room = db.query(MemorialRoom).filter(
        MemorialRoom.id == room_id,
        MemorialRoom.is_public == True,
    ).first()
    if not room:
        return HTMLResponse(content="""
<!DOCTYPE html><html lang="ko"><head><meta charset="UTF-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>추모관을 찾을 수 없습니다</title>
<style>body{background:#0d1829;color:#c8a060;font-family:serif;display:flex;align-items:center;justify-content:center;height:100vh;margin:0;text-align:center}</style>
</head><body><div><p style="font-size:48px">🕊️</p><p>추모관을 찾을 수 없거나 비공개 상태입니다.</p></div></body></html>
""", status_code=404)

    deceased  = room.deceased
    name      = deceased.name if deceased else room.title
    birth     = str(deceased.birth_date) if deceased and deceased.birth_date else ""
    death     = str(deceased.death_date) if deceased and deceased.death_date else ""
    dates_str = f"{birth} ~ {death}" if birth or death else ""
    desc      = room.description or ""

    # 사진 목록
    photos = db.query(MemorialPhoto).filter(
        MemorialPhoto.room_id == room_id
    ).order_by(MemorialPhoto.sort_order).limit(12).all()

    photo_html = ""
    for ph in photos:
        u = ph.image_url or ph.file_path or ""
        if u and not u.startswith("http"):
            u = u  # 상대경로 그대로 (서버에서 /api/app/... prefix 붙임)
        if u:
            photo_html += f'<div class="photo"><img src="{u}" alt="추모 사진" loading="lazy"></div>\n'

    img_style = ""
    if room.image_url:
        img_url = room.image_url
        img_style = f"background-image:url('{img_url}');"

    html = f"""<!DOCTYPE html>
<html lang="ko">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1">
  <meta property="og:title" content="{name} 추모관">
  <meta property="og:description" content="{desc or name + '님을 기억합니다'}">
  <title>{name} 추모관 — Eternal Memory</title>
  <style>
    *{{box-sizing:border-box;margin:0;padding:0}}
    html,body{{height:100%;background:#080c18;color:#e8dcc8;font-family:'Apple SD Gothic Neo','Malgun Gothic',serif;overflow-x:hidden}}
    .bg{{position:fixed;inset:0;{img_style}background-size:cover;background-position:center;filter:brightness(0.4);z-index:0}}
    .overlay{{position:fixed;inset:0;background:linear-gradient(180deg,rgba(8,12,24,.2),rgba(4,8,18,.85));z-index:1}}
    .wrap{{position:relative;z-index:2;min-height:100vh;display:flex;flex-direction:column;align-items:center;padding:40px 20px 60px}}
    .logo{{font-size:13px;color:rgba(200,160,96,.6);letter-spacing:3px;margin-bottom:32px}}
    .portrait-wrap{{width:min(220px,55vw);margin-bottom:16px;position:relative}}
    .portrait-wrap img{{width:100%;border-radius:4px;display:block}}
    .portrait-fade{{position:absolute;bottom:0;left:0;right:0;height:60%;background:linear-gradient(transparent,rgba(4,8,18,.9))}}
    .name{{font-size:clamp(22px,6vw,30px);font-weight:700;letter-spacing:3px;margin-bottom:8px;text-shadow:0 2px 8px rgba(0,0,0,.8)}}
    .dates{{font-size:13px;color:rgba(220,200,160,.7);letter-spacing:2px;margin-bottom:6px}}
    .desc{{font-size:14px;color:rgba(200,185,160,.6);text-align:center;max-width:320px;line-height:1.6;font-style:italic;margin-bottom:28px}}
    .candles{{display:flex;gap:16px;margin:16px 0 24px;font-size:36px}}
    .section-title{{font-size:12px;color:rgba(200,160,96,.7);letter-spacing:3px;margin:24px 0 12px}}
    .photos{{display:grid;grid-template-columns:repeat(2,1fr);gap:6px;width:100%;max-width:480px}}
    .photo img{{width:100%;aspect-ratio:1;object-fit:cover;border-radius:4px;display:block}}
    .footer{{margin-top:40px;font-size:11px;color:rgba(200,160,96,.35);text-align:center;letter-spacing:1px}}
    .badge{{display:inline-block;background:rgba(200,160,96,.15);border:1px solid rgba(200,160,96,.3);border-radius:20px;padding:6px 16px;font-size:12px;color:rgba(200,160,96,.8);margin-top:8px}}
  </style>
</head>
<body>
  <div class="bg"></div>
  <div class="overlay"></div>
  <div class="wrap">
    <div class="logo">ETERNAL MEMORY</div>
    {"<div class='portrait-wrap'><img src='" + (room.image_url or '') + "'><div class='portrait-fade'></div></div>" if room.image_url else ""}
    <div class="name">{name}</div>
    {"<div class='dates'>" + dates_str + "</div>" if dates_str else ""}
    {"<div class='desc'>" + desc + "</div>" if desc else ""}
    <div class="candles">🕯️🕯️🕯️</div>
    <span class="badge">🕊️ 삼가 고인의 명복을 빕니다</span>
    {"<div class='section-title'>추억의 사진</div><div class='photos'>" + photo_html + "</div>" if photos else ""}
    <div class="footer">Eternal Memory · 이루소<br>이 페이지는 유족이 공유한 추모 페이지입니다</div>
  </div>
</body>
</html>"""
    return HTMLResponse(content=html)
