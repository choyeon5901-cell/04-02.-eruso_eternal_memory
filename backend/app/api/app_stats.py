"""
app/api/app_stats.py
앱(B2C) 가입자 현황 통계 API — 관리자 전용
"""
from collections import defaultdict
from datetime import date, datetime, timedelta
from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field
from sqlalchemy import func, text
from sqlalchemy.orm import Session

from app.db import get_db
from app.core.date_range import apply_dt_range
from app.models.user import User
from app.models.memorial_room import MemorialRoom
from app.services.jwt_service import get_current_user_id, verify_token
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from typing import Optional, Dict, List

router = APIRouter(prefix="/api/admin/stats", tags=["admin-stats"])

_bearer = HTTPBearer(auto_error=False)

_PLAN_LABELS = {
    "FREE": "무료",
    "PRESERVE": "기억의 보존",
    "SHARE": "기억의 공유",
    "ETERNAL": "기억의 영속",
}
_PAID_PLANS = ("PRESERVE", "SHARE", "ETERNAL")  # = PAID_PLAN_CODES


def _require_admin(
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(_bearer),
    db: Session = Depends(get_db),
):
    if not credentials:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="인증이 필요합니다.")
    from app.services.jwt_service import verify_token
    payload = verify_token(credentials.credentials, "access")
    uid = int(payload["sub"])
    user = db.query(User).filter(User.id == uid).first()
    role = (getattr(user, "role", None) or "").strip().lower() if user else ""
    user_type = (getattr(user, "user_type", None) or "").strip().lower() if user else ""
    is_admin = role in ("admin", "staff") or user_type in ("admin", "staff")
    if not user or not is_admin:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="관리자 권한이 필요합니다.")
    return user


def _backfill_null_created_at(db: Session) -> int:
    """가입일(created_at) NULL → 시스템 시각으로 보정."""
    try:
        now = datetime.utcnow()
        updated = (
            db.query(User)
            .filter(User.created_at.is_(None))
            .update({User.created_at: now}, synchronize_session=False)
        )
        if updated:
            db.commit()
        return int(updated or 0)
    except Exception:
        db.rollback()
        return 0


def _plan_label(code: str) -> str:
    try:
        from app.constants.pricing import PLANS
        plan = PLANS.get(code)
        if plan:
            return plan.name
    except Exception:
        pass
    return _PLAN_LABELS.get(code, code or "무료")


def _active_plan_map(db: Session, user_ids: Optional[List[int]] = None) -> Dict[int, str]:
    """user_id → 활성 plan_code. 구독 없으면 미포함(=FREE 취급)."""
    try:
        from app.models.pricing import UserSubscription
    except Exception:
        return {}

    now = datetime.utcnow()
    q = db.query(
        UserSubscription.user_id,
        UserSubscription.plan_code,
        UserSubscription.expires_at,
    ).filter(
        UserSubscription.status == "active",
        UserSubscription.expires_at > now,
    )
    if user_ids is not None:
        if not user_ids:
            return {}
        q = q.filter(UserSubscription.user_id.in_(user_ids))

    rows = q.order_by(UserSubscription.expires_at.desc()).all()
    result: Dict[int, str] = {}
    for uid, code, _exp in rows:
        code = (code or "FREE").upper()
        if uid not in result:
            result[uid] = code
        elif result[uid] == "FREE" and code in _PAID_PLANS:
            result[uid] = code
    return result


def _membership_stats(db: Session, date_from: str = "", date_to: str = "") -> dict:
    """유료/무료 회원 수 + 요금제별 세부 집계."""
    valid_q = db.query(User.id).filter(
        User.login_id.isnot(None), User.login_id != ""
    )
    valid_q = apply_dt_range(valid_q, User.created_at, date_from or None, date_to or None)
    valid_users = valid_q.all()
    user_ids = [r[0] for r in valid_users]
    total = len(user_ids)
    plan_map = _active_plan_map(db, user_ids)

    by_plan: Dict[str, int] = {c: 0 for c in ("FREE", "PRESERVE", "SHARE", "ETERNAL")}
    for uid in user_ids:
        code = plan_map.get(uid, "FREE")
        by_plan[code] = by_plan.get(code, 0) + 1

    paid = sum(by_plan.get(c, 0) for c in _PAID_PLANS)
    free = total - paid

    plan_details = [
        {
            "plan_code": code,
            "plan_name": _plan_label(code),
            "count": by_plan.get(code, 0),
            "is_paid": code in _PAID_PLANS,
        }
        for code in ("FREE", "PRESERVE", "SHARE", "ETERNAL")
    ]
    for code, cnt in by_plan.items():
        if code not in ("FREE", "PRESERVE", "SHARE", "ETERNAL") and cnt:
            plan_details.append({
                "plan_code": code,
                "plan_name": _plan_label(code),
                "count": cnt,
                "is_paid": True,
            })

    return {
        "total_members": total,
        "free_members": free,
        "paid_members": paid,
        "plan_breakdown": plan_details,
    }


def _serialize_membership(plan_code: str) -> dict:
    code = (plan_code or "FREE").upper()
    return {
        "plan_code": code,
        "plan_name": _plan_label(code),
        "is_paid": code in _PAID_PLANS,
        "member_type": "유료" if code in _PAID_PLANS else "무료",
    }


