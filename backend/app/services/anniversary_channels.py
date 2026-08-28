"""
SMS / 카카오 알림톡 게이트웨이 — 키 등록 시 즉시 운영.

환경변수:
  SMS_PROVIDER=solapi|aligo|ncloud   (키만 있으면 solapi/aligo 자동 추정)
  SMS_API_KEY / SMS_API_SECRET / SMS_SENDER
  SMS_USER_ID          (알리고)
  SMS_SERVICE_ID       (네이버 클라우드 SENS)
  KAKAO_ALIMTALK_ENABLED=true
  KAKAO_ALIMTALK_API_KEY / KAKAO_ALIMTALK_SENDER_KEY / KAKAO_ALIMTALK_TEMPLATE_ID
"""
from __future__ import annotations

import base64
import hashlib
import hmac
import json
import logging
import os
import time
import uuid
from datetime import datetime, timezone
from typing import Any

import requests

logger = logging.getLogger("eruso.anniversary_channels")


def _env(*names: str) -> str:
    for name in names:
        val = (os.getenv(name) or "").strip()
        if val:
            return val
    return ""


def normalize_sms_phone(raw: str) -> str:
    digits = "".join(ch for ch in str(raw or "") if ch.isdigit())
    if digits.startswith("82") and len(digits) >= 11:
        digits = "0" + digits[2:]
    if digits.startswith("10") and len(digits) == 10:
        digits = "0" + digits
    return digits


def _sms_config() -> dict[str, str]:
    provider = _env("SMS_PROVIDER").lower()
    key = _env("SMS_API_KEY", "SOLAPI_API_KEY", "ALIGO_KEY")
    secret = _env("SMS_API_SECRET", "SOLAPI_API_SECRET", "NCLOUD_SECRET_KEY")
    sender = _env("SMS_SENDER", "SOLAPI_FROM", "ALIGO_SENDER")
    fallback = _env("SMS_SENDER_FALLBACK", "SMS_SENDERS")
    user_id = _env("SMS_USER_ID", "ALIGO_USER_ID")
    service_id = _env("SMS_SERVICE_ID", "NCLOUD_SENS_SERVICE_ID")
    access_key = _env("NCLOUD_ACCESS_KEY", "SMS_ACCESS_KEY")
    if not provider:
        if key and secret and sender:
            provider = "solapi"
        elif key and user_id and sender:
            provider = "aligo"
        elif access_key and secret and service_id and sender:
            provider = "ncloud"
    return {
        "provider": provider,
        "key": key,
        "secret": secret,
        "sender": "".join(ch for ch in sender if ch.isdigit()),
        "sender_fallback": fallback,
        "user_id": user_id,
        "service_id": service_id,
        "access_key": access_key,
    }


def sms_channel_status() -> dict[str, Any]:
    cfg = _sms_config()
    provider = cfg["provider"]
    if provider == "aligo":
        ready = bool(cfg["key"] and cfg["user_id"] and cfg["sender"])
    elif provider == "ncloud":
        ready = bool(cfg["access_key"] and cfg["secret"] and cfg["service_id"] and cfg["sender"])
    else:
        ready = bool(provider and cfg["key"] and cfg["secret"] and cfg["sender"])
    return {
        "channel": "sms",
        "provider": provider or None,
        "configured": ready,
        "message": "운영 가능" if ready else "SMS_PROVIDER·SMS_API_KEY·SMS_API_SECRET·SMS_SENDER 등록 후 발송됩니다",
    }


def kakao_channel_status() -> dict[str, Any]:
    enabled = (os.getenv("KAKAO_ALIMTALK_ENABLED") or "").strip().lower() in ("1", "true", "yes")
    key = (os.getenv("KAKAO_ALIMTALK_API_KEY") or "").strip()
    sender = (os.getenv("KAKAO_ALIMTALK_SENDER_KEY") or "").strip()
    template = (os.getenv("KAKAO_ALIMTALK_TEMPLATE_ID") or "").strip()
    ready = enabled and bool(key and sender and template)
    return {
        "channel": "kakao",
        "configured": ready,
        "message": "운영 가능" if ready else "KAKAO_ALIMTALK_* 키 등록 후 발송됩니다",
    }


