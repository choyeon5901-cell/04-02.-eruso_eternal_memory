# app/services/funeral_notice_parse.py
"""카톡·문자 부고 문구 → 구조화 필드 추출 (규칙 기반 필터링)"""
from __future__ import annotations

import re
from typing import Any


_DEFAULT_MESSAGE = "일일이 한분한분 연락드리지 못함에 널리 혜량해 주시길 바랍니다."

_RELATION_WORDS = (
    "장남", "차남", "삼남", "사남", "장녀", "차녀", "삼녀",
    "아들", "딸", "배우자", "부인", "남편", "손자", "손녀",
    "며느리", "사위", "형", "동생", "누나", "언니", "조카",
    "장례위원장",
)


def _clean_line(s: str) -> str:
    return re.sub(r"\s+", " ", (s or "").strip())


def _normalize_date(raw: str | None) -> str | None:
    if not raw:
        return None
    t = raw.strip()
    m = re.search(r"(\d{4})\s*[.\-/년]\s*(\d{1,2})\s*[.\-/월]\s*(\d{1,2})", t)
    if m:
        return f"{m.group(1)}-{int(m.group(2)):02d}-{int(m.group(3)):02d}"
    digits = re.sub(r"\D", "", t)
    if len(digits) == 8:
        return f"{digits[:4]}-{digits[4:6]}-{digits[6:8]}"
    return None


def _labeled_value(text: str, labels: tuple[str, ...]) -> str | None:
    for label in labels:
        pat = (
            rf"(?:^|\n)\s*{re.escape(label)}\s*[:：]?\s*(.+?)"
            rf"(?=\n(?:빈소|발인|장지|주소|전화|연락|상주|계좌|부의|예금|■)|$)"
        )
        m = re.search(pat, text, re.IGNORECASE | re.DOTALL)
        if m:
            val = _clean_line(m.group(1).split("\n")[0])
            if val:
                return val
    return None


def _extract_deceased_name(text: str) -> str | None:
    patterns = [
        r"■\s*故\s*([가-힣]{2,8}?)(?:님)?\s*부고\s*■",
        r"故\s*([가-힣]{2,8}?)(?:님)?께서",
        r"고\s*([가-힣]{2,8}?)(?:님)?께서",
        r"고인\s*[:：]?\s*([가-힣]{2,8})",
        r"([가-힣]{2,8}?)(?:님)?께서\s*별세",
    ]
    for pat in patterns:
        m = re.search(pat, text)
        if m:
            return m.group(1).strip().rstrip("님")
    return None


def _extract_age_text(text: str) -> str | None:
    m = re.search(r"(향년\s*\d{1,3}\s*세)", text)
    if m:
        return _clean_line(m.group(1))
    rem = re.search(r"향년\s*(\d{1,3})", text)
    if rem:
        return f"향년 {rem.group(1)}세"
    return None


def _split_hall_parlor(raw: str | None) -> tuple[str | None, str | None]:
    if not raw:
        return None, None
    t = _clean_line(raw)
    # 장례식장 우선 (병원만 먼저 잡히지 않도록)
    m = re.match(
        r"^(.+?장례식장)\s+(.+)$",
        t,
    )
    if m:
        return m.group(1).strip(), m.group(2).strip()
    m = re.match(
        r"^(.+?(?:추모공원|교회|성당|사찰))\s+(.+)$",
        t,
    )
    if m:
        return m.group(1).strip(), m.group(2).strip()
    m2 = re.match(r"^(.+?)\s+((?:특실|VIP|vip)?\s*\d*\s*호실?|특실)$", t)
    if m2:
        return m2.group(1).strip(), m2.group(2).strip()
    return t, None


def _parse_mourner_line(line: str) -> dict[str, Any] | None:
    t = _clean_line(line)
    if not t or t in ("상주", "상주 명단"):
        return None
    if re.match(r"^https?://", t, re.I):
        return None

    bank = None
    account = None
    holder = None

    acc_m = re.search(
        r"((?:국민|신한|우리|하나|농협|기업|카카오|카카오뱅크|토스|SC|씨티|부산|대구|광주|전북|경남|우체국|새마을|신협|수협)[^\d\n]{0,12})"
        r"[\s:：]*([0-9][0-9\-]{7,20})",
        t,
    )
    if acc_m:
        bank = _clean_line(acc_m.group(1))
        account = acc_m.group(2).strip()
        t = (t[: acc_m.start()] + t[acc_m.end() :]).strip(" -·|/()")

    hold_m = re.search(r"예금주\s*[:：]?\s*([가-힣]{2,10})", t)
    if hold_m:
        holder = hold_m.group(1)
        t = (t[: hold_m.start()] + t[hold_m.end() :]).strip(" -·|/()")

    relation = None
    name = None
    for rel in _RELATION_WORDS:
        if t.startswith(rel):
            relation = rel
            rest = t[len(rel) :].strip(" :：·/-")
            nm = re.match(r"([가-힣]{2,10})", rest)
            if nm:
                name = nm.group(1)
            break
    if not name:
        m = re.match(r"([가-힣]{2,10})\s*[\(（]\s*([^\)）]+)\s*[\)）]", t)
        if m:
            name, relation = m.group(1), _clean_line(m.group(2))
        else:
            m2 = re.match(r"([가-힣]{2,10})$", t)
            if m2 and not bank:
                name = m2.group(1)

    if not name and not account:
        return None
    return {
        "name": name or (holder or ""),
        "relation": relation,
        "bank_name": bank,
        "account_number": account,
        "account_holder": holder or name,
    }


