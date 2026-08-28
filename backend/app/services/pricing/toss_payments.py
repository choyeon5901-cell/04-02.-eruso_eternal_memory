# =============================================================
# eruso eternal memory — Toss Payments PG 연동 서비스
# app/services/pricing/toss_payments.py
# 2026-07-04
#
# 문서: https://docs.tosspayments.com/reference
# 결제 흐름:
#   1. POST /api/v1/me/subscription → 클라이언트에 clientKey + amount + orderId 반환
#   2. 클라이언트가 PaymentWidget.requestPayment() 호출
#   3. 결제 성공 → successUrl(프론트) → POST /api/v1/me/subscription/confirm
#   4. confirm에서 서버→Toss 서버 confirm API 호출 후 구독 활성화
#   5. 결제 실패 → failUrl(프론트) → 실패 기록
# =============================================================
from __future__ import annotations

import base64
import hashlib
import hmac
import logging
import os
from typing import Optional

import httpx

logger = logging.getLogger("eruso.toss_payments")

# ----------------------------------------------------------
# 환경변수 (docker-compose.yml environment 섹션에 주입)
# 모듈 임포트 시점이 아닌 함수 호출 시점에 읽어 캐시 문제 방지
# ----------------------------------------------------------
def _get_client_key()  -> str: return os.getenv("TOSS_CLIENT_KEY",  "")
def _get_secret_key()  -> str: return os.getenv("TOSS_SECRET_KEY",  "")
def _get_webhook_sec() -> str: return os.getenv("TOSS_WEBHOOK_SECRET", "")

# 하위 호환용 모듈 레벨 변수 (초기값 — 실제 값은 함수에서 읽음)
TOSS_CLIENT_KEY     = ""   # deprecated: use _get_client_key()
TOSS_SECRET_KEY     = ""   # deprecated: use _get_secret_key()
TOSS_WEBHOOK_SECRET = ""   # deprecated: use _get_webhook_sec()

# Toss 서버 Confirm API
_TOSS_CONFIRM_URL = "https://api.tosspayments.com/v1/payments/confirm"


def _toss_auth_header() -> str:
    """Basic Auth 헤더 값 생성 (Toss 방식: secretKey + ':' → Base64)."""
    raw = f"{_get_secret_key()}:"
    return "Basic " + base64.b64encode(raw.encode()).decode()


# ----------------------------------------------------------
# 결제 세션 생성 (클라이언트에 반환할 파라미터)
# ----------------------------------------------------------
def create_payment_session(
    order_id: str,
    amount_krw: int,
    order_name: str,
    customer_name: str,
    customer_email: str,
    success_url: str,
    fail_url: str,
    payment_method: str = "card",
    kind: str = "subscription",
) -> dict:
    """
    Toss Payments Widget 결제에 필요한 파라미터를 반환.
    실제 PG 통신은 없음 — 클라이언트가 위젯을 직접 호출.

    mock_mode=True 이면 프론트가 confirm API를 mock paymentKey로 호출해
    구독/포인트 활성화 가능 (Toss 위젯 SDK 미연동·개발용).
    """
    client_key = _get_client_key()
    secret_key = _get_secret_key()
    # 키가 있으면 실결제(PG). 개발용 mock 만 TOSS_MOCK=1
    force_mock = os.getenv("TOSS_MOCK", "").strip().lower() in ("1", "true", "yes")
    keys_ok = bool(client_key and secret_key)
    pg_ready = keys_ok and not force_mock
    mock_mode = not pg_ready
    if not client_key:
        logger.warning("TOSS_CLIENT_KEY 미설정 — PG 위젯 대신 mock 결제 사용")
    elif force_mock:
        logger.info("TOSS_MOCK=1 — mock_mode 세션 발급")
    elif keys_ok:
        logger.info("Toss PG ready — client_key 포함 세션 발급")

    return {
        "client_key":      client_key,
        "order_id":        order_id,
        "amount":          amount_krw,
        "order_name":      order_name,
        "customer_name":   customer_name,
        "customer_email":  customer_email,
        "success_url":     success_url,
        "fail_url":        fail_url,
        "payment_method":  payment_method or "card",
        "kind":            kind,
        "mock_mode":       mock_mode,
        "pg_ready":        pg_ready,
    }


# ----------------------------------------------------------
# 결제 승인 (서버 → Toss 서버)
# ----------------------------------------------------------
async def confirm_payment(
    payment_key: str,
    order_id: str,
    amount: int,
) -> dict:
    """
    Toss Payments /v1/payments/confirm 호출.
    성공 시 응답 dict 반환, 실패 시 예외 발생.

    Args:
        payment_key: 클라이언트가 successUrl에서 전달한 paymentKey
        order_id:    주문 ID (point_charge_orders.order_id)
        amount:      결제 금액 (원화)

    Notes:
        - 시크릿 미설정, 또는 paymentKey 가 `mock_` 접두사면 Toss 미호출(개발/SDK 미연동).
        - 프론트가 SDK 없이 mock 승인할 때 시크릿만 있어 실 API를 치면
          Toss 가「결제 시간이 만료…」류 오류를 반환하므로 mock 키는 반드시 우회.
    """
    key = str(payment_key or "").strip()
    use_mock = (not _get_secret_key()) or key.startswith("mock_")
    if use_mock:
        # 시범운영: mock 승인으로 유료 이용권·구독 활성화 금지
        raise TossPaymentError(
            "MOCK_PAYMENT_DISABLED",
            "테스트(mock) 결제는 사용할 수 없습니다. "
            "계좌이체 또는 보유 포인트로 결제해 주세요.",
            402,
        )

    async with httpx.AsyncClient(timeout=10.0) as client:
        resp = await client.post(
            _TOSS_CONFIRM_URL,
            headers={
                "Authorization": _toss_auth_header(),
                "Content-Type":  "application/json",
            },
            json={
                "paymentKey": key,
                "orderId":    order_id,
                "amount":     amount,
            },
        )

    if resp.status_code != 200:
        body = resp.json()
        code = body.get("code", "UNKNOWN")
        msg  = body.get("message", str(body))
        logger.error("Toss confirm 실패: %s %s", code, msg)
        raise TossPaymentError(code=code, message=msg, status_code=resp.status_code)

    data = resp.json()
    logger.info("Toss confirm 성공: orderId=%s status=%s", order_id, data.get("status"))
    return data


# ----------------------------------------------------------
# 웹훅 서명 검증
# ----------------------------------------------------------
def verify_webhook_signature(raw_body: bytes, received_signature: str) -> bool:
    """
    Toss 웹훅 서명 검증.
    헤더 'Toss-Signature' 값과 HMAC-SHA256(secret, body) 비교.
    """
    webhook_secret = _get_webhook_sec()
    if not webhook_secret:
        logger.warning("TOSS_WEBHOOK_SECRET 미설정 — 웹훅 서명 검증 건너뜀")
        return True  # 개발 환경 허용

    expected = hmac.new(
        webhook_secret.encode(),
        raw_body,
        hashlib.sha256,
    ).hexdigest()

    return hmac.compare_digest(expected, received_signature)


# ----------------------------------------------------------
# 커스텀 예외
# ----------------------------------------------------------
class TossPaymentError(Exception):
    def __init__(self, code: str, message: str, status_code: int = 400):
        super().__init__(message)
        self.code        = code
        self.message     = message
        self.status_code = status_code
