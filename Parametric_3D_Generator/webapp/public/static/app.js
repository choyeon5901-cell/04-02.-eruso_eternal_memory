/**
 * 이루소 3D 봉안당 파라메트릭 제너레이터
 * Main Builder App — Three.js InstancedMesh + Export Modal
 */
import * as THREE from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'

// ─────────────────────────────────────────────
const GOLD_COLOR = 0xbfa054
const STATUS_COLORS = { vacant:0x4ade80, occupied:0xf87171, reserved:0xbfa054, selected:0x60a5fa }
const THEMES = {
  marble:  { base:0xd8d8d8, metalness:0.05, roughness:0.25, emissive:0x000000 },
  darkwood:{ base:0x3d2b1f, metalness:0.02, roughness:0.85, emissive:0x000000 },
  glass:   { base:0x6496c8, metalness:0.3,  roughness:0.05, emissive:0x001020, opacity:0.82, transparent:true },
  gold:    { base:0xbfa054, metalness:0.8,  roughness:0.2,  emissive:0x3d2e10 },
}

let S = {
  cols:8, rows:5,
  slotWidth:0.40, slotHeight:0.45, slotDepth:0.35, gap:0.05,
  zoneName:'제1동 3층 A구역',
  theme:'marble',
  lightTemp:65, lightIntensity:100, goldEffect:true,
  slots:[], selectedSlot:null,
  instanceMesh:null,
  scene:null, camera:null, renderer:null, controls:null,
  raycaster:new THREE.Raycaster(), pointer:new THREE.Vector2(),
  hoveredIdx:-1, selectedIdx:-1,
  originalColors:[],
  goldPointLight:null,
}

// ─────────────────────────────────────────────
// THREE INIT
// ─────────────────────────────────────────────
function initThree() {
  const canvas = document.getElementById('three-canvas')
  S.renderer = new THREE.WebGLRenderer({ canvas, antialias:true })
  S.renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
  S.renderer.setSize(canvas.clientWidth, canvas.clientHeight)
  S.renderer.shadowMap.enabled = true
  S.renderer.shadowMap.type = THREE.PCFSoftShadowMap
  S.renderer.outputColorSpace = THREE.SRGBColorSpace
  S.renderer.toneMapping = THREE.ACESFilmicToneMapping
  S.renderer.toneMappingExposure = 1.2

  S.scene = new THREE.Scene()
  S.scene.background = new THREE.Color(0x070710)
  S.scene.fog = new THREE.FogExp2(0x070710, 0.05)

  S.camera = new THREE.PerspectiveCamera(50, canvas.clientWidth/canvas.clientHeight, 0.01, 100)
  S.camera.position.set(2,3,5)

  S.controls = new OrbitControls(S.camera, canvas)
  S.controls.enableDamping = true
  S.controls.dampingFactor = 0.08
  S.controls.minDistance = 0.5
  S.controls.maxDistance = 30
  S.controls.maxPolarAngle = Math.PI/1.8

  setupLighting()
  window.addEventListener('resize', onResize)
  canvas.addEventListener('mousemove', onMouseMove)
  canvas.addEventListener('click', onMouseClick)
  animate()
}

function setupLighting() {
  S.scene.children.filter(c=>c.isLight).forEach(l=>S.scene.remove(l))
  const t = S.lightTemp/100, iv = S.lightIntensity/100
  const warm = new THREE.Color().setHSL(0.08,0.6,0.5+t*0.2)
  S.scene.add(new THREE.AmbientLight(warm, 0.35*iv))
  const dl = new THREE.DirectionalLight(new THREE.Color().setHSL(0.08,0.3,0.9), 1.5*iv)
  dl.position.set(5,8,5); dl.castShadow=true; dl.shadow.mapSize.set(1024,1024)
  dl.shadow.camera.near=0.1; dl.shadow.camera.far=30
  S.scene.add(dl)
  const fl = new THREE.DirectionalLight(0x8090ff, 0.3*iv)
  fl.position.set(-5,3,-5); S.scene.add(fl)
  if (S.goldEffect) {
    S.goldPointLight = new THREE.PointLight(GOLD_COLOR, 2.0*iv, 10, 2)
    S.goldPointLight.position.set(0,2,0)
    S.scene.add(S.goldPointLight)
  }
}

