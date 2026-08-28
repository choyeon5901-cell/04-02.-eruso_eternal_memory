# 🔧 개선 요청: 홈 화면 최근 방문 추모관 - 고인 이름 표시 버그 수정

## 📋 이슈 요약

**증상:**
모바일 앱 홈 화면의 **"최근 방문한 추모관"** 리스트에서, 실제 DB에는 고인 이름이 정상적으로 저장되어 있음에도 불구하고 모든 카드에 **`故 이름 미등록`** 이라는 fallback 텍스트가 표시되고 있음.

**영향 범위:**
- 홈 대시보드 (`MobileHome.jsx` / 최근 방문한 추모관 섹션)
- 사용자가 자신이 방문한 추모관을 이름으로 식별할 수 없어 UX 크게 저하
- 감성적 서비스 특성상 "이름 미등록" 문구가 유족에게 상실감/불쾌감 유발 가능

**첨부 스크린샷:**
- 홈 화면 최근 방문한 추모관 4개 카드 → 모두 `故 이름 미등록`으로 표시
- 실제 DB에는 각 고인의 이름이 정상 저장되어 있음이 확인됨

---

## 🎯 개선 목표

1. **DB의 고인 이름 필드를 정확한 경로로 조회**해서 카드에 렌더링
2. **이름이 실제로 비어있는 경우에만** fallback 표시 (단, 문구 개선 필요)
3. **API 응답 스키마 일관성** 확보 (필드명 통일)
4. 렌더링 실패 시 명확한 로깅으로 디버깅 가능하게

---

## 🔍 원인 추정 (개발자 확인 필요)

다음 중 하나 또는 복수가 원인일 가능성이 높음:

### 1. 필드명 불일치 (가장 유력)
- **DB 컬럼**: `deceased_name` / `memorial_name` / `name` / `honoree_name` 등
- **API 응답 필드**: `name` / `deceasedName` / `memorial.name` 등
- **프론트 접근 경로**: `memorial.name` / `item.deceased_name` 등
- → 어느 단계에서 **snake_case ↔ camelCase 변환 누락** 또는 **필드 경로 오류**

### 2. API 응답 구조 변경 누락
- 백엔드에서 필드명을 리팩터링했으나 프론트에 반영 안 됨
- 예: `deceased_name` → `honoree.displayName`으로 변경되었으나 프론트는 이전 경로 사용

### 3. Nested 객체 접근 실패
```js
// ❌ 예상: name이 최상위 필드
memorial.name  // undefined

// ✅ 실제: nested 구조
memorial.deceased.name  // "홍길동"
// 또는
memorial.profile.displayName  // "홍길동"
```

### 4. 캐싱 이슈
- 이전 버전 응답이 로컬 스토리지/AsyncStorage에 캐시되어 있고 이름 필드가 누락된 상태
- 캐시 무효화 또는 마이그레이션 로직 필요

### 5. 조건부 렌더링 로직 오류
```jsx
// ❌ 잘못된 falsy 체크로 인해 이름이 있어도 fallback 표시
{memorial.name === '이름' ? '이름 미등록' : memorial.name}  // 이름이 "이름"이면 미등록으로 오인

// ❌ null 체크 대신 truthy 체크
{memorial.name || '이름 미등록'}  // 빈 문자열이나 0이면 fallback
```

---

## ✅ 상세 개선 요구사항

### A. 프론트엔드 (모바일 앱)

**파일: `MobileHome.jsx` (또는 최근 방문 추모관 리스트 컴포넌트)**

1. **API 응답 실제 필드명 확인**
   - 네트워크 탭 또는 콘솔에서 `/api/memorials/recent` (또는 해당 엔드포인트) 응답 원본 확인
   - `console.log('memorial:', JSON.stringify(memorial, null, 2))` 로 각 필드 확인
   - 이름이 들어있는 정확한 경로 파악 (예: `memorial.deceased_name`, `memorial.honoree.name` 등)

2. **필드 접근 경로 수정**
   ```jsx
   // 방어적 접근 - 여러 가능성 대응
   const displayName =
     memorial?.deceased_name ||
     memorial?.deceasedName ||
     memorial?.honoree?.name ||
     memorial?.name ||
     null;

   // 렌더링
   <h4>
     {displayName ? `故 ${displayName}` : '故 · 이름을 등록해주세요'}
   </h4>
   ```

3. **Fallback 문구 개선**
   - ❌ `故 이름 미등록` (부정적, 사무적)
   - ✅ `故 · 이름을 등록해주세요` (친절한 안내)
   - ✅ 또는 이름 없는 카드는 아예 표시하지 않기 (필터링)

4. **디버깅 로그 추가 (임시)**
   ```jsx
   useEffect(() => {
     if (memorials?.length && memorials.every(m => !getName(m))) {
       console.warn('[MemorialList] 모든 항목의 이름이 없음:', memorials);
     }
   }, [memorials]);
   ```

### B. 백엔드/API

1. **응답 스키마 문서화**
   - `/api/memorials/recent` 응답 예시를 `API_SPEC.md`에 명시
   - 필드명, 타입, 필수 여부 명확화

2. **필드명 통일**
   - 프로젝트 컨벤션에 맞게 통일 (프로젝트가 camelCase면 응답도 camelCase)
   - `serializer` 또는 `response DTO`에서 명시적 변환

3. **응답 예시 (권장 스키마)**
   ```json
   {
     "memorials": [
       {
         "id": "mem_abc123",
         "deceasedName": "홍길동",
         "profileImageUrl": "https://...",
         "messageCount": 12,
         "visitCount": 45,
         "lastVisitedAt": "2026-07-04T12:33:00Z"
       }
     ]
   }
   ```

### C. QA 체크리스트

- [ ] DB에 이름이 있는 케이스 → 카드에 정상 표시 확인
- [ ] DB에 이름이 없는 케이스 → 친절한 안내 문구 표시 확인
- [ ] 이름에 특수문자·긴 이름 포함된 케이스 → 잘림 없이 표시 확인
- [ ] 앱 재시작 후에도 정상 표시 (캐시 이슈 없음) 확인
- [ ] 다른 리스트 화면에도 동일 버그 없는지 확인 (앨범, 커뮤니티, 내 정보 등)

---

## 🚀 우선순위

**P0 (즉시 수정 필요)**
서비스 첫인상을 결정하는 홈 화면 핵심 UI이며, 감성적 서비스 특성상 "미등록" 문구가 유족에게 상처가 될 수 있음.

---

## 📎 참고

- 관련 파일: `ui_kits/mobile/MobileHome.jsx:56` (최근 방문한 추모관 섹션)
- 관련 파일: `design_handoff_eruso_platform/mobile_app/MobileHome.jsx`
- API 스펙: `design_handoff_eruso_platform/API_SPEC.md`
- 스크린샷: 홈 화면 4개 카드 전부 `故 이름 미등록` 표시

## 💬 개발자에게 전달할 한 줄 요약

> **홈 화면 "최근 방문한 추모관" 리스트에서 DB에 저장된 고인 이름이 표시되지 않고 fallback 문구만 나타남. 필드명 매핑 확인 후 실제 이름이 렌더링되도록 수정 요청. Fallback 문구도 "故 이름 미등록" → "故 · 이름을 등록해주세요"로 개선 부탁드립니다.**
