import { useCallback, useEffect, useMemo, useRef, useState } from "react";

const REL_LABELS = {
  family: "가족",
  friend: "친구",
  colleague: "동료",
  acquaintance: "지인",
  neighbor: "이웃",
  other: "기타",
  가족: "가족",
  친구: "친구",
  동료: "동료",
  이웃: "이웃",
  지인: "지인",
  기타: "기타",
};

const INTERVAL_MS = 4500;
const SWIPE_THRESHOLD = 48;

function formatDate(iso) {
  if (!iso) return "";
  try {
    return new Date(iso).toLocaleDateString("ko-KR", {
      year: "numeric",
      month: "long",
      day: "numeric",
    });
  } catch {
    return String(iso).slice(0, 10);
  }
}

/**
 * 방명록 남긴글 — 자동 롤링 + 좌우 스와이프로 넘기기
 * 왼쪽 ← 다음 / 오른쪽 → 이전
 */
export default function GuestbookRollingMessages({ entries = [], onIndexChange }) {
  const list = useMemo(
    () => (Array.isArray(entries) ? entries.filter(Boolean) : []),
    [entries],
  );
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [animKey, setAnimKey] = useState(0);
  const [dir, setDir] = useState(1); // 1 = next(left), -1 = prev(right)
  const [dragX, setDragX] = useState(0);
  const [dragging, setDragging] = useState(false);
  const reduceMotion = useRef(false);
  const swipeRef = useRef({
    active: false,
    pointerId: null,
    startX: 0,
    startY: 0,
    dx: 0,
    dy: 0,
    locked: false,
  });
  const stageRef = useRef(null);
  const onIndexChangeRef = useRef(onIndexChange);
  onIndexChangeRef.current = onIndexChange;

  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return;
    reduceMotion.current = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  }, []);

  useEffect(() => {
    setIndex(0);
    setAnimKey((k) => k + 1);
    setDragX(0);
  }, [list.length]);

  useEffect(() => {
    onIndexChangeRef.current?.(index, list.length);
  }, [index, list.length]);

  const go = useCallback((nextDir) => {
    if (list.length <= 1) return;
    setDir(nextDir);
    setIndex((i) => {
      const n = list.length;
      return nextDir > 0 ? (i + 1) % n : (i - 1 + n) % n;
    });
    setAnimKey((k) => k + 1);
    setDragX(0);
  }, [list.length]);

  const autoPaused = paused || dragging || reduceMotion.current || list.length <= 1;

  useEffect(() => {
    if (autoPaused) return undefined;
    const id = window.setInterval(() => go(1), INTERVAL_MS);
    return () => window.clearInterval(id);
  }, [autoPaused, go, index]);

  const onPointerDown = (e) => {
    if (list.length <= 1) return;
    if (e.button != null && e.button !== 0) return;
    const st = swipeRef.current;
    st.active = true;
    st.pointerId = e.pointerId;
    st.startX = e.clientX;
    st.startY = e.clientY;
    st.dx = 0;
    st.dy = 0;
    st.locked = false;
    setDragging(true);
    setPaused(true);
    try {
      stageRef.current?.setPointerCapture?.(e.pointerId);
    } catch { /* ignore */ }
  };

  const onPointerMove = (e) => {
    const st = swipeRef.current;
    if (!st.active || st.pointerId !== e.pointerId) return;
    st.dx = e.clientX - st.startX;
    st.dy = e.clientY - st.startY;

    if (!st.locked) {
      if (Math.abs(st.dx) > 8 || Math.abs(st.dy) > 8) {
        /* 세로가 더 크면 페이지 스크롤에 양보 */
        if (Math.abs(st.dy) > Math.abs(st.dx) * 1.15) {
          st.active = false;
          setDragging(false);
          setPaused(false);
          setDragX(0);
          try {
            stageRef.current?.releasePointerCapture?.(st.pointerId);
          } catch { /* ignore */ }
          st.pointerId = null;
          return;
        }
        st.locked = true;
      }
    }
    if (st.locked) {
      setDragX(st.dx);
    }
  };

  const finishSwipe = (e) => {
    const st = swipeRef.current;
    if (!st.active && !st.locked) {
      setDragging(false);
      setPaused(false);
      return;
    }
    if (st.pointerId != null && e?.pointerId != null && st.pointerId !== e.pointerId) return;
    const wasLocked = st.locked;
    const dx = st.dx;
    st.active = false;
    st.locked = false;
    try {
      if (st.pointerId != null) stageRef.current?.releasePointerCapture?.(st.pointerId);
    } catch { /* ignore */ }
    st.pointerId = null;
    setDragging(false);
    setPaused(false);

    if (wasLocked && Math.abs(dx) >= SWIPE_THRESHOLD) {
      /* 왼쪽 ← 다음 / 오른쪽 → 이전 */
      go(dx < 0 ? 1 : -1);
    } else {
      setDragX(0);
    }
  };

  if (list.length === 0) return null;

  const entry = list[Math.min(index, list.length - 1)] || list[0];
  const name = entry.guest_name || entry.author_name || "익명";
  const relRaw = entry.relationship || entry.relation || "";
  const rel = REL_LABELS[relRaw] || relRaw;
  const message = entry.message || entry.content || "";
  const when = formatDate(entry.created_at);
  const dragOpacity = dragging
    ? Math.max(0.45, 1 - Math.abs(dragX) / 240)
    : 1;

  return (
    <div className="guestbook-rolling" style={wrap}>
      <div
        ref={stageRef}
        role="region"
        aria-label="남긴글 롤링. 좌우로 밀어 다른 글을 볼 수 있습니다."
        aria-live="polite"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={finishSwipe}
        onPointerCancel={finishSwipe}
        style={{
          ...stage,
          touchAction: "pan-y",
          cursor: list.length > 1 ? (dragging ? "grabbing" : "grab") : "default",
          userSelect: dragging ? "none" : "text",
          WebkitUserSelect: dragging ? "none" : "text",
        }}
      >
        <article
          key={animKey}
          className={
            dragging
              ? "guestbook-rolling__card is-dragging"
              : `guestbook-rolling__card guestbook-rolling__card--${dir > 0 ? "next" : "prev"}`
          }
          style={{
            ...card,
            transform: dragging ? `translateX(${dragX}px)` : undefined,
            opacity: dragOpacity,
            transition: dragging ? "none" : "transform 0.2s ease, opacity 0.2s ease",
          }}
        >
          <div style={header}>
            <div style={avatar} aria-hidden>
              {(name || "?")[0]}
            </div>
            <div style={{ minWidth: 0, flex: 1 }}>
              <div style={{ display: "flex", alignItems: "baseline", gap: 8, flexWrap: "wrap" }}>
                <strong style={nameStyle}>{name}</strong>
                {rel ? <span style={relStyle}>{rel}</span> : null}
              </div>
              {when ? <div style={dateStyle}>{when}</div> : null}
            </div>
          </div>
          <p style={messageStyle}>{message}</p>
        </article>
      </div>

      {list.length > 1 && (
        <div
          className="guestbook-rolling__progress"
          style={progressWrap}
        >
          <button
            type="button"
            aria-label={`남긴글 진행 ${index + 1} / ${list.length}. 위치를 눌러 이동할 수 있습니다.`}
            onClick={(e) => {
              const rect = e.currentTarget.getBoundingClientRect();
              const x = e.clientX - rect.left;
              const ratio = rect.width > 0 ? x / rect.width : 0;
              const i = Math.min(
                list.length - 1,
                Math.max(0, Math.floor(ratio * list.length)),
              );
              if (i === index) return;
              setDir(i >= index ? 1 : -1);
              setIndex(i);
              setAnimKey((k) => k + 1);
              setDragX(0);
            }}
            style={progressBtn}
          >
            <span style={progressTrack} aria-hidden>
              <span
                style={{
                  ...progressFill,
                  width: `${((index + 1) / list.length) * 100}%`,
                }}
              />
            </span>
          </button>
        </div>
      )}

      <style>{`
        @keyframes guestbook-roll-in-next {
          from { opacity: 0; transform: translateX(28px); }
          to   { opacity: 1; transform: translateX(0); }
        }
        @keyframes guestbook-roll-in-prev {
          from { opacity: 0; transform: translateX(-28px); }
          to   { opacity: 1; transform: translateX(0); }
        }
        .guestbook-rolling__card--next:not(.is-dragging) {
          animation: guestbook-roll-in-next 0.4s ease both;
        }
        .guestbook-rolling__card--prev:not(.is-dragging) {
          animation: guestbook-roll-in-prev 0.4s ease both;
        }
        @media (prefers-reduced-motion: reduce) {
          .guestbook-rolling__card--next,
          .guestbook-rolling__card--prev {
            animation: none !important;
          }
        }
      `}</style>
    </div>
  );
}

