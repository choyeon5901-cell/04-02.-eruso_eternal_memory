/**
 * PhotoRestoreModal — 웹 대표사진 AI 복원
 * - 미리보기: getBackendAssetUrl (로컬 프록시/운영 공통)
 * - 헤더 드래그로 창 이동
 */
import React, { useEffect, useRef, useState } from "react";
import {
  adoptRestoredPhoto,
  getRestorePricing,
  getRestoreProgressMeta,
  restorePhoto,
  RESTORE_MODES,
} from "../api/photoRestore";
import { getBackendAssetUrl } from "../config";
import RestoreProgressOverlay from "./RestoreProgressOverlay";
import { useAppConfirm } from "./ConfirmModal";

function buildPreviewCandidates(photo) {
  if (!photo) return [];
  const raws = [
    photo.url,
    photo.photo_url,
    photo.image_url,
    photo.restored_url,
  ];
  const list = [];
  const push = (u) => {
    const s = String(u || "").trim();
    if (!s || list.includes(s)) return;
    list.push(s);
  };
  raws.forEach((raw) => {
    if (!raw) return;
    push(getBackendAssetUrl(raw));
    const n = String(raw).trim().replace(/\\/g, "/");
    if (n.startsWith("/")) push(n);
    else if (!/^https?:\/\//i.test(n)) push(`/${n}`);
    if (/^https?:\/\//i.test(n)) push(n);
  });
  return list;
}

function detailMessage(err) {
  const d = err?.response?.data?.detail;
  if (!d) return err?.message || "복원에 실패했습니다.";
  if (typeof d === "string") return d;
  if (d?.message) return d.message;
  return JSON.stringify(d);
}

export default function PhotoRestoreModal({ open, photo, onClose, onDone }) {
  const [askConfirm, confirmModal] = useAppConfirm();
  const [mode, setMode] = useState("enhance");
  const [costs, setCosts] = useState(
    Object.fromEntries(RESTORE_MODES.map((m) => [m.mode, m.points]))
  );
  const [working, setWorking] = useState(false);
  const [adopting, setAdopting] = useState(false);
  const [result, setResult] = useState(null);
  const [showAfter, setShowAfter] = useState(true);
  const [error, setError] = useState("");
  const [progress, setProgress] = useState({ pct: 0, status: "", label: "" });
  const [srcIdx, setSrcIdx] = useState(0);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const dragRef = useRef(null);

  useEffect(() => {
    if (!open) return;
    setMode("enhance");
    setResult(null);
    setShowAfter(true);
    setError("");
    setProgress({ pct: 0, status: "", label: "" });
    setSrcIdx(0);
    setOffset({ x: 0, y: 0 });
    getRestorePricing()
      .then((data) => {
        const map = {};
        (data?.modes || []).forEach((m) => {
          map[m.mode] = m.points;
        });
        if (Object.keys(map).length) setCosts((prev) => ({ ...prev, ...map }));
      })
      .catch(() => {});
  }, [open, photo?.id]);

  if (!open || !photo) return null;

  const originalCandidates = buildPreviewCandidates(photo);
  const resultUrl = result
    ? getBackendAssetUrl(showAfter ? result.restored_url : result.original_url)
      || (showAfter ? result.restored_url : result.original_url)
    : null;
  const preview = resultUrl || originalCandidates[srcIdx] || originalCandidates[0] || null;
  const cost = costs[mode] ?? 100;

  const runRestore = async () => {
    const label = RESTORE_MODES.find((m) => m.mode === mode)?.label || "AI 복원";
    const ok = await askConfirm({
      title: "포인트 사용",
      message: `${label}을(를) 진행할까요?`,
      confirmLabel: `${Number(cost).toLocaleString("ko-KR")}P로 복원`,
      cancelLabel: "취소",
      variant: "points",
      cost,
    });
    if (!ok) return;
    setWorking(true);
    setError("");
    setProgress({ pct: 0, status: "queueing", label: "대기열 등록 중…" });
    try {
      const res = await restorePhoto(photo.id, {
        mode,
        onProgress: (job) => {
          const meta = getRestoreProgressMeta(job);
          setProgress({
            pct: meta.pct,
            status: job.status || meta.stage,
            label: meta.label,
            stage: meta.stage,
          });
        },
      });
      setProgress({ pct: 100, status: "succeeded", label: "복원 완료", stage: "done" });
      setResult(res);
      setShowAfter(true);
    } catch (e) {
      setError(detailMessage(e));
      setProgress((prev) => ({ ...prev, status: "failed", stage: "failed", label: "복원 실패" }));
    } finally {
      setWorking(false);
    }
  };

  const adopt = async (action) => {
    setAdopting(true);
    setError("");
    try {
      await adoptRestoredPhoto(photo.id, action);
      onDone?.(action);
      onClose?.();
    } catch (e) {
      setError(detailMessage(e));
    } finally {
      setAdopting(false);
    }
  };

  const onHeaderPointerDown = (e) => {
    if (e.button != null && e.button !== 0) return;
    // 닫기 버튼 등은 드래그 제외
    if (e.target?.closest?.("[data-no-drag]")) return;
    e.preventDefault();
    const startX = e.clientX;
    const startY = e.clientY;
    const origin = { ...offset };
    dragRef.current = { startX, startY, origin, moved: false };
    e.currentTarget.setPointerCapture?.(e.pointerId);

    const onMove = (ev) => {
      const d = dragRef.current;
      if (!d) return;
      const dx = ev.clientX - d.startX;
      const dy = ev.clientY - d.startY;
      if (Math.abs(dx) + Math.abs(dy) > 3) d.moved = true;
      setOffset({ x: d.origin.x + dx, y: d.origin.y + dy });
    };
    const onUp = (ev) => {
      dragRef.current = null;
      try {
        e.currentTarget.releasePointerCapture?.(ev.pointerId);
      } catch {
        /* ignore */
      }
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
  };

  return (
    <>
      {confirmModal}
    <div
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 9999,
        background: "rgba(10,16,30,0.72)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: 16,
      }}
      onClick={() => {
        if (dragRef.current?.moved) return;
        onClose?.();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="AI 사진 복원"
        style={{
          width: "min(560px, 100%)",
          background: "#FAF8F5",
          borderRadius: 2,
          padding: 20,
          boxShadow: "0 20px 60px rgba(0,0,0,0.35)",
          transform: `translate(${offset.x}px, ${offset.y}px)`,
          position: "relative",
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          onPointerDown={onHeaderPointerDown}
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            marginBottom: 12,
            cursor: "grab",
            userSelect: "none",
            touchAction: "none",
            margin: "-8px -8px 12px",
            padding: "8px",
            borderRadius: 2,
          }}
          title="드래그하여 창 이동"
        >
          <div style={{ display: "flex", alignItems: "center", gap: 8, minWidth: 0 }}>
            <span
              aria-hidden
              style={{
                width: 18,
                height: 18,
                display: "inline-grid",
                gridTemplateColumns: "repeat(2, 1fr)",
                gap: 2,
                opacity: 0.35,
              }}
            >
              {[0, 1, 2, 3].map((i) => (
                <span key={i} style={{ width: 4, height: 4, borderRadius: 1, background: "#1F3556" }} />
              ))}
            </span>
            <h3 style={{ margin: 0, fontSize: 18, color: "#1F3556" }}>AI 사진 복원</h3>
          </div>
          <button
            type="button"
            data-no-drag
            onClick={onClose}
            style={{
              border: "none",
              background: "transparent",
              fontSize: 20,
              cursor: "pointer",
              lineHeight: 1,
              padding: "4px 8px",
            }}
            aria-label="닫기"
          >
            ×
          </button>
        </div>

        <div
          style={{
            position: "relative",
            height: 280,
            background: "#111",
            borderRadius: 2,
            overflow: "hidden",
            marginBottom: 14,
          }}
        >
          {preview ? (
            <img
              key={preview}
              src={preview}
              alt="복원할 사진"
              style={{ width: "100%", height: "100%", objectFit: "contain" }}
              onError={() => {
                if (!result && srcIdx < originalCandidates.length - 1) {
                  setSrcIdx((i) => i + 1);
                }
              }}
            />
          ) : (
            <div
              style={{
                height: "100%",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                color: "rgba(255,255,255,0.55)",
                fontSize: 13,
              }}
            >
              미리보기를 불러올 수 없습니다
            </div>
          )}
          <RestoreProgressOverlay progress={progress} visible={working} />
          {result && !working && (
            <div
              style={{
                position: "absolute",
                bottom: 10,
                left: "50%",
                transform: "translateX(-50%)",
                display: "flex",
                gap: 4,
                background: "rgba(0,0,0,0.55)",
                borderRadius: 2,
                padding: 3,
              }}
            >
              <button type="button" onClick={() => setShowAfter(false)} style={chipStyle(!showAfter)}>
                원본
              </button>
              <button type="button" onClick={() => setShowAfter(true)} style={chipStyle(showAfter)}>
                복원
              </button>
            </div>
          )}
        </div>

        {!result ? (
          <>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 8, marginBottom: 14 }}>
              {RESTORE_MODES.map((m) => {
                const on = mode === m.mode;
                return (
                  <button
                    key={m.mode}
                    type="button"
                    onClick={() => setMode(m.mode)}
                    disabled={working}
                    style={{
                      border: on ? "1.5px solid #C7A65B" : "1px solid #EAECEF",
                      background: on ? "rgba(199,166,91,0.12)" : "#fff",
                      borderRadius: 2,
                      padding: "10px 6px",
                      cursor: "pointer",
                      textAlign: "left",
                    }}
                  >
                    <div style={{ fontWeight: 700, fontSize: 13, color: "#1F3556" }}>{m.label}</div>
                    <div style={{ fontWeight: 700, fontSize: 12, color: "#C7A65B" }}>{costs[m.mode]}P</div>
                  </button>
                );
              })}
            </div>
            <button
              type="button"
              onClick={runRestore}
              disabled={working}
              style={{
                width: "100%",
                border: "none",
                borderRadius: 2,
                minHeight: 46,
                background: "#C7A65B",
                color: "#fff",
                fontWeight: 700,
                fontSize: 15,
                cursor: working ? "wait" : "pointer",
                opacity: working ? 0.6 : 1,
              }}
            >
              {working ? `${progress.pct || 0}% 복원 중…` : `미리보기 만들기 (적용 시 ${cost}P)`}
            </button>
          </>
        ) : (
          <>
            <button
              type="button"
              onClick={() => adopt("replace")}
              disabled={adopting}
              style={{
                width: "100%",
                border: "none",
                borderRadius: 2,
                minHeight: 46,
                background: "#C7A65B",
                color: "#fff",
                fontWeight: 700,
                cursor: adopting ? "wait" : "pointer",
                opacity: adopting ? 0.6 : 1,
              }}
            >
              {adopting
                ? "적용 중…"
                : `복원본 적용 · ${result?.points_pending || cost}P 차감`}
            </button>
            <p style={{ margin: "8px 0 0", fontSize: 12, color: "#6B7280", textAlign: "center" }}>
              같은 사진에 덮어씁니다. 장이 늘어나지 않으며, 적용 시에만 포인트가 차감됩니다.
            </p>
          </>
        )}

        {error ? (
          <p style={{ color: "#B42318", fontSize: 13, marginTop: 10, marginBottom: 0 }}>{error}</p>
        ) : null}
        {result?.points_charged > 0 ? (
          <p style={{ color: "#6B7280", fontSize: 12, marginTop: 10, marginBottom: 0, textAlign: "center" }}>
            {result.points_charged}P 차감 · 잔액 {result.balance_after ?? "—"}P
          </p>
        ) : result?.points_pending > 0 ? (
          <p style={{ color: "#6B7280", fontSize: 12, marginTop: 10, marginBottom: 0, textAlign: "center" }}>
            미리보기 완료 · 적용 시 {result.points_pending}P 차감
          </p>
        ) : null}
      </div>
    </div>
    </>
  );
}

function chipStyle(on) {
  return {
    border: "none",
    borderRadius: 2,
    padding: "6px 14px",
    background: on ? "#C7A65B" : "transparent",
    color: "#fff",
    fontWeight: 600,
    fontSize: 12,
    cursor: "pointer",
  };
}
