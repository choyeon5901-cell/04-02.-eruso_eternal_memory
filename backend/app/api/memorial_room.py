import os
import re
import shutil
from datetime import datetime, timedelta
from typing import List, Optional
from uuid import uuid4

from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, Request, UploadFile, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from pydantic import BaseModel, Field
from sqlalchemy import String, cast, or_, text
from sqlalchemy.orm import Session, undefer

from app.core.date_range import apply_dt_range
from app.db import get_db
from app.models.memorial_room import MemorialRoom
from app.models.memorial_room_change_log import MemorialRoomChangeLog
from app.models.columbarium_slot import ColumbariumSlot
from app.models.columbarium_slot_log import ColumbariumSlotLog
from app.models.sms_notification_outbox import SmsNotificationOutbox
from app.models.user import User
from app.services.auth_service import InvalidPasswordHashError, verify_password
from app.services.pricing.usage_gate_service import enforce_usage_gate


router = APIRouter(prefix="/api/memorial-rooms", tags=["MemorialRooms"])
_bearer_opt = HTTPBearer(auto_error=False)

# __file__ = app/api/memorial_room.py → dirname×2 = backend/app (오류)
# 명시적으로 backend/uploads 경로로 고정
_API_DIR     = os.path.dirname(os.path.abspath(__file__))  # app/api
_APP_DIR     = os.path.dirname(_API_DIR)                   # app
_BACKEND_DIR = os.path.dirname(_APP_DIR)                   # backend
BASE_DIR     = _BACKEND_DIR
UPLOAD_DIR   = os.path.join(_BACKEND_DIR, "uploads")

# 공개화면 좌측 소개 — 전체화면에서 하단 잘림 방지
HERO_DESCRIPTION_MAX_LEN = 200


def normalize_hero_description(value: str | None, *, required: bool = False) -> str | None:
    """description 정규화 — 200자 초과 시 잘라서 저장."""
    if value is None:
        if required:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="고인 소개를 입력해 주세요.",
            )
        return None
    text = str(value).strip()
    if not text:
        if required:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="고인 소개를 입력해 주세요.",
            )
        return None
    if len(text) > HERO_DESCRIPTION_MAX_LEN:
        text = text[:HERO_DESCRIPTION_MAX_LEN]
    return text


class MemorialRoomResponse(BaseModel):
    id: int
    title: str
    # 응답 검증에서 max_length 금지 — 레거시 긴 description 이 있으면 목록 API 전체가 500 남
    description:        str | None = None
    memorial_name:      str | None = None   # 추모관 부제목 (감성 문구)
    middle_description: str | None = None   # 날짜·금언 (HERO 서브텍스트)
    image_url:          str | None = None
    bg_image_url:        str | None = None   # 배경 이미지
    bg_video_url:        str | None   = None   # 배경영상 (정규화 완료)
    bg_video_poster_url: str | None   = None   # 포스터 프레임
    bg_video_duration:   float | None = None   # 초 단위 (Decimal → float 자동 변환)
    bg_video_status:     str | None   = "none" # none|processing|ready|failed
    bg_hero_type:        str | None   = "image" # image | video
    bg_video_limit:      int | None   = 1
    bg_video_used:       int | None   = 0
    bg_videos:           list | None  = None   # list[dict] 멀티 슬롯
    portrait_style:      str | None   = "morning-mist"
    owner_user_id: int | None = None
    owner_name: str | None = None
    owner_login_id: str | None = None
    visitor_message: str | None = None
    template: str | None = "classic"
    scheduled_sms_change_count: int = 0
    # 배경음악
    bgm_url:      str | None = None
    bgm_autoplay: bool | None = True
    bgm_volume:   int | None = 40
    bgm_title:    str | None = None
    bgm_playback_mode: str | None = "sequential"
    bgm_selected_track_id: int | None = None
    bgm_tracks: list | None = None  # list[dict]
    bgm_track_count: int | None = 0
    bgm_max_tracks: int | None = 10
    # 공개 여부 (True=게이트 없이 바로 입장)
    is_public:    bool | None = False
    # 봉안당 안치 위치
    columbarium_name:  str | None = None  # 봉안당명
    columbarium_kind:  str | None = None  # 구분
    columbarium_zone:  str | None = None  # 동
    columbarium_floor: str | None = None  # 층
    columbarium_row:   int | None = None  # 행
    columbarium_col:   int | None = None  # 열
    # 고인 정보 (deceased FK)
    deceased_id: int | None = None
    deceased_name: str | None = None
    deceased_birth_date: str | None = None
    deceased_death_date: str | None = None
    deceased_biography: str | None = None
    # 추모 행위 누적
    tribute_candle_count: int = 0
    tribute_incense_count: int = 0
    tribute_flower_count: int = 0
    # 고인 영상·음성 (관리자 승인본 — 공개 추모관 선택 재생)
    deceased_media: list | None = None
    # 목록 뷰어 관점: owner | family | ilchon
    viewer_role: str | None = None

    class Config:
        from_attributes = True


class ImageUrlRequest(BaseModel):
    image_url: str

    # 프론트 camelCase 호환
    actorUserId: int | None = None
    actorVerificationMethod: str | None = None
    actorVerificationCode: str | None = None
    actorVerificationConfirmed: bool = False

    # 백엔드 snake_case 호환
    actor_user_id: int | None = None
    actor_verification_method: str | None = None
    actor_verification_code: str | None = None
    actor_verification_confirmed: bool | None = None

    def resolved_actor_user_id(self) -> int | None:
        return self.actor_user_id or self.actorUserId


class VisitorMessageRequest(BaseModel):
    # snake_case / camelCase 둘 다 허용
    visitor_message: Optional[str] = None
    visitorMessage: Optional[str] = None

    actor_user_id: int | None = None
    actorUserId: int | None = None

    actor_verification_method: str | None = None
    actorVerificationMethod: str | None = None

    actor_verification_code: str | None = None
    actorVerificationCode: str | None = None

    actor_verification_confirmed: bool | None = None
    actorVerificationConfirmed: bool | None = None

    def resolved_message(self) -> str:
        return (self.visitor_message or self.visitorMessage or "").strip()

    def resolved_actor_user_id(self) -> int | None:
        return self.actor_user_id or self.actorUserId


class MemorialRoomAuthenticatedUpdate(BaseModel):
    title: Optional[str] = None
    description: Optional[str] = None  # 저장 시 normalize_hero_description 에서 200자 컷
    template: Optional[str] = None
    portrait_style: Optional[str] = None
    home_layout: Optional[str] = None
    memorial_name: Optional[str] = None
    middle_description: Optional[str] = None
    deceased_name: Optional[str] = None
    deceased_birth_date: Optional[str] = None
    deceased_death_date: Optional[str] = None
    deceased_biography: Optional[str] = None
    columbarium_name: Optional[str] = None
    columbarium_kind: Optional[str] = None
    columbarium_zone: Optional[str] = None
    columbarium_floor: Optional[str] = None
    columbarium_row: Optional[int] = None
    columbarium_col: Optional[int] = None

    # 프론트 camelCase
    memorialName: Optional[str] = None
    middleDescription: Optional[str] = None
    deceasedName: Optional[str] = None
    deceasedBirthDate: Optional[str] = None
    deceasedDeathDate: Optional[str] = None
    deceasedBiography: Optional[str] = None
    homeLayout: Optional[str] = None
    columbariumName: Optional[str] = None
    columbariumKind: Optional[str] = None
    columbariumZone: Optional[str] = None
    columbariumFloor: Optional[str] = None
    columbariumRow: Optional[int] = None
    columbariumCol: Optional[int] = None
    actorUserId: Optional[int] = None
    actorVerificationMethod: Optional[str] = None
    actorVerificationCode: Optional[str] = None
    actorVerificationConfirmed: bool = False

    # 백엔드 snake_case 호환
    actor_user_id: Optional[int] = None
    actor_verification_method: Optional[str] = None
    actor_verification_code: Optional[str] = None
    actor_verification_confirmed: Optional[bool] = None


ALLOWED_TEMPLATES = {
    "classic",
    "modern",
    "garden",
    "minimalist",
    "serene",
    "lantern",
    "hanok",
    "ocean",
    "blossom",
    "inkwash",
    "aurora",
    "sunset",
    "snowfall",
    "rosewood",
    "lotus",
    "starlight",
    "lavender",
    "celadon",
    # 영상 템플릿
    "calm_sea",
    "soft_snow",
    "sky_soar",
    "cloud_pass",
}
ALLOWED_HOME_LAYOUTS = {"monument", "gallery", "cathedral", "yeongjeong", "bugo", "binso", "hansik"}
VALID_PORTRAIT_STYLES = {
    "warm-memory",
    "soft-ivory",
    "quiet-dusk",
    "morning-mist",
    "misty-veil",
    "ink-wash",
    "aurora-silk",
}


def _parse_deceased_date(s: str | None):
    if not s:
        return None
    for fmt in ("%Y-%m-%d", "%Y%m%d", "%Y.%m.%d"):
        try:
            return datetime.strptime(s.strip(), fmt).date()
        except Exception:
            pass
    return None


def _resolve_deceased_name_on_create(
    deceased_name: str | None,
    memorial_name: str | None,
) -> str:
    name = (deceased_name or "").strip()
    if name:
        return name
    mn = (memorial_name or "").strip()
    if mn:
        cleaned = mn.replace("故", "").replace("추모관", "").strip()
        if cleaned:
            return cleaned
    return ""


def _upsert_deceased_for_room(
    db: Session,
    room: MemorialRoom,
    *,
    deceased_name: str,
    deceased_birth_date: str | None = None,
    deceased_death_date: str | None = None,
    deceased_biography: str | None = None,
    owner_user_id: int | None = None,
) -> bool:
    from app.models.deceased import Deceased as _Dec

    name = deceased_name.strip()
    if not name:
        return False

    birth = _parse_deceased_date(deceased_birth_date)
    death = _parse_deceased_date(deceased_death_date)
    # 운영 DB NOT NULL 대비
    if birth is None:
        from datetime import date as _date
        birth = _date(1900, 1, 1)
    if death is None:
        from datetime import date as _date
        death = _date(1900, 1, 1)
    bio = (deceased_biography or "").strip() or None if deceased_biography is not None else None

    if room.deceased_id:
        dec = db.query(_Dec).filter(_Dec.id == room.deceased_id).first()
        if dec:
            changed = False
            if dec.name != name:
                dec.name = name
                changed = True
            if deceased_birth_date is not None and dec.birth_date != birth:
                dec.birth_date = birth
                changed = True
            if deceased_death_date is not None and dec.death_date != death:
                dec.death_date = death
                changed = True
            if deceased_biography is not None and dec.biography != bio:
                dec.biography = bio
                changed = True
            return changed

    dec = _Dec(
        name=name,
        birth_date=birth,
        death_date=death,
        biography=bio,
        owner_id=owner_user_id or room.owner_user_id,
    )
    db.add(dec)
    db.flush()
    room.deceased_id = dec.id
    return True


def _safe_decrypt_user(val: str | None, fallback: str = "") -> str:
    """AES 사용자 PII 복호화. 평문·빈 값은 그대로. 실패 시 fallback."""
    if not val:
        return fallback
    try:
        from app.services.aes256_crypto import decrypt_text
        return decrypt_text(val) or fallback
    except Exception:
        return fallback


def is_admin_user(user: User | None) -> bool:
    if not user:
        return False

    role = (getattr(user, "role", None) or "").strip().lower()
    user_type = (getattr(user, "user_type", None) or "").strip().lower()
    login_id = (getattr(user, "login_id", None) or "").strip().lower()
    name = (getattr(user, "name", None) or "").strip().lower()

    return (
        role in {"admin", "staff", "superadmin", "administrator"}
        or user_type in {"admin", "staff", "superadmin", "administrator"}
        or login_id == "admin"
        or name == "admin"
    )


def _resolve_actor_from_jwt(
    db: Session,
    credentials: HTTPAuthorizationCredentials | None,
) -> User | None:
    """Bearer JWT가 있으면 해당 사용자를 액터로 사용 (관리자 세션 우선)."""
    if not credentials or not credentials.credentials:
        return None
    try:
        from app.services.jwt_service import verify_token
        payload = verify_token(credentials.credentials)
        uid_raw = payload.get("sub")
        if uid_raw is None:
            return None
        uid = int(uid_raw)
        return db.query(User).filter(User.id == uid).first()
    except Exception:
        return None


def verify_room_update_permission(
    db: Session,
    room: MemorialRoom,
    request: MemorialRoomAuthenticatedUpdate,
    credentials: HTTPAuthorizationCredentials | None = None,
) -> User:
    # 1) Authorization Bearer (관리자가 추모관 수정할 때 actorUserId 누락/오타여도 통과)
    actor = _resolve_actor_from_jwt(db, credentials)

    # 2) body actor_user_id
    if actor is None:
        actor_user_id = request.actorUserId or request.actor_user_id
        if actor_user_id is None:
            raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="로그인 사용자 정보가 없습니다.")
        try:
            actor_user_id = int(actor_user_id)
        except (TypeError, ValueError):
            raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="로그인 사용자 정보가 없습니다.")
        actor = db.query(User).filter(User.id == actor_user_id).first()
        if not actor:
            raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="수정 사용자를 찾을 수 없습니다.")

    is_owner = room.owner_user_id is not None and int(room.owner_user_id) == int(actor.id)
    if not is_admin_user(actor) and not is_owner:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="수정 권한이 없습니다.")

    method = (
        request.actorVerificationMethod
        or request.actor_verification_method
        or "login"
    ).strip().lower()
    code = request.actorVerificationCode or request.actor_verification_code
    confirmed = (
        request.actorVerificationConfirmed
        if request.actor_verification_confirmed is None
        else request.actor_verification_confirmed
    )

    # 현재 프론트는 로그인된 사용자 정보로 권한을 넘기고 있으므로 login/password 방식은 권한 검증 후 통과.
    # SMS/Kakao 방식은 기존 PoC 인증번호 규칙을 유지.
    if method in {"sms", "kakao"}:
        if not confirmed:
            raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="인증확인 전입니다.")
        if code != "123456":
            raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="인증번호가 일치하지 않습니다.")

    return actor


def verify_room_write_permission(
    db: Session,
    room: MemorialRoom,
    actor_user_id: int | None,
    credentials: HTTPAuthorizationCredentials | None = None,
) -> User:
    actor = _resolve_actor_from_jwt(db, credentials)

    if actor is None:
        if actor_user_id is None:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="로그인 사용자 정보가 없습니다.",
            )
        try:
            actor_user_id = int(actor_user_id)
        except (TypeError, ValueError):
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="로그인 사용자 정보가 없습니다.",
            )
        actor = db.query(User).filter(User.id == actor_user_id).first()
        if not actor:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="사용자를 찾을 수 없습니다.",
            )

    is_owner = room.owner_user_id is not None and int(room.owner_user_id) == int(actor.id)
    if not is_admin_user(actor) and not is_owner:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="수정 권한이 없습니다.",
        )

    return actor


def is_columbarium_interned(room) -> bool:
    """온라인 추모관과 별개. 봉안당명·동·층·행·열이 모두 있어야 안치."""
    name = (getattr(room, "columbarium_name", None) or "").strip()
    zone = (getattr(room, "columbarium_zone", None) or "").strip()
    floor = (getattr(room, "columbarium_floor", None) or "").strip()
    row = getattr(room, "columbarium_row", None)
    col = getattr(room, "columbarium_col", None)
    return bool(name and zone and floor and row is not None and col is not None)


