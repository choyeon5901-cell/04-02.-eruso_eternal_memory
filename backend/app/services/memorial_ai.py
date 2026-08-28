"""memorial_ai.py — ERUSO 디지털 추모 서비스 AI 서비스 레이어

OpenAI API 키가 있으면 GPT-4o-mini로 실제 생성하고,
없거나 오류 시 Mock 데이터로 폴백합니다.
"""
import os
import re
import logging
from dataclasses import dataclass, field
from typing import Any

logger = logging.getLogger("eruso.memorial_ai")

# OpenAI 클라이언트 초기화 (키 없으면 None)
# .env 명시적 로드 (uvicorn이 환경변수를 상속하지 않는 경우 대비)
try:
    from dotenv import load_dotenv as _load_dotenv
    import pathlib as _pathlib
    _env_path = _pathlib.Path(__file__).parent.parent.parent / ".env"
    if _env_path.exists():
        _load_dotenv(str(_env_path), override=False)
except Exception:
    pass

# OpenAI 클라이언트 초기화 (키 없으면 None → Mock 모드)
_openai_client = None
try:
    from openai import OpenAI as _OpenAI
    _api_key = os.getenv("OPENAI_API_KEY", "").strip()
    if _api_key and not _api_key.startswith("sk-proj-REPLACE") and len(_api_key) > 20:
        _openai_client = _OpenAI(api_key=_api_key)
        logger.info("OpenAI client initialized (key: %s...)", _api_key[:20])
    else:
        logger.warning("OPENAI_API_KEY not set or placeholder — running in mock mode")
except ImportError:
    logger.warning("openai package not installed — running in mock mode")

# ── 감정 분류 키워드 ──────────────────────────────────────────────────────────
EMOTION_KEYWORDS = {
    "그리움":   ["그리워", "보고싶", "보고 싶", "그립", "missing"],
    "감사":     ["감사", "고마워", "고맙", "덕분에", "thanks"],
    "사랑":     ["사랑", "love", "아끼", "소중"],
    "존경":     ["존경", "자랑스", "위대", "훌륭"],
    "평화":     ["평화", "안식", "편히", "행복했", "행복해"],
}

# ── 관련 키워드 사전 ─────────────────────────────────────────────────────────
RELATED_KEYWORDS: dict[str, list[str]] = {
    "가족":     ["가족", "사랑", "함께", "추억", "고마워요", "그리워요", "감사합니다", "보고 싶습니다"],
    "부모님":   ["부모님", "엄마", "아빠", "어머니", "아버지", "가르침", "감사합니다", "그립습니다"],
    "할아버지": ["할아버지", "어르신", "배려", "지혜", "소중한 추억", "그리워요", "사랑해요", "보고 싶습니다"],
    "할머니":   ["할머니", "어르신", "소중한 분", "지혜", "사랑", "웃음", "기억합니다", "감사합니다"],
    "여행":     ["여행", "바다", "그리워", "함께", "추억", "행복", "그리운 시간", "기억합니다"],
    "사랑":     ["사랑합니다", "감사합니다", "기억합니다", "보고 싶습니다", "가족", "웃음", "여행", "함께"],
}

