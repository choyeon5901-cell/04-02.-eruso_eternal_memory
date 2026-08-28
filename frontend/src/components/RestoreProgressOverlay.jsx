/**
 * AI 사진 복원 진행 오버레이 — 진행율(%) + 모던 상태 아이콘
 */
import React from "react";
import {
  CheckCircle2,
  CircleDashed,
  CloudUpload,
  LoaderCircle,
  ScanLine,
  WandSparkles,
  XCircle,
} from "lucide-react";
import { getRestoreProgressMeta } from "../api/photoRestore";

const ICON_MAP = {
  queueing: LoaderCircle,
  queued: CircleDashed,
  preparing: ScanLine,
  restoring: WandSparkles,
  saving: CloudUpload,
  done: CheckCircle2,
  failed: XCircle,
};

export default function RestoreProgressOverlay({ progress, visible }) {
  if (!visible) return null;

  const meta = getRestoreProgressMeta(progress);
  const Icon = ICON_MAP[meta.stage] || LoaderCircle;
  const spinning = meta.spinning;
  const pct = Math.max(0, Math.min(100, Number(meta.pct) || 0));
  const failed = meta.stage === "failed";

  return (
    <div
      style={{
        position: "absolute",
        inset: 0,
        background: "rgba(8,12,24,0.72)",
        color: "#fff",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        gap: 14,
        padding: 20,
        zIndex: 2,
      }}
      aria-live="polite"
      aria-busy={meta.stage !== "done" && meta.stage !== "failed"}
    >
      <div
        style={{
          position: "relative",
          width: 72,
          height: 72,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        {/* soft ring track */}
        <div
          style={{
            position: "absolute",
            inset: 0,
            borderRadius: "50%",
            background: "rgba(199,166,91,0.12)",
            border: "1px solid rgba(199,166,91,0.28)",
          }}
        />
        {/* animated progress arc */}
        {spinning ? (
          <svg
            width="72"
            height="72"
            viewBox="0 0 72 72"
            style={{
              position: "absolute",
              inset: 0,
              animation: "restoreSpin 1.1s linear infinite",
            }}
            aria-hidden
          >
            <circle
              cx="36"
              cy="36"
              r="30"
              fill="none"
              stroke="rgba(223,195,140,0.18)"
              strokeWidth="2.5"
            />
            <circle
              cx="36"
              cy="36"
              r="30"
              fill="none"
              stroke="#DFC38C"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeDasharray="48 140"
            />
          </svg>
        ) : null}
        <div
          style={{
            width: 44,
            height: 44,
            borderRadius: "50%",
            background: failed ? "rgba(249,112,102,0.14)" : "rgba(199,166,91,0.16)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            zIndex: 1,
          }}
        >
          <Icon
            size={22}
            color={failed ? "#F97066" : "#DFC38C"}
            strokeWidth={1.75}
            style={
              meta.stage === "queueing" || meta.stage === "restoring"
                ? { animation: "restorePulse 1.6s ease-in-out infinite" }
                : undefined
            }
          />
        </div>
      </div>

      <div style={{ textAlign: "center" }}>
        <div style={{ fontWeight: 700, fontSize: 15, letterSpacing: "-0.01em" }}>
          {meta.label}
        </div>
        <div
          style={{
            marginTop: 6,
            fontWeight: 800,
            fontSize: 22,
            color: "#DFC38C",
            fontVariantNumeric: "tabular-nums",
          }}
        >
          {pct}%
        </div>
      </div>

      <div
        style={{
          width: "min(280px, 86%)",
          height: 8,
          borderRadius: 2,
          background: "rgba(255,255,255,0.16)",
          overflow: "hidden",
        }}
        role="progressbar"
        aria-valuenow={pct}
        aria-valuemin={0}
        aria-valuemax={100}
      >
        <div
          style={{
            width: `${pct}%`,
            height: "100%",
            borderRadius: 2,
            background: "linear-gradient(90deg, #C7A65B, #E8D5A3)",
            transition: "width 0.45s ease",
            boxShadow: "0 0 12px rgba(199,166,91,0.45)",
          }}
        />
      </div>

      <div
        style={{
          display: "flex",
          gap: 6,
          flexWrap: "wrap",
          justifyContent: "center",
          maxWidth: 320,
        }}
      >
        {STEPS.map((step) => {
          const active = meta.stage === step.id || (meta.stage === "queueing" && step.id === "queued");
          const done =
            STEP_ORDER.indexOf(meta.stage) > STEP_ORDER.indexOf(step.id) ||
            meta.stage === "done";
          const StepIcon = step.Icon;
          return (
            <div
              key={step.id}
              style={{
                display: "flex",
                alignItems: "center",
                gap: 4,
                padding: "4px 8px",
                borderRadius: 2,
                fontSize: 11,
                fontWeight: 600,
                background: active
                  ? "rgba(199,166,91,0.28)"
                  : done
                    ? "rgba(255,255,255,0.08)"
                    : "transparent",
                color: active ? "#DFC38C" : done ? "rgba(255,255,255,0.75)" : "rgba(255,255,255,0.35)",
                border: active ? "1px solid rgba(199,166,91,0.5)" : "1px solid transparent",
              }}
            >
              <StepIcon size={12} strokeWidth={2.2} />
              {step.label}
            </div>
          );
        })}
      </div>

      <style>{`
        @keyframes restoreSpin {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }
        @keyframes restorePulse {
          0%, 100% { opacity: 0.7; transform: scale(1); }
          50% { opacity: 1; transform: scale(1.06); }
        }
      `}</style>
    </div>
  );
}

const STEP_ORDER = ["queued", "preparing", "restoring", "saving", "done"];

const STEPS = [
  { id: "queued", label: "대기", Icon: CircleDashed },
  { id: "preparing", label: "준비", Icon: ScanLine },
  { id: "restoring", label: "AI복원", Icon: WandSparkles },
  { id: "saving", label: "저장", Icon: CloudUpload },
];
