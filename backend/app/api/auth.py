import logging
import re
from datetime import datetime
from fastapi.security import OAuth2PasswordRequestForm
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, status, Query
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.db import get_db
from app.models.user import User
from app.services.aes256_crypto import decrypt_text, encrypt_text
from app.services.auth_service import InvalidPasswordHashError, verify_password
from app.services.password_hash import hash_password
from app.services.jwt_service import (
    create_access_token, create_refresh_token, verify_token, get_current_user_id
)


router = APIRouter(prefix="/api/auth", tags=["auth"])
logger = logging.getLogger("eruso.auth")

_LOGIN_ID_RE = re.compile(r"^[a-zA-Z0-9_]{4,20}$")


class LoginRequest(BaseModel):
    login_id: Optional[str] = None
    user_id: Optional[int] = None
    email: Optional[str] = None
    password: str


class LoginUser(BaseModel):
    id: int
    login_id: str
    email: str
    name: Optional[str] = None
    role: str


class RoomSummary(BaseModel):
    id: int
    title: str
    template: str = ""

class LoginResponse(BaseModel):
    user: dict        # LoginUser + extra fields
    rooms: list = []
    default_room_id: int | None = None
    selected_plan: str | None = None
    payment_required: bool = False
    access_token: str | None = None
    refresh_token: str | None = None
    token_type: str | None = None


class SignupRequest(BaseModel):
    login_id: str
    password: str
    password_confirm: str
    name: str
    phone: str = ""
    email: str = ""
    address: str = ""
    provider: str = "local"
    provider_id: str = ""
    user_type: str = "visitor"
    verification_level: str = "level1_view"
    relation_to_deceased: str = ""
    plan_code: str = "FREE"  # FREE | PRESERVE | SHARE | ETERNAL
    agree_service_terms: bool = False
    agree_privacy_policy: bool = False
    agree_privacy: bool = False
    agree_marketing: bool = False
    terms_version: str = ""


class FindIdRequest(BaseModel):
    name: str
    phone: str


class FindPasswordRequest(BaseModel):
    login_id: str
    name: str
    phone: str


class JesaSsoTokenRequest(BaseModel):
    """제사당 SSO — service_type: general | premium, trial=무료체험"""
    service_type: str = "general"
    room_id: Optional[int] = None  # 일촌 제사 알림용 추모관 (없으면 default/소유 방)
    trial: bool = False  # 온라인 제사당 무료 체험 입장


def get_role_by_user_id(user_id: int, user=None) -> str:
    """추모관 user_type 우선, 없으면 제사당 role 컬럼으로 관리자 판별."""
    def _resolve(u) -> str:
        ut = getattr(u, "user_type", None) or ""
        if ut in ("admin", "staff"):
            return ut
        if getattr(u, "role", None) == "admin":
            return "admin"
        return "user"

    if user is not None:
        return _resolve(user)
    from app.db import SessionLocal
    from app.models.user import User as _U
    db = SessionLocal()
    try:
        u = db.query(_U).filter(_U.id == user_id).first()
        return _resolve(u) if u else "user"
    finally:
        db.close()


def find_user_by_email(db: Session, email: str) -> User | None:
    import hashlib
    email_norm = email.strip().lower()
    email_hash = hashlib.sha256(email_norm.encode("utf-8")).hexdigest()
    user = db.query(User).filter(User.email_hash == email_hash).first()
    if user: return user
    for u in db.query(User).filter(User.email_hash.is_(None)).yield_per(100):
        try:
            if decrypt_text(u.email).strip().lower() == email_norm:
                u.email_hash = email_hash
                try: db.commit()
                except Exception: db.rollback()
                return u
        except Exception: continue
    return None


def find_user_by_name_phone(db: Session, name: str, phone: str) -> User | None:
    for user in db.query(User).all():
        if decrypt_text(user.name) == name and decrypt_text(user.phone) == phone:
            return user
    return None


