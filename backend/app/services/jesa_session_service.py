# app/services/jesa_session_service.py
"""제사방 세션 — 대기/진행중/종료 모니터링 (경량)."""
from __future__ import annotations

import logging
from datetime import datetime
from typing import Any, Optional

from app.core.date_range import apply_dt_range

from sqlalchemy import func, or_
from sqlalchemy.orm import Session

from app.models.jesa_session import JesaSession
from app.models.memorial_room import MemorialRoom
from app.models.pricing import PointChargeOrder
from app.models.user import User

logger = logging.getLogger("eruso.jesa_session")

JESA_PRODUCT_CODES = ("SEONGSIM_GENERAL", "SEONGSIM_PREMIUM")


def _jesa_product_filter():
    """SEONGSIM_* 전부 (코드 변형 대비)."""
    return PointChargeOrder.product_code.like("SEONGSIM_%")


def _now() -> datetime:
    return datetime.utcnow()


def _norm_code(raw: Optional[str]) -> Optional[str]:
    c = (raw or "").strip().upper()
    return c or None


def _norm_svc(raw: Optional[str]) -> Optional[str]:
    s = (raw or "").strip().lower()
    if s in ("general", "premium", "trial", "3d"):
        return s
    return s or None


def _svc_from_product(code: str) -> str:
    c = (code or "").upper()
    if c.startswith("SEONGSIM_PREMIUM"):
        return "premium"
    return "general"


def serialize_session(
    row: JesaSession,
    *,
    owner: Optional[User] = None,
    memorial: Optional[MemorialRoom] = None,
    now: Optional[datetime] = None,
) -> dict[str, Any]:
    now = now or _now()
    status = row.status if row.status in ("waiting", "active", "ended") else (
        "active" if row.status == "stale" else row.status
    )
    duration_sec = None
    end = row.ended_at or now
    if row.opened_at:
        duration_sec = max(0, int((end - row.opened_at).total_seconds()))

    opened = row.opened_at.isoformat() + "Z" if row.opened_at else None
    ended = row.ended_at.isoformat() + "Z" if row.ended_at else None
    return {
        "id": int(row.id),
        "kind": "session",
        "jesa_room_code": row.jesa_room_code,
        "jesa_service_type": row.jesa_service_type,
        "status": status,
        "owner_user_id": int(row.owner_user_id),
        "owner_login_id": getattr(owner, "login_id", None) if owner else None,
        "owner_name": getattr(owner, "name", None) if owner else None,
        "memorial_room_id": int(row.memorial_room_id) if row.memorial_room_id else None,
        "memorial_title": (
            (memorial.title or getattr(memorial, "memorial_name", None))
            if memorial
            else None
        ),
        "is_trial": bool(row.is_trial),
        "opened_at": opened,
        "ended_at": ended,
        "end_reason": row.end_reason,
        "pass_order_id": row.pass_order_id,
        "duration_sec": duration_sec,
        "activity_at": opened or ended,
    }


def serialize_waiting_pass(
    order: PointChargeOrder,
    *,
    owner: Optional[User] = None,
) -> dict[str, Any]:
    svc = _svc_from_product(str(order.product_code or ""))
    opened = order.paid_at.isoformat() + "Z" if order.paid_at else None
    return {
        "id": f"pass-{order.id}",
        "kind": "pass",
        "jesa_room_code": None,
        "jesa_service_type": svc,
        "status": "waiting",
        "owner_user_id": int(order.user_id),
        "owner_login_id": getattr(owner, "login_id", None) if owner else None,
        "owner_name": getattr(owner, "name", None) if owner else None,
        "memorial_room_id": None,
        "memorial_title": None,
        "is_trial": False,
        "opened_at": opened,
        "ended_at": None,
        "end_reason": None,
        "pass_order_id": order.order_id,
        "duration_sec": None,
        "amount_krw": int(order.amount_krw or 0),
        "product_code": order.product_code,
        "activity_at": opened,
    }