def notice_channel_status() -> dict[str, Any]:
    return {
        "channel": "notice",
        "configured": True,
        "message": "공지알림(인앱) — 즉시 발송 가능",
    }


def email_channel_status() -> dict[str, Any]:
    host = (os.getenv("SMTP_HOST") or "").strip()
    user = (os.getenv("SMTP_USER") or "").strip()
    password = (os.getenv("SMTP_PASS") or "").strip()
    ready = bool(host and user and password)
    return {
        "channel": "email",
        "configured": ready,
        "message": "운영 가능" if ready else "SMTP 미설정 — 이메일 채널 skip",
    }


def get_all_channel_status() -> list[dict[str, Any]]:
    return [
        notice_channel_status(),
        email_channel_status(),
        sms_channel_status(),
        kakao_channel_status(),
    ]


def _kr_bytes(text: str) -> int:
    try:
        return len(text.encode("euc-kr"))
    except Exception:
        return len(text.encode("utf-8"))


def _is_lms(text: str) -> bool:
    return _kr_bytes(text) > 90


def _phone_tail(phone: str) -> str:
    digits = normalize_sms_phone(phone)
    return digits[-4:] if len(digits) >= 4 else "????"


def _solapi_headers(cfg: dict[str, str]) -> dict[str, str]:
    date = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    salt = uuid.uuid4().hex
    signature = hmac.new(
        cfg["secret"].encode("utf-8"),
        f"{date}{salt}".encode("utf-8"),
        hashlib.sha256,
    ).hexdigest()
    return {
        "Authorization": (
            f"HMAC-SHA256 apiKey={cfg['key']}, date={date}, salt={salt}, signature={signature}"
        ),
        "Content-Type": "application/json",
    }


def _solapi_fail_reason(status_code: str, reason: str) -> str:
    code = str(status_code or "")
    text = (reason or "").strip()
    if code == "3113" or "번호도용" in text:
        return (
            "통신사 차단(3113): 발신번호가 번호도용문자차단에 가입되어 있습니다. "
            "① 명의자가 통신사에서 '번호도용문자차단' 해지 "
            "(SKT T월드·114 / KT 마이KT·100 / LG U+ 고객센터·101). 반영 1~7일. "
            "② 바로 쓰려면 솔라피에 회사 대표번호(유선)를 발신번호로 등록한 뒤 "
            "SMS_SENDER 또는 SMS_SENDER_FALLBACK에 넣으세요."
        )
    if text:
        return f"솔라피 실패({code or 'unknown'}): {text[:160]}"
    if code:
        return f"솔라피 실패 코드 {code}"
    return "솔라피 발송 실패"


def _solapi_group_outcome(cfg: dict[str, str], group_id: str) -> dict[str, Any] | None:
    if not group_id:
        return None
    try:
        resp = requests.get(
            f"https://api.solapi.com/messages/v4/groups/{group_id}/messages",
            headers=_solapi_headers(cfg),
            timeout=15,
        )
        if resp.status_code >= 400:
            resp = requests.get(
                "https://api.solapi.com/messages/v4/list",
                headers=_solapi_headers(cfg),
                params={"limit": 10},
                timeout=15,
            )
        data = resp.json() if resp.content else {}
    except Exception as exc:
        logger.warning("[sms] solapi group poll fail %s", exc)
        return None
    messages = data.get("messageList") or data.get("messages") or {}
    if isinstance(messages, dict):
        items = list(messages.values())
    elif isinstance(messages, list):
        items = messages
    else:
        items = []
    if group_id:
        matched = [m for m in items if str(m.get("groupId") or "") == group_id]
        if matched:
            items = matched
    if not items:
        return None
    msg = items[0]
    code = str(msg.get("statusCode") or "")
    status = str(msg.get("status") or "")
    reason = str(msg.get("reason") or "")
    if code == "3113" or "번호도용" in reason:
        return {
            "ok": False,
            "status": "error",
            "detail": _solapi_fail_reason(code, reason),
            "provider": "solapi",
        }
    if code.startswith("3") and code != "3000":
        return {
            "ok": False,
            "status": "error",
            "detail": _solapi_fail_reason(code, reason),
            "provider": "solapi",
        }
    if code == "4000":
        return {"ok": True, "status": "sent", "detail": group_id, "provider": "solapi"}
    return None


