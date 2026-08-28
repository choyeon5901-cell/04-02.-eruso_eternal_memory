"""
상담 알림 서비스 — 이메일 (SMTP)
설정: .env에 SMTP_HOST / SMTP_PORT / SMTP_USER / SMTP_PASS / NOTIFY_FROM / NOTIFY_BCC 추가
설정 없으면 조용히 skip (서비스 중단 없음)

하이웍스: 465=SSL(SMTP_SSL), 587=STARTTLS
"""
from __future__ import annotations
import os, re, smtplib, ssl, logging
from email.header import Header
from email.mime.text import MIMEText
from email.mime.multipart import MIMEMultipart
from email.utils import formataddr, parseaddr

log = logging.getLogger(__name__)

SITE_URL    = os.getenv("SITE_URL", "https://erum2026.co.kr")
ADMIN_URL   = os.getenv("ADMIN_URL", "https://erum2026.co.kr/admin/home")


def _smtp_cfg() -> dict:
    host = (os.getenv("SMTP_HOST") or "").strip()
    user = (os.getenv("SMTP_USER") or "").strip()
    password = (os.getenv("SMTP_PASS") or os.getenv("SMTP_APP_PASS") or "").strip()
    from_hdr = (os.getenv("NOTIFY_FROM") or user).strip()
    bcc = (os.getenv("NOTIFY_BCC") or "").strip()
    port = _safe_port(os.getenv("SMTP_PORT"), 465)
    use_ssl = port == 465
    ssl_flag = (os.getenv("SMTP_USE_SSL") or "").strip().lower()
    if ssl_flag in ("1", "true", "yes"):
        use_ssl = True
    elif ssl_flag in ("0", "false", "no"):
        use_ssl = False
    return {
        "host": host,
        "port": port,
        "user": user,
        "password": password,
        "from_hdr": from_hdr,
        "bcc": bcc,
        "use_ssl": use_ssl,
    }


def _envelope_from(from_hdr: str, fallback: str) -> str:
    m = re.search(r"<([^>]+)>", from_hdr or "")
    if m:
        return m.group(1).strip()
    return (from_hdr or fallback or "").strip()


def _safe_port(raw: str | None, default: int = 465) -> int:
    try:
        return int((raw or "").strip() or default)
    except ValueError:
        return default


# 하위 호환: 모듈 상수 (발송은 _smtp_cfg()를 사용)
SMTP_HOST = os.getenv("SMTP_HOST", "")
SMTP_PORT = _safe_port(os.getenv("SMTP_PORT"), 465)
SMTP_USER = os.getenv("SMTP_USER", "")
SMTP_PASS = os.getenv("SMTP_PASS", "")
NOTIFY_FROM = os.getenv("NOTIFY_FROM", SMTP_USER)
NOTIFY_BCC  = os.getenv("NOTIFY_BCC", "")


def _smtp_attempts(cfg: dict) -> list[tuple[str, int, bool]]:
    """하이웍스 465 실패 시 587 STARTTLS로 한 번 더 시도."""
    host, port, use_ssl = cfg["host"], cfg["port"], cfg["use_ssl"]
    seen: set[tuple[str, int, bool]] = set()
    out: list[tuple[str, int, bool]] = []
    extra = []
    if "hiworks" in host.lower():
        extra = [
            ("smtps.hiworks.com", 465, True),
            ("smtps.hiworks.com", 587, False),
            ("smtp.hiworks.com", 587, False),
            ("smtp.hiworks.co.kr", 587, False),
        ]
    for item in (
        (host, port, use_ssl),
        (host, 587, False) if use_ssl else None,
        *extra,
    ):
        if not item:
            continue
        if item in seen:
            continue
        seen.add(item)
        out.append(item)
    return out


def _smtp_users(cfg: dict) -> list[str]:
    user = (cfg.get("user") or "").strip()
    out: list[str] = []
    for item in (user, user.split("@")[0] if "@" in user else ""):
        if item and item not in out:
            out.append(item)
    return out


def _deliver_smtp(cfg: dict, envelope: str, rcpts: list[str], raw: str) -> None:
    ctx = ssl.create_default_context()
    last_err: Exception | None = None
    users = _smtp_users(cfg)
    for host, port, use_ssl in _smtp_attempts(cfg):
        for user in users:
            try:
                if use_ssl:
                    with smtplib.SMTP_SSL(host, port, timeout=20, context=ctx) as s:
                        s.login(user, cfg["password"])
                        s.sendmail(envelope, rcpts, raw)
                else:
                    with smtplib.SMTP(host, port, timeout=20) as s:
                        s.ehlo()
                        s.starttls(context=ctx)
                        s.ehlo()
                        s.login(user, cfg["password"])
                        s.sendmail(envelope, rcpts, raw)
                log.info("[notify] SMTP OK %s:%s ssl=%s user=%s", host, port, use_ssl, user)
                return
            except smtplib.SMTPAuthenticationError as exc:
                last_err = exc
                log.warning("[notify] SMTP 인증 실패 %s:%s user=%s — %s", host, port, user, exc)
            except Exception as exc:
                last_err = exc
                log.warning("[notify] SMTP 실패 %s:%s ssl=%s — %s", host, port, use_ssl, exc)
    raise last_err or RuntimeError("SMTP 연결 실패")