// ─────────────────────────────────────────────
// ROOM BUILD
// ─────────────────────────────────────────────
async function generateRoom() {
  showLoading(true)
  clearRoom()
  const res = await fetch(`/api/slots?cols=${S.cols}&rows=${S.rows}&zone=A`)
  const data = await res.json()
  S.slots = data.slots
  updateLegendCounts()
  buildFloorAndWalls()
  buildInstancedSlots()
  buildGridLines()
  const cx = (S.cols*(S.slotWidth+S.gap))/2 - S.slotWidth/2
  const cy = (S.rows*(S.slotHeight+S.gap))/2 - S.slotHeight/2
  S.controls.target.set(cx,cy,0)
  S.camera.position.set(cx,cy+1,cx*1.4+3)
  S.controls.update()
  if (S.goldPointLight) S.goldPointLight.position.set(cx,cy+2,2)
  document.getElementById('zone-overlay-text').textContent = S.zoneName
  showLoading(false)
  updateThemeSummary()
}

function clearRoom() {
  S.scene.children.filter(c=>c.userData.isSlotMesh||c.userData.isRoom).forEach(o=>{
    o.geometry?.dispose()
    if (Array.isArray(o.material)) o.material.forEach(m=>m.dispose())
    else o.material?.dispose()
    S.scene.remove(o)
  })
  S.instanceMesh=null; S.originalColors=[]
  S.hoveredIdx=-1; S.selectedIdx=-1; S.selectedSlot=null
  updateSlotInfoBox(null)
}

function buildFloorAndWalls() {
  const {cols,rows,slotWidth:sw,slotHeight:sh,slotDepth:sd,gap} = S
  const tw=cols*(sw+gap), th=rows*(sh+gap), pad=0.4
  const add=(geo,mat,px,py,pz,rx=0)=>{
    const m=new THREE.Mesh(geo,mat)
    m.position.set(px,py,pz); m.rotation.x=rx; m.receiveShadow=true; m.userData.isRoom=true
    S.scene.add(m)
  }
  add(new THREE.PlaneGeometry(tw+pad*2,2), new THREE.MeshStandardMaterial({color:0x111118,roughness:0.95}),
    (tw-sw)/2,-0.02,0.5,-Math.PI/2)
  add(new THREE.PlaneGeometry(tw+pad*2,th+pad*2), new THREE.MeshStandardMaterial({color:0x1a1a24,roughness:0.9}),
    (tw-sw)/2,(th-sh)/2,-sd/2-0.02)
  const trimMat = new THREE.MeshStandardMaterial({
    color:GOLD_COLOR, metalness:0.9, roughness:0.1,
    emissive: S.goldEffect?GOLD_COLOR:0x000000, emissiveIntensity: S.goldEffect?0.3:0
  })
  const trimGeo = new THREE.BoxGeometry(tw+pad*2,0.015,0.04)
  add(trimGeo,trimMat,(tw-sw)/2,th-sh/2+pad*0.6,-sd/2)
  add(trimGeo,trimMat,(tw-sw)/2,-sh/2-pad*0.3,-sd/2)
}

function buildInstancedSlots() {
  const {slotWidth:sw,slotHeight:sh,slotDepth:sd,gap,slots,theme} = S
  const tc = THEMES[theme]
  const geo = new THREE.BoxGeometry(sw,sh,sd)
  const mat = new THREE.MeshStandardMaterial({
    color:tc.base, metalness:tc.metalness, roughness:tc.roughness,
    emissive:tc.emissive||0, transparent:tc.transparent||false, opacity:tc.opacity||1
  })
  const mesh = new THREE.InstancedMesh(geo, mat, slots.length)
  mesh.castShadow=true; mesh.userData.isSlotMesh=true; mesh.userData.type='slots'
  const dummy = new THREE.Object3D()
  slots.forEach((sl,i)=>{
    dummy.position.set((sl.col-1)*(sw+gap),(sl.row-1)*(sh+gap),0)
    dummy.updateMatrix(); mesh.setMatrixAt(i,dummy.matrix)
    mesh.setColorAt(i, new THREE.Color(STATUS_COLORS[sl.status]))
  })
  mesh.instanceMatrix.needsUpdate=true
  mesh.instanceColor.needsUpdate=true
  S.instanceMesh=mesh
  S.originalColors=slots.map((_,i)=>{ const c=new THREE.Color(); mesh.getColorAt(i,c); return c.clone() })
  S.scene.add(mesh)
  // plates
  const pg = new THREE.PlaneGeometry(sw*0.7,sh*0.55)
  const pm = new THREE.MeshStandardMaterial({color:0x222230,roughness:0.6,metalness:0.1})
  const plates = new THREE.InstancedMesh(pg,pm,slots.length)
  plates.userData.isSlotMesh=true
  slots.forEach((sl,i)=>{
    dummy.position.set((sl.col-1)*(sw+gap),(sl.row-1)*(sh+gap),sd/2+0.001)
    dummy.updateMatrix(); plates.setMatrixAt(i,dummy.matrix)
  })
  plates.instanceMatrix.needsUpdate=true; S.scene.add(plates)
}

