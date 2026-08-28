# 이루소 3D 봉안당 파라메트릭 제너레이터
## 운영 및 사용자 메뉴얼 v1.0

---

## 목차

1. [시스템 개요](#1-시스템-개요)
2. [기술 스택 및 아키텍처](#2-기술-스택-및-아키텍처)
3. [설치 및 로컬 실행](#3-설치-및-로컬-실행)
4. [Cloudflare Pages 배포](#4-cloudflare-pages-배포)
5. [URL 및 엔드포인트 가이드](#5-url-및-엔드포인트-가이드)
6. [사용자 가이드 — 메인 빌더](#6-사용자-가이드--메인-빌더)
7. [임베드 가이드 — 다른 웹서비스에 삽입](#7-임베드-가이드--다른-웹서비스에-삽입)
8. [postMessage API 레퍼런스](#8-postmessage-api-레퍼런스)
9. [URL 파라미터 레퍼런스](#9-url-파라미터-레퍼런스)
10. [JSON 설정 스키마](#10-json-설정-스키마)
11. [운영 가이드](#11-운영-가이드)
12. [파일 구조](#12-파일-구조)
13. [알려진 제한사항 및 FAQ](#13-알려진-제한사항-및-faq)

---

## 1. 시스템 개요

이루소 3D 봉안당 파라메트릭 제너레이터는 봉안당(납골당) 공간을 3D로 시각화하고, 안치단의 공석·만석·예약 현황을 실시간으로 확인할 수 있는 웹 기반 도구입니다.

### 주요 기능

| 기능 | 설명 |
|------|------|
| **3D 공간 생성** | 행·열 파라미터 입력으로 봉안당 공간을 즉시 3D 렌더링 |
| **안치단 인터랙션** | 마우스 호버 하이라이트, 클릭 시 안치자 정보 상세 표시 |
| **상태 시각화** | 공석(초록) / 만석(빨강) / 예약(골드) / 선택(파랑) 색상 구분 |
| **4가지 인테리어 테마** | 대리석 / 다크우드 / 글라스 / 골드 실시간 전환 |
| **조명 제어** | 온도(차가운~따뜻한) 및 세기 슬라이더로 분위기 조절 |
| **골드 발광 이펙트** | 이루소 브랜드 골드 `#bfa054` 펄스 포인트라이트 |
| **카메라 뷰** | 자유 시점 + 초기화 / 상단 뷰 / 정면 뷰 / 선택 위치 Fly-to |
| **코드 임베드 출력** | 현재 설정을 iframe / Script / JSON 3가지 방식으로 즉시 출력 |
| **외부 서비스 임베드** | 어느 웹사이트에나 2줄 코드로 3D 뷰어 삽입 가능 |
| **postMessage API** | 외부 페이지에서 iframe 내 뷰어를 실시간 제어 |

---

## 2. 기술 스택 및 아키텍처

```
┌─────────────────────────────────────────────┐
│              클라이언트 (브라우저)              │
│                                             │
│  Three.js r0.158.0 (CDN importmap)          │
│  ├─ WebGLRenderer + ACESFilmic ToneMapping  │
│  ├─ InstancedMesh (단일 Draw Call 렌더링)    │
│  ├─ OrbitControls (자유시점 카메라)           │
│  └─ Raycaster (마우스 인터랙션)               │
└──────────────────┬──────────────────────────┘
                   │ HTTP
┌──────────────────▼──────────────────────────┐
│          Hono 백엔드 (Cloudflare Workers)     │
│                                             │
│  GET /              메인 빌더 UI             │
│  GET /viewer        독립 3D 뷰어 페이지      │
│  GET /embed-demo    임베드 데모 페이지        │
│  GET /api/slots     안치단 데이터 API         │
│  GET /static/*      정적 파일 서빙            │
│  GET /favicon.ico   파비콘 (base64 인라인)    │
└─────────────────────────────────────────────┘
```

### 의존성

```json
{
  "dependencies": {
    "hono": "^4.12.23"
  },
  "devDependencies": {
    "@hono/vite-build": "^1.2.0",
    "@hono/vite-dev-server": "^0.25.2",
    "vite": "^6.3.5",
    "wrangler": "^4.4.0"
  }
}
```

- **Three.js 0.158.0**: CDN importmap 방식 (번들 미포함, 약 67KB 번들 유지)
- **InstancedMesh**: 수백~수천 개 안치단을 단일 GPU Draw Call로 렌더링 (성능 90% 절감)
- **Cloudflare Workers Runtime**: Node.js API 미지원, Web API 기반 실행

---

## 3. 설치 및 로컬 실행

### 사전 요구사항

- Node.js 18 이상
- npm 9 이상

### 설치

```bash
# 1. 압축 해제 (다운로드한 경우)
tar -xzf iruiso-3d-generator.tar.gz
cd webapp

# 2. 의존성 설치
npm install
```

### 빌드

```bash
npm run build
# → dist/_worker.js 생성 (~68KB)
```

### 로컬 개발 서버 실행

```bash
# 방법 1: wrangler pages dev (권장 — Cloudflare Workers 환경과 동일)
npx wrangler pages dev dist --ip 0.0.0.0 --port 3000

# 방법 2: PM2로 데몬 실행 (PM2 설치된 경우)
pm2 start ecosystem.config.cjs
pm2 logs webapp --nostream   # 로그 확인

# 방법 3: Vite 개발 서버 (HMR 지원, 단 Cloudflare 환경과 차이 있음)
npm run dev
```

브라우저에서 `http://localhost:3000` 접속

### 서비스 확인

```bash
# 전체 엔드포인트 헬스체크
curl -o /dev/null -w "%{http_code}" http://localhost:3000/           # 200
curl -o /dev/null -w "%{http_code}" http://localhost:3000/viewer     # 200
curl -o /dev/null -w "%{http_code}" http://localhost:3000/embed-demo # 200
curl -o /dev/null -w "%{http_code}" http://localhost:3000/api/slots  # 200
```

---

## 4. Cloudflare Pages 배포

### Cloudflare 계정 준비

1. [Cloudflare Dashboard](https://dash.cloudflare.com) 접속
2. Workers & Pages → Create application → Pages 선택

### wrangler CLI 배포

```bash
# 1. Cloudflare 로그인
npx wrangler login

# 2. Pages 프로젝트 생성 (최초 1회)
npx wrangler pages project create iruiso-3d-generator

# 3. 빌드 + 배포
npm run deploy
# = npm run build && wrangler pages deploy

# 4. 특정 프로젝트명 지정 시
npm run build
npx wrangler pages deploy dist --project-name iruiso-3d-generator
```

### 배포 후 URL 확인

```
https://iruiso-3d-generator.pages.dev
```

### 환경 변수 (필요 시)

```bash
# Cloudflare Dashboard → Settings → Environment variables
# 또는 wrangler secret
npx wrangler secret put MY_SECRET
```

> ⚠️ **현재 버전은 외부 환경 변수를 사용하지 않습니다.** 안치단 데이터는 `/api/slots`에서 랜덤 생성됩니다. 실 운영 시 DB 연동이 필요합니다 (하단 [운영 가이드](#11-운영-가이드) 참조).

---

## 5. URL 및 엔드포인트 가이드

### 페이지 라우트

| URL | 설명 | 용도 |
|-----|------|------|
| `GET /` | 메인 빌더 UI | 관리자/설계자가 공간을 설계하고 임베드 코드를 생성하는 도구 |
| `GET /viewer` | 독립 3D 뷰어 | iframe src용. URL 파라미터로 설정 주입. 외부 사이트에 삽입 |
| `GET /embed-demo` | 임베드 데모 | 임베드 방법 시연 페이지. 테마 실시간 전환 테스트 가능 |

### API 엔드포인트

| URL | 메서드 | 설명 |
|-----|--------|------|
| `/api/slots` | GET | 안치단 현황 데이터 반환. CORS 허용 (외부 도메인에서도 호출 가능) |

**`/api/slots` 요청 파라미터**

| 파라미터 | 타입 | 기본값 | 설명 |
|---------|------|--------|------|
| `cols` | number | 8 | 가로 열 수 |
| `rows` | number | 5 | 세로 행 수 |
| `zone` | string | "A" | 구역명 |

**`/api/slots` 응답 예시**

```json
{
  "zone": "A",
  "rows": 5,
  "cols": 8,
  "total": 40,
  "slots": [
    {
      "id": "A_1-1",
      "row": 1,
      "col": 1,
      "status": "occupied",
      "name": "김영수",
      "dob": "1945.03.12",
      "dod": "2018.07.24",
      "note": null
    },
    {
      "id": "A_1-2",
      "row": 1,
      "col": 2,
      "status": "vacant",
      "name": null,
      "dob": null,
      "dod": null,
      "note": null
    },
    {
      "id": "A_1-3",
      "row": 1,
      "col": 3,
      "status": "reserved",
      "name": null,
      "dob": null,
      "dod": null,
      "note": "예약 완료"
    }
  ]
}
```

**안치단 상태값 (`status`)**

| 값 | 색상 | 설명 |
|----|------|------|
| `vacant` | 🟢 초록 `#4ade80` | 공석 — 안치 가능 |
| `occupied` | 🔴 빨강 `#f87171` | 만석 — 안치 완료 |
| `reserved` | 🟡 골드 `#bfa054` | 예약 — 계약 완료, 미안치 |
| `selected` | 🔵 파랑 `#60a5fa` | 사용자가 선택한 안치단 (UI 전용) |

### 정적 파일

| URL | 파일 | 설명 |
|-----|------|------|
| `/static/style.css` | `public/static/style.css` | 전체 UI 스타일 |
| `/static/app.js` | `public/static/app.js` | 메인 빌더 앱 (Three.js 포함) |
| `/static/iruiso-viewer.js` | `public/static/iruiso-viewer.js` | 독립 임베드 스크립트 |
| `/favicon.ico` | base64 인라인 | 골드 다이아몬드 아이콘 |

---

## 6. 사용자 가이드 — 메인 빌더

메인 페이지(`/`)는 봉안당 공간을 설계하고 임베드 코드를 생성하는 도구입니다.

### 화면 구성

```
┌─────────── 헤더 ────────────────────────────────┐
│  ✦ 이루소 3D Generator    ⬡ 코드 출력 & 임베드   │
├──────────────┬──────────────────────────────────┤
│              │                                  │
│  좌측 패널   │         3D 뷰포트                 │
│              │                                  │
│  §1 공간     │   [⟳] [▤] [▦] [✈]  ← 카메라 툴바 │
│  파라미터    │                                  │
│              │   안치단 3D 렌더링                │
│  §2 안치     │   (클릭/호버 인터랙션)             │
│  현황        │                                  │
│              │   [구역명 오버레이]               │
│  §3 인테리어 │                                  │
│  테마        │                                  │
│              │                                  │
│  §4 안치단   │                                  │
│  정보        │                                  │
└──────────────┴──────────────────────────────────┘
```

---

### §1 공간 파라미터 설정

| 항목 | 범위 | 기본값 | 설명 |
|------|------|--------|------|
| **구역명** | 텍스트 | 제1동 3층 A구역 | 뷰포트 하단에 표시되는 구역 레이블 |
| **가로 열** | 1 ~ 30 | 8 | 수평 방향 안치단 개수 |
| **세로 행** | 1 ~ 20 | 5 | 수직 방향 안치단 개수 |
| **안치단 폭** | 20 ~ 100 cm | 40 cm | 개별 안치단의 가로 크기 |
| **안치단 높이** | 20 ~ 100 cm | 45 cm | 개별 안치단의 세로 크기 |
| **간격** | 0 ~ 30 cm | 5 cm | 안치단 사이 여백 |

> **🏗️ 3D 공간 생성** 버튼을 누르면 입력값으로 3D 공간이 즉시 재생성됩니다.

---

### §2 안치 현황 패널

생성된 공간의 상태별 집계를 표시합니다.

- **공석 / 만석 / 예약** 개수 실시간 표시
- **선택됨**: 현재 클릭하여 선택된 안치단 수 (0 또는 1)
- **만석률 게이지**: 전체 대비 만석 비율 시각화
  - 예: `만석률 45% (18/40기)`

---

### §3 인테리어 테마

#### 테마 선택

| 테마 | 재질 특성 | 분위기 |
|------|-----------|--------|
| **대리석** (marble) | 밝은 회색, 낮은 금속성, 중간 거칠기 | 고전적, 밝고 청결 |
| **다크우드** (darkwood) | 어두운 갈색, 낮은 금속성, 높은 거칠기 | 따뜻하고 고급스러운 목재 |
| **글라스** (glass) | 반투명 청색, 중간 금속성, 매끄러운 표면 | 현대적, 투명 유리 질감 |
| **골드** (gold) | 금색, 높은 금속성, 낮은 거칠기 | 최고급, 금속 광택 |

현재 선택된 테마는 카드 우상단에 **✓** 체크마크로 표시됩니다.

#### 조명 슬라이더

| 슬라이더 | 범위 | 동작 |
|---------|------|------|
| **조명 온도** | 0(차가운 ❄) ~ 100(따뜻한 🔆) | 조명 색온도 실시간 변경. 65 이상 = 따뜻함, 35 미만 = 차가움 |
| **조명 세기** | 10% ~ 200% | 전체 조명 강도 비례 조절 |

#### 골드 발광 이펙트

체크박스 ON 시:
- 이루소 브랜드 골드(`#bfa054`) 포인트라이트 활성화
- 상단/하단 골드 트림몰딩 발광
- 포인트라이트가 사인파로 펄스(밝아졌다 어두워짐)

---

### 카메라 조작

#### 마우스/터치 컨트롤

| 동작 | 마우스 | 터치 |
|------|--------|------|
| **회전** | 좌클릭 + 드래그 | 1손가락 스와이프 |
| **줌** | 스크롤 휠 | 2손가락 핀치 |
| **패닝** | 우클릭 + 드래그 | 2손가락 이동 |

> 카메라에 **댐핑(관성)** 이 적용되어 자연스럽게 멈춥니다.

#### 툴바 버튼

| 버튼 | 기능 |
|------|------|
| **⟳** | 카메라 기본 시점으로 초기화 |
| **▤** | 상단에서 내려다보는 뷰 (조감도) |
| **▦** | 정면에서 바라보는 뷰 |
| **✈** (골드) | 선택된 안치단으로 카메라 부드럽게 이동 (Fly-to) |

---

### 안치단 인터랙션

#### 호버 (마우스 올리기)
- 해당 안치단이 밝게 하이라이트
- 상단에 툴팁 표시: `ID · 상태 · 안치자명`

#### 클릭 (선택)
- 안치단이 파란색(`#60a5fa`)으로 전환
- 좌측 **§4 안치단 정보** 패널에 상세 정보 표시:
  - ID, 상태, 위치(행/열)
  - 만석인 경우: 안치자명, 생년월일, 기일
  - 예약인 경우: 비고
- 같은 안치단 다시 클릭 시 선택 해제

---

### 코드 출력 & 임베드 모달

헤더의 **⬡ 코드 출력 & 임베드** 버튼 또는 `Esc` 키로 닫기.

모달은 3개의 탭으로 구성됩니다.

---

## 7. 임베드 가이드 — 다른 웹서비스에 삽입

### 방법 A: iframe 방식 (가장 단순)

HTML에 `<iframe>` 태그 하나를 붙여넣습니다. 별도 설치 없이 즉시 동작합니다.

```html
<iframe
  src="https://your-domain.pages.dev/viewer?cols=8&rows=5&width=40&height=45&gap=5&zone=봉안당&theme=marble&lt=65&li=100&gfx=1"
  width="100%"
  height="500"
  style="border:none;border-radius:12px"
  title="이루소 3D 봉안당 뷰어"
></iframe>
```

#### iframe 크기 프리셋

| 프리셋 | width | height | 용도 |
|--------|-------|--------|------|
| 전체너비 500px | 100% | 500px | 일반 웹페이지 삽입 (권장) |
| 800×500 | 800px | 500px | 고정 폭 레이아웃 |
| 600×400 | 600px | 400px | 컴팩트 배치 |
| 전체화면 | 100% | 100vh | 랜딩 페이지 히어로 섹션 |
| 커스텀 | 직접 입력 | 직접 입력 | 자유 설정 |

---

### 방법 B: Script 방식 (프레임워크 연동)

React, Vue, Svelte 등 모든 프레임워크와 호환됩니다.

#### Step 1 — 마운트 대상 div 추가

```html
<div id="iruiso-viewer"
     data-cols="8"
     data-rows="5"
     data-width="40"
     data-height="45"
     data-gap="5"
     data-zone="봉안당"
     data-theme="marble"
     data-lt="65"
     data-li="100"
     data-gfx="1"
     style="width:100%;height:500px">
</div>
```

#### Step 2 — 스크립트 삽입 (`</body>` 직전)

```html
<script
  src="https://your-domain.pages.dev/static/iruiso-viewer.js"
  data-base="https://your-domain.pages.dev"
></script>
```

> `data-base` 속성은 뷰어 서버 주소입니다. 배포된 도메인으로 반드시 변경하세요.

#### Step 3 — JavaScript API 제어 (선택사항)

스크립트 로드 후 `window.IruisoViewer` 객체를 통해 제어할 수 있습니다.

```javascript
// 테마 변경
IruisoViewer.setTheme('gold')        // marble | darkwood | glass | gold

// 골드 발광 이펙트 제어
IruisoViewer.setGoldFx(true)         // true | false

// 조명 온도 변경 (0=차가운, 100=따뜻한)
IruisoViewer.setLightTemp(80)

// 조명 세기 변경 (10~200)
IruisoViewer.setLightInt(120)

// 뷰어 강제 재로드
IruisoViewer.reload()

// 안치단 선택 이벤트 수신
document.getElementById('iruiso-viewer')
  .addEventListener('iruiso:select', function(e) {
    console.log('선택된 안치단:', e.detail)
    // e.detail = { id, row, col, status, name, dob, dod, note }
  })
```

#### 다중 뷰어 마운트

페이지 내에 여러 봉안당 구역을 동시에 표시할 수 있습니다.

```html
<!-- 구역 A -->
<div id="iruiso-viewer-zoneA"
     data-cols="10" data-rows="6" data-zone="제1동 A구역" data-theme="marble"
     style="width:100%;height:400px"></div>

<!-- 구역 B -->
<div id="iruiso-viewer-zoneB"
     data-cols="8" data-rows="5" data-zone="제1동 B구역" data-theme="darkwood"
     style="width:100%;height:400px"></div>

<script src="https://your-domain/static/iruiso-viewer.js"
        data-base="https://your-domain"></script>
```

> `id^="iruiso-viewer"` 패턴의 모든 요소 또는 `data-iruiso` 속성이 있는 요소가 자동 마운트됩니다.

---

### 방법 C: JSON 설정 저장/불러오기

현재 빌더의 설정 전체를 JSON으로 저장하고, 나중에 불러와 동일한 설정을 복원할 수 있습니다.

#### JSON 내보내기

**코드 출력 모달** → **설정값(JSON)** 탭에서 복사

```json
{
  "cols": 8,
  "rows": 5,
  "width": 40,
  "height": 45,
  "gap": 5,
  "zone": "제1동 3층 A구역",
  "theme": "marble",
  "lightTemp": 65,
  "lightInt": 100,
  "goldEffect": true
}
```

#### JSON 불러오기

1. **설정값(JSON)** 탭 → **📂 JSON 설정 불러오기** 버튼 클릭
2. 텍스트 박스에 JSON 붙여넣기
3. **✓ 적용** 버튼 클릭 → 설정 즉시 반영 후 3D 공간 재생성

---

## 8. postMessage API 레퍼런스

iframe 외부 페이지에서 `contentWindow.postMessage()`를 통해 뷰어를 실시간 제어합니다.

### 메시지 형식

```javascript
iframe.contentWindow.postMessage({
  type: 'IRUISO_CMD',    // 필수 — 이 값이어야 처리됨
  cmd: '명령어',          // 아래 명령 목록 참조
  value: 값              // 명령에 따라 다름
}, '*')
```

### 명령 목록

| `cmd` | `value` 타입 | 예시 | 설명 |
|-------|-------------|------|------|
| `setTheme` | string | `'gold'` | 테마 변경. `marble\|darkwood\|glass\|gold` |
| `setGoldFx` | boolean | `true` | 골드 발광 이펙트 ON/OFF |
| `setLightTemp` | number | `80` | 조명 온도. 0 ~ 100 |
| `setLightInt` | number | `150` | 조명 세기. 10 ~ 200 |
| `reload` | (없음) | — | 안치단 데이터 재로드 및 전체 재렌더링 |

### 실사용 예시

```html
<!-- 외부 페이지 -->
<iframe id="my-viewer"
  src="https://your-domain/viewer?cols=8&rows=5&theme=marble"
  width="100%" height="500" style="border:none">
</iframe>

<button onclick="changeTheme('gold')">골드 테마</button>
<button onclick="changeTheme('marble')">대리석 테마</button>

<script>
function changeTheme(name) {
  document.getElementById('my-viewer').contentWindow.postMessage(
    { type: 'IRUISO_CMD', cmd: 'setTheme', value: name },
    '*'
  )
}

// 로드 완료 후 골드 이펙트 켜기
document.getElementById('my-viewer').addEventListener('load', function() {
  this.contentWindow.postMessage(
    { type: 'IRUISO_CMD', cmd: 'setGoldFx', value: true },
    '*'
  )
})
</script>
```

---

## 9. URL 파라미터 레퍼런스

`/viewer` 페이지는 URL 파라미터로 초기 설정을 받습니다.

```
https://your-domain/viewer?cols=8&rows=5&width=40&height=45&gap=5&zone=봉안당&theme=marble&lt=65&li=100&gfx=1
```

### 파라미터 목록

| 파라미터 | 타입 | 기본값 | 범위 | 설명 |
|---------|------|--------|------|------|
| `cols` | integer | 8 | 1 ~ 30 | 가로 열 수 |
| `rows` | integer | 5 | 1 ~ 20 | 세로 행 수 |
| `width` | integer | 40 | 20 ~ 100 | 안치단 폭 (cm 단위 정수) |
| `height` | integer | 45 | 20 ~ 100 | 안치단 높이 (cm 단위 정수) |
| `gap` | integer | 5 | 0 ~ 30 | 안치단 간격 (cm 단위 정수) |
| `zone` | string | 봉안당 | — | 구역명 (URL 인코딩 가능) |
| `theme` | string | marble | — | `marble\|darkwood\|glass\|gold` |
| `lt` | integer | 65 | 0 ~ 100 | 조명 온도 (LightTemp) |
| `li` | integer | 100 | 10 ~ 200 | 조명 세기 (LightIntensity) |
| `gfx` | string | "1" | — | 골드 발광 이펙트. `"1"` = ON, `"0"` = OFF |

### URL 예시

```bash
# 기본값으로 뷰어 열기
https://your-domain/viewer

# 대형 공간 (12열 × 8행) 골드 테마
https://your-domain/viewer?cols=12&rows=8&theme=gold&gfx=1

# 소형 공간 다크우드, 차가운 조명, 발광 OFF
https://your-domain/viewer?cols=6&rows=4&theme=darkwood&lt=20&li=80&gfx=0

# 특정 구역명 설정 (한글 URL 인코딩)
https://your-domain/viewer?zone=%EC%A0%9C2%EB%8F%99+B%EA%B5%AC%EC%97%AD&cols=10&rows=6
```

---

## 10. JSON 설정 스키마

```typescript
interface IruisoConfig {
  cols:        number;   // 가로 열 수 (1~30)
  rows:        number;   // 세로 행 수 (1~20)
  width:       number;   // 안치단 폭 cm (20~100)
  height:      number;   // 안치단 높이 cm (20~100)
  gap:         number;   // 안치단 간격 cm (0~30)
  zone:        string;   // 구역명
  theme:       'marble' | 'darkwood' | 'glass' | 'gold';
  lightTemp:   number;   // 조명 온도 (0~100)
  lightInt:    number;   // 조명 세기 (10~200)
  goldEffect:  boolean;  // 골드 발광 이펙트
}
```

**완성된 JSON 예시:**

```json
{
  "cols": 10,
  "rows": 6,
  "width": 35,
  "height": 40,
  "gap": 4,
  "zone": "제2동 2층 B구역",
  "theme": "darkwood",
  "lightTemp": 75,
  "lightInt": 110,
  "goldEffect": true
}
```

---

## 11. 운영 가이드

### 서버 운영 (PM2 기준)

```bash
# 서비스 상태 확인
pm2 list

# 로그 확인 (논블로킹)
pm2 logs webapp --nostream

# 서비스 재시작
pm2 restart webapp

# 서비스 중지
pm2 stop webapp

# 코드 변경 후 재배포 절차
npm run build
pm2 restart webapp
```

### 빌드 산출물

```
dist/
└── _worker.js    # Cloudflare Workers 번들 (~68KB)
```

### 실 운영 시 안치단 데이터 연동

현재 `/api/slots`는 랜덤 데이터를 생성합니다. 실제 봉안당 데이터와 연동하려면 `src/index.tsx`의 `/api/slots` 핸들러를 수정합니다.

#### 옵션 1: Cloudflare D1 (SQLite) 연동

```bash
# D1 데이터베이스 생성
npx wrangler d1 create iruiso-production

# wrangler.jsonc에 binding 추가 후 마이그레이션
npx wrangler d1 migrations apply iruiso-production
```

```typescript
// src/index.tsx 수정 예시
app.get('/api/slots', async (c) => {
  const cols = parseInt(c.req.query('cols') || '8')
  const rows = parseInt(c.req.query('rows') || '5')
  const zone = c.req.query('zone') || 'A'

  // D1 쿼리
  const { results } = await c.env.DB.prepare(
    'SELECT * FROM slots WHERE zone = ? AND row <= ? AND col <= ?'
  ).bind(zone, rows, cols).all()

  return c.json({ zone, rows, cols, total: results.length, slots: results })
})
```

#### 옵션 2: 외부 REST API 연동

```typescript
app.get('/api/slots', async (c) => {
  const res = await fetch(`https://api.your-cms.com/slots?zone=${zone}`)
  const data = await res.json()
  return c.json(data)
})
```

### 성능 튜닝

| 파라미터 | 권장 최대 | 메모 |
|---------|-----------|------|
| `cols × rows` (총 안치단 수) | 600기 이하 | InstancedMesh 최적화로 수천 개도 가능하나, API 응답 크기 고려 |
| `width` / `height` | 20~80cm | 너무 작으면 호버 인터랙션 어려움 |
| `gap` | 3~15cm | 0이면 안치단 경계 구분 불가 |

### 브라우저 지원

| 브라우저 | 최소 버전 | 비고 |
|---------|-----------|------|
| Chrome / Edge | 89+ | importmap 지원 필요 |
| Firefox | 108+ | importmap 지원 |
| Safari | 16.4+ | importmap 지원 |
| 모바일 Chrome | 89+ | WebGL 필요 |

> ⚠️ Internet Explorer는 지원하지 않습니다.

### CORS 정책

- `/api/*` — 모든 도메인에서 호출 가능 (CORS 허용)
- `/embed/*` — 모든 도메인에서 호출 가능 (CORS 허용)
- `/viewer` — 모든 도메인의 iframe에서 로드 가능
- `postMessage` — `*` 대상 허용 (보안 강화 필요 시 `targetOrigin` 지정)

---

## 12. 파일 구조

```
webapp/
│
├── src/
│   └── index.tsx              # Hono 메인 앱 엔트리
│                              # └─ 4개 라우트: /, /viewer, /embed-demo, /api/slots
│
├── public/
│   └── static/
│       ├── app.js             # 메인 빌더 UI 전체 로직
│       │                      # └─ Three.js, OrbitControls, Export Modal
│       ├── style.css          # 전체 UI 스타일시트
│       │                      # └─ 다크 테마, 패널, 모달, 테마 버튼
│       ├── iruiso-viewer.js   # 독립 임베드 스크립트 (IIFE)
│       │                      # └─ data-* 속성 자동 마운트, postMessage 중계
│       └── (favicon.ico)      # base64 인라인으로 처리 (파일 불필요)
│
├── dist/                      # 빌드 산출물 (gitignore)
│   └── _worker.js             # Cloudflare Workers 번들
│
├── ecosystem.config.cjs       # PM2 설정 (로컬 개발용 데몬)
├── wrangler.jsonc             # Cloudflare Pages/Workers 설정
├── vite.config.ts             # Vite + @hono/vite-build 설정
├── tsconfig.json              # TypeScript 컴파일러 설정
├── package.json               # 프로젝트 의존성 및 스크립트
└── MANUAL.md                  # 이 문서
```

---

## 13. 알려진 제한사항 및 FAQ

### Q1. 안치단 수를 늘리면 느려지나요?

**A.** Three.js `InstancedMesh`를 사용하여 수천 개의 안치단을 단일 GPU Draw Call로 렌더링합니다. 600기 기준 일반 노트북에서 60fps를 유지합니다. 성능 저하는 안치단 수보다 `/api/slots` API 응답 크기에 영향을 받습니다.

### Q2. 모바일에서도 동작하나요?

**A.** WebGL을 지원하는 모바일 브라우저(Chrome/Safari)에서 동작합니다. 1손가락 회전, 2손가락 줌/패닝을 지원합니다. 단, 고해상도 모바일에서는 배터리 소모가 증가할 수 있습니다.

### Q3. 실제 안치자 데이터를 연동하려면?

**A.** `src/index.tsx`의 `/api/slots` 핸들러를 수정하여 Cloudflare D1, 외부 REST API, 또는 KV Store에서 데이터를 가져오도록 변경합니다. 응답 형식만 동일하면 프론트엔드 수정 없이 연동 가능합니다.

### Q4. 테마를 추가하고 싶습니다.

**A.** `public/static/app.js`와 `src/index.tsx`의 `/viewer` 내부에 있는 `THEMES` 객체에 항목을 추가합니다.

```javascript
const THEMES = {
  // 기존 테마들...
  jade: {
    base: 0x3cb371,        // 기본 색상 (Hex)
    metalness: 0.1,        // 금속성 (0~1)
    roughness: 0.5,        // 거칠기 (0~1)
    emissive: 0x001a00,    // 자체 발광 색상
  }
}
```

메인 빌더 HTML(`src/index.tsx` 또는 `/` 라우트)의 테마 버튼 HTML에도 추가합니다.

### Q5. iframe이 HTTPS 페이지에서 로드되지 않습니다.

**A.** HTTPS 페이지에서는 iframe src도 HTTPS여야 합니다 (Mixed Content 차단). Cloudflare Pages로 배포하면 자동으로 HTTPS가 적용됩니다. 로컬 개발 시에는 `https://` 로컬 인증서 설정이 필요합니다.

### Q6. postMessage가 작동하지 않습니다.

**A.** 다음을 확인하세요:
1. iframe `src`와 postMessage를 보내는 페이지가 **서로 다른 origin**이어야 합니다 (same-origin은 직접 DOM 접근 가능)
2. `type: 'IRUISO_CMD'` 필드가 반드시 포함되어야 합니다
3. 브라우저 콘솔에서 `window.addEventListener('message', console.log)` 로 메시지 수신 확인

### Q7. 빌드 에러가 발생합니다.

```bash
# 캐시 초기화 후 재시도
rm -rf dist .wrangler node_modules
npm install
npm run build
```

### Q8. `wrangler.jsonc`의 `compatibility_date`는 왜 2026-05-03인가요?

**A.** Wrangler v4의 최신 지원 날짜로 설정되어 있습니다. 미래 날짜(`2026-06-01` 등)로 설정하면 Wrangler가 지원하지 않는 런타임 플래그를 활성화하려고 시도하여 오류가 발생합니다. 현재 값이 안정적인 동작을 보장합니다.

---

## 참고 링크

| 항목 | URL |
|------|-----|
| Hono 공식 문서 | https://hono.dev |
| Three.js 문서 | https://threejs.org/docs |
| Cloudflare Pages 가이드 | https://developers.cloudflare.com/pages |
| Wrangler CLI 레퍼런스 | https://developers.cloudflare.com/workers/wrangler |
| InstancedMesh 레퍼런스 | https://threejs.org/docs/#api/en/objects/InstancedMesh |

---

*이루소 3D 봉안당 파라메트릭 제너레이터 v1.0 — 최종 업데이트: 2026-06-11*