@router.get("/overview")
def get_overview(db: Session = Depends(get_db), admin=Depends(_require_admin)):
    """대시보드 요약 통계"""
    _backfill_null_created_at(db)

    total_users  = db.query(func.count(User.id)).scalar() or 0
    total_rooms  = db.query(func.count(MemorialRoom.id)).scalar() or 0
    active_rooms = db.query(func.count(MemorialRoom.id)).filter(
        MemorialRoom.is_active == True  # noqa: E712
    ).scalar() or 0
    public_rooms = 0
    if hasattr(MemorialRoom, "is_public"):
        public_rooms = db.query(func.count(MemorialRoom.id)).filter(
            MemorialRoom.is_active == True,  # noqa: E712
            MemorialRoom.is_public == True,  # noqa: E712
        ).scalar() or 0

    # 최근 30일 신규 가입
    since_30 = datetime.utcnow() - timedelta(days=30)
    new_users_30 = db.query(func.count(User.id)).filter(
        User.created_at >= since_30
    ).scalar() or 0

    # 최근 7일 신규 가입
    since_7 = datetime.utcnow() - timedelta(days=7)
    new_users_7 = db.query(func.count(User.id)).filter(
        User.created_at >= since_7
    ).scalar() or 0

    # 추모관 보유 유저 수
    users_with_room = db.query(func.count(func.distinct(MemorialRoom.owner_user_id))).scalar() or 0

    membership = _membership_stats(db)

    return {
        "total_users":     total_users,
        "total_rooms":     total_rooms,
        "active_rooms":    active_rooms,
        "public_rooms":    public_rooms,
        "private_rooms":   max(0, int(active_rooms) - int(public_rooms)),
        "new_users_30d":   new_users_30,
        "new_users_7d":    new_users_7,
        "users_with_room": users_with_room,
        "conversion_rate": round(users_with_room / total_users * 100, 1) if total_users else 0,
        "free_members":    membership["free_members"],
        "paid_members":    membership["paid_members"],
        "plan_breakdown":  membership["plan_breakdown"],
    }


@router.get("/users")
def get_users(
    page: int = 1,
    limit: int = 20,
    search: str = "",
    include_admin: int = 0,
    role: str = "",
    date_from: str = "",
    date_to: str = "",
    db: Session = Depends(get_db),
    admin=Depends(_require_admin),
):
    """앱 가입자 목록 (페이지네이션). date_from/date_to 로 가입일 기간 필터."""
    from app.services.aes256_crypto import decrypt_text
    from sqlalchemy import or_, and_, not_

    _backfill_null_created_at(db)

    query = db.query(User)
    # 아이디(login_id) 없는 계정은 회원으로 취급하지 않음
    query = query.filter(User.login_id.isnot(None), User.login_id != "")
    if not include_admin:
        query = query.filter(User.user_type != "admin")

    if date_from.strip() or date_to.strip():
        start, end = _resolve_period(date_from, date_to, default_days=0)
        query = query.filter(User.created_at >= start, User.created_at < end)

    if search:
        q = f"%{search}%"
        query = query.filter(or_(User.login_id.ilike(q), User.name.ilike(q)))

    if role.strip():
        r = role.strip().lower()
        if r == "admin":
            query = query.filter(or_(User.role == "admin", User.user_type == "admin"))
        elif r == "staff":
            query = query.filter(or_(User.role == "staff", User.user_type == "staff"))
        elif r == "user":
            query = query.filter(
                and_(
                    or_(User.user_type.is_(None), not_(User.user_type.in_(["admin", "staff"]))),
                    or_(User.role.is_(None), not_(User.role.in_(["admin", "staff"]))),
                )
            )

    total = query.count()
    users = query.order_by(User.id.desc()).offset((page - 1) * limit).limit(limit).all()
    plan_map = _active_plan_map(db, [u.id for u in users])

    result = []
    role_counts = {"admin": 0, "staff": 0, "user": 0}

    def _effective_role(u: User) -> str:
        role_v = (getattr(u, "role", None) or "").strip().lower()
        type_v = (getattr(u, "user_type", None) or "").strip().lower()
        if role_v == "admin" or type_v == "admin":
            return "admin"
        if role_v == "staff" or type_v == "staff":
            return "staff"
        return "user"

    # 권한 집계는 include_admin 모드에서만 (전체 회원 기준)
    if include_admin:
        try:
            for _, role_v, type_v in db.query(User.id, User.role, User.user_type).all():
                rv = (role_v or "").strip().lower()
                tv = (type_v or "").strip().lower()
                if rv == "admin" or tv == "admin":
                    role_counts["admin"] += 1
                elif rv == "staff" or tv == "staff":
                    role_counts["staff"] += 1
                else:
                    role_counts["user"] += 1
        except Exception:
            role_counts["user"] = total

    for u in users:
        def _dec(val, fallback=""):
            if not val:
                return fallback
            try:
                return decrypt_text(val) or fallback
            except Exception:
                return fallback

        email = _dec(u.email, "")
        name = _dec(u.name, u.login_id or "")
        phone = _dec(u.phone, "")
        address = _dec(getattr(u, "address", None), "")
        eff_role = _effective_role(u)
        membership = _serialize_membership(plan_map.get(u.id, "FREE"))

        # 해당 유저의 추모관 수
        room_count = db.query(func.count(MemorialRoom.id)).filter(
            MemorialRoom.owner_user_id == u.id
        ).scalar() or 0

        result.append({
            "id":         u.id,
            "login_id":   u.login_id,
            "name":       name,
            "email":      email,
            "phone":      phone,
            "address":    address,
            "user_type":  u.user_type or "visitor",
            "role":       eff_role,
            "raw_role":   getattr(u, "role", None) or "user",
            "assigned_admin_id": getattr(u, "assigned_admin_id", None),
            "room_count": room_count,
            "created_at": u.created_at.isoformat() if u.created_at else datetime.utcnow().isoformat(),
            "plan_code":  membership["plan_code"],
            "plan_name":  membership["plan_name"],
            "is_paid":    membership["is_paid"],
            "member_type": membership["member_type"],
            "encrypted": {
                "name":    bool(u.name and str(u.name).startswith("aes256gcm:v1:")),
                "email":   bool(u.email and str(u.email).startswith("aes256gcm:v1:")),
                "phone":   bool(u.phone and str(u.phone).startswith("aes256gcm:v1:")),
                "address": bool(getattr(u, "address", None) and str(u.address).startswith("aes256gcm:v1:")),
            },
        })

    membership = _membership_stats(db)

    return {
        "total": total,
        "page":  page,
        "limit": limit,
        "pages": (total + limit - 1) // limit if total else 1,
        "users": result,
        "role_counts": role_counts if include_admin else None,
        "free_members": membership["free_members"],
        "paid_members": membership["paid_members"],
        "plan_breakdown": membership["plan_breakdown"],
    }


