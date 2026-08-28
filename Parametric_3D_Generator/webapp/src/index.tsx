import { Hono } from 'hono'
import { serveStatic } from 'hono/cloudflare-workers'
import { cors } from 'hono/cors'

const app = new Hono()

// CORS - embed용 외부 요청 허용
app.use('/api/*', cors())
app.use('/embed/*', cors())

// Static assets
app.use('/static/*', serveStatic({ root: './public' }))

// favicon — serveStatic은 __STATIC_CONTENT_MANIFEST 없이 실패하므로 base64 직접 응답
const FAVICON_B64 = 'AAABAAEAEBAAAAEAIABoBAAAFgAAACgAAAAQAAAAIAAAAAEAIAAAAAAAAAQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAB5QZP8eUGT/AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAB5QZP9UoL//VKC//x5QZP8AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAB5QZP9UoL//VKC//1Sgv/9UoL//HlBk/wAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAB5QZP9UoL//VKC//1Sgv/9UoL//VKC//1Sgv/8eUGT/AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAB5QZP9UoL//VKC//1Sgv/9UoL//VKC//1Sgv/9UoL//VKC//x5QZP8AAAAAAAAAAAAAAAAAAAAAAAAAAB5QZP9UoL//VKC//1Sgv/9UoL//VKC//1Sgv/9UoL//VKC//1Sgv/9UoL//HlBk/wAAAAAAAAAAAAAAAB5QZP9UoL//VKC//1Sgv/9UoL//VKC//1Sgv/9UoL//VKC//1Sgv/9UoL//VKC//1Sgv/8eUGT/AAAAAAAAAAAeUGT/VKC//1Sgv/9UoL//VKC//1Sgv/9UoL//VKC//1Sgv/9UoL//VKC//1Sgv/9UoL//HlBk/wAAAAAAAAAAAAAAAB5QZP9UoL//VKC//1Sgv/9UoL//VKC//1Sgv/9UoL//VKC//1Sgv/9UoL//HlBk/wAAAAAAAAAAAAAAAAAAAAAAAAAAHlBk/1Sgv/9UoL//VKC//1Sgv/9UoL//VKC//1Sgv/9UoL//HlBk/wAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAeUGT/VKC//1Sgv/9UoL//VKC//1Sgv/9UoL//HlBk/wAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAB5QZP9UoL//VKC//1Sgv/9UoL//HlBk/wAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAHlBk/1Sgv/9UoL//HlBk/wAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAeUGT/HlBk/wAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=='
app.get('/favicon.ico', (c) => {
  const buf = Uint8Array.from(atob(FAVICON_B64), ch => ch.charCodeAt(0))
  return new Response(buf, { headers: { 'Content-Type': 'image/x-icon', 'Cache-Control': 'public,max-age=86400' } })
})

