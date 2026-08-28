"""관리자 운영 대시보드 집계 — 헌화·방문·제사·부고·봉안당·접속URL·알림·매출."""
from calendar import monthrange
from datetime import datetime, timedelta

from sqlalchemy import func, text
from sqlalchemy.orm import Session

COLUMBARIUM_CAPACITY = 3 * 3 * 10 * 6  # A/B/C × 1/2/3층 × 10×6
KNOWN_COLUMBARIUM = ("세종봉안당",)
COLUMB_ZONES = ("A", "B", "C")
COLUMB_FLOORS = ("1", "2", "3")
SIDO_LIST = (
    "서울특별시",
    "부산광역시",
    "대구광역시",
    "인천광역시",
    "광주광역시",
    "대전광역시",
    "울산광역시",
    "세종특별자치시",
    "경기도",
    "강원특별자치도",
    "충청북도",
    "충청남도",
    "전북특별자치도",
    "전라남도",
    "경상북도",
    "경상남도",
    "제주특별자치도",
)
_SIDO_HINTS = (
    ("세종", "세종특별자치시"),
    ("서울", "서울특별시"),
    ("부산", "부산광역시"),
    ("대구", "대구광역시"),
    ("인천", "인천광역시"),
    ("광주", "광주광역시"),
    ("대전", "대전광역시"),
    ("울산", "울산광역시"),
    ("경기", "경기도"),
    ("강원", "강원특별자치도"),
    ("충북", "충청북도"),
    ("충청북", "충청북도"),
    ("충남", "충청남도"),
    ("충청남", "충청남도"),
    ("전북", "전북특별자치도"),
    ("전라북", "전북특별자치도"),
    ("전남", "전라남도"),
    ("전라남", "전라남도"),
    ("경북", "경상북도"),
    ("경상북", "경상북도"),
    ("경남", "경상남도"),
    ("경상남", "경상남도"),
    ("제주", "제주특별자치도"),
)


def _sido_of(name: str) -> str:
    n = name or ""
    for hint, sido in _SIDO_HINTS:
        if hint in n:
            return sido
    return ""
JESA_SVC_KEYS = ("general", "premium", "3d")


def _jesa_svc_bucket(raw: str | None) -> str:
    """세션 유형·상품코드를 일반 / 프리미엄 / 3D 프리미엄으로 묶는다."""
    s = (raw or "").strip().lower()
    c = (raw or "").strip().upper()
    if (
        s in ("3d", "hyangu3d", "jesa-3p", "jesa_3d")
        or "3d" in s
        or "HYANGU" in c
    ):
        return "3d"
    if s == "premium" or "PREMIUM" in c:
        return "premium"
    return "general"


def _empty_jesa_svc() -> dict:
    return {
        "waiting": 0,
        "active": 0,
        "ended": 0,
        "ended_today": 0,
        "used": 0,
        "opened_period": 0,
    }


def _rollback(db: Session) -> None:
    try:
        db.rollback()
    except Exception:
        pass


def _fill_daily(start: datetime, end: datetime, rows: dict) -> list:
    out = []
    cur = datetime(start.year, start.month, start.day)
    last = end - timedelta(days=1)
    last = datetime(last.year, last.month, last.day)
    while cur <= last:
        key = cur.strftime("%Y-%m-%d")
        out.append({"date": key, "count": int(rows.get(key, 0))})
        cur += timedelta(days=1)
    return out


def _fill_daily_keys(start: datetime, end: datetime, rows: dict, keys: tuple) -> list:
    out = []
    cur = datetime(start.year, start.month, start.day)
    last = end - timedelta(days=1)
    last = datetime(last.year, last.month, last.day)
    while cur <= last:
        key = cur.strftime("%Y-%m-%d")
        cell = rows.get(key) or {}
        item = {"date": key, "count": 0}
        for k in keys:
            n = int(cell.get(k) or 0)
            item[k] = n
            item["count"] += n
        out.append(item)
        cur += timedelta(days=1)
    return out


def _fill_daily_kinds(start: datetime, end: datetime, rows: dict) -> list:
    out = []
    cur = datetime(start.year, start.month, start.day)
    last = end - timedelta(days=1)
    last = datetime(last.year, last.month, last.day)
    while cur <= last:
        key = cur.strftime("%Y-%m-%d")
        cell = rows.get(key) or {}
        flower = int(cell.get("flower") or 0)
        candle = int(cell.get("candle") or 0)
        incense = int(cell.get("incense") or 0)
        out.append({
            "date": key,
            "flower": flower,
            "candle": candle,
            "incense": incense,
            "count": flower + candle + incense,
        })
        cur += timedelta(days=1)
    return out