def _send(to: str, subject: str, html: str) -> bool:
    ok, _ = _send_ex(to, subject, html)
    return ok


def _send_ex(to: str, subject: str, html: str) -> tuple[bool, str]:
    """단일 이메일 전송. (성공여부, 실패사유)"""
    cfg = _smtp_cfg()
    if not cfg["host"] or not cfg["user"] or not cfg["password"]:
        log.warning("[notify] SMTP 미설정 — 이메일 skip")
        return False, "SMTP 미설정"
    if not to:
        return False, "수신 주소 없음"
    try:
        msg = MIMEMultipart("alternative")
        msg["Subject"] = Header(subject, "utf-8")
        from_name, from_addr = parseaddr(cfg["from_hdr"])
        msg["From"] = formataddr((from_name, from_addr or cfg["user"]))
        msg["To"] = to
        if cfg["bcc"]:
            msg["Bcc"] = cfg["bcc"]
        msg.attach(MIMEText(html, "html", "utf-8"))

        rcpts = [to] + [b.strip() for b in cfg["bcc"].split(",") if b.strip()]
        envelope = _envelope_from(cfg["from_hdr"], cfg["user"])
        _deliver_smtp(cfg, envelope, rcpts, msg.as_string())
        log.info("[notify] 이메일 전송 OK → %s / %s", to, subject)
        return True, ""
    except smtplib.SMTPAuthenticationError:
        log.error("[notify] 이메일 인증 실패")
        return False, (
            "하이웍스 SMTP 인증 실패(535). "
            "내 정보>설정>보안 설정에서 메일 전용 비밀번호를 만든 뒤 "
            "backend/.env의 SMTP_PASS에 넣고 backend 컨테이너를 재생성하세요. "
            "(계정 로그인 비밀번호는 SMTP에 쓸 수 없습니다)"
        )
    except Exception as e:
        log.error("[notify] 이메일 전송 실패: %s", e)
        return False, str(e)[:160]


# ─── 템플릿 ──────────────────────────────────────────────────────────

def _base_tmpl(title: str, body_html: str) -> str:
    return f"""<!DOCTYPE html>
<html lang="ko"><head><meta charset="UTF-8">
<style>
  body{{font-family:'Noto Sans KR',Arial,sans-serif;background:#f4f6f9;margin:0;padding:24px}}
  .card{{background:#fff;border-radius:12px;padding:32px;max-width:560px;margin:0 auto;box-shadow:0 2px 12px rgba(0,0,0,.08)}}
  h2{{color:#1c2a44;margin:0 0 16px;font-size:18px}}
  .badge{{display:inline-block;padding:4px 14px;border-radius:20px;font-size:12px;font-weight:700}}
  .badge-done{{background:#d1fae5;color:#065f46}}
  .badge-review{{background:#dbeafe;color:#1e40af}}
  .row{{display:grid;grid-template-columns:120px 1fr;gap:6px 12px;font-size:14px;margin:14px 0}}
  .label{{color:#64748b;font-weight:600}}
  .val{{color:#1e293b}}
  .btn{{display:inline-block;margin-top:20px;padding:12px 24px;background:#1c2a44;color:#fff;border-radius:8px;text-decoration:none;font-weight:700;font-size:14px}}
  .footer{{text-align:center;color:#94a3b8;font-size:11px;margin-top:24px}}
</style></head>
<body><div class="card">
  <h2>🏛 이루소 추모 플랫폼</h2>
  {body_html}
  <div class="footer">이 메일은 이루소 추모 플랫폼에서 자동 발송되었습니다. | <a href="{SITE_URL}">{SITE_URL}</a></div>
</div></body></html>"""


def _send_sms(phone: str, message: str, meta: dict | None = None) -> dict:
    """상담 안내 SMS. 키 없으면 queued_no_key."""
    from app.services.anniversary_channels import normalize_sms_phone, send_sms

    digits = normalize_sms_phone(phone)
    if len(digits) < 10:
        return {"ok": False, "status": "no_phone"}
    try:
        return send_sms(digits, message, meta=meta)
    except Exception as e:
        log.error("[notify] SMS 전송 실패: %s", e)
        return {"ok": False, "status": "error", "detail": str(e)}


