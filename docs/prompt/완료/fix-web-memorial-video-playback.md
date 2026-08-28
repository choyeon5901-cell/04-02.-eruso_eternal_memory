# 🔧 개선 요청: 웹 공개 추모관 - 배경 영상 재생 누락 버그

## 📋 이슈 요약

**증상:**
모바일 앱에서 추모관 배경 영상을 정상적으로 등록했음에도, **웹 공개 추모관(`https://erum2026.co.kr/memorial/{id}/view`)** 접속 시 배경 영상이 재생되지 않고 **정적 이미지(스틸컷/썸네일 또는 배경 사진)만 표시**됨.

**첨부 스크린샷 (`erum2026.co.kr/memorial/62/view`):**
- 상단 히어로 영역에 고인 정보 정상 표시 (`故 건축 님 / 1958년 3월 12일 ~ 2024년 5월 18일 · 향년 66세`)
- 우측 배경에 인물 이미지가 **정지 상태**로 노출
- 앱에서 등록한 **배경 영상은 로드/재생되지 않음**
- 하단 스토리 섹션 정상

**영향:**
- 앱과 웹 간 콘텐츠 일관성 붕괴 (앱에서 등록한 자산이 웹에서 사라짐)
- 유족이 정성껏 등록한 영상이 방문객에게 전달되지 않음
- 감성적 서비스에서 **정적 사진 vs 움직이는 영상**의 차이는 몰입감 크게 좌우

---

## 🔍 원인 추정 (개발자 확인 필요)

### 1. API 응답 필드 누락/오류 (가장 유력)
- 앱 API 응답에는 `background_video_url` 포함
- 웹 API 응답에는 해당 필드 누락 또는 다른 이름 사용
- 두 클라이언트가 서로 다른 응답 스키마를 받고 있을 가능성

```json
// 앱 API 응답 (정상)
{
  "id": 62,
  "backgroundImageUrl": "...",
  "backgroundVideoUrl": "https://cdn.erum.co.kr/videos/62.mp4"  ✅
}

// 웹 API 응답 (누락 추정)
{
  "id": 62,
  "backgroundImageUrl": "...",
  // backgroundVideoUrl 필드 자체가 없거나 null
}
```

### 2. 웹 히어로 컴포넌트 자체가 영상 렌더링 미구현
- 웹 히어로가 `<img>` 태그만 사용하고 `<video>` 태그 렌더링 분기 없음
- 앱과 웹이 별도 코드베이스라 웹만 영상 기능이 누락된 상태

```jsx
// ❌ 웹 히어로 (추정)
<img src={memorial.backgroundImageUrl} />

// ✅ 개선 필요
{memorial.backgroundVideoUrl ? (
  <video src={memorial.backgroundVideoUrl} autoPlay loop muted playsInline />
) : (
  <img src={memorial.backgroundImageUrl} />
)}
```

### 3. 영상 파일 저장 경로/버킷 접근 권한 이슈
- 앱은 프라이빗 버킷 signed URL로 재생 가능
- 웹은 signed URL 발급 로직 없이 public URL만 시도 → 403/404 발생
- 브라우저 콘솔에 CORS 또는 403 에러 확인 필요

### 4. 영상 포맷 호환성 이슈
- 앱: 모바일 코덱 (HEVC, H.265) 지원
- 웹: H.265 브라우저 지원 제한적 → 재생 실패
- 서버에서 H.264/mp4로 트랜스코딩 파이프라인 필요

### 5. 배경 영상 필드는 있으나 웹에서 조건부 분기 오류
- `backgroundType: 'video' | 'image'` 같은 판별 필드를 잘못 읽고 있음
- 앱에서 `video`로 저장했으나 웹에서는 항상 `image` 분기로만 진입

### 6. Autoplay 정책으로 재생 실패 (표시는 되지만 정지)
- 브라우저 정책상 `muted` 없이는 자동 재생 불가
- 영상은 로드되지만 첫 프레임만 정지 상태로 보임 → 사용자는 이미지로 오인

---

## ✅ 상세 개선 요구사항

### A. API 응답 스펙 통일 (P0)