def internment_action(
    prev: str | None,
    new: str | None,
    column_name: str | None = None,
) -> str:
    col = (column_name or "").strip()
    if col == "동이전":
        return "transfer"
    if col == "타이전":
        return "other"
    if col == "폐기":
        return "dispose"
    p = (prev or "").strip()
    n = (new or "").strip()
    if n and not p:
        return "intern"
    if n == "이전 진행":
        return "transfer"
    if n == "폐기":
        return "dispose"
    if n.startswith("타이전:") or n == "타이전":
        return "other"
    if p and n:
        return "move"
    if p and not n:
        return "clear"
    return "change"


def internment_action_label(action: str) -> str:
    return {
        "intern": "신규안치",
        "transfer": "동이전입실",
        "other": "타이전입실",
        "dispose": "퇴실",
        "move": "동이전입실",
        "clear": "타이전퇴실",
        "change": "변경",
    }.get(action or "", "변경")


def internment_slot_kind_label(kind_code: str) -> str:
    return {
        "안치": "신규안치",
        "동이전출발": "동이전퇴실",
        "동이전도착": "동이전입실",
        "타이전": "타이전 퇴실",
        "폐기": "퇴실",
        "해제": "타이전퇴실",
    }.get((kind_code or "").strip(), kind_code or "변경")


def internment_kind_code(action: str) -> str:
    return internment_action_label(action)


def columbarium_cell_code(zone: str, floor: str, row: int, col: int) -> str:
    return f"{zone}{floor}-{int(row):02d}{int(col):02d}"


def ensure_columbarium_slot(
    db: Session,
    *,
    facility_name: str | None,
    zone: str | None,
    floor: str | None,
    row,
    col,
    facility_key: str | None = None,
):
    """안치실 마스터를 찾고 없으면 만든다. id 가 안치실 번호."""
    try:
        r = int(row)
        c = int(col)
    except (TypeError, ValueError):
        return None
    if r < 1 or c < 1:
        return None
    z, f = _normalize_zone_floor(zone, floor)
    fac = (facility_name or "").strip() or "세종봉안당"
    try:
        found = (
            db.query(ColumbariumSlot)
            .filter(
                ColumbariumSlot.facility_name == fac,
                ColumbariumSlot.zone == z,
                ColumbariumSlot.floor == f,
                ColumbariumSlot.slot_row == r,
                ColumbariumSlot.slot_col == c,
            )
            .first()
        )
    except Exception:
        return None
    if found:
        return found
    slot = ColumbariumSlot(
        facility_name=fac,
        facility_key=(facility_key or None),
        zone=z,
        floor=f,
        slot_row=r,
        slot_col=c,
        cell_code=columbarium_cell_code(z, f, r, c),
    )
    try:
        with db.begin_nested():
            db.add(slot)
            db.flush()
        return slot
    except Exception:
        try:
            return (
                db.query(ColumbariumSlot)
                .filter(
                    ColumbariumSlot.facility_name == fac,
                    ColumbariumSlot.zone == z,
                    ColumbariumSlot.floor == f,
                    ColumbariumSlot.slot_row == r,
                    ColumbariumSlot.slot_col == c,
                )
                .first()
            )
        except Exception:
            return None


def slot_for_room(db: Session, room) -> ColumbariumSlot | None:
    if not is_columbarium_interned(room):
        return None
    return ensure_columbarium_slot(
        db,
        facility_name=getattr(room, "columbarium_name", None),
        zone=getattr(room, "columbarium_zone", None),
        floor=getattr(room, "columbarium_floor", None),
        row=getattr(room, "columbarium_row", None),
        col=getattr(room, "columbarium_col", None),
    )


def slot_id_of(slot) -> int | None:
    if slot is None:
        return None
    try:
        return int(slot.id)
    except (TypeError, ValueError):
        return None


def columbarium_slot_label(room) -> str | None:
    if not is_columbarium_interned(room):
        return None
    name = (getattr(room, "columbarium_name", None) or "").strip()
    zone = (getattr(room, "columbarium_zone", None) or "").strip().upper()[:1]
    floor = (getattr(room, "columbarium_floor", None) or "").strip()[:1]
    try:
        row = int(getattr(room, "columbarium_row"))
        col = int(getattr(room, "columbarium_col"))
    except (TypeError, ValueError):
        return None
    return f"{name} {zone}{floor}-{row:02d}{col:02d}"


def serialize_room(room: MemorialRoom, db=None, *, decrypt_owner: bool = False) -> dict:
    # deceased relationship 또는 직접 쿼리로 고인 정보 취득
    deceased_name       = None
    deceased_birth_date = None
    deceased_death_date = None
    deceased_biography  = None
    owner_name = None
    owner_login_id = None

    dec = getattr(room, "deceased", None)
    if dec is None and db is not None and getattr(room, "deceased_id", None):
        try:
            from app.models.deceased import Deceased as _Dec
            dec = db.query(_Dec).filter(_Dec.id == room.deceased_id).first()
        except Exception:
            pass

    if dec is not None:
        deceased_name       = getattr(dec, "name", None)
        deceased_birth_date = str(dec.birth_date)  if getattr(dec, "birth_date", None)  else None
        deceased_death_date = str(dec.death_date)  if getattr(dec, "death_date", None)  else None
        deceased_biography  = getattr(dec, "biography", None)

    if db is not None and room.owner_user_id:
        try:
            owner = db.query(User).filter(User.id == room.owner_user_id).first()
            if owner:
                owner_name = getattr(owner, "name", None)
                owner_login_id = getattr(owner, "login_id", None)
                if decrypt_owner:
                    owner_name = _safe_decrypt_user(owner_name, "") or None
        except Exception:
            pass

    data = {
        "id":                    room.id,
        "title":                 room.title,
        "description":           room.description,
        "memorial_name":         getattr(room, "memorial_name",      None),
        "middle_description":    getattr(room, "middle_description",  None),
        "image_url":             room.image_url,
        "bg_image_url":           getattr(room, "bg_image_url",         None),
        "bg_video_url":           getattr(room, "bg_video_url",         None),
        "bg_video_poster_url":    getattr(room, "bg_video_poster_url",  None),
        "bg_video_duration":      float(getattr(room, "bg_video_duration", None) or 0) or None,
        "bg_video_status":        getattr(room, "bg_video_status",      "none"),
        "bg_hero_type":           getattr(room, "bg_hero_type",          "image"),
        "bg_video_limit":         1,
        "bg_video_used":          0,
        "bg_videos":              [],
        "portrait_style":         getattr(room, "portrait_style",        "warm-memory") or "warm-memory",
        "home_layout":            getattr(room, "home_layout", "monument") or "monument",
        "owner_user_id":          room.owner_user_id,
        "owner_name":            owner_name,
        "owner_login_id":        owner_login_id,
        "visitor_message":       room.visitor_message,
        "template":              getattr(room, "template", "classic"),
        "bgm_url":               getattr(room, "bgm_url", None),
        "bgm_autoplay":          getattr(room, "bgm_autoplay", True),
        "bgm_volume":            getattr(room, "bgm_volume", 40),
        "bgm_title":             getattr(room, "bgm_title", None),
        # deferred 컬럼 — 마이그레이션 전 Unknown column 방지
        "bgm_playback_mode":     "sequential",
        "bgm_selected_track_id": None,
        "bgm_tracks":            [],
        "bgm_max_tracks":        10,
        "is_public":             bool(getattr(room, "is_public", False)),
        "columbarium_name":      getattr(room, "columbarium_name", None),
        "columbarium_kind":      getattr(room, "columbarium_kind", None),
        "columbarium_zone":      getattr(room, "columbarium_zone", None),
        "columbarium_floor":     getattr(room, "columbarium_floor", None),
        "columbarium_row":       getattr(room, "columbarium_row", None),
        "columbarium_col":       getattr(room, "columbarium_col", None),
        "columbarium_interned":  is_columbarium_interned(room),
        "columbarium_slot_label": columbarium_slot_label(room),
        "deceased_id":           getattr(room, "deceased_id", None),
        "deceased_name":         deceased_name,
        "deceased_birth_date":   deceased_birth_date,
        "deceased_death_date":   deceased_death_date,
        "deceased_biography":    deceased_biography,
        "scheduled_sms_change_count": 0,
        "tribute_candle_count":  int(getattr(room, "tribute_candle_count", 0) or 0),
        "tribute_incense_count": int(getattr(room, "tribute_incense_count", 0) or 0),
        "tribute_flower_count":  int(getattr(room, "tribute_flower_count", 0) or 0),
        "deceased_media":        [],
    }
    if db is not None:
        try:
            from app.services.memorial_bgm import bgm_payload
            data.update(bgm_payload(db, room))
            if db.dirty or db.new:
                db.commit()
        except Exception:
            try:
                db.rollback()
            except Exception:
                pass
        try:
            from app.api.background_video import (
                _heal_active_vs_room,
                _serialize_track,
                _video_limit_for_owner,
                _count_slots,
                _ensure_legacy_migrated,
            )

            _ensure_legacy_migrated(db, room)
            tracks = _heal_active_vs_room(db, room)
            limit = _video_limit_for_owner(db, room)
            used = _count_slots(db, room.id)
            data["bg_video_limit"] = limit
            data["bg_video_used"] = used
            data["bg_videos"] = [_serialize_track(t) for t in tracks]
            # heal 후 room 미러 최신값 반영
            data["bg_video_url"] = getattr(room, "bg_video_url", None)
            data["bg_video_poster_url"] = getattr(room, "bg_video_poster_url", None)
            data["bg_video_status"] = getattr(room, "bg_video_status", "none")
        except Exception:
            pass
        try:
            from app.api.deceased_media import list_approved_for_room
            data["deceased_media"] = list_approved_for_room(db, room.id)
        except Exception:
            data["deceased_media"] = []
    return data


def save_image(image: UploadFile | None) -> str | None:
    if not image:
        return None

    os.makedirs(UPLOAD_DIR, exist_ok=True)
    filename = f"{uuid4()}_{image.filename}"
    filepath = os.path.join(UPLOAD_DIR, filename)

    with open(filepath, "wb") as buffer:
        shutil.copyfileobj(image.file, buffer)

    return f"uploads/{filename}"


def verify_actor(
    db: Session,
    actor_user_id: int,
    actor_password: str | None = None,
    actor_verification_method: str | None = None,
    actor_verification_code: str | None = None,
    actor_verification_confirmed: bool = False,
) -> User:
    user = db.query(User).filter(User.id == actor_user_id).first()
    if not user:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="수정 인증 사용자를 찾을 수 없습니다.")

    method = (actor_verification_method or "").strip().lower()
    if method in {"kakao", "sms"}:
        if not actor_verification_confirmed:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="인증확인 전입니다. 재인증 후 인증확인을 완료해 주세요.",
            )
        if actor_verification_code == "123456":
            return user
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="카카오톡/휴대폰 인증번호가 일치하지 않습니다.")

    if not actor_password:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="카카오톡 또는 휴대폰 인증이 필요합니다.")

    try:
        password_matches = verify_password(actor_password, user.password)
    except InvalidPasswordHashError as exc:
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail="비밀번호 해시 형식이 올바르지 않습니다.") from exc

    if not password_matches:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="수정 인증 비밀번호가 일치하지 않습니다.")

    return user


def add_change_log(
    db: Session,
    room_id: int,
    actor_user_id: int,
    section_name: str,
    column_name: str,
    previous_value: str | None,
    new_value: str | None,
    reason: str | None = None,
    columbarium_slot_id: int | None = None,
):
    note = (reason or "").strip() or None
    kwargs = dict(
        memorial_room_id=room_id,
        actor_user_id=actor_user_id,
        section_name=section_name,
        column_name=column_name,
        previous_value=previous_value,
        new_value=new_value,
        previous_title=previous_value if column_name == "title" else None,
        new_title=new_value if column_name == "title" else None,
        previous_description=previous_value if column_name == "description" else None,
        new_description=new_value if column_name == "description" else None,
    )
    if hasattr(MemorialRoomChangeLog, "change_reason"):
        kwargs["change_reason"] = note
    if hasattr(MemorialRoomChangeLog, "columbarium_slot_id") and columbarium_slot_id:
        kwargs["columbarium_slot_id"] = int(columbarium_slot_id)
    db.add(MemorialRoomChangeLog(**kwargs))


def _room_display_title(room) -> str:
    if room is None:
        return "빈칸"
    title = (getattr(room, "title", None) or "").strip()
    if title:
        return title
    rid = getattr(room, "id", None)
    return f"추모관 #{rid}" if rid else "빈칸"


def add_slot_log(
    db: Session,
    *,
    slot_id: int | None,
    actor_user_id: int,
    action: str,
    kind_code: str,
    memorial_room_id: int | None = None,
    previous_room_id: int | None = None,
    new_room_id: int | None = None,
    previous_label: str | None = None,
    new_label: str | None = None,
    reason: str | None = None,
    changed_at: datetime | None = None,
):
    """안치실 기준 이력. slot_id 없으면 칸을 만든 뒤 남긴다."""
    if not slot_id:
        return None
    kwargs = dict(
        columbarium_slot_id=int(slot_id),
        memorial_room_id=memorial_room_id,
        actor_user_id=int(actor_user_id),
        action=(action or "vacate")[:20],
        kind_code=(kind_code or "해제")[:20],
        previous_room_id=previous_room_id,
        new_room_id=new_room_id,
        previous_label=(previous_label or "빈칸")[:200],
        new_label=(new_label or "빈칸")[:200],
        change_reason=(reason or "").strip() or None,
    )
    if changed_at is not None:
        kwargs["changed_at"] = changed_at
    row = ColumbariumSlotLog(**kwargs)
    db.add(row)
    return row


_SLOT_LABEL_RE = re.compile(
    r"(?P<fac>.+?)[\s:]+(?P<zone>[A-Ca-c])(?P<floor>[123])-(?P<row>\d{2})(?P<col>\d{2})\s*$"
)


def parse_internment_slot_label(label: str | None) -> dict | None:
    text = (label or "").strip()
    if not text or text in ("이전 진행", "폐기", "빈칸"):
        return None
    if text.startswith("타이전:"):
        return None
    m = _SLOT_LABEL_RE.search(text)
    if not m:
        return None
    return {
        "facility_name": m.group("fac").strip(),
        "zone": m.group("zone").upper(),
        "floor": m.group("floor"),
        "row": int(m.group("row")),
        "col": int(m.group("col")),
    }


def _slot_id_from_label(db: Session, label: str | None) -> int | None:
    parsed = parse_internment_slot_label(label)
    if not parsed:
        return None
    slot = ensure_columbarium_slot(db, **parsed)
    return slot_id_of(slot)


def ensure_columbarium_slot_logs_table(db: Session) -> None:
    db.execute(text(
        "CREATE TABLE IF NOT EXISTS columbarium_slot_logs ("
        "id INT NOT NULL AUTO_INCREMENT,"
        "columbarium_slot_id INT NOT NULL,"
        "memorial_room_id INT NULL,"
        "actor_user_id INT NOT NULL,"
        "action VARCHAR(20) NOT NULL,"
        "kind_code VARCHAR(20) NOT NULL,"
        "previous_room_id INT NULL,"
        "new_room_id INT NULL,"
        "previous_label VARCHAR(200) NULL,"
        "new_label VARCHAR(200) NULL,"
        "change_reason TEXT NULL,"
        "changed_at DATETIME NULL DEFAULT CURRENT_TIMESTAMP,"
        "PRIMARY KEY (id),"
        "KEY idx_csl_slot (columbarium_slot_id, id)"
        ") ENGINE=InnoDB DEFAULT CHARSET=utf8mb4"
    ))
    db.flush()


def _slot_log_exists(db: Session, slot_id: int, kind_code: str, room_id, changed_at) -> bool:
    q = db.query(ColumbariumSlotLog).filter(
        ColumbariumSlotLog.columbarium_slot_id == int(slot_id),
        ColumbariumSlotLog.kind_code == kind_code,
    )
    if room_id:
        q = q.filter(ColumbariumSlotLog.memorial_room_id == int(room_id))
    if changed_at is not None:
        q = q.filter(ColumbariumSlotLog.changed_at == changed_at)
    return q.first() is not None


