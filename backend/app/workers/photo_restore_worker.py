# app/workers/photo_restore_worker.py
"""
AI 사진 복원 워커.

실행 모드:
  1) 임베디드 — FastAPI 기동 시 start_embedded_worker() (기본)
  2) 단독 프로세스 — python -m app.workers.photo_restore_worker
     docker-compose restore-worker 서비스용

환경변수:
  PHOTO_RESTORE_WORKER_POLL_SEC  폴링 간격 (기본 2)
  PHOTO_RESTORE_WORKER_EMBEDDED  "0"이면 main에서 임베디드 시작 안 함
"""
from __future__ import annotations

import logging
import os
import signal
import threading
import time
from typing import Optional

logger = logging.getLogger("eruso.worker.photo_restore")

_stop = threading.Event()
_thread: Optional[threading.Thread] = None


def _poll_sec() -> float:
    try:
        return max(0.5, float(os.environ.get("PHOTO_RESTORE_WORKER_POLL_SEC", "2")))
    except ValueError:
        return 2.0


def worker_loop(stop_event: threading.Event | None = None) -> None:
    from app.db import SessionLocal
    from app.services.photo_restore_jobs import process_next_job

    stop = stop_event or _stop
    logger.info("[photo_restore_worker] started poll=%ss", _poll_sec())
    while not stop.is_set():
        db = SessionLocal()
        try:
            job = process_next_job(db)
            if job:
                logger.info(
                    "[photo_restore_worker] job=%s status=%s",
                    job.public_id,
                    job.status,
                )
                continue  # 바로 다음 잡
        except Exception:
            logger.exception("[photo_restore_worker] loop error")
        finally:
            db.close()
        stop.wait(_poll_sec())
    logger.info("[photo_restore_worker] stopped")


def start_embedded_worker() -> None:
    """FastAPI 프로세스 안에서 데몬 스레드로 워커 기동."""
    global _thread
    if os.environ.get("PHOTO_RESTORE_WORKER_EMBEDDED", "1").strip() in ("0", "false", "False"):
        logger.info("[photo_restore_worker] embedded disabled")
        return
    if _thread and _thread.is_alive():
        return
    _stop.clear()
    _thread = threading.Thread(target=worker_loop, args=(_stop,), daemon=True, name="photo-restore-worker")
    _thread.start()


def stop_embedded_worker() -> None:
    _stop.set()


def main() -> None:
    logging.basicConfig(
        level=logging.INFO,
        format="%(asctime)s %(levelname)s %(name)s %(message)s",
    )
    # .env
    try:
        from dotenv import load_dotenv
        load_dotenv(dotenv_path=os.path.join(os.path.dirname(__file__), "..", "..", ".env"), override=False)
    except Exception:
        pass

    stop = threading.Event()

    def _sig(*_):
        stop.set()

    signal.signal(signal.SIGINT, _sig)
    signal.signal(signal.SIGTERM, _sig)
    worker_loop(stop)


if __name__ == "__main__":
    main()
