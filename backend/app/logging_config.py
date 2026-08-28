"""서버 로그 — 날짜별 파일 저장 (Asia/Seoul).

현재 일자: logs/server-YYYY-MM-DD.log
보관: backupCount일(기본 30일) 초과 파일 삭제
"""
from __future__ import annotations

import logging
import os
import time
from datetime import datetime, timedelta, timezone
from logging.handlers import BaseRotatingHandler
from typing import Optional


BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
LOG_DIR = os.path.join(BASE_DIR, "logs")
LOG_PREFIX = "server"
# 하위 호환: 구버전 API·문서가 참조하던 경로 (오늘 일자 파일로 해석)
LOG_FILE = os.path.join(LOG_DIR, f"{LOG_PREFIX}.log")

KST = timezone(timedelta(hours=9))
DEFAULT_BACKUP_DAYS = 30


def seoul_today() -> str:
    return datetime.now(KST).strftime("%Y-%m-%d")


def log_path_for_date(day: str) -> str:
    """day: YYYY-MM-DD → logs/server-YYYY-MM-DD.log"""
    safe = "".join(c for c in day if c.isdigit() or c == "-")
    return os.path.join(LOG_DIR, f"{LOG_PREFIX}-{safe}.log")


def current_log_path() -> str:
    return log_path_for_date(seoul_today())


class DailySeoulFileHandler(BaseRotatingHandler):
    """자정(KST)마다 logs/server-YYYY-MM-DD.log 로 전환."""

    def __init__(
        self,
        log_dir: str,
        prefix: str = LOG_PREFIX,
        backup_days: int = DEFAULT_BACKUP_DAYS,
        encoding: str = "utf-8",
    ):
        self.log_dir = log_dir
        self.prefix = prefix
        self.backup_days = max(1, int(backup_days))
        os.makedirs(log_dir, exist_ok=True)
        self._current_day = seoul_today()
        filename = log_path_for_date(self._current_day)
        super().__init__(filename, "a", encoding=encoding, delay=True)

    def shouldRollover(self, record: logging.LogRecord) -> bool:
        return seoul_today() != self._current_day

    def doRollover(self) -> None:
        if self.stream:
            self.stream.close()
            self.stream = None
        self._current_day = seoul_today()
        self.baseFilename = log_path_for_date(self._current_day)
        self._purge_old()

    def _purge_old(self) -> None:
        try:
            cutoff = (datetime.now(KST) - timedelta(days=self.backup_days)).strftime("%Y-%m-%d")
            prefix = f"{self.prefix}-"
            for name in os.listdir(self.log_dir):
                if not (name.startswith(prefix) and name.endswith(".log")):
                    continue
                day = name[len(prefix) : -4]
                if len(day) == 10 and day < cutoff:
                    try:
                        os.remove(os.path.join(self.log_dir, name))
                    except OSError:
                        pass
        except OSError:
            pass


def configure_logging(backup_days: int = DEFAULT_BACKUP_DAYS) -> None:
    os.makedirs(LOG_DIR, exist_ok=True)

    formatter = logging.Formatter(
        "%(asctime)s | %(levelname)s | %(name)s | %(message)s"
    )
    formatter.converter = lambda secs: datetime.fromtimestamp(secs, KST).timetuple()

    root_logger = logging.getLogger()
    root_logger.setLevel(logging.INFO)

    # 기존 동일 일별 핸들러 중복 방지
    already = False
    for handler in list(root_logger.handlers):
        if isinstance(handler, DailySeoulFileHandler):
            already = True
            break
        # 구 RotatingFileHandler(server.log) 제거 → 일자별로 전환
        base = getattr(handler, "baseFilename", None) or ""
        if isinstance(handler, logging.FileHandler) and (
            base.endswith("server.log") or f"{LOG_PREFIX}-" in os.path.basename(base)
        ):
            root_logger.removeHandler(handler)
            try:
                handler.close()
            except Exception:
                pass

    if not already:
        file_handler = DailySeoulFileHandler(LOG_DIR, LOG_PREFIX, backup_days=backup_days)
        file_handler.setFormatter(formatter)
        root_logger.addHandler(file_handler)
        file_handler._purge_old()

    if not any(
        isinstance(h, logging.StreamHandler) and not isinstance(h, logging.FileHandler)
        for h in root_logger.handlers
    ):
        console_handler = logging.StreamHandler()
        console_handler.setFormatter(formatter)
        root_logger.addHandler(console_handler)

    logging.getLogger("uvicorn.access").setLevel(logging.INFO)
    logging.getLogger("sqlalchemy.engine").setLevel(logging.WARNING)

    # 심볼릭/호환: LOG_FILE 상수 사용처가 오늘 파일을 보도록 안내 로그
    logging.getLogger("eruso.logging").info(
        "daily server log → %s (keep %s days)", current_log_path(), backup_days
    )


def list_log_dates(limit: int = 60) -> list[str]:
    """존재하는 일자 목록 (최신순)."""
    if not os.path.isdir(LOG_DIR):
        return []
    days: list[str] = []
    prefix = f"{LOG_PREFIX}-"
    for name in os.listdir(LOG_DIR):
        if name.startswith(prefix) and name.endswith(".log"):
            day = name[len(prefix) : -4]
            if len(day) == 10:
                days.append(day)
    days.sort(reverse=True)
    return days[: max(1, limit)]


def resolve_log_file(day: Optional[str] = None) -> str:
    """조회용 경로. day 없으면 오늘. 구 server.log 만 있으면 폴백."""
    if day:
        path = log_path_for_date(day)
        if os.path.isfile(path):
            return path
    today = current_log_path()
    if os.path.isfile(today):
        return today
    legacy = os.path.join(LOG_DIR, f"{LOG_PREFIX}.log")
    if os.path.isfile(legacy):
        return legacy
    return today
