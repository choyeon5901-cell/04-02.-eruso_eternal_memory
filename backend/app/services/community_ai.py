"""커뮤니티 의견 AI 분석 — 조치 권고 보고서.

키워드 가점 + 고정 문장 템플릿만으로 보고서를 채우지 않는다.
1) 이 글에서 사용자가 원하는 것 / 영향 모듈을 뽑고
2) OPENAI_API_KEY가 있으면 그 글 기준으로 보고서를 작성
3) 키가 없으면 규칙 기반이지만 원문을 인용한 조치안을 만든다.
상태(pending 등)는 이 모듈이 바꾸지 않는다. 권고만 적는다.
"""
from __future__ import annotations

import json
import logging
import os
import re
from typing import Any, Optional

logger = logging.getLogger("eruso.community_ai")

ALLOWED_CAT = {"feature_request", "bug_report", "ui_ux", "content", "pricing", "other"}
ALLOWED_PRI = {"urgent", "high", "medium", "low"}
ALLOWED_SENT = {"positive", "neutral", "negative"}

CAT_KO = {
    "feature_request": "기능 제안",
    "bug_report": "오류 신고",
    "ui_ux": "UI/UX",
    "content": "콘텐츠",
    "pricing": "요금/결제",
    "other": "기타",
}
PRI_KO = {"urgent": "긴급", "high": "높음", "medium": "중간", "low": "낮음"}
SENT_KO = {"positive": "긍정", "neutral": "중립", "negative": "부정"}

# 짧은 일반어("기능","필요","방")는 쓰지 않는다. 오탐이 보고서를 형식적으로 만든다.
MODULE_LEXICON = {
    "추모관": ["추모관", "추모방", "추모 공간", "영정", "고인 소개", "추모페이지"],
    "앨범·사진": ["앨범", "사진", "이미지", "영정사진", "갤러리", "업로드", "heic"],
    "영상·BGM": ["영상", "동영상", "bgm", "배경음악", "음성", "tts", "stt", "녹음"],
    "부고·조문": ["부고", "조문", "방명록", "조의", "헌화", "추모글", "qr"],
    "제사당": ["제사", "제사당", "차례", "제례", "제사방"],
    "봉안당": ["봉안", "납골", "함", "슬롯", "추모공원", "수목원"],
    "로그인·계정": ["로그인", "회원가입", "비밀번호", "인증", "카카오", "네이버 로그인"],
    "결제·요금": ["결제", "요금", "구독", "가격", "포인트", "환불", "유료", "무료"],
    "알림": ["알림", "푸시", "기일", "알림톡", "문자"],
    "홈페이지": ["홈페이지", "게시판", "상담", "문의"],
    "앱": ["앱", "어플리케이션", "모바일앱"],
}

BUG_PATTERNS = [
    r"안\s*보여", r"보이지\s*않", r"안\s*나옴", r"안\s*나와",
    r"표시\s*안", r"안\s*됨", r"안됨", r"안\s*돼", r"안돼",
    r"오류", r"버그", r"에러", r"실패", r"깨짐", r"누락",
    r"저장\s*안", r"업로드\s*안", r"재생\s*안", r"접속\s*불",
    r"로그인\s*불", r"크래시", r"튕김", r"먹통", r"하얀\s*화면",
    r"error", r"bug",
]
REQUEST_PATTERNS = [
    r"해\s*주", r"했으면", r"있었으면", r"원해요", r"원해",
    r"개선", r"추가해", r"넣어\s*주", r"지원해", r"도입",
    r"바꿔", r"변경해", r"늘려", r"줄여", r"쉽게", r"편하게",
    r"제안", r"요청", r"부탁",
]
COMPLAINT_PATTERNS = [r"불편", r"이상해", r"불만", r"짜증", r"실망", r"답답", r"헷갈", r"찾기\s*힘"]
PRAISE_PATTERNS = [r"감사", r"고마워", r"훌륭", r"최고", r"만족", r"편리해", r"좋아"]
URGENT_PATTERNS = [r"긴급", r"심각", r"데이터\s*손실", r"유출", r"결제\s*오류", r"환불", r"개인정보"]

BANNED_GENERIC = (
    "로드맵에 추가",
    "커뮤니티 투표",
    "UX 개선 스프린트",
    "적절한 팀에 전달",
    "현재 방향을 유지하면서",
    "브랜드 신뢰도에 도움",
)