@router.get("/room/{room_id}/stats")
def get_room_stats(room_id: int, db: Session = Depends(get_db)):
    """
    추모관 방문/메시지 통계 — 앱 홈 대시보드용 (인증 불필요)
    반환: todayVisits, totalVisits, messageCount
    """
    from datetime import date
    from app.api.guestbook import GuestbookMessage
    from sqlalchemy import func

    room = db.query(MemorialRoom).filter(MemorialRoom.id == room_id).first()
    if not room:
        return {"todayVisits": 0, "totalVisits": 0, "messageCount": 0}

    today = date.today()

    # 방명록(메시지) 수
    try:
        message_count = db.query(func.count(GuestbookMessage.id)).filter(
            GuestbookMessage.room_id == room_id,
            GuestbookMessage.deleted_at == None,  # noqa: E711
        ).scalar() or 0
    except Exception:
        message_count = 0

    # 오늘/전체 방문 수: visit_count 컬럼 있으면 사용, 없으면 0
    today_visits = 0
    total_visits = 0
    try:
        if hasattr(room, "view_count"):
            total_visits = room.view_count or 0
        if hasattr(room, "today_view_count"):
            today_visits = room.today_view_count or 0
    except Exception:
        pass

    return {
        "todayVisits":  today_visits,
        "totalVisits":  total_visits,
        "messageCount": message_count,
    }


@router.get("/daily-signups")
def get_daily_signups(
    days: int = 14,
    date_from: str = "",
    date_to: str = "",
    db: Session = Depends(get_db),
    admin=Depends(_require_admin),
):
    """일별 가입자 수 — date_from/date_to(YYYY-MM-DD) 또는 days"""
    start, end = _resolve_period(date_from, date_to, default_days=max(1, min(366, int(days or 14))))
    rows = db.execute(
        text("""
            SELECT DATE(created_at) as d, COUNT(*) as cnt
            FROM users
            WHERE created_at >= :start AND created_at < :end
              AND (user_type IS NULL OR user_type != 'admin')
              AND login_id IS NOT NULL AND login_id != ''
            GROUP BY DATE(created_at)
            ORDER BY d ASC
        """),
        {"start": start, "end": end},
    ).fetchall()
    return [{"date": str(r[0]), "count": int(r[1])} for r in rows]


def _parse_day(value: str | None):
    raw = (value or "").strip()[:10]
    if not raw:
        return None
    try:
        return datetime.strptime(raw, "%Y-%m-%d")
    except Exception:
        return None


def _resolve_period(date_from: str = "", date_to: str = "", default_days: int = 30):
    """반환: (start inclusive, end exclusive) UTC naive."""
    start = _parse_day(date_from)
    end_day = _parse_day(date_to)
    now = datetime.utcnow()
    if end_day:
        end = end_day + timedelta(days=1)
    else:
        end = now + timedelta(days=1)
        end = datetime(end.year, end.month, end.day)
    if not start:
        if default_days and default_days > 0:
            start = end - timedelta(days=default_days)
            start = datetime(start.year, start.month, start.day)
        else:
            start = datetime(2000, 1, 1)
    if start >= end:
        start = end - timedelta(days=1)
    return start, end