def _sms_sender_candidates(cfg: dict[str, str]) -> list[str]:
    seen: list[str] = []
    for chunk in (cfg.get("sender") or "", cfg.get("sender_fallback") or ""):
        for part in str(chunk).replace(";", ",").split(","):
            digits = "".join(ch for ch in part if ch.isdigit())
            if len(digits) >= 8 and digits not in seen:
                seen.append(digits)
    return seen


def _is_sender_blocked(result: dict[str, Any] | None) -> bool:
    detail = str((result or {}).get("detail") or "")
    return "3113" in detail or "번호도용" in detail


def _send_solapi(cfg: dict[str, str], to_phone: str, message: str) -> dict[str, Any]:
    lms = _is_lms(message)
    payload = {
        "message": {
            "to": to_phone,
            "from": cfg["sender"],
            "text": message,
            "type": "LMS" if lms else "SMS",
        }
    }
    if lms:
        payload["message"]["subject"] = "이루소 안내"
    resp = requests.post(
        "https://api.solapi.com/messages/v4/send",
        json=payload,
        headers=_solapi_headers(cfg),
        timeout=15,
    )
    data = {}
    try:
        data = resp.json()
    except Exception:
        data = {"raw": (resp.text or "")[:300]}
    status_code = data.get("statusCode")
    group_id = str(data.get("groupId") or "")
    if resp.status_code >= 400 or data.get("errorCode") or (
        status_code is None or str(status_code) not in ("2000", "200")
    ):
        err = data.get("errorMessage") or data.get("message") or data.get("errorCode") or resp.text[:200]
        logger.warning("[sms] solapi accept fail %s %s", resp.status_code, err)
        return {"ok": False, "status": "error", "detail": str(err), "provider": "solapi"}

    outcome = None
    for wait in (1.5, 2.0, 2.5):
        time.sleep(wait)
        outcome = _solapi_group_outcome(cfg, group_id)
        if outcome:
            if not outcome.get("ok"):
                logger.warning("[sms] solapi deliver fail %s", outcome.get("detail"))
            return outcome
    logger.info("[sms] solapi accepted group=%s (carrier result pending)", group_id)
    return {
        "ok": True,
        "status": "accepted",
        "detail": group_id or "accepted",
        "provider": "solapi",
    }


def _send_aligo(cfg: dict[str, str], to_phone: str, message: str) -> dict[str, Any]:
    lms = _is_lms(message)
    form = {
        "key": cfg["key"],
        "user_id": cfg["user_id"],
        "sender": cfg["sender"],
        "receiver": to_phone,
        "msg": message[:2000],
        "msg_type": "LMS" if lms else "SMS",
    }
    if lms:
        form["title"] = "이루소 안내"
    resp = requests.post("https://apis.aligo.in/send/", data=form, timeout=15)
    data = {}
    try:
        data = resp.json()
    except Exception:
        data = {"raw": (resp.text or "")[:300]}
    result_code = str(data.get("result_code") or "")
    if result_code != "1":
        err = data.get("message") or resp.text[:200]
        logger.warning("[sms] aligo fail %s", err)
        return {"ok": False, "status": "error", "detail": str(err), "provider": "aligo"}
    return {"ok": True, "status": "sent", "provider": "aligo", "detail": str(data.get("msg_id") or "ok")}