**요구사항:**
- 앱과 웹이 사용하는 추모관 상세 API 응답 스키마를 완전히 동일하게 정렬
- 백엔드에서 배경 영상 필드를 반드시 포함

**권장 응답 스키마:**
```json
{
  "id": 62,
  "deceasedName": "건축",
  "hero": {
    "backgroundType": "video",          // 'video' | 'image'
    "backgroundImageUrl": "https://...",
    "backgroundVideoUrl": "https://cdn.erum.co.kr/videos/62.mp4",
    "backgroundVideoPoster": "https://...",  // 영상 로딩 전 표시할 스틸컷
    "portraitUrl": "https://..."
  },
  ...
}
```

**QA:**
- 앱 API 응답과 웹 API 응답을 나란히 비교 (`diff`)
- 배경 영상이 등록된 추모관 ID로 두 응답 모두 `backgroundVideoUrl`이 반드시 존재해야 함

### B. 웹 히어로 컴포넌트에 영상 렌더링 추가 (P0)

**파일 추정:**
- `web_platform/MemorialHero.jsx` 또는 `ScreenMemorialDetail.jsx`

**구현 예시:**
```jsx
function MemorialHero({ memorial }) {
  const { backgroundVideoUrl, backgroundImageUrl, backgroundVideoPoster } = memorial.hero;

  return (
    <section className="memorial-hero">
      {backgroundVideoUrl ? (
        <video
          className="hero-media"
          src={backgroundVideoUrl}
          poster={backgroundVideoPoster || backgroundImageUrl}
          autoPlay
          loop
          muted            // 자동재생 필수 조건
          playsInline      // iOS 인라인 재생 필수
          preload="metadata"
          onError={(e) => {
            console.warn('[MemorialHero] 영상 로드 실패, 이미지로 fallback', e);
            // 상태 관리로 이미지 fallback 처리
          }}
        />
      ) : (
        <img
          className="hero-media"
          src={backgroundImageUrl}
          alt={`故 ${memorial.deceasedName} 배경`}
        />
      )}
      {/* 인물 정보 오버레이 */}
      <div className="hero-overlay">...</div>
    </section>
  );
}
```

**필수 속성 정리:**
| 속성 | 필요성 | 이유 |
|------|-------|------|
| `autoPlay` | ✅ | 방문 즉시 영상 재생 |
| `loop` | ✅ | 무한 반복으로 배경 느낌 유지 |
| `muted` | ✅ | 자동재생 정책 통과 (필수) |
| `playsInline` | ✅ | iOS Safari 인라인 재생 |
| `preload="metadata"` | 권장 | 초기 로드 부하 감소 |
| `poster` | 권장 | 영상 로딩 중 스틸컷 표시로 UX 매끄러움 |

### C. 영상 파일 트랜스코딩 파이프라인 (P1)

**문제 예방:**
- 앱에서 업로드된 원본은 다양한 코덱(HEVC/H.265/AV1 등)
- 웹 브라우저 호환성을 위해 서버에서 자동 트랜스코딩

**권장 스펙:**
- **컨테이너**: `.mp4`
- **비디오 코덱**: H.264 (Baseline or Main Profile)
- **오디오 코덱**: AAC (또는 무음 제거)
- **해상도**: 원본 유지 또는 최대 1080p
- **비트레이트**: 2-4Mbps (배경 영상용으로 적절)
- **길이**: 필요 시 최대 30초로 제한 (배경 영상 특성)

**추가 자산 자동 생성:**
- 영상 첫 프레임을 `poster` 이미지로 자동 추출·저장
- 저사양 대체 스트림(720p) 병행 제공 (선택)

### D. 접근 권한 및 CDN 설정 (P1)

- 배경 영상 저장 버킷은 **public read** 또는 signed URL 발급 로직 구현
- CDN CORS 헤더 설정: `Access-Control-Allow-Origin: *` (또는 도메인 화이트리스트)
- `Content-Type: video/mp4` 정확히 설정
- Range 요청(206 Partial Content) 지원 필수 (탐색/스트리밍용)

### E. 폴백 UX (P1)