function buildGridLines() {
  const {cols,rows,slotWidth:sw,slotHeight:sh,gap}=S
  const mat=new THREE.LineBasicMaterial({color:0x333348,opacity:0.4,transparent:true})
  const pts=[]
  for(let c=0;c<=cols;c++){
    const x=c*(sw+gap)-gap/2-sw/2
    pts.push(new THREE.Vector3(x,-sh/2-gap/2,0.01),new THREE.Vector3(x,rows*(sh+gap)-sh/2,0.01))
  }
  for(let r=0;r<=rows;r++){
    const y=r*(sh+gap)-gap/2-sh/2
    pts.push(new THREE.Vector3(-sw/2-gap/2,y,0.01),new THREE.Vector3(cols*(sw+gap)-sw/2,y,0.01))
  }
  const lines=new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(pts),mat)
  lines.userData.isSlotMesh=true; S.scene.add(lines)
}

// ─────────────────────────────────────────────
// INTERACTION
// ─────────────────────────────────────────────
function onMouseMove(e) {
  const canvas=document.getElementById('three-canvas')
  const r=canvas.getBoundingClientRect()
  S.pointer.set(((e.clientX-r.left)/r.width)*2-1,-((e.clientY-r.top)/r.height)*2+1)
  if (!S.instanceMesh) return
  S.raycaster.setFromCamera(S.pointer,S.camera)
  const hits=S.raycaster.intersectObject(S.instanceMesh)
  const tt=document.getElementById('slot-tooltip')
  if (hits.length) {
    const idx=hits[0].instanceId
    if (idx!==S.hoveredIdx) {
      if (S.hoveredIdx>=0&&S.hoveredIdx!==S.selectedIdx) {
        S.instanceMesh.setColorAt(S.hoveredIdx,S.originalColors[S.hoveredIdx])
        S.instanceMesh.instanceColor.needsUpdate=true
      }
      S.hoveredIdx=idx
      if (idx!==S.selectedIdx) {
        S.instanceMesh.setColorAt(idx,S.originalColors[idx].clone().multiplyScalar(1.6))
        S.instanceMesh.instanceColor.needsUpdate=true
      }
    }
    const sl=S.slots[idx]
    if (sl) {
      const lb={vacant:'공석',occupied:'만석',reserved:'예약'}
      tt.innerHTML=`<div class="tt-id">${sl.id}</div><div class="tt-status">${lb[sl.status]}${sl.name?' · '+sl.name:''}</div>`
      tt.style.left=e.clientX+'px'; tt.style.top=e.clientY+'px'; tt.classList.add('visible')
    }
    canvas.style.cursor='pointer'
  } else {
    if (S.hoveredIdx>=0&&S.hoveredIdx!==S.selectedIdx) {
      S.instanceMesh.setColorAt(S.hoveredIdx,S.originalColors[S.hoveredIdx])
      S.instanceMesh.instanceColor.needsUpdate=true
    }
    S.hoveredIdx=-1; tt.classList.remove('visible'); canvas.style.cursor='default'
  }
}

function onMouseClick(e) {
  if (!S.instanceMesh) return
  S.raycaster.setFromCamera(S.pointer,S.camera)
  const hits=S.raycaster.intersectObject(S.instanceMesh)
  if (!hits.length) return
  const idx=hits[0].instanceId
  if (S.selectedIdx>=0) S.instanceMesh.setColorAt(S.selectedIdx,S.originalColors[S.selectedIdx])
  if (S.selectedIdx===idx) {
    S.selectedIdx=-1; S.selectedSlot=null; updateSlotInfoBox(null); updateCountSelected(0)
  } else {
    S.selectedIdx=idx; S.selectedSlot=S.slots[idx]
    S.instanceMesh.setColorAt(idx,new THREE.Color(STATUS_COLORS.selected))
    updateSlotInfoBox(S.slots[idx]); updateCountSelected(1)
  }
  S.instanceMesh.instanceColor.needsUpdate=true
}