def _norm(text: str) -> str:
    return re.sub(r"\s+", " ", (text or "").strip())


def _hits(text: str, patterns: list[str]) -> int:
    return sum(1 for p in patterns if re.search(p, text, re.I))


def _modules(blob: str) -> list[str]:
    found = []
    for name, kws in MODULE_LEXICON.items():
        if any(k.lower() in blob for k in kws):
            found.append(name)
    return found


def _intent(blob: str, user_cat: str) -> str:
    bug_n = _hits(blob, BUG_PATTERNS)
    req_n = _hits(blob, REQUEST_PATTERNS)
    cmp_n = _hits(blob, COMPLAINT_PATTERNS)
    prs_n = _hits(blob, PRAISE_PATTERNS)
    if user_cat == "bug_report" or bug_n:
        return "bug"
    if user_cat == "pricing" or any(k in blob for k in ["요금", "가격", "구독", "결제", "환불", "포인트"]):
        return "pricing"
    if user_cat in ("feature_request", "ui_ux") or req_n:
        return "request"
    if prs_n and not req_n and not bug_n and not cmp_n:
        return "praise"
    if cmp_n:
        return "complaint"
    return "other"


def _user_ask(title: str, body: str) -> str:
    """제목+본문에서 '무엇을 해 달라는지'를 한 줄로 뽑는다."""
    title = _norm(title)
    body = _norm(body)
    sentences = [s.strip() for s in re.split(r"[.!?。\n]+", f"{title}. {body}") if len(s.strip()) >= 6]
    scored = []
    for s in sentences:
        score = _hits(s, BUG_PATTERNS) * 3 + _hits(s, REQUEST_PATTERNS) * 2 + _hits(s, COMPLAINT_PATTERNS)
        if any(k in s for k in ["보여", "등록", "로그인", "결제", "사진", "영상", "알림"]):
            score += 1
        scored.append((score, s))
    scored.sort(key=lambda x: (-x[0], -len(x[1])))
    if scored and scored[0][0] > 0:
        ask = scored[0][1]
        return ask if len(ask) <= 160 else ask[:157] + "…"
    if title:
        return title[:160]
    return (body[:160] + ("…" if len(body) > 160 else "")) or "내용이 짧아 요구사항을 특정할 수 없습니다."


def _category(intent: str, user_cat: str, blob: str) -> str:
    if intent == "bug":
        return "bug_report"
    if intent == "pricing":
        return "pricing"
    ui_kw = ["화면", "디자인", "버튼", "레이아웃", "메뉴", "아이콘", "글자", "ui", "ux"]
    if intent == "request" and (user_cat == "ui_ux" or any(k in blob for k in ui_kw)):
        return "ui_ux"
    if intent == "request":
        return "feature_request"
    if any(k in blob for k in ["문구", "안내문", "도움말", "설명 부족"]):
        return "content"
    if user_cat in ALLOWED_CAT:
        return user_cat
    return "other"


def _priority(intent: str, blob: str, upvotes: int, modules: list[str]) -> str:
    if _hits(blob, URGENT_PATTERNS) or (intent == "bug" and any(m in modules for m in ("로그인·계정", "결제·요금"))):
        return "urgent"
    core = {"추모관", "앨범·사진", "부고·조문", "제사당", "로그인·계정", "결제·요금"}
    if intent == "bug" and (set(modules) & core or upvotes >= 5):
        return "high"
    if intent == "bug":
        return "high"
    if intent == "request" and set(modules) & core:
        return "medium"
    if intent in ("request", "pricing", "complaint"):
        return "medium"
    if intent == "praise":
        return "low"
    return "low" if upvotes < 3 else "medium"


def _sentiment(intent: str, blob: str) -> str:
    if intent in ("bug", "complaint") or _hits(blob, COMPLAINT_PATTERNS) + _hits(blob, BUG_PATTERNS) > _hits(blob, PRAISE_PATTERNS):
        return "negative"
    if intent == "praise" or _hits(blob, PRAISE_PATTERNS) > 0:
        return "positive"
    return "neutral"


def _score(priority: str, intent: str, upvotes: int, modules: list[str]) -> int:
    base = {"urgent": 72, "high": 58, "medium": 42, "low": 18}.get(priority, 18)
    n = base + min(20, upvotes * 4)
    if intent == "bug":
        n += 10
    if modules:
        n += 6
    if intent == "praise":
        n = min(n, 22)
    return int(max(8, min(95, n)))