@router.get("/members")
def list_members(
    page: int = 1,
    limit: int = 20,
    search: str = "",
    role: str = "",
    date_from: str = "",
    date_to: str = "",
    db: Session = Depends(get_db),
    admin=Depends(_require_admin),
):
    """회원·권한 관리용 전체 사용자 목록 (admin 포함)"""
    from sqlalchemy import or_, and_, not_
    try:
        from app.services.aes256_crypto import decrypt_text
    except Exception:
        def decrypt_text(val):  # noqa: N802
            return val

    _backfill_null_created_at(db)

    page = max(1, int(page or 1))
    limit = max(1, min(100, int(limit or 20)))

    query = db.query(User).filter(User.login_id.isnot(None), User.login_id != "")
    query = apply_dt_range(query, User.created_at, date_from or None, date_to or None)
    if search.strip():
        q = f"%{search.strip()}%"
        query = query.filter(
            or_(User.login_id.ilike(q), User.name.ilike(q))
        )
    if role.strip():
        r = role.strip().lower()
        if r == "admin":
            query = query.filter(or_(User.role == "admin", User.user_type == "admin"))
        elif r == "staff":
            query = query.filter(or_(User.role == "staff", User.user_type == "staff"))
        else:
            query = query.filter(
                and_(
                    or_(User.user_type.is_(None), not_(User.user_type.in_(["admin", "staff"]))),
                    or_(User.role.is_(None), not_(User.role.in_(["admin", "staff"]))),
                )
            )

    total = query.count()
    users = query.order_by(User.id.desc()).offset((page - 1) * limit).limit(limit).all()
    plan_map = _active_plan_map(db, [u.id for u in users])

    def _dec(val, fallback=""):
        if not val:
            return fallback
        try:
            return decrypt_text(val) or fallback
        except Exception:
            return fallback

    def _effective_role(u: User) -> str:
        role_v = (getattr(u, "role", None) or "").strip().lower()
        type_v = (getattr(u, "user_type", None) or "").strip().lower()
        if role_v == "admin" or type_v == "admin":
            return "admin"
        if role_v == "staff" or type_v == "staff":
            return "staff"
        return "user"

    items = []
    for u in users:
        try:
            room_count = db.query(func.count(MemorialRoom.id)).filter(
                MemorialRoom.owner_user_id == u.id
            ).scalar() or 0
        except Exception:
            room_count = 0
        membership = _serialize_membership(plan_map.get(u.id, "FREE"))
        items.append({
            "id": u.id,
            "login_id": u.login_id,
            "name": _dec(u.name, u.login_id or ""),
            "email": _dec(u.email, ""),
            "phone": _dec(u.phone, ""),
            "role": _effective_role(u),
            "user_type": u.user_type or "visitor",
            "raw_role": getattr(u, "role", None) or "user",
            "room_count": room_count,
            "created_at": u.created_at.isoformat() if u.created_at else datetime.utcnow().isoformat(),
            "plan_code": membership["plan_code"],
            "plan_name": membership["plan_name"],
            "is_paid": membership["is_paid"],
            "member_type": membership["member_type"],
        })

    # 권한별 집계 (전체 로드 대신 COUNT 쿼리)
    role_counts = {"admin": 0, "staff": 0, "user": 0}
    try:
        rc_q = db.query(User.id, User.role, User.user_type).filter(
            User.login_id.isnot(None), User.login_id != ""
        )
        rc_q = apply_dt_range(rc_q, User.created_at, date_from or None, date_to or None)
        rows = rc_q.all()
        for _, role_v, type_v in rows:
            rv = (role_v or "").strip().lower()
            tv = (type_v or "").strip().lower()
            if rv == "admin" or tv == "admin":
                role_counts["admin"] += 1
            elif rv == "staff" or tv == "staff":
                role_counts["staff"] += 1
            else:
                role_counts["user"] += 1
    except Exception:
        role_counts["user"] = total

    membership = _membership_stats(db, date_from=date_from, date_to=date_to)

    return {
        "total": total,
        "page": page,
        "limit": limit,
        "pages": max(1, (total + limit - 1) // limit) if total else 1,
        "users": items,
        "role_counts": role_counts,
        "free_members": membership["free_members"],
        "paid_members": membership["paid_members"],
        "plan_breakdown": membership["plan_breakdown"],
    }


class MemberRoleUpdate(BaseModel):
    role: str = Field(..., description="admin|staff|user")


@router.patch("/members/{user_id}/role")
def update_member_role(
    user_id: int,
    body: MemberRoleUpdate,
    db: Session = Depends(get_db),
    admin=Depends(_require_admin),
):
    """회원 역할(role/user_type) 변경"""
    new_role = str(body.role or "").strip().lower()
    if new_role not in ("admin", "staff", "user"):
        raise HTTPException(status_code=400, detail="role은 admin|staff|user 중 하나여야 합니다.")

    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="사용자를 찾을 수 없습니다.")

    # 자기 자신의 admin 권한 제거 방지
    if admin.id == user.id and new_role != "admin":
        raise HTTPException(status_code=400, detail="본인의 관리자 권한은 해제할 수 없습니다.")

    if new_role == "admin":
        user.role = "admin"
        user.user_type = "admin"
    elif new_role == "staff":
        user.role = "staff"
        user.user_type = "staff"
    else:
        user.role = "user"
        user.user_type = "visitor"

    db.add(user)
    db.commit()
    db.refresh(user)

    return {
        "ok": True,
        "id": user.id,
        "login_id": user.login_id,
        "role": new_role,
        "user_type": user.user_type,
        "message": f"{user.login_id} 권한을 {new_role}(으)로 변경했습니다.",
    }


