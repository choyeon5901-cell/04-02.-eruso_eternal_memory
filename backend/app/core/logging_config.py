"""Deprecated shim — use app.logging_config (일자별 server-YYYY-MM-DD.log)."""
from app.logging_config import configure_logging, current_log_path

configure_logging()
