from collections import deque
from pathlib import Path
from typing import Optional

from fastapi import APIRouter, Query

from app.logging_config import list_log_dates, resolve_log_file, seoul_today


router = APIRouter(prefix="/api/system", tags=["System"])


@router.get("/logs")
def get_server_logs(
    lines: int = Query(200, ge=1, le=1000),
    date: Optional[str] = Query(
        None,
        description="조회 일자 YYYY-MM-DD (미지정 시 오늘, Asia/Seoul)",
        pattern=r"^\d{4}-\d{2}-\d{2}$",
    ),
):
    log_path = Path(resolve_log_file(date))
    available = list_log_dates()
    if not log_path.exists():
        return {
            "log_file": str(log_path),
            "date": date or seoul_today(),
            "dates": available,
            "lines": [],
        }

    with log_path.open("r", encoding="utf-8", errors="replace") as file:
        recent_lines = deque(file, maxlen=lines)

    return {
        "log_file": str(log_path),
        "date": date or seoul_today(),
        "dates": available,
        "lines": [line.rstrip("\n") for line in recent_lines],
    }