def serialize_user(user: User) -> dict:
    def safe_decrypt(val):
        if not val: return ""
        try: return decrypt_text(val)
        except: return val
    provider = (getattr(user, "provider", None) or "").strip()
    is_family_member = provider == "family_invite"
    return {
        "id": user.id,
        "login_id": user.login_id,
        "email": safe_decrypt(user.email),
        "name": safe_decrypt(user.name),
        "phone": safe_decrypt(user.phone),
        "user_type": user.user_type,
        "verification_level": user.verification_level,
        "relation_to_deceased": user.relation_to_deceased,
        "role": get_role_by_user_id(user.id, user),
        "default_room_id": getattr(user, "default_room_id", None),
        "provider": provider or None,
        "is_family_member": is_family_member,
        "account_kind": "family_member" if is_family_member else "owner",
    }

@router.post("/login")
def login(payload: LoginRequest, db: Session = Depends(get_db)):
    print(f"\n[DEBUG] 로그인 시도: ID={payload.login_id}, Email={payload.email}")
    
    query = db.query(User)
    login_id = payload.login_id.strip() if payload.login_id else ""

    if login_id:
        user = query.filter(User.login_id == login_id).first()
    elif payload.user_id:
        user = query.filter(User.id == payload.user_id).first()
    elif payload.email:
        user = find_user_by_email(db, payload.email)
    else:
        print("[DEBUG] 실패: 아이디 미입력")
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="아이디를 입력해 주세요.")

    if not user:
        print(f"[DEBUG] 실패: 사용자를 찾을 수 없음 (입력: {login_id or payload.email})")
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="올바른 사용자의 아이디와 패스워드를 입력해 주세요.",
        )

    print(f"[DEBUG] 사용자 찾음! DB ID: {user.login_id}, 비밀번호 검증 시작...")

    try:
        password_matches = verify_password(payload.password, user.password)
    except InvalidPasswordHashError as exc:
        print(f"[DEBUG] 실패: 해시 형식 오류")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="저장된 비밀번호 해시 형식이 올바르지 않습니다.",
        ) from exc

    if not password_matches:
        print(f"[DEBUG] 실패: 비밀번호 불일치 (입력: {payload.password})")
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="올바른 사용자의 아이디와 패스워드를 입력해 주세요.",
        )

    print(f"[DEBUG] 성공: 로그인 완료")
    
    # ... (성공 시 로직)
    from app.models.memorial_room import MemorialRoom as _MRoom
    user_rooms = db.query(_MRoom).filter(
        _MRoom.owner_user_id == user.id,
        _MRoom.is_active == True,
        _MRoom.deleted_at.is_(None),
    ).order_by(_MRoom.id.desc()).all()
    rooms_list = [{"id": r.id, "title": r.title, "template": r.template} for r in user_rooms]

    default_room_id = getattr(user, "default_room_id", None)
    if not default_room_id and len(rooms_list) == 1:
        default_room_id = rooms_list[0]["id"]

    _role = get_role_by_user_id(user.id, user)
    access_token  = create_access_token(user.id, _role)
    refresh_token = create_refresh_token(user.id)

    return {
        "user": {
            **serialize_user(user),
            "default_room_id": default_room_id,
            "role":          _role,
            "access_token": access_token,
            "refresh_token": refresh_token,
        },
        "rooms": rooms_list,
        "default_room_id": default_room_id,
        "access_token":  access_token,
        "refresh_token": refresh_token,
        "token_type":    "bearer",
    }


@router.get("/check-login-id", summary="아이디 중복 확인")
def check_login_id(
    login_id: str = Query(..., description="확인할 아이디"),
    db: Session = Depends(get_db),
):
    """회원가입 전 아이디 사용 가능 여부. 인증 불필요."""
    lid = (login_id or "").strip()
    if not lid:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="아이디를 입력해 주세요.")
    if not _LOGIN_ID_RE.fullmatch(lid):
        return {
            "available": False,
            "login_id": lid,
            "reason": "invalid_format",
            "message": "아이디는 영문/숫자/밑줄(_) 4~20자로 입력해 주세요.",
        }
    exists = db.query(User.id).filter(User.login_id == lid).first() is not None
    if exists:
        return {
            "available": False,
            "login_id": lid,
            "reason": "taken",
            "message": "이미 사용 중인 아이디입니다.",
        }
    return {
        "available": True,
        "login_id": lid,
        "reason": "ok",
        "message": "사용 가능한 아이디입니다.",
    }


