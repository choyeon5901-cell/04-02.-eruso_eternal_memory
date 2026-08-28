# 키오스크 — NLP·음성인식 중심

> **핵심 문제**: 사투리·남녀노소 발음으로 STT 인식률이 낮음  
> **대응**: STT 후처리(화자 적응) + NLP 의도/이름 복구

## 파이프라인

```
마이크
  → Whisper STT (3003)          # 원문 (깨질 수 있음)
  → stt-adapt.js                # 남녀노소·사투리·도메인 교정
  → nlp-intent.js               # 의도 분류
  → repairForNlp                # 저신뢰 시 의도·이름 자모 복구
  → DB 조회 → UI 액션
```

## 화자 프로필

| 프로필 | 대상 | 교정 |
|--------|------|------|
| `auto` | 기본 | 도메인 + 아동/고령 약한 교정 |
| `child` | 아동 | 어미 오발음(여→요) 등 |
| `elderly` | 고령 | 방언(어무이→어머니, 어데→어디) + dialect-map |
| `adult_f` / `adult_m` | 성인 | 도메인 오인식 위주 |

## 검증

```bash
cd backend/kiosk
node stt-adapt.js --test
node nlp-intent.js --test

# 사투리 예시
node stt-adapt.js "어무이 공안함이 어데 있는교"
# → 어머니 봉안함이 어디 있어요 [elderly]
```

## 기동

```powershell
powershell -ExecutionPolicy Bypass -File .\start-kiosk.ps1 -KioskOnly
```

## 소스

| 파일 | 역할 |
|------|------|
| `stt-adapt.js` | 화자적응 후처리 + NLP 복구 |
| `nlp-intent.js` | 의도 분류 |
| `memorial-domain-lexicon.json` | 프로필·교정 사전 |
| `dialect-map.json` | 방언 사전 |
| `voice_glossary.csv` | STT 오인식 용어 |
| `server/index.js` | `/api/stt` 파이프라인 |
| `whisper-server.py` | 로컬 STT |
