/** 알림함 실시간 갱신 신호 — 같은 탭 / 다른 탭 */
export function broadcastNoticesChanged() {
  try {
    window.dispatchEvent(new CustomEvent("eruso:notices-changed"));
  } catch {
    /* ignore */
  }
  try {
    const bc = new BroadcastChannel("eruso-notices");
    bc.postMessage({ type: "changed", at: Date.now() });
    bc.close();
  } catch {
    /* ignore */
  }
}