def backfill_slot_logs_from_room_logs(db: Session) -> int:
    """추모관 안치 이력을 안치실 이력으로 채운다. 이미 있으면 건너뛴다."""
    ensure_columbarium_slot_logs_table(db)
    room_logs = (
        db.query(MemorialRoomChangeLog)
        .filter(MemorialRoomChangeLog.section_name.in_(("봉안당안치", "봉안당위치")))
        .order_by(MemorialRoomChangeLog.id.asc())
        .all()
    )
    added = 0
    transfer_keys = {
        (int(log.memorial_room_id or 0), (log.previous_value or "").strip())
        for log in room_logs
        if internment_action(log.previous_value, log.new_value, getattr(log, "column_name", None)) == "transfer"
    }

    def _write(*, slot_id, action, kind_code, room, actor_id, prev_label, new_label, reason, changed_at, prev_rid=None, new_rid=None):
        nonlocal added
        if not slot_id:
            return
        rid = getattr(room, "id", None)
        if _slot_log_exists(db, slot_id, kind_code, rid, changed_at):
            return
        add_slot_log(
            db,
            slot_id=slot_id,
            actor_user_id=actor_id or 0,
            action=action,
            kind_code=kind_code,
            memorial_room_id=rid,
            previous_room_id=prev_rid,
            new_room_id=new_rid,
            previous_label=prev_label,
            new_label=new_label,
            reason=reason,
            changed_at=changed_at,
        )
        added += 1

    rooms_cache = {}
    for log in room_logs:
        act = internment_action(log.previous_value, log.new_value, getattr(log, "column_name", None))
        if act == "change":
            continue
        rid = int(log.memorial_room_id or 0)
        room = rooms_cache.get(rid)
        if room is None and rid:
            room = db.query(MemorialRoom).filter(MemorialRoom.id == rid).first()
            rooms_cache[rid] = room
        title = _room_display_title(room)
        actor_id = log.actor_user_id
        reason = getattr(log, "change_reason", None)
        at = log.changed_at
        prev_v = (log.previous_value or "").strip()
        new_v = (log.new_value or "").strip()
        origin_id = _slot_id_from_label(db, prev_v)
        dest_id = _slot_id_from_label(db, new_v)

        if act == "intern" and dest_id:
            _write(slot_id=dest_id, action="occupy", kind_code="안치", room=room, actor_id=actor_id,
                   prev_label="빈칸", new_label=title, reason=reason, changed_at=at, new_rid=rid or None)
        elif act == "transfer" and origin_id:
            _write(slot_id=origin_id, action="vacate", kind_code="동이전출발", room=room, actor_id=actor_id,
                   prev_label=title, new_label="빈칸", reason=reason, changed_at=at, prev_rid=rid or None)
        elif act == "move":
            if dest_id:
                _write(slot_id=dest_id, action="occupy", kind_code="동이전도착", room=room, actor_id=actor_id,
                       prev_label="빈칸", new_label=title, reason=reason, changed_at=at, new_rid=rid or None)
            if origin_id and (rid, prev_v) not in transfer_keys:
                _write(slot_id=origin_id, action="vacate", kind_code="동이전출발", room=room, actor_id=actor_id,
                       prev_label=title, new_label="빈칸", reason=reason, changed_at=at, prev_rid=rid or None)
        elif act == "clear" and origin_id:
            _write(slot_id=origin_id, action="vacate", kind_code="해제", room=room, actor_id=actor_id,
                   prev_label=title, new_label="빈칸", reason=reason, changed_at=at, prev_rid=rid or None)
        elif act == "other" and origin_id:
            _write(slot_id=origin_id, action="vacate", kind_code="타이전", room=room, actor_id=actor_id,
                   prev_label=title, new_label=new_v or "빈칸", reason=reason, changed_at=at, prev_rid=rid or None)
        elif act == "dispose" and origin_id:
            _write(slot_id=origin_id, action="vacate", kind_code="폐기", room=room, actor_id=actor_id,
                   prev_label=title, new_label="폐기", reason=reason, changed_at=at, prev_rid=rid or None)
    if added:
        db.commit()
    return added


def schedule_change_sms(
    db: Session,
    room: MemorialRoom,
    actor_user_id: int,
    change_count: int,
):
    if change_count <= 0:
        return

    recipient_user_ids = {actor_user_id}
    if room.owner_user_id:
        recipient_user_ids.add(room.owner_user_id)

    message = f"추모공간 '{room.title}' 정보가 {change_count}건 변경되었습니다. 변경이력대장을 확인해 주세요."
    scheduled_at = datetime.utcnow() + timedelta(days=1)
    for recipient_user_id in recipient_user_ids:
        db.add(
            SmsNotificationOutbox(
                memorial_room_id=room.id,
                actor_user_id=actor_user_id,
                recipient_user_id=recipient_user_id,
                change_count=change_count,
                message=message,
                scheduled_at=scheduled_at,
            )
        )


@router.post("/", status_code=status.HTTP_201_CREATED)
async def create_room(
    request: Request,
    db: Session = Depends(get_db),
    credentials: HTTPAuthorizationCredentials | None = Depends(_bearer_opt),
):
    """
    추모관 생성 — JSON 또는 multipart/form-data 모두 지원.
    Form() 시그니처와 JSON Body를 섞으면 FastAPI가 본문 파싱에서 실패하므로
    content-type 별로 Request에서 직접 파싱한다.
    """
    content_type = (request.headers.get("content-type") or "").lower()

    final_title = None
    final_description = None
    final_owner_user_id = None
    owner_login_id = ""
    final_image_url = None
    final_memorial_name = None
    final_middle_description = None
    final_bg_video_url = None
    final_deceased_video_url = None
    deceased_name = None
    deceased_birth_date = None
    deceased_death_date = None
    deceased_biography = None
    image_upload: UploadFile | None = None

    try:
        if "application/json" in content_type:
            payload = await request.json()
            if not isinstance(payload, dict):
                payload = {}
            final_title = payload.get("title")
            final_description = payload.get("description")
            final_owner_user_id = payload.get("owner_user_id") or payload.get("ownerUserId")
            owner_login_id = (payload.get("owner_login_id") or payload.get("ownerLoginId") or "").strip()
            final_image_url = payload.get("image_url") or payload.get("imageUrl")
            final_memorial_name = payload.get("memorial_name") or payload.get("memorialName")
            final_middle_description = payload.get("middle_description") or payload.get("middleDescription")
            final_bg_video_url = payload.get("bg_video_url") or payload.get("bgVideoUrl")
            final_deceased_video_url = (
                payload.get("deceased_video_url")
                or payload.get("deceasedVideoUrl")
                or payload.get("video_url")
                or payload.get("videoUrl")
            )
            deceased_name = payload.get("deceased_name") or payload.get("deceasedName")
            deceased_birth_date = payload.get("deceased_birth_date") or payload.get("deceasedBirthDate")
            deceased_death_date = payload.get("deceased_death_date") or payload.get("deceasedDeathDate")
            deceased_biography = payload.get("deceased_biography") or payload.get("deceasedBiography")
        else:
            form = await request.form()
            final_title = form.get("title")
            final_description = form.get("description")
            raw_owner = form.get("owner_user_id") or form.get("ownerUserId")
            try:
                final_owner_user_id = int(raw_owner) if raw_owner not in (None, "") else None
            except (TypeError, ValueError):
                final_owner_user_id = None
            owner_login_id = str(form.get("owner_login_id") or form.get("ownerLoginId") or "").strip()
            final_image_url = form.get("image_url") or form.get("imageUrl")
            final_memorial_name = form.get("memorial_name") or form.get("memorialName")
            final_middle_description = form.get("middle_description") or form.get("middleDescription")
            final_bg_video_url = form.get("bg_video_url") or form.get("bgVideoUrl")
            final_deceased_video_url = (
                form.get("deceased_video_url")
                or form.get("deceasedVideoUrl")
                or form.get("video_url")
                or form.get("videoUrl")
            )
            deceased_name = form.get("deceased_name") or form.get("deceasedName")
            deceased_birth_date = form.get("deceased_birth_date") or form.get("deceasedBirthDate")
            deceased_death_date = form.get("deceased_death_date") or form.get("deceasedDeathDate")
            deceased_biography = form.get("deceased_biography") or form.get("deceasedBiography")
            maybe_image = form.get("image")
            if maybe_image is not None and hasattr(maybe_image, "filename") and maybe_image.filename:
                image_upload = maybe_image  # type: ignore[assignment]
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"요청 본문을 읽을 수 없습니다: {exc}",
        ) from exc

    if not final_title or not str(final_title).strip():
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail="title is required")

    if owner_login_id:
        owner = db.query(User).filter(User.login_id == owner_login_id).first()
        if not owner:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"login_id '{owner_login_id}' 회원을 찾을 수 없습니다.",
            )
        if not (owner.login_id or "").strip():
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="아이디(login_id)가 없는 회원에는 추모관을 연결할 수 없습니다.",
            )
        final_owner_user_id = owner.id
    elif final_owner_user_id:
        try:
            final_owner_user_id = int(final_owner_user_id)
        except (TypeError, ValueError):
            raise HTTPException(status_code=422, detail="owner_user_id가 올바르지 않습니다.")
        owner = db.query(User).filter(User.id == final_owner_user_id).first()
        if not owner:
            raise HTTPException(status_code=404, detail="owner_user_id 회원을 찾을 수 없습니다.")
        if not (owner.login_id or "").strip():
            raise HTTPException(
                status_code=400,
                detail="아이디(login_id)가 없는 회원에는 추모관을 연결할 수 없습니다.",
            )
        final_owner_user_id = owner.id
    else:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="owner_login_id(회원 아이디)가 필요합니다. login_id로 회원을 지정해 주세요.",
        )

    resolved_deceased = _resolve_deceased_name_on_create(
        str(deceased_name) if deceased_name is not None else None,
        str(final_memorial_name) if final_memorial_name is not None else None,
    )
    if not resolved_deceased:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="고인 성함(deceased_name)은 필수입니다.",
        )
    deceased_name = resolved_deceased
    if not final_memorial_name:
        final_memorial_name = f"故 {resolved_deceased}"

    # 요금제 한도 — 관리자 대행 생성도 소유자 한도 적용 (SHARE=2 등)
    try:
        enforce_usage_gate(
            db,
            user_id=int(final_owner_user_id),
            memorial_id=None,
            action="MEMORIAL_CREATE",
        )
    except HTTPException:
        raise
    except Exception as gate_exc:
        # 게이트 조회 실패 시에도 활성 방 수로 한도 재확인 (우회 방지)
        import logging
        logging.getLogger("eruso.memorial").warning(
            "MEMORIAL_CREATE usage gate error, fallback count check: %s", gate_exc
        )
        try:
            from app.constants.pricing import get_plan_features, is_unlimited_limit
            from app.services.pricing.subscription_service import get_effective_plan_code
            from app.services.pricing.usage_gate_service import _count_active_memorials

            _plan = get_effective_plan_code(db, int(final_owner_user_id))
            _feat = get_plan_features(_plan) or get_plan_features("FREE")
            _lim = int(getattr(_feat, "memorial_rooms", 1) or 1)
            try:
                from app.models.user import User as _U
                _u = db.query(_U).filter(_U.id == int(final_owner_user_id)).first()
                _extra = max(0, int(getattr(_u, "memorial_room_extra", 0) or 0)) if _u else 0
            except Exception:
                _extra = 0
            if not is_unlimited_limit(_lim):
                _lim = _lim + _extra
            _cur = int(_count_active_memorials(db, int(final_owner_user_id)))
            if not is_unlimited_limit(_lim) and _cur >= _lim:
                raise HTTPException(
                    status_code=status.HTTP_403_FORBIDDEN,
                    detail={
                        "code": "USAGE_LIMIT_EXCEEDED",
                        "action": "MEMORIAL_CREATE",
                        "limit": _lim,
                        "current": _cur,
                        "plan_code": _plan,
                        "message": (
                            f"현재 요금제의 추모관 한도({_lim}개)를 초과했습니다. "
                            f"현재 {_cur}개 사용 중."
                        ),
                    },
                )
        except HTTPException:
            raise
        except Exception as fallback_exc:
            logging.getLogger("eruso.memorial").warning(
                "MEMORIAL_CREATE fallback limit check failed: %s", fallback_exc
            )

    try:
        from app.models.deceased import Deceased as _Dec
        from sqlalchemy import inspect as sa_inspect, insert as sa_insert
        from datetime import date as _date

        # 운영 DB: deceased.birth_date / death_date 가 NOT NULL 인 경우가 있음
        birth_val = _parse_deceased_date(
            str(deceased_birth_date) if deceased_birth_date is not None else None
        )
        death_val = _parse_deceased_date(
            str(deceased_death_date) if deceased_death_date is not None else None
        )
        if birth_val is None:
            birth_val = _date(1900, 1, 1)
        if death_val is None:
            death_val = _date(1900, 1, 1)

        dec = _Dec(
            name=deceased_name.strip()[:50],
            birth_date=birth_val,
            death_date=death_val,
            biography=(str(deceased_biography).strip() if deceased_biography else None) or None,
            owner_id=final_owner_user_id,
        )
        db.add(dec)
        db.flush()
        deceased_id = dec.id

        saved_image = None
        if image_upload is not None:
            saved_image = save_image(image_upload)

        tribute_video = str(final_deceased_video_url or "").strip()
        if not tribute_video:
            tribute_video = str(final_bg_video_url or "").strip()
            if tribute_video:
                # 구버전 상담 개설은 추모 영상을 bg_video_url 로 보냄 → 고인 미디어로만 연결
                final_bg_video_url = None

        values = {
            "title": str(final_title).strip()[:100],
            "description": normalize_hero_description(
                str(final_description) if final_description is not None else None
            ),
            "middle_description": str(final_middle_description) if final_middle_description else None,
            "memorial_name": str(final_memorial_name) if final_memorial_name else None,
            "owner_user_id": final_owner_user_id,
            "image_url": saved_image or (str(final_image_url) if final_image_url else None),
            "bg_video_url": str(final_bg_video_url) if final_bg_video_url else None,
            "deceased_id": deceased_id,
            "template": "classic",
            "portrait_style": "morning-mist",
            "home_layout": "monument",
            "bg_video_status": "none",
            "bg_hero_type": "image",
            "is_public": False,
            "is_active": True,
            # 추모관 생성 ≠ 봉안당 안치. 안치는 배치도에서 칸 저장 시에만 채움.
            "columbarium_name": None,
            "columbarium_kind": None,
            "columbarium_zone": None,
            "columbarium_floor": None,
            "columbarium_row": None,
            "columbarium_col": None,
        }
        # 운영 DB에 아직 없는 컬럼(home_layout 등)은 INSERT에서 제외
        risky_new_cols = {
            "home_layout", "portrait_style", "bg_video_status", "bg_hero_type",
            "is_public", "is_active",
        }
        try:
            existing_cols = {
                c["name"] for c in sa_inspect(db.get_bind()).get_columns("memorial_rooms")
            }
            if existing_cols:
                values = {k: v for k, v in values.items() if k in existing_cols}
            else:
                values = {k: v for k, v in values.items() if k not in risky_new_cols}
        except Exception:
            values = {k: v for k, v in values.items() if k not in risky_new_cols}

        # SQLAlchemy insert()는 Column.default 컬럼을 자동 포함 → DB에 없는 home_layout 등으로 500.
        # 존재하는 컬럼만 raw INSERT.
        from sqlalchemy import text as sa_text
        col_sql = ", ".join(f"`{k}`" for k in values.keys())
        val_sql = ", ".join(f":{k}" for k in values.keys())
        result = db.execute(
            sa_text(f"INSERT INTO memorial_rooms ({col_sql}) VALUES ({val_sql})"),
            values,
        )
        new_id = getattr(result, "lastrowid", None) or None
        if not new_id:
            row = db.execute(
                sa_text(
                    "SELECT id FROM memorial_rooms WHERE owner_user_id=:oid AND title=:title "
                    "ORDER BY id DESC LIMIT 1"
                ),
                {"oid": final_owner_user_id, "title": values["title"]},
            ).first()
            new_id = int(row[0]) if row else None
        if not new_id:
            raise RuntimeError("추모관 ID를 확인할 수 없습니다.")

        if tribute_video:
            try:
                from app.api.deceased_media import attach_apply_deceased_video
                actor = _resolve_actor_from_jwt(db, credentials)
                attach_apply_deceased_video(
                    db,
                    room_id=int(new_id),
                    video_url=tribute_video,
                    uploaded_by=(int(actor.id) if actor else int(final_owner_user_id)),
                    title="추모 영상",
                )
            except Exception as media_exc:
                import logging
                logging.getLogger("eruso.memorial").warning(
                    "consultation tribute video attach failed room=%s: %s", new_id, media_exc
                )

        db.commit()

        # ORM 재조회 없이 응답 구성 (home_layout 등 미배포 컬럼 SELECT 회피)
        owner_login = owner_login_id or None
        owner_name = None
        try:
            ow = db.query(User).filter(User.id == final_owner_user_id).first()
            if ow:
                owner_login = getattr(ow, "login_id", None) or owner_login
                owner_name = _safe_decrypt_user(getattr(ow, "name", None), "") or None
        except Exception:
            pass

        return {
            "id": int(new_id),
            "title": values.get("title"),
            "description": values.get("description"),
            "memorial_name": values.get("memorial_name"),
            "middle_description": values.get("middle_description"),
            "image_url": values.get("image_url"),
            "bg_image_url": None,
            "bg_video_url": values.get("bg_video_url"),
            "bg_video_poster_url": None,
            "bg_video_duration": None,
            "bg_video_status": values.get("bg_video_status", "none"),
            "bg_hero_type": values.get("bg_hero_type", "image"),
            "portrait_style": values.get("portrait_style", "morning-mist"),
            "home_layout": values.get("home_layout", "monument"),
            "owner_user_id": final_owner_user_id,
            "owner_name": owner_name,
            "owner_login_id": owner_login,
            "visitor_message": None,
            "template": values.get("template", "classic"),
            "bgm_url": None,
            "bgm_autoplay": True,
            "bgm_volume": 40,
            "bgm_title": None,
            "is_public": bool(values.get("is_public", False)),
            "columbarium_name": None,
            "columbarium_kind": None,
            "columbarium_zone": None,
            "columbarium_floor": None,
            "columbarium_row": None,
            "columbarium_col": None,
            "columbarium_interned": False,
            "columbarium_slot_label": None,
            "deceased_id": deceased_id,
            "deceased_name": deceased_name,
            "deceased_birth_date": None,
            "deceased_death_date": None,
            "deceased_biography": None,
            "scheduled_sms_change_count": 0,
        }
    except HTTPException:
        db.rollback()
        raise
    except Exception as exc:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"추모관 저장 실패: {type(exc).__name__}: {exc}",
        ) from exc


