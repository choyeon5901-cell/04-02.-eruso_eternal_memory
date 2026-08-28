"""YYYY-MM-DD 기간 → datetime 하한/상한 (상한은 종료일 다음날 00:00, exclusive)."""
from __future__ import annotations

from datetime import date, datetime, time, timedelta
from typing import Optional, Tuple


def parse_day(raw: Optional[str]) -> Optional[date]:
    if not raw:
        return None
    try:
        return date.fromisoformat(str(raw)[:10])
    except ValueError:
        return None


def day_bounds(
    date_from: Optional[str] = None,
    date_to: Optional[str] = None,
) -> Tuple[Optional[datetime], Optional[datetime]]:
    start = parse_day(date_from)
    end = parse_day(date_to)
    start_dt = datetime.combine(start, time.min) if start else None
    end_dt = datetime.combine(end + timedelta(days=1), time.min) if end else None
    return start_dt, end_dt


def apply_dt_range(query, column, date_from: Optional[str] = None, date_to: Optional[str] = None):
    start_dt, end_dt = day_bounds(date_from, date_to)
    if start_dt is not None:
        query = query.filter(column >= start_dt)
    if end_dt is not None:
        query = query.filter(column < end_dt)
    return query