def notify_signup_invite(consultation) -> dict:
    """비회원 신청자에게 회원가입 안내 (이메일 + SMS)."""
    name = consultation.name or "고객"
    signup_url = f"{SITE_URL}/signup?from=consultation"
    subject = "[이루소] 온라인 추모관 이용을 위한 회원가입 안내"
    body = f"""
<p>안녕하세요, <strong>{name}</strong>님.</p>
<p>온라인 추모관 개설 신청이 접수되었습니다. 추모관 이용을 위해 <strong>회원가입</strong>이 필요합니다.</p>
<div class="row">
  <span class="label">접수 번호</span><span class="val">#{consultation.id}</span>
  <span class="label">문의 유형</span><span class="val">{consultation.service_type or '-'}</span>
  <span class="label">고인 성함</span><span class="val">{consultation.memorial_name or '-'}</span>
</div>
<p>신청하신 성함·연락처·이메일로 가입해 주시면, 관리자 확인 후 추모관을 개설해 드립니다.</p>
<a href="{signup_url}" class="btn">회원가입 하기</a>
"""
    if consultation.email:
        email_ok, email_detail = _send_ex(consultation.email, subject, _base_tmpl(subject, body))
    else:
        email_ok, email_detail = False, "수신 주소 없음"
    sms = _send_sms(
        consultation.phone or "",
        f"[이루소] {name}님, 추모관 개설 신청이 접수되었습니다. 회원가입 후 이용 가능합니다. {signup_url}",
        meta={"kind": "consultation_signup_invite", "consultation_id": getattr(consultation, "id", None)},
    )
    return {
        "email": email_ok,
        "email_detail": email_detail,
        "sms": bool(sms.get("ok")),
        "sms_status": sms.get("status"),
        "sms_detail": sms.get("detail"),
    }


def notify_admin_member_joined(consultation, login_id: str, extra_emails: list[str] | None = None) -> bool:
    """신청자가 회원가입을 마치면 관리자에게 이메일 알림."""
    name = consultation.name or "미입력"
    subject = f"[이루소 관리자] 회원가입 완료 #{consultation.id} — {name} ({login_id})"
    consult_url = ADMIN_URL.replace("/admin/home", "/consultations")
    body = f"""
<p>이용신청 건의 신청자가 회원가입을 완료했습니다. 승인검토 후 사용승인해 주세요.</p>
<div class="row">
  <span class="label">접수 번호</span><span class="val">#{consultation.id}</span>
  <span class="label">신청자</span><span class="val">{name}</span>
  <span class="label">연락처</span><span class="val">{consultation.phone or '-'}</span>
  <span class="label">회원 아이디</span><span class="val">{login_id}</span>
  <span class="label">이메일</span><span class="val">{consultation.email or '-'}</span>
  <span class="label">고인 성함</span><span class="val">{consultation.memorial_name or '-'}</span>
</div>
<a href="{consult_url}" class="btn">상담 접수에서 확인</a>
"""
    recipients = [b.strip() for b in NOTIFY_BCC.split(",") if b.strip()]
    for em in extra_emails or []:
        if em and em not in recipients:
            recipients.append(em)
    if not recipients:
        log.warning("[notify] 관리자 이메일 대상 없음 — 가입완료 메일 skip")
        return False
    ok = False
    html = _base_tmpl(subject, body)
    for ae in recipients:
        ok = _send(ae, subject, html) or ok
    return ok


def notify_admin_member_joined_sms(consultation, login_id: str, phones: list[str] | None = None) -> dict:
    """신청자 가입완료를 관리자 휴대폰으로 안내한다."""
    name = consultation.name or "신청자"
    text = (
        f"[이루소] 접수#{consultation.id} {name}님이 회원가입 완료({login_id}). "
        "상담·이용신청에서 확인해 주세요."
    )
    sent = 0
    last_status = "no_phone"
    for phone in phones or []:
        sms = _send_sms(
            phone,
            text,
            meta={"kind": "consultation_signup_admin", "consultation_id": getattr(consultation, "id", None)},
        )
        last_status = sms.get("status") or last_status
        if sms.get("ok"):
            sent += 1
    return {"ok": sent > 0, "sent": sent, "sms_status": last_status}


def notify_status_done(consultation) -> bool:
    """상담 완료 처리 시 신청자에게 알림"""
    to = consultation.email or ""
    if not to:
        return False
    name = consultation.name or "고객"
    subject = "[이루소] 상담 문의 처리가 완료되었습니다"
    body = f"""
<p>안녕하세요, <strong>{name}</strong>님.</p>
<p>접수하신 상담 문의가 <span class="badge badge-done">완료</span> 처리되었습니다.</p>
<div class="row">
  <span class="label">문의 유형</span><span class="val">{consultation.service_type or '-'}</span>
  <span class="label">접수 번호</span><span class="val">#{consultation.id}</span>
</div>
<p>추가 문의가 있으시면 언제든지 연락 주세요.</p>
<a href="{SITE_URL}" class="btn">이루소 추모관 방문하기</a>
"""
    return _send(to, subject, _base_tmpl(subject, body))


