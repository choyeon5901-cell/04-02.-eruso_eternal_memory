# 기획안: 환각 방지형 맞춤 추모 대화 엔진 + 멀티미디어 복원 모듈

**제품**: 이루소(Eternal Memory) 디지털 추모관  
**문서 목적**: 초개인화 RAG × sLLM 융합 대화 엔진과 비정형 미디어 노이즈 필터링·복원 모듈을 추모 서비스에 탑재하기 위한 제품·기술 기획  
**작성 기준일**: 2026-07-31  
**관련 현황**: FastAPI(`memorial_ai`, `photo_restore`, Ollama/Gemma content-pack) 기구현 · 앱/웹 추모관 운영 중

---

## 1. One Sentence

고인·가족만의 기록으로만 말하는 **환각 방지형 맞춤 추모 대화**와, 낡은 사진·음성·영상을 정리하는 **노이즈 필터·복원**을 추모관에 붙인다.

---

## 2. 왜 하는가 (Problem → Value)

| 현장 문제 | 이루소 가치 |
|---|---|
| 일반 LLM은 고인 사실·말투를 지어냄 (환각) | RAG + 근거 강제 + 거부 정책으로 “기록에 없는 말은 하지 않음” |
| 추모 대화가 범용 챗봇처럼 느껴짐 | 추모관 단위 Memory Graph로 초개인화 |
| 오래된 사진·녹음·영상은 잡음·손상으로 쓰기 어려움 | 업로드 전·후 필터·복원으로 아카이브 품질 확보 |
| 상용 LLM만 쓰면 비용·개인정보 리스크 | 오픈소스 sLLM + 사내/전용 GPU로 데이터 경계 유지 |

**비즈니스 포지션**  
B2C: “기억의 공유/영속” 플랜 차별 기능  
B2B: 장례·봉안 제휴 시 “디지털 사후 케어 + AI 추모 대화” 패키지

---

## 3. 제품 원칙 (추모 AI 가드레일)

1. **근거 우선**: 답변은 반드시 검색된 기록(방명록·사연·타임라인·승인 미디어 메타)에 묶인다.  
2. **모르는 것은 모른다**: 근거 점수 미달 시 창작하지 않고 정중히 거절·유도한다.  
3. **고인 대행 아님(기본)**: MVP는 “기억 안내자(Memorial Guide)” 모드. 고인 1인칭 페르소나는 **가족 명시 동의 + 별도 플래그** 후에만.  
4. **품위**: 자극·공포·종교 강요·의료/법률 단정 금지.  
5. **가족 통제**: 대화 ON/OFF, 소스 포함/제외, 로그 열람·삭제, 공개 범위.  
6. **보존과 분리**: 복원본은 원본과 별도 자산으로 보관·되돌리기 가능.

---

## 4. 범위 (In / Out)

### In (MVP~v1)
- 추모관 단위 RAG 인덱스 (텍스트 중심 + 미디어 캡션/전사)
- sLLM 기반 **환각 방지형 추모 대화** (가이드 모드)
- 인용(출처 카드): 어떤 기록에서 왔는지 UI 표시
- 사진 노이즈 필터·복원 파이프라인 (기존 `photo_restore` 고도화)
- 음성 노이즈 저감 + STT → RAG 소스화
- Node.js **AI Gateway** (오케스트레이션·세션·권한·큐)

### Out (후속)
- 고인 1인칭 실시간 아바타 대화 (아바타 엔진과 별 트랙)
- 영상 풀 복원·슈퍼해상도 상용급
- 다국어 완전 지원
- 범용 상담/심리치료 챗봇

---

## 5. 사용자 시나리오

### A. 맞춤 추모 대화
1. 가족이 추모관에서 “기억과 대화하기” 활성 (동의 체크).  
2. 방문자가 “어머니와 함께한 여름 여행 기억 있어?” 질문.  
3. 엔진이 해당 추모관 벡터·메타에서 top-k 검색.  
4. sLLM이 **근거 문단만** 요약·연결해 답하고, 하단에 출처(방명록·사진 설명·연표) 표시.  
5. 근거 없으면: “등록된 기록에서는 확인되지 않아요. 가족에게 남기도록 안내할까요?”

