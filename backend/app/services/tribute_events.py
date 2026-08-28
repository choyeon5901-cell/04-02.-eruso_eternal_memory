"""헌화(촛불·향·꽃) 이벤트 로그 — 기간별 집계용."""
from datetime import datetime

from sqlalchemy import text
from sqlalchemy.orm import Session

_CREATE_SQL = """
CREATE TABLE IF NOT EXISTS memorial_tribute_events (
  id          BIGINT       NOT NULL AUTO_INCREMENT PRIMARY KEY,
  room_id     INT          NOT NULL,
  kind        VARCHAR(16)  NOT NULL,
  created_at  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_mte_created (created_at),
  KEY idx_mte_room (room_id),
  KEY idx_mte_kind_created (kind, created_at)
)
"""


def ensure_tribute_events_table(db: Session) -> None:
    try:
        db.execute(text(_CREATE_SQL))
        db.commit()
    except Exception:
        try:
            db.rollback()
        except Exception:
            pass


def insert_tribute_event(db: Session, room_id: int, kind: str) -> None:
    """헌화 1회 INSERT. 커밋은 호출측에서. 실패 시 예외를 삼키지 않음."""
    db.execute(
        text(
            "INSERT INTO memorial_tribute_events (room_id, kind, created_at) "
            "VALUES (:room_id, :kind, :created_at)"
        ),
        {
            "room_id": int(room_id),
            "kind": (kind or "")[:16],
            "created_at": datetime.utcnow(),
        },
    )


def backfill_missing_tribute_events(db: Session) -> int:
    """추모관 누적 카운터에만 있고 일자 로그가 없는 헌화를 채운다.

    과거 건은 추모관 생성일(없으면 현재)로 넣어, 기간·일별·누적이 같은 원장을 쓰게 한다.
    """
    ensure_tribute_events_table(db)
    try:
        row = db.execute(
            text(
                "SELECT "
                "(SELECT COALESCE(SUM("
                "COALESCE(tribute_candle_count,0)+COALESCE(tribute_incense_count,0)"
                "+COALESCE(tribute_flower_count,0)"
                "), 0) FROM memorial_rooms "
                "WHERE deleted_at IS NULL AND (is_active IS NULL OR is_active = 1)), "
                "(SELECT COUNT(*) FROM memorial_tribute_events)"
            )
        ).first()
        room_n = int(row[0] or 0) if row else 0
        ev_n = int(row[1] or 0) if row else 0
        if room_n <= ev_n:
            return 0
    except Exception:
        try:
            db.rollback()
        except Exception:
            pass
        return 0

    ev = {}
    try:
        for room_id, kind, cnt in db.execute(
            text(
                "SELECT room_id, kind, COUNT(*) "
                "FROM memorial_tribute_events GROUP BY room_id, kind"
            )
        ).fetchall():
            ev[(int(room_id), (kind or "").strip().lower())] = int(cnt or 0)
    except Exception:
        try:
            db.rollback()
        except Exception:
            pass
        return 0

    try:
        rooms = db.execute(
            text(
                "SELECT id, "
                "COALESCE(tribute_candle_count, 0), "
                "COALESCE(tribute_incense_count, 0), "
                "COALESCE(tribute_flower_count, 0), "
                "created_at "
                "FROM memorial_rooms "
                "WHERE deleted_at IS NULL AND (is_active IS NULL OR is_active = 1)"
            )
        ).fetchall()
    except Exception:
        try:
            db.rollback()
        except Exception:
            pass
        return 0

    inserted = 0
    now = datetime.utcnow()
    for r in rooms:
        rid = int(r[0])
        when = r[4] or now
        for kind, n in (
            ("candle", int(r[1] or 0)),
            ("incense", int(r[2] or 0)),
            ("flower", int(r[3] or 0)),
        ):
            miss = n - ev.get((rid, kind), 0)
            if miss <= 0:
                continue
            for _ in range(miss):
                db.execute(
                    text(
                        "INSERT INTO memorial_tribute_events (room_id, kind, created_at) "
                        "VALUES (:rid, :kind, :at)"
                    ),
                    {"rid": rid, "kind": kind, "at": when},
                )
                inserted += 1
    if inserted:
        db.commit()
    return inserted