# ── 국립 추모 시설 데이터 ────────────────────────────────────────────────────
MEMORIAL_PLACES = [
    {
        "name": "국립서울현충원",
        "category": "국가 보훈",
        "address": "서울특별시 동작구 현충로 210",
        "phone": "02-813-9625",
        "homepage": "https://www.snmb.mil.kr",
        "keywords": ["현충원", "서울", "국가", "보훈", "안장"],
        "lat": 37.5003, "lng": 126.9773,
    },
    {
        "name": "국립대전현충원",
        "category": "국가 보훈",
        "address": "대전광역시 유성구 현충원로 251",
        "phone": "042-718-7114",
        "homepage": "https://www.dnc.go.kr",
        "keywords": ["현충원", "대전", "국가", "보훈", "안장"],
        "lat": 36.3384, "lng": 127.3547,
    },
    {
        "name": "서울시립승화원",
        "category": "화장/납골",
        "address": "서울특별시 도봉구 해등로 207",
        "phone": "02-3498-2581",
        "homepage": "https://www.sisul.or.kr",
        "keywords": ["납골당", "서울", "화장", "추모"],
        "lat": 37.6681, "lng": 127.0533,
    },
    {
        "name": "용인공원",
        "category": "사설 묘지",
        "address": "경기도 용인시 처인구 원삼면",
        "phone": "031-334-3484",
        "homepage": "https://www.yongin-park.com",
        "keywords": ["납골당", "용인", "추모", "공원"],
        "lat": 37.2800, "lng": 127.3000,
    },
    {
        "name": "국립호국원",
        "category": "국가 보훈",
        "address": "충청북도 음성군 원남면 보룡길 30",
        "phone": "043-880-3000",
        "homepage": "https://www.mpva.go.kr",
        "keywords": ["호국원", "충청", "국가", "보훈"],
        "lat": 36.8876, "lng": 127.6520,
    },
]


# ── ElderVoice STT ────────────────────────────────────────────────────────────
@dataclass
class ElderVoiceResult:
    audio_filename: str | None = None
    transcript: str = ""
    normalized_text: str = ""
    confidence: float = 0.0
    accessibility_notes: list[str] = field(default_factory=list)


def normalize_elder_speech(text: str) -> str:
    """고령자 발화 패턴 정규화 (느린 발화, 반복, 방언 보정)"""
    if not text:
        return text
    # 반복 제거
    text = re.sub(r'(.{2,})\1+', r'\1', text)
    # 어미 정규화
    replacements = [
        (r'요[\s]*요', '요'), (r'이에요[\s]*요', '이에요'),
        (r'(\w)야야', r'\1야'),
    ]
    for pattern, repl in replacements:
        text = re.sub(pattern, repl, text)
    return text.strip()


def transcribe_elder_voice(transcript_hint: str = "", speech_rate: str = "slow") -> ElderVoiceResult:
    """
    고령층/힌트 텍스트 정규화 (레거시).

    실 오디오 STT는 app.services.guestbook_stt.transcribe_guestbook_audio 를 사용하세요.
    (assistive /voice-recognition, guestbook /guestbook/voice 에서 연동)
    """
    mock_transcripts = [
        "오늘 날씨가 참 좋네요. 가족들이 다 모였으면 좋겠어요.",
        "그 사람이 참 보고 싶습니다. 언제나 웃으면서 반겨주었는데...",
        "고마워요. 정말 고마워요. 이렇게 기억해줘서.",
    ]

    hint = transcript_hint.strip()
    if hint:
        normalized = normalize_elder_speech(hint)
    else:
        import random
        normalized = random.choice(mock_transcripts)

    return ElderVoiceResult(
        audio_filename=None,
        transcript=hint or "",
        normalized_text=normalized,
        confidence=0.86 if not hint else 0.92,
        accessibility_notes=[
            "큰 버튼과 짧은 안내 문구를 우선 표시합니다.",
            "천천히 말해도 정확하게 인식되도록 처리합니다.",
            "긴 침묵이 감지되면 다시 말씀해 주세요 안내를 표시합니다.",
        ],
    )


# ── NLP 분석 ─────────────────────────────────────────────────────────────────
def _detect_emotion(text: str) -> str:
    text_lower = text.lower()
    for emotion, keywords in EMOTION_KEYWORDS.items():
        if any(k in text_lower for k in keywords):
            return emotion
    return "그리움"