def serialize_used_pass(
    order: PointChargeOrder,
    *,
    owner: Optional[User] = None,
) -> dict[str, Any]:
    """소진(used) 이용권 — 관리자 원복(재사용) 대상."""
    svc = _svc_from_product(str(order.product_code or ""))
    used_at = order.updated_at or order.paid_at
    opened = order.paid_at.isoformat() + "Z" if order.paid_at else None
    ended = used_at.isoformat() + "Z" if used_at else None
    return {
        "id": f"used-{order.id}",
        "kind": "used_pass",
        "jesa_room_code": None,
        "jesa_service_type": svc,
        "status": "used",
        "owner_user_id": int(order.user_id),
        "owner_login_id": getattr(owner, "login_id", None) if owner else None,
        "owner_name": getattr(owner, "name", None) if owner else None,
        "memorial_room_id": None,
        "memorial_title": None,
        "is_trial": False,
        "opened_at": opened,
        "ended_at": ended,
        "end_reason": "consumed",
        "pass_order_id": order.order_id,
        "duration_sec": None,
        "amount_krw": int(order.amount_krw or 0),
        "product_code": order.product_code,
        "activity_at": ended or opened,
    }


def list_used_passes(
    db: Session,
    *,
    service_type: Optional[str] = None,
    q: Optional[str] = None,
    date_from: Optional[str] = None,
    date_to: Optional[str] = None,
    limit: int = 50,
    offset: int = 0,
) -> tuple[list[dict[str, Any]], int]:
    """소진(used)된 제사당 1회 이용권 목록."""
    query = db.query(PointChargeOrder).filter(
        func.lower(PointChargeOrder.status) == "used",
        _jesa_product_filter(),
    )
    query = apply_dt_range(query, PointChargeOrder.paid_at, date_from, date_to)
    svc = _norm_svc(service_type)
    if svc == "premium":
        query = query.filter(PointChargeOrder.product_code.like("SEONGSIM_PREMIUM%"))
    elif svc == "general":
        query = query.filter(
            PointChargeOrder.product_code.like("SEONGSIM_GENERAL%"),
            ~PointChargeOrder.product_code.like("SEONGSIM_PREMIUM%"),
        )

    keyword = (q or "").strip()
    if keyword:
        like = f"%{keyword}%"
        owner_ids = [
            u.id
            for u in db.query(User.id)
            .filter(or_(User.login_id.like(like), User.name.like(like)))
            .limit(200)
            .all()
        ]
        order_clauses = [PointChargeOrder.order_id.like(like)]
        if owner_ids:
            order_clauses.append(PointChargeOrder.user_id.in_(owner_ids))
        query = query.filter(or_(*order_clauses))

    total = int(query.count() or 0)
    cap = min(500, max(1, int(limit or 50)))
    rows = (
        query.order_by(PointChargeOrder.updated_at.desc())
        .offset(max(0, offset))
        .limit(cap)
        .all()
    )

    oids = {int(r.user_id) for r in rows}
    owner_map = {}
    if oids:
        for u in db.query(User).filter(User.id.in_(oids)).all():
            owner_map[int(u.id)] = u

    items = [
        serialize_used_pass(r, owner=owner_map.get(int(r.user_id))) for r in rows
    ]
    return items, total


def restore_jesa_pass(
    db: Session,
    *,
    order_id: str,
    reason: Optional[str] = None,
    admin_login: Optional[str] = None,
    commit: bool = True,
) -> Optional[PointChargeOrder]:
    """
    소진된 제사당 1회 이용권을 미사용(paid)으로 원복 → 재입장·재사용 가능.
    """
    oid = (order_id or "").strip()
    if not oid:
        return None

    order = (
        db.query(PointChargeOrder)
        .filter(
            PointChargeOrder.order_id == oid,
            _jesa_product_filter(),
        )
        .first()
    )
    if not order:
        return None
    if order.status != "used":
        raise ValueError(
            f"원복은 소진(used) 상태만 가능합니다. 현재: {order.status}"
        )
    if not order.paid_at:
        raise ValueError("결제 시각(paid_at)이 없는 주문은 원복할 수 없습니다.")

    order.status = "paid"
    order.updated_at = _now()
    db.flush()
    if commit:
        db.commit()
        db.refresh(order)

    logger.info(
        "jesa_pass restore: order=%s user=%d product=%s admin=%s reason=%s",
        order.order_id,
        order.user_id,
        order.product_code,
        admin_login or "-",
        (reason or "admin_restore")[:120],
    )
    return order


