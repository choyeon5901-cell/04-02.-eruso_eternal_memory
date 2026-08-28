export const TEXT_SCALE_KEY = "eruso-text-scale";

export const TEXT_SCALE_OPTIONS = [
  { id: "sm", label: "작게", scale: 0.9 },
  { id: "md", label: "보통", scale: 1 },
  { id: "lg", label: "조금 크게", scale: 1.1 },
  { id: "xl", label: "크게", scale: 1.3 },
  { id: "xxl", label: "가장 크게", scale: 1.5 },
];

export const TEXT_SCALE_DEFAULT = "md";

export function readTextScaleId() {
  try {
    const saved = localStorage.getItem(TEXT_SCALE_KEY);
    if (TEXT_SCALE_OPTIONS.some((o) => o.id === saved)) return saved;
  } catch {
    /* private mode */
  }
  return TEXT_SCALE_DEFAULT;
}

export function optionById(id) {
  return TEXT_SCALE_OPTIONS.find((o) => o.id === id) || TEXT_SCALE_OPTIONS[1];
}

export function applyTextScale(id) {
  const opt = optionById(id);
  document.documentElement.style.setProperty("--eruso-text-scale", String(opt.scale));
  document.documentElement.dataset.textScale = opt.id;
}

export function setTextScale(id) {
  applyTextScale(id);
  try {
    localStorage.setItem(TEXT_SCALE_KEY, id);
  } catch {
    /* ignore */
  }
  window.dispatchEvent(new CustomEvent("eruso:text-scale", { detail: id }));
}

export function initTextScale() {
  applyTextScale(readTextScaleId());
}
