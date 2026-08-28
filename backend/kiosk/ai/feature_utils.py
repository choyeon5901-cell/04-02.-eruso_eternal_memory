# -*- coding: utf-8 -*-
"""Feature utilities for Korean intent + entity candidate ranking."""
import re
from difflib import SequenceMatcher

CHO = ["ㄱ","ㄲ","ㄴ","ㄷ","ㄸ","ㄹ","ㅁ","ㅂ","ㅃ","ㅅ","ㅆ","ㅇ","ㅈ","ㅉ","ㅊ","ㅋ","ㅌ","ㅍ","ㅎ"]
JUNG = ["ㅏ","ㅐ","ㅑ","ㅒ","ㅓ","ㅔ","ㅕ","ㅖ","ㅗ","ㅘ","ㅙ","ㅚ","ㅛ","ㅜ","ㅝ","ㅞ","ㅟ","ㅠ","ㅡ","ㅢ","ㅣ"]
JONG = ["","ㄱ","ㄲ","ㄳ","ㄴ","ㄵ","ㄶ","ㄷ","ㄹ","ㄺ","ㄻ","ㄼ","ㄽ","ㄾ","ㄿ","ㅀ","ㅁ","ㅂ","ㅄ","ㅅ","ㅆ","ㅇ","ㅈ","ㅊ","ㅋ","ㅌ","ㅍ","ㅎ"]

DOMAIN_TERMS = [
    "봉안함", "봉안당", "납골당", "납골함", "안치함", "유골함", "위패",
    "위치", "찾아", "어디", "안내", "기일", "제삿날", "제사날", "추모관",
    "화장실", "주차", "엘리베이터", "직원", "도움", "호출",
]
LOCATION_TERMS = ["봉안", "납골", "안치", "위패", "유골", "위치", "찾아", "어디", "안내"]
ANNIVERSARY_TERMS = ["기일", "제삿날", "제사날", "기제사", "제사", "음력", "양력"]
FACILITY_TERMS = ["화장실", "주차", "엘리베이터", "입구", "운영", "시설"]
STAFF_TERMS = ["직원", "도움", "호출", "관리자", "상담"]

NAME_BLACKLIST = set(DOMAIN_TERMS + [
    "공안", "공원", "단체", "분야", "증자", "사자", "사자죠", "차다죠", "찾자죠",
    "안내", "확인", "검색", "말씀", "고인", "성함",
])

COMMON_MISHEAR = [
    ("공안당", "봉안당"), ("공안단", "봉안당"), ("공원당", "봉안당"),
    ("공원단체", "봉안당"), ("공원 단체", "봉안당"), ("봉안장", "봉안당"),
    ("차다죠", "찾아줘"), ("찾다죠", "찾아줘"), ("사자죠", "찾아줘"),
    ("찾자죠", "찾아줘"), ("찾으래요", "찾아줘"), ("전투 래요", "찾아줘"),
    ("이 일", "기일"), ("제사날", "제삿날"),
]

def normalize_text(text):
    text = str(text or "").strip()
    for a, b in COMMON_MISHEAR:
        text = text.replace(a, b)
    text = re.sub(r"\s+", " ", text)
    return text

def only_korean(text):
    return re.sub(r"[^가-힣]", "", str(text or ""))

def decompose_char(ch):
    code = ord(ch) - 0xAC00
    if code < 0 or code > 11171:
        return (ch, "", "")
    cho = code // 588
    jung = (code % 588) // 28
    jong = code % 28
    return (CHO[cho], JUNG[jung], JONG[jong])

def jamo_string(text):
    out = []
    for ch in only_korean(text):
        out.extend([x for x in decompose_char(ch) if x])
    return "".join(out)

def initial_string(text):
    return "".join(decompose_char(ch)[0] for ch in only_korean(text))

def ratio(a, b):
    a = str(a or "")
    b = str(b or "")
    if not a or not b:
        return 0.0
    return SequenceMatcher(None, a, b).ratio()

def contains_any(text, terms):
    text = str(text or "")
    return 1.0 if any(t in text for t in terms) else 0.0

def intent_keyword_scores(text):
    text = normalize_text(text)
    return {
        "location_query": sum(1 for t in LOCATION_TERMS if t in text),
        "anniversary": sum(1 for t in ANNIVERSARY_TERMS if t in text),
        "facility_info": sum(1 for t in FACILITY_TERMS if t in text),
        "staff_call": sum(1 for t in STAFF_TERMS if t in text),
    }

def heuristic_intent(text, intent_hint=None):
    if intent_hint:
        return intent_hint
    scores = intent_keyword_scores(text)
    best = max(scores.items(), key=lambda x: x[1])
    if best[1] <= 0:
        return "unknown"
    return best[0]

def extract_possible_name(text):
    text = normalize_text(text)
    patterns = [
        r"([가-힣]{2,4})(?:님|씨)",
        r"([가-힣]{2,4})\s*(?:봉안함|봉안당|납골당|유골함|위패|안치함|기일|제삿날)",
        r"([가-힣]{2,4})\s*(?:봉안|납골|찾아|어디)",
    ]
    for p in patterns:
        m = re.search(p, text)
        if m:
            cand = only_korean(m.group(1))
            if cand and cand not in NAME_BLACKLIST:
                return cand
    tokens = [only_korean(t) for t in re.split(r"\s+", text)]
    for t in tokens:
        if 2 <= len(t) <= 4 and t not in NAME_BLACKLIST:
            return t
    return ""

def pair_features(asr_text, candidate_name, confidence=1.0, intent_hint=None):
    asr = normalize_text(asr_text)
    cand = only_korean(candidate_name)
    name_part = extract_possible_name(asr)
    ko = only_korean(asr)
    j_asr, j_cand = jamo_string(name_part or ko), jamo_string(cand)
    init_asr, init_cand = initial_string(name_part or ko), initial_string(cand)
    scores = intent_keyword_scores(asr)
    return [
        float(confidence or 0),
        ratio(name_part, cand),
        ratio(ko, cand),
        ratio(j_asr, j_cand),
        ratio(init_asr, init_cand),
        1.0 if cand and cand in ko else 0.0,
        1.0 if name_part and name_part[:1] == cand[:1] else 0.0,
        1.0 if name_part and name_part[-1:] == cand[-1:] else 0.0,
        abs(len(name_part) - len(cand)) if name_part else len(cand),
        scores["location_query"], scores["anniversary"], scores["facility_info"], scores["staff_call"],
        contains_any(asr, DOMAIN_TERMS),
        1.0 if intent_hint else 0.0,
    ]

FEATURE_NAMES = [
    "confidence", "name_ratio", "sentence_ratio", "jamo_ratio", "initial_ratio",
    "candidate_in_text", "same_first", "same_last", "length_gap",
    "location_kw", "anniversary_kw", "facility_kw", "staff_kw", "domain_kw", "has_intent_hint",
]