def _product_code_for_svc(service_type: str) -> str:
    svc = (service_type or "general").strip().lower()
    if svc == "premium":
        return "SEONGSIM_PREMIUM"
    return "SEONGSIM_GENERAL"


def _resolve_user(
    db: Session,
    *,
    login_id: Optional[str] = None,
    user_id: Optional[int] = None,
) -> Optional[User]:
    if user_id is not None:
        return db.query(User).filter(User.id == int(user_id)).first()
    lid = (login_id or "").strip()
    if not lid:
        return None
    return db.query(User).filter(User.login_id == lid).first()


def _grant_paid_jesa_pass(
    db: Session,
    *,
    user_id: int,
    service_type: str = "general",
    reason: Optional[str] = None,
    admin_login: Optional[str] = None,
) -> PointChargeOrder:
    """긴급 조치용 — 미사용(paid) 제사당 1회권 신규 발급."""
    import uuid

    product_code = _product_code_for_svc(service_type)
    amount = 0  # 긴급 무상 부여 — 정산 매출에 잡히지 않도록 0원
    now = _now()
    order_id = f"eruso-EM-{uuid.uuid4().hex[:16].upper()}"
    admin_tag = (admin_login or "admin")[:40]
    order = PointChargeOrder(
        order_id=order_id,
        user_id=int(user_id),
        product_code=product_code,
        amount_krw=amount,
        points=0,
        pg_provider="admin_emergency",
        pg_tx_id=f"admin_emergency_{admin_tag}_{int(now.timestamp())}",
        status="paid",
        paid_at=now,
        created_at=now,
        updated_at=now,
    )
    db.add(order)
    db.flush()
    logger.info(
        "jesa_pass emergency_grant: order=%s user=%d product=%s admin=%s reason=%s",
        order.order_id,
        user_id,
        product_code,
        admin_tag,
        (reason or "emergency")[:120],
    )
    return order