def _sql_daily_map(db: Session, sql: str, params: dict) -> dict:
    result = {}
    try:
        for r in db.execute(text(sql), params).fetchall():
            if r[0] is None:
                continue
            result[str(r[0])[:10]] = int(r[1] or 0)
    except Exception:
        _rollback(db)
    return result


def build_ops_dashboard(db: Session, start: datetime, end: datetime) -> dict:
    period_from = start.strftime("%Y-%m-%d")
    period_to = (end - timedelta(days=1)).strftime("%Y-%m-%d")
    params = {
        "start": start,
        "end": end,
        "d_from": period_from,
        "d_to_excl": end.strftime("%Y-%m-%d"),
    }

    try:
        from app.services.tribute_events import (
            ensure_tribute_events_table,
            backfill_missing_tribute_events,
        )
        ensure_tribute_events_table(db)
        backfill_missing_tribute_events(db)
    except Exception:
        _rollback(db)
    try:
        from app.api.public_stats import _ensure_page_visits_table
        _ensure_page_visits_table(db)
    except Exception:
        _rollback(db)

    tribute_all = {"candle": 0, "incense": 0, "flower": 0, "offering": 0}
    try:
        row = db.execute(
            text(
                "SELECT "
                "COALESCE(SUM(tribute_candle_count), 0), "
                "COALESCE(SUM(tribute_incense_count), 0), "
                "COALESCE(SUM(tribute_flower_count), 0) "
                "FROM memorial_rooms "
                "WHERE deleted_at IS NULL AND (is_active IS NULL OR is_active = 1)"
            )
        ).first()
        if row:
            tribute_all = {
                "candle": int(row[0] or 0),
                "incense": int(row[1] or 0),
                "flower": int(row[2] or 0),
                "offering": int(row[0] or 0) + int(row[1] or 0) + int(row[2] or 0),
            }
    except Exception:
        _rollback(db)

    tribute_period = {"candle": 0, "incense": 0, "flower": 0, "offering": 0}
    try:
        rows = db.execute(
            text(
                "SELECT kind, COUNT(*) FROM memorial_tribute_events "
                "WHERE created_at >= :start AND created_at < :end "
                "GROUP BY kind"
            ),
            params,
        ).fetchall()
        for r in rows:
            k = (r[0] or "").strip().lower()
            if k in tribute_period:
                tribute_period[k] = int(r[1] or 0)
        tribute_period["offering"] = (
            tribute_period["candle"] + tribute_period["incense"] + tribute_period["flower"]
        )
    except Exception:
        _rollback(db)

    tribute_daily_kinds = {}
    try:
        for r in db.execute(
            text(
                "SELECT DATE(created_at) AS d, kind, COUNT(*) AS cnt "
                "FROM memorial_tribute_events "
                "WHERE created_at >= :start AND created_at < :end "
                "GROUP BY DATE(created_at), kind"
            ),
            params,
        ).fetchall():
            if r[0] is None:
                continue
            key = str(r[0])[:10]
            kind = (r[1] or "").strip().lower()
            if kind not in ("flower", "candle", "incense"):
                continue
            cell = tribute_daily_kinds.setdefault(key, {"flower": 0, "candle": 0, "incense": 0})
            cell[kind] = int(r[2] or 0)
    except Exception:
        _rollback(db)

    visits_all = 0
    try:
        visits_all = int(
            db.execute(
                text(
                    "SELECT COALESCE(SUM(visit_count), 0) FROM memorial_rooms "
                    "WHERE deleted_at IS NULL AND (is_active IS NULL OR is_active = 1)"
                )
            ).scalar()
            or 0
        )
    except Exception:
        _rollback(db)

    visits_period = 0
    unique_period = 0
    try:
        row = db.execute(
            text(
                "SELECT COUNT(*) AS visits, COUNT(DISTINCT visitor_key) AS uniq "
                "FROM site_page_visits "
                "WHERE page_kind = 'memorial' "
                "AND visit_date >= :d_from AND visit_date < :d_to_excl"
            ),
            params,
        ).first()
        if row:
            visits_period = int(row[0] or 0)
            unique_period = int(row[1] or 0)
    except Exception:
        _rollback(db)

    visits_daily_map = _sql_daily_map(
        db,
        "SELECT visit_date AS d, COUNT(*) AS cnt "
        "FROM site_page_visits "
        "WHERE page_kind = 'memorial' "
        "AND visit_date >= :d_from AND visit_date < :d_to_excl "
        "GROUP BY visit_date",
        params,
    )

    jesa = {
        "waiting": 0,
        "active": 0,
        "ended": 0,
        "ended_today": 0,
        "used": 0,
        "opened_period": 0,
        "by_service": {k: _empty_jesa_svc() for k in JESA_SVC_KEYS},
    }
    try:
        from app.services import jesa_session_service as jesa_svc

        _, _, summary = jesa_svc.list_sessions(db, status="active", limit=1, offset=0)
        for k in ("waiting", "active", "ended", "ended_today", "used"):
            if k in summary:
                jesa[k] = int(summary.get(k) or 0)
    except Exception:
        _rollback(db)
    try:
        jesa["opened_period"] = int(
            db.execute(
                text(
                    "SELECT COUNT(*) FROM jesa_sessions "
                    "WHERE opened_at >= :start AND opened_at < :end"
                ),
                params,
            ).scalar()
            or 0
        )
    except Exception:
        _rollback(db)

    jesa_daily_kinds = {}
    try:
        for r in db.execute(
            text(
                "SELECT DATE(opened_at) AS d, "
                "LOWER(COALESCE(jesa_service_type, 'general')) AS svc, COUNT(*) "
                "FROM jesa_sessions "
                "WHERE opened_at >= :start AND opened_at < :end "
                "GROUP BY d, svc"
            ),
            params,
        ).fetchall():
            if r[0] is None:
                continue
            day = str(r[0])[:10]
            key = _jesa_svc_bucket(r[1])
            cell = jesa_daily_kinds.setdefault(
                day, {k: 0 for k in JESA_SVC_KEYS}
            )
            cell[key] = int(cell.get(key) or 0) + int(r[2] or 0)
    except Exception:
        _rollback(db)
    jesa["daily"] = _fill_daily_keys(start, end, jesa_daily_kinds, JESA_SVC_KEYS)

    by_svc = jesa["by_service"]
    try:
        now = datetime.utcnow()
        day0 = now.replace(hour=0, minute=0, second=0, microsecond=0)
        for raw, status, cnt in db.execute(
            text(
                "SELECT LOWER(COALESCE(jesa_service_type, 'general')), status, COUNT(*) "
                "FROM jesa_sessions GROUP BY 1, 2"
            )
        ).fetchall():
            key = _jesa_svc_bucket(raw)
            n = int(cnt or 0)
            if status == "active":
                by_svc[key]["active"] += n
            elif status == "ended":
                by_svc[key]["ended"] += n
        for raw, cnt in db.execute(
            text(
                "SELECT LOWER(COALESCE(jesa_service_type, 'general')), COUNT(*) "
                "FROM jesa_sessions "
                "WHERE opened_at >= :start AND opened_at < :end GROUP BY 1"
            ),
            params,
        ).fetchall():
            by_svc[_jesa_svc_bucket(raw)]["opened_period"] += int(cnt or 0)
        for raw, cnt in db.execute(
            text(
                "SELECT LOWER(COALESCE(jesa_service_type, 'general')), COUNT(*) "
                "FROM jesa_sessions "
                "WHERE status = 'ended' AND ended_at >= :day0 GROUP BY 1"
            ),
            {"day0": day0},
        ).fetchall():
            by_svc[_jesa_svc_bucket(raw)]["ended_today"] += int(cnt or 0)
    except Exception:
        _rollback(db)
    try:
        active_owners = {
            int(r[0])
            for r in db.execute(
                text("SELECT DISTINCT owner_user_id FROM jesa_sessions WHERE status = 'active'")
            ).fetchall()
            if r[0] is not None
        }
        for code, status, uid in db.execute(
            text(
                "SELECT product_code, status, user_id "
                "FROM point_charge_orders "
                "WHERE paid_at IS NOT NULL "
                "AND ("
                "product_code LIKE 'SEONGSIM_%' "
                "OR product_code LIKE 'HYANGU_3D%' "
                "OR UPPER(product_code) LIKE '%3D%'"
                ") "
                "AND LOWER(status) IN ('paid', 'used')"
            )
        ).fetchall():
            key = _jesa_svc_bucket(code)
            st = (status or "").strip().lower()
            if st == "used":
                by_svc[key]["used"] += 1
            elif st == "paid":
                if uid is None or int(uid) not in active_owners:
                    by_svc[key]["waiting"] += 1
    except Exception:
        _rollback(db)

    room_stats = {"total": 0, "public": 0, "private": 0, "opened_period": 0}
    rooms_daily_map = {}
    try:
        row = db.execute(
            text(
                "SELECT COUNT(*), "
                "SUM(CASE WHEN is_public = 1 THEN 1 ELSE 0 END), "
                "SUM(CASE WHEN is_public = 1 THEN 0 ELSE 1 END) "
                "FROM memorial_rooms "
                "WHERE deleted_at IS NULL AND (is_active IS NULL OR is_active = 1)"
            )
        ).first()
        if row:
            room_stats["total"] = int(row[0] or 0)
            room_stats["public"] = int(row[1] or 0)
            room_stats["private"] = int(row[2] or 0)
        room_stats["opened_period"] = int(
            db.execute(
                text(
                    "SELECT COUNT(*) FROM memorial_rooms "
                    "WHERE deleted_at IS NULL "
                    "AND created_at >= :start AND created_at < :end"
                ),
                params,
            ).scalar()
            or 0
        )
        rooms_daily_map = _sql_daily_map(
            db,
            "SELECT DATE(created_at) AS d, COUNT(*) AS cnt "
            "FROM memorial_rooms "
            "WHERE deleted_at IS NULL "
            "AND created_at >= :start AND created_at < :end "
            "GROUP BY DATE(created_at)",
            params,
        )
    except Exception:
        _rollback(db)

    funeral = {"total": 0, "published": 0, "draft": 0, "issued_period": 0}
    funeral_daily_map = {}
    try:
        row = db.execute(
            text(
                "SELECT COUNT(*), "
                "SUM(CASE WHEN is_published = 1 THEN 1 ELSE 0 END), "
                "SUM(CASE WHEN is_published = 0 THEN 1 ELSE 0 END) "
                "FROM funeral_notices"
            )
        ).first()
        if row:
            funeral["total"] = int(row[0] or 0)
            funeral["published"] = int(row[1] or 0)
            funeral["draft"] = int(row[2] or 0)
        funeral["issued_period"] = int(
            db.execute(
                text(
                    "SELECT COUNT(*) FROM funeral_notices "
                    "WHERE created_at >= :start AND created_at < :end"
                ),
                params,
            ).scalar()
            or 0
        )
        funeral_daily_map = _sql_daily_map(
            db,
            "SELECT DATE(created_at) AS d, COUNT(*) AS cnt "
            "FROM funeral_notices "
            "WHERE created_at >= :start AND created_at < :end "
            "GROUP BY DATE(created_at)",
            params,
        )
    except Exception:
        _rollback(db)

    columbarium = []
    try:
        rows = db.execute(
            text(
                """
                SELECT
                  TRIM(columbarium_name) AS name,
                  COUNT(*) AS interned
                FROM memorial_rooms
                WHERE is_active = 1 AND deleted_at IS NULL
                  AND columbarium_name IS NOT NULL AND TRIM(columbarium_name) != ''
                  AND columbarium_zone IS NOT NULL AND TRIM(columbarium_zone) != ''
                  AND columbarium_floor IS NOT NULL AND TRIM(columbarium_floor) != ''
                  AND columbarium_row IS NOT NULL AND columbarium_col IS NOT NULL
                GROUP BY TRIM(columbarium_name)
                ORDER BY interned DESC
                """
            )
        ).fetchall()
        for r in rows:
            name = (r[0] or "").strip()
            if not name:
                continue
            rooms = int(r[1] or 0)
            # 사용 = 봉안당에 안치된 추모관만. 온라인 추모관(미안치)은 세지 않음.
            used = rooms
            unassigned = 0
            known = name in KNOWN_COLUMBARIUM or "봉안당" in name
            capacity = COLUMBARIUM_CAPACITY if known else None
            unused = max(0, capacity - used) if capacity is not None else None
            denom = (used + unused) if unused is not None else None
            columbarium.append({
                "name": name,
                "sido": _sido_of(name),
                "rooms": rooms,
                "used": used,
                "unassigned": unassigned,
                "capacity": capacity,
                "unused": unused,
                "usage_rate": round(used / denom * 100, 1) if denom else None,
            })
    except Exception:
        _rollback(db)

    now = datetime.utcnow()
    last_day = monthrange(now.year, now.month)[1]
    month_start = datetime(now.year, now.month, 1)
    month_end = datetime(now.year, now.month, last_day) + timedelta(days=1)
    month_key = f"{now.year:04d}-{now.month:02d}"
    revenue = {
        "month": month_key,
        "plan_revenue": 0,
        "point_revenue": 0,
        "jesa_revenue": 0,
        "gross_revenue": 0,
        "pending_deposits": 0,
    }
    try:
        sub_rows = db.execute(
            text(
                """
                SELECT us.plan_code, COUNT(*) as cnt, p.price_krw
                FROM user_subscriptions us
                JOIN plans p ON p.code = us.plan_code
                WHERE us.started_at >= :s AND us.started_at < :e
                  AND us.source = 'paid'
                  AND p.price_krw > 0
                GROUP BY us.plan_code, p.price_krw
                """
            ),
            {"s": month_start, "e": month_end},
        ).fetchall()
        revenue["plan_revenue"] = sum(int(r[1]) * int(r[2]) for r in sub_rows)
    except Exception:
        _rollback(db)
    try:
        pt_rows = db.execute(
            text(
                """
                SELECT product_code, SUM(amount_krw) as total
                FROM point_charge_orders
                WHERE paid_at >= :s AND paid_at < :e
                  AND status IN ('paid', 'used')
                GROUP BY product_code
                """
            ),
            {"s": month_start, "e": month_end},
        ).fetchall()
        jesa_rev = 0
        point_rev = 0
        for r in pt_rows:
            code = (r[0] or "").upper()
            amt = int(r[1] or 0)
            if code.startswith("SEONGSIM_"):
                jesa_rev += amt
            else:
                point_rev += amt
        revenue["jesa_revenue"] = jesa_rev
        revenue["point_revenue"] = point_rev
    except Exception:
        _rollback(db)
    revenue["gross_revenue"] = (
        int(revenue["plan_revenue"])
        + int(revenue["point_revenue"])
        + int(revenue["jesa_revenue"])
    )
    try:
        from app.models.pricing import PointChargeOrder

        revenue["pending_deposits"] = int(
            db.query(func.count(PointChargeOrder.id))
            .filter(
                PointChargeOrder.status == "pending",
                PointChargeOrder.pg_provider.in_(("bank_transfer", "virtual_account")),
            )
            .scalar()
            or 0
        )
    except Exception:
        _rollback(db)

    rev_daily_kinds = {}
    try:
        for r in db.execute(
            text(
                "SELECT DATE(us.started_at) AS d, SUM(p.price_krw) "
                "FROM user_subscriptions us "
                "JOIN plans p ON p.code = us.plan_code "
                "WHERE us.started_at >= :start AND us.started_at < :end "
                "AND us.source = 'paid' AND p.price_krw > 0 "
                "GROUP BY d"
            ),
            params,
        ).fetchall():
            if r[0] is None:
                continue
            day = str(r[0])[:10]
            cell = rev_daily_kinds.setdefault(day, {"plan": 0, "jesa": 0, "point": 0})
            cell["plan"] += int(r[1] or 0)
    except Exception:
        _rollback(db)
    try:
        for r in db.execute(
            text(
                "SELECT DATE(paid_at) AS d, product_code, SUM(amount_krw) "
                "FROM point_charge_orders "
                "WHERE paid_at >= :start AND paid_at < :end "
                "AND status IN ('paid', 'used') "
                "GROUP BY d, product_code"
            ),
            params,
        ).fetchall():
            if r[0] is None:
                continue
            day = str(r[0])[:10]
            cell = rev_daily_kinds.setdefault(day, {"plan": 0, "jesa": 0, "point": 0})
            code = (r[1] or "").upper()
            amt = int(r[2] or 0)
            if code.startswith("SEONGSIM_"):
                cell["jesa"] += amt
            else:
                cell["point"] += amt
    except Exception:
        _rollback(db)
    revenue["daily"] = _fill_daily_keys(start, end, rev_daily_kinds, ("plan", "jesa", "point"))

    page_visits = {
        "total": 0,
        "homepage": 0,
        "user": 0,
        "memorial": 0,
        "top": [],
    }
    try:
        for r in db.execute(
            text(
                "SELECT page_kind, COUNT(*) AS cnt "
                "FROM site_page_visits "
                "WHERE visit_date >= :d_from AND visit_date < :d_to_excl "
                "GROUP BY page_kind"
            ),
            params,
        ).fetchall():
            k = (r[0] or "").strip().lower()
            c = int(r[1] or 0)
            if k in page_visits:
                page_visits[k] = c
            page_visits["total"] += c
        for r in db.execute(
            text(
                "SELECT path, page_kind, COUNT(*) AS visits "
                "FROM site_page_visits "
                "WHERE visit_date >= :d_from AND visit_date < :d_to_excl "
                "GROUP BY path, page_kind "
                "ORDER BY visits DESC "
                "LIMIT 8"
            ),
            params,
        ).fetchall():
            page_visits["top"].append({
                "path": r[0] or "/",
                "page_kind": (r[1] or "").strip().lower(),
                "visits": int(r[2] or 0),
            })
    except Exception:
        _rollback(db)

    notify_types = (
        ("anniversary", "기일알림"),
        ("jesa", "제사당알림"),
        ("ilchon", "일촌알림"),
        ("other", "기타"),
    )
    notify_channels = (
        ("notice", "인앱"),
        ("email", "이메일"),
        ("sms", "SMS"),
        ("kakao", "카카오"),
    )

    def _empty_stat():
        return {"sent": 0, "failed": 0, "period": 0}

    def _status_bucket(raw: str | None) -> str:
        s = (raw or "").strip().lower()
        if s in ("sent", "sent_stub", "delivered", "ok"):
            return "sent"
        if s in ("skipped_duplicate",):
            return "skip"
        if s in ("scheduled", "queued"):
            return "pending"
        return "failed"

    def _add_stat(cell: dict, bucket: str, n: int) -> None:
        if bucket == "skip" or n <= 0:
            return
        cell["period"] += n
        if bucket == "sent":
            cell["sent"] += n
        elif bucket == "failed":
            cell["failed"] += n

    notify = {
        "types": [
            {"key": k, "label": lab, **_empty_stat()}
            for k, lab in notify_types
        ],
        "channels": [
            {"key": k, "label": lab, "configured": False, **_empty_stat()}
            for k, lab in notify_channels
        ],
        "sent": 0,
        "failed": 0,
        "period": 0,
    }
    type_map = {row["key"]: row for row in notify["types"]}
    ch_map = {row["key"]: row for row in notify["channels"]}
    try:
        from app.services.anniversary_channels import get_all_channel_status

        conf_map = {
            (c.get("channel") or "").strip().lower(): bool(c.get("configured"))
            for c in get_all_channel_status()
        }
        for ch in notify["channels"]:
            ch["configured"] = bool(conf_map.get(ch["key"]))
    except Exception:
        _rollback(db)
    try:
        for r in db.execute(
            text(
                "SELECT channel, status, COUNT(*) "
                "FROM anniversary_notify_log "
                "WHERE created_at >= :start AND created_at < :end "
                "GROUP BY channel, status"
            ),
            params,
        ).fetchall():
            n = int(r[2] or 0)
            bucket = _status_bucket(r[1])
            _add_stat(type_map["anniversary"], bucket, n)
            ch_key = (r[0] or "").strip().lower()
            if ch_key in ch_map:
                _add_stat(ch_map[ch_key], bucket, n)
    except Exception:
        _rollback(db)
    try:
        for r in db.execute(
            text(
                "SELECT "
                "CASE "
                "WHEN LOWER(COALESCE(category, '')) = 'anniversary' THEN 'anniversary' "
                "WHEN LOWER(COALESCE(category, '')) = 'jesa' "
                "  OR LOWER(COALESCE(event_type, '')) = 'jesa' THEN 'jesa' "
                "WHEN LOWER(COALESCE(category, '')) IN ('service', 'ilchon') "
                "  OR LOWER(COALESCE(event_type, '')) IN ('service', 'ilchon') THEN 'ilchon' "
                "ELSE 'other' END AS kind, "
                "COUNT(*) "
                "FROM user_notices "
                "WHERE created_at >= :start AND created_at < :end "
                "GROUP BY kind"
            ),
            params,
        ).fetchall():
            kind = (r[0] or "other").strip().lower()
            n = int(r[1] or 0)
            if kind == "anniversary":
                if type_map["anniversary"]["period"] == 0:
                    _add_stat(type_map["anniversary"], "sent", n)
                    _add_stat(ch_map["notice"], "sent", n)
                continue
            if kind not in type_map:
                kind = "other"
            _add_stat(type_map[kind], "sent", n)
            _add_stat(ch_map["notice"], "sent", n)
    except Exception:
        _rollback(db)
    try:
        for r in db.execute(
            text(
                "SELECT status, COUNT(*) "
                "FROM sms_notification_outbox "
                "WHERE created_at >= :start AND created_at < :end "
                "GROUP BY status"
            ),
            params,
        ).fetchall():
            n = int(r[1] or 0)
            bucket = _status_bucket(r[0])
            _add_stat(type_map["other"], bucket, n)
            _add_stat(ch_map["sms"], bucket, n)
    except Exception:
        _rollback(db)
    notify["sent"] = sum(int(x["sent"]) for x in notify["types"])
    notify["failed"] = sum(int(x["failed"]) for x in notify["types"])
    notify["period"] = sum(int(x["period"]) for x in notify["types"])

    return {
        "period": {"from": period_from, "to": period_to},
        "tribute": {
            "all": tribute_all,
            "period": tribute_period,
            "daily": _fill_daily_kinds(start, end, tribute_daily_kinds),
        },
        "visits": {
            "all": visits_all,
            "period": visits_period,
            "unique_period": unique_period,
            "daily": _fill_daily(start, end, visits_daily_map),
        },
        "jesa": jesa,
        "rooms": {
            **room_stats,
            "daily": _fill_daily(start, end, rooms_daily_map),
        },
        "funeral": {
            **funeral,
            "daily": _fill_daily(start, end, funeral_daily_map),
        },
        "columbarium": columbarium,
        "page_visits": page_visits,
        "notify": notify,
        "revenue": revenue,
    }