@router.get("/", response_model=List[MemorialRoomResponse])
def get_rooms(
    keyword: str = Query("", description="Title or description keyword (legacy)"),
    deceased_name: str = Query("", description="고인 이름"),
    memorial_name: str = Query("", description="추모관 이름"),
    owner_name: str = Query("", description="사용자 이름/로그인ID"),
    room_id: str = Query("", description="추모관 ID"),
    image_status: str = Query("all", description="all, with_image, without_image"),
    date_from: str = Query("", description="YYYY-MM-DD 생성일 시작"),
    date_to: str = Query("", description="YYYY-MM-DD 생성일 종료"),
    current_user_id: int | None = Query(None),
    current_user_role: str = Query("user"),
    db: Session = Depends(get_db),
):
    from app.models.deceased import Deceased as _Dec
    from app.models.family import UserFamilyMember
    from app.models.ilchon import IlchonRelation
    from sqlalchemy import false as sa_false

    query = db.query(MemorialRoom).filter(MemorialRoom.is_active == True)
    shared_role: dict[int, str] = {}

    if current_user_role != "admin":
        if not current_user_id:
            return []
        # 일촌(active)으로 연결된 추모관
        for r in (
            db.query(IlchonRelation)
            .filter(
                IlchonRelation.member_user_id == int(current_user_id),
                IlchonRelation.status == "active",
            )
            .all()
        ):
            shared_role[int(r.room_id)] = (
                "family" if str(r.note or "").startswith("family:") else "ilchon"
            )
        # 가족 초대 연결 — 일촌 누락 시에도 소유자 추모관 노출
        fam_owner_ids = [
            int(f.owner_user_id)
            for f in db.query(UserFamilyMember)
            .filter(
                UserFamilyMember.member_user_id == int(current_user_id),
                UserFamilyMember.status == "active",
            )
            .all()
            if f.owner_user_id
        ]
        if fam_owner_ids:
            for room in (
                db.query(MemorialRoom)
                .filter(
                    MemorialRoom.owner_user_id.in_(fam_owner_ids),
                    MemorialRoom.is_active == True,
                )
                .all()
            ):
                shared_role.setdefault(int(room.id), "family")

        shared_ids = list(shared_role.keys())
        query = query.filter(
            or_(
                MemorialRoom.owner_user_id == int(current_user_id),
                MemorialRoom.id.in_(shared_ids) if shared_ids else sa_false(),
            )
        )

    # 추모관 ID (정확 일치 또는 숫자 부분일치)
    rid = (room_id or "").strip()
    if rid:
        if rid.isdigit():
            query = query.filter(MemorialRoom.id == int(rid))
        else:
            query = query.filter(cast(MemorialRoom.id, String).like(f"%{rid}%"))

    # 추모관 이름 (title / memorial_name)
    mn = (memorial_name or "").strip()
    if mn:
        like = f"%{mn}%"
        conds = [MemorialRoom.title.like(like)]
        if hasattr(MemorialRoom, "memorial_name"):
            conds.append(MemorialRoom.memorial_name.like(like))
        query = query.filter(or_(*conds))

    # 고인 이름
    dn = (deceased_name or "").strip()
    if dn:
        like = f"%{dn}%"
        query = (
            query.outerjoin(_Dec, MemorialRoom.deceased_id == _Dec.id)
            .filter(or_(_Dec.name.like(like), MemorialRoom.description.like(like)))
        )

    # 사용자 이름 / 로그인ID / 사용자 id
    # 관리자: 이름은 DB AES 암호문이라 LIKE 불가 → 복호화 후 매칭. login_id·id는 SQL.
    on = (owner_name or "").strip()
    if on:
        like = f"%{on}%"
        if current_user_role == "admin":
            needle = on.lower()
            match_ids: list[int] = []
            for uid, raw_name, login in (
                db.query(User.id, User.name, User.login_id)
                .filter(User.login_id.isnot(None), User.login_id != "")
                .all()
            ):
                if login and needle in str(login).lower():
                    match_ids.append(int(uid))
                    continue
                if on.isdigit() and int(uid) == int(on):
                    match_ids.append(int(uid))
                    continue
                plain = _safe_decrypt_user(raw_name, "")
                if plain and needle in plain.lower():
                    match_ids.append(int(uid))
            if match_ids:
                query = query.filter(MemorialRoom.owner_user_id.in_(match_ids))
            else:
                query = query.filter(sa_false())
        else:
            owner_conds = [User.name.like(like), User.login_id.like(like)]
            if on.isdigit():
                owner_conds.append(User.id == int(on))
            query = (
                query.outerjoin(User, MemorialRoom.owner_user_id == User.id)
                .filter(or_(*owner_conds))
            )

    if image_status == "with_image":
        query = query.filter(MemorialRoom.image_url.isnot(None), MemorialRoom.image_url != "")
    elif image_status == "without_image":
        query = query.filter(or_(MemorialRoom.image_url.is_(None), MemorialRoom.image_url == ""))

    # 레거시 keyword (제목/설명)
    kw = (keyword or "").strip()
    if kw:
        like = f"%{kw}%"
        query = query.filter(or_(MemorialRoom.title.like(like), MemorialRoom.description.like(like)))

    query = apply_dt_range(query, MemorialRoom.created_at, date_from or None, date_to or None)

    rooms = query.order_by(MemorialRoom.id.desc()).distinct().all()
    out = []
    for room in rooms:
        item = serialize_room(room, db, decrypt_owner=(current_user_role == "admin"))
        if current_user_role == "admin":
            item["viewer_role"] = "admin"
        elif current_user_id and int(room.owner_user_id or 0) == int(current_user_id):
            item["viewer_role"] = "owner"
        else:
            item["viewer_role"] = shared_role.get(int(room.id), "shared")
        out.append(item)
    return out



