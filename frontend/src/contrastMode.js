export const CONTRAST_KEY = "eruso-contrast";
export const CONTRAST_HIGH = "high";
export const CONTRAST_NORMAL = "normal";

export function readContrast() {
  try {
    const saved = localStorage.getItem(CONTRAST_KEY);
    if (saved === CONTRAST_HIGH || saved === CONTRAST_NORMAL) return saved;
  } catch {
    /* private mode */
  }
  if (typeof window !== "undefined" && window.matchMedia?.("(prefers-contrast: more)").matches) {
    return CONTRAST_HIGH;
  }
  return CONTRAST_NORMAL;
}

export function applyContrast(mode) {
  const high = mode === CONTRAST_HIGH;
  const root = document.documentElement;
  root.dataset.contrast = high ? CONTRAST_HIGH : CONTRAST_NORMAL;
  root.style.colorScheme = high ? "dark" : "light";
}

export function setContrast(mode) {
  applyContrast(mode);
  try {
    localStorage.setItem(CONTRAST_KEY, mode);
  } catch {
    /* ignore */
  }
  window.dispatchEvent(new CustomEvent("eruso:contrast", { detail: mode }));
}

export function toggleContrast() {
  const next = readContrast() === CONTRAST_HIGH ? CONTRAST_NORMAL : CONTRAST_HIGH;
  setContrast(next);
  return next;
}

export function initContrastMode() {
  applyContrast(readContrast());
}