def analyze_memorial_text(text: str) -> dict:
    """추모 텍스트 감정/키워드 분석 (Mock NLP)."""
    if not text.strip():
        return {
            "emotion": "그리움",
            "keywords": ["사랑합니다", "감사합니다", "기억합니다"],
            "places": [],
            "summary": "텍스트를 입력하면 맞춤형 추모 문구를 생성해드립니다.",
        }

    emotion = _detect_emotion(text)
    words = re.findall(r'[가-힣]{2,}', text)
    keywords: list[str] = []
    for word in words:
        if word not in keywords:
            keywords.append(word)
        if len(keywords) == 8:
            break

    places = [p["name"] for p in MEMORIAL_PLACES if any(k in text for k in p["keywords"])]

    return {
        "emotion": emotion,
        "keywords": keywords,
        "places": places,
        "summary": build_memory_summary(text, emotion, keywords),
    }


def build_memory_summary(text: str, emotion: str, keywords: list[str]) -> str:
    if not text.strip():
        return "추모글을 입력하면 맞춤형 요약을 생성해드립니다."
    keyword_text = ", ".join(keywords[:4]) if keywords else "소중한 기억"
    return f"{emotion}의 마음이 가득 담긴 기록입니다. 핵심 기억: {keyword_text}입니다."


# ── 관련 키워드 제안 ─────────────────────────────────────────────────────────
def suggest_related_keywords(seed: str, limit: int = 8) -> list[str]:
    source = seed or ""
    matched: list[str] = []
    for key, suggestions in RELATED_KEYWORDS.items():
        if key in source:
            matched.extend(suggestions)
    if not matched:
        matched = ["사랑합니다", "감사합니다", "기억합니다", "보고 싶습니다",
                   "가족", "웃음", "여행", "함께"]
    # 중복 제거
    seen: set[str] = set()
    result: list[str] = []
    for k in matched:
        if k not in seen:
            seen.add(k)
            result.append(k)
        if len(result) == limit:
            break
    return result


# ── 장소 검색 ────────────────────────────────────────────────────────────────
def search_memorial_places(keyword: str = "", category: str = "all") -> list[dict]:
    """국립 추모 시설 검색 (내장 DB + 공공 API 확장 예정)."""
    results = MEMORIAL_PLACES
    if keyword:
        kw = keyword.lower()
        results = [
            p for p in results
            if kw in p["name"].lower()
            or kw in p["address"].lower()
            or any(kw in k for k in p["keywords"])
        ]
    if category != "all":
        results = [p for p in results if category in p.get("category", "")]
    return results


# ── 위치 안내 ────────────────────────────────────────────────────────────────
def build_location_guidance(
    place_name: str,
    address: str = "",
    transport_mode: str = "public",
) -> dict:
    """장소 이동 안내 생성."""
    transport_info = {
        "public": {
            "mode": "대중교통",
            "description": f"{place_name} 인근 지하철역 또는 버스 정류장을 이용하세요.",
            "tip": "고령자를 위한 저상버스 노선을 확인하세요.",
        },
        "car": {
            "mode": "자가용",
            "description": f"{place_name} 주차장을 이용하세요. 장애인/노인 우선 주차 구역이 있습니다.",
            "tip": "내비게이션에 '국립서울현충원' 입력 시 정확히 안내됩니다.",
        },
        "taxi": {
            "mode": "택시",
            "description": f"택시 호출 앱에서 '{place_name}' 검색 후 예약하세요.",
            "tip": "고령자 할인 택시 서비스를 확인해보세요.",
        },
    }.get(transport_mode, {"mode": transport_mode, "description": address, "tip": ""})

    return {
        "place_name": place_name,
        "address": address or "주소 정보 없음",
        "transport": transport_info,
        "accessibility": {
            "wheelchair": True,
            "elderly_support": True,
            "rest_areas": True,
        },
        "operating_hours": "09:00 ~ 18:00 (연중무휴)",
        "note": "방문 전 사전 예약을 권장드립니다.",
    }