@router.get("/columbarium-layout")
def get_columbarium_layout(
    zone: str = Query("A", description="동 A|B|C"),
    floor: str = Query("1", description="층 1|2|3"),
    cols: int = Query(10, ge=1, le=20),
    rows: int = Query(6, ge=1, le=20),
    q: str = Query("", description="고인명·추모관명 필터 (배치도 내 검색)"),
    facility_key: str = Query("sejong-columbarium", description="시설 키 (시드·매칭)"),
    facility_name: str = Query("", description="봉안당명 필터 (예: 세종봉안당)"),
    strict: bool = Query(True, description="행·열이 저장된 안치 칸만 표시"),
    db: Session = Depends(get_db),
):
    """
    봉안당 배치도용 공개 API (인증 불필요).

    온라인 추모관(memorial_rooms)과 봉안당 안치는 별개다.
    안치된 방만 올린다. 추모관 생성만으로는 칸에 들어가지 않는다.
    관리자가 봉안당 배치에서 칸을 저장해 행·열이 있는 방만 표시한다.
    """
    from urllib.parse import quote
    from app.models.deceased import Deceased as _Dec

    zone = (zone or "A").strip().upper()[:1] or "A"
    if zone not in ("A", "B", "C"):
        zone = "A"
    floor = (floor or "1").strip()[:1] or "1"
    if floor not in ("1", "2", "3"):
        floor = "1"

    page_size = cols * rows
    zones = ("A", "B", "C")
    floors = ("1", "2", "3")
    try:
        page_index = zones.index(zone) * len(floors) + floors.index(floor)
    except ValueError:
        page_index = 0

    query = db.query(MemorialRoom).filter(MemorialRoom.is_active == True)
    if hasattr(MemorialRoom, "deleted_at"):
        query = query.filter(MemorialRoom.deleted_at.is_(None))

    fac_name = (facility_name or "").strip()
    if not fac_name and "sejong" in (facility_key or "").lower():
        fac_name = "세종봉안당"
    if hasattr(MemorialRoom, "columbarium_name"):
        query = query.filter(
            MemorialRoom.columbarium_name.isnot(None),
            MemorialRoom.columbarium_name != "",
        )
        if fac_name:
            query = query.filter(MemorialRoom.columbarium_name.like(f"%{fac_name}%"))

    keyword = (q or "").strip()
    keyword_l = keyword.lower()

    # 검색어로 전체 목록을 줄이지 않음 — 배치 유지 + 매칭만 표시/점프
    rooms = query.order_by(MemorialRoom.id.asc()).limit(500).all()
    total = len(rooms)
    public_count = sum(1 for room in rooms if bool(getattr(room, "is_public", False)))
    private_count = max(0, total - public_count)

    def _room_text(room) -> str:
        parts = [
            getattr(room, "title", None) or "",
            getattr(room, "memorial_name", None) or "",
            getattr(room, "columbarium_name", None) or "",
        ]
        dec = getattr(room, "deceased", None)
        if dec is None and room.deceased_id:
            try:
                dec = db.query(_Dec).filter(_Dec.id == room.deceased_id).first()
            except Exception:
                dec = None
        if dec is not None:
            parts.append(getattr(dec, "name", None) or "")
        return " ".join(parts).lower()

    def _room_matches(room) -> bool:
        if not keyword_l:
            return False
        return keyword_l in _room_text(room)

    page_count = len(zones) * len(floors)

    def _zone_of(room) -> str:
        z = (getattr(room, "columbarium_zone", None) or "").strip().upper()[:1]
        return z if z in zones else ""

    def _floor_of(room) -> str:
        f = (getattr(room, "columbarium_floor", None) or "").strip()[:1]
        return f if f in floors else ""

    def _slot_of(room):
        """고정 칸 (1-based row/col) — 없으면 None."""
        try:
            r = getattr(room, "columbarium_row", None)
            c = getattr(room, "columbarium_col", None)
        except Exception:
            return None
        if r is None or c is None:
            return None
        try:
            ri, ci = int(r), int(c)
        except (TypeError, ValueError):
            return None
        if ri < 1 or ri > rows or ci < 1 or ci > cols:
            return None
        return ri, ci

    assigned_zone_floor = [r for r in rooms if _zone_of(r) and _floor_of(r)]
    fixed_on_page = {}
    for room in assigned_zone_floor:
        if _zone_of(room) != zone or _floor_of(room) != floor:
            continue
        slot = _slot_of(room)
        if not slot:
            continue
        ri, ci = slot
        idx = (ri - 1) * cols + (ci - 1)
        # 충돌 시 더 작은 id 유지
        prev = fixed_on_page.get(idx)
        if prev is None or int(room.id) < int(prev.id):
            fixed_on_page[idx] = room

    page_cells = dict(fixed_on_page)
    occupied_fixed = set(page_cells.keys())

    def _cell_payload(r_idx: int, c_idx: int, room=None):
        cell_code = f"{r_idx + 1:02d}{c_idx + 1:02d}"
        if room is None:
            return {
                "row": r_idx + 1,
                "col": c_idx + 1,
                "cell_code": cell_code,
                "occupied": False,
                "slot_fixed": False,
                "memorial_room_id": None,
                "name": None,
                "title": None,
                "memorial_name": None,
                "birth": None,
                "death": None,
                "image_url": None,
                "is_public": None,
                "public_label": None,
                "columbarium_name": None,
                "columbarium_kind": None,
                "columbarium_zone": None,
                "columbarium_floor": None,
                "columbarium_row": None,
                "columbarium_col": None,
                "view_path": None,
                "login_path": None,
                "href": None,
                "matched": False,
            }

        dec = getattr(room, "deceased", None)
        if dec is None and room.deceased_id:
            try:
                dec = db.query(_Dec).filter(_Dec.id == room.deceased_id).first()
            except Exception:
                dec = None
        name = (
            (getattr(room, "title", None) or "").strip()
            or f"추모관 #{room.id}"
        )
        deceased_name = (getattr(dec, "name", None) if dec else None)
        is_public = bool(getattr(room, "is_public", False))
        view_path = f"/memorial/{room.id}/view"
        return_to = view_path if is_public else f"/memorial/{room.id}"
        login_path = f"/login?returnTo={quote(return_to, safe='')}"
        slot = _slot_of(room)
        return {
            "row": r_idx + 1,
            "col": c_idx + 1,
            "cell_code": cell_code,
            "occupied": True,
            "slot_fixed": slot is not None and slot == (r_idx + 1, c_idx + 1),
            "memorial_room_id": room.id,
            "name": name,
            "title": room.title,
            "deceased_name": deceased_name,
            "memorial_name": getattr(room, "memorial_name", None),
            "birth": str(dec.birth_date) if dec and getattr(dec, "birth_date", None) else None,
            "death": str(dec.death_date) if dec and getattr(dec, "death_date", None) else None,
            "image_url": room.image_url,
            "is_public": is_public,
            "public_label": "공개" if is_public else "비공개",
            "columbarium_name": getattr(room, "columbarium_name", None),
            "columbarium_kind": getattr(room, "columbarium_kind", None),
            "columbarium_zone": _zone_of(room) or zone,
            "columbarium_floor": _floor_of(room) or floor,
            "columbarium_row": slot[0] if slot else None,
            "columbarium_col": slot[1] if slot else None,
            "view_path": view_path if is_public else None,
            "login_path": None if is_public else login_path,
            "href": view_path if is_public else login_path,
            "matched": _room_matches(room),
        }

    cells = []
    for idx in range(page_size):
        cells.append(_cell_payload(idx // cols, idx % cols, page_cells.get(idx)))

    occupied_on_page = sum(1 for c in cells if c.get("occupied"))
    fixed_on_page_count = sum(1 for c in cells if c.get("slot_fixed"))

    # 검색 결과: 전체 동·층 위치 (프론트에서 해당 화면으로 이동)
    search_hits = []
    if keyword:
        # 현재 페이지에서 이미 배치된 칸 좌표
        on_page_pos = {}
        for idx, room in page_cells.items():
            on_page_pos[int(room.id)] = (idx // cols + 1, idx % cols + 1)

        for room in rooms:
            if not _room_matches(room):
                continue
            z = _zone_of(room) or None
            f = _floor_of(room) or None
            slot = _slot_of(room)
            row = slot[0] if slot else None
            col = slot[1] if slot else None
            if z == zone and f == floor and int(room.id) in on_page_pos:
                row, col = on_page_pos[int(room.id)]
            dec = getattr(room, "deceased", None)
            if dec is None and room.deceased_id:
                try:
                    dec = db.query(_Dec).filter(_Dec.id == room.deceased_id).first()
                except Exception:
                    dec = None
            search_hits.append({
                "memorial_room_id": room.id,
                "name": (
                    (getattr(room, "title", None) or "").strip()
                    or f"추모관 #{room.id}"
                ),
                "zone": z,
                "floor": f,
                "row": row,
                "col": col,
                "on_current_page": bool(z == zone and f == floor and int(room.id) in on_page_pos),
            })
        # 현재 페이지 매칭 → 다른 동·층 순
        search_hits.sort(key=lambda h: (0 if h.get("on_current_page") else 1, h.get("zone") or "Z", h.get("floor") or "9", h.get("memorial_room_id") or 0))

    # 현재 동(A/B/C)의 1~3층별 칸 수 요약
    floor_stats = []
    for f in floors:
        occ = sum(
            1 for r in assigned_zone_floor
            if _zone_of(r) == zone and _floor_of(r) == f
        )
        # 미지정분이 이 층에 보조 배치될 수는 페이지마다 달라서, 현재 층은 실제 배치 수로 보정
        if f == floor:
            occ = occupied_on_page
        floor_stats.append({
            "zone": zone,
            "floor": f,
            "capacity": page_size,
            "occupied": occ,
            "available": max(0, page_size - occ),
        })

    return {
        "facility_key": facility_key or "sejong-columbarium",
        "facility_name": fac_name or None,
        "zone": zone,
        "floor": floor,
        "cols": cols,
        "rows": rows,
        "page_index": page_index,
        "page_count": page_count,
        "total_rooms": total,
        "public_rooms": public_count,
        "private_rooms": private_count,
        "assigned_rooms": len(assigned_zone_floor),
        "fixed_on_page": fixed_on_page_count,
        "occupied_on_page": occupied_on_page,
        "available_on_page": max(0, page_size - occupied_on_page),
        "capacity_on_page": page_size,
        "floor_stats": floor_stats,
        "search_q": keyword or None,
        "search_hits": search_hits,
        "search_hit_count": len(search_hits),
        "strict": strict,
        "source": "memorial_rooms_db_columbarium",
        "cells": cells,
    }


class ColumbariumSlotAssignRequest(BaseModel):
    memorial_room_id: int | None = None
    zone: str = "A"
    floor: str = "1"
    row: int = Field(..., ge=1, le=20)
    col: int = Field(..., ge=1, le=20)
    facility_name: str | None = "세종봉안당"
    columbarium_kind: str | None = "봉안당"
    is_public: bool | None = None
    reason: str | None = None
    change_reason: str | None = None
    # camelCase
    memorialRoomId: int | None = None
    facilityName: str | None = None
    columbariumKind: str | None = None
    isPublic: bool | None = None
    changeReason: str | None = None
    leave_reason: str | None = None
    arrive_reason: str | None = None
    leaveReason: str | None = None
    arriveReason: str | None = None


class ColumbariumSlotClearRequest(BaseModel):
    memorial_room_id: int | None = None
    zone: str | None = None
    floor: str | None = None
    row: int | None = None
    col: int | None = None
    facility_name: str | None = None
    memorialRoomId: int | None = None
    facilityName: str | None = None
    reason: str | None = None
    change_reason: str | None = None
    changeReason: str | None = None
    move_kind: str | None = None
    dest_facility: str | None = None
    transferKind: str | None = None
    destFacility: str | None = None


def _require_admin_actor(
    db: Session,
    credentials: HTTPAuthorizationCredentials | None,
) -> User:
    actor = _resolve_actor_from_jwt(db, credentials)
    if not actor or not is_admin_user(actor):
        raise HTTPException(status_code=403, detail="관리자만 봉안당 칸을 등록·관리할 수 있습니다.")
    return actor


def _require_change_reason(*values: str | None) -> str:
    for raw in values:
        note = (raw or "").strip()
        if note:
            return note[:2000]
    raise HTTPException(status_code=422, detail="변경사유를 입력하세요.")


def _normalize_zone_floor(zone: str | None, floor: str | None) -> tuple[str, str]:
    z = (zone or "A").strip().upper()[:1] or "A"
    if z not in ("A", "B", "C"):
        z = "A"
    f = (floor or "1").strip()[:1] or "1"
    if f not in ("1", "2", "3"):
        f = "1"
    return z, f


def sync_missing_columbarium_slots(
    db: Session,
    *,
    fac_name: str = "세종봉안당",
    facility_key: str = "sejong-columbarium",
    cols: int = 10,
    rows: int = 6,
) -> int:
    """
    봉안당명·동·층은 있는데 행·열이 없는 추모관을
    공개 배치도와 같은 시드로 빈 칸에 고정한다.
    """
    import random

    fac_name = (fac_name or "세종봉안당").strip() or "세종봉안당"
    q = db.query(MemorialRoom).filter(MemorialRoom.is_active == True)
    if hasattr(MemorialRoom, "deleted_at"):
        q = q.filter(MemorialRoom.deleted_at.is_(None))
    if hasattr(MemorialRoom, "columbarium_name"):
        q = q.filter(
            or_(
                MemorialRoom.columbarium_name.like(f"%{fac_name}%"),
                MemorialRoom.columbarium_name.like("%세종%"),
            )
        )
    rooms = q.order_by(MemorialRoom.id.asc()).all()
    page_size = cols * rows
    updated = 0

    def _zone_of(room) -> str:
        z = (getattr(room, "columbarium_zone", None) or "").strip().upper()[:1]
        return z if z in ("A", "B", "C") else ""

    def _floor_of(room) -> str:
        f = (getattr(room, "columbarium_floor", None) or "").strip()[:1]
        return f if f in ("1", "2", "3") else ""

    def _slot_of(room):
        r = getattr(room, "columbarium_row", None)
        c = getattr(room, "columbarium_col", None)
        if r is None or c is None:
            return None
        try:
            ri, ci = int(r), int(c)
        except (TypeError, ValueError):
            return None
        if ri < 1 or ri > rows or ci < 1 or ci > cols:
            return None
        return ri, ci

    for zone in ("A", "B", "C"):
        for floor in ("1", "2", "3"):
            rng = random.Random(f"{facility_key}|{fac_name}")
            page_rooms = [r for r in rooms if _zone_of(r) == zone and _floor_of(r) == floor]
            occupied = set()
            for room in page_rooms:
                slot = _slot_of(room)
                if slot:
                    ri, ci = slot
                    occupied.add((ri - 1) * cols + (ci - 1))
            loose = [r for r in page_rooms if _slot_of(r) is None]
            if not loose:
                continue
            rng.shuffle(loose)
            empty = [i for i in range(page_size) if i not in occupied]
            rng.shuffle(empty)
            for room, idx in zip(loose, empty):
                room.columbarium_name = fac_name
                room.columbarium_kind = getattr(room, "columbarium_kind", None) or "봉안당"
                room.columbarium_zone = zone
                room.columbarium_floor = floor
                room.columbarium_row = idx // cols + 1
                room.columbarium_col = idx % cols + 1
                updated += 1

    if updated:
        db.commit()
    return updated


def _clear_room_slot(room: MemorialRoom) -> None:
    """안치 해제 — 온라인 추모관은 유지하고 봉안당 위치만 비운다."""
    room.columbarium_name = None
    room.columbarium_kind = None
    room.columbarium_zone = None
    room.columbarium_floor = None
    try:
        room.columbarium_row = None
        room.columbarium_col = None
    except Exception:
        pass


@router.post("/columbarium-slot/sync")
def sync_columbarium_slots(
    db: Session = Depends(get_db),
    credentials: HTTPAuthorizationCredentials | None = Depends(_bearer_opt),
    facility_name: str = Query("세종봉안당"),
    facility_key: str = Query("sejong-columbarium"),
    cols: int = Query(10, ge=1, le=20),
    rows: int = Query(6, ge=1, le=20),
):
    """관리자: 이미 안치(봉안당명·동·층)된 방 중 행·열만 없는 칸을 고정. 온라인 전용(미안치)은 건드리지 않음."""
    _require_admin_actor(db, credentials)
    updated = sync_missing_columbarium_slots(
        db,
        fac_name=facility_name,
        facility_key=facility_key,
        cols=cols,
        rows=rows,
    )
    return {"success": True, "updated": updated, "facility_name": facility_name}


@router.post("/columbarium-slot")
def assign_columbarium_slot(
    request: ColumbariumSlotAssignRequest,
    db: Session = Depends(get_db),
    credentials: HTTPAuthorizationCredentials | None = Depends(_bearer_opt),
):
    """관리자: 봉안당 안치 등록·이동. 추모관 레코드는 그대로 두고 현재 칸만 바꾼다."""
    actor = _require_admin_actor(db, credentials)
    ensure_columbarium_slot_logs_table(db)
    room_id = request.memorial_room_id or request.memorialRoomId
    if not room_id:
        raise HTTPException(status_code=422, detail="memorial_room_id가 필요합니다.")

    zone, floor = _normalize_zone_floor(request.zone, request.floor)
    row, col = int(request.row), int(request.col)
    fac_name = (
        (request.facility_name if request.facility_name is not None else request.facilityName)
        or "세종봉안당"
    ).strip() or "세종봉안당"
    kind = (
        (request.columbarium_kind if request.columbarium_kind is not None else request.columbariumKind)
        or "봉안당"
    ).strip() or "봉안당"

    q = db.query(MemorialRoom)
    try:
        q = q.options(
            undefer(MemorialRoom.columbarium_row),
            undefer(MemorialRoom.columbarium_col),
        )
    except Exception:
        pass
    room = q.filter(MemorialRoom.id == room_id).first()
    if not room or not getattr(room, "is_active", True):
        raise HTTPException(status_code=404, detail="추모관을 찾을 수 없습니다.")
    if getattr(room, "deleted_at", None):
        raise HTTPException(status_code=404, detail="삭제된 추모관입니다.")

    prev_label = columbarium_slot_label(room)
    origin_slot_id = slot_id_of(slot_for_room(db, room))
    dest_slot = ensure_columbarium_slot(
        db,
        facility_name=fac_name,
        zone=zone,
        floor=floor,
        row=row,
        col=col,
        facility_key="sejong-columbarium" if "세종" in fac_name else None,
    )
    dest_slot_id = slot_id_of(dest_slot)
    new_label = f"{fac_name} {zone}{floor}-{row:02d}{col:02d}"
    is_move = bool(prev_label) and prev_label != new_label
    leave_reason = None
    arrive_reason = None
    reason = None
    if is_move:
        leave_reason = _require_change_reason(
            request.leave_reason, request.leaveReason
        )
        arrive_reason = _require_change_reason(
            request.arrive_reason, request.arriveReason
        )
        reason = arrive_reason
    else:
        reason = _require_change_reason(
            request.reason,
            request.change_reason,
            request.changeReason,
            request.arrive_reason,
            request.arriveReason,
        )

    # 같은 칸의 다른 안치만 해제 (그 추모관은 삭제하지 않음)
    try:
        occ_q = db.query(MemorialRoom)
        try:
            occ_q = occ_q.options(
                undefer(MemorialRoom.columbarium_row),
                undefer(MemorialRoom.columbarium_col),
            )
        except Exception:
            pass
        occupants = occ_q.filter(
            MemorialRoom.is_active == True,
            MemorialRoom.id != room.id,
            MemorialRoom.columbarium_zone == zone,
            MemorialRoom.columbarium_floor == floor,
            MemorialRoom.columbarium_row == row,
            MemorialRoom.columbarium_col == col,
        ).all()
    except Exception:
        occupants = []
    for other in occupants:
        if fac_name and getattr(other, "columbarium_name", None):
            if fac_name not in str(other.columbarium_name):
                continue
        other_prev = columbarium_slot_label(other)
        other_slot_id = slot_id_of(slot_for_room(db, other)) or dest_slot_id
        _clear_room_slot(other)
        add_change_log(
            db, other.id, actor.id, "봉안당안치", "slot",
            other_prev, None,
            reason=reason,
            columbarium_slot_id=other_slot_id,
        )
        add_slot_log(
            db,
            slot_id=other_slot_id,
            actor_user_id=actor.id,
            action="vacate",
            kind_code="해제",
            memorial_room_id=other.id,
            previous_room_id=other.id,
            new_room_id=None,
            previous_label=_room_display_title(other),
            new_label="빈칸",
            reason=reason,
        )

    room.columbarium_name = fac_name
    room.columbarium_kind = kind
    room.columbarium_zone = zone
    room.columbarium_floor = str(floor)
    room.columbarium_row = int(row)
    room.columbarium_col = int(col)

    pub = request.is_public if request.is_public is not None else request.isPublic
    if pub is not None:
        room.is_public = bool(pub)

    if is_move and leave_reason:
        add_change_log(
            db, room.id, actor.id, "봉안당안치", "동이전",
            prev_label, "이전 진행",
            reason=leave_reason,
            columbarium_slot_id=origin_slot_id,
        )
        add_slot_log(
            db,
            slot_id=origin_slot_id,
            actor_user_id=actor.id,
            action="vacate",
            kind_code="동이전출발",
            memorial_room_id=room.id,
            previous_room_id=room.id,
            new_room_id=None,
            previous_label=_room_display_title(room),
            new_label="빈칸",
            reason=leave_reason,
        )
    add_change_log(
        db, room.id, actor.id, "봉안당안치", "slot",
        prev_label, new_label,
        reason=arrive_reason or reason,
        columbarium_slot_id=dest_slot_id,
    )
    add_slot_log(
        db,
        slot_id=dest_slot_id,
        actor_user_id=actor.id,
        action="occupy",
        kind_code="동이전도착" if is_move else "안치",
        memorial_room_id=room.id,
        previous_room_id=None,
        new_room_id=room.id,
        previous_label="빈칸",
        new_label=_room_display_title(room),
        reason=arrive_reason or reason,
    )
    db.commit()
    db.refresh(room)
    return {
        "success": True,
        "moved": bool(prev_label and prev_label != new_label),
        "room": serialize_room(room, db),
        "slot": {
            "facility_name": fac_name,
            "zone": zone,
            "floor": floor,
            "row": row,
            "col": col,
            "cell_code": f"{row:02d}{col:02d}",
        },
    }


@router.post("/columbarium-slot/clear")
def clear_columbarium_slot(
    request: ColumbariumSlotClearRequest,
    db: Session = Depends(get_db),
    credentials: HTTPAuthorizationCredentials | None = Depends(_bearer_opt),
):
    """관리자: 봉안당 안치만 해제. 추모관은 삭제하지 않는다."""
    actor = _require_admin_actor(db, credentials)
    ensure_columbarium_slot_logs_table(db)
    reason = _require_change_reason(
        request.reason, request.change_reason, request.changeReason
    )
    kind_raw = (request.move_kind or request.transferKind or "").strip().lower()
    dest_fac = (request.dest_facility or request.destFacility or "").strip()
    leave_col = "slot"
    leave_new = None
    if kind_raw in ("other", "타이전"):
        if not dest_fac:
            raise HTTPException(status_code=422, detail="타 이전할 봉안당명을 입력하세요.")
        leave_col = "타이전"
        leave_new = f"타이전:{dest_fac}"
    elif kind_raw in ("dispose", "폐기"):
        leave_col = "폐기"
        leave_new = "폐기"
    room_id = request.memorial_room_id or request.memorialRoomId
    rooms_to_clear = []

    if room_id:
        room = db.query(MemorialRoom).filter(MemorialRoom.id == room_id).first()
        if not room:
            raise HTTPException(status_code=404, detail="추모관을 찾을 수 없습니다.")
        rooms_to_clear = [room]
    else:
        if request.zone is None or request.floor is None or request.row is None or request.col is None:
            raise HTTPException(
                status_code=422,
                detail="memorial_room_id 또는 zone/floor/row/col 이 필요합니다.",
            )
        zone, floor = _normalize_zone_floor(request.zone, request.floor)
        row, col = int(request.row), int(request.col)
        fac_name = (
            (request.facility_name if request.facility_name is not None else request.facilityName)
            or ""
        ).strip()
        try:
            q = db.query(MemorialRoom).filter(
                MemorialRoom.is_active == True,
                MemorialRoom.columbarium_zone == zone,
                MemorialRoom.columbarium_floor == floor,
                MemorialRoom.columbarium_row == row,
                MemorialRoom.columbarium_col == col,
            )
            rooms_to_clear = q.all()
        except Exception:
            rooms_to_clear = []
        if fac_name:
            rooms_to_clear = [
                r for r in rooms_to_clear
                if not getattr(r, "columbarium_name", None)
                or fac_name in str(r.columbarium_name)
            ]

    cleared_ids = []
    for room in rooms_to_clear:
        prev = columbarium_slot_label(room)
        origin_slot_id = slot_id_of(slot_for_room(db, room))
        _clear_room_slot(room)
        add_change_log(
            db, room.id, actor.id, "봉안당안치", leave_col, prev, leave_new,
            reason=reason,
            columbarium_slot_id=origin_slot_id,
        )
        kind_code = "타이전" if leave_col == "타이전" else ("폐기" if leave_col == "폐기" else "해제")
        add_slot_log(
            db,
            slot_id=origin_slot_id,
            actor_user_id=actor.id,
            action="vacate",
            kind_code=kind_code,
            memorial_room_id=room.id,
            previous_room_id=room.id,
            new_room_id=None,
            previous_label=_room_display_title(room),
            new_label="빈칸" if kind_code != "타이전" else (leave_new or "빈칸"),
            reason=reason,
        )
        cleared_ids.append(room.id)

    db.commit()
    return {"success": True, "cleared_room_ids": cleared_ids}


@router.get("/columbarium-slot/logs")
def list_columbarium_internment_logs(
    q: str = Query("", description="추모관·고인·칸·담당자 검색"),
    date_from: str = Query(""),
    date_to: str = Query(""),
    action: str = Query("", description="intern|transfer|other|dispose|move|clear"),
    slot_id: int = Query(0, description="안치실 번호(columbarium_slots.id)"),
    limit: int = Query(500, ge=1, le=1000),
    db: Session = Depends(get_db),
    credentials: HTTPAuthorizationCredentials | None = Depends(_bearer_opt),
):
    """관리자: 봉안당 안치실 변경 이력관리대장."""
    from fastapi.responses import JSONResponse
    from app.models.deceased import Deceased as _Dec

    _require_admin_actor(db, credentials)
    keyword = (q or "").strip()
    want = (action or "").strip().lower()

    query = db.query(MemorialRoomChangeLog).filter(
        MemorialRoomChangeLog.section_name.in_(("봉안당안치", "봉안당위치")),
    )
    query = apply_dt_range(
        query, MemorialRoomChangeLog.changed_at, date_from or None, date_to or None
    )
    if slot_id and hasattr(MemorialRoomChangeLog, "columbarium_slot_id"):
        query = query.filter(MemorialRoomChangeLog.columbarium_slot_id == int(slot_id))
    logs = query.order_by(MemorialRoomChangeLog.id.desc()).limit(int(limit)).all()

    room_ids = {int(log.memorial_room_id) for log in logs if log.memorial_room_id}
    actor_ids = {int(log.actor_user_id) for log in logs if log.actor_user_id}

    rooms_by_id = {}
    if room_ids:
        rooms = db.query(MemorialRoom).filter(MemorialRoom.id.in_(room_ids)).all()
        rooms_by_id = {int(r.id): r for r in rooms}

    deceased_by_id = {}
    dec_ids = {int(r.deceased_id) for r in rooms_by_id.values() if getattr(r, "deceased_id", None)}
    if dec_ids:
        deceased_by_id = {
            int(d.id): d
            for d in db.query(_Dec).filter(_Dec.id.in_(dec_ids)).all()
        }

    actors_by_id = {}
    if actor_ids:
        actors_by_id = {
            int(u.id): u
            for u in db.query(User).filter(User.id.in_(actor_ids)).all()
        }

    slot_ids = {
        int(log.columbarium_slot_id)
        for log in logs
        if getattr(log, "columbarium_slot_id", None)
    }
    slots_by_id = {}
    if slot_ids:
        try:
            slots_by_id = {
                int(s.id): s
                for s in db.query(ColumbariumSlot).filter(ColumbariumSlot.id.in_(slot_ids)).all()
            }
        except Exception:
            slots_by_id = {}

    items = []
    counts = {
        "intern": 0, "transfer": 0, "other": 0, "dispose": 0,
        "move": 0, "clear": 0, "change": 0,
    }
    for log in logs:
        act = internment_action(
            log.previous_value, log.new_value, getattr(log, "column_name", None)
        )
        counts[act] = counts.get(act, 0) + 1
        if want and act != want:
            continue
        room = rooms_by_id.get(int(log.memorial_room_id or 0))
        dec = None
        if room and getattr(room, "deceased_id", None):
            dec = deceased_by_id.get(int(room.deceased_id))
        actor = actors_by_id.get(int(log.actor_user_id or 0))
        actor_login = (getattr(actor, "login_id", None) or "").strip() if actor else ""
        actor_name = ""
        if actor:
            actor_name = _safe_decrypt_user(getattr(actor, "name", None), "") or ""
        title = (getattr(room, "title", None) or "") if room else ""
        deceased_name = (getattr(dec, "name", None) or "") if dec else ""
        prev_v = log.previous_value or ""
        new_v = log.new_value or ""
        reason_v = (getattr(log, "change_reason", None) or "").strip()
        slot = slots_by_id.get(int(getattr(log, "columbarium_slot_id", 0) or 0))
        slot_no = int(slot.id) if slot else (getattr(log, "columbarium_slot_id", None) or None)
        slot_code = (getattr(slot, "cell_code", None) or "") if slot else ""
        hay = " ".join([
            title, deceased_name, prev_v, new_v, reason_v, actor_login, actor_name,
            internment_action_label(act), internment_kind_code(act),
            str(log.memorial_room_id or ""), str(getattr(log, "column_name", None) or ""),
            str(slot_no or ""), slot_code,
        ]).lower()
        if keyword and keyword.lower() not in hay:
            continue
        items.append({
            "id": log.id,
            "changed_at": log.changed_at.isoformat() if log.changed_at else None,
            "action": act,
            "action_label": internment_action_label(act),
            "kind_code": internment_kind_code(act),
            "memorial_room_id": log.memorial_room_id,
            "columbarium_slot_id": slot_no,
            "slot_cell_code": slot_code or None,
            "room_title": title,
            "deceased_name": deceased_name,
            "previous_value": prev_v or None,
            "new_value": new_v or None,
            "change_reason": reason_v or None,
            "actor_user_id": log.actor_user_id,
            "actor_login_id": actor_login or None,
            "actor_name": actor_name or None,
        })

    payload = {
        "items": items,
        "total": len(items),
        "counts": counts,
        "from": date_from or None,
        "to": date_to or None,
    }
    return JSONResponse(content=payload, headers={"Cache-Control": "no-store"})


@router.get("/columbarium-slot/slot-logs")
def list_columbarium_slot_logs(
    q: str = Query("", description="안치실번호·칸·추모관·담당자 검색"),
    date_from: str = Query(""),
    date_to: str = Query(""),
    action: str = Query("", description="occupy|vacate"),
    kind: str = Query("", description="안치|동이전출발|동이전도착|타이전|폐기|해제"),
    slot_id: int = Query(0, description="안치실 번호"),
    limit: int = Query(500, ge=1, le=1000),
    db: Session = Depends(get_db),
    credentials: HTTPAuthorizationCredentials | None = Depends(_bearer_opt),
):
    """관리자: 봉안당 안치실 기준 이력관리대장."""
    from fastapi.responses import JSONResponse

    _require_admin_actor(db, credentials)
    keyword = (q or "").strip()
    want_action = (action or "").strip().lower()
    want_kind = (kind or "").strip()

    ensure_columbarium_slot_logs_table(db)
    backfill_slot_logs_from_room_logs(db)
    query = db.query(ColumbariumSlotLog)
    query = apply_dt_range(
        query, ColumbariumSlotLog.changed_at, date_from or None, date_to or None
    )
    if slot_id:
        query = query.filter(ColumbariumSlotLog.columbarium_slot_id == int(slot_id))
    logs = query.order_by(ColumbariumSlotLog.id.desc()).limit(int(limit)).all()

    slot_ids = {int(log.columbarium_slot_id) for log in logs if log.columbarium_slot_id}
    room_ids = set()
    actor_ids = {int(log.actor_user_id) for log in logs if log.actor_user_id}
    for log in logs:
        for rid in (log.memorial_room_id, log.previous_room_id, log.new_room_id):
            if rid:
                room_ids.add(int(rid))

    slots_by_id = {}
    if slot_ids:
        slots_by_id = {
            int(s.id): s
            for s in db.query(ColumbariumSlot).filter(ColumbariumSlot.id.in_(slot_ids)).all()
        }
    rooms_by_id = {}
    if room_ids:
        rooms_by_id = {
            int(r.id): r
            for r in db.query(MemorialRoom).filter(MemorialRoom.id.in_(room_ids)).all()
        }
    actors_by_id = {}
    if actor_ids:
        actors_by_id = {
            int(u.id): u
            for u in db.query(User).filter(User.id.in_(actor_ids)).all()
        }

    counts = {
        "occupy": 0, "vacate": 0,
        "안치": 0, "동이전출발": 0, "동이전도착": 0, "타이전": 0, "폐기": 0, "해제": 0,
    }
    items = []
    for log in logs:
        act = (log.action or "").strip()
        kind_code = (log.kind_code or "").strip()
        counts[act] = counts.get(act, 0) + 1
        if kind_code:
            counts[kind_code] = counts.get(kind_code, 0) + 1
        if want_action and act != want_action:
            continue
        if want_kind and kind_code != want_kind:
            continue
        slot = slots_by_id.get(int(log.columbarium_slot_id or 0))
        actor = actors_by_id.get(int(log.actor_user_id or 0))
        actor_login = (getattr(actor, "login_id", None) or "").strip() if actor else ""
        actor_name = ""
        if actor:
            actor_name = _safe_decrypt_user(getattr(actor, "name", None), "") or ""
        cell = (getattr(slot, "cell_code", None) or "") if slot else ""
        fac = (getattr(slot, "facility_name", None) or "") if slot else ""
        room = rooms_by_id.get(int(log.memorial_room_id or 0))
        room_title = _room_display_title(room) if room else (log.new_label if act == "occupy" else log.previous_label)
        hay = " ".join([
            str(log.columbarium_slot_id or ""), cell, fac,
            log.previous_label or "", log.new_label or "",
            log.change_reason or "", kind_code, internment_slot_kind_label(kind_code), act,
            actor_login, actor_name, str(log.memorial_room_id or ""),
            room_title or "",
        ]).lower()
        if keyword and keyword.lower() not in hay:
            continue
        items.append({
            "id": log.id,
            "changed_at": log.changed_at.isoformat() if log.changed_at else None,
            "action": act,
            "action_label": "입실" if act == "occupy" else "퇴실",
            "kind_code": kind_code or None,
            "kind_label": internment_slot_kind_label(kind_code),
            "columbarium_slot_id": log.columbarium_slot_id,
            "slot_cell_code": cell or None,
            "facility_name": fac or None,
            "memorial_room_id": log.memorial_room_id,
            "room_title": room_title if room else None,
            "previous_room_id": log.previous_room_id,
            "new_room_id": log.new_room_id,
            "previous_label": log.previous_label or "빈칸",
            "new_label": log.new_label or "빈칸",
            "change_reason": (log.change_reason or "").strip() or None,
            "actor_user_id": log.actor_user_id,
            "actor_login_id": actor_login or None,
            "actor_name": actor_name or None,
        })

    return JSONResponse(
        content={
            "items": items,
            "total": len(items),
            "counts": counts,
            "from": date_from or None,
            "to": date_to or None,
        },
        headers={"Cache-Control": "no-store"},
    )


@router.get("/public", response_model=List[MemorialRoomResponse])
def get_public_rooms(
    q: str = Query("", description="추모관 제목/고인명 검색어"),
    db: Session = Depends(get_db),
):
    """공개 추모관 목록 (인증 불필요). 홈페이지·키오스크 공용.
    is_public=True 만 반환. q 로 title / memorial_name / 고인명 검색.
    """
    from app.models.deceased import Deceased as _Dec

    query = db.query(MemorialRoom).filter(MemorialRoom.is_active == True)

    # is_public 컬럼이 있는 경우만 필터 적용
    if hasattr(MemorialRoom, "is_public"):
        query = query.filter(MemorialRoom.is_public == True)

    keyword = q.strip()
    if keyword:
        like = f"%{keyword}%"
        conds = [MemorialRoom.title.like(like)]
        if hasattr(MemorialRoom, "memorial_name"):
            conds.append(MemorialRoom.memorial_name.like(like))
        conds.append(_Dec.name.like(like))
        query = (
            query.outerjoin(_Dec, MemorialRoom.deceased_id == _Dec.id)
            .filter(or_(*conds))
        )

    # 이전 limit(50) 때문에 전체 공개분이 잘리던 문제 방지
    rooms = query.order_by(MemorialRoom.id.desc()).limit(500).all()
    return [serialize_room(r, db) for r in rooms]


@router.get("/public-search")
def public_search_rooms(
    deceased_name: str = Query("", description="고인 성함"),
    deceased_birth_date: str = Query("", description="생년월일 YYYYMMDD 또는 YYYY-MM-DD"),
    db: Session = Depends(get_db),
):
    """게스트 입장용 공개 추모관 검색 (비로그인 접근 가능).
    공개관만 items에 넣고, 비공개만 매칭되면 has_private_match로 안내한다.
    """
    from fastapi.responses import JSONResponse

    name = deceased_name.strip()
    if not name:
        raise HTTPException(status_code=400, detail="고인 성함을 입력해 주세요.")

    from app.models.deceased import Deceased as _Dec
    # deceased 테이블에서 이름으로 검색
    dec_query = db.query(_Dec).filter(_Dec.name.like(f"%{name}%"))

    # 생년월일 필터 (6자리 YYMMDD / 8자리 YYYYMMDD / YYYY-MM-DD 모두 지원)
    birth_str = deceased_birth_date.strip().replace("-", "").replace(".", "")
    if birth_str:
        from datetime import datetime as _dt
        birth_dt = None
        if len(birth_str) == 8:
            try:
                birth_dt = _dt.strptime(birth_str, "%Y%m%d").date()
            except Exception:
                pass
        elif len(birth_str) == 6:
            # YYMMDD → 1900년대/2000년대 추론 (50년 기준)
            try:
                yy = int(birth_str[:2])
                century = 1900 if yy >= 25 else 2000
                birth_dt = _dt.strptime(f"{century + yy}{birth_str[2:]}", "%Y%m%d").date()
            except Exception:
                pass
        if birth_dt:
            dec_query = dec_query.filter(_Dec.birth_date == birth_dt)

    deceased_ids = [d.id for d in dec_query.all()]
    if not deceased_ids:
        return JSONResponse(
            content={
                "items": [],
                "has_private_match": False,
                "match": "none",
            },
            headers={"Cache-Control": "no-store"},
        )

    rooms = (
        db.query(MemorialRoom)
        .filter(
            MemorialRoom.is_active == True,
            MemorialRoom.deceased_id.in_(deceased_ids),
        )
        .order_by(MemorialRoom.id.desc())
        .all()
    )
    if not rooms:
        return JSONResponse(
            content={
                "items": [],
                "has_private_match": False,
                "match": "none",
            },
            headers={"Cache-Control": "no-store"},
        )

    public_rooms = []
    private_count = 0
    for r in rooms:
        if getattr(r, "is_public", False):
            public_rooms.append(serialize_room(r, db))
        else:
            private_count += 1

    if public_rooms:
        match = "public"
    elif private_count > 0:
        match = "private_only"
    else:
        match = "none"

    return JSONResponse(
        content={
            "items": public_rooms,
            "has_private_match": private_count > 0,
            "match": match,
        },
        headers={"Cache-Control": "no-store"},
    )


@router.get("/{room_id}", response_model=MemorialRoomResponse)
def get_room(room_id: int, db: Session = Depends(get_db)):
    room = (
        db.query(MemorialRoom)
        .filter(MemorialRoom.id == room_id)
        .filter(MemorialRoom.is_active == True)
        .first()
    )

    if not room:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Room not found")

    # 방문 집계는 공개관 전용 POST /api/public/memorial-rooms/{id}/visit 에서만 수행
    # (관리자·소유자 상세 조회는 외부 방문으로 치지 않음)
    return serialize_room(room, db)


class TributeRequest(BaseModel):
    """공개 추모관 추모 행위: candle | incense | flower"""
    type: str


_TRIBUTE_COLUMNS = {
    "candle": "tribute_candle_count",
    "incense": "tribute_incense_count",
    "flower": "tribute_flower_count",
}


@router.post("/{room_id}/tributes")
def post_tribute(room_id: int, body: TributeRequest, db: Session = Depends(get_db)):
    """촛불·향·꽃 추모 행위 1회 누적 (비로그인 허용)."""
    kind = (body.type or "").strip().lower()
    col = _TRIBUTE_COLUMNS.get(kind)
    if not col:
        raise HTTPException(status_code=400, detail="type은 candle, incense, flower 중 하나여야 합니다.")

    room = (
        db.query(MemorialRoom)
        .filter(MemorialRoom.id == room_id, MemorialRoom.is_active == True)
        .first()
    )
    if not room:
        raise HTTPException(status_code=404, detail="Room not found")

    from sqlalchemy import text as sa_text
    from app.services.tribute_events import ensure_tribute_events_table, insert_tribute_event

    db.execute(
        sa_text(
            f"UPDATE memorial_rooms SET `{col}` = COALESCE(`{col}`, 0) + 1 "
            "WHERE id = :rid AND is_active = 1"
        ),
        {"rid": room_id},
    )
    db.commit()
    try:
        ensure_tribute_events_table(db)
        insert_tribute_event(db, room_id, kind)
        db.commit()
    except Exception:
        try:
            db.rollback()
        except Exception:
            pass
    row = db.execute(
        sa_text(
            "SELECT tribute_candle_count, tribute_incense_count, tribute_flower_count "
            "FROM memorial_rooms WHERE id = :rid"
        ),
        {"rid": room_id},
    ).first()
    return {
        "ok": True,
        "type": kind,
        "tribute_candle_count": int(row[0] or 0) if row else 0,
        "tribute_incense_count": int(row[1] or 0) if row else 0,
        "tribute_flower_count": int(row[2] or 0) if row else 0,
    }


@router.put("/{room_id}", response_model=MemorialRoomResponse)
def update_room(
    room_id: int,
    title: str | None = Form(None),
    description: str | None = Form(None),
    template: str | None = Form(None),
    actor_user_id: str | None = Form(None),
    actor_password: str | None = Form(None),
    actor_verification_method: str | None = Form(None),
    actor_verification_code: str | None = Form(None),
    actor_verification_confirmed: bool = Form(False),
    image: UploadFile | None = File(None),
    # 고인 정보 수정
    deceased_name: str | None = Form(None),
    deceased_birth_date: str | None = Form(None),
    deceased_death_date: str | None = Form(None),
    deceased_biography: str | None = Form(None),
    db: Session = Depends(get_db),
):
    room = db.query(MemorialRoom).filter(MemorialRoom.id == room_id).first()
    if not room:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Room not found")

    try:
        parsed_actor_user_id = int(actor_user_id or "")
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="수정 인증 사용자 정보가 올바르지 않습니다.") from exc

    actor = verify_actor(
        db,
        parsed_actor_user_id,
        actor_password,
        actor_verification_method,
        actor_verification_code,
        actor_verification_confirmed,
    )

    next_title = title if title is not None else room.title
    next_description = (
        normalize_hero_description(description)
        if description is not None
        else room.description
    )
    next_template = template if template is not None else getattr(room, 'template', 'classic')
    change_count = 0

    if room.title != next_title:
        add_change_log(db, room.id, actor.id, "상세정보", "title", room.title, next_title)
        room.title = next_title
        change_count += 1

    if room.description != next_description:
        add_change_log(db, room.id, actor.id, "상세정보", "description", room.description, next_description)
        room.description = next_description
        change_count += 1

    if getattr(room, 'template', 'classic') != next_template:
        add_change_log(db, room.id, actor.id, "템플릿변경", "template", getattr(room, 'template', 'classic'), next_template)
        room.template = next_template
        change_count += 1
        prev_bg = getattr(room, "bg_image_url", None)
        if prev_bg:
            add_change_log(db, room.id, actor.id, "템플릿변경", "bg_image_url", prev_bg, None)
            room.bg_image_url = None
            change_count += 1
        if getattr(room, "bg_hero_type", "image") != "image":
            add_change_log(
                db, room.id, actor.id, "템플릿변경", "bg_hero_type",
                getattr(room, "bg_hero_type", None), "image",
            )
            room.bg_hero_type = "image"
            change_count += 1

    image_url = save_image(image)
    if image_url:
        add_change_log(db, room.id, actor.id, "대표추모사진등록", "image_url", room.image_url, image_url)
        room.image_url = image_url
        change_count += 1

    # deceased 정보 수정 or 신규 생성
    if deceased_name and deceased_name.strip():
        _upsert_deceased_for_room(
            db,
            room,
            deceased_name=deceased_name,
            deceased_birth_date=deceased_birth_date,
            deceased_death_date=deceased_death_date,
            deceased_biography=deceased_biography,
        )

    schedule_change_sms(db, room, actor.id, change_count)
    db.commit()
    db.refresh(room)
    response = serialize_room(room, db)
    response["scheduled_sms_change_count"] = change_count
    return response


@router.put("/{room_id}/authenticated", response_model=MemorialRoomResponse)
def update_room_authenticated(
    room_id: int,
    request: MemorialRoomAuthenticatedUpdate,
    db: Session = Depends(get_db),
    credentials: HTTPAuthorizationCredentials | None = Depends(_bearer_opt),
):
    room = db.query(MemorialRoom).filter(MemorialRoom.id == room_id).first()
    if not room:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Room not found")

    actor = verify_room_update_permission(db, room, request, credentials)

    change_count = 0

    if request.title is not None:
        next_title = request.title.strip()
        # 템플릿/스타일만 변경할 때 빈 title 로 실패하지 않도록 — 비어 있으면 무시
        if next_title and room.title != next_title:
            add_change_log(db, room.id, actor.id, "상세정보", "title", room.title, next_title)
            room.title = next_title
            change_count += 1

    if request.description is not None:
        next_description = normalize_hero_description(request.description)
        # 빈 설명은 무시 (템플릿·사진스타일만 적용 시 기존 설명 유지)
        if next_description and room.description != next_description:
            add_change_log(db, room.id, actor.id, "상세정보", "description", room.description, next_description)
            room.description = next_description
            change_count += 1

    if request.template is not None:
        next_template = request.template.strip()
        if next_template not in ALLOWED_TEMPLATES:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="지원하지 않는 템플릿입니다.")

        current_template = getattr(room, "template", None) or "classic"
        if current_template != next_template:
            add_change_log(db, room.id, actor.id, "템플릿변경", "template", current_template, next_template)
            room.template = next_template
            change_count += 1
        # 적용 버튼 = 해당 양식 비주얼 강제 반영 (커스텀 배경이 양식 이미지를 가리지 않도록)
        prev_bg = getattr(room, "bg_image_url", None)
        if prev_bg:
            add_change_log(db, room.id, actor.id, "템플릿변경", "bg_image_url", prev_bg, None)
            room.bg_image_url = None
            change_count += 1
        if getattr(room, "bg_hero_type", "image") != "image":
            add_change_log(
                db, room.id, actor.id, "템플릿변경", "bg_hero_type",
                getattr(room, "bg_hero_type", None), "image",
            )
            room.bg_hero_type = "image"
            change_count += 1

    if request.portrait_style is not None:
        next_style = request.portrait_style.strip()
        if next_style not in VALID_PORTRAIT_STYLES:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="지원하지 않는 사진 스타일입니다.")
        current_style = getattr(room, "portrait_style", None) or "morning-mist"
        if current_style != next_style:
            add_change_log(db, room.id, actor.id, "사진스타일", "portrait_style", current_style, next_style)
            room.portrait_style = next_style
            change_count += 1

    next_home_layout = request.home_layout or request.homeLayout
    if next_home_layout is not None:
        layout_id = next_home_layout.strip()
        if layout_id not in ALLOWED_HOME_LAYOUTS:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="지원하지 않는 홈 레이아웃입니다.")
        current_layout = getattr(room, "home_layout", None) or "monument"
        if current_layout != layout_id:
            add_change_log(db, room.id, actor.id, "홈레이아웃", "home_layout", current_layout, layout_id)
            room.home_layout = layout_id
            change_count += 1

    memorial_name = request.memorial_name or request.memorialName
    if memorial_name is not None:
        next_memorial = memorial_name.strip()
        current_memorial = getattr(room, "memorial_name", None) or ""
        if next_memorial and current_memorial != next_memorial:
            add_change_log(db, room.id, actor.id, "상세정보", "memorial_name", current_memorial, next_memorial)
            room.memorial_name = next_memorial
            change_count += 1

    middle_desc = (
        request.middle_description
        if request.middle_description is not None
        else request.middleDescription
    )
    if middle_desc is not None:
        next_middle = middle_desc.strip()
        current_middle = getattr(room, "middle_description", None) or ""
        if current_middle != next_middle:
            add_change_log(db, room.id, actor.id, "상세정보", "middle_description", current_middle, next_middle)
            room.middle_description = next_middle or None
            change_count += 1

    def _apply_columb_field(attr: str, next_val: Optional[str], label: str):
        nonlocal change_count
        if next_val is None:
            return
        cleaned = next_val.strip() or None
        if attr == "columbarium_zone" and cleaned:
            cleaned = cleaned.upper()[:1]
        if attr == "columbarium_floor" and cleaned:
            cleaned = cleaned[:1]
        current = getattr(room, attr, None) or None
        if current != cleaned:
            add_change_log(db, room.id, actor.id, "봉안당위치", attr, current, cleaned,
                           columbarium_slot_id=slot_id_of(slot_for_room(db, room)))
            setattr(room, attr, cleaned)
            change_count += 1

    def _apply_columb_int(attr: str, next_val: Optional[int]):
        nonlocal change_count
        if next_val is None:
            return
        try:
            cleaned = int(next_val)
        except (TypeError, ValueError):
            return
        if cleaned < 1:
            cleaned = None
        current = getattr(room, attr, None)
        if current != cleaned:
            add_change_log(
                db, room.id, actor.id, "봉안당위치", attr,
                None if current is None else str(current),
                None if cleaned is None else str(cleaned),
                columbarium_slot_id=slot_id_of(slot_for_room(db, room)),
            )
            setattr(room, attr, cleaned)
            change_count += 1

    _apply_columb_field(
        "columbarium_name",
        request.columbarium_name if request.columbarium_name is not None else request.columbariumName,
        "봉안당명",
    )
    _apply_columb_field(
        "columbarium_kind",
        request.columbarium_kind if request.columbarium_kind is not None else request.columbariumKind,
        "구분",
    )
    _apply_columb_field(
        "columbarium_zone",
        request.columbarium_zone if request.columbarium_zone is not None else request.columbariumZone,
        "동",
    )
    _apply_columb_field(
        "columbarium_floor",
        request.columbarium_floor if request.columbarium_floor is not None else request.columbariumFloor,
        "층",
    )
    _apply_columb_int(
        "columbarium_row",
        request.columbarium_row if request.columbarium_row is not None else request.columbariumRow,
    )
    _apply_columb_int(
        "columbarium_col",
        request.columbarium_col if request.columbarium_col is not None else request.columbariumCol,
    )

    deceased_name = request.deceased_name or request.deceasedName
    deceased_birth = request.deceased_birth_date or request.deceasedBirthDate
    deceased_death = request.deceased_death_date or request.deceasedDeathDate
    deceased_bio = (
        request.deceased_biography
        if request.deceased_biography is not None
        else request.deceasedBiography
    )
    if deceased_name is not None:
        dn = deceased_name.strip()
        if not dn:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="고인 성함은 비워둘 수 없습니다.",
            )
        if _upsert_deceased_for_room(
            db,
            room,
            deceased_name=dn,
            deceased_birth_date=deceased_birth,
            deceased_death_date=deceased_death,
            deceased_biography=deceased_bio,
        ):
            change_count += 1

    schedule_change_sms(db, room, actor.id, change_count)
    db.commit()
    db.refresh(room)

    response = serialize_room(room, db)
    response["scheduled_sms_change_count"] = change_count
    return response