### B. 미디어 복원
1. 앨범 업로드 시 “자동 정리(노이즈 제거·복원)” 옵션.  
2. 백그라운드 잡: 디노이즈 → (선택) 스크래치/얼굴 복원 → 품질 점수.  
3. 원본/복원본 비교 후 가족이 채택.  
4. 채택본 캡션·EXIF·STT 텍스트가 RAG에 반영.

---

## 6. 시스템 아키텍처 (권장: Hybrid)

현재 코어 API는 **FastAPI(Python)** 이고 GPU/복원·기존 AI는 Python에 강점이 있다.  
제안 문구의 “Node.js 백엔드 탑재”는 **전면 재작성 대신 AI Gateway를 Node로 신설**하는 구성을 권장한다.

```
[App/Web]
    │  REST / WebSocket
    ▼
[기존 FastAPI] ── 추모관·권한·결제·앨범 CRUD
    │
    ├─► [Node.js AI Gateway]  ← 세션, RAG 오케스트레이션, 정책 엔진, 큐 API
    │         │
    │         ├─ Vector DB (추모관 파티션)
    │         ├─ sLLM Runtime (Ollama / vLLM / llama.cpp)
    │         └─ Job Queue (BullMQ + Redis)
    │
    └─► [Python AI Workers]  ← 기존 photo_restore, STT, 무거운 CV
              (Replicate / 로컬 GPU)
```

| 레이어 | 역할 | 기술 후보 |
|---|---|---|
| AI Gateway | 인증 연동, 대화 세션, RAG 조립, 환각 가드, rate limit | **Node.js + NestJS 또는 Fastify** |
| sLLM | 생성·요약·거절 문구 | Gemma2-2B/9B, Qwen2.5-3B/7B, EEVE-Korean 등 (Ollama) |
| Embedding | 한국어 추모 문서 임베딩 | `bge-m3`, `multilingual-e5`, 또는 한국어 특화 소형 |
| Vector | 추모관별 격리 검색 | pgvector(기존 PG 확장) 또는 Qdrant |
| Media Worker | 노이즈·복원·STT | 기존 Python + FFmpeg + Replicate/로컬 |
| Queue | 비동기 복원·인덱싱 | Redis + BullMQ(Node) / RQ(Python) |

**의사결정 포인트**  
- “순수 Node만” 고수 시: 복원·STT를 HTTP 마이크로서비스로 분리하고 Gateway만 Node.  
- “속도 우선”이면: Gateway도 FastAPI에 두고 Node는 B2B 화이트라벨 어댑터만 — 다만 본 기획은 **요청 스펙(Node 탑재)을 Gateway로 충족**한다.

---

## 7. 핵심 모듈 설계

### 7.1 초개인화 Memory Corpus (RAG 소스)

추모관 `room_id` 단위로만 검색 (크로스룸 금지).

| 소스 | 처리 | 인덱스 단위 |
|---|---|---|
| 고인 프로필·연보 | 청킹 + 메타(연도, 관계) | chunk |
| 방명록·추모 메시지 | 정제·PII 마스킹 옵션 | chunk |
| 사진 캡션·앨범 설명 | OCR/캡션 모델 | chunk + media_id |
| 음성 메시지 | 노이즈 제거 → STT → 청킹 | chunk + audio_id |
| 가족 승인 “사실 카드” | 수동 확정 사실 (생일, 고향 등) | **최우선 가중** |
| 금지어·거절 정책 | 룸 설정 | 정책 DB |

### 7.2 RAG 파이프라인 (환각 방지형)

```
Query
  → Query rewrite (경량, 룸 맥락)
  → Hybrid retrieval (dense + BM25/키워드)
  → Rerank (크로스엔코더 또는 sLLM 스코어)
  → Evidence gate (유사도/재랭크 임계값)
       ├─ FAIL → Refusal template (생성 최소화)
       └─ PASS → Constrained generation
              → Citation attach
              → Safety filter (톤·금칙)
              → Response
```