// ────────────────────────────────────────────────────────────
// 1) 메인 제너레이터 (빌더 UI)
// ────────────────────────────────────────────────────────────
app.get('/', (c) => {
  return c.html(`<!DOCTYPE html>
<html lang="ko">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>이루소 | 3D 봉안당 파라메트릭 제너레이터</title>
  <link rel="stylesheet" href="/static/style.css" />
  <script type="importmap">
  {
    "imports": {
      "three": "https://cdn.jsdelivr.net/npm/three@0.158.0/build/three.module.js",
      "three/addons/": "https://cdn.jsdelivr.net/npm/three@0.158.0/examples/jsm/"
    }
  }
  </script>
</head>
<body>
<div id="app-root">

  <!-- HEADER -->
  <header id="app-header">
    <div class="header-logo">
      <span class="logo-mark">✦</span>
      <span class="logo-text">이루소 <em>3D Generator</em></span>
    </div>
    <div class="header-right">
      <span class="header-badge">Parametric Memorial Space v1.0</span>
      <button class="btn-export-header" id="btn-open-export">
        <span>⬡</span> 코드 출력 &amp; 임베드
      </button>
    </div>
  </header>

  <!-- MAIN -->
  <main id="app-main">

    <!-- LEFT PANEL -->
    <aside id="control-panel">

      <!-- §1 공간 파라미터 -->
      <section class="panel-section" id="section-params">
        <h2 class="section-title"><span class="section-icon">⚙</span> 공간 파라미터</h2>
        <div class="field-group">
          <label>구역명</label>
          <input type="text" id="zone-name" value="제1동 3층 A구역" placeholder="예: 제2동 3층 C구역" />
        </div>
        <div class="field-row">
          <div class="field-group">
            <label>가로 열</label>
            <input type="number" id="param-cols" value="8" min="1" max="30" />
          </div>
          <div class="field-group">
            <label>세로 행</label>
            <input type="number" id="param-rows" value="5" min="1" max="20" />
          </div>
        </div>
        <div class="field-row">
          <div class="field-group">
            <label>안치단 폭 (cm)</label>
            <input type="number" id="param-width" value="40" min="20" max="100" />
          </div>
          <div class="field-group">
            <label>안치단 높이 (cm)</label>
            <input type="number" id="param-height" value="45" min="20" max="100" />
          </div>
        </div>
        <div class="field-group">
          <label>간격 (cm)</label>
          <input type="number" id="param-gap" value="5" min="0" max="30" />
        </div>
        <button class="btn-primary" id="btn-generate">🏗️ 3D 공간 생성</button>
      </section>

      <!-- §2 현황 -->
      <section class="panel-section" id="section-legend">
        <h2 class="section-title"><span class="section-icon">📊</span> 안치 현황</h2>
        <div class="legend-list">
          <div class="legend-item"><span class="legend-dot" style="background:#4ade80"></span><span>공석</span><span class="legend-count" id="count-vacant">-</span></div>
          <div class="legend-item"><span class="legend-dot" style="background:#f87171"></span><span>만석</span><span class="legend-count" id="count-occupied">-</span></div>
          <div class="legend-item"><span class="legend-dot" style="background:#bfa054"></span><span>예약</span><span class="legend-count" id="count-reserved">-</span></div>
          <div class="legend-item"><span class="legend-dot" style="background:#60a5fa"></span><span>선택됨</span><span class="legend-count" id="count-selected">0</span></div>
        </div>
        <div class="stats-bar"><div class="stats-fill" id="stats-fill"></div></div>
        <div class="stats-label" id="stats-label">-</div>
      </section>

      <!-- §3 인테리어 테마 -->
      <section class="panel-section" id="section-theme">
        <h2 class="section-title"><span class="section-icon">🎨</span> 인테리어 테마</h2>

        <!-- 테마 카드 선택 -->
        <div class="theme-grid">
          <button class="theme-btn active" data-theme="marble">
            <span class="theme-preview marble-preview"></span>
            <span class="theme-name">대리석</span>
            <span class="theme-check">✓</span>
          </button>
          <button class="theme-btn" data-theme="darkwood">
            <span class="theme-preview darkwood-preview"></span>
            <span class="theme-name">다크우드</span>
            <span class="theme-check">✓</span>
          </button>
          <button class="theme-btn" data-theme="glass">
            <span class="theme-preview glass-preview"></span>
            <span class="theme-name">글라스</span>
            <span class="theme-check">✓</span>
          </button>
          <button class="theme-btn" data-theme="gold">
            <span class="theme-preview gold-preview"></span>
            <span class="theme-name">골드 ✦</span>
            <span class="theme-check">✓</span>
          </button>
        </div>

        <!-- 조명 슬라이더 -->
        <div class="slider-block">
          <div class="slider-label-row">
            <span>조명 온도</span>
            <span id="light-temp-val" class="slider-val">따뜻함</span>
          </div>
          <div class="slider-row">
            <span class="slider-cap">❄</span>
            <input type="range" id="light-temp" min="0" max="100" value="65" />
            <span class="slider-cap">🔆</span>
          </div>
        </div>
        <div class="slider-block">
          <div class="slider-label-row">
            <span>조명 세기</span>
            <span id="light-intensity-val" class="slider-val">100%</span>
          </div>
          <input type="range" id="light-intensity" min="10" max="200" value="100" />
        </div>

        <label class="toggle-row">
          <input type="checkbox" id="gold-effect" checked />
          <span class="toggle-label">골드 발광 이펙트 <em>[#bfa054]</em></span>
        </label>

        <!-- 실시간 프리뷰 요약 -->
        <div class="theme-summary" id="theme-summary">
          <span class="ts-dot"></span>
          <span id="ts-text">대리석 · 따뜻한 조명 · 골드 이펙트 ON</span>
        </div>
      </section>

      <!-- §4 안치단 정보 -->
      <section class="panel-section" id="section-info">
        <h2 class="section-title"><span class="section-icon">ℹ</span> 안치단 정보</h2>
        <div id="slot-info-box">
          <p class="info-hint">안치단을 클릭하면<br/>정보가 표시됩니다</p>
        </div>
      </section>

    </aside>

    <!-- CENTER VIEWPORT -->
    <div id="viewport-wrapper">
      <canvas id="three-canvas"></canvas>
      <div id="viewport-toolbar">
        <button class="tool-btn" id="btn-reset-cam" title="카메라 초기화">⟳</button>
        <button class="tool-btn" id="btn-top-view" title="상단 뷰">▤</button>
        <button class="tool-btn" id="btn-front-view" title="정면 뷰">▦</button>
        <div class="tool-sep"></div>
        <button class="tool-btn" id="btn-fly-to" title="선택 위치로 이동" style="color:#bfa054">✈</button>
      </div>
      <div id="zone-overlay"><span id="zone-overlay-text">제1동 3층 A구역</span></div>
      <div id="loading-overlay">
        <div class="loading-spinner"></div>
        <div class="loading-text">3D 공간 생성 중…</div>
      </div>
    </div>

  </main>
</div>

<!-- ══════════════════════════════════════════
     EXPORT MODAL
══════════════════════════════════════════ -->
<div id="export-modal-backdrop" class="modal-backdrop hidden">
  <div id="export-modal" role="dialog" aria-modal="true">

    <div class="modal-header">
      <div class="modal-title">
        <span class="modal-icon">⬡</span>
        코드 출력 &amp; 임베드
      </div>
      <button class="modal-close" id="btn-close-export">✕</button>
    </div>

    <!-- 탭 -->
    <div class="modal-tabs">
      <button class="mtab active" data-tab="iframe">iframe 방식</button>
      <button class="mtab" data-tab="script">Script 방식</button>
      <button class="mtab" data-tab="config">설정값(JSON)</button>
    </div>

    <!-- 현재 설정 요약 -->
    <div class="config-summary-bar" id="export-summary">
      <span id="exp-zone">-</span>
      <span class="cs-sep">|</span>
      <span id="exp-size">-</span>
      <span class="cs-sep">|</span>
      <span id="exp-theme">-</span>
      <span class="cs-sep">|</span>
      <span id="exp-light">-</span>
    </div>

    <!-- iframe 탭 -->
    <div class="tab-pane active" id="tab-iframe">
      <div class="tab-desc">
        아래 코드를 HTML에 붙여넣으면 <strong>iframe</strong>으로 3D 뷰어가 삽입됩니다.<br/>
        별도 라이브러리 설치 없이 어느 웹서비스에서나 동작합니다.
      </div>
      <div class="size-preset-row">
        <span class="size-label">크기 프리셋:</span>
        <button class="size-btn active" data-w="100%" data-h="500px">전체너비 500px</button>
        <button class="size-btn" data-w="800px" data-h="500px">800×500</button>
        <button class="size-btn" data-w="600px" data-h="400px">600×400</button>
        <button class="size-btn" data-w="100%" data-h="100vh">전체화면</button>
        <span class="size-custom-label">W</span>
        <input class="size-custom-input" id="iframe-w" type="text" value="100%" />
        <span class="size-custom-label">H</span>
        <input class="size-custom-input" id="iframe-h" type="text" value="500px" />
      </div>
      <div class="code-block-wrap">
        <pre class="code-block" id="code-iframe"></pre>
        <button class="btn-copy" id="copy-iframe">복사</button>
      </div>
      <a class="btn-demo-link" id="iframe-demo-link" href="/embed-demo" target="_blank">
        ↗ 임베드 데모 페이지에서 확인
      </a>
    </div>

    <!-- script 탭 -->
    <div class="tab-pane" id="tab-script">
      <div class="tab-desc">
        <code>&lt;script&gt;</code> 태그 하나만 붙이면 지정한 <code>div</code>에 3D 뷰어가 자동 마운트됩니다.<br/>
        React·Vue·Svelte 등 모든 프레임워크와 호환됩니다.
      </div>
      <div class="step-list">
        <div class="step">
          <span class="step-no">1</span>
          <div class="step-body">
            <div class="step-title">마운트 대상 div를 원하는 위치에 추가</div>
            <div class="code-block-wrap">
              <pre class="code-block" id="code-div"></pre>
              <button class="btn-copy" id="copy-div">복사</button>
            </div>
          </div>
        </div>
        <div class="step">
          <span class="step-no">2</span>
          <div class="step-body">
            <div class="step-title">스크립트 태그를 <code>&lt;/body&gt;</code> 직전에 삽입</div>
            <div class="code-block-wrap">
              <pre class="code-block" id="code-script"></pre>
              <button class="btn-copy" id="copy-script">복사</button>
            </div>
          </div>
        </div>
        <div class="step">
          <span class="step-no">3</span>
          <div class="step-body">
            <div class="step-title">JavaScript API로 제어 (선택사항)</div>
            <div class="code-block-wrap">
              <pre class="code-block" id="code-api"></pre>
              <button class="btn-copy" id="copy-api">복사</button>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- config 탭 -->
    <div class="tab-pane" id="tab-config">
      <div class="tab-desc">
        현재 설정을 JSON으로 저장해 두었다가 나중에 그대로 불러올 수 있습니다.
      </div>
      <div class="code-block-wrap">
        <pre class="code-block" id="code-json"></pre>
        <button class="btn-copy" id="copy-json">복사</button>
      </div>
      <button class="btn-import-config" id="btn-import-config">
        📂 JSON 설정 불러오기
      </button>
      <textarea class="import-textarea hidden" id="import-textarea" placeholder='{"theme":"marble","cols":8,...}'></textarea>
      <button class="btn-apply-config hidden" id="btn-apply-config">✓ 적용</button>
    </div>

  </div>
</div>

<script type="module" src="/static/app.js"></script>
</body>
</html>`)
})