// ─────────────────────────────────────────────
// RENDER
// ─────────────────────────────────────────────
function animate() {
  requestAnimationFrame(animate)
  S.controls.update()
  if (S.goldPointLight&&S.goldEffect) S.goldPointLight.intensity=1.5+Math.sin(Date.now()*.001)*.5
  S.renderer.render(S.scene,S.camera)
}
function onResize() {
  const c=document.getElementById('three-canvas')
  S.camera.aspect=c.clientWidth/c.clientHeight; S.camera.updateProjectionMatrix(); S.renderer.setSize(c.clientWidth,c.clientHeight)
}

// Fly-to
function flyToSelected() {
  if (S.selectedIdx<0) return
  const sl=S.slots[S.selectedIdx]; const {slotWidth:sw,slotHeight:sh,gap}=S
  const tx=(sl.col-1)*(sw+gap), ty=(sl.row-1)*(sh+gap)
  const sp=S.camera.position.clone(), ep=new THREE.Vector3(tx,ty,1.2)
  const st=S.controls.target.clone(), et=new THREE.Vector3(tx,ty,0)
  let t=0, dur=60
  ;(function step(){
    t++; const p=t<.5?2*t*t:-1+(4-2*t)*t; const pt=t/dur
    S.camera.position.lerpVectors(sp,ep,pt); S.controls.target.lerpVectors(st,et,pt); S.controls.update()
    if(t<dur) requestAnimationFrame(step)
  })()
}

// ─────────────────────────────────────────────
// UI HELPERS
// ─────────────────────────────────────────────
function updateLegendCounts() {
  const c={vacant:0,occupied:0,reserved:0}
  S.slots.forEach(s=>c[s.status]++)
  document.getElementById('count-vacant').textContent=c.vacant
  document.getElementById('count-occupied').textContent=c.occupied
  document.getElementById('count-reserved').textContent=c.reserved
  const tot=S.slots.length, pct=tot?Math.round(c.occupied/tot*100):0
  document.getElementById('stats-fill').style.width=pct+'%'
  document.getElementById('stats-label').textContent=`만석률 ${pct}% (${c.occupied}/${tot}기)`
}
function updateCountSelected(n){ document.getElementById('count-selected').textContent=n }
function showLoading(v){ document.getElementById('loading-overlay').classList[v?'add':'remove']('visible') }

function updateSlotInfoBox(slot) {
  const box=document.getElementById('slot-info-box')
  if (!slot) { box.innerHTML='<p class="info-hint">안치단을 클릭하면<br/>정보가 표시됩니다</p>'; return }
  const lm={vacant:'공석',occupied:'만석',reserved:'예약'}
  const bc=`status-badge status-${slot.status}`
  box.innerHTML=`
    <div class="slot-info">
      <div class="slot-info-row"><span class="slot-id">${slot.id}</span><span class="${bc}">${lm[slot.status]}</span></div>
      <hr class="slot-divider"/>
      <div class="slot-info-row"><span class="slot-info-label">위치</span><span class="slot-info-value">${slot.row}행 ${slot.col}열</span></div>
      ${slot.name?`
      <div class="slot-info-row"><span class="slot-info-label">안치자</span><span class="slot-info-value">${slot.name}</span></div>
      <div class="slot-info-row"><span class="slot-info-label">생년월일</span><span class="slot-info-value">${slot.dob||'-'}</span></div>
      <div class="slot-info-row"><span class="slot-info-label">기일</span><span class="slot-info-value">${slot.dod||'-'}</span></div>`:''}
      ${slot.note?`<div class="slot-info-row"><span class="slot-info-label">비고</span><span class="slot-info-value" style="color:var(--gold)">${slot.note}</span></div>`:''}
    </div>`
}

function applyTheme(name) {
  if (!S.instanceMesh) return
  S.theme=name
  const tc=THEMES[name]
  const mat=S.instanceMesh.material
  mat.color.set(tc.base); mat.metalness=tc.metalness; mat.roughness=tc.roughness
  mat.emissive.set(tc.emissive||0); mat.transparent=tc.transparent||false; mat.opacity=tc.opacity||1
  mat.needsUpdate=true
  updateThemeSummary()
  updateExportCodes()
}