def emergency_enable_jesa_pass(
    db: Session,
    *,
    login_id: Optional[str] = None,
    user_id: Optional[int] = None,
    order_id: Optional[str] = None,
    service_type: str = "general",
    reason: Optional[str] = None,
    admin_login: Optional[str] = None,
    commit: bool = True,
) -> dict[str, Any]:
    """
    긴급 조치: 목록에 없어도 즉시 재사용 가능하게 함.

    우선순위
    1) order_id 지정 → used면 원복 / paid면 그대로 / pending·failed면 paid 활성화
    2) 해당 유저·유형의 used 최신건 원복
    3) 이미 paid(미사용) 있으면 그대로 반환
    4) 없으면 신규 paid 이용권 발급 (삭제·미존재 대응)
    """
    reason = (reason or "긴급 재사용 부여").strip()[:200]
    svc = (service_type or "general").strip().lower()
    if svc not in ("general", "premium"):
        svc = "general"
    product_code = _product_code_for_svc(svc)

    oid = (order_id or "").strip()
    owner: Optional[User] = None
    action = "noop"
    order: Optional[PointChargeOrder] = None

    if oid:
        order = (
            db.query(PointChargeOrder)
            .filter(
                PointChargeOrder.order_id == oid,
                _jesa_product_filter(),
            )
            .first()
        )
        if not order:
            raise ValueError("해당 주문 ID의 제사당 이용권을 찾을 수 없습니다.")
        owner = db.query(User).filter(User.id == order.user_id).first()
        st = (order.status or "").lower()
        if st == "paid" and order.paid_at:
            action = "already_active"
        elif st == "used":
            order.status = "paid"
            if not order.paid_at:
                order.paid_at = _now()
            order.updated_at = _now()
            action = "restored"
        elif st in ("pending", "failed", "refunded"):
            # 긴급: 즉시 사용 가능하도록 paid 활성화 (환불건은 사유 로그만)
            order.status = "paid"
            order.paid_at = order.paid_at or _now()
            order.updated_at = _now()
            if not order.pg_provider or order.pg_provider in ("mock", "test"):
                order.pg_provider = "admin_emergency"
            tx = str(order.pg_tx_id or "").lower()
            if tx.startswith("mock_") or not order.pg_tx_id:
                tag = (admin_login or "admin")[:40]
                order.pg_tx_id = f"admin_emergency_{tag}_{int(_now().timestamp())}"
            action = "activated"
        else:
            raise ValueError(f"처리할 수 없는 주문 상태입니다: {order.status}")
    else:
        owner = _resolve_user(db, login_id=login_id, user_id=user_id)
        if not owner:
            raise ValueError("사용자를 찾을 수 없습니다. login_id를 확인해 주세요.")

        # 1) 소진건 원복
        used = (
            db.query(PointChargeOrder)
            .filter(
                PointChargeOrder.user_id == int(owner.id),
                PointChargeOrder.product_code == product_code,
                PointChargeOrder.status == "used",
            )
            .order_by(PointChargeOrder.updated_at.desc())
            .first()
        )
        if used:
            used.status = "paid"
            if not used.paid_at:
                used.paid_at = _now()
            used.updated_at = _now()
            order = used
            action = "restored"
        else:
            # 2) 이미 미사용
            paid = (
                db.query(PointChargeOrder)
                .filter(
                    PointChargeOrder.user_id == int(owner.id),
                    PointChargeOrder.product_code == product_code,
                    PointChargeOrder.status == "paid",
                    PointChargeOrder.paid_at.isnot(None),
                )
                .order_by(PointChargeOrder.paid_at.desc())
                .first()
            )
            if paid:
                order = paid
                action = "already_active"
            else:
                # 3) 신규 발급
                order = _grant_paid_jesa_pass(
                    db,
                    user_id=int(owner.id),
                    service_type=svc,
                    reason=reason,
                    admin_login=admin_login,
                )
                action = "granted"

    db.flush()
    if commit:
        db.commit()
        db.refresh(order)

    logger.info(
        "jesa_pass emergency: action=%s order=%s user=%s admin=%s reason=%s",
        action,
        order.order_id if order else None,
        getattr(owner, "id", None) or (order.user_id if order else None),
        admin_login or "-",
        reason,
    )
    return {
        "action": action,
        "order": order,
        "owner": owner,
        "reason": reason,
        "service_type": svc,
    }


def upsert_session_opened(
    db: Session,
    *,
    owner_user_id: int,
    jesa_room_code: str,
    jesa_service_type: Optional[str] = None,
    memorial_room_id: Optional[int] = None,
    is_trial: bool = False,
    participant_count: Optional[int] = None,
    current_step: Optional[str] = None,
    commit: bool = True,
) -> JesaSession:
    code = _norm_code(jesa_room_code)
    if not code:
        raise ValueError("jesa_room_code is required")
    svc = _norm_svc(jesa_service_type)
    if svc == "trial":
        is_trial = True
    now = _now()

    row = (
        db.query(JesaSession)
        .filter(
            JesaSession.owner_user_id == int(owner_user_id),
            JesaSession.jesa_room_code == code,
            JesaSession.status.in_(("active", "waiting")),
        )
        .order_by(JesaSession.opened_at.desc())
        .first()
    )
    if row:
        row.status = "active"
        row.last_heartbeat_at = now
        if svc:
            row.jesa_service_type = svc
        if memorial_room_id is not None:
            row.memorial_room_id = int(memorial_room_id)
        if participant_count is not None:
            row.participant_count = max(0, int(participant_count))
        if current_step:
            row.current_step = current_step[:64]
        row.is_trial = bool(is_trial) or bool(row.is_trial)
        row.updated_at = now
    else:
        row = JesaSession(
            jesa_room_code=code,
            jesa_service_type=svc,
            status="active",
            owner_user_id=int(owner_user_id),
            memorial_room_id=int(memorial_room_id) if memorial_room_id else None,
            is_trial=bool(is_trial),
            participant_count=max(0, int(participant_count or 0)),
            current_step=(current_step[:64] if current_step else None),
            opened_at=now,
            last_heartbeat_at=now,
        )
        db.add(row)

    db.flush()
    if commit:
        db.commit()
        db.refresh(row)
    logger.info(
        "jesa_session open: id=%s code=%s owner=%s svc=%s",
        row.id,
        code,
        owner_user_id,
        svc,
    )
    return row


