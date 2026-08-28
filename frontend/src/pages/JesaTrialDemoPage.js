/**
 * JesaTrialDemoPage.js — 온라인 제사당 무료체험 (15초 단계 안내)
 * 경로: /jesa-trial/demo?svc=general|premium
 *
 * 제사 시작 후 흐름을 동영상처럼 순서대로 설명하고 15초 내 마무리합니다.
 */
import React, { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { getCurrentUser, resolveHomePath } from "../auth";

const FONT = "'Noto Sans KR', sans-serif";
const TRIAL_MS = 15_000;

/** 일반·프리미엄 공통 축약 단계 (약 15초 / N단계) */
const TRIAL_STEPS_GENERAL = [
  {
    title: "제사 시작 · 입장",
    narrate: "온라인 제사당에 입장합니다. 가족과 함께 모일 공간이 준비됩니다.",
    visual: "입장",
  },
  {
    title: "상차림 준비",
    narrate: "기본 상차림이 차려집니다. 제사상 위 음식이 순서대로 놓입니다.",
    visual: "상차림",
  },
  {
    title: "분향",
    narrate: "향을 피워 고인을 모십니다. 경건한 마음으로 예를 올립니다.",
    visual: "분향",
  },
  {
    title: "잔 올리기",
    narrate: "잔을 올려 술을 올립니다. 제사 절차의 핵심 예입니다.",
    visual: "잔올리기",
  },
  {
    title: "재배",
    narrate: "두 번 절하여 예를 표합니다. 함께하는 가족과 마음을 나눕니다.",
    visual: "재배",
  },
  {
    title: "체험 마무리",
    narrate: "짧은 체험이 끝났습니다. 실이용에서는 전체 절차를 끝까지 진행할 수 있습니다.",
    visual: "마무리",
  },
];

const TRIAL_STEPS_PREMIUM = [
  {
    title: "프리미엄 제사 시작",
    narrate: "성심 프리미엄 제사당에 입장합니다. 한지 Formal 공간이 열립니다.",
    visual: "입장",
  },
  {
    title: "고인 선택 · 연동",
    narrate: "추모관과 연동된 고인을 모십니다. 영정과 지방이 준비됩니다.",
    visual: "고인",
  },
  {
    title: "상차림 · 향 연기",
    narrate: "정성스러운 상차림과 향 연기가 연출됩니다.",
    visual: "상차림",
  },
  {
    title: "음성멘트 · 절차",
    narrate: "음성멘트로 예식 단계를 안내합니다. 15단계 중 핵심만 미리 보여 드립니다.",
    visual: "안내",
  },
  {
    title: "지방 3D · 재배",
    narrate: "지방 3D 소각과 재배로 예를 올립니다.",
    visual: "3D",
  },
  {
    title: "체험 마무리",
    narrate: "프리미엄 체험이 끝났습니다. 실이용 예약 후 전체 예식을 이용하실 수 있습니다.",
    visual: "마무리",
  },
];

function useTrialPlayer(steps, totalMs, remountKey = "0") {
  const [stepIndex, setStepIndex] = useState(0);
  const [elapsed, setElapsed] = useState(0);
  const [done, setDone] = useState(false);
  const startRef = useRef(Date.now());

  const stepDuration = totalMs / Math.max(steps.length, 1);

  useEffect(() => {
    startRef.current = Date.now();
    setStepIndex(0);
    setElapsed(0);
    setDone(false);
    const tick = window.setInterval(() => {
      const t = Date.now() - startRef.current;
      if (t >= totalMs) {
        setElapsed(totalMs);
        setStepIndex(steps.length - 1);
        setDone(true);
        window.clearInterval(tick);
        return;
      }
      setElapsed(t);
      setStepIndex(Math.min(steps.length - 1, Math.floor(t / stepDuration)));
    }, 100);
    return () => window.clearInterval(tick);
  }, [steps, totalMs, stepDuration, remountKey]);

  return { stepIndex, elapsed, done, stepDuration, progress: elapsed / totalMs };
}

export default function JesaTrialDemoPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const svc = (searchParams.get("svc") || "general").toLowerCase() === "premium"
    ? "premium"
    : "general";

  const steps = useMemo(
    () => (svc === "premium" ? TRIAL_STEPS_PREMIUM : TRIAL_STEPS_GENERAL),
    [svc]
  );
  const remountKey = searchParams.get("t") || "0";
  const { stepIndex, elapsed, done, progress } = useTrialPlayer(steps, TRIAL_MS, remountKey);
  const step = steps[stepIndex] || steps[0];
  const remainSec = Math.max(0, Math.ceil((TRIAL_MS - elapsed) / 1000));

  const accent = svc === "premium" ? "#A83232" : "#5C4330";
  const label = svc === "premium" ? "성심 프리미엄 · 무료체험" : "성심 일반 · 무료체험";

  return (
    <div
      style={{
        minHeight: "100vh",
        background: "linear-gradient(165deg, #1A1613 0%, #2A221C 45%, #1F3556 100%)",
        fontFamily: FONT,
        color: "#F5EFE0",
        display: "flex",
        flexDirection: "column",
        boxSizing: "border-box",
      }}
    >
      <header
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          padding: "16px 24px",
          borderBottom: "1px solid rgba(245,239,224,0.12)",
        }}
      >
        <button
          type="button"
          onClick={() => navigate("/service-select?mode=trial")}
          style={{
            background: "none",
            border: "none",
            color: "rgba(245,239,224,0.7)",
            cursor: "pointer",
            fontFamily: FONT,
            fontSize: 13,
          }}
        >
          ← 체험 선택
        </button>
        <span style={{ fontSize: 12, letterSpacing: "0.14em", color: accent, fontWeight: 700 }}>
          {label}
        </span>
        <span style={{ fontSize: 13, fontWeight: 600, minWidth: 52, textAlign: "right" }}>
          {done ? "완료" : `${remainSec}초`}
        </span>
      </header>

      {/* progress */}
      <div style={{ height: 3, background: "rgba(245,239,224,0.12)" }}>
        <div
          style={{
            height: "100%",
            width: `${Math.min(100, progress * 100)}%`,
            background: accent,
            transition: "width 0.1s linear",
          }}
        />
      </div>

      <main
        style={{
          flex: 1,
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          padding: "32px 24px 48px",
          textAlign: "center",
          maxWidth: 720,
          margin: "0 auto",
          width: "100%",
          boxSizing: "border-box",
        }}
      >
        {!done ? (
          <>
            <div
              aria-hidden
              style={{
                width: 120,
                height: 120,
                borderRadius: "50%",
                border: `2px solid ${accent}`,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                marginBottom: 28,
                background: "rgba(245,239,224,0.06)",
                boxShadow: `0 0 40px ${accent}33`,
                animation: "jesaPulse 1.6s ease-in-out infinite",
              }}
            >
              <span
                style={{
                  fontFamily: "'Noto Serif KR', serif",
                  fontSize: 22,
                  fontWeight: 700,
                  color: accent,
                }}
              >
                {step.visual}
              </span>
            </div>

            <p
              style={{
                margin: "0 0 10px",
                fontSize: 12,
                letterSpacing: "0.16em",
                textTransform: "uppercase",
                color: "rgba(245,239,224,0.45)",
              }}
            >
              STEP {stepIndex + 1} / {steps.length}
            </p>
            <h1
              style={{
                margin: "0 0 16px",
                fontSize: "clamp(24px, 4vw, 34px)",
                fontWeight: 700,
                fontFamily: "'Noto Serif KR', serif",
                lineHeight: 1.35,
              }}
            >
              {step.title}
            </h1>
            <p
              style={{
                margin: 0,
                fontSize: 16,
                lineHeight: 1.75,
                color: "rgba(245,239,224,0.82)",
                maxWidth: 480,
              }}
            >
              {step.narrate}
            </p>

            {/* step dots */}
            <div
              style={{
                display: "flex",
                gap: 8,
                marginTop: 36,
                flexWrap: "wrap",
                justifyContent: "center",
              }}
            >
              {steps.map((_, i) => (
                <span
                  key={i}
                  style={{
                    width: i === stepIndex ? 22 : 8,
                    height: 8,
                    borderRadius: 2,
                    background: i <= stepIndex ? accent : "rgba(245,239,224,0.2)",
                    transition: "all 0.25s ease",
                  }}
                />
              ))}
            </div>
          </>
        ) : (
          <>
            <p
              style={{
                margin: "0 0 12px",
                fontSize: 12,
                letterSpacing: "0.16em",
                color: accent,
                fontWeight: 700,
              }}
            >
              TRIAL COMPLETE
            </p>
            <h1
              style={{
                margin: "0 0 14px",
                fontSize: "clamp(24px, 4vw, 32px)",
                fontFamily: "'Noto Serif KR', serif",
                fontWeight: 700,
              }}
            >
              무료체험이 끝났습니다
            </h1>
            <p
              style={{
                margin: "0 0 28px",
                fontSize: 15,
                lineHeight: 1.7,
                color: "rgba(245,239,224,0.75)",
                maxWidth: 440,
              }}
            >
              약 15초 동안 제사 흐름을 순서대로 안내드렸습니다.
              <br />
              실이용은 이용권을 선택·결제하신 뒤 상차림으로 이어집니다.
            </p>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 12, justifyContent: "center" }}>
              <button
                type="button"
                onClick={() => navigate("/service-select")}
                style={{
                  padding: "12px 24px",
                  borderRadius: 2,
                  border: "none",
                  background: accent,
                  color: "#FBF7ED",
                  fontWeight: 700,
                  fontSize: 14,
                  cursor: "pointer",
                  fontFamily: FONT,
                }}
              >
                실이용 · 이용권 예약 →
              </button>
              <button
                type="button"
                onClick={() => {
                  navigate(`/jesa-trial/demo?svc=${svc}&t=${Date.now()}`, { replace: true });
                }}
                style={{
                  padding: "12px 24px",
                  borderRadius: 2,
                  border: "1.5px solid rgba(245,239,224,0.35)",
                  background: "transparent",
                  color: "#F5EFE0",
                  fontWeight: 600,
                  fontSize: 14,
                  cursor: "pointer",
                  fontFamily: FONT,
                }}
              >
                다시 보기
              </button>
              <button
                type="button"
                onClick={() => {
                  const loggedIn = !!(
                    getCurrentUser({ context: "user" })
                    || getCurrentUser({ context: "admin" })
                  );
                  if (!loggedIn) {
                    navigate("/signup?from=service-select&mode=trial", {
                      state: {
                        from: "/service-select?mode=trial",
                        reason: "signup_required",
                      },
                    });
                    return;
                  }
                  navigate(resolveHomePath());
                }}
                style={{
                  padding: "12px 24px",
                  borderRadius: 2,
                  border: "none",
                  background: "rgba(245,239,224,0.1)",
                  color: "rgba(245,239,224,0.85)",
                  fontWeight: 600,
                  fontSize: 14,
                  cursor: "pointer",
                  fontFamily: FONT,
                }}
              >
                홈으로
              </button>
            </div>
          </>
        )}
      </main>

      <style>{`
        @keyframes jesaPulse {
          0%, 100% { transform: scale(1); opacity: 1; }
          50% { transform: scale(1.04); opacity: 0.92; }
        }
      `}</style>
    </div>
  );
}