// ─────────────────────────────────────────────
// THEME SUMMARY BAR
// ─────────────────────────────────────────────
const THEME_LABELS = { marble:'대리석', darkwood:'다크우드', glass:'글라스', gold:'골드' }

function updateThemeSummary() {
  const tempLabel = S.lightTemp > 70 ? '따뜻한 조명' : S.lightTemp < 35 ? '차가운 조명' : '중간 조명'
  const gfxLabel = S.goldEffect ? '골드 이펙트 ON' : '이펙트 OFF'
  const dot = document.querySelector('#theme-summary .ts-dot')
  const dotColors = { marble:'#d8d8d8', darkwood:'#5c3d2a', glass:'#6496c8', gold:'#bfa054' }
  if (dot) dot.style.background = dotColors[S.theme] || '#888'
  const el = document.getElementById('ts-text')
  if (el) el.textContent = `${THEME_LABELS[S.theme]} · ${tempLabel} · ${gfxLabel}`
}

// ─────────────────────────────────────────────
// EXPORT MODAL
// ─────────────────────────────────────────────
function buildViewerUrl(extra = '') {
  const base = location.origin
  const p = new URLSearchParams({
    cols:   S.cols,
    rows:   S.rows,
    width:  Math.round(S.slotWidth*100),
    height: Math.round(S.slotHeight*100),
    gap:    Math.round(S.gap*100),
    zone:   S.zoneName,
    theme:  S.theme,
    lt:     S.lightTemp,
    li:     S.lightIntensity,
    gfx:    S.goldEffect ? '1' : '0',
  })
  return `${base}/viewer?${p.toString()}${extra}`
}

function buildConfig() {
  return {
    cols:   S.cols,
    rows:   S.rows,
    width:  Math.round(S.slotWidth*100),
    height: Math.round(S.slotHeight*100),
    gap:    Math.round(S.gap*100),
    zone:   S.zoneName,
    theme:  S.theme,
    lightTemp:  S.lightTemp,
    lightInt:   S.lightIntensity,
    goldEffect: S.goldEffect,
  }
}

function getIframeSize() {
  const w = document.getElementById('iframe-w')?.value || '100%'
  const h = document.getElementById('iframe-h')?.value || '500px'
  return { w, h }
}

function updateExportCodes() {
  const url  = buildViewerUrl()
  const cfg  = buildConfig()
  const orig = location.origin
  const { w, h } = getIframeSize()

  // ── 요약 바
  document.getElementById('exp-zone').textContent  = S.zoneName
  document.getElementById('exp-size').textContent  = `${S.cols}열 × ${S.rows}행`
  document.getElementById('exp-theme').textContent = THEME_LABELS[S.theme] || S.theme
  document.getElementById('exp-light').textContent =
    `조명 ${S.lightTemp}% · ${S.goldEffect?'골드 ON':'골드 OFF'}`

  // ── iframe 코드
  document.getElementById('code-iframe').textContent =
`<iframe
  src="${url}"
  width="${w}"
  height="${h}"
  style="border:none;border-radius:12px"
  title="이루소 3D 봉안당 뷰어"
></iframe>`

  // ── script 코드
  document.getElementById('code-div').textContent =
`<div id="iruiso-viewer"
     data-cols="${cfg.cols}" data-rows="${cfg.rows}"
     data-width="${cfg.width}" data-height="${cfg.height}" data-gap="${cfg.gap}"
     data-zone="${cfg.zone}" data-theme="${cfg.theme}"
     data-lt="${cfg.lightTemp}" data-li="${cfg.lightInt}"
     data-gfx="${cfg.goldEffect?'1':'0'}"
     style="width:${w};height:${h}"></div>`

  document.getElementById('code-script').textContent =
`<script
  src="${orig}/static/iruiso-viewer.js"
  data-base="${orig}"
><\/script>`

  document.getElementById('code-api').textContent =
`// 테마 변경 (marble | darkwood | glass | gold)
IruisoViewer.setTheme('${cfg.theme}')

// 골드 이펙트
IruisoViewer.setGoldFx(${cfg.goldEffect})

// 조명 온도 (0 ~ 100)
IruisoViewer.setLightTemp(${cfg.lightTemp})

// 안치단 선택 이벤트
document.getElementById('iruiso-viewer')
  .addEventListener('iruiso:select', e => {
    console.log('선택된 안치단:', e.detail)
  })`

  // ── JSON config
  document.getElementById('code-json').textContent = JSON.stringify(cfg, null, 2)

  // demo link
  const demoLink = document.getElementById('iframe-demo-link')
  if (demoLink) demoLink.href = '/embed-demo'
}