@router.get("/ops-summary")
def get_ops_summary(
    date_from: str = "",
    date_to: str = "",
    db: Session = Depends(get_db),
    admin=Depends(_require_admin),
):
    """통계·로그 탭용 운영 요약 — date_from/date_to(YYYY-MM-DD) 기간 집계가 핵심."""
    from app.models.community import CommunityFeedback

    _backfill_null_created_at(db)

    # 기간 미지정 시 최근 30일
    start, end = _resolve_period(date_from, date_to, default_days=30)
    period_days = max(1, (end.date() - start.date()).days)

    total_users = db.query(func.count(User.id)).filter(
        User.login_id.isnot(None), User.login_id != ""
    ).scalar() or 0
    total_rooms = db.query(func.count(MemorialRoom.id)).scalar() or 0
    public_rooms = db.query(func.count(MemorialRoom.id)).filter(
        MemorialRoom.is_public == True  # noqa: E712
    ).scalar() or 0

    from sqlalchemy import or_

    period_new_users = db.query(func.count(User.id)).filter(
        User.created_at >= start,
        User.created_at < end,
        User.login_id.isnot(None),
        User.login_id != "",
        or_(User.user_type.is_(None), User.user_type != "admin"),
    ).scalar() or 0

    period_new_rooms = db.query(func.count(MemorialRoom.id)).filter(
        MemorialRoom.created_at >= start,
        MemorialRoom.created_at < end,
    ).scalar() or 0

    period_public_rooms = db.query(func.count(MemorialRoom.id)).filter(
        MemorialRoom.created_at >= start,
        MemorialRoom.created_at < end,
        MemorialRoom.is_public == True,  # noqa: E712
    ).scalar() or 0

    fb_q = db.query(CommunityFeedback).filter(
        CommunityFeedback.created_at >= start,
        CommunityFeedback.created_at < end,
    )
    period_feedback = fb_q.count()
    fb_by_status = {}
    try:
        rows = (
            db.query(CommunityFeedback.status, func.count(CommunityFeedback.id))
            .filter(
                CommunityFeedback.created_at >= start,
                CommunityFeedback.created_at < end,
            )
            .group_by(CommunityFeedback.status)
            .all()
        )
        for st, cnt in rows:
            key = st.value if hasattr(st, "value") else str(st)
            fb_by_status[key] = cnt
    except Exception:
        fb_by_status = {}

    membership = _membership_stats(db)

    # 하위 호환 키 (기존 UI)
    since_7 = datetime.utcnow() - timedelta(days=7)
    since_30 = datetime.utcnow() - timedelta(days=30)
    new_users_7 = db.query(func.count(User.id)).filter(User.created_at >= since_7).scalar() or 0
    new_users_30 = db.query(func.count(User.id)).filter(User.created_at >= since_30).scalar() or 0
    new_rooms_7 = db.query(func.count(MemorialRoom.id)).filter(
        MemorialRoom.created_at >= since_7
    ).scalar() or 0

    return {
        "date_from": start.strftime("%Y-%m-%d"),
        "date_to": (end - timedelta(days=1)).strftime("%Y-%m-%d"),
        "period_days": period_days,
        "period_new_users": period_new_users,
        "period_new_rooms": period_new_rooms,
        "period_public_rooms": period_public_rooms,
        "period_feedback": period_feedback,
        "feedback_total": period_feedback,
        "feedback_by_status": fb_by_status,
        "total_users": total_users,
        "total_rooms": total_rooms,
        "public_rooms": public_rooms,
        "new_users_7d": new_users_7,
        "new_users_30d": new_users_30,
        "new_rooms_7d": new_rooms_7,
        "free_members": membership["free_members"],
        "paid_members": membership["paid_members"],
        "plan_breakdown": membership["plan_breakdown"],
    }


@router.get("/dashboard")
def get_ops_dashboard(
    days: int = 14,
    date_from: str = "",
    date_to: str = "",
    db: Session = Depends(get_db),
    admin=Depends(_require_admin),
):
    """운영 대시보드 한 화면 — 헌화·방문·제사당·부고·봉안당·매출."""
    from app.services.ops_dashboard import build_ops_dashboard

    start, end = _resolve_period(
        date_from, date_to, default_days=max(1, min(366, int(days or 14)))
    )
    return build_ops_dashboard(db, start, end)


@router.get("/columbarium-detail")
def get_columbarium_detail(
    name: str = "",
    q: str = "",
    sido: str = "",
    zone: str = "",
    floor: str = "",
    limit: int = 200,
    db: Session = Depends(get_db),
    admin=Depends(_require_admin),
):
    """봉안당별 사용 상세 검색 — 동·층 집계 + 추모관 목록."""
    from app.services.ops_dashboard import build_columbarium_detail

    return build_columbarium_detail(
        db, name=name, q=q, sido=sido, zone=zone, floor=floor, limit=limit
    )


def _channel_sql(alias: str = ""):
    from app.api.public_stats import CHANNEL_SQL
    if not alias:
        return CHANNEL_SQL
    return CHANNEL_SQL.replace("channel", f"{alias}.channel").replace(
        "user_agent", f"{alias}.user_agent"
    )


def _visit_period_where(page_kind: str = ""):
    kind = (page_kind or "").strip().lower()
    where = ["visit_date >= :d_from", "visit_date < :d_to"]
    extra = {}
    if kind in ("homepage", "user", "memorial"):
        where.append("page_kind = :kind")
        extra["kind"] = kind
    return " AND ".join(where), extra, kind


def _as_day(val) -> date | None:
    if val is None:
        return None
    if isinstance(val, datetime):
        return val.date()
    if isinstance(val, date):
        return val
    try:
        return datetime.strptime(str(val)[:10], "%Y-%m-%d").date()
    except Exception:
        return None


def _iso_dt(val):
    if val is None:
        return None
    if hasattr(val, "isoformat"):
        return val.isoformat()
    return str(val)


