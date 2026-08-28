"""
app/api/content_permission.py

추모관 콘텐츠 탭 권한 관리 API
- 요금제(FREE/PRESERVE/SHARE/ETERNAL)별 허용 범위 내에서 관리자가 탭 노출 설정
- 사용자는 허가된 탭만 메뉴에 표시됨

테이블: room_content_permissions
  id, room_id, tab_id, is_enabled, updated_by, updated_at
"""
from datetime import datetime
from typing import List

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy import Column, Boolean, DateTime, Integer, String, UniqueConstraint
from sqlalchemy.orm import Session

from app.constants.memorial_permissions import (
    PLAN_LABELS,
    PLAN_PERMISSION_SUMMARY,
    PREMIUM_TABS,
    enforce_premium_cap,
    default_enabled_for_tier,
    is_premium_tab,
    is_tab_allowed_for_tier,
    max_premium_grants_for_plan,
    normalize_plan_code,
)
from app.db import Base, engine, get_db
from app.models.memorial_room import MemorialRoom
from app.models.user import User
from app.services.jwt_service import get_current_user_id
from app.services.pricing.subscription_service import get_effective_plan_code

# ── 모델 (자동 테이블 생성) ────────────────────────────────────────
class RoomContentPermission(Base):
    __tablename__ = "room_content_permissions"
    __table_args__ = (UniqueConstraint("room_id", "tab_id", name="uq_room_tab"),)

    id         = Column(Integer, primary_key=True, index=True)
    room_id    = Column(Integer, index=True, nullable=False)
    tab_id     = Column(String(30), nullable=False)   # "message","photo","schedule" 등
    is_enabled = Column(Boolean, default=True, nullable=False)
    updated_by = Column(Integer, nullable=True)       # 수정한 관리자 user_id
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

Base.metadata.create_all(bind=engine, tables=[RoomContentPermission.__table__])

# ── 허용 탭 목록 (순서 = 화면 표시 순서) ─────────────────────────
ALL_TABS = [
    {"id": "message",  "label": "추모 메시지",      "icon": "💬"},
    {"id": "photo",    "label": "사진갤러리",     "icon": "📷"},
    {"id": "schedule", "label": "추모 일정",         "icon": "📅"},
    {"id": "guestbook","label": "방명록",            "icon": "📖"},
    {"id": "service",  "label": "위치/안내",         "icon": "📍"},
    {"id": "pack",     "label": "AI 추모패키지",     "icon": "🤖"},
    {"id": "video",    "label": "AI 영상",           "icon": "🎬"},
    {"id": "render",   "label": "AI 복원",           "icon": "✨"},
    {"id": "avatar",   "label": "추모 아바타",       "icon": "👤"},
]

ALL_TAB_IDS = {t["id"] for t in ALL_TABS}

# ── Pydantic 스키마 ──────────────────────────────────────────────
class TabPermissionOut(BaseModel):
    tab_id: str
    label: str
    icon: str
    is_enabled: bool
    is_tier_allowed: bool
    is_premium: bool
    tier_locked: bool


class RoomPermissionsOut(BaseModel):
    plan_code: str
    plan_label: str
    permission_summary: str
    max_premium_grants: int
    permissions: List[TabPermissionOut]


class TabPermissionUpdate(BaseModel):
    tab_id: str
    is_enabled: bool


class BulkPermissionUpdate(BaseModel):
    permissions: List[TabPermissionUpdate]


# ── 헬퍼 ────────────────────────────────────────────────────────
def _is_admin_user(user: User | None) -> bool:
    if not user:
        return False
    role = (getattr(user, "role", None) or "").strip().lower()
    user_type = (getattr(user, "user_type", None) or "").strip().lower()
    return role in ("admin", "staff") or user_type in ("admin", "staff")


def _get_room_owner_plan(room_id: int, db: Session) -> str:
    room = db.query(MemorialRoom).filter(MemorialRoom.id == room_id).first()
    if not room or not room.owner_user_id:
        return "FREE"
    return normalize_plan_code(get_effective_plan_code(db, int(room.owner_user_id)))