// ────────────────────────────────────────────────────────────
// 2) 임베드 뷰어 페이지 (iframe src 용도)
// ────────────────────────────────────────────────────────────
app.get('/viewer', (c) => {
  // URL 파라미터로 설정값 수신 (c.req.query 직접 호출 — this 컨텍스트 손실 방지)
  const cfg = {
    cols:      parseInt(c.req.query('cols')   || '8'),
    rows:      parseInt(c.req.query('rows')   || '5'),
    width:     parseInt(c.req.query('width')  || '40'),
    height:    parseInt(c.req.query('height') || '45'),
    gap:       parseInt(c.req.query('gap')    || '5'),
    zone:      c.req.query('zone')   || '봉안당',
    theme:     c.req.query('theme')  || 'marble',
    lightTemp: parseInt(c.req.query('lt')     || '65'),
    lightInt:  parseInt(c.req.query('li')     || '100'),
    goldFx:    c.req.query('gfx') !== '0',
  }
  const cfgJson = JSON.stringify(cfg)

  return c.html(`<!DOCTYPE html>
<html lang="ko">
<head>
  <meta charset="UTF-8"/>
  <meta name="viewport" content="width=device-width,initial-scale=1.0"/>
  <title>이루소 3D 뷰어</title>
  <style>
    *{margin:0;padding:0;box-sizing:border-box}
    html,body{width:100%;height:100%;background:#070710;overflow:hidden}
    #viewer-canvas-wrap{width:100%;height:100%;position:relative}
    canvas{display:block;width:100%;height:100%}
    #v-zone{position:absolute;bottom:12px;left:50%;transform:translateX(-50%);
      background:rgba(14,14,18,.78);border:1px solid #bfa054;border-radius:20px;
      padding:4px 14px;font-size:13px;font-weight:700;color:#bfa054;
      pointer-events:none;white-space:nowrap;
      font-family:'Apple SD Gothic Neo','Noto Sans KR',sans-serif}
    #v-toolbar{position:absolute;top:10px;right:10px;display:flex;flex-direction:column;gap:4px;
      background:rgba(14,14,18,.8);border:1px solid rgba(255,255,255,.07);
      border-radius:10px;padding:5px;backdrop-filter:blur(6px)}
    .v-btn{width:30px;height:30px;background:#1e1e2a;border:1px solid rgba(255,255,255,.07);
      border-radius:6px;color:#8888a8;font-size:14px;cursor:pointer;display:flex;
      align-items:center;justify-content:center;transition:all .2s}
    .v-btn:hover{border-color:#bfa054;color:#bfa054}
    #v-loading{position:absolute;inset:0;background:rgba(7,7,16,.88);display:flex;
      flex-direction:column;align-items:center;justify-content:center;gap:14px;transition:opacity .3s}
    #v-loading.hidden{opacity:0;pointer-events:none}
    .v-spinner{width:36px;height:36px;border:3px solid rgba(255,255,255,.07);
      border-top-color:#bfa054;border-radius:50%;animation:spin .8s linear infinite}
    @keyframes spin{to{transform:rotate(360deg)}}
    .v-loading-text{font-size:12px;color:#8888a8;font-family:'Apple SD Gothic Neo','Noto Sans KR',sans-serif}
    #v-tooltip{position:fixed;pointer-events:none;background:rgba(14,14,18,.92);
      border:1px solid #bfa054;border-radius:6px;padding:7px 11px;font-size:12px;
      color:#e8e8f0;transform:translate(12px,-50%);white-space:nowrap;z-index:100;
      display:none;backdrop-filter:blur(6px);font-family:'Apple SD Gothic Neo','Noto Sans KR',sans-serif}
    #v-tooltip.show{display:block}
    .tt-id{font-weight:700;color:#bfa054;margin-bottom:2px}
    #v-info{position:absolute;bottom:50px;left:12px;
      background:rgba(14,14,18,.88);border:1px solid rgba(255,255,255,.1);
      border-radius:10px;padding:10px 14px;min-width:160px;
      font-family:'Apple SD Gothic Neo','Noto Sans KR',sans-serif;
      backdrop-filter:blur(6px);display:none}
    #v-info.show{display:block}
    .vi-id{font-size:13px;font-weight:700;color:#bfa054;margin-bottom:6px}
    .vi-row{display:flex;justify-content:space-between;gap:16px;margin-bottom:3px}
    .vi-label{font-size:11px;color:#555570}
    .vi-value{font-size:11px;font-weight:600;color:#e8e8f0}
    .vi-close{position:absolute;top:6px;right:8px;background:none;border:none;
      color:#555570;cursor:pointer;font-size:12px}
  </style>
  <script type="importmap">
  {"imports":{"three":"https://cdn.jsdelivr.net/npm/three@0.158.0/build/three.module.js","three/addons/":"https://cdn.jsdelivr.net/npm/three@0.158.0/examples/jsm/"}}
  </script>
</head>
<body>
<div id="viewer-canvas-wrap">
  <canvas id="vc"></canvas>
  <div id="v-toolbar">
    <button class="v-btn" id="vb-reset" title="초기화">⟳</button>
    <button class="v-btn" id="vb-top"   title="상단뷰">▤</button>
    <button class="v-btn" id="vb-front" title="정면뷰">▦</button>
  </div>
  <div id="v-zone"></div>
  <div id="v-loading"><div class="v-spinner"></div><div class="v-loading-text">3D 공간 로딩 중…</div></div>
  <div id="v-info"></div>
</div>
<div id="v-tooltip"></div>

<script type="module">
import * as THREE from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'

const CFG = ${cfgJson}
const API_BASE = location.origin

const GOLD = 0xbfa054
const STATUS_COLORS = { vacant:0x4ade80, occupied:0xf87171, reserved:0xbfa054, selected:0x60a5fa }
const THEMES = {
  marble:  {base:0xd8d8d8,metalness:0.05,roughness:0.25,emissive:0x000000},
  darkwood:{base:0x3d2b1f,metalness:0.02,roughness:0.85,emissive:0x000000},
  glass:   {base:0x6496c8,metalness:0.3, roughness:0.05,emissive:0x001020,opacity:0.82,transparent:true},
  gold:    {base:0xbfa054,metalness:0.8, roughness:0.2, emissive:0x3d2e10},
}

let S = {
  canvas: document.getElementById('vc'),
  scene:null, camera:null, renderer:null, controls:null,
  raycaster:new THREE.Raycaster(), pointer:new THREE.Vector2(),
  instanceMesh:null, slots:[], originalColors:[],
  hoveredIdx:-1, selectedIdx:-1,
  goldPL:null,
  slotW: CFG.width/100, slotH: CFG.height/100, slotD:0.35, gap: CFG.gap/100,
  cols: CFG.cols, rows: CFG.rows,
}

function init(){
  const c = S.canvas
  S.renderer = new THREE.WebGLRenderer({canvas:c,antialias:true})
  S.renderer.setPixelRatio(Math.min(devicePixelRatio,2))
  S.renderer.setSize(c.clientWidth,c.clientHeight)
  S.renderer.shadowMap.enabled = true
  S.renderer.shadowMap.type = THREE.PCFSoftShadowMap
  S.renderer.outputColorSpace = THREE.SRGBColorSpace
  S.renderer.toneMapping = THREE.ACESFilmicToneMapping
  S.renderer.toneMappingExposure = 1.2

  S.scene = new THREE.Scene()
  S.scene.background = new THREE.Color(0x070710)
  S.scene.fog = new THREE.FogExp2(0x070710,0.05)

  S.camera = new THREE.PerspectiveCamera(50, c.clientWidth/c.clientHeight, 0.01, 100)
  S.camera.position.set(2,3,5)

  S.controls = new OrbitControls(S.camera,c)
  S.controls.enableDamping = true
  S.controls.dampingFactor = 0.08
  S.controls.maxPolarAngle = Math.PI/1.8

  setupLights()
  window.addEventListener('resize', onResize)
  c.addEventListener('mousemove', onMove)
  c.addEventListener('click', onClick)
  animate()
}

function setupLights(){
  S.scene.children.filter(x=>x.isLight).forEach(l=>S.scene.remove(l))
  const t = CFG.lightTemp/100, iv = CFG.lightInt/100
  const warm = new THREE.Color().setHSL(0.08,0.6,0.5+t*0.2)
  S.scene.add(new THREE.AmbientLight(warm, 0.35*iv))
  const dl = new THREE.DirectionalLight(new THREE.Color().setHSL(0.08,0.3,0.9), 1.5*iv)
  dl.position.set(5,8,5); dl.castShadow=true
  dl.shadow.mapSize.set(1024,1024)
  S.scene.add(dl)
  const fl = new THREE.DirectionalLight(0x8090ff, 0.3*iv)
  fl.position.set(-5,3,-5); S.scene.add(fl)
  if(CFG.goldFx){
    S.goldPL = new THREE.PointLight(GOLD, 2.0*iv, 10, 2)
    S.goldPL.position.set(0,2,0)
    S.scene.add(S.goldPL)
  }
}

async function loadRoom(){
  document.getElementById('v-loading').classList.remove('hidden')
  const res = await fetch(\`\${API_BASE}/api/slots?cols=\${CFG.cols}&rows=\${CFG.rows}&zone=A\`)
  const data = await res.json()
  S.slots = data.slots

  // clear
  S.scene.children.filter(c=>c.userData.isRoom||c.userData.isSlot).forEach(o=>{
    o.geometry?.dispose(); o.material?.dispose(); S.scene.remove(o)
  })
  S.instanceMesh=null; S.originalColors=[]; S.hoveredIdx=-1; S.selectedIdx=-1

  buildRoom(); buildSlots()

  const cx=(CFG.cols*(S.slotW+S.gap))/2-S.slotW/2
  const cy=(CFG.rows*(S.slotH+S.gap))/2-S.slotH/2
  S.controls.target.set(cx,cy,0)
  S.camera.position.set(cx,cy+1,cx*1.4+3)
  S.controls.update()
  if(S.goldPL) S.goldPL.position.set(cx,cy+2,2)
  document.getElementById('v-zone').textContent = CFG.zone
  document.getElementById('v-loading').classList.add('hidden')
}

function buildRoom(){
  const {cols,rows,slotW:sw,slotH:sh,slotD:sd,gap} = S
  const tw=cols*(sw+gap), th=rows*(sh+gap), pad=0.4
  const addMesh=(geo,mat,pos,rot)=>{
    const m=new THREE.Mesh(geo,mat)
    m.position.set(...pos); if(rot)m.rotation.set(...rot)
    m.receiveShadow=true; m.userData.isRoom=true; S.scene.add(m)
  }
  addMesh(new THREE.PlaneGeometry(tw+pad*2,2),
    new THREE.MeshStandardMaterial({color:0x111118,roughness:0.95}),
    [(tw-sw)/2,-0.02,0.5],[-Math.PI/2,0,0])
  addMesh(new THREE.PlaneGeometry(tw+pad*2,th+pad*2),
    new THREE.MeshStandardMaterial({color:0x1a1a24,roughness:0.9}),
    [(tw-sw)/2,(th-sh)/2,-sd/2-0.02])
  const trimMat=new THREE.MeshStandardMaterial({color:GOLD,metalness:0.9,roughness:0.1,
    emissive:CFG.goldFx?GOLD:0x000000,emissiveIntensity:CFG.goldFx?0.3:0})
  const trimGeo=new THREE.BoxGeometry(tw+pad*2,0.015,0.04)
  addMesh(trimGeo,trimMat,[(tw-sw)/2,th-sh/2+pad*0.6,-sd/2])
  addMesh(trimGeo,trimMat,[(tw-sw)/2,-sh/2-pad*0.3,-sd/2])
}

function buildSlots(){
  const {slotW:sw,slotH:sh,slotD:sd,gap,slots} = S
  const tc = THEMES[CFG.theme]||THEMES.marble
  const geo = new THREE.BoxGeometry(sw,sh,sd)
  const mat = new THREE.MeshStandardMaterial({
    color:tc.base,metalness:tc.metalness,roughness:tc.roughness,
    emissive:tc.emissive||0,transparent:tc.transparent||false,opacity:tc.opacity||1
  })
  const mesh = new THREE.InstancedMesh(geo,mat,slots.length)
  mesh.castShadow=true; mesh.userData.isSlot=true
  const dummy = new THREE.Object3D()
  slots.forEach((sl,i)=>{
    dummy.position.set((sl.col-1)*(sw+gap),(sl.row-1)*(sh+gap),0)
    dummy.updateMatrix(); mesh.setMatrixAt(i,dummy.matrix)
    mesh.setColorAt(i,new THREE.Color(STATUS_COLORS[sl.status]))
  })
  mesh.instanceMatrix.needsUpdate=true
  mesh.instanceColor.needsUpdate=true
  S.instanceMesh=mesh
  S.originalColors=slots.map((_,i)=>{const c=new THREE.Color();mesh.getColorAt(i,c);return c.clone()})
  S.scene.add(mesh)
  // front plates
  const pg=new THREE.PlaneGeometry(sw*0.7,sh*0.55)
  const pm=new THREE.MeshStandardMaterial({color:0x222230,roughness:0.6})
  const pm2=new THREE.InstancedMesh(pg,pm,slots.length)
  pm2.userData.isSlot=true
  slots.forEach((sl,i)=>{
    dummy.position.set((sl.col-1)*(sw+gap),(sl.row-1)*(sh+gap),sd/2+0.001)
    dummy.updateMatrix(); pm2.setMatrixAt(i,dummy.matrix)
  })
  pm2.instanceMatrix.needsUpdate=true; S.scene.add(pm2)
}

function onMove(e){
  const r=S.canvas.getBoundingClientRect()
  S.pointer.set(((e.clientX-r.left)/r.width)*2-1,-((e.clientY-r.top)/r.height)*2+1)
  if(!S.instanceMesh)return
  S.raycaster.setFromCamera(S.pointer,S.camera)
  const hits=S.raycaster.intersectObject(S.instanceMesh)
  const tt=document.getElementById('v-tooltip')
  if(hits.length){
    const idx=hits[0].instanceId
    if(idx!==S.hoveredIdx){
      if(S.hoveredIdx>=0&&S.hoveredIdx!==S.selectedIdx){
        S.instanceMesh.setColorAt(S.hoveredIdx,S.originalColors[S.hoveredIdx])
        S.instanceMesh.instanceColor.needsUpdate=true
      }
      S.hoveredIdx=idx
      if(idx!==S.selectedIdx){
        S.instanceMesh.setColorAt(idx,S.originalColors[idx].clone().multiplyScalar(1.6))
        S.instanceMesh.instanceColor.needsUpdate=true
      }
    }
    const sl=S.slots[idx]
    if(sl){
      const lb={vacant:'공석',occupied:'만석',reserved:'예약'}
      tt.innerHTML=\`<div class="tt-id">\${sl.id}</div><div>\${lb[sl.status]}\${sl.name?' · '+sl.name:''}</div>\`
      tt.style.left=e.clientX+'px'; tt.style.top=e.clientY+'px'; tt.classList.add('show')
    }
    S.canvas.style.cursor='pointer'
  } else {
    if(S.hoveredIdx>=0&&S.hoveredIdx!==S.selectedIdx){
      S.instanceMesh.setColorAt(S.hoveredIdx,S.originalColors[S.hoveredIdx])
      S.instanceMesh.instanceColor.needsUpdate=true
    }
    S.hoveredIdx=-1; tt.classList.remove('show'); S.canvas.style.cursor='default'
  }
}

function onClick(e){
  if(!S.instanceMesh)return
  S.raycaster.setFromCamera(S.pointer,S.camera)
  const hits=S.raycaster.intersectObject(S.instanceMesh)
  if(!hits.length)return
  const idx=hits[0].instanceId
  if(S.selectedIdx>=0) S.instanceMesh.setColorAt(S.selectedIdx,S.originalColors[S.selectedIdx])
  if(S.selectedIdx===idx){
    S.selectedIdx=-1; hideInfo()
  } else {
    S.selectedIdx=idx
    S.instanceMesh.setColorAt(idx,new THREE.Color(STATUS_COLORS.selected))
    showInfo(S.slots[idx])
  }
  S.instanceMesh.instanceColor.needsUpdate=true
}

function showInfo(sl){
  const box=document.getElementById('v-info')
  const lb={vacant:'공석',occupied:'만석',reserved:'예약'}
  const sc={vacant:'#4ade80',occupied:'#f87171',reserved:'#bfa054'}
  box.innerHTML=\`
    <button class="vi-close" onclick="this.parentElement.classList.remove('show')">✕</button>
    <div class="vi-id">\${sl.id}</div>
    <div class="vi-row"><span class="vi-label">상태</span><span class="vi-value" style="color:\${sc[sl.status]}">\${lb[sl.status]}</span></div>
    <div class="vi-row"><span class="vi-label">위치</span><span class="vi-value">\${sl.row}행 \${sl.col}열</span></div>
    \${sl.name?\`<div class="vi-row"><span class="vi-label">안치자</span><span class="vi-value">\${sl.name}</span></div>
    <div class="vi-row"><span class="vi-label">기일</span><span class="vi-value">\${sl.dod||'-'}</span></div>\`:''}
    \${sl.note?\`<div class="vi-row"><span class="vi-label">비고</span><span class="vi-value" style="color:#bfa054">\${sl.note}</span></div>\`:''}
  \`
  box.classList.add('show')
}
function hideInfo(){ document.getElementById('v-info').classList.remove('show') }

function camCenter(){
  return {cx:(CFG.cols*(S.slotW+S.gap))/2-S.slotW/2, cy:(CFG.rows*(S.slotH+S.gap))/2-S.slotH/2}
}
document.getElementById('vb-reset').onclick=()=>{
  const {cx,cy}=camCenter()
  S.controls.target.set(cx,cy,0); S.camera.position.set(cx,cy+1,cx*1.4+3); S.controls.update()
}
document.getElementById('vb-top').onclick=()=>{
  const {cx,cy}=camCenter()
  S.controls.target.set(cx,cy,0); S.camera.position.set(cx,cy+6,0.01); S.controls.update()
}
document.getElementById('vb-front').onclick=()=>{
  const {cx,cy}=camCenter()
  S.controls.target.set(cx,cy,0); S.camera.position.set(cx,cy,6); S.controls.update()
}

function animate(){
  requestAnimationFrame(animate); S.controls.update()
  if(S.goldPL&&CFG.goldFx) S.goldPL.intensity=1.5+Math.sin(Date.now()*0.001)*0.5
  S.renderer.render(S.scene,S.camera)
}
function onResize(){
  const c=S.canvas; const w=c.clientWidth,h=c.clientHeight
  S.camera.aspect=w/h; S.camera.updateProjectionMatrix(); S.renderer.setSize(w,h)
}

// postMessage API for external control
window.addEventListener('message', e => {
  if(!e.data||e.data.type!=='IRUISO_CMD') return
  const cmd=e.data.cmd
  if(cmd==='setTheme') applyTheme(e.data.value)
  if(cmd==='setGoldFx'){ CFG.goldFx=e.data.value; setupLights() }
  if(cmd==='setLightTemp'){ CFG.lightTemp=e.data.value; setupLights() }
  if(cmd==='setLightInt'){ CFG.lightInt=e.data.value; setupLights() }
  if(cmd==='reload') loadRoom()
})

function applyTheme(name){
  if(!S.instanceMesh)return
  CFG.theme=name
  const tc=THEMES[name]||THEMES.marble
  const mat=S.instanceMesh.material
  mat.color.set(tc.base); mat.metalness=tc.metalness; mat.roughness=tc.roughness
  mat.emissive.set(tc.emissive||0); mat.transparent=tc.transparent||false; mat.opacity=tc.opacity||1
  mat.needsUpdate=true
}

init(); loadRoom()
</script>
</body>
</html>`)
})