def _next_steps(intent: str, modules: list[str], ask: str) -> list[str]:
    scope = " · ".join(modules) if modules else "해당 화면"
    if intent == "bug":
        return [
            f"작성 내용 기준으로 {scope}에서 같은 상황을 재현한다.",
            "재현되면 원인(권한·용량·공개설정·파일형식·캐시)을 기록하고 수정 이슈로 올린다.",
            "재현이 안 되면 작성자에게 사용 환경(웹/앱, 사진 형식, 추모관 공개여부)을 한 줄 확인한다.",
        ]
    if intent == "request":
        return [
            f"요청을 '{ask}' 기준으로 기존 기능에 있는지부터 확인한다.",
            "있으면 사용 방법을 안내하고, 없으면 최소 구현 범위(화면·권한·데이터)를 적는다.",
            "이번 스프린트에 넣을지, 유사 의견이 쌓이면 넣을지 담당자가 결정한다.",
        ]
    if intent == "pricing":
        return [
            "요금제·포인트 정책과 안내 문장이 맞는지 확인한다.",
            "오해면 안내 문구를 고치고, 정책 변경이면 담당자가 검토한다.",
        ]
    if intent == "praise":
        return [
            "실행 요청이 없으면 상태만 접수 유지하고, 좋은 표현은 안내 문구 참고용으로 둔다.",
        ]
    return [
        f"원문에서 실행 항목을 한 줄로 다시 적고, {scope} 담당자가 회신 여부를 정한다.",
    ]


def _risk(intent: str, modules: list[str]) -> str:
    scope = " · ".join(modules) if modules else "해당 기능"
    if intent == "bug":
        return f"{scope}가 계속 안 되면 같은 민원이 반복되고, 핵심 추모 동선(보기·올리기)에서 이탈합니다."
    if intent == "request":
        return "유사 요청이 쌓여도 기록이 안 남으면, 나중에 같은 말을 다시 듣게 됩니다."
    if intent == "pricing":
        return "요금 오해는 상담·환불 문의로 바로 이어집니다."
    if intent == "praise":
        return "방치 위험은 낮습니다. 실행 과제로 올리지 않아도 됩니다."
    return "요구가 모호하면 담당자가 추측으로 처리하게 됩니다. 한 줄 확인이 필요합니다."


def build_report(
    *,
    summary: str,
    ask: str,
    modules: list[str],
    category: str,
    priority: str,
    sentiment: str,
    score: int,
    tags: list[str],
    steps: list[str],
    risk: str,
    severity_why: str,
    source: str,
) -> str:
    step_lines = "\n".join(f"{i}. {s}" for i, s in enumerate(steps, 1))
    return (
        f"【한줄 결론】\n{summary}\n\n"
        f"【사용자가 원하는 것】\n{ask}\n\n"
        f"【영향 범위】\n{' · '.join(modules) if modules else '특정되지 않음 — 원문 기준 추정'}\n\n"
        f"【우선순위 근거】\n{severity_why} (권고: {PRI_KO.get(priority, priority)})\n\n"
        f"【바로 할 일】\n{step_lines}\n\n"
        f"【방치 시】\n{risk}\n\n"
        f"【분류】\n{CAT_KO.get(category, category)} · 감성 {SENT_KO.get(sentiment, sentiment)} · "
        f"점수 {score}/100 · 태그 {', '.join(tags) if tags else '없음'}\n\n"
        f"【분석 출처】\n{source}"
    )


def _fallback_summary(intent: str, ask: str, modules: list[str]) -> str:
    scope = " · ".join(modules) if modules else "서비스"
    if intent == "bug":
        return f"{scope}에서 동작이 막힌 사례입니다. 재현 후 수정 여부를 판단하세요."
    if intent == "request":
        return f"{scope}에 대한 구체 요청입니다. 기존 기능 여부를 먼저 확인하세요."
    if intent == "pricing":
        return "요금·결제 관련 의견입니다. 안내 오류인지 정책 변경인지 가릅니다."
    if intent == "praise":
        return "실행 과제가 없는 감사/칭찬입니다. 접수만 유지하면 됩니다."
    return f"요청이 한 줄로 정리됩니다: {ask}"