function openExportModal() {
  updateExportCodes()
  document.getElementById('export-modal-backdrop').classList.remove('hidden')
  document.body.style.overflow = 'hidden'
}
function closeExportModal() {
  document.getElementById('export-modal-backdrop').classList.add('hidden')
  document.body.style.overflow = ''
}

// Tab switching
function activateTab(name) {
  document.querySelectorAll('.mtab').forEach(t=>t.classList.remove('active'))
  document.querySelectorAll('.tab-pane').forEach(p=>p.classList.remove('active'))
  document.querySelector(`.mtab[data-tab="${name}"]`)?.classList.add('active')
  document.getElementById(`tab-${name}`)?.classList.add('active')
}

// Copy helper
function copyText(text, btn) {
  navigator.clipboard.writeText(text).then(()=>{
    const orig = btn.textContent
    btn.textContent='✓ 복사됨'; btn.style.color='#4ade80'
    setTimeout(()=>{ btn.textContent=orig; btn.style.color='' }, 1800)
  })
}

// ─────────────────────────────────────────────
// iruiso-viewer.js (script embed) 자동 생성 내용
// → 서버에서 /static/iruiso-viewer.js 로 서빙
// ─────────────────────────────────────────────

// ─────────────────────────────────────────────
// MAIN INIT
// ─────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', () => {
  initThree()

  // Tooltip
  const tt = document.createElement('div')
  tt.id='slot-tooltip'; document.body.appendChild(tt)

  // Initial generate
  readUIState(); generateRoom()

  // ── 버튼
  document.getElementById('btn-generate').addEventListener('click', ()=>{ readUIState(); generateRoom() })
  document.getElementById('btn-reset-cam').addEventListener('click', ()=>{
    const cx=(S.cols*(S.slotWidth+S.gap))/2-S.slotWidth/2
    const cy=(S.rows*(S.slotHeight+S.gap))/2-S.slotHeight/2
    S.controls.target.set(cx,cy,0); S.camera.position.set(cx,cy+1,cx*1.4+3); S.controls.update()
  })
  document.getElementById('btn-top-view').addEventListener('click', ()=>{
    const cx=(S.cols*(S.slotWidth+S.gap))/2-S.slotWidth/2
    const cy=(S.rows*(S.slotHeight+S.gap))/2-S.slotHeight/2
    S.controls.target.set(cx,cy,0); S.camera.position.set(cx,cy+6,0.01); S.controls.update()
  })
  document.getElementById('btn-front-view').addEventListener('click', ()=>{
    const cx=(S.cols*(S.slotWidth+S.gap))/2-S.slotWidth/2
    const cy=(S.rows*(S.slotHeight+S.gap))/2-S.slotHeight/2
    S.controls.target.set(cx,cy,0); S.camera.position.set(cx,cy,6); S.controls.update()
  })
  document.getElementById('btn-fly-to').addEventListener('click', flyToSelected)
  document.getElementById('btn-open-export').addEventListener('click', openExportModal)
  document.getElementById('btn-close-export').addEventListener('click', closeExportModal)
  document.getElementById('export-modal-backdrop').addEventListener('click', e=>{
    if (e.target===e.currentTarget) closeExportModal()
  })

  // ── 테마 버튼
  document.querySelectorAll('.theme-btn').forEach(btn=>{
    btn.addEventListener('click', ()=>{
      document.querySelectorAll('.theme-btn').forEach(b=>b.classList.remove('active'))
      btn.classList.add('active')
      S.theme=btn.dataset.theme
      applyTheme(S.theme)
    })
  })

  // ── 슬라이더
  document.getElementById('light-temp').addEventListener('input', e=>{
    S.lightTemp=parseInt(e.target.value)
    const lbl = S.lightTemp>70?'따뜻함':S.lightTemp<35?'차가움':'보통'
    document.getElementById('light-temp-val').textContent=lbl
    setupLighting(); updateThemeSummary()
  })
  document.getElementById('light-intensity').addEventListener('input', e=>{
    S.lightIntensity=parseInt(e.target.value)
    document.getElementById('light-intensity-val').textContent=e.target.value+'%'
    setupLighting(); updateThemeSummary()
  })
  document.getElementById('gold-effect').addEventListener('change', e=>{
    S.goldEffect=e.target.checked; setupLighting(); updateThemeSummary()
  })
  document.getElementById('zone-name').addEventListener('input', e=>{
    S.zoneName=e.target.value
    document.getElementById('zone-overlay-text').textContent=S.zoneName
  })

  // ── 탭
  document.querySelectorAll('.mtab').forEach(btn=>{
    btn.addEventListener('click', ()=>activateTab(btn.dataset.tab))
  })

  // ── iframe 크기 프리셋
  document.querySelectorAll('.size-btn').forEach(btn=>{
    btn.addEventListener('click', ()=>{
      document.querySelectorAll('.size-btn').forEach(b=>b.classList.remove('active'))
      btn.classList.add('active')
      document.getElementById('iframe-w').value=btn.dataset.w
      document.getElementById('iframe-h').value=btn.dataset.h
      updateExportCodes()
    })
  })
  document.getElementById('iframe-w').addEventListener('input', updateExportCodes)
  document.getElementById('iframe-h').addEventListener('input', updateExportCodes)

  // ── 복사 버튼
  const copyPairs = [
    ['copy-iframe','code-iframe'],
    ['copy-div',   'code-div'],
    ['copy-script','code-script'],
    ['copy-api',   'code-api'],
    ['copy-json',  'code-json'],
  ]
  copyPairs.forEach(([btnId, codeId])=>{
    document.getElementById(btnId)?.addEventListener('click', function(){
      copyText(document.getElementById(codeId).textContent, this)
    })
  })

  // ── JSON 불러오기
  document.getElementById('btn-import-config').addEventListener('click', ()=>{
    const ta=document.getElementById('import-textarea')
    const ab=document.getElementById('btn-apply-config')
    ta.classList.toggle('hidden'); ab.classList.toggle('hidden')
  })
  document.getElementById('btn-apply-config').addEventListener('click', ()=>{
    try {
      const cfg = JSON.parse(document.getElementById('import-textarea').value)
      applyConfigToUI(cfg)
      readUIState(); generateRoom()
      document.getElementById('import-textarea').classList.add('hidden')
      document.getElementById('btn-apply-config').classList.add('hidden')
    } catch(e) { alert('JSON 형식 오류: '+e.message) }
  })

  // ESC close modal
  document.addEventListener('keydown', e=>{ if(e.key==='Escape') closeExportModal() })
})