@router.post("/signup", response_model=LoginResponse, status_code=status.HTTP_201_CREATED)
def signup(payload: SignupRequest, db: Session = Depends(get_db)):
    import hashlib as _hashlib
    from sqlalchemy.exc import IntegrityError

    login_id = (payload.login_id or "").strip()
    if not login_id:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="아이디를 입력해 주세요.")
    if not _LOGIN_ID_RE.fullmatch(login_id):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="아이디는 영문/숫자/밑줄(_) 4~20자로 입력해 주세요.",
        )
    if payload.password != payload.password_confirm:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="비밀번호 확인이 일치하지 않습니다.")
    if len(payload.password or "") < 8:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="비밀번호는 8자 이상이어야 합니다.")

    name = (payload.name or "").strip()
    phone = (payload.phone or "").strip()
    email_raw = (payload.email or "").strip()
    if not name:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="이름을 입력해 주세요.")
    phone_digits = "".join(ch for ch in phone if ch.isdigit())
    if phone_digits.startswith("82") and len(phone_digits) >= 11:
        phone_digits = "0" + phone_digits[2:]
    if len(phone_digits) < 10:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="휴대폰 번호를 입력해 주세요.")
    if not email_raw:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="이메일을 입력해 주세요.")
    if not payload.agree_service_terms or not payload.agree_privacy_policy or not payload.agree_privacy:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="필수 약관(서비스 이용약관, 개인정보 처리방침, 개인정보 수집·이용)에 동의해 주세요.",
        )

    email_norm = email_raw.lower()
    email_hash = _hashlib.sha256(email_norm.encode("utf-8")).hexdigest()

    if db.query(User).filter(User.login_id == login_id).first():
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="이미 사용 중인 아이디입니다.")
    if db.query(User).filter(User.email_hash == email_hash).first():
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="이미 가입된 이메일입니다.")

    provider = (payload.provider or "local").strip() or "local"
    provider_id = (payload.provider_id or "").strip() or login_id

    user = User(
        login_id=login_id,
        password=hash_password(payload.password),
        name=encrypt_text(name),
        phone=encrypt_text(phone) if phone else None,
        email=encrypt_text(email_norm),
        address=encrypt_text(payload.address.strip()) if payload.address and payload.address.strip() else None,
        email_hash=email_hash,
        provider=provider,
        provider_id=provider_id,
        user_type=(payload.user_type or "visitor").strip() or "visitor",
        verification_level=(payload.verification_level or "level1_view").strip() or "level1_view",
        relation_to_deceased=(payload.relation_to_deceased or "").strip(),
        created_at=datetime.utcnow(),
    )
    now = datetime.utcnow()
    user.terms_agreed_at = now
    user.privacy_agreed_at = now
    user.marketing_agreed_at = now if payload.agree_marketing else None
    user.terms_version = (payload.terms_version or "").strip() or None
    db.add(user)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        # 동시 가입 등으로 유니크 충돌 시 사용자 친화적 409
        if db.query(User).filter(User.login_id == login_id).first():
            raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="이미 사용 중인 아이디입니다.")
        if db.query(User).filter(User.email_hash == email_hash).first():
            raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="이미 가입된 이메일입니다.")
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="이미 등록된 계정 정보가 있습니다.")
    db.refresh(user)

    try:
        from app.services.consultation_flow import (
            add_admin_signup_notices,
            collect_admin_contacts,
            link_consultations_on_signup,
        )
        from app.services.notify import notify_admin_member_joined, notify_admin_member_joined_sms
        linked = link_consultations_on_signup(db, user)
        if linked:
            for row in linked:
                add_admin_signup_notices(db, row, user.login_id)
            db.commit()
            admin_emails, admin_phones = collect_admin_contacts(db)
            for row in linked:
                try:
                    notify_admin_member_joined(row, user.login_id, extra_emails=admin_emails)
                    notify_admin_member_joined_sms(row, user.login_id, phones=admin_phones)
                except Exception:
                    logger.warning("signup consultation notify failed cid=%s", row.id)
        else:
            logger.info("signup consultation match none user=%s", user.login_id)
    except Exception as exc:
        logger.warning("signup consultation link failed user=%s: %s", user.id, exc)
        db.rollback()

    # 요금제 선택 — 가입 시 무료 구독 활성화, 유료는 결제 유도
    from app.constants.pricing import PLAN_CODES, get_plan, is_paid_plan, SUBSCRIPTION_UPSELL_PLAN_CODE
    from app.services.pricing.subscription_service import activate_free_plan

    selected_plan = (payload.plan_code or "FREE").strip().upper()
    if selected_plan not in PLAN_CODES:
        selected_plan = "FREE"
    try:
        activate_free_plan(db, user.id)
        db.commit()
    except Exception as exc:
        logger.warning("signup free plan activate failed user=%s: %s", user.id, exc)
        db.rollback()

    payment_required = is_paid_plan(selected_plan)
    upsell_plan = SUBSCRIPTION_UPSELL_PLAN_CODE if selected_plan == "FREE" else None
    plan = get_plan(selected_plan)

    _role = get_role_by_user_id(user.id, user)
    access_token = create_access_token(user.id, _role)
    refresh_token = create_refresh_token(user.id)
    user_out = {
        **serialize_user(user),
        "access_token": access_token,
        "refresh_token": refresh_token,
        "selected_plan": selected_plan,
        "plan_name": plan.name if plan else selected_plan,
        "upsell_plan": upsell_plan,
    }
    return {
        "user": user_out,
        "rooms": [],
        "default_room_id": None,
        "selected_plan": selected_plan,
        "payment_required": payment_required,
        "upsell_plan": upsell_plan,
        "access_token": access_token,
        "refresh_token": refresh_token,
        "token_type": "bearer",
    }