@router.api_route(
    "/{room_id}/visitor-message",
    methods=["POST", "PUT"],
    response_model=MemorialRoomResponse,
)
def update_visitor_message(
    room_id: int,
    request: VisitorMessageRequest,
    db: Session = Depends(get_db),
):
    room = db.query(MemorialRoom).filter(MemorialRoom.id == room_id).first()

    if not room:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Room not found",
        )

    next_message = request.resolved_message()

    if not next_message:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="추모 메시지를 입력해 주세요.",
        )

    # 방문객 메시지는 키오스크/공개 조문 성격이므로 수정 인증과 분리
    actor_user_id = request.resolved_actor_user_id() or room.owner_user_id or 0

    previous_message = room.visitor_message
    change_count = 1 if previous_message != next_message else 0

    if change_count:
        add_change_log(
            db,
            room.id,
            actor_user_id,
            "방문객 추모 메시지 입력",
            "visitor_message",
            previous_message,
            next_message,
        )
        room.visitor_message = next_message

    if actor_user_id:
        schedule_change_sms(db, room, actor_user_id, change_count)

    db.commit()
    db.refresh(room)

    response = serialize_room(room, db)
    response["scheduled_sms_change_count"] = change_count
    return response

@router.get("/{room_id}/change-logs")
def get_room_change_logs(room_id: int, db: Session = Depends(get_db)):
    logs = (
        db.query(MemorialRoomChangeLog)
        .filter(MemorialRoomChangeLog.memorial_room_id == room_id)
        .order_by(MemorialRoomChangeLog.id.desc())
        .all()
    )
    return [
        {
            "id": log.id,
            "memorial_room_id": log.memorial_room_id,
            "actor_user_id": log.actor_user_id,
            "section_name": log.section_name,
            "column_name": log.column_name,
            "previous_value": log.previous_value,
            "new_value": log.new_value,
            "change_reason": getattr(log, "change_reason", None),
            "changed_at": log.changed_at.isoformat() if log.changed_at else None,
        }
        for log in logs
    ]