def _severity_why(intent: str, modules: list[str], priority: str) -> str:
    scope = " · ".join(modules) if modules else "해당 화면"
    if priority == "urgent":
        return f"{scope}의 로그인·결제·데이터 손실 신호라 즉시 확인이 필요합니다."
    if intent == "bug":
        return f"{scope}에서 사용자가 하려는 행동이 실제로 막혀 있습니다."
    if intent == "request":
        return "없는 기능을 달라는 제안입니다. 장애는 아니지만 사용 동선과 맞는지 봐야 합니다."
    if intent == "praise":
        return "실행 항목이 없어 우선순위를 낮게 둡니다."
    return "내용 확인 후 담당자가 우선순위를 확정하면 됩니다."


def _rule_analyze(title: str, body: str, user_cat: str, upvotes: int) -> dict[str, Any]:
    blob = f"{title} {body}".lower()
    modules = _modules(blob)
    intent = _intent(blob, user_cat)
    category = _category(intent, user_cat, blob)
    priority = _priority(intent, blob, upvotes, modules)
    sentiment = _sentiment(intent, blob)
    ask = _user_ask(title, body)
    tags = list(modules)
    if intent == "bug" and "오류" not in tags:
        tags.append("오류")
    if intent == "request" and "개선제안" not in tags:
        tags.append("개선제안")
    score = _score(priority, intent, upvotes, modules)
    steps = _next_steps(intent, modules, ask)
    risk = _risk(intent, modules)
    summary = _fallback_summary(intent, ask, modules)
    why = _severity_why(intent, modules, priority)
    report = build_report(
        summary=summary,
        ask=ask,
        modules=modules,
        category=category,
        priority=priority,
        sentiment=sentiment,
        score=score,
        tags=tags,
        steps=steps,
        risk=risk,
        severity_why=why,
        source="규칙 분석 (원문 기준). LLM 키가 없어 문장 생성 모델은 사용하지 않았습니다.",
    )
    return {
        "category": category,
        "priority": priority,
        "sentiment": sentiment,
        "summary": summary[:120],
        "tags": tags[:8],
        "score": float(score),
        "report": report,
        "ask": ask,
        "modules": modules,
        "intent": intent,
    }


def _strip_generic(text: str) -> str:
    out = text or ""
    for banned in BANNED_GENERIC:
        out = out.replace(banned, "")
    return _norm(out)