# ── AI 추모 콘텐츠 생성 ───────────────────────────────────────────────────────
def generate_memorial_content(
    room_id: int | None = None,
    room_title: str = "",
    memories: str = "",
    concept: str = "",
    tone: str = "warm",
    content_type: str = "message",
    keywords: list[str] | None = None,
    content_types: list[str] | None = None,
) -> dict:
    """AI 추모 콘텐츠 생성 (OpenAI GPT-4o-mini 실제 호출, 키 없으면 Mock)."""
    kw = keywords or suggest_related_keywords(memories or concept or room_title)[:5]
    kw_text = ", ".join(kw)

    concept_clean  = concept.strip() or tone or "따뜻하고 감성적인"
    memories_clean = memories.strip() or "함께한 소중한 기억들"
    title_text     = room_title.strip() or "추모관"

    # Mock 기본값
    mock_poem = (
        f"봄날이 찾아와도 그리움은 깊어지고, {kw_text},\n"
        f"세월이 지나도 마음속에 남아 영원히 함께합니다.\n"
        f"그분의 따뜻한 손길이 우리 곁에 머뭅니다."
    )
    mock_tribute = (
        f"{concept_clean} 마음으로, {memories_clean}을(를) 기억합니다. "
        f"고인께서 남기신 사랑과 기억이 우리 마음속에 영원히 살아 숨쉬고 있습니다."
    )

    # OpenAI 실제 생성 시도
    ai_poem    = None
    ai_tribute = None
    model_used = "mock-gpt4-memorial-v1"

    if _openai_client is not None:
        try:
            system_prompt = (
                "당신은 따뜻하고 감성적인 추모 콘텐츠를 작성하는 작가입니다. "
                "고인을 그리워하고 사랑하는 마음을 담아 진정성 있게 작성해 주세요."
            )
            user_prompt = (
                f"추모관: {title_text}\n"
                f"고인과의 기억: {memories_clean}\n"
                f"분위기: {concept_clean}\n"
                f"핵심 키워드: {kw_text}\n\n"
                f"위 내용으로 {'추모 시 3줄' if content_type == 'poem' else '추모 메시지 2~3문장'}을 작성해 주세요. "
                "한국어로 작성하고 줄바꿈 없이 자연스럽게 작성해 주세요."
            )
            resp = _openai_client.chat.completions.create(
                model="gpt-4o-mini",
                messages=[
                    {"role": "system", "content": system_prompt},
                    {"role": "user",   "content": user_prompt},
                ],
                max_tokens=300,
                temperature=0.75,
            )
            ai_poem    = resp.choices[0].message.content.strip()
            model_used = resp.model

            # 추모 헌사 생성
            tribute_prompt = (
                f"추모관: {title_text}, 기억: {memories_clean}, 분위기: {concept_clean}\n"
                "위 내용으로 가족에게 전하는 따뜻한 위로 문장(2문장)을 한국어로 작성해 주세요."
            )
            resp2 = _openai_client.chat.completions.create(
                model="gpt-4o-mini",
                messages=[
                    {"role": "system", "content": system_prompt},
                    {"role": "user",   "content": tribute_prompt},
                ],
                max_tokens=150,
                temperature=0.7,
            )
            ai_tribute = resp2.choices[0].message.content.strip()
            logger.info("OpenAI content generated: model=%s", model_used)
        except Exception as e:
            logger.warning("OpenAI generation failed, using mock: %s", e)

    final_poem    = ai_poem    or mock_poem
    final_tribute = ai_tribute or mock_tribute
    note = f"OpenAI {model_used}으로 생성됨" if ai_poem else "Mock 데이터 (OpenAI 키 미설정 또는 인증 실패)"

    return {
        "room_id":        room_id,
        "room_title":     title_text,
        "generated":      True,
        "poem":           final_poem,
        "tribute_message": final_tribute,
        "memorial_text":  final_tribute,
        "keywords_used":  kw,
        "concept":        concept_clean,
        "tone":           tone,
        "content_type":   content_type,
        "content_types":  content_types or ["poem", "tribute"],
        "model":          model_used,
        "note":           note,
    }



