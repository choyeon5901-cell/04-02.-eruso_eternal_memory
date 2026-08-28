# app/api/admin_user_assignment.py
"""관리자별 사용자 배분(소유 등록) API"""
from __future__ import annotations

from datetime import datetime
from typing import List, Optional

from app.core.date_range import apply_dt_range

from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from pydantic import BaseModel, Field
from sqlalchemy import or_, text
from sqlalchemy.orm import Session

from app.db import engine, get_db
from app.models.user import User
from app.services.jwt_service import verify_token

router = APIRouter(prefix="/api/admin/user-assignments", tags=["admin-user-assignments"])
_bearer = HTTPBearer(auto_error=False)


def _ensure_assigned_admin_column() -> None:
    """MariaDB/MySQL — assigned_admin_id 컬럼 보장"""
    try:
        with engine.begin() as conn:
            rows = conn.execute(
                text(
                    """
                    SELECT COUNT(*) AS c FROM information_schema.COLUMNS
                    WHERE TABLE_SCHEMA = DATABASE()
                      AND TABLE_NAME = 'users'
                      AND COLUMN_NAME = 'assigned_admin_id'
                    """
                )
            ).fetchone()
            if rows and int(rows[0] or 0) == 0:
                conn.execute(
                    text(
                        "ALTER TABLE users ADD COLUMN assigned_admin_id INT NULL "
                        "COMMENT '담당 관리자 user.id'"
                    )
                )
                try:
                    conn.execute(
                        text(
                            "CREATE INDEX idx_users_assigned_admin ON users (assigned_admin_id)"
                        )
                    )
                except Exception:
                    pass
    except Exception as e:
        print(f"[user-assignments] column ensure skipped: {e}")


_ensure_assigned_admin_column()


def _dec_name(val: Optional[str], fallback: str = "") -> str:
    if not val:
        return fallback
    try:
        from app.services.aes256_crypto import decrypt_text
        return decrypt_text(val) or fallback
    except Exception:
        return fallback


def _is_admin_like(user: User | None) -> bool:
    if not user:
        return False
    role = (getattr(user, "role", None) or "").strip().lower()
    ut = (getattr(user, "user_type", None) or "").strip().lower()
    return role in ("admin", "staff") or ut in ("admin", "staff")


def _is_super_admin(user: User | None) -> bool:
    if not user:
        return False
    role = (getattr(user, "role", None) or "").strip().lower()
    ut = (getattr(user, "user_type", None) or "").strip().lower()
    return role == "admin" or ut == "admin"


def _require_admin(
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(_bearer),
    db: Session = Depends(get_db),
) -> User:
    if not credentials or not credentials.credentials:
        raise HTTPException(status_code=401, detail="인증이 필요합니다.")
    payload = verify_token(credentials.credentials, "access")
    uid = int(payload["sub"])
    user = db.query(User).filter(User.id == uid).first()
    if not user or not _is_admin_like(user):
        raise HTTPException(status_code=403, detail="관리자 권한이 필요합니다.")
    return user


def _serialize_user(u: User, admin_map: dict[int, User] | None = None) -> dict:
    admin = None
    aid = getattr(u, "assigned_admin_id", None)
    if aid and admin_map is not None:
        admin = admin_map.get(int(aid))
    elif aid:
        admin = None
    return {
        "id": u.id,
        "login_id": u.login_id,
        "name": _dec_name(u.name, u.login_id or ""),
        "phone": _dec_name(getattr(u, "phone", None), ""),
        "email": _dec_name(u.email, ""),
        "user_type": u.user_type,
        "role": (getattr(u, "role", None) or "user"),
        "plan_code": getattr(u, "plan_code", None) or "FREE",
        "assigned_admin_id": aid,
        "assigned_admin_login_id": getattr(admin, "login_id", None) if admin else None,
        "assigned_admin_name": _dec_name(getattr(admin, "name", None), getattr(admin, "login_id", "") or "")
        if admin
        else None,
        "created_at": u.created_at.isoformat() if u.created_at else None,
    }


