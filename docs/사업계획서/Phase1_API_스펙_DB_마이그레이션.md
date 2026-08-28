# Phase 1 — API 스펙 + DB 마이그레이션 초안

**범위**: 환각 방지형 추모 대화(Guide 모드) + 텍스트 RAG 인덱싱  
**제외**: 미디어 복원 큐(Phase 2), 1인칭 페르소나, Hybrid rerank  
**대상 DB**: MariaDB 10.11 (기존 `001_pricing_and_points.sql`과 동일)  
**Gateway**: Node.js AI Gateway (권장) · FastAPI 프록시 병행 가능  
**마이그레이션 파일**: `backend/db/migrations/004_memorial_rag_chat.sql`

---

## 0. Phase 1 작업 쪼개기 (티켓 단위)

| ID | 작업 | 산출물 | 의존 |
|---|---|---|---|
| P1-01 | DB 마이그레이션 적용 | `004_*.sql` ✅ 적용 완료 (2026-07-31) | — |
| P1-skel | FastAPI 라우터 스켈레톤 | `app/api/v1/memorial_ai.py` ✅ | P1-01 |
| P1-02 | 플랜 게이트 `memorial_chat` | ✅ SHARE/ETERNAL + quota | P1-01 |
| P1-03 | Fact Card CRUD API | ✅ + auto index | P1-01 |
| P1-04 | Room AI 설정 API | ✅ | P1-01 |
| P1-05 | 인덱서(프로필·방명록·Fact) | ✅ sync rebuild | P1-01, P1-03 |
| P1-06 | Embed 워커 | ✅ hash embed (+ optional Ollama) | P1-05 |
| P1-07 | Chat API + Evidence Gate | ✅ extractive / Ollama | P1-05, P1-06 |
| P1-08 | 세션·메시지·출처 조회 | ✅ | P1-07 |
| P1-09 | 앱/웹 Guide UI | ✅ 앱 MemorialGuide + 웹 MemorialGuidePanel | P1-07 |
| P1-10 | 동의문·쿼터·감사 로그 | ✅ | P1-02, P1-07 |
| P1-02 | 플랜 게이트 `memorial_chat` | plans.features_json 필드 | P1-01 |
| P1-03 | Fact Card CRUD API | FastAPI or Gateway | P1-01 |
| P1-04 | Room AI 설정 API | settings get/patch | P1-01 |
| P1-05 | 인덱서(프로필·방명록·Fact) | `POST .../index/rebuild` | P1-01, P1-03 |
| P1-06 | Embed 워커 (로컬/HTTP) | embedding 저장 | P1-05 |
| P1-07 | Chat API + Evidence Gate | `POST .../chat` | P1-05, P1-06 |
| P1-08 | 세션·메시지·출처 조회 | GET session/messages | P1-07 |
| P1-09 | 앱/웹 Guide UI | 출처 칩 + 거절 문구 | P1-07 |
| P1-10 | 동의문·쿼터·감사 로그 | consent_version, daily quota | P1-02, P1-07 |

---

## 1. 인증·권한·플랜

### 1.1 인증
- `Authorization: Bearer <JWT>` (기존 `jwt_service`와 동일)
- 공개 추모관 방문 대화: **설정 `visitor_chat_enabled=true`일 때만** 허용. 기본 false.
- 비로그인 방문 시: `X-Guest-Id` (클라이언트 UUID)로 세션 귀속. 일일 쿼터 강화.

### 1.2 역할

| 역할 | 설정/Fact/재인덱스 | 대화 | 로그 삭제 |
|---|---|---|---|
| owner | ✅ | ✅ | ✅ |
| co-manager (SHARE+) | ✅ | ✅ | ✅ |
| 로그인 방문자 | ❌ | 설정 허용 시 | ❌ |
| 비로그인 게스트 | ❌ | visitor_chat 허용 시 | ❌ |

### 1.3 플랜 게이트 (`features_json` 키)

