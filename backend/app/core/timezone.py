"""프로세스·표시용 시각은 한국(Asia/Seoul)."""
from __future__ import annotations

import os
import time
from datetime import datetime, timedelta, timezone

TZ_NAME = "Asia/Seoul"
KST = timezone(timedelta(hours=9))


def apply_process_timezone() -> str:
    os.environ["TZ"] = TZ_NAME
    if hasattr(time, "tzset"):
        time.tzset()
    return TZ_NAME


def now_kst() -> datetime:
    """DB·메모에 넣는 naive 한국시간."""
    return datetime.now(KST).replace(tzinfo=None)