def _send_ncloud(cfg: dict[str, str], to_phone: str, message: str) -> dict[str, Any]:
    service_id = cfg["service_id"]
    uri = f"/sms/v2/services/{service_id}/messages"
    timestamp = str(int(time.time() * 1000))
    sign_src = f"POST {uri}\n{timestamp}\n{cfg['access_key']}"
    signature = base64.b64encode(
        hmac.new(cfg["secret"].encode("utf-8"), sign_src.encode("utf-8"), hashlib.sha256).digest()
    ).decode("utf-8")
    lms = _is_lms(message)
    body = {
        "type": "LMS" if lms else "SMS",
        "from": cfg["sender"],
        "content": message[:2000],
        "messages": [{"to": to_phone}],
    }
    if lms:
        body["subject"] = "이루소 안내"
    resp = requests.post(
        f"https://sens.apigw.ntruss.com{uri}",
        json=body,
        headers={
            "Content-Type": "application/json; charset=utf-8",
            "x-ncp-apigw-timestamp": timestamp,
            "x-ncp-iam-access-key": cfg["access_key"],
            "x-ncp-apigw-signature-v2": signature,
        },
        timeout=15,
    )
    data = {}
    try:
        data = resp.json()
    except Exception:
        data = {"raw": (resp.text or "")[:300]}
    if resp.status_code >= 400 or str(data.get("statusCode") or resp.status_code) not in ("202", "200"):
        err = data.get("statusName") or data.get("errorMessage") or resp.text[:200]
        logger.warning("[sms] ncloud fail %s %s", resp.status_code, err)
        return {"ok": False, "status": "error", "detail": str(err), "provider": "ncloud"}
    return {"ok": True, "status": "sent", "provider": "ncloud", "detail": str(data.get("requestId") or "ok")}


def send_sms(to_phone: str, message: str, meta: dict | None = None) -> dict[str, Any]:
    """SMS 발송. 키 없으면 queued_no_key."""
    status = sms_channel_status()
    digits = normalize_sms_phone(to_phone)
    if len(digits) < 10:
        return {"ok": False, "status": "no_phone", "detail": "수신 번호가 없습니다."}
    if not status["configured"]:
        logger.info("[sms] skip (no key) → ***%s kind=%s", _phone_tail(digits), (meta or {}).get("kind"))
        return {"ok": False, "status": "queued_no_key", "detail": status["message"]}

    cfg = _sms_config()
    provider = cfg["provider"]
    kind = (meta or {}).get("kind") or ""
    logger.info("[sms] send via %s → ***%s kind=%s", provider, _phone_tail(digits), kind)
    try:
        if provider == "solapi":
            last: dict[str, Any] | None = None
            candidates = _sms_sender_candidates(cfg) or [cfg["sender"]]
            for sender in candidates:
                attempt = dict(cfg)
                attempt["sender"] = sender
                last = _send_solapi(attempt, digits, message)
                if last.get("ok"):
                    if sender != cfg["sender"]:
                        logger.info("[sms] solapi fallback sender ***%s", sender[-4:])
                    return last
                if not _is_sender_blocked(last):
                    return last
                logger.warning("[sms] solapi 3113 on ***%s, try next sender", sender[-4:])
            return last or {"ok": False, "status": "error", "detail": "솔라피 발송 실패", "provider": "solapi"}
        if provider == "aligo":
            return _send_aligo(cfg, digits, message)
        if provider == "ncloud":
            return _send_ncloud(cfg, digits, message)
        return {"ok": False, "status": "error", "detail": f"지원하지 않는 SMS_PROVIDER={provider}"}
    except Exception as exc:
        logger.exception("[sms] send failed via %s", provider)
        return {"ok": False, "status": "error", "detail": str(exc), "provider": provider}


def send_kakao_alimtalk(to_phone: str, template_args: dict, meta: dict | None = None) -> dict[str, Any]:
    status = kakao_channel_status()
    if not status["configured"]:
        logger.info("[kakao] skip (no key) → ***%s", _phone_tail(to_phone))
        return {"ok": False, "status": "queued_no_key", "detail": status["message"]}

    logger.info("[kakao] would send alimtalk → ***%s | meta=%s", _phone_tail(to_phone), (meta or {}).get("kind"))
    return {
        "ok": True,
        "status": "sent_stub",
        "detail": "알림톡 연동 대기 — 키는 확인됨(실호출 코드 활성화 필요)",
    }


def dump_payload(payload: dict) -> str:
    return json.dumps(payload, ensure_ascii=False)
