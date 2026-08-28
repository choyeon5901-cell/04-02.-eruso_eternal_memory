/**
 * MicButton.jsx — 음성 안내 버튼 (이모지 없음)
 */
import React from "react";
import { Microphone, CircleNotch } from "@phosphor-icons/react";

const GOLD = "#C7A65B";
const CREAM = "#F5F1E8";

const STATUS_LABEL = {
  idle: "음성으로 찾기",
  listening: "듣고 있습니다",
  processing: "잠시만 기다려 주세요",
};

export default function MicButton({ status, onPress, onRelease, compact = false }) {
  const size = compact ? 112 : 168;
  const listening = status === "listening";
  const processing = status === "processing";

  return (
    <div style={{
      display: "flex",
      flexDirection: "column",
      alignItems: "center",
      gap: compact ? 10 : 16,
    }}>
      <style>{`
        @keyframes kiosk-mic-pulse {
          0%   { box-shadow: 0 0 0 0 rgba(199,166,91,0.35); }
          70%  { box-shadow: 0 0 0 22px rgba(199,166,91,0); }
          100% { box-shadow: 0 0 0 0 rgba(199,166,91,0); }
        }
        @keyframes kiosk-spin {
          to { transform: rotate(360deg); }
        }
      `}</style>

      <button
        type="button"
        aria-label={STATUS_LABEL[status] || "마이크"}
        disabled={processing}
        onClick={status === "idle" ? onPress : (listening ? onRelease : undefined)}
        style={{
          width: size,
          height: size,
          borderRadius: "50%",
          border: `1.5px solid ${listening ? "rgba(199,166,91,0.7)" : "rgba(199,166,91,0.4)"}`,
          cursor: processing ? "not-allowed" : "pointer",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: listening
            ? "radial-gradient(circle at 40% 35%, rgba(80,40,40,0.9), #1a1218 70%)"
            : "radial-gradient(circle at 40% 35%, rgba(48,70,100,0.95), #0e1624 72%)",
          boxShadow: listening
            ? "0 0 0 1px rgba(199,166,91,0.25)"
            : "0 12px 36px rgba(0,0,0,0.35)",
          animation: listening ? "kiosk-mic-pulse 1.6s ease-out infinite" : "none",
          transition: "border-color 0.25s, background 0.25s",
          userSelect: "none",
          outline: "none",
        }}
      >
        {processing ? (
          <CircleNotch
            size={compact ? 36 : 48}
            weight="light"
            color={GOLD}
            style={{ animation: "kiosk-spin 1s linear infinite" }}
          />
        ) : (
          <Microphone
            size={compact ? 40 : 56}
            weight="light"
            color={listening ? "#E8B4B4" : GOLD}
          />
        )}
      </button>

      <span style={{
        color: CREAM,
        fontSize: compact ? 15 : 22,
        fontWeight: 600,
        letterSpacing: "-0.02em",
        fontFamily: "'Pretendard','Noto Sans KR',sans-serif",
      }}>
        {STATUS_LABEL[status]}
      </span>

      {status === "idle" && !compact && (
        <span style={{
          color: "rgba(245,241,232,0.5)",
          fontSize: 16,
          textAlign: "center",
        }}>
          버튼을 누른 뒤 말씀해 주세요
        </span>
      )}
    </div>
  );
}