def heartbeat_session(
    db: Session,
    *,
    owner_user_id: Optional[int] = None,
    jesa_room_code: Optional[str] = None,
    session_id: Optional[int] = None,
    participant_count: Optional[int] = None,
    current_step: Optional[str] = None,
    commit: bool = True,
) -> Optional[JesaSession]:
    """호환용 — 모니터링은 하트비트에 의존하지 않음."""
    now = _now()
    q = db.query(JesaSession).filter(JesaSession.status == "active")
    if session_id is not None:
        q = q.filter(JesaSession.id == int(session_id))
    else:
        code = _norm_code(jesa_room_code)
        if not code or owner_user_id is None:
            return None
        q = q.filter(
            JesaSession.owner_user_id == int(owner_user_id),
            JesaSession.jesa_room_code == code,
        )
    row = q.order_by(JesaSession.opened_at.desc()).first()
    if not row:
        return None

    row.last_heartbeat_at = now
    if participant_count is not None:
        row.participant_count = max(0, int(participant_count))
    if current_step:
        row.current_step = current_step[:64]
    row.updated_at = now
    db.flush()
    if commit:
        db.commit()
        db.refresh(row)
    return row


def end_session(
    db: Session,
    *,
    owner_user_id: Optional[int] = None,
    jesa_room_code: Optional[str] = None,
    session_id: Optional[int] = None,
    end_reason: str = "nest_close",
    pass_order_id: Optional[str] = None,
    commit: bool = True,
) -> Optional[JesaSession]:
    now = _now()
    q = db.query(JesaSession).filter(
        JesaSession.status.in_(("active", "waiting", "stale"))
    )
    if session_id is not None:
        q = q.filter(JesaSession.id == int(session_id))
    elif owner_user_id is not None:
        q = q.filter(JesaSession.owner_user_id == int(owner_user_id))
        code = _norm_code(jesa_room_code)
        if code:
            q = q.filter(JesaSession.jesa_room_code == code)
    else:
        return None

    row = q.order_by(JesaSession.opened_at.desc()).first()
    if not row:
        return None

    row.status = "ended"
    row.ended_at = now
    row.end_reason = (end_reason or "nest_close")[:40]
    if pass_order_id:
        row.pass_order_id = str(pass_order_id)[:64]
    row.last_heartbeat_at = now
    row.updated_at = now
    db.flush()
    if commit:
        db.commit()
        db.refresh(row)
    logger.info(
        "jesa_session end: id=%s reason=%s owner=%s",
        row.id,
        row.end_reason,
        row.owner_user_id,
    )
    return row


def end_active_for_owner(
    db: Session,
    owner_user_id: int,
    *,
    jesa_service_type: Optional[str] = None,
    end_reason: str = "ritual_end",
    pass_order_id: Optional[str] = None,
    commit: bool = False,
) -> Optional[JesaSession]:
    q = db.query(JesaSession).filter(
        JesaSession.owner_user_id == int(owner_user_id),
        JesaSession.status == "active",
    )
    svc = _norm_svc(jesa_service_type)
    if svc and svc != "trial":
        q = q.filter(
            or_(
                JesaSession.jesa_service_type == svc,
                JesaSession.jesa_service_type.is_(None),
            )
        )
    row = q.order_by(JesaSession.opened_at.desc()).first()
    if not row:
        return None
    return end_session(
        db,
        session_id=int(row.id),
        end_reason=end_reason,
        pass_order_id=pass_order_id,
        commit=commit,
    )


def _active_owner_ids(db: Session) -> set[int]:
    rows = (
        db.query(JesaSession.owner_user_id)
        .filter(JesaSession.status == "active")
        .distinct()
        .all()
    )
    return {int(r[0]) for r in rows}


