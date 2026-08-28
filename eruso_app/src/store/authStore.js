/**
 * src/store/authStore.js
 * 인증 상태 전역 이벤트 — AppNavigator 순환 참조 제거용
 */
let _listeners = [];

export function onAuthChange(fn) {
  _listeners.push(fn);
  return () => { _listeners = _listeners.filter(f => f !== fn); };
}

export function notifyAuthChange(loggedIn) {
  _listeners.forEach(fn => fn(loggedIn));
}