def _visit_anomaly(visits: int, period_days: int, by_date: dict, last_date: date | None):
    if period_days < 3 or visits < 3:
        return None
    avg = visits / period_days
    last_cnt = int(by_date.get(last_date, 0) or 0) if last_date else 0
    peak = max(by_date.values(), default=0) if by_date else 0
    if last_cnt >= max(avg * 2.5, avg + 3) and last_cnt >= 4:
        return {
            "kind": "up",
            "label": "급증",
            "note": f"최근일 {last_cnt}건 · 일평균 {avg:.1f}건",
        }
    if peak >= max(avg * 3, avg + 5) and peak >= 5:
        return {
            "kind": "up",
            "label": "급증",
            "note": f"기간 중 하루 {peak}건 · 일평균 {avg:.1f}건",
        }
    if avg >= 2 and last_cnt <= avg * 0.35:
        return {
            "kind": "down",
            "label": "급감",
            "note": f"최근일 {last_cnt}건 · 일평균 {avg:.1f}건",
        }
    return None


def _top_referrer(rows_by_key: list[tuple]) -> dict | None:
    from app.api.public_stats import classify_referrer

    buckets = {}
    for raw, cnt in rows_by_key:
        info = classify_referrer(raw)
        key = (info["source"], info["host"], info["label"])
        buckets[key] = buckets.get(key, 0) + int(cnt or 0)
    if not buckets:
        return None
    (source, host, label), visits = max(buckets.items(), key=lambda x: x[1])
    return {"source": source, "host": host, "label": label, "visits": visits}