| plan | `memorial_chat` | 일일 쿼터(룸당) |
|---|---|---|
| FREE | false | 0 |
| PRESERVE | false (또는 미리보기 3회 — 제품 결정) | 0 / 3 |
| SHARE | true | 50 |
| ETERNAL | true | 200 |

Phase 1 기본안: **SHARE·ETERNAL만 활성**. PRESERVE는 UI에서 “업그레이드”만.

---

## 2. Base URL

| 환경 | Base |
|---|---|
| FastAPI 프록시 | `/api/ai/v1` |
| Node Gateway 직접 | `/ai/v1` |

아래 경로는 **`/api/ai/v1` 기준**.

공통 에러 형식:
```json
{
  "error": {
    "code": "EVIDENCE_GATE_REFUSAL | PLAN_REQUIRED | FORBIDDEN | QUOTA_EXCEEDED | INDEX_EMPTY | VALIDATION_ERROR",
    "message": "사람이 읽을 문구",
    "details": {}
  }
}
```

---

## 3. API 상세

### 3.1 룸 AI 설정

#### `GET /rooms/{room_id}/settings`
**권한**: owner / co-manager / (읽기: 대화 가능자 — chat_enabled만)

**Response 200**
```json
{
  "room_id": 12,
  "chat_enabled": false,
  "visitor_chat_enabled": false,
  "mode": "guide",
  "consent_version": "2026-07-31",
  "consent_accepted_at": null,
  "auto_index_on_write": true,
  "source_flags": {
    "profile": true,
    "guestbook": true,
    "messages": true,
    "fact_cards": true
  },
  "index_status": "idle",
  "indexed_at": null,
  "chunk_count": 0
}
```

`mode`: Phase 1은 `"guide"` 고정. `"persona"`는 422.

#### `PATCH /rooms/{room_id}/settings`
**권한**: owner / co-manager  
**Body** (부분 갱신)
```json
{
  "chat_enabled": true,
  "visitor_chat_enabled": false,
  "consent_accepted": true,
  "auto_index_on_write": true,
  "source_flags": {
    "guestbook": true,
    "messages": false
  }
}
```

규칙:
- `chat_enabled=true` 로 켤 때 `consent_accepted=true` 필수 (동의 체크박스).
- 플랜에 `memorial_chat=false`면 `403 PLAN_REQUIRED`.

---

### 3.2 Fact Card (가족 확정 사실 — 검색 최우선)

#### `GET /rooms/{room_id}/facts`
**권한**: owner / co-manager (방문자는 대화 응답 citation으로만 간접 노출)

```json
{
  "items": [
    {
      "id": "fc_01HZX...",
      "label": "고향",
      "value": "세종특별자치시",
      "weight": 1.0,
      "created_by": 3,
      "created_at": "2026-07-31T06:00:00Z"
    }
  ]
}
```

#### `POST /rooms/{room_id}/facts`
```json
{ "label": "호칭", "value": "어머니", "weight": 1.0 }
```
- `label` 1~40자, `value` 1~500자
- 룸당 최대 100장 (Phase 1)
- 생성 후 `auto_index_on_write`면 해당 fact만 upsert 인덱싱

#### `PATCH /rooms/{room_id}/facts/{fact_id}`
#### `DELETE /rooms/{room_id}/facts/{fact_id}`
- soft delete → 청크 `is_active=0`

---

### 3.3 인덱싱

#### `POST /rooms/{room_id}/index/rebuild`
**권한**: owner / co-manager  
**Body** (optional)
```json
{ "sources": ["profile", "guestbook", "messages", "fact_cards"] }
```

**Response 202**
```json
{
  "job_id": "idx_01HZX...",
  "status": "queued",
  "room_id": 12
}
```

#### `GET /jobs/{job_id}`
```json
{
  "job_id": "idx_01HZX...",
  "type": "index_rebuild",
  "status": "succeeded",
  "progress": { "done": 42, "total": 42 },
  "result": { "chunk_count": 42, "skipped": 3 },
  "error": null,
  "created_at": "...",
  "finished_at": "..."
}
```

