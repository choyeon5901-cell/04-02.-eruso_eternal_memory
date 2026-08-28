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
# ----------------------------------------------------------
TOSS_CLIENT_KEY  = os.getenv("TOSS_CLIENT_KEY", "")   # 프론트에 전달
TOSS_SECRET_KEY  = os.getenv("TOSS_SECRET_KEY", "")   # 서버 전용 (노출 금지)
TOSS_WEBHOOK_SECRET = os.getenv("TOSS_WEBHOOK_SECRET", "")

# Toss 서버 Confirm API
_TOSS_CONFIRM_URL = "https://api.tosspayments.com/v1/payments/confirm"


def _toss_auth_header() -> str:
    """Basic Auth 헤더 값 생성 (Toss 방식: secretKey + ':' → Base64)."""
    raw = f"{TOSS_SECRET_KEY}:"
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
) -> dict:
    """
    Toss Payments Widget 결제에 필요한 파라미터를 반환.
    실제 PG 통신은 없음 — 클라이언트가 위젯을 직접 호출.

    반환 예시:
    {
        "client_key": "test_ck_...",
        "order_id": "eruso-SUB-xxxx",
        "amount": 9900,
        "order_name": "기억의 보존 1년 구독",
        "customer_name": "홍길동",
        "customer_email": "hong@example.com",
        "success_url": "https://erum2026.co.kr/payment/success",
        "fail_url": "https://erum2026.co.kr/payment/fail",
    }
    """
    if not TOSS_CLIENT_KEY:
        logger.warning("TOSS_CLIENT_KEY 미설정 — 테스트 키 없이 동작 불가")

    return {
        "client_key":      TOSS_CLIENT_KEY,
        "order_id":        order_id,
        "amount":          amount_krw,
        "order_name":      order_name,
        "customer_name":   customer_name,
        "customer_email":  customer_email,
        "success_url":     success_url,
        "fail_url":        fail_url,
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
    """
    if not TOSS_SECRET_KEY:
        # 테스트 모드: 실제 API 호출 없이 성공으로 처리
        logger.warning("TOSS_SECRET_KEY 미설정 — mock 승인 처리")
        return {
            "paymentKey": payment_key,
            "orderId":    order_id,
            "status":     "DONE",
            "method":     "MOCK",
            "totalAmount": amount,
        }

    async with httpx.AsyncClient(timeout=10.0) as client:
        resp = await client.post(
            _TOSS_CONFIRM_URL,
            headers={
                "Authorization": _toss_auth_header(),
                "Content-Type":  "application/json",
            },
            json={
                "paymentKey": payment_key,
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
    if not TOSS_WEBHOOK_SECRET:
        logger.warning("TOSS_WEBHOOK_SECRET 미설정 — 웹훅 서명 검증 건너뜀")
        return True  # 개발 환경 허용

    expected = hmac.new(
        TOSS_WEBHOOK_SECRET.encode(),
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