**환각 방지 장치 (필수)**
1. **Evidence Gate**: top-1/평균 스코어 < τ 이면 생성 금지.  
2. **Grounded Prompt**: “아래 CONTEXT 밖의 인물·사건·날짜를 만들지 말 것. 없으면 모른다고 할 것.”  
3. **Citation 강제**: 문장 또는 블록 단위 `source_ids[]` 없으면 응답 차단.  
4. **Fact Card Priority**: 가족 확정 사실과 충돌 시 Fact Card 승.  
5. **Post-check**: 숫자·고유명사 간단 NLI/문자열 포함 검사 (경량).  
6. **감사 로그**: query, retrieved ids, scores, refusal 여부 저장 (분쟁·품질용).

### 7.3 sLLM 운영

| 단계 | 모델 역할 | 권장 |
|---|---|---|
| MVP | 생성 + 거절 | `gemma2:2b` 또는 `qwen2.5:3b` (기존 Ollama 경로 확장) |
| v1 | 한국어 품질 | 7B급 + 양자화 (GPU 16GB+) |
| Embed | 검색 | bge-m3 (멀티링구얼) |
| Rerank | 정밀도 | 소형 reranker 또는 키워드 가산 |

**과금·부하**  
대화: 룸당 일일 쿼터 / 플랜별 (FREE 비활성, SHARE·ETERNAL 활성).  
복원: 기존 포인트·Replicate 비용 연동.

### 7.4 노이즈 필터링 및 복원 모듈

비정형 멀티미디어 파이프라인 (업로드 → 검수 → RAG 반영).

| 미디어 | 노이즈 필터 | 복원 | 출력 |
|---|---|---|---|
| 사진 | 압축 아티팩트·스크래치 감지 점수 | GFPGAN/CodeFormer + upscale (기존 고도화) | `original` / `restored` / `quality_score` |
| 음성 | 스펙트럴 게이트·RNNoise류 | 선택적 enhance | wav + STT text |
| 영상 | 프레임 샘플 디노이즈·음향 분리 | MVP는 오디오+대표프레임만 | 클립 메타 |

**품질 게이트**: `quality_score` 미달 시 복원 제안 배지, 자동 RAG 제외 가능.

---

## 8. 데이터 모델 (신규 요약)

```
memorial_memory_chunk
  id, room_id, source_type, source_id, text, embedding, metadata jsonb, is_active

memorial_fact_card
  id, room_id, label, value, created_by, verified_at

memorial_chat_session
  id, room_id, user_id, mode(guide|persona), consent_version

memorial_chat_message
  id, session_id, role, content, citations jsonb, refusal bool, scores jsonb

memorial_media_job
  id, room_id, media_id, job_type(denoise|restore|stt|index), status, result jsonb
```

권한: 기존 추모관 owner / 공동운영 / 방문 권한과 동일 게이트.

---

## 9. API 스케치 (Node AI Gateway)

```
POST /ai/rooms/:roomId/chat
  body: { message, session_id? }
  → { answer, citations[], refusal, session_id }

POST /ai/rooms/:roomId/index/rebuild
  → job_id

POST /ai/rooms/:roomId/media/:mediaId/restore
  body: { profile: enhance|denoise|audio_clean }
  → job_id

GET  /ai/jobs/:jobId

GET  /ai/rooms/:roomId/facts
PUT  /ai/rooms/:roomId/facts
PATCH /ai/rooms/:roomId/settings  # chat_enabled, persona_allowed, auto_index
```

FastAPI는 기존 인증 JWT를 Gateway가 검증하거나, BFF에서 내부 서비스 토큰으로 호출.

---

## 10. UX 배치 (앱/웹)

| 화면 | 요소 |
|---|---|
| 추모관 상세 | “기억 안내” 진입 (플랜·동의 배지) |
| 대화 | 답변 + 출처 칩(탭 시 원문) + “기록에 없음” 상태 |
| 설정(가족) | 대화 ON, 소스 선택, Fact Card 편집, 로그 삭제 |
| 앨범 | 복원 전후 비교, 채택, “검색에 사용” 토글 |

카피 톤: 기술명(RAG/sLLM)은 관리·B2B 자료용. 사용자에게는 **“등록된 기억으로만 답합니다”**.