def notify_room_created(consultation, room_id: int, room_title: str) -> dict:
    """추모관 개설 완료 시 신청자에게 이메일·SMS 알림"""
    name = consultation.name or "고객"
    room_url = f"{SITE_URL}/memorial/{room_id}"
    subject  = f"[이루소] 추모관이 개설되었습니다 — {room_title}"
    body = f"""
<p>안녕하세요, <strong>{name}</strong>님.</p>
<p>신청하신 추모관이 개설되었습니다. 추모서비스를 이용하실 수 있습니다.</p>
<div class="row">
  <span class="label">추모관 이름</span><span class="val">{room_title}</span>
  <span class="label">접수 번호</span><span class="val">#{consultation.id}</span>
</div>
<p>아래 버튼을 클릭하여 추모관을 확인하세요.</p>
<a href="{room_url}" class="btn">추모관 방문하기</a>
"""
    email_ok = _send(consultation.email or "", subject, _base_tmpl(subject, body)) if consultation.email else False
    sms = _send_sms(
        consultation.phone or "",
        f"[이루소] {name}님, 추모관「{room_title}」이 개설되었습니다. {room_url}",
        meta={"kind": "consultation_room_opened", "consultation_id": getattr(consultation, "id", None), "room_id": room_id},
    )
    return {"email": email_ok, "sms": bool(sms.get("ok")), "sms_status": sms.get("status")}


def notify_admin_new_consultation(consultation) -> bool:
    """신규 상담 접수 시 관리자에게 알림 (BCC 활용)"""
    if not NOTIFY_BCC:
        return False
    name = consultation.name or "미입력"
    subject = f"[이루소 관리자] 신규 상담 접수 #{consultation.id} — {name}"
    body = f"""
<p>새 상담이 접수되었습니다.</p>
<div class="row">
  <span class="label">신청자</span><span class="val">{name}</span>
  <span class="label">연락처</span><span class="val">{consultation.phone or '-'}</span>
  <span class="label">이메일</span><span class="val">{consultation.email or '-'}</span>
  <span class="label">문의 유형</span><span class="val">{consultation.service_type or '-'}</span>
  <span class="label">고인 성함</span><span class="val">{consultation.memorial_name or '-'}</span>
</div>
<a href="{ADMIN_URL}" class="btn">관리자 페이지에서 확인</a>
"""
    # 관리자 이메일로만 발송 (BCC 사용)
    admin_emails = [b.strip() for b in NOTIFY_BCC.split(",") if b.strip()]
    ok = False
    for ae in admin_emails:
        ok = _send(ae, subject, _base_tmpl(subject, body)) or ok
    return ok


def notify_subscription_expiry(
    email: str,
    name: str,
    plan_name: str,
    expires_at: str,
    remaining_days: int,
) -> bool:
    """구독(이용권) 만료 임박 알림 — 만료 30일 전부터 주 1회."""
    if not email:
        return False
    expire_date = expires_at[:10] if expires_at else "-"
    subject = f"[이루소] {plan_name} 이용권 만료 {remaining_days}일 전 안내"
    body = f"""
<p>안녕하세요, <strong>{name}</strong>님.</p>
<p>이용 중이신 <strong>{plan_name}</strong> 이용권이 <strong>{expire_date}</strong>에 만료됩니다.</p>
<div class="row">
  <span class="label">요금제</span><span class="val">{plan_name}</span>
  <span class="label">만료일</span><span class="val">{expire_date}</span>
  <span class="label">남은 기간</span><span class="val">{remaining_days}일</span>
</div>
<p>만료 후에는 무료 플랜 한도로 전환되며, 기존 추모 데이터는 보존됩니다. 연속 이용을 원하시면 아래에서 갱신해 주세요.</p>
<a href="{SITE_URL}/pricing" class="btn">요금제 갱신하기</a>
"""
    return _send(email, subject, _base_tmpl(subject, body))


def notify_anniversary_alert(
    email: str,
    name: str,
    title: str,
    body: str,
    room_id: int,
) -> bool:
    """기일·생신·명절 이메일 알림 (SMTP 설정 시)."""
    if not email:
        return False
    room_url = f"{SITE_URL}/memorial/{room_id}"
    subject = f"[이루소] {title}"
    html_body = f"""
<p>안녕하세요, <strong>{name}</strong>님.</p>
<p>{body}</p>
<a href="{room_url}" class="btn">추모관 바로가기</a>
"""
    return _send(email, subject, _base_tmpl(subject, html_body))