def _admin_map(db: Session, ids: list[int]) -> dict[int, User]:
    if not ids:
        return {}
    rows = db.query(User).filter(User.id.in_(list(set(ids)))).all()
    return {u.id: u for u in rows}


class AssignPayload(BaseModel):
    user_ids: List[int] = Field(..., min_length=1)
    admin_id: Optional[int] = Field(
        default=None,
        description="배분 대상 관리자. 미입력 시 본인. 타 관리자 지정은 admin만 가능.",
    )


class UnassignPayload(BaseModel):
    user_ids: List[int] = Field(..., min_length=1)


@router.get("/admins")
def list_assignable_admins(
    db: Session = Depends(get_db),
    me: User = Depends(_require_admin),
):
    """배분 가능한 관리자/스태프 목록"""
    rows = (
        db.query(User)
        .filter(
            or_(
                User.role.in_(["admin", "staff"]),
                User.user_type.in_(["admin", "staff"]),
            )
        )
        .order_by(User.id.asc())
        .all()
    )
    out = []
    for u in rows:
        cnt = (
            db.query(User)
            .filter(User.assigned_admin_id == u.id)
            .count()
        )
        out.append({
            "id": u.id,
            "login_id": u.login_id,
            "name": _dec_name(u.name, u.login_id or ""),
            "role": (getattr(u, "role", None) or u.user_type or "admin"),
            "assigned_count": cnt,
            "is_me": u.id == me.id,
        })
    return {"admins": out, "me_id": me.id, "is_super_admin": _is_super_admin(me)}


@router.get("")
def list_assignments(
    scope: str = Query("self", description="self | mine | unassigned | all | admin"),
    admin_id: Optional[int] = Query(None),
    search: str = Query(""),
    date_from: Optional[str] = Query(None),
    date_to: Optional[str] = Query(None),
    page: int = Query(1, ge=1),
    limit: int = Query(30, ge=1, le=100),
    db: Session = Depends(get_db),
    me: User = Depends(_require_admin),
):
    """
    사용자 배분 목록
    - self: 내 담당 + 미배분 (로그인한 관리자 본인만)
    - mine: 내 담당 회원
    - unassigned: 미배분 일반 회원
    - all: 전체(슈퍼관리자) / 스태프는 mine+unassigned만
    - admin: 특정 관리자 담당(슈퍼관리자)
    """
    q = db.query(User).filter(
        User.login_id.isnot(None),
        User.login_id != "",
        or_(User.user_type.is_(None), User.user_type.notin_(["admin", "staff"])),
        or_(User.role.is_(None), User.role.notin_(["admin", "staff"])),
    )

    scope_l = (scope or "self").strip().lower()
    if scope_l in ("self", "mine_unassigned"):
        q = q.filter(
            or_(User.assigned_admin_id == me.id, User.assigned_admin_id.is_(None))
        )
    elif scope_l == "unassigned":
        q = q.filter(User.assigned_admin_id.is_(None))
    elif scope_l == "mine":
        q = q.filter(User.assigned_admin_id == me.id)
    elif scope_l == "admin":
        if not _is_super_admin(me):
            raise HTTPException(status_code=403, detail="다른 관리자 담당 조회는 관리자만 가능합니다.")
        if not admin_id:
            raise HTTPException(status_code=422, detail="admin_id가 필요합니다.")
        q = q.filter(User.assigned_admin_id == int(admin_id))
    elif scope_l == "all":
        if not _is_super_admin(me):
            # 스태프: 내 담당 + 미배분만
            q = q.filter(
                or_(User.assigned_admin_id == me.id, User.assigned_admin_id.is_(None))
            )
    else:
        raise HTTPException(status_code=422, detail="scope는 self|mine|unassigned|all|admin 중 하나여야 합니다.")

    if search.strip():
        like = f"%{search.strip()}%"
        # login_id는 평문, name은 암호문일 수 있어 login_id 우선 + id 숫자
        if search.strip().isdigit():
            q = q.filter(or_(User.login_id.ilike(like), User.id == int(search.strip())))
        else:
            q = q.filter(User.login_id.ilike(like))

    q = apply_dt_range(q, User.created_at, date_from, date_to)

    total = q.count()
    rows = (
        q.order_by(User.created_at.desc(), User.id.desc())
        .offset((page - 1) * limit)
        .limit(limit)
        .all()
    )
    amap = _admin_map(db, [u.assigned_admin_id for u in rows if u.assigned_admin_id])

    # 요약
    unassigned_count = (
        db.query(User)
        .filter(
            User.login_id.isnot(None),
            User.login_id != "",
            User.assigned_admin_id.is_(None),
            or_(User.user_type.is_(None), User.user_type.notin_(["admin", "staff"])),
            or_(User.role.is_(None), User.role.notin_(["admin", "staff"])),
        )
        .count()
    )
    mine_count = (
        db.query(User).filter(User.assigned_admin_id == me.id).count()
    )

    return {
        "total": total,
        "page": page,
        "limit": limit,
        "pages": (total + limit - 1) // limit if total else 1,
        "users": [_serialize_user(u, amap) for u in rows],
        "summary": {
            "unassigned": unassigned_count,
            "mine": mine_count,
        },
        "me_id": me.id,
        "is_super_admin": _is_super_admin(me),
        "scope": scope_l,
    }