def _resolve_permission_map(room_id: int, db: Session, plan_code: str) -> dict[str, bool]:
    rows = db.query(RoomContentPermission).filter(
        RoomContentPermission.room_id == room_id
    ).all()
    db_map = {r.tab_id: r.is_enabled for r in rows}

    resolved: dict[str, bool] = {}
    for tab in ALL_TABS:
        tab_id = tab["id"]
        if not is_tab_allowed_for_tier(tab_id, plan_code):
            resolved[tab_id] = False
            continue
        # FREE 체험·ETERNAL: 전 기능 ON (레거시 잠금 DB 무시)
        if plan_code in ("FREE", "ETERNAL"):
            resolved[tab_id] = True
            continue
        default = default_enabled_for_tier(tab_id, plan_code)
        resolved[tab_id] = bool(db_map.get(tab_id, default))

    return enforce_premium_cap(resolved, plan_code)


def _build_permissions_response(room_id: int, db: Session) -> RoomPermissionsOut:
    plan_code = _get_room_owner_plan(room_id, db)
    perm_map = _resolve_permission_map(room_id, db, plan_code)

    permissions = []
    for tab in ALL_TABS:
        tab_id = tab["id"]
        tier_allowed = is_tab_allowed_for_tier(tab_id, plan_code)
        premium = is_premium_tab(tab_id)
        tier_locked = not tier_allowed
        enabled = False if tier_locked else bool(perm_map.get(tab_id, False))
        permissions.append(
            TabPermissionOut(
                tab_id=tab_id,
                label=tab["label"],
                icon=tab["icon"],
                is_enabled=enabled,
                is_tier_allowed=tier_allowed,
                is_premium=premium,
                tier_locked=tier_locked,
            )
        )

    return RoomPermissionsOut(
        plan_code=plan_code,
        plan_label=PLAN_LABELS.get(plan_code, plan_code),
        permission_summary=PLAN_PERMISSION_SUMMARY.get(plan_code, ""),
        max_premium_grants=max_premium_grants_for_plan(plan_code),
        permissions=permissions,
    )


def _validate_update_payload(
    plan_code: str,
    updates: List[TabPermissionUpdate],
) -> dict[str, bool]:
    incoming = {item.tab_id: item.is_enabled for item in updates}

    for tab_id in incoming:
        if tab_id not in ALL_TAB_IDS:
            raise HTTPException(status_code=400, detail=f"알 수 없는 탭: {tab_id}")

    result: dict[str, bool] = {}
    for tab in ALL_TABS:
        tab_id = tab["id"]
        if tab_id not in incoming:
            continue
        if not is_tab_allowed_for_tier(tab_id, plan_code):
            result[tab_id] = False
            continue
        result[tab_id] = bool(incoming[tab_id])

    enabled_premium = [t for t in PREMIUM_TABS if result.get(t)]
    cap = max_premium_grants_for_plan(plan_code)
    if cap and len(enabled_premium) > cap:
        raise HTTPException(
            status_code=400,
            detail=f"{PLAN_LABELS.get(plan_code, plan_code)} 플랜은 프리미엄 기능을 최대 {cap}개까지 부여할 수 있습니다.",
        )

    return result


# ── 라우터 ──────────────────────────────────────────────────────
router = APIRouter(prefix="/api/memorial-rooms", tags=["content-permission"])


@router.get("/{room_id}/permissions", response_model=RoomPermissionsOut)
def get_permissions(room_id: int, db: Session = Depends(get_db)):
    """추모관 탭 권한 목록 조회 (인증 불필요 — 사용자/게스트 접근)"""
    return _build_permissions_response(room_id, db)


@router.put("/{room_id}/permissions", response_model=RoomPermissionsOut)
def update_permissions(
    room_id: int,
    body: BulkPermissionUpdate,
    db: Session = Depends(get_db),
    admin_id: int = Depends(get_current_user_id),
):
    """추모관 탭 권한 일괄 수정 (관리자 전용 — JWT 필요)"""
    admin = db.query(User).filter(User.id == admin_id).first()
    if not _is_admin_user(admin):
        raise HTTPException(status_code=403, detail="관리자 권한이 필요합니다.")

    plan_code = _get_room_owner_plan(room_id, db)
    validated = _validate_update_payload(plan_code, body.permissions)

    for tab_id, is_enabled in validated.items():
        row = db.query(RoomContentPermission).filter(
            RoomContentPermission.room_id == room_id,
            RoomContentPermission.tab_id == tab_id,
        ).first()

        if row:
            row.is_enabled = is_enabled
            row.updated_by = admin_id
            row.updated_at = datetime.utcnow()
        else:
            db.add(RoomContentPermission(
                room_id=room_id,
                tab_id=tab_id,
                is_enabled=is_enabled,
                updated_by=admin_id,
            ))

    db.commit()
    return _build_permissions_response(room_id, db)