const wrap = {
  display: "flex",
  flexDirection: "column",
  gap: 10,
  width: "100%",
};

const stage = {
  position: "relative",
  minHeight: 168,
  borderRadius: 0,
  border: "none",
  background: "linear-gradient(180deg, #FAF8F5 0%, #ffffff 100%)",
  padding: "20px 4px",
  overflow: "hidden",
};

const card = {
  margin: 0,
  willChange: "transform",
};

const header = {
  display: "flex",
  alignItems: "flex-start",
  gap: 12,
  marginBottom: 12,
};

const avatar = {
  width: 40,
  height: 40,
  borderRadius: "50%",
  background: "linear-gradient(135deg,#1c2a44,#2d4168)",
  color: "var(--eruso-gold-600,#C7A65B)",
  fontSize: 16,
  fontWeight: 800,
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  flexShrink: 0,
};

const nameStyle = {
  fontSize: 15,
  fontWeight: 800,
  color: "#1F3556",
};

const relStyle = {
  fontSize: 12,
  fontWeight: 600,
  color: "#64748b",
};

const dateStyle = {
  marginTop: 2,
  fontSize: 11,
  color: "#94a3b8",
};

const messageStyle = {
  margin: 0,
  fontSize: 15,
  lineHeight: 1.7,
  color: "#334155",
  whiteSpace: "pre-wrap",
  wordBreak: "keep-all",
  minHeight: 72,
};

/** 하단: 얇은 골드 진행 라인 (알약 점 UI 제거) */
const progressWrap = {
  display: "flex",
  flexDirection: "column",
  padding: "4px 0 0",
};

const progressBtn = {
  display: "block",
  width: "100%",
  margin: 0,
  padding: "10px 0",
  border: "none",
  background: "transparent",
  cursor: "pointer",
};

const progressTrack = {
  display: "block",
  position: "relative",
  height: 3,
  width: "100%",
  background: "rgba(31,53,86,0.08)",
  overflow: "hidden",
};

const progressFill = {
  display: "block",
  height: "100%",
  background: "var(--eruso-gold-600,#C7A65B)",
  transition: "width 0.35s ease",
};