---

## 11. 로드맵

### Phase 0 — 정책·동의 (1주)
- 고인 대행 금지 기본값, 동의문, 로그 보관 기간, 플랜 게이트 확정

### Phase 1 — RAG MVP (3~4주)
- Fact Card + 방명록/프로필 인덱싱 (**MariaDB embedding_json** — 10.11에 native VECTOR 없음)
- Evidence Gate + Refusal
- Node Gateway + Ollama sLLM 연결
- 앱/웹 가이드 모드 1화면
- **상세 스펙**: [`Phase1_API_스펙_DB_마이그레이션.md`](./Phase1_API_스펙_DB_마이그레이션.md)
- **SQL**: `backend/db/migrations/004_memorial_rag_chat.sql`

### Phase 2 — 미디어 파이프라인 (3주)
- 사진 디노이즈·복원 잡 큐 (기존 `photo_restore` 래핑)
- 음성 클린 + STT → 청크
- 복원본 채택 시 재인덱싱

### Phase 3 — 품질·초개인화 (3~4주)
- Hybrid retrieval + rerank
- 말투 스타일(가족이 고른 “차분/따뜻한 안내” 프리셋) — 사실 창작 아님
- 환각 평가셋(내부 50Q) · citation 정밀도 지표

### Phase 4 — B2B·운영 (2주)
- 시설 화이트라벨 설정, 쿼터·감사 로그 대시보드
- 팜플렛/제안서용 “환각 방지형 추모 대화” 한 줄 메시지 고정

---

## 12. 성공 지표 (KPI)

| 지표 | MVP 목표 |
|---|---|
| Refusal 정확도 (근거 없을 때 거절) | ≥ 90% |
| Citation 정밀도 (출처가 실제 근거) | ≥ 85% |
| 사용자 “지어낸 느낌” 신고율 | ≤ 5% / 주 |
| 복원 채택률 | ≥ 40% (제안 대비) |
| p95 대화 응답 (캐시 제외) | ≤ 8s (2~3B) / ≤ 15s (7B) |

---

## 13. 리스크와 대응

| 리스크 | 대응 |
|---|---|
| 고인 사칭·윤리적 반발 | 가이드 모드 기본, 페르소나는 동의·성인 인증·워터마크 |
| 환각 잔존 | Gate 강화, 생성 창의성 temperature↓, Fact Card |
| 개인정보 유출 | 룸 파티션, 암호화 저장, 임베딩 원문 최소화 옵션 |
| Node vs Python 이중 운영 비용 | Gateway 얇게, 무거운 건 Worker 재사용 |
| GPU/Replicate 비용 | 플랜 쿼터, 포인트, 미리보기 해상도 제한 |
| sLLM 한국어 품질 | 평가셋 先行, 필요 시 외부 API는 “요약만” 보조(원문 비전송 옵션) |

---

## 14. 기존 코드와의 매핑

| 신규 기능 | 재사용 |
|---|---|
| 대화 생성 폴백·톤 | `backend/app/services/memorial_ai.py` |
| 사진 복원 | `backend/app/services/photo_restore.py` + `api/photo_restore.py` |
| 로컬 sLLM 호출 패턴 | `content_pack.py` Ollama 경로 |
| 추모관·권한 | `memorial_room` API / 공동운영 플랜 |
| 아바타 | 본 기획과 **분리** (대화 ≠ 립싱크 아바타) |

---

## 15. 바로 확정할 결정 3가지

1. **대화 페르소나**: MVP는 가이드만? / 동의 시 1인칭 허용?  
2. **런타임**: Ollama 단일 박스 vs GPU 서버 vLLM  
3. **벡터 저장**: 기존 PostgreSQL + pgvector vs Qdrant 분리  

---

## 16. 대외용 한 줄 (제안서·팜플렛)

> 오픈소스 경량 언어모델(sLLM)에 당사 RAG 파이프라인을 융합해, **기록에 없는 말은 하지 않는** 환각 방지형 맞춤 추모 대화와 멀티미디어 노이즈 필터·복원을 추모관에 제공합니다.
