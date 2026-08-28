# =============================================================
# eruso eternal memory — 제사당 SSO 토큰 발급
# app/services/jesa_sso_service.py
#
# 이루소 로그인 JWT와 제사당(NestJS) JWT 시크릿이 다를 수 있어,
# 제사당이 검증하는 형식으로 단기 SSO 토큰을 별도 발급한다.
# =============================================================
from __future__ import annotations

import os
import logging
from datetime import datetime, timedelta, timezone
from typing import Literal

from jose import jwt

from app.services.aes256_crypto import decrypt_text
from app.models.user import User

logger = logging.getLogger("eruso.jesa_sso")

JesaServiceType = Literal["general", "premium", "operator", "admin"]

# 제사당 NestJS JWT_SECRET 과 동일 값으로 운영 환경에 설정
JESA_JWT_SECRET = (
    os.getenv("JESA_JWT_SECRET")
    or os.getenv("JWT_SECRET")
    or os.getenv("JWT_SECRET_KEY", "eruso-default-secret-CHANGE-IN-PROD")
)
JESA_JWT_ALG = os.getenv("JESA_JWT_ALGORITHM", "HS256")
JESA_SSO_EXPIRE_MINUTES = int(os.getenv("JESA_SSO_TOKEN_EXPIRE_MINUTES", "15"))

_VALID_SERVICE_TYPES = frozenset({"general", "premium", "operator", "admin"})


def _safe_decrypt(val: str | None) -> str:
    if not val:
        return ""
    try:
        return decrypt_text(val)
    except Exception:
        return val


def normalize_jesa_service_type(raw: str | None, default: str = "general") -> str:
    svc = (raw or default).strip().lower()
    return svc if svc in _VALID_SERVICE_TYPES else default


def create_jesa_sso_token(
    user: User,
    role: str,
    service_type: str,
    *,
    trial: bool = False,
) -> dict:
    """
    제사당 AutoLoginPage /auth/ritual-data 가 검증하는 JWT 발급.
    payload 필드는 18-02 eruso_v_table jwt.strategy 와 호환.
    trial=True 이면 무료 체험 입장 (제사당 Nest에서 isTrial 로 인식).
    """
    svc = normalize_jesa_service_type(service_type)
    login_id = (user.login_id or "").strip()
    name = _safe_decrypt(user.name) or login_id or "회원"
    now = datetime.now(timezone.utc)
    expire = now + timedelta(minutes=JESA_SSO_EXPIRE_MINUTES)

    is_host = 1 if role == "admin" or svc in ("premium", "operator", "admin") else 1

    payload = {
        "sub": user.id,
        "userId": user.id,
        "username": login_id,
        "name": name,
        "role": role if role in ("admin", "user", "staff") else "user",
        "isJesaHost": is_host,
        "serviceType": svc,
        "isTrial": bool(trial),
        "iat": int(now.timestamp()),
        "exp": int(expire.timestamp()),
    }

    token = jwt.encode(payload, JESA_JWT_SECRET, algorithm=JESA_JWT_ALG)
    logger.info("jesa_sso: user=%d svc=%s trial=%s issued", user.id, svc, bool(trial))

    return {
        "token": token,
        "login_id": login_id,
        "service_type": svc,
        "trial": bool(trial),
        "expires_in": JESA_SSO_EXPIRE_MINUTES * 60,
    }
