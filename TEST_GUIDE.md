# eruso_eternal_memory 테스트 가이드

> 작성일: 2026-05-21  
> 백엔드: https://api.erum2026.co.kr  
> 프론트엔드: http://localhost:3100

---

## 사전 확인

백엔드·프론트엔드 모두 실행 중인지 확인 후 진행합니다.

---

## 테스트 계정

| 구분 | 아이디 | 비밀번호 | 로그인 후 이동 경로 |
|------|--------|----------|--------------------|
| 관리자 | `testuser` | `Test1234` | `/cms` |
| 일반 사용자 | `user01` | `User1234` | 추모관 목록 |

---

## 1단계 — 관리자 로그인

**URL:** `http://localhost:3100/login`

```
아이디:   testuser
비밀번호: Test1234
```

- 로그인 성공 → `/cms` 자동 이동
- CMS에서 전체 추모관 목록 / 사용자 목록 확인
- 로그아웃 후 2단계 진행

---

## 2단계 — 일반 사용자 로그인

**URL:** `http://localhost:3100/login`

```
아이디:   user01
비밀번호: User1234
```

- 로그인 성공 → 추모관 또는 대시보드 자동 이동

---

## 3단계 — 추모관 탭 확인

**URL:** `http://localhost:3100/memorial/1`

| 탭 | 확인 내용 |
|----|-----------|
| 홈 | 고인 정보, AI 콘텐츠/추모일정 바로가기 카드 표시 |
| 사진 | 업로드된 사진 정상 표시 |
| 방명록 | 메시지 작성 후 목록 출력 |
| 서비스 | 카카오 지도 렌더링, AI 위자드 링크 버튼 |
| 일정 | "아버지 기일 추모제 2026-09-05" 확인 |

---

## 4단계 — AI 추모 콘텐츠 생성 ⭐

**URL:** `http://localhost:3100/memorial/1/ai-content`

| Step | 행동 | 기대 결과 |
|------|------|-----------|
| 1 | 기억 입력 텍스트박스에 고인과의 추억 입력 | 다음 단계 버튼 활성화 |
| 2 | 어조 선택 (따뜻하게 / 차분하게 / 정중하게) | 선택 강조 표시 |
| 2 | 콘텐츠 유형 선택 (추모 시 / 추모 메시지 / 헌정 글) | 선택 강조 표시 |
| 3 | "🤖 AI 생성 시작" 클릭 | 로딩 5~8초 |
| 4 | 결과 확인 | 추모 시 + 헌사 출력, 하단에 `OpenAI gpt-4o-mini-2024-07-18으로 생성됨` 표시 |

---

## 5단계 — 추모 일정 관리

**URL:** `http://localhost:3100/memorial/1/schedule`

1. "새 일정 추가" 버튼 클릭
2. 제목 / 날짜 / 설명 입력 후 저장
3. 목록에서 추가된 일정 확인
4. 삭제 버튼으로 삭제 확인

---

## 6단계 — 비로그인 공개 추모관

**시크릿 탭에서:** `http://localhost:3100/memorial/1/public`

- 방문자 메시지 작성 가능 여부 확인
- 개인 정보(관리자 전용 내용)가 숨겨지는지 확인

---

## 7단계 — 계정 관련 기능

| 기능 | URL |
|------|-----|
| 회원가입 | `http://localhost:3100/signup` |
| 아이디/비밀번호 찾기 | `http://localhost:3100/find-account` |
| 마이페이지 | `http://localhost:3100/mypage` |

---

## ⚡ 핵심 3분 테스트

```
1. /login          → testuser / Test1234 로그인
2. /memorial/1     → 사진 탭에서 사진 정상 표시 확인
3. /memorial/1/ai-content → 기억 입력 → AI 생성 → GPT 결과 확인
```

---

## API 직접 테스트 (선택)

```bash
# 로그인
curl -X POST https://api.erum2026.co.kr/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"login_id":"testuser","password":"Test1234"}'

# AI 추모 콘텐츠 생성
curl -X POST https://api.erum2026.co.kr/api/assistive/memorial-content/generate \
  -H "Content-Type: application/json" \
  -d '{"room_title":"故 김영희","memories":"봄날 벚꽃 소풍, 가족 식사","tone":"warm","content_type":"poem"}'
```

---

## 알려진 설정 이슈

| 항목 | 상태 | 조치 |
|------|------|------|
| OpenAI API 키 | ✅ 활성 (gpt-4o-mini) | — |
| SadTalker 아바타 | ✅ venv + 체크포인트 완비 | — |
| 카카오 지도 | ✅ API 키 설정됨 | — |
| 쿠팡 상품 등록 | ⚠️ returnCenterCode 미입력 | Wing > 마이Wing > 배송/반품 설정 확인 후 `.env` 입력 |
