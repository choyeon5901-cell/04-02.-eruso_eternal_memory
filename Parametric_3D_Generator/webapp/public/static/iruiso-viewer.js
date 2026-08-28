/**
 * iruiso-viewer.js
 * 이루소 3D 봉안당 뷰어 — 독립 임베드 스크립트
 *
 * 사용법:
 *   <div id="iruiso-viewer"
 *        data-cols="8" data-rows="5"
 *        data-width="40" data-height="45" data-gap="5"
 *        data-zone="봉안당명" data-theme="marble"
 *        data-lt="65" data-li="100" data-gfx="1"
 *        style="width:100%;height:500px"></div>
 *
 *   <script src="https://your-domain/static/iruiso-viewer.js"
 *           data-base="https://your-domain"></script>
 *
 * API:
 *   IruisoViewer.setTheme('gold')
 *   IruisoViewer.setGoldFx(true)
 *   IruisoViewer.setLightTemp(80)
 *   IruisoViewer.setLightInt(120)
 *   element.addEventListener('iruiso:select', e => console.log(e.detail))
 */
;(function () {
  'use strict'

  // ─── base URL 결정
  const scriptTag = document.currentScript
  const BASE = (scriptTag && scriptTag.getAttribute('data-base')) ||
               (scriptTag && new URL(scriptTag.src).origin) ||
               location.origin

  // ─── 마운트 대상 탐색
  const mounts = document.querySelectorAll('[id^="iruiso-viewer"], [data-iruiso]')

  function buildViewerUrl(el) {
    const d = el.dataset
    const p = new URLSearchParams({
      cols:   d.cols   || '8',
      rows:   d.rows   || '5',
      width:  d.width  || '40',
      height: d.height || '45',
      gap:    d.gap    || '5',
      zone:   d.zone   || '봉안당',
      theme:  d.theme  || 'marble',
      lt:     d.lt     || '65',
      li:     d.li     || '100',
      gfx:    d.gfx    || '1',
    })
    return BASE + '/viewer?' + p.toString()
  }

  // ─── 각 마운트에 iframe 삽입
  const iframes = []

  mounts.forEach(el => {
    const iframe = document.createElement('iframe')
    iframe.src             = buildViewerUrl(el)
    iframe.style.width     = '100%'
    iframe.style.height    = '100%'
    iframe.style.border    = 'none'
    iframe.style.display   = 'block'
    iframe.title           = '이루소 3D 봉안당 뷰어'
    iframe.allowFullscreen = true

    // 안치단 선택 이벤트 중계 (postMessage → CustomEvent)
    window.addEventListener('message', ev => {
      if (!ev.data || ev.data.type !== 'IRUISO_SELECT') return
      el.dispatchEvent(new CustomEvent('iruiso:select', { detail: ev.data.slot, bubbles: true }))
    })

    el.innerHTML = ''
    el.appendChild(iframe)
    iframes.push({ el, iframe })
  })

  // ─── Public API
  function broadcast(cmd, value) {
    iframes.forEach(({ iframe }) => {
      iframe.contentWindow?.postMessage({ type: 'IRUISO_CMD', cmd, value }, '*')
    })
  }

  window.IruisoViewer = {
    /** 테마 변경: marble | darkwood | glass | gold */
    setTheme:    (v) => broadcast('setTheme', v),
    /** 골드 발광 이펙트 on/off */
    setGoldFx:   (v) => broadcast('setGoldFx', Boolean(v)),
    /** 조명 온도 0(차가운) ~ 100(따뜻한) */
    setLightTemp:(v) => broadcast('setLightTemp', Number(v)),
    /** 조명 세기 10 ~ 200 */
    setLightInt: (v) => broadcast('setLightInt', Number(v)),
    /** 뷰어 재로드 */
    reload:      ()  => broadcast('reload'),
    /** 개별 iframe 접근 */
    iframes,
  }

  // ─── 마운트가 아직 없을 경우 DOMContentLoaded 후 재시도
  if (!mounts.length) {
    document.addEventListener('DOMContentLoaded', () => {
      const late = document.querySelectorAll('[id^="iruiso-viewer"], [data-iruiso]')
      late.forEach(el => {
        const iframe = document.createElement('iframe')
        iframe.src             = buildViewerUrl(el)
        iframe.style.cssText   = 'width:100%;height:100%;border:none;display:block'
        iframe.title           = '이루소 3D 봉안당 뷰어'
        iframe.allowFullscreen = true
        el.innerHTML = ''
        el.appendChild(iframe)
        iframes.push({ el, iframe })
      })
    })
  }
})()