`status`: `queued | running | succeeded | failed`

**인덱싱 소스 매핑 (Phase 1)**

| source_type | 원본 | 텍스트 |
|---|---|---|
| `profile` | `memorial_rooms` + `deceased` | title, memorial_name, description, biography, 생몰 |
| `guestbook` | `guestbook_messages` (deleted_at IS NULL) | guest_name, relationship, message |
| `message` | `messages` | content |
| `fact_card` | `memorial_fact_cards` | `label: value` |

청킹 규칙:
- 목표 400~600자, overlap 80자
- 최소 20자 미만 스킵
- `source_type + source_id + chunk_index` 유니크 upsert

**임베딩 (MariaDB 10.11)**  
네이티브 VECTOR 없음 → `embedding_json` LONGTEXT (float 배열 JSON) 또는 `embedding_blob` LONGBLOB.  
Phase 1 기본: **`embedding_json`**. 룸 단위 chunk ≤ 수 천 건 가정, 앱에서 cosine top-k.

---

### 3.4 대화 (핵심)

#### `POST /rooms/{room_id}/chat`
**권한**: 설정·플랜·쿼터 통과자

**Request**
```json
{
  "message": "어머니 고향이 어디였는지 기록이 있나요?",
  "session_id": null,
  "locale": "ko-KR"
}
```

**Response 200 — 정상 답변**
```json
{
  "session_id": "mcs_01HZX...",
  "message_id": "mcm_01HZX...",
  "refusal": false,
  "answer": "등록된 기록에 따르면 고향은 세종특별자치시로 남아 있습니다.",
  "citations": [
    {
      "chunk_id": "chk_...",
      "source_type": "fact_card",
      "source_id": "fc_...",
      "snippet": "고향: 세종특별자치시",
      "score": 0.86
    }
  ],
  "evidence": {
    "top_score": 0.86,
    "threshold": 0.55,
    "retrieved": 5
  },
  "quota": { "used": 3, "limit": 50, "resets_at": "2026-08-01T00:00:00+09:00" }
}
```

**Response 200 — 환각 방지 거절 (HTTP는 200, refusal=true)**
```json
{
  "session_id": "mcs_01HZX...",
  "message_id": "mcm_01HZX...",
  "refusal": true,
  "answer": "등록된 기억에서는 확인되지 않습니다. 가족께서 Fact 카드나 방명록으로 남겨 주시면 다음부터 안내할 수 있습니다.",
  "citations": [],
  "evidence": {
    "top_score": 0.31,
    "threshold": 0.55,
    "retrieved": 5
  },
  "quota": { "used": 4, "limit": 50, "resets_at": "2026-08-01T00:00:00+09:00" }
}
```

**서버 처리 순서**
1. auth / plan / chat_enabled / consent / quota  
2. session 없으면 생성 (`mode=guide`)  
3. user 메시지 저장  
4. embed query → room 내 active chunk cosine top-k (k=5~8)  
5. **Evidence Gate**: `top_score < threshold` → refusal 템플릿 (sLLM 호출 생략 가능)  
6. PASS 시 grounded prompt + sLLM → answer  
7. citation에 사용한 chunk_id만 포함. 없으면 refusal로 강등  
8. assistant 메시지 저장 + audit  

**threshold 기본값**: `0.55` (환경변수 `RAG_EVIDENCE_THRESHOLD`)  
**temperature**: `0.2`  
**system 요지**: CONTEXT 밖 사실 금지, 고인 1인칭 금지, 모르면 거절 문구.

#### `GET /rooms/{room_id}/chat/sessions`
**권한**: owner/co-manager — 전체 / 본인 — 자신의 세션

#### `GET /rooms/{room_id}/chat/sessions/{session_id}/messages`
```json
{
  "items": [
    {
      "id": "mcm_...",
      "role": "user",
      "content": "...",
      "refusal": false,
      "citations": [],
      "created_at": "..."
    },
    {
      "id": "mcm_...",
      "role": "assistant",
      "content": "...",
      "refusal": false,
      "citations": [ ... ],
      "created_at": "..."
    }
  ],
  "next_cursor": null
}
```