def build_restoration_module(
    asset_id: int | None = None,
    image_url: str = "",
    concept: str = "",
    style: str = "natural",
    resolution: str = "1024x1024",
) -> dict:
    """사진 복원/향상 모듈 (SadTalker/Diffusion 연동 예정)."""
    return {
        "asset_id": asset_id,
        "status": "queued",
        "image_url": image_url,
        "concept": concept or "자연스러운 복원",
        "style": style,
        "resolution": resolution,
        "estimated_seconds": 45,
        "output_url": None,
        "model": "sadtalker-v2-mock",
        "note": "실제 환경에서는 SadTalker / Stable Diffusion으로 처리됩니다.",
    }


def build_face_restoration_mvp(
    image_url: str = "",
    concept: str = "",
    enhance_level: str = "medium",
) -> dict:
    """얼굴 복원 MVP (GFPGAN/CodeFormer 연동 예정)."""
    return {
        "status": "processed",
        "original_url": image_url,
        "restored_url": image_url,  # Mock: 원본 그대로 반환
        "enhance_level": enhance_level,
        "concept": concept or "생전의 자연스러운 미소",
        "model": "gfpgan-mock",
        "note": "실제 환경에서는 GFPGAN / CodeFormer로 처리됩니다.",
    }


def build_voice_synthesis_profile(
    voice_sample_url: str = "",
    script: str = "",
    style: str = "warm",
    speed: float = 0.9,
) -> dict:
    """음성 합성 프로파일 생성 (ElevenLabs/OpenAI TTS 연동 예정)."""
    return {
        "status": "synthesized",
        "voice_sample_url": voice_sample_url,
        "script": script or "안녕하세요. 오랜만입니다. 모두 잘 지내고 있나요?",
        "style": style,
        "speed": speed,
        "output_url": None,
        "duration_seconds": 8.5,
        "model": "elevenlabs-mock",
        "note": "실제 환경에서는 ElevenLabs 음성 복제 API로 처리됩니다.",
    }


def normalize_memorial_avatar_concept(concept_description: str) -> str:
    """아바타 컨셉 텍스트 정규화."""
    if not concept_description:
        return "따뜻한 가족 앨범 느낌으로, 생전의 자연스러운 미소와 차분한 분위기"
    text = concept_description.strip()
    if len(text) > 200:
        text = text[:200] + "..."
    return text


def build_audio_feature_summary(audio_features: dict | None) -> str:
    """오디오 특성 요약 텍스트 생성."""
    if not audio_features:
        return "오디오 특성 정보 없음"
    pitch = audio_features.get("pitch", "중간")
    tempo = audio_features.get("tempo", "보통")
    return f"음성 특성: 음높이={pitch}, 속도={tempo}"


def build_avatar_script_lines(
    situation: str = "",
    name: str = "",
    relationship: str = "",
    tone: str = "따뜻하고 차분한",
) -> list[str]:
    """아바타 대화 스크립트 생성."""
    name_text = f", {name}" if name else ""
    rel_text = f"나의 {relationship}" if relationship else "소중한 사람"
    situation_text = situation or "오랜만에 안부를 전하는"

    return [
        f"안녕하세요{name_text}. {rel_text}들이 보고 싶습니다.",
        f"{situation_text} 자리에서 이렇게 만나게 되어 기쁩니다.",
        f"항상 건강하고 행복하게 지내세요. 제가 늘 곁에 있을게요.",
        f"사랑합니다. 그리고 감사합니다.",
    ]


def build_restoration_from_assets(
    assets: list[dict],
    concept: str = "",
    output_format: str = "mp4",
) -> dict:
    """복수 에셋 기반 복원 영상 생성 (SadTalker 연동 예정)."""
    if not assets:
        return {"status": "error", "message": "에셋이 없습니다."}

    return {
        "status": "queued",
        "asset_count": len(assets),
        "concept": concept or "따뜻한 추모 영상",
        "output_format": output_format,
        "estimated_seconds": 120,
        "output_url": None,
        "model": "sadtalker-v2-mock",
        "note": "실제 환경에서는 SadTalker로 영상을 생성합니다.",
    }