**영상 로드 실패 시 자연스러운 폴백:**
```jsx
const [videoFailed, setVideoFailed] = useState(false);

const showVideo = backgroundVideoUrl && !videoFailed;

{showVideo ? (
  <video onError={() => setVideoFailed(true)} .../>
) : (
  <img src={backgroundImageUrl} />
)}
```

**Poster 활용:**
- 영상이 로드되기 전에도 poster 이미지가 보이므로, 로딩 지연 시 빈 화면 없음
- Poster는 반드시 영상 첫 프레임 또는 대표 이미지로 설정

### F. 개발자 도구 디버깅 체크리스트

**브라우저 콘솔에서 확인:**
```js
// 1. API 응답에 영상 URL이 있는가?
console.log(window.__MEMORIAL_DATA__);

// 2. 영상 태그가 DOM에 있는가?
document.querySelectorAll('video');

// 3. 영상 로드 상태
const v = document.querySelector('video');
console.log({
  src: v?.src,
  readyState: v?.readyState,  // 4가 정상
  networkState: v?.networkState,
  error: v?.error
});
```

**네트워크 탭에서 확인:**
- 영상 URL 요청 상태 코드 (200 정상 / 403·404 권한·경로 오류 / CORS 오류)
- `Content-Type: video/mp4` 여부
- Range 요청 `206 Partial Content` 응답 여부

---

## 🧪 QA 체크리스트

- [ ] 앱에서 배경 영상 등록 → 웹 공개 추모관 접속 시 영상 자동 재생 확인
- [ ] 영상이 등록되지 않은 추모관 → 기존처럼 이미지 정상 표시
- [ ] iOS Safari, Android Chrome, PC Chrome/Edge/Safari 모든 브라우저 재생 확인
- [ ] 영상 파일이 큰 경우 로딩 중 poster 이미지 정상 표시
- [ ] 네트워크 느린 환경에서 이미지 fallback 정상 동작
- [ ] 영상 URL 403/404 발생 시 이미지 fallback 정상 동작
- [ ] 앱 API 응답과 웹 API 응답의 `hero` 스키마 완전 동일
- [ ] 여러 추모관에서 반복 재현 테스트 (해당 이슈가 특정 추모관에서만 발생하는지 확인)

---

## 🚀 우선순위

| 항목 | 우선순위 | 사유 |
|------|---------|------|
| A. API 응답 스펙 통일 | **P0** | 근본 원인 |
| B. 웹 히어로에 `<video>` 렌더링 | **P0** | 웹에서 재생 안 되는 핵심 원인 |
| C. 트랜스코딩 파이프라인 | P1 | 브라우저 호환성 · 향후 안정성 |
| D. CDN/CORS 설정 | P1 | 재생 실패의 흔한 원인 |
| E. 폴백 UX | P1 | 실패 시에도 매끄러운 경험 |

---

## 📎 참고

- **관련 URL**: `https://erum2026.co.kr/memorial/{id}/view`
- **관련 파일 추정**:
  - `web_platform/MemorialHero.jsx` (또는 상단 히어로 컴포넌트)
  - `web_platform/ScreenMemorialDetail.jsx`
  - 백엔드 memorial API 응답 시리얼라이저
- **연관 이슈**: 앱↔웹 데이터 스키마 불일치가 지속 발생 → **API 응답 스펙 문서 (`API_SPEC.md`)** 단일 소스로 통일 관리 권장

---

## 💬 개발자에게 전달할 한 줄 요약

> **웹 공개 추모관에서 앱으로 등록한 배경 영상이 재생되지 않고 정지 이미지만 표시됨. 원인은 (1) 웹 히어로 컴포넌트에 `<video>` 태그 렌더링 분기 자체가 없거나, (2) 웹 API 응답에 `backgroundVideoUrl` 필드가 누락된 것으로 추정. `autoPlay + muted + playsInline + loop` 속성으로 인라인 자동재생 구현하고, 실패 시 이미지 fallback도 함께 부탁드립니다. 브라우저 호환을 위해 서버에서 H.264 mp4 자동 트랜스코딩 파이프라인도 함께 검토 부탁드립니다.**