@router.post("/find-id")
def find_id(payload: FindIdRequest, db: Session = Depends(get_db)):
    user = find_user_by_name_phone(db, payload.name.strip(), payload.phone.strip())
    if not user:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="일치하는 가입 정보를 찾을 수 없습니다.")
    return {"login_id": user.login_id}

@router.post("/find-password")
def find_password(payload: FindPasswordRequest, db: Session = Depends(get_db)):
    user = find_user_by_name_phone(db, payload.name.strip(), payload.phone.strip())
    if not user or user.login_id != payload.login_id.strip():
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="일치하는 가입 정보를 찾을 수 없습니다.")
    temporary_password = "1234"
    user.password = hash_password(temporary_password)
    db.commit()
    return {"temporary_password": temporary_password, "message": "임시 비밀번호가 발급되었습니다."}

@router.post("/set-default-room")
def set_default_room(
    user_id: int = Query(...),
    room_id: int = Query(...),
    db: Session = Depends(get_db),
):
    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="사용자를 찾을 수 없습니다.")
    from app.models.memorial_room import MemorialRoom as _MRoom
    room = db.query(_MRoom).filter(_MRoom.id == room_id, _MRoom.owner_user_id == user_id).first()
    if not room:
        raise HTTPException(status_code=403, detail="해당 추모관의 소유자가 아닙니다.")
    user.default_room_id = room_id
    db.commit()
    return {"success": True, "default_room_id": room_id}

@router.get("/my-rooms")
def get_my_rooms(
    user_id: int = Query(...),
    db: Session = Depends(get_db),
):
    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="사용자를 찾을 수 없습니다.")
    from app.models.memorial_room import MemorialRoom as _MRoom
    rooms = db.query(_MRoom).filter(
        _MRoom.owner_user_id == user_id,
        _MRoom.is_active == True,
        _MRoom.deleted_at.is_(None),
    ).order_by(_MRoom.id.desc()).all()
    return {
        "rooms": [{"id": r.id, "title": r.title, "template": r.template} for r in rooms],
        "default_room_id": getattr(user, "default_room_id", None) or (rooms[0].id if len(rooms) == 1 else None),
    }

class RefreshRequest(BaseModel):
    refresh_token: str