function readUIState() {
  S.cols        = parseInt(document.getElementById('param-cols').value)||8
  S.rows        = parseInt(document.getElementById('param-rows').value)||5
  S.slotWidth   = (parseInt(document.getElementById('param-width').value)||40)/100
  S.slotHeight  = (parseInt(document.getElementById('param-height').value)||45)/100
  S.gap         = (parseInt(document.getElementById('param-gap').value)||5)/100
  S.zoneName    = document.getElementById('zone-name').value||'구역'
  S.lightTemp   = parseInt(document.getElementById('light-temp').value)
  S.lightIntensity = parseInt(document.getElementById('light-intensity').value)
  S.goldEffect  = document.getElementById('gold-effect').checked
  S.theme = document.querySelector('.theme-btn.active')?.dataset.theme || 'marble'
}

function applyConfigToUI(cfg) {
  if (cfg.cols)   { document.getElementById('param-cols').value   = cfg.cols   }
  if (cfg.rows)   { document.getElementById('param-rows').value   = cfg.rows   }
  if (cfg.width)  { document.getElementById('param-width').value  = cfg.width  }
  if (cfg.height) { document.getElementById('param-height').value = cfg.height }
  if (cfg.gap!=null){ document.getElementById('param-gap').value  = cfg.gap    }
  if (cfg.zone)   { document.getElementById('zone-name').value    = cfg.zone   }
  if (cfg.lightTemp!=null)  { document.getElementById('light-temp').value      = cfg.lightTemp  }
  if (cfg.lightInt!=null)   { document.getElementById('light-intensity').value = cfg.lightInt   }
  if (cfg.goldEffect!=null) { document.getElementById('gold-effect').checked   = cfg.goldEffect }
  if (cfg.theme) {
    document.querySelectorAll('.theme-btn').forEach(b=>b.classList.remove('active'))
    document.querySelector(`.theme-btn[data-theme="${cfg.theme}"]`)?.classList.add('active')
  }
}
