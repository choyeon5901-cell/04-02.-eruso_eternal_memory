import { useEffect, useState } from "react";
import {
  CONTRAST_HIGH,
  initContrastMode,
  readContrast,
  toggleContrast,
} from "../contrastMode";

/**
 * 디지털 정부 UI/UX — 선명한 화면 모드 전환
 */
export default function HighContrastToggle({ className = "", variant = "muted" }) {
  const [high, setHigh] = useState(() => readContrast() === CONTRAST_HIGH);

  useEffect(() => {
    initContrastMode();
    setHigh(readContrast() === CONTRAST_HIGH);
    const onChange = (e) => setHigh(e.detail === CONTRAST_HIGH);
    window.addEventListener("eruso:contrast", onChange);
    return () => window.removeEventListener("eruso:contrast", onChange);
  }, []);

  return (
    <button
      type="button"
      className={`high-contrast-toggle high-contrast-toggle--${variant} ${className}`.trim()}
      aria-pressed={high}
      onClick={() => setHigh(toggleContrast() === CONTRAST_HIGH)}
    >
      {high ? "기본 화면" : "선명한 화면"}
    </button>
  );
}