@router.get("/{room_id}/sms-notifications")
def get_room_sms_notifications(room_id: int, db: Session = Depends(get_db)):
    notifications = (
        db.query(SmsNotificationOutbox)
        .filter(SmsNotificationOutbox.memorial_room_id == room_id)
        .order_by(SmsNotificationOutbox.id.desc())
        .all()
    )
    return [
        {
            "id": item.id,
            "memorial_room_id": item.memorial_room_id,
            "actor_user_id": item.actor_user_id,
            "recipient_user_id": item.recipient_user_id,
            "change_count": item.change_count,
            "message": item.message,
            "status": item.status,
            "scheduled_at": item.scheduled_at.isoformat() if item.scheduled_at else None,
            "created_at": item.created_at.isoformat() if item.created_at else None,
        }
        for item in notifications
    ]


@router.post("/{room_id}/image", response_model=MemorialRoomResponse)
def upload_room_image(
    room_id: int,
    actor_user_id: int | None = Form(None),
    actor_verification_method: str | None = Form(None),
    actor_verification_code: str | None = Form(None),
    actor_verification_confirmed: bool = Form(False),
    image: UploadFile = File(...),
    db: Session = Depends(get_db),
    credentials: HTTPAuthorizationCredentials | None = Depends(_bearer_opt),
):
    room = db.query(MemorialRoom).filter(MemorialRoom.id == room_id).first()
    if not room:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Room not found")

    actor = verify_room_write_permission(db, room, actor_user_id, credentials)
    if not is_admin_user(actor):
        from app.services.pricing.usage_gate_service import enforce_writable_subscription
        owner_id = int(room.owner_user_id or actor.id)
        enforce_writable_subscription(db, owner_id, action="ROOM_IMAGE_UPLOAD")

    image_url = save_image(image)
    if not image_url:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="업로드할 이미지 파일이 없습니다.")

    change_count = 1 if room.image_url != image_url else 0
    if change_count:
        add_change_log(db, room.id, actor.id, "대표추모사진등록", "image_url", room.image_url, image_url)
        room.image_url = image_url

    schedule_change_sms(db, room, actor.id, change_count)
    db.commit()
    db.refresh(room)
    response = serialize_room(room, db)
    response["scheduled_sms_change_count"] = change_count
    return response


