/**
 * src/store/memorialStore.js
 * 추모관 목록 갱신 이벤트 — 전역 pub/sub
 */
let _listeners = [];

export function onMemorialChange(fn) {
  _listeners.push(fn);
  return () => { _listeners = _listeners.filter(f => f !== fn); };
}

export function notifyMemorialChange() {
  _listeners.forEach(fn => fn());
}