@router.get("/page-visits")
def get_page_visits(
    date_from: str = "",
    date_to: str = "",
    page_kind: str = "",
    limit: int = 200,
    db: Session = Depends(get_db),
    admin=Depends(_require_admin),
):
    """
    URL별 외부 접속 통계 (관리자).
    page_kind: homepage | user | memorial | (빈값=전체)
    """
    from app.api.public_stats import _ensure_page_visits_table, revisit_rate

    start, end = _resolve_period(date_from, date_to, default_days=30)
    ch = _channel_sql()
    ch_v = _channel_sql("v")
    lim = max(1, min(500, int(limit or 200)))
    try:
        _ensure_page_visits_table(db)
    except Exception:
        pass

    where_sql, extra, _kind = _visit_period_where(page_kind)
    params = {
        "d_from": start.strftime("%Y-%m-%d"),
        "d_to": end.strftime("%Y-%m-%d"),
        "lim": lim,
        **extra,
    }
    period_days = max(1, (end.date() - start.date()).days)
    last_date = end.date() - timedelta(days=1)

    summary = {
        "homepage": 0,
        "user": 0,
        "memorial": 0,
        "total": 0,
        "unique_visitors": 0,
        "revisit_rate": None,
        "pc": 0,
        "mobile": 0,
        "app": 0,
        "anomaly_count": 0,
    }
    try:
        rows = db.execute(
            text(
                f"""
                SELECT
                  page_kind,
                  COUNT(*) AS cnt,
                  COUNT(DISTINCT visitor_key) AS uniq,
                  SUM(CASE WHEN ({ch}) = 'pc' THEN 1 ELSE 0 END) AS pc,
                  SUM(CASE WHEN ({ch}) = 'mobile' THEN 1 ELSE 0 END) AS mobile,
                  SUM(CASE WHEN ({ch}) = 'app' THEN 1 ELSE 0 END) AS app
                FROM site_page_visits
                WHERE {where_sql}
                GROUP BY page_kind
                """
            ),
            params,
        ).fetchall()
        uniq_total = 0
        for r in rows:
            k = (r[0] or "").strip().lower()
            c = int(r[1] or 0)
            if k in summary:
                summary[k] = c
            summary["total"] += c
            uniq_total += int(r[2] or 0)
            summary["pc"] += int(r[3] or 0)
            summary["mobile"] += int(r[4] or 0)
            summary["app"] += int(r[5] or 0)
        # 구분별 unique 합은 중복될 수 있어 전체 unique 를 다시 집계
        try:
            urow = db.execute(
                text(
                    f"SELECT COUNT(DISTINCT visitor_key) FROM site_page_visits WHERE {where_sql}"
                ),
                params,
            ).first()
            summary["unique_visitors"] = int(urow[0] or 0) if urow else uniq_total
        except Exception:
            summary["unique_visitors"] = uniq_total
        summary["revisit_rate"] = revisit_rate(summary["total"], summary["unique_visitors"])
    except Exception:
        try:
            db.rollback()
        except Exception:
            pass

    items = []
    try:
        rows = db.execute(
            text(
                f"""
                SELECT
                  v.path,
                  v.page_kind,
                  COUNT(*) AS visits,
                  COUNT(DISTINCT v.visitor_key) AS unique_visitors,
                  MAX(v.created_at) AS last_visit_at,
                  MAX(v.room_id) AS room_id,
                  SUM(CASE WHEN ({ch_v}) = 'pc' THEN 1 ELSE 0 END) AS pc,
                  SUM(CASE WHEN ({ch_v}) = 'mobile' THEN 1 ELSE 0 END) AS mobile,
                  SUM(CASE WHEN ({ch_v}) = 'app' THEN 1 ELSE 0 END) AS app,
                  MAX(r.title) AS room_title,
                  MAX(d.name) AS deceased_name
                FROM site_page_visits v
                LEFT JOIN memorial_rooms r ON r.id = v.room_id
                LEFT JOIN deceased d ON d.id = r.deceased_id
                WHERE {where_sql.replace("visit_date", "v.visit_date").replace("page_kind", "v.page_kind")}
                GROUP BY v.path, v.page_kind
                ORDER BY visits DESC, last_visit_at DESC
                LIMIT :lim
                """
            ),
            params,
        ).fetchall()
        for r in rows:
            visits = int(r[2] or 0)
            uniq = int(r[3] or 0)
            items.append(
                {
                    "path": r[0],
                    "page_kind": r[1],
                    "visits": visits,
                    "unique_visitors": uniq,
                    "revisit_rate": revisit_rate(visits, uniq),
                    "last_visit_at": _iso_dt(r[4]),
                    "room_id": int(r[5]) if r[5] is not None else None,
                    "devices": {
                        "pc": int(r[6] or 0),
                        "mobile": int(r[7] or 0),
                        "app": int(r[8] or 0),
                    },
                    "room_title": (r[9] or "").strip() or None,
                    "deceased_name": (r[10] or "").strip() or None,
                    "top_referrer": None,
                    "anomaly": None,
                }
            )
    except Exception as exc:
        try:
            db.rollback()
        except Exception:
            pass
        return {
            "summary": summary,
            "items": [],
            "rooms": [],
            "period": {"from": params["d_from"], "to": params["d_to"], "days": period_days},
            "error": str(exc)[:200],
        }

    item_keys = {(it["path"], it["page_kind"]) for it in items}
    daily_map = defaultdict(dict)
    ref_map = defaultdict(list)
    if items:
        try:
            drows = db.execute(
                text(
                    f"""
                    SELECT path, page_kind, visit_date, COUNT(*) AS cnt
                    FROM site_page_visits
                    WHERE {where_sql}
                    GROUP BY path, page_kind, visit_date
                    """
                ),
                params,
            ).fetchall()
            for r in drows:
                key = (r[0], r[1])
                if key not in item_keys:
                    continue
                day = _as_day(r[2])
                if day:
                    daily_map[key][day] = int(r[3] or 0)
        except Exception:
            try:
                db.rollback()
            except Exception:
                pass
        try:
            rrows = db.execute(
                text(
                    f"""
                    SELECT path, page_kind, referrer, COUNT(*) AS cnt
                    FROM site_page_visits
                    WHERE {where_sql}
                    GROUP BY path, page_kind, referrer
                    """
                ),
                params,
            ).fetchall()
            for r in rrows:
                key = (r[0], r[1])
                if key not in item_keys:
                    continue
                ref_map[key].append((r[2], int(r[3] or 0)))
        except Exception:
            try:
                db.rollback()
            except Exception:
                pass

    anomaly_count = 0
    for it in items:
        key = (it["path"], it["page_kind"])
        it["top_referrer"] = _top_referrer(ref_map.get(key, []))
        it["anomaly"] = _visit_anomaly(it["visits"], period_days, daily_map.get(key, {}), last_date)
        if it["anomaly"]:
            anomaly_count += 1
    summary["anomaly_count"] = anomaly_count

    rooms = []
    try:
        room_where = where_sql.replace("visit_date", "v.visit_date").replace("page_kind", "v.page_kind")
        room_params = dict(params)
        if "kind" not in room_params:
            room_where = f"{room_where} AND v.page_kind = 'memorial'"
        rrows = db.execute(
            text(
                f"""
                SELECT
                  v.room_id,
                  MAX(r.title) AS room_title,
                  MAX(d.name) AS deceased_name,
                  COUNT(*) AS visits,
                  COUNT(DISTINCT v.visitor_key) AS unique_visitors,
                  COUNT(DISTINCT v.path) AS path_count,
                  SUM(CASE WHEN ({ch_v}) = 'pc' THEN 1 ELSE 0 END) AS pc,
                  SUM(CASE WHEN ({ch_v}) = 'mobile' THEN 1 ELSE 0 END) AS mobile,
                  SUM(CASE WHEN ({ch_v}) = 'app' THEN 1 ELSE 0 END) AS app,
                  MAX(v.created_at) AS last_visit_at
                FROM site_page_visits v
                LEFT JOIN memorial_rooms r ON r.id = v.room_id
                LEFT JOIN deceased d ON d.id = r.deceased_id
                WHERE {room_where}
                  AND v.room_id IS NOT NULL
                GROUP BY v.room_id
                ORDER BY visits DESC, last_visit_at DESC
                LIMIT :lim
                """
            ),
            room_params,
        ).fetchall()
        for r in rrows:
            visits = int(r[3] or 0)
            uniq = int(r[4] or 0)
            rooms.append(
                {
                    "room_id": int(r[0]),
                    "room_title": (r[1] or "").strip() or None,
                    "deceased_name": (r[2] or "").strip() or None,
                    "visits": visits,
                    "unique_visitors": uniq,
                    "revisit_rate": revisit_rate(visits, uniq),
                    "path_count": int(r[5] or 0),
                    "devices": {
                        "pc": int(r[6] or 0),
                        "mobile": int(r[7] or 0),
                        "app": int(r[8] or 0),
                    },
                    "last_visit_at": _iso_dt(r[9]),
                }
            )
    except Exception:
        try:
            db.rollback()
        except Exception:
            pass

    return {
        "summary": summary,
        "items": items,
        "rooms": rooms,
        "period": {"from": params["d_from"], "to": params["d_to"], "days": period_days},
    }