// ────────────────────────────────────────────────────────────
// 3) 임베드 데모 페이지
// ────────────────────────────────────────────────────────────
app.get('/embed-demo', (c) => {
  // X-Forwarded-Proto 헤더 기반으로 실제 프로토콜 판단 (프록시/CDN 뒤에서 HTTPS 보장)
  const proto = c.req.header('x-forwarded-proto') || new URL(c.req.url).protocol.replace(':','')
  const host  = c.req.header('host') || new URL(c.req.url).host
  const origin = `${proto}://${host}`
  return c.html(`<!DOCTYPE html>
<html lang="ko">
<head>
  <meta charset="UTF-8"/>
  <meta name="viewport" content="width=device-width,initial-scale=1.0"/>
  <title>이루소 3D 뷰어 — 임베드 데모</title>
  <style>
    *{box-sizing:border-box;margin:0;padding:0}
    body{font-family:'Apple SD Gothic Neo','Noto Sans KR',sans-serif;background:#f4f5f7;color:#222}
    .demo-nav{background:#fff;border-bottom:1px solid #e5e7eb;padding:0 24px;height:56px;
      display:flex;align-items:center;justify-content:space-between}
    .demo-nav-logo{font-weight:700;font-size:16px;color:#111}
    .demo-nav-logo em{color:#bfa054;font-style:normal}
    .demo-nav-badge{font-size:11px;color:#888;background:#f3f4f6;border-radius:20px;padding:3px 10px}
    .demo-hero{background:linear-gradient(135deg,#0e0e12 0%,#1a1a2e 100%);
      padding:40px 32px 32px;text-align:center}
    .demo-hero h1{font-size:22px;font-weight:800;color:#fff;margin-bottom:8px}
    .demo-hero h1 em{color:#bfa054;font-style:normal}
    .demo-hero p{font-size:13px;color:#8888a8;line-height:1.6}
    .demo-section{max-width:960px;margin:32px auto;padding:0 16px}
    .demo-section h2{font-size:15px;font-weight:700;color:#111;margin-bottom:16px;
      display:flex;align-items:center;gap:8px}
    .demo-section h2 .badge{background:#0e0e12;color:#bfa054;font-size:11px;font-weight:700;
      border-radius:4px;padding:2px 8px}
    .viewer-box{background:#fff;border-radius:14px;overflow:hidden;
      box-shadow:0 4px 24px rgba(0,0,0,.1);margin-bottom:24px}
    .viewer-box iframe{display:block;width:100%;border:none}
    .ctrl-strip{background:#fff;border-top:1px solid #f0f0f0;
      padding:14px 20px;display:flex;flex-wrap:wrap;gap:10px;align-items:center}
    .ctrl-label{font-size:12px;color:#666;font-weight:600;margin-right:4px}
    .ctrl-btn{padding:5px 12px;border:1px solid #e0e0e0;border-radius:6px;
      background:#fff;font-size:12px;cursor:pointer;transition:all .2s;color:#333}
    .ctrl-btn:hover{border-color:#bfa054;color:#bfa054}
    .ctrl-btn.active{background:#0e0e12;color:#bfa054;border-color:#0e0e12}
    .code-card{background:#0e0e12;border-radius:10px;overflow:hidden;margin-bottom:24px}
    .code-card-header{padding:10px 16px;border-bottom:1px solid rgba(255,255,255,.06);
      display:flex;justify-content:space-between;align-items:center}
    .code-card-title{font-size:12px;color:#8888a8;font-weight:600}
    .code-copy-btn{background:rgba(191,160,84,.15);border:1px solid rgba(191,160,84,.3);
      color:#bfa054;border-radius:5px;padding:3px 10px;font-size:11px;cursor:pointer}
    .code-card pre{padding:16px;font-size:12px;color:#c8d0e8;line-height:1.7;
      overflow-x:auto;font-family:monospace;white-space:pre}
    .info-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:12px;
      margin-bottom:24px}
    .info-card{background:#fff;border-radius:10px;padding:16px 18px;
      box-shadow:0 2px 8px rgba(0,0,0,.06)}
    .info-card-icon{font-size:20px;margin-bottom:8px}
    .info-card-title{font-size:12px;font-weight:700;color:#111;margin-bottom:4px}
    .info-card-desc{font-size:11px;color:#666;line-height:1.5}
    footer{text-align:center;padding:32px;font-size:12px;color:#aaa}
    footer a{color:#bfa054;text-decoration:none}
  </style>
</head>
<body>

<nav class="demo-nav">
  <span class="demo-nav-logo">✦ 이루소 <em>Embed Demo</em></span>
  <span class="demo-nav-badge">3D 봉안당 뷰어</span>
</nav>

<div class="demo-hero">
  <h1>어느 웹서비스에나 <em>3D 봉안당 뷰어</em>를</h1>
  <p>iframe 또는 script 태그 하나로 삽입 · 아래 버튼으로 실시간 테마 전환 테스트</p>
</div>

<!-- iframe 데모 -->
<section class="demo-section">
  <h2>📦 iframe 임베드 <span class="badge">live demo</span></h2>
  <div class="viewer-box">
    <iframe id="demo-iframe"
      src=""
      height="460"></iframe>
    <div class="ctrl-strip">
      <span class="ctrl-label">테마:</span>
      <button class="ctrl-btn active" onclick="setTheme('marble',this)">대리석</button>
      <button class="ctrl-btn" onclick="setTheme('darkwood',this)">다크우드</button>
      <button class="ctrl-btn" onclick="setTheme('glass',this)">글라스</button>
      <button class="ctrl-btn" onclick="setTheme('gold',this)">골드</button>
      <span class="ctrl-label" style="margin-left:12px">골드 이펙트:</span>
      <button class="ctrl-btn active" id="gfx-btn" onclick="toggleGfx(this)">ON</button>
    </div>
  </div>

  <div class="code-card">
    <div class="code-card-header">
      <span class="code-card-title">iframe 임베드 코드</span>
      <button class="code-copy-btn" onclick="copyCode('iframe-code')">복사</button>
    </div>
    <pre id="iframe-code"></pre>
  </div>
</section>

<!-- script 데모 -->
<section class="demo-section">
  <h2>⚡ Script 임베드 <span class="badge">copy &amp; paste</span></h2>
  <div class="code-card">
    <div class="code-card-header">
      <span class="code-card-title">Step 1 — 마운트 div</span>
      <button class="code-copy-btn" onclick="copyCode('step1-code')">복사</button>
    </div>
    <pre id="step1-code">&lt;div id="iruiso-viewer"
     data-cols="8" data-rows="5"
     data-width="40" data-height="45" data-gap="5"
     data-zone="봉안당" data-theme="marble"
     data-lt="65" data-li="100" data-gfx="1"
     style="width:100%;height:500px"&gt;&lt;/div&gt;</pre>
  </div>
  <div class="code-card">
    <div class="code-card-header">
      <span class="code-card-title">Step 2 — 스크립트 삽입 (&lt;/body&gt; 직전)</span>
      <button class="code-copy-btn" onclick="copyCode('step2-code')">복사</button>
    </div>
    <pre id="step2-code"></pre>
  </div>
  <div class="code-card">
    <div class="code-card-header">
      <span class="code-card-title">Step 3 — JavaScript API (선택)</span>
      <button class="code-copy-btn" onclick="copyCode('step3-code')">복사</button>
    </div>
    <pre id="step3-code">// 테마 변경
IruisoViewer.setTheme('gold')

// 골드 이펙트 토글
IruisoViewer.setGoldFx(true)

// 조명 온도 (0=차가운 ~ 100=따뜻한)
IruisoViewer.setLightTemp(80)

// 안치단 선택 이벤트
document.getElementById('iruiso-viewer')
  .addEventListener('iruiso:select', e => {
    console.log('선택된 안치단:', e.detail)
  })</pre>
  </div>
</section>

<!-- 특징 카드 -->
<section class="demo-section">
  <div class="info-grid">
    <div class="info-card">
      <div class="info-card-icon">⚡</div>
      <div class="info-card-title">초경량 임베드</div>
      <div class="info-card-desc">Three.js CDN 기반 — 별도 npm 설치 없이 script 태그 하나로 동작</div>
    </div>
    <div class="info-card">
      <div class="info-card-icon">🎨</div>
      <div class="info-card-title">4가지 테마</div>
      <div class="info-card-desc">대리석·다크우드·글라스·골드 실시간 전환. 외부에서 postMessage API로 제어 가능</div>
    </div>
    <div class="info-card">
      <div class="info-card-icon">📐</div>
      <div class="info-card-title">완전 파라메트릭</div>
      <div class="info-card-desc">열·행·크기·간격을 URL 파라미터 또는 data-* 속성으로 자유 설정</div>
    </div>
    <div class="info-card">
      <div class="info-card-icon">🔗</div>
      <div class="info-card-title">프레임워크 무관</div>
      <div class="info-card-desc">React·Vue·Svelte·Vanilla HTML 어디서나 동일하게 동작</div>
    </div>
  </div>
</section>

<footer>
  <a href="/">← 제너레이터로 돌아가기</a> &nbsp;·&nbsp;
  이루소 3D 봉안당 파라메트릭 제너레이터
</footer>

<script>
// origin을 클라이언트에서 동적으로 설정 (HTTP/HTTPS 자동 대응)
(function(){
  var orig = location.origin;
  var viewerUrl = orig+'/viewer?cols=8&rows=5&width=40&height=45&gap=5&zone=봉안당+데모&theme=marble&lt=65&li=100&gfx=1';
  document.getElementById('demo-iframe').src = viewerUrl;
  var iframeCode = '<iframe src="'+orig+'/viewer?cols=8&rows=5&width=40&height=45&gap=5&zone=봉안당&theme=marble&lt=65&li=100&gfx=1" width="100%" height="500" style="border:none;border-radius:12px" title="이루소 3D 봉안당 뷰어"></iframe>';
  document.getElementById('iframe-code').textContent = iframeCode;
  var scriptCode = '<script src="'+orig+'/static/iruiso-viewer.js" data-base="'+orig+'"></s'+'cript>';
  document.getElementById('step2-code').textContent = scriptCode;
})();

function setTheme(name, btn) {
  document.querySelectorAll('.ctrl-btn').forEach(b => {
    if(['대리석','다크우드','글라스','골드'].some(t=>b.textContent.includes(t))) b.classList.remove('active')
  })
  btn.classList.add('active')
  document.getElementById('demo-iframe').contentWindow.postMessage(
    {type:'IRUISO_CMD',cmd:'setTheme',value:name}, '*'
  )
}
let gfxOn = true
function toggleGfx(btn) {
  gfxOn = !gfxOn
  btn.textContent = gfxOn ? 'ON' : 'OFF'
  btn.classList.toggle('active', gfxOn)
  document.getElementById('demo-iframe').contentWindow.postMessage(
    {type:'IRUISO_CMD',cmd:'setGoldFx',value:gfxOn}, '*'
  )
}
function copyCode(id) {
  const text = document.getElementById(id).innerText
  navigator.clipboard.writeText(text).then(() => {
    event.target.textContent = '✓ 복사됨'
    setTimeout(() => event.target.textContent = '복사', 1500)
  })
}
</script>
</body>
</html>`)
})