@router.post("/refresh")
def refresh_token_endpoint(payload: RefreshRequest, db: Session = Depends(get_db)):
    data = verify_token(payload.refresh_token, token_type="refresh")
    user_id = int(data["sub"])
    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="사용자를 찾을 수 없습니다.")
    new_access = create_access_token(user_id, get_role_by_user_id(user_id))
    return {"access_token": new_access, "token_type": "bearer"}

@router.get("/me")
def get_me(user_id: int = Depends(get_current_user_id), db: Session = Depends(get_db)):
    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="사용자를 찾을 수 없습니다.")
    return serialize_user(user)


@router.post("/jesa-sso-token", summary="제사당 SSO 단기 토큰 발급")
def issue_jesa_sso_token(
    payload: JesaSsoTokenRequest,
    user_id: int = Depends(get_current_user_id),
    db: Session = Depends(get_db),
):
    """
    이루소 로그인 사용자 → 제사당(성심 일반/프리미엄) 자동 입장용 JWT.
    제사당 NestJS JWT_SECRET 과 JESA_JWT_SECRET 을 동일하게 맞춰야 합니다.

    일촌 제사당 알림은 입장코드 발번 직후(제사당 클라이언트 → POST /api/app/ilchon/jesa-room-opened)
    에만 보냅니다. 여기서 코드 없이 먼저 보내면 수동 재발송·빈 알림이 생깁니다.
    """
    from app.services.jesa_sso_service import create_jesa_sso_token, normalize_jesa_service_type
    from app.services.pricing.usage_gate_service import (
        list_jesa_access,
        user_has_jesa_pass,
    )

    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="사용자를 찾을 수 없습니다.")

    role = get_role_by_user_id(user.id, user)
    svc = normalize_jesa_service_type(payload.service_type)
    is_trial = bool(payload.trial)

    # 실이용(유료) SSO: 미사용 1회 이용권이 있어야 함 (관리자 제외)
    if not is_trial and role not in ("admin", "staff"):
        if not user_has_jesa_pass(db, user_id, svc):
            access = list_jesa_access(db, user_id)
            pending = access.get("pending_deposits") or []
            if pending:
                raise HTTPException(
                    status_code=status.HTTP_402_PAYMENT_REQUIRED,
                    detail={
                        "code": "JESA_DEPOSIT_PENDING",
                        "message": "입금은 접수됐지만 아직 확인 전입니다. 확인이 완료되면 상차림에 입장할 수 있습니다.",
                        "pending_deposits": pending,
                    },
                )
            raise HTTPException(
                status_code=status.HTTP_402_PAYMENT_REQUIRED,
                detail={
                    "code": "JESA_PASS_REQUIRED",
                    "message": "제사당 1회 이용권 결제가 필요합니다. 이용권을 구매한 뒤 입장해 주세요.",
                },
            )

    result = create_jesa_sso_token(
        user, role, svc, trial=is_trial,
    )
    result["ilchon_notify"] = {
        "deferred": True,
        "reason": "wait_for_jesa_room_code",
    }
    if is_trial:
        result["trial"] = True
    else:
        result["paid"] = True
        result["ticket_type"] = "single_use"
        # 1회 이용권은 SSO 입장 시 소진하지 않음 — 제사 종료 시 consume
        result["consume_on"] = "ritual_end"
    return result

# -- 관리자: login_id로 사용자 조회 (추모관 회원 연결용) ---------------
@router.get("/users/by-login-id")
def get_user_by_login_id(login_id: str = Query(...), db: Session = Depends(get_db)):
    lid = (login_id or "").strip()
    if not lid:
        raise HTTPException(status_code=400, detail="login_id는 필수입니다.")
    user = db.query(User).filter(User.login_id == lid).first()
    if not user:
        raise HTTPException(status_code=404, detail="해당 login_id 회원을 찾을 수 없습니다.")
    if not (user.login_id or "").strip():
        raise HTTPException(status_code=400, detail="아이디가 없는 계정입니다.")
    def _d(v):
        if not v: return ""
        try: return decrypt_text(v)
        except: return v
    return {"id": user.id, "login_id": user.login_id, "name": _d(user.name), "phone": _d(user.phone), "email": _d(user.email)}