def list_waiting_passes(
    db: Session,
    *,
    service_type: Optional[str] = None,
    q: Optional[str] = None,
    date_from: Optional[str] = None,
    date_to: Optional[str] = None,
    limit: int = 50,
    offset: int = 0,
) -> tuple[list[dict[str, Any]], int]:
    """이용권 결제·입금 완료(paid) + 아직 방 미오픈 → 대기."""
    active_owners = _active_owner_ids(db)
    query = db.query(PointChargeOrder).filter(
        PointChargeOrder.status == "paid",
        _jesa_product_filter(),
        PointChargeOrder.paid_at.isnot(None),
    )
    query = apply_dt_range(query, PointChargeOrder.paid_at, date_from, date_to)
    svc = _norm_svc(service_type)
    if svc == "premium":
        query = query.filter(PointChargeOrder.product_code.like("SEONGSIM_PREMIUM%"))
    elif svc == "general":
        query = query.filter(
            PointChargeOrder.product_code.like("SEONGSIM_GENERAL%"),
            ~PointChargeOrder.product_code.like("SEONGSIM_PREMIUM%"),
        )

    keyword = (q or "").strip()
    if keyword:
        like = f"%{keyword}%"
        owner_ids = [
            u.id
            for u in db.query(User.id)
            .filter(or_(User.login_id.like(like), User.name.like(like)))
            .limit(200)
            .all()
        ]
        if owner_ids:
            query = query.filter(PointChargeOrder.user_id.in_(owner_ids))
        else:
            return [], 0

    rows = query.order_by(PointChargeOrder.paid_at.desc()).limit(500).all()
    # 이미 진행 중인 주인 이용권은 대기에서 제외
    rows = [r for r in rows if int(r.user_id) not in active_owners]
    total = len(rows)
    page = rows[offset : offset + limit]

    oids = {int(r.user_id) for r in page}
    owner_map = {}
    if oids:
        for u in db.query(User).filter(User.id.in_(oids)).all():
            owner_map[int(u.id)] = u

    items = [
        serialize_waiting_pass(r, owner=owner_map.get(int(r.user_id))) for r in page
    ]
    return items, total


def list_sessions(
    db: Session,
    *,
    status: Optional[str] = None,
    service_type: Optional[str] = None,
    q: Optional[str] = None,
    date_from: Optional[str] = None,
    date_to: Optional[str] = None,
    limit: int = 50,
    offset: int = 0,
) -> tuple[list[dict[str, Any]], int, dict[str, int]]:
    st = (status or "all").strip().lower()
    if st in ("live",):
        st = "active"
    if st == "stale":
        st = "active"

    now = _now()
    day0 = now.replace(hour=0, minute=0, second=0, microsecond=0)

    waiting_n = 0
    # 대기 건수 (요약용 — 가벼운 카운트)
    active_owners = _active_owner_ids(db)
    waiting_q = db.query(func.count(PointChargeOrder.id)).filter(
        PointChargeOrder.status == "paid",
        _jesa_product_filter(),
        PointChargeOrder.paid_at.isnot(None),
    )
    if active_owners:
        waiting_q = waiting_q.filter(~PointChargeOrder.user_id.in_(active_owners))
    waiting_n = int(waiting_q.scalar() or 0)

    used_n = int(
        db.query(func.count(PointChargeOrder.id))
        .filter(
            func.lower(PointChargeOrder.status) == "used",
            _jesa_product_filter(),
        )
        .scalar()
        or 0
    )

    summary = {
        "waiting": waiting_n,
        "active": int(
            db.query(func.count(JesaSession.id))
            .filter(JesaSession.status == "active")
            .scalar()
            or 0
        ),
        "ended": int(
            db.query(func.count(JesaSession.id))
            .filter(JesaSession.status == "ended")
            .scalar()
            or 0
        ),
        "ended_today": int(
            db.query(func.count(JesaSession.id))
            .filter(JesaSession.status == "ended", JesaSession.ended_at >= day0)
            .scalar()
            or 0
        ),
        "used": used_n,
    }

    if st == "waiting":
        items, total = list_waiting_passes(
            db, service_type=service_type, q=q,
            date_from=date_from, date_to=date_to, limit=limit, offset=offset
        )
        return items, total, summary

    if st == "used":
        items, total = list_used_passes(
            db, service_type=service_type, q=q,
            date_from=date_from, date_to=date_to, limit=limit, offset=offset
        )
        return items, total, summary

    if st == "all":
        wait_items, _ = list_waiting_passes(
            db, service_type=service_type, q=q,
            date_from=date_from, date_to=date_to, limit=500, offset=0
        )
        used_items, _ = list_used_passes(
            db, service_type=service_type, q=q,
            date_from=date_from, date_to=date_to, limit=500, offset=0
        )
        sess_items, _ = _list_jesa_session_rows(
            db,
            status=None,
            service_type=service_type,
            q=q,
            date_from=date_from,
            date_to=date_to,
            limit=500,
            offset=0,
            now=now,
        )

        def _activity_at(row: dict[str, Any]) -> str:
            return row.get("activity_at") or row.get("ended_at") or row.get("opened_at") or ""

        # 소진 이용권을 목록 상단에 고정 노출 (전체에서 안 보이던 문제 해결)
        used_part = [r for r in used_items]
        other_part = [*wait_items, *sess_items]
        used_part.sort(key=_activity_at, reverse=True)
        other_part.sort(key=_activity_at, reverse=True)
        merged = [*used_part, *other_part]
        total = len(merged)
        page_size = min(100, max(1, int(limit or 50)))
        page = merged[max(0, offset) : max(0, offset) + page_size]
        return page, total, summary

    sess_items, sess_total = _list_jesa_session_rows(
        db,
        status=st,
        service_type=service_type,
        q=q,
        date_from=date_from,
        date_to=date_to,
        limit=limit,
        offset=offset,
        now=now,
    )
    return sess_items, sess_total, summary