PAGE_CAPACITY = 10 * 6  # 동·층 1면


def build_columbarium_detail(
    db: Session,
    *,
    name: str = "",
    q: str = "",
    sido: str = "",
    zone: str = "",
    floor: str = "",
    limit: int = 200,
) -> dict:
    """봉안당별 사용 상세 — 동·층 집계 + 추모관 목록."""
    name = (name or "").strip()
    q = (q or "").strip()
    sido = (sido or "").strip()
    zone = (zone or "").strip().upper()[:1]
    floor = (floor or "").strip()[:1]
    lim = max(1, min(500, int(limit or 200)))

    names = []
    try:
        rows = db.execute(
            text(
                """
                SELECT TRIM(columbarium_name) AS name, COUNT(*) AS rooms
                FROM memorial_rooms
                WHERE is_active = 1 AND deleted_at IS NULL
                  AND columbarium_name IS NOT NULL AND TRIM(columbarium_name) != ''
                GROUP BY TRIM(columbarium_name)
                ORDER BY rooms DESC, name ASC
                """
            )
        ).fetchall()
        names = [
            {"name": r[0], "sido": _sido_of(r[0]), "rooms": int(r[1] or 0)}
            for r in rows
            if r[0]
        ]
    except Exception:
        _rollback(db)

    matched = list(names)
    if sido:
        matched = [n for n in matched if n.get("sido") == sido]
    if name:
        matched = [
            n for n in matched
            if name == n["name"] or name in n["name"] or n["name"] in name
        ]
    if matched:
        name = matched[0]["name"]
    elif not name and names and not sido:
        name = names[0]["name"]

    where = [
        "r.is_active = 1",
        "r.deleted_at IS NULL",
    ]
    params = {"lim": lim}
    if name:
        where.append("TRIM(r.columbarium_name) = :name")
        params["name"] = name
    else:
        where.append("(r.columbarium_name IS NULL OR TRIM(r.columbarium_name) = '')")
    if zone in COLUMB_ZONES:
        where.append("UPPER(TRIM(r.columbarium_zone)) = :zone")
        params["zone"] = zone
    if floor in COLUMB_FLOORS:
        where.append("TRIM(r.columbarium_floor) = :floor")
        params["floor"] = floor
    if q:
        where.append(
            "(r.title LIKE :q OR r.memorial_name LIKE :q OR d.name LIKE :q)"
        )
        params["q"] = f"%{q}%"
    where_sql = " AND ".join(where)

    floors = []
    found = {}
    try:
        rows = db.execute(
            text(
                f"""
                SELECT
                  UPPER(TRIM(COALESCE(r.columbarium_zone, ''))) AS zone,
                  TRIM(COALESCE(r.columbarium_floor, '')) AS floor,
                  COUNT(*) AS used,
                  SUM(CASE WHEN r.is_public = 1 THEN 1 ELSE 0 END) AS pub_n,
                  SUM(CASE WHEN r.is_public = 1 THEN 0 ELSE 1 END) AS priv_n
                FROM memorial_rooms r
                LEFT JOIN deceased d ON d.id = r.deceased_id
                WHERE {where_sql}
                GROUP BY zone, floor
                ORDER BY zone, floor
                """
            ),
            params,
        ).fetchall()
        for r in rows:
            used = int(r[2] or 0)
            found[(r[0] or "-", r[1] or "-")] = {
                "zone": r[0] or "-",
                "floor": r[1] or "-",
                "used": used,
                "public": int(r[3] or 0),
                "private": int(r[4] or 0),
                "capacity": PAGE_CAPACITY,
                "unused": max(0, PAGE_CAPACITY - used),
            }
    except Exception:
        _rollback(db)

    known = bool(name) and (name in KNOWN_COLUMBARIUM or "봉안당" in (name or ""))
    used_found = sum(int(v.get("used") or 0) for v in found.values())
    if known and not zone and not floor and not q:
        for z in COLUMB_ZONES:
            for fl in COLUMB_FLOORS:
                floors.append(found.get((z, fl), {
                    "zone": z,
                    "floor": fl,
                    "used": 0,
                    "public": 0,
                    "private": 0,
                    "capacity": PAGE_CAPACITY,
                    "unused": PAGE_CAPACITY,
                }))
        leftover = [
            v for k, v in found.items()
            if k[0] not in COLUMB_ZONES or k[1] not in COLUMB_FLOORS
        ]
        floors.extend(leftover)
    else:
        floors = list(found.values())

    rooms = []
    try:
        rows = db.execute(
            text(
                f"""
                SELECT
                  r.id, r.title, r.memorial_name, r.is_public,
                  r.columbarium_name, r.columbarium_zone, r.columbarium_floor,
                  r.columbarium_row, r.columbarium_col, d.name
                FROM memorial_rooms r
                LEFT JOIN deceased d ON d.id = r.deceased_id
                WHERE {where_sql}
                ORDER BY r.columbarium_zone, r.columbarium_floor, r.id
                LIMIT :lim
                """
            ),
            params,
        ).fetchall()
        for r in rows:
            rooms.append({
                "id": int(r[0]),
                "title": r[1] or "",
                "memorial_name": r[2] or "",
                "is_public": bool(r[3]),
                "columbarium_name": r[4] or "",
                "zone": (r[5] or "").strip().upper(),
                "floor": (r[6] or "").strip(),
                "row": int(r[7]) if r[7] is not None else None,
                "col": int(r[8]) if r[8] is not None else None,
                "deceased_name": r[9] or "",
            })
    except Exception:
        _rollback(db)

    used = used_found if found else sum(int(f.get("used") or 0) for f in floors)
    known = bool(name) and (name in KNOWN_COLUMBARIUM or "봉안당" in (name or ""))
    capacity = COLUMBARIUM_CAPACITY if known else None
    return {
        "name": name or "(미지정)",
        "sido": _sido_of(name) if name else "",
        "sido_list": list(SIDO_LIST),
        "names": names,
        "used": used,
        "public": sum(int(f.get("public") or 0) for f in floors),
        "private": sum(int(f.get("private") or 0) for f in floors),
        "capacity": capacity,
        "unused": max(0, capacity - used) if capacity is not None else None,
        "floors": floors,
        "rooms": rooms,
        "count": len(rooms),
        "filters": {"name": name, "q": q, "sido": sido, "zone": zone, "floor": floor},
    }