#### `DELETE /rooms/{room_id}/chat/sessions/{session_id}`
**권한**: owner/co-manager 또는 세션 소유자  
- soft delete 세션 + 메시지 (감사 로그는 `audit` 테이블에 익명화 보존 옵션 — Phase 1은 메시지 soft delete만)

---

### 3.5 헬스

#### `GET /ai/health`
```json
{
  "gateway": "ok",
  "ollama": "ok",
  "embed_model": "bge-m3",
  "chat_model": "gemma2:2b",
  "db": "ok"
}
```

---

## 4. Evidence Gate · 프롬프트 계약 (구현 고정)

### 4.1 Gate
```
if retrieved.length == 0 OR top_score < THRESHOLD:
  return refusal_template
```

### 4.2 Grounded user payload (sLLM에 전달)
```
[CONTEXT]
1. (fact_card#12, score=0.86) 고향: 세종특별자치시
2. (guestbook#44, score=0.71) ...
[/CONTEXT]

[RULES]
- CONTEXT에 있는 내용만 한국어로 차분히 안내한다.
- CONTEXT에 없으면 추측하지 말고 거절한다.
- 고인의 말투로 1인칭 답변하지 않는다.
- 의료·법률·종교 단정 금지.
[/RULES]

[QUESTION]
{user_message}
[/QUESTION]
```

### 4.3 Refusal 템플릿 (고정 문구 — 제품 검수)
> 등록된 기억에서는 확인되지 않습니다. 가족께서 사실 카드나 방명록으로 남겨 주시면 다음부터 안내할 수 있습니다.

---

## 5. 쿼터

- 키: `memorial_chat_daily:{room_id}:{yyyy-mm-dd}` (Redis) 또는 DB `memorial_chat_usage`
- Phase 1 기본: **DB 테이블** (`memorial_chat_usage`) — Redis 없이도 동작
- 거절(refusal)도 1회로 카운트 (남용 방지). 설정만 조회는 미카운트.

---

## 6. 이벤트 (인덱싱 트리거)

`auto_index_on_write=true`일 때:

| 이벤트 | 동작 |
|---|---|
| Fact create/update/delete | 해당 fact 청크 upsert/deactivate |
| Guestbook create | 해당 메시지 인덱싱 |
| Guestbook soft-delete | 청크 deactivate |
| Room/Deceased profile update | profile 청크 재생성 |
| Message create | message 청크 인덱싱 |

전체 rebuild는 관리 버튼/API로만.

---

## 7. OpenAPI 태그

- `AI Settings`
- `AI Facts`
- `AI Index`
- `AI Chat`
- `AI Jobs`

---

## 8. 테스트 체크리스트 (Phase 1 완료 기준)

- [ ] SHARE 구독 + consent 후 chat 200 + citations ≥ 1 (Fact 심은 질문)
- [ ] 근거 없는 질문 → refusal=true, citations=[]
- [ ] FREE 유저 chat → 403 PLAN_REQUIRED
- [ ] chat_enabled=false → 403
- [ ] 타 룸 chunk가 검색되지 않음 (크로스룸 차단)
- [ ] rebuild 후 chunk_count 증가, 중복 upsert 시 수 유지
- [ ] 일일 쿼터 초과 → 429 QUOTA_EXCEEDED
- [ ] 세션 삭제 후 메시지 조회 404

---

## 9. 환경변수 (초안)

```env
RAG_EVIDENCE_THRESHOLD=0.55
RAG_TOP_K=6
RAG_CHAT_MODEL=gemma2:2b
RAG_EMBED_MODEL=bge-m3
OLLAMA_BASE_URL=http://localhost:11434
AI_GATEWAY_URL=http://localhost:4100
MEMORIAL_CHAT_CONSENT_VERSION=2026-07-31
```