@router.post("/assign")
def assign_users(
    body: AssignPayload,
    db: Session = Depends(get_db),
    me: User = Depends(_require_admin),
):
    """사용자를 관리자 담당으로 등록(배분)"""
    target_admin_id = int(body.admin_id) if body.admin_id else me.id
    if target_admin_id != me.id and not _is_super_admin(me):
        raise HTTPException(status_code=403, detail="다른 관리자에게 배분하려면 관리자 권한이 필요합니다.")

    target_admin = db.query(User).filter(User.id == target_admin_id).first()
    if not target_admin or not _is_admin_like(target_admin):
        raise HTTPException(status_code=404, detail="배분 대상 관리자를 찾을 수 없습니다.")

    updated = []
    skipped = []
    for uid in body.user_ids:
        u = db.query(User).filter(User.id == int(uid)).first()
        if not u:
            skipped.append({"id": uid, "reason": "not_found"})
            continue
        if _is_admin_like(u):
            skipped.append({"id": uid, "reason": "is_admin"})
            continue
        # 이미 다른 관리자 담당 + 스태프 → 이관 불가
        if (
            u.assigned_admin_id
            and int(u.assigned_admin_id) != target_admin_id
            and not _is_super_admin(me)
            and int(u.assigned_admin_id) != me.id
        ):
            skipped.append({"id": uid, "reason": "owned_by_other"})
            continue
        u.assigned_admin_id = target_admin_id
        updated.append(uid)

    db.commit()
    return {
        "ok": True,
        "assigned_admin_id": target_admin_id,
        "updated_ids": updated,
        "skipped": skipped,
        "updated_at": datetime.utcnow().isoformat(),
    }


@router.post("/unassign")
def unassign_users(
    body: UnassignPayload,
    db: Session = Depends(get_db),
    me: User = Depends(_require_admin),
):
    """담당 해제 → 미배분 풀로 복귀"""
    updated = []
    skipped = []
    for uid in body.user_ids:
        u = db.query(User).filter(User.id == int(uid)).first()
        if not u:
            skipped.append({"id": uid, "reason": "not_found"})
            continue
        if not u.assigned_admin_id:
            skipped.append({"id": uid, "reason": "already_unassigned"})
            continue
        if int(u.assigned_admin_id) != me.id and not _is_super_admin(me):
            skipped.append({"id": uid, "reason": "owned_by_other"})
            continue
        u.assigned_admin_id = None
        updated.append(uid)
    db.commit()
    return {"ok": True, "updated_ids": updated, "skipped": skipped}