async def _llm_analyze(
    title: str,
    body: str,
    seed: dict[str, Any],
) -> Optional[dict[str, Any]]:
    api_key = (os.getenv("OPENAI_API_KEY") or "").strip()
    if not api_key or api_key.startswith("sk-proj-REPLACE") or len(api_key) < 20:
        return None
    try:
        from openai import OpenAI
    except Exception:
        return None

    prompt = (
        "당신은 이루소(디지털 추모관·부고·제사당·봉안당) 운영 담당자의 분석 보조입니다.\n"
        "이 의견 한 건만 읽고 JSON만 반환하세요. 마크다운 금지.\n"
        "제품 범위: 추모관(영정·소개·갤러리·방명록·BGM), 부고/조문, 온라인 제사당, "
        "봉안당 슬롯, 요금/포인트, 앱, 홈페이지 게시판.\n"
        "스키마:\n"
        "{"
        '"category":"feature_request|bug_report|ui_ux|content|pricing|other",'
        '"priority":"urgent|high|medium|low",'
        '"sentiment":"positive|neutral|negative",'
        '"score":0,'
        '"tags":["모듈 또는 주제"],'
        '"summary":"관리자가 3초 만에 이해할 한 줄. 원문 복붙 금지",'
        '"user_ask":"사용자가 실제로 원하는 것 한 줄",'
        '"affected_module":"추모관|앨범·사진|영상·BGM|부고·조문|제사당|봉안당|로그인·계정|결제·요금|알림|홈페이지|앱",'
        '"severity_why":"이 글에서 왜 이 우선순위인지",'
        '"actions":["바로 할 일 1","2","3"],'
        '"risk_if_ignored":"방치하면 생기는 일",'
        '"report":"아래 형식을 그대로 채운 완성 보고서"'
        "}\n"
        "report 형식:\n"
        "【한줄 결론】\\n...\\n\\n【사용자가 원하는 것】\\n...\\n\\n【영향 범위】\\n...\\n\\n"
        "【우선순위 근거】\\n...\\n\\n【바로 할 일】\\n1. ...\\n2. ...\\n\\n【방치 시】\\n...\\n\\n【분류】\\n...\n"
        "금지: '로드맵에 추가하세요', 'UX 스프린트에 포함', '적절한 팀에 전달', "
        "'현재 방향을 유지', 제목 단순 반복, 의견에 없는 기능 단정.\n"
        "actions는 이 글을 처리하는 담당자가 오늘 할 수 있는 구체 행동이어야 합니다.\n"
        f"규칙 추정: category={seed.get('category')}, priority={seed.get('priority')}, "
        f"modules={seed.get('modules')}, ask={seed.get('ask')}\n"
        f"제목: {title}\n"
        f"내용: {body}"
    )
    try:
        client = OpenAI(api_key=api_key)
        model = os.getenv("OPENAI_COMMUNITY_MODEL", "gpt-4o-mini")
        resp = client.chat.completions.create(
            model=model,
            messages=[
                {"role": "system", "content": "Return valid JSON only. Korean report body."},
                {"role": "user", "content": prompt},
            ],
            temperature=0.35,
            max_tokens=900,
        )
        text = (resp.choices[0].message.content or "").strip()
        match = re.search(r"\{[\s\S]*\}", text)
        if not match:
            return None
        data = json.loads(match.group(0))
    except Exception as exc:
        logger.warning("community LLM analyze failed: %s", exc)
        return None

    if data.get("category") not in ALLOWED_CAT:
        data["category"] = seed.get("category")
    if data.get("priority") not in ALLOWED_PRI:
        data["priority"] = seed.get("priority")
    if data.get("sentiment") not in ALLOWED_SENT:
        data["sentiment"] = seed.get("sentiment")
    try:
        data["score"] = int(max(8, min(95, int(data.get("score") or seed.get("score") or 40))))
    except Exception:
        data["score"] = int(seed.get("score") or 40)

    tags = data.get("tags") if isinstance(data.get("tags"), list) else []
    tags = [str(t).strip() for t in tags if str(t).strip()][:8]
    if not tags:
        tags = list(seed.get("tags") or [])

    ask = _strip_generic(str(data.get("user_ask") or seed.get("ask") or ""))
    summary = _strip_generic(str(data.get("summary") or seed.get("summary") or ""))
    module = str(data.get("affected_module") or "").strip()
    modules = [module] if module else list(seed.get("modules") or [])
    why = _strip_generic(str(data.get("severity_why") or ""))
    risk = _strip_generic(str(data.get("risk_if_ignored") or ""))
    actions = data.get("actions") if isinstance(data.get("actions"), list) else []
    actions = [_strip_generic(str(a)) for a in actions if _strip_generic(str(a))]
    if not actions:
        actions = _next_steps(seed.get("intent") or "other", modules, ask)

    report = str(data.get("report") or "").strip()
    if (not report) or any(b in report for b in BANNED_GENERIC) or "【한줄 결론】" not in report:
        report = build_report(
            summary=summary,
            ask=ask,
            modules=modules,
            category=data["category"],
            priority=data["priority"],
            sentiment=data["sentiment"],
            score=data["score"],
            tags=tags,
            steps=actions,
            risk=risk or _risk(seed.get("intent") or "other", modules),
            severity_why=why or _severity_why(seed.get("intent") or "other", modules, data["priority"]),
            source="LLM 분석 (이 글 내용 기준)",
        )
    else:
        if "【분석 출처】" not in report:
            report += "\n\n【분석 출처】\nLLM 분석 (이 글 내용 기준)"

    return {
        "category": data["category"],
        "priority": data["priority"],
        "sentiment": data["sentiment"],
        "summary": summary[:120],
        "tags": tags,
        "score": float(data["score"]),
        "report": report,
        "ask": ask,
        "modules": modules,
    }


async def analyze_feedback(fb: Any) -> dict[str, Any]:
    title = _norm(getattr(fb, "title", "") or "")
    body = _norm(getattr(fb, "content", "") or "")
    raw_cat = getattr(fb, "category", "other")
    user_cat = raw_cat.value if hasattr(raw_cat, "value") else str(raw_cat or "other")
    upvotes = int(getattr(fb, "upvotes", 0) or 0)

    seed = _rule_analyze(title, body, user_cat, upvotes)
    llm = await _llm_analyze(title, body, seed)
    if not llm:
        return seed
    return llm