def _extract_mourners(text: str) -> list[dict[str, Any]]:
    mourners: list[dict[str, Any]] = []
    seen: set[str] = set()

    block_m = re.search(
        r"(?:^|\n)\s*상주\s*[:：]?\s*\n?([\s\S]+?)(?=\n\s*(?:연락|빈소|발인|장지|주소|전화|■)|$)",
        text,
    )
    candidates: list[str] = []
    if block_m:
        candidates.extend(block_m.group(1).splitlines())

    for rel in _RELATION_WORDS:
        for m in re.finditer(rf"(?:^|\n)\s*{rel}\s*[:：]?\s*([^\n]+)", text):
            candidates.append(f"{rel} {m.group(1).strip()}")

    for m in re.finditer(
        r"(?:^|\n)\s*(?:계좌|부의금)?\s*[:：]?\s*([^\n]*(?:국민|신한|우리|하나|농협|기업|카카오)[^\n]+)",
        text,
    ):
        candidates.append(m.group(1))

    for line in candidates:
        parsed = _parse_mourner_line(line)
        if not parsed or not (parsed.get("name") or parsed.get("account_number")):
            continue
        key = f"{parsed.get('relation')}|{parsed.get('name')}|{parsed.get('account_number')}"
        if key in seen:
            continue
        seen.add(key)
        mourners.append(parsed)

    return mourners


def _extract_contact(text: str) -> tuple[str | None, str | None]:
    m = re.search(
        r"(?:연락|문의|연락처)\s*[:：]?\s*([가-힣]{2,10})?\s*[·\-]?\s*"
        r"((?:01[016789]|0\d{1,2})[-\s]?\d{3,4}[-\s]?\d{4})",
        text,
    )
    if m:
        return (m.group(1) or None), re.sub(r"\s+", "", m.group(2))
    phone = re.search(r"((?:01[016789]|0\d{1,2})[-\s]?\d{3,4}[-\s]?\d{4})", text)
    if phone:
        return None, re.sub(r"\s+", "", phone.group(1))
    return None, None


def parse_funeral_notice_text(raw: str) -> dict[str, Any]:
    """구조화 필드 + confidence. DB 저장 없음."""
    text = (raw or "").replace("\r\n", "\n").replace("\r", "\n").strip()
    text_no_url = re.sub(r"https?://\S+", "", text)

    deceased = _extract_deceased_name(text_no_url)
    age_text = _extract_age_text(text_no_url)
    death_date = _normalize_date(
        _labeled_value(text_no_url, ("별세", "별세일", "작고", "작고일", "임종"))
    )
    birth_date = _normalize_date(_labeled_value(text_no_url, ("생년월일", "출생", "생일")))

    parlor_raw = _labeled_value(text_no_url, ("빈소", "장례식장", "빈소 위치"))
    hall_name, parlor_info = _split_hall_parlor(parlor_raw)
    if not hall_name:
        hall_only = _labeled_value(text_no_url, ("장례식장명",))
        if hall_only:
            hall_name = hall_only

    funeral_datetime = _labeled_value(text_no_url, ("발인", "발인일시", "발인 일시", "영결"))
    burial_info = _labeled_value(text_no_url, ("장지", "안장", "화장장"))
    address = _labeled_value(text_no_url, ("주소", "장례식장 주소", "위치"))
    phone = _labeled_value(text_no_url, ("전화", "장례식장 전화", "대표전화"))
    death_place = _labeled_value(text_no_url, ("임종장소", "별세장소", "작고장소"))

    notice_message = None
    if "혜량" in text_no_url or "일일이" in text_no_url:
        for line in text_no_url.splitlines():
            if "혜량" in line or "일일이" in line:
                notice_message = _clean_line(line)
                break
    if not notice_message:
        notice_message = _DEFAULT_MESSAGE

    mourners = _extract_mourners(text_no_url)
    contact_name, contact_phone = _extract_contact(text_no_url)

    fields = {
        "deceased_name": deceased,
        "birth_date": birth_date,
        "age_text": age_text,
        "death_date": death_date,
        "death_place": death_place,
        "funeral_hall_name": hall_name,
        "funeral_hall_address": address,
        "funeral_hall_phone": phone,
        "parlor_info": parlor_info,
        "funeral_datetime": funeral_datetime,
        "burial_info": burial_info,
        "notice_message": notice_message,
        "contact_name": contact_name,
        "contact_phone": contact_phone,
        "mourners": mourners,
        "chief_mourners": "\n".join(
            " ".join(x for x in [m.get("relation"), m.get("name")] if x).strip()
            for m in mourners
            if m.get("name")
        )
        or None,
    }

    filled = sum(1 for k, v in fields.items() if k != "mourners" and v)
    filled += 1 if mourners else 0
    confidence = (
        "high"
        if deceased and (hall_name or funeral_datetime)
        else ("medium" if deceased else "low")
    )

    return {
        "fields": fields,
        "confidence": confidence,
        "filled_count": filled,
        "warnings": (
            []
            if deceased
            else ["고인 성함을 문장에서 찾지 못했습니다. 직접 확인·수정하세요."]
        ),
        "source_preview": text[:400],
    }