def _list_jesa_session_rows(
    db: Session,
    *,
    status: Optional[str],
    service_type: Optional[str],
    q: Optional[str],
    date_from: Optional[str] = None,
    date_to: Optional[str] = None,
    limit: int,
    offset: int,
    now: Optional[datetime] = None,
) -> tuple[list[dict[str, Any]], int]:
    """jesa_sessions 테이블 행만 조회 (대기/소진 이용권 제외)."""
    now = now or _now()
    st = (status or "").strip().lower() or None
    query = db.query(JesaSession)
    query = apply_dt_range(query, JesaSession.created_at, date_from, date_to)
    if st:
        if st == "active":
            query = query.filter(JesaSession.status == "active")
        elif st == "ended":
            query = query.filter(JesaSession.status == "ended")
        else:
            query = query.filter(JesaSession.status == st)

    svc = _norm_svc(service_type)
    if svc:
        query = query.filter(JesaSession.jesa_service_type == svc)

    keyword = (q or "").strip()
    if keyword:
        like = f"%{keyword}%"
        owner_ids = [
            u.id
            for u in db.query(User.id)
            .filter(or_(User.login_id.like(like), User.name.like(like)))
            .limit(200)
            .all()
        ]
        mem_ids = [
            m.id
            for m in db.query(MemorialRoom.id)
            .filter(MemorialRoom.title.like(like))
            .limit(200)
            .all()
        ]
        clauses = [JesaSession.jesa_room_code.like(like.upper())]
        if owner_ids:
            clauses.append(JesaSession.owner_user_id.in_(owner_ids))
        if mem_ids:
            clauses.append(JesaSession.memorial_room_id.in_(mem_ids))
        query = query.filter(or_(*clauses))

    total = query.count()
    rows = (
        query.order_by(JesaSession.opened_at.desc())
        .offset(max(0, offset))
        .limit(min(100, max(1, limit)) if st else min(500, max(1, limit)))
        .all()
    )

    owner_map = {}
    mem_map = {}
    oids = {int(r.owner_user_id) for r in rows}
    mids = {int(r.memorial_room_id) for r in rows if r.memorial_room_id}
    if oids:
        for u in db.query(User).filter(User.id.in_(oids)).all():
            owner_map[int(u.id)] = u
    if mids:
        for m in db.query(MemorialRoom).filter(MemorialRoom.id.in_(mids)).all():
            mem_map[int(m.id)] = m

    items = [
        serialize_session(
            r,
            owner=owner_map.get(int(r.owner_user_id)),
            memorial=mem_map.get(int(r.memorial_room_id)) if r.memorial_room_id else None,
            now=now,
        )
        for r in rows
    ]
    return items, total
