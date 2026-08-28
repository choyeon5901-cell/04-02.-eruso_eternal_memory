import { useCallback, useState } from "react";
import API from "../api";

export const TRIBUTE_ACTIONS = [
  { id: "candle",  label: "촛불 켜기", svg: "/assets/icons/memorial/candle.svg" },
  { id: "incense", label: "향 올리기",  svg: "/assets/icons/memorial/incense.svg" },
  { id: "flower",  label: "꽃 바치기",  svg: "/assets/icons/memorial/flower.svg" },
];

export function tributeCountsFromRoom(room) {
  return {
    candle:  Number(room?.tribute_candle_count  || 0),
    incense: Number(room?.tribute_incense_count || 0),
    flower:  Number(room?.tribute_flower_count  || 0),
  };
}

/**
 * 공개·관리 공통 추모 행위 버튼 (촛불·향·꽃)
 */
export default function MemorialTributeActions({
  roomId,
  counts,
  onCountsChange,
  accentColor = "var(--eruso-gold-600,#C7A65B)",
  inkColor = "var(--eruso-ink-600,#6B7280)",
}) {
  const [busy, setBusy] = useState(null);
  const [flash, setFlash] = useState("");

  const handleTribute = useCallback(async (type, label) => {
    if (!roomId || busy) return;
    setBusy(type);
    setFlash("");
    try {
      const res = await API.post(`/memorial-rooms/${roomId}/tributes`, { type });
      const next = {
        candle:  Number(res.data?.tribute_candle_count  ?? counts?.candle  ?? 0),
        incense: Number(res.data?.tribute_incense_count ?? counts?.incense ?? 0),
        flower:  Number(res.data?.tribute_flower_count  ?? counts?.flower  ?? 0),
      };
      onCountsChange?.(next);
      setFlash(`${label} 마음을 전했습니다`);
      window.setTimeout(() => setFlash(""), 2200);
    } catch (e) {
      const msg = e?.response?.data?.detail || e?.message || "잠시 후 다시 시도해 주세요.";
      setFlash(typeof msg === "string" ? msg : "요청에 실패했습니다.");
    } finally {
      setBusy(null);
    }
  }, [roomId, busy, counts, onCountsChange]);

  return (
    <div style={{ marginBottom: 12 }}>
      <div style={{
        display: "flex",
        justifyContent: "center",
        gap: 28,
        padding: "8px 0 4px",
        flexWrap: "wrap",
      }}>
        {TRIBUTE_ACTIONS.map((act) => {
          const n = counts?.[act.id] ?? 0;
          const isBusy = busy === act.id;
          return (
            <button
              key={act.id}
              type="button"
              disabled={!!busy}
              onClick={() => handleTribute(act.id, act.label)}
              style={{
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                gap: 8,
                background: "none",
                border: "none",
                cursor: busy ? "wait" : "pointer",
                padding: 0,
                opacity: busy && !isBusy ? 0.55 : 1,
              }}
            >
              <div style={{
                width: 64, height: 64, borderRadius: "50%",
                background: "linear-gradient(180deg, var(--eruso-cream-100,#F5F1E8), var(--eruso-cream-200,#EBE2CF))",
                border: "1px solid var(--eruso-glass-border, rgba(31,53,86,0.10))",
                boxShadow: "var(--eruso-shadow-xs, 0 2px 8px rgba(31,53,86,0.08))",
                display: "flex", alignItems: "center", justifyContent: "center",
                transform: isBusy ? "scale(0.96)" : "none",
                transition: "transform 0.15s, box-shadow 0.15s",
              }}>
                <img src={act.svg} alt="" style={{ width: 36, height: 36 }} />
              </div>
              <span style={{
                fontSize: 12, fontWeight: 600,
                color: inkColor,
                letterSpacing: "0.02em",
              }}>
                {act.label}
              </span>
              <span style={{
                fontSize: 12, fontWeight: 700,
                color: accentColor,
                letterSpacing: "-0.01em",
                fontVariantNumeric: "tabular-nums",
                minWidth: "3ch",
                textAlign: "center",
              }}>
                {Number(n).toLocaleString()}
              </span>
            </button>
          );
        })}
      </div>
      {/* 안내 문구 높이 고정 → 아래 통계바가 위·아래로 튀지 않음 */}
      <div
        aria-live="polite"
        style={{
          minHeight: 36,
          marginTop: 8,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <p style={{
          margin: 0,
          textAlign: "center",
          fontSize: 13,
          color: accentColor,
          fontWeight: 600,
          opacity: flash ? 1 : 0,
          transition: "opacity 0.2s ease",
          pointerEvents: "none",
        }}>
          {flash || "\u00a0"}
        </p>
      </div>
    </div>
  );
}
