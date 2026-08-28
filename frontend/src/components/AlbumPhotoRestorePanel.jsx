/**
 * AlbumPhotoRestorePanel — 웹 "AI 복원" 탭 (대표사진 실 API 통합)
 * mock assistive face/render 대신 /api/photo-restore 잡 큐 사용
 */
import React, { useEffect, useState } from "react";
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

function resolveUrl(url) {
  if (!url) return null;
  if (url.startsWith("http") || url.startsWith("data:")) return url;
  return getBackendAssetUrl?.(url) || `https://api.erum2026.co.kr${url.startsWith("/") ? "" : "/"}${url}`;
}

function detailMessage(err) {
  const d = err?.response?.data?.detail;
  if (!d) return err?.message || "복원에 실패했습니다.";
  if (typeof d === "string") return d;
  if (d?.message) return d.message;
  return JSON.stringify(d);
}

export default function AlbumPhotoRestorePanel({ photos = [], onRefresh }) {
  const [askConfirm, confirmModal] = useAppConfirm();
  const [selected, setSelected] = useState(null);
  const [mode, setMode] = useState("enhance");
  const [costs, setCosts] = useState(
    Object.fromEntries(RESTORE_MODES.map((m) => [m.mode, m.points]))
  );
  const [working, setWorking] = useState(false);
  const [adopting, setAdopting] = useState(false);
  const [result, setResult] = useState(null);
  const [showAfter, setShowAfter] = useState(true);
  const [progress, setProgress] = useState({ pct: 0, status: "", label: "" });
  const [error, setError] = useState("");
  const [consent, setConsent] = useState(false);

  useEffect(() => {
    getRestorePricing()
      .then((data) => {
        const map = {};
        (data?.modes || []).forEach((m) => {
          map[m.mode] = m.points;
        });
        if (Object.keys(map).length) setCosts((prev) => ({ ...prev, ...map }));
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    setResult(null);
    setError("");
    setProgress({ pct: 0, status: "", label: "" });
    setShowAfter(true);
  }, [selected?.id]);

  const cost = costs[mode] ?? 100;
  const original = selected
    ? resolveUrl(selected.url || selected.photo_url || selected.image_url)
    : null;
  const preview = result
    ? resolveUrl(showAfter ? result.restored_url : result.original_url)
    : original;

  const runRestore = async () => {
    if (!selected?.id) {
      setError("복원할 사진을 선택해 주세요.");
      return;
    }
    if (!consent) {
      setError("AI 복원 이용 동의에 체크해 주세요.");
      return;
    }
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
      const res = await restorePhoto(selected.id, {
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
      onRefresh?.();
    } catch (e) {
      setError(detailMessage(e));
      setProgress((prev) => ({ ...prev, status: "failed", stage: "failed", label: "복원 실패" }));
    } finally {
      setWorking(false);
    }
  };

  const adopt = async (action) => {
    if (!selected?.id) return;
    setAdopting(true);
    setError("");
    try {
      await adoptRestoredPhoto(selected.id, action);
      onRefresh?.();
      setResult(null);
      alert(action === "replace" ? "복원본을 원본에 적용했습니다." : "별도 사진으로 추가했습니다.");
    } catch (e) {
      setError(detailMessage(e));
    } finally {
      setAdopting(false);
    }
  };

  return (
    <>
      {confirmModal}
    <article className="feature-panel restoration-panel">
      <div className="feature-title-row">
        <h3>📷 사진복원 (옛사진·스크래치)</h3>
      </div>

      <div style={{
        background: "rgba(44,62,80,0.05)",
        border: "1.5px solid rgba(44,62,80,0.15)",
        borderRadius: 2,
        padding: "12px 16px",
        marginBottom: 16,
        fontSize: 13,
        color: "#555",
        lineHeight: 1.7,
      }}>
        <strong style={{ color: "var(--navy,#2C3E50)", display: "block", marginBottom: 4 }}>
          사진복원 — 옛사진·스크래치 복원
        </strong>
        <ul style={{ margin: "0 0 0 16px", padding: 0 }}>
          <li>손상·흑백·흐린 사진을 GFPGAN·Real-ESRGAN·DeOldify로 복원합니다.</li>
          <li>복원 후 전후 비교 → 복원본을 원본에 적용 (장 수 유지)</li>
          <li>다음 단계(AI 복원)에서 복원본으로 이미지·아바타를 이어갑니다.</li>
        </ul>
      </div>

      {photos.length === 0 ? (
        <p style={{ color: "#888", fontSize: 14 }}>
          대표사진에 사진이 없습니다. 앱 또는 대표사진 탭에서 사진을 먼저 업로드해 주세요.
        </p>
      ) : (
        <>
          <h4 style={{ margin: "0 0 10px", fontSize: 14, color: "#1F3556" }}>
            복원할 사진 선택 ({photos.length}장)
          </h4>
          <div style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fill, minmax(96px, 1fr))",
            gap: 8,
            marginBottom: 16,
          }}>
            {photos.map((ph) => {
              const on = selected?.id === ph.id;
              const src = resolveUrl(ph.restored_url || ph.url || ph.photo_url || ph.image_url);
              return (
                <button
                  key={ph.id}
                  type="button"
                  aria-label={ph.caption || `앨범 사진 ${ph.sort_order || ph.id}`}
                  aria-pressed={on}
                  onClick={() => setSelected(ph)}
                  style={{
                    position: "relative",
                    aspectRatio: "1",
                    borderRadius: 2,
                    overflow: "hidden",
                    padding: 0,
                    border: on ? "2.5px solid #C7A65B" : "2px solid transparent",
                    cursor: "pointer",
                    background: "#eee",
                  }}
                >
                  {src ? (
                    <img src={src} alt="" style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }} />
                  ) : null}
                  {ph.restored_url ? (
                    <span style={{
                      position: "absolute", bottom: 4, left: 4,
                      background: "rgba(31,53,86,0.88)", color: "#DFC38C",
                      fontSize: 10, fontWeight: 700, padding: "2px 6px", borderRadius: 2,
                    }}>복원</span>
                  ) : null}
                </button>
              );
            })}
          </div>
        </>
      )}

      {selected && (
        <>
          <div style={{
            position: "relative",
            height: 280,
            background: "#111",
            borderRadius: 2,
            overflow: "hidden",
            marginBottom: 14,
          }}>
            {preview ? (
              <img src={preview} alt="선택한 사진" style={{ width: "100%", height: "100%", objectFit: "contain" }} />
            ) : null}
            <RestoreProgressOverlay progress={progress} visible={working} />
            {result && !working && (
              <div style={{
                position: "absolute", bottom: 10, left: "50%", transform: "translateX(-50%)",
                display: "flex", gap: 4, background: "rgba(0,0,0,0.55)", borderRadius: 2, padding: 3,
              }}>
                <button type="button" onClick={() => setShowAfter(false)} style={chip(!showAfter)}>원본</button>
                <button type="button" onClick={() => setShowAfter(true)} style={chip(showAfter)}>복원</button>
              </div>
            )}
          </div>

          {!result ? (
            <>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 8, marginBottom: 12 }}>
                {RESTORE_MODES.map((m) => {
                  const on = mode === m.mode;
                  return (
                    <button
                      key={m.mode}
                      type="button"
                      disabled={working}
                      onClick={() => setMode(m.mode)}
                      style={{
                        border: on ? "1.5px solid #C7A65B" : "1px solid #EAECEF",
                        background: on ? "rgba(199,166,91,0.12)" : "#fff",
                        borderRadius: 2,
                        padding: "10px 6px",
                        cursor: "pointer",
                        textAlign: "left",
                      }}
                    >
                      <div style={{ fontWeight: 700, fontSize: 13 }}>{m.label}</div>
                      <div style={{ fontWeight: 700, fontSize: 12, color: "#C7A65B" }}>{costs[m.mode]}P</div>
                      <div style={{ fontSize: 11, color: "#888", marginTop: 4 }}>{m.desc}</div>
                    </button>
                  );
                })}
              </div>

              <label style={{ display: "flex", gap: 8, alignItems: "flex-start", fontSize: 13, marginBottom: 12, color: "#444" }}>
                <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
                <span>
                  AI로 고인·가족 사진을 복원하는 데 동의합니다. 결과는 참고용이며, 채택 전까지 원본은 유지됩니다.
                </span>
              </label>

              <button
                type="button"
                onClick={runRestore}
                disabled={working || !consent}
                style={{
                  width: "100%", border: "none", borderRadius: 2, minHeight: 46,
                  background: "#C7A65B", color: "#fff", fontWeight: 700, fontSize: 15,
                  cursor: working || !consent ? "not-allowed" : "pointer",
                  opacity: working || !consent ? 0.55 : 1,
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
                  width: "100%", border: "none", borderRadius: 2, minHeight: 46,
                  background: "#C7A65B", color: "#fff", fontWeight: 700,
                  cursor: adopting ? "wait" : "pointer", opacity: adopting ? 0.6 : 1,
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
        </>
      )}

      {error ? <p style={{ color: "#B42318", fontSize: 13, marginTop: 12 }}>{error}</p> : null}
      {result?.points_charged > 0 ? (
        <p style={{ color: "#6B7280", fontSize: 12, marginTop: 10, textAlign: "center" }}>
          {result.points_charged}P 차감 · 잔액 {result.balance_after ?? "—"}P
        </p>
      ) : result?.points_pending > 0 ? (
        <p style={{ color: "#6B7280", fontSize: 12, marginTop: 10, textAlign: "center" }}>
          미리보기 완료 · 적용 시 {result.points_pending}P 차감
        </p>
      ) : null}
    </article>
    </>
  );
}

function chip(on) {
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