// ────────────────────────────────────────────────────────────
// 4) API: 안치단 데이터
// ────────────────────────────────────────────────────────────
app.get('/api/slots', (c) => {
  const cols = parseInt(c.req.query('cols') || '8')
  const rows = parseInt(c.req.query('rows') || '5')
  const zone = c.req.query('zone') || 'A'
  const slots = []

  for (let r = 0; r < rows; r++) {
    for (let col = 0; col < cols; col++) {
      const id = `${zone}_${r + 1}-${col + 1}`
      const rand = Math.random()
      let status: 'vacant' | 'occupied' | 'reserved'
      if (rand < 0.45) status = 'occupied'
      else if (rand < 0.60) status = 'reserved'
      else status = 'vacant'
      slots.push({
        id, row: r + 1, col: col + 1, status,
        name: status === 'occupied' ? rndName() : null,
        dob:  status === 'occupied' ? rndDate(1930, 1970) : null,
        dod:  status === 'occupied' ? rndDate(2000, 2024) : null,
        note: status === 'reserved' ? '예약 완료' : null,
      })
    }
  }
  return c.json({ zone, rows, cols, total: cols * rows, slots })
})

function rndName() {
  const l = ['김','이','박','최','정','강','조','윤','장','임']
  const f = ['영수','순자','복순','철수','정자','경자','명자','영희','성철','은숙']
  return l[Math.floor(Math.random()*l.length)] + f[Math.floor(Math.random()*f.length)]
}
function rndDate(s: number, e: number) {
  const y = s + Math.floor(Math.random()*(e-s))
  return `${y}.${String(1+Math.floor(Math.random()*12)).padStart(2,'0')}.${String(1+Math.floor(Math.random()*28)).padStart(2,'0')}`
}

export default app
