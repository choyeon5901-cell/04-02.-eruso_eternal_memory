# 고령층 특화 음성인식 (Elderly STT) → 남녀노소 적응형으로 확장

> 봉안당·추모시설 키오스크 및 **추모록 음성 업로드**에서  
> 아동·성인 남녀·고령자의 음성을 인식하기 위한  
> **화자 프로필 분기 파이프라인**: STT → 프로필별 후처리 → 신뢰도 평가

---

## 추모 도메인 사전

- `memorial-domain-lexicon.json` — 화자 프로필 템플릿 + 아동/고령/도메인 교정 + prompt vocab
- `voice_glossary.csv` — 추가 오인식 교정 (CSV 우선)
- `dialect-map.json` — 고령 방언 확대 (elderly 프로필)

Python: `app.services.speaker_profile`  
실 STT(OpenAI / whisper-server)는 운영 단계에서 연결. 지금은 프로필 분기·도메인 후처리가 동작한다.

---

## 화자 프로필 (`--speaker`)

| 값 | 대상 |
|----|------|
| `auto` (기본) | 아동·성인·고령 통합 프롬프트 + 인식 후 휴리스틱 |
| `child` | 4~12세 아동 발음 |
| `adult_f` | 성인 여성 |
| `adult_m` | 성인 남성 |
| `elderly` | 고령자(65+) 방언·느린 발화 |

API: `GET /assistive/speaker-profiles`

---

## 아키텍처

```
[음성 파일/URL]
      │
      ▼
┌─────────────────────────────────┐
│  1단계: 화자 프로필 프롬프트 주입   │
│  - child / adult_f / adult_m    │
│  - elderly / auto               │
│  - 추모·봉안당 도메인 어휘         │
└──────────────┬──────────────────┘
               │
               ▼
┌─────────────────────────────────┐
│  2단계: gsk transcribe 실행      │
│  기본 모델: elevenlabs_scribe_v2 │
│  폴백: gemini → whisper-1       │
└──────────────┬──────────────────┘
               │
               ▼
┌─────────────────────────────────┐
│  3단계: 후처리 교정              │
│  - 아동 발음 / 방언 → 표준어     │
│  - 오인식 패턴 교정              │
│  - 간투사 제거 (선택)            │
└──────────────┬──────────────────┘
               │
               ▼
       [최종 결과 JSON]
```

백엔드 FastAPI 연동:
- `POST /api/memorial-rooms/{room_id}/guestbook/voice`
- `POST /assistive/voice-recognition` (오디오 업로드 시 실 STT)
- Python: `app.services.guestbook_stt`

---

## 사용법

```bash
# 자동(남녀노소)
node elderly-stt.js ./recording.mp3

# 고령자
node elderly-stt.js ./recording.wav --speaker elderly --no-filler --output result.json

# 아동
node elderly-stt.js ./kid.webm --speaker child --model whisper-1
```

옵션:
- `--model <model>` STT 모델
- `--speaker <profile>` auto|child|adult_f|adult_m|elderly
- `--no-filler` 간투사 제거
- `--output <file>` 결과 JSON 저장
- `--verbose` 상세 로그
