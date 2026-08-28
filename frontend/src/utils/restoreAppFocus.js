/**
 * 파일 선택 대화상자 직후 Windows Chrome 등에서
 * 브라우저 창이 뒤로 가거나 포커스를 잃는 현상 완화.
 */
export function restoreAppFocus(preferredEl) {
  const run = () => {
    try {
      if (typeof window !== "undefined") window.focus?.();
    } catch {
      /* ignore */
    }
    try {
      const el =
        preferredEl
        || (typeof document !== "undefined"
          && (document.activeElement === document.body
            ? null
            : document.activeElement))
        || (typeof document !== "undefined" && document.body);
      if (el && typeof el.focus === "function") {
        el.focus({ preventScroll: true });
      }
    } catch {
      /* ignore */
    }
  };

  run();
  if (typeof requestAnimationFrame === "function") {
    requestAnimationFrame(() => {
      run();
      requestAnimationFrame(run);
    });
  }
  [0, 50, 150, 400].forEach((ms) => {
    setTimeout(run, ms);
  });
}

/**
 * visibility/focus 복귀 시 한 번 더 포커스 (파일 다이얼로그 닫힌 직후)
 * @returns {() => void} cleanup
 */
export function armFocusRestoreAfterFileDialog(preferredEl) {
  let done = false;
  const finish = () => {
    if (done) return;
    done = true;
    restoreAppFocus(preferredEl);
    window.removeEventListener("focus", onWinFocus);
    document.removeEventListener("visibilitychange", onVis);
  };
  const onWinFocus = () => finish();
  const onVis = () => {
    if (document.visibilityState === "visible") finish();
  };
  window.addEventListener("focus", onWinFocus);
  document.addEventListener("visibilitychange", onVis);
  // 다이얼로그 취소 시에도 정리
  setTimeout(finish, 2500);
  return () => {
    done = true;
    window.removeEventListener("focus", onWinFocus);
    document.removeEventListener("visibilitychange", onVis);
  };
}