@router.post("/{room_id}/image-url", response_model=MemorialRoomResponse)
def register_room_image_url(
    room_id: int,
    request: ImageUrlRequest,
    db: Session = Depends(get_db),
    credentials: HTTPAuthorizationCredentials | None = Depends(_bearer_opt),
):
    room = db.query(MemorialRoom).filter(MemorialRoom.id == room_id).first()
    if not room:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Room not found")

    actor_user_id = request.resolved_actor_user_id()

    # actorVerificationConfirmed=true(로그인 기반 등록)인 경우: 사용자 존재만 확인
    resolved_confirmed = (
        request.actorVerificationConfirmed
        or request.actor_verification_confirmed
        or False
    )
    if resolved_confirmed and actor_user_id:
        actor = _resolve_actor_from_jwt(db, credentials)
        if actor is None:
            actor = db.query(User).filter(User.id == actor_user_id).first()
        if not actor:
            raise HTTPException(status_code=401, detail="사용자를 찾을 수 없습니다.")
        is_owner = room.owner_user_id is not None and int(room.owner_user_id) == int(actor.id)
        if not is_admin_user(actor) and not is_owner:
            raise HTTPException(status_code=403, detail="수정 권한이 없습니다.")
    else:
        actor = verify_room_write_permission(db, room, actor_user_id, credentials)

    if not is_admin_user(actor):
        from app.services.pricing.usage_gate_service import enforce_writable_subscription
        owner_id = int(room.owner_user_id or actor.id)
        enforce_writable_subscription(db, owner_id, action="ROOM_IMAGE_UPLOAD")

    if not request.image_url or not request.image_url.strip():
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="이미지 URL을 입력해 주세요.")

    next_image_url = request.image_url.strip()
    change_count = 1 if room.image_url != next_image_url else 0

    if change_count:
        add_change_log(db, room.id, actor.id, "대표추모사진등록", "image_url", room.image_url, next_image_url)
        room.image_url = next_image_url

    schedule_change_sms(db, room, actor.id, change_count)
    db.commit()
    db.refresh(room)
    response = serialize_room(room, db)
    response["scheduled_sms_change_count"] = change_count
    return response


@router.delete("/{room_id}")
def delete_room(
    room_id: int,
    current_user_id: int | None = Query(None),
    current_user_role: str = Query("user"),
    db: Session = Depends(get_db),
):
    room = (
        db.query(MemorialRoom)
        .filter(MemorialRoom.id == room_id)
        .filter(MemorialRoom.is_active == True)
        .first()
    )

    if not room:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="추모공간을 찾을 수 없습니다.",
        )

    if current_user_role != "admin":
        if not current_user_id or int(room.owner_user_id or 0) != int(current_user_id):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="삭제 권한이 없습니다.",
            )

    room.is_active = False
    room.deleted_at = datetime.now()
    room.deleted_by_user_id = current_user_id

    db.commit()

    return {
        "message": "추모공간이 비활성 처리되었습니다.",
        "id": room.id,
        "is_active": room.is_active,
        "deleted_at": room.deleted_at.isoformat() if room.deleted_at else None,
        "deleted_by_user_id": room.deleted_by_user_id,
    }


# ─────────────────────────────────────────────
# BGM (배경음악) 플레이리스트 — 유료 · 최대 10곡
# ─────────────────────────────────────────────

def _get_room_for_bgm(db: Session, room_id: int, current_user_id: int, current_user_role: str) -> MemorialRoom:
    from app.core.account_permissions import is_active_family_of_owner

    room = db.query(MemorialRoom).filter(MemorialRoom.id == room_id).first()
    if not room:
        raise HTTPException(status_code=404, detail="추모관을 찾을 수 없습니다.")
    if current_user_role == "admin":
        return room
    if room.owner_user_id is not None and int(room.owner_user_id) == int(current_user_id):
        return room
    if room.owner_user_id and is_active_family_of_owner(
        db, owner_user_id=int(room.owner_user_id), member_user_id=int(current_user_id)
    ):
        return room
    raise HTTPException(status_code=403, detail="권한이 없습니다.")


BGM_FAMILY_POINT_COST = 500


@router.get("/{room_id}/bgm/tracks")
def get_room_bgm_tracks(room_id: int, db: Session = Depends(get_db)):
    """공개 재생용 트랙 목록 (인증 불필요)."""
    from app.services.memorial_bgm import bgm_payload
    room = db.query(MemorialRoom).filter(MemorialRoom.id == room_id).first()
    if not room:
        raise HTTPException(status_code=404, detail="추모관을 찾을 수 없습니다.")
    payload = bgm_payload(db, room)
    if db.dirty or db.new:
        db.commit()
    return payload


@router.post("/{room_id}/bgm/upload")
@router.post("/{room_id}/bgm/tracks")
async def upload_room_bgm(
    room_id: int,
    current_user_id: int = Query(...),
    current_user_role: str = Query("user"),
    bgm_title: str = Form(""),
    bgm_autoplay: str = Form("true"),
    bgm_volume: int = Form(40),
    confirm: bool = Form(False),
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
):
    """배경음악 곡 추가 (소유자=요금제 / 가족=포인트)."""
    from app.core.account_permissions import is_family_member_user, is_active_family_of_owner
    from app.models.user import User
    from app.services.memorial_bgm import add_track, bgm_payload, serialize_track
    from app.services.pricing.points_service import PointsInsufficientError, debit_points
    from app.services.pricing.usage_gate_service import (
        enforce_writable_subscription,
        gate_error_to_http,
        _get_wallet_balance,
    )

    room = _get_room_for_bgm(db, room_id, current_user_id, current_user_role)
    actor = db.query(User).filter(User.id == int(current_user_id)).first()
    family_uploader = bool(
        is_family_member_user(actor)
        or (
            room.owner_user_id
            and is_active_family_of_owner(
                db,
                owner_user_id=int(room.owner_user_id),
                member_user_id=int(current_user_id),
            )
            and not (
                room.owner_user_id is not None
                and int(room.owner_user_id) == int(current_user_id)
            )
        )
    )

    charged = False
    cost = None
    if family_uploader:
        cost = BGM_FAMILY_POINT_COST
        if not confirm:
            balance = _get_wallet_balance(db, int(current_user_id))
            raise HTTPException(
                status_code=status.HTTP_402_PAYMENT_REQUIRED,
                detail={
                    "code": "POINT_CONFIRM_REQUIRED",
                    "action": "BGM_UPLOAD",
                    "cost": cost,
                    "balance": balance,
                    "message": (
                        f"배경음악 1곡 등록에 {cost}P가 필요합니다. "
                        f"(현재 잔액 {balance}P)"
                    ),
                },
            )
        try:
            debit_points(
                db,
                user_id=int(current_user_id),
                amount=cost,
                related_entity_type="bgm",
                related_entity_id=room_id,
                memo=f"가족 배경음악 등록 -{cost}P (room={room_id})",
            )
            charged = True
        except PointsInsufficientError as e:
            raise gate_error_to_http(e) from e
    elif current_user_role != "admin":
        enforce_writable_subscription(db, int(current_user_id), action="BGM_UPLOAD")

    # 업로드 시 자동재생/볼륨도 함께 반영 가능
    if bgm_autoplay.lower() in ("true", "1", "yes"):
        room.bgm_autoplay = True
    elif bgm_autoplay.lower() in ("false", "0", "no"):
        room.bgm_autoplay = False
    room.bgm_volume = max(0, min(100, int(bgm_volume)))
    track = await add_track(
        db,
        room,
        file=file,
        title=bgm_title,
        upload_root=BASE_DIR,
        as_admin=(current_user_role == "admin" or family_uploader),
    )
    payload = bgm_payload(db, room)
    return {
        "success": True,
        "track": serialize_track(track),
        "size_kb": (track.size_bytes or 0) // 1024,
        "charged": charged,
        "cost": cost if charged else None,
        **payload,
        # 하위호환
        "bgm_url": payload.get("bgm_url"),
        "bgm_title": payload.get("bgm_title"),
    }


@router.put("/{room_id}/bgm/settings")
def update_bgm_settings(
    room_id: int,
    current_user_id: int = Query(...),
    current_user_role: str = Query("user"),
    bgm_url: str = None,
    bgm_title: str = None,
    bgm_autoplay: bool = None,
    bgm_volume: int = None,
    bgm_playback_mode: str = None,
    bgm_selected_track_id: int = None,
    db: Session = Depends(get_db),
):
    """재생 모드·볼륨·선택곡 설정."""
    from app.services.memorial_bgm import update_settings
    room = _get_room_for_bgm(db, room_id, current_user_id, current_user_role)
    return update_settings(
        db,
        room,
        bgm_autoplay=bgm_autoplay,
        bgm_volume=bgm_volume,
        bgm_playback_mode=bgm_playback_mode,
        bgm_selected_track_id=bgm_selected_track_id,
        as_admin=(current_user_role == "admin"),
    )


@router.delete("/{room_id}/bgm/tracks/{track_id}")
def delete_room_bgm_track(
    room_id: int,
    track_id: int,
    current_user_id: int = Query(...),
    current_user_role: str = Query("user"),
    db: Session = Depends(get_db),
):
    from app.services.memorial_bgm import delete_track, bgm_payload
    room = _get_room_for_bgm(db, room_id, current_user_id, current_user_role)
    delete_track(db, room, track_id, as_admin=(current_user_role == "admin"))
    return {"success": True, **bgm_payload(db, room)}


@router.delete("/{room_id}/bgm")
def delete_room_bgm(
    room_id: int,
    current_user_id: int = Query(...),
    current_user_role: str = Query("user"),
    db: Session = Depends(get_db),
):
    """전체 배경음악 제거."""
    from app.services.memorial_bgm import clear_all
    room = _get_room_for_bgm(db, room_id, current_user_id, current_user_role)
    clear_all(db, room, as_admin=(current_user_role == "admin"))
    return {"success": True}


@router.get("/{room_id}/photos")
def get_room_photos(room_id: int, db: Session = Depends(get_db)):
    """
    추모관 사진첩 목록 조회 (앱 업로드 사진 포함, 웹·앱 공용)
    인증 불필요 — 공개 추모관은 누구나 조회 가능
    URL은 상대 경로로 반환 → 프론트 getBackendAssetUrl이 환경에 맞게 해석
    """
    from app.models.memorial_photo import MemorialPhoto
    photos = (
        db.query(MemorialPhoto)
        .filter(MemorialPhoto.room_id == room_id)
        .order_by(MemorialPhoto.sort_order.asc(), MemorialPhoto.id.asc())
        .all()
    )

    def _url(u):
        if not u:
            return None
        raw = str(u).strip().replace("\\", "/")
        if raw.startswith("http://") or raw.startswith("https://"):
            try:
                from urllib.parse import urlparse
                path = urlparse(raw).path or ""
                return path if path else raw
            except Exception:
                return raw
        return raw if raw.startswith("/") else f"/{raw}"

    return [
        {
            "id":         p.id,
            "room_id":    p.room_id,
            "url":        _url(p.image_url),
            "photo_url":  _url(p.image_url),
            "image_url":  _url(p.image_url),
            "restored_url": _url(getattr(p, "restored_url", None)),
            "restore_mode": getattr(p, "restore_mode", None),
            "restored_at": (
                p.restored_at.isoformat()
                if getattr(p, "restored_at", None)
                else None
            ),
            "sort_order": p.sort_order,
            "caption":    getattr(p, "caption", None),
            "quota_source": getattr(p, "quota_source", None) or "plan",
            "created_at": p.created_at.isoformat() if getattr(p, "created_at", None) else None,
        }
        for p in photos
    ]


@router.patch("/{room_id}/visibility")
def toggle_room_visibility(
    room_id: int,
    is_public: bool = Query(..., description="True=공개(게이트 없음), False=비공개(게이트 있음)"),
    current_user_role: str = Query("user"),
    db: Session = Depends(get_db),
):
    """공개/비공개 토글 — 관리자만 허용"""
    if current_user_role != "admin":
        raise HTTPException(status_code=403, detail="관리자만 변경할 수 있습니다.")
    room = db.query(MemorialRoom).filter(MemorialRoom.id == room_id).first()
    if not room:
        raise HTTPException(status_code=404, detail="추모관을 찾을 수 없습니다.")
    room.is_public = is_public
    db.commit()
    return {"success": True, "id": room.id, "is_public": room.is_public}