@router.get("/page-visits/daily")
def get_page_visit_daily(
    path: str,
    page_kind: str = "",
    date_from: str = "",
    date_to: str = "",
    db: Session = Depends(get_db),
    admin=Depends(_require_admin),
):
    """한 URL의 날짜별 접속 · 기기 · 유입."""
    from app.api.public_stats import (
        _ensure_page_visits_table,
        _normalize_path,
        classify_referrer,
        revisit_rate,
    )
    ch = _channel_sql()

    start, end = _resolve_period(date_from, date_to, default_days=30)
    try:
        _ensure_page_visits_table(db)
    except Exception:
        pass

    norm = _normalize_path(path or "/")
    kind = (page_kind or "").strip().lower()
    params = {
        "d_from": start.strftime("%Y-%m-%d"),
        "d_to": end.strftime("%Y-%m-%d"),
        "path": norm,
    }
    where = ["visit_date >= :d_from", "visit_date < :d_to", "path = :path"]
    if kind in ("homepage", "user", "memorial"):
        where.append("page_kind = :kind")
        params["kind"] = kind
    where_sql = " AND ".join(where)

    daily_raw = {}
    try:
        rows = db.execute(
            text(
                f"""
                SELECT
                  visit_date,
                  COUNT(*) AS visits,
                  COUNT(DISTINCT visitor_key) AS unique_visitors,
                  SUM(CASE WHEN ({ch}) = 'pc' THEN 1 ELSE 0 END) AS pc,
                  SUM(CASE WHEN ({ch}) = 'mobile' THEN 1 ELSE 0 END) AS mobile,
                  SUM(CASE WHEN ({ch}) = 'app' THEN 1 ELSE 0 END) AS app
                FROM site_page_visits
                WHERE {where_sql}
                GROUP BY visit_date
                ORDER BY visit_date
                """
            ),
            params,
        ).fetchall()
        for r in rows:
            day = _as_day(r[0])
            if not day:
                continue
            daily_raw[day] = {
                "visits": int(r[1] or 0),
                "unique_visitors": int(r[2] or 0),
                "pc": int(r[3] or 0),
                "mobile": int(r[4] or 0),
                "app": int(r[5] or 0),
            }
    except Exception as exc:
        try:
            db.rollback()
        except Exception:
            pass
        return {"path": norm, "page_kind": kind, "daily": [], "error": str(exc)[:200]}

    daily = []
    cur = start.date()
    last = end.date() - timedelta(days=1)
    while cur <= last:
        row = daily_raw.get(cur) or {
            "visits": 0, "unique_visitors": 0, "pc": 0, "mobile": 0, "app": 0,
        }
        daily.append({"date": cur.isoformat(), **row})
        cur += timedelta(days=1)

    referrers = []
    try:
        rrows = db.execute(
            text(
                f"""
                SELECT referrer, COUNT(*) AS cnt
                FROM site_page_visits
                WHERE {where_sql}
                GROUP BY referrer
                ORDER BY cnt DESC
                LIMIT 12
                """
            ),
            params,
        ).fetchall()
        buckets = {}
        for raw, cnt in rrows:
            info = classify_referrer(raw)
            key = (info["source"], info["host"], info["label"])
            buckets[key] = buckets.get(key, 0) + int(cnt or 0)
        referrers = [
            {"source": s, "host": h, "label": lab, "visits": n}
            for (s, h, lab), n in sorted(buckets.items(), key=lambda x: -x[1])
        ]
    except Exception:
        try:
            db.rollback()
        except Exception:
            pass

    room = None
    try:
        meta = db.execute(
            text(
                f"""
                SELECT
                  MAX(v.page_kind),
                  MAX(v.room_id),
                  MAX(r.title),
                  MAX(d.name),
                  COUNT(*) AS visits,
                  COUNT(DISTINCT v.visitor_key) AS uniq
                FROM site_page_visits v
                LEFT JOIN memorial_rooms r ON r.id = v.room_id
                LEFT JOIN deceased d ON d.id = r.deceased_id
                WHERE v.visit_date >= :d_from AND v.visit_date < :d_to AND v.path = :path
                  {"AND v.page_kind = :kind" if kind in ("homepage", "user", "memorial") else ""}
                """
            ),
            params,
        ).first()
        if meta:
            room = {
                "page_kind": meta[0],
                "room_id": int(meta[1]) if meta[1] is not None else None,
                "room_title": (meta[2] or "").strip() or None,
                "deceased_name": (meta[3] or "").strip() or None,
                "visits": int(meta[4] or 0),
                "unique_visitors": int(meta[5] or 0),
                "revisit_rate": revisit_rate(int(meta[4] or 0), int(meta[5] or 0)),
            }
    except Exception:
        try:
            db.rollback()
        except Exception:
            pass

    devices = {
        "pc": sum(d["pc"] for d in daily),
        "mobile": sum(d["mobile"] for d in daily),
        "app": sum(d["app"] for d in daily),
    }
    return {
        "path": norm,
        "page_kind": kind or (room or {}).get("page_kind") or "",
        "daily": daily,
        "referrers": referrers,
        "devices": devices,
        "room": room,
        "period": {
            "from": params["d_from"],
            "to": params["d_to"],
            "days": max(1, (end.date() - start.date()).days),
        },
    }

