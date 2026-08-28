/**
 * 고인 영상·음성 등록 패널 (페이지·모달 공용)
 * 영상/음성 파일 · URL · 클립보드 붙여넣기
 */
import { useCallback, useEffect, useState } from "react";
import API from "../api";
import { getCurrentUser } from "../auth";
import { getBackendAssetUrl } from "../config";

const STATUS_LABEL = {
  pending: { text: "심사 중", color: "#b45309", bg: "#fffbeb" },
  approved: { text: "자동 승인", color: "#047857", bg: "#ecfdf5" },
  rejected: { text: "반려/교체됨", color: "#b91c1c", bg: "#fef2f2" },
};

const ENTRY_OPTIONS = [
  { id: "video", label: "영상", hint: "파일" },
  { id: "audio", label: "음성", hint: "파일" },
  { id: "url", label: "URL", hint: "링크·클립보드" },
];

function formatBytes(n) {
  if (!n) return "";
  if (n < 1024 * 1024) return `${Math.round(n / 1024)}KB`;
  return `${(n / (1024 * 1024)).toFixed(1)}MB`;
}

function formatDate(iso) {
  if (!iso) return "—";
  try {
    const d = new Date(iso.endsWith("Z") || iso.includes("+") ? iso : `${iso}Z`);
    if (Number.isNaN(d.getTime())) return iso.slice(0, 10);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    const hh = String(d.getHours()).padStart(2, "0");
    const mm = String(d.getMinutes()).padStart(2, "0");
    return `${y}.${m}.${day} ${hh}:${mm}`;
  } catch {
    return String(iso).slice(0, 16);
  }
}

export default function DeceasedMediaUploadPanel({ roomId, onDone }) {
  const user = getCurrentUser({ context: "user" }) || getCurrentUser();
  const [items, setItems] = useState([]);
  const [limits, setLimits] = useState(null);
  const [featureEnabled, setFeatureEnabled] = useState(true);
  const [planCode, setPlanCode] = useState("");
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  const [msg, setMsg] = useState("");
  const [entryType, setEntryType] = useState("video");
  const [title, setTitle] = useState("");
  const [file, setFile] = useState(null);
  const [sourceUrl, setSourceUrl] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const [urlMediaKind, setUrlMediaKind] = useState("video"); // URL 등록 시 video|audio
  const [activeHelpOpen, setActiveHelpOpen] = useState(false);
  const [detailItem, setDetailItem] = useState(null);
  const [clipboardBusy, setClipboardBusy] = useState(false);

  const activeItems = items.filter((x) => x.status === "approved" || x.status === "pending");
  const activeVideo = activeItems.find((x) => String(x.media_type || "").toLowerCase() === "video") || null;
  const activeAudio = activeItems.find((x) => String(x.media_type || "").toLowerCase() === "audio") || null;
  const isUrl = entryType === "url";
  const mediaType = isUrl ? urlMediaKind : entryType;
  const sameTypeActive = mediaType === "audio" ? activeAudio : activeVideo;

  const load = useCallback(async () => {
    if (!roomId) return;
    setLoading(true);
    setError("");
    try {
      const listRes = await API.get(`/memorial-rooms/${roomId}/deceased-media`, {
        params: user?.id ? { actorUserId: user.id } : undefined,
      });
      setItems(Array.isArray(listRes.data?.items) ? listRes.data.items : []);
      setLimits(listRes.data?.limits || null);
      setFeatureEnabled(listRes.data?.feature_enabled !== false);
      setPlanCode(listRes.data?.plan_code || "");
    } catch (e) {
      const d = e.response?.data?.detail;
      setError(typeof d === "string" ? d : d?.message || "목록을 불러오지 못했습니다.");
    } finally {
      setLoading(false);
    }
  }, [roomId, user?.id]);

  useEffect(() => {
    load();
  }, [load]);

  const onPickEntry = (next) => {
    setEntryType(next);
    setFile(null);
    setSourceUrl("");
    setMsg("");
  };

  const pasteFromClipboard = async () => {
    setClipboardBusy(true);
    setMsg("");
    setError("");
    try {
      if (!navigator?.clipboard?.readText) {
        setMsg("이 브라우저에서는 클립보드 읽기를 지원하지 않습니다. URL을 직접 붙여넣어 주세요.");
        return;
      }
      const text = (await navigator.clipboard.readText()).trim();
      if (!text) {
        setMsg("클립보드가 비어 있습니다.");
        return;
      }
      setEntryType("url");
      setFile(null);
      setSourceUrl(text);
      setMsg("클립보드에서 URL을 가져왔습니다. 확인 후 등록해 주세요.");
    } catch {
      setMsg("클립보드를 읽을 수 없습니다. 브라우저 권한을 허용하거나 URL을 직접 붙여넣어 주세요.");
    } finally {
      setClipboardBusy(false);
    }
  };

  const onUpload = async (e) => {
    e.preventDefault();
    const url = sourceUrl.trim();
    if (!isUrl && !file) {
      setMsg("파일을 선택해 주세요.");
      return;
    }
    if (isUrl && !url) {
      setMsg("동영상/음성 URL을 붙여넣어 주세요.");
      return;
    }
    if (!confirmed) {
      setMsg("고인 영상·음성임을 확인해 주세요.");
      return;
    }
    if (sameTypeActive && !window.confirm(
      `이미 등록된 ${mediaType === "audio" ? "음성" : "영상"}이 있습니다. 교체하면 해당 파일만 백업 후 대체됩니다. (다른 유형은 유지) 계속할까요?`,
    )) {
      return;
    }
    setUploading(true);
    setMsg("");
    setError("");
    try {
      const fd = new FormData();
      fd.append("media_type", mediaType);
      fd.append("title", title.trim());
      fd.append("user_confirmed", "true");
      if (isUrl) fd.append("source_url", url);
      else fd.append("file", file);
      if (user?.id) fd.append("actorUserId", String(user.id));
      const res = await API.post(`/memorial-rooms/${roomId}/deceased-media`, fd);
      setTitle("");
      setFile(null);
      setSourceUrl("");
      setConfirmed(false);
      if (res.data?.auto_approved) {
        setMsg(
          "자동 승인되었습니다. 공개 추모관에서 바로 재생할 수 있습니다."
            + (res.data?.replaced_backup ? " (기존 파일은 백업됨)" : "")
        );
      } else {
        setMsg(res.data?.review?.note || "심사 결과 반려되었습니다.");
      }
      await load();
      onDone?.();
    } catch (err) {
      const d = err.response?.data?.detail;
      if (typeof d === "object" && d?.message) setError(d.message);
      else setError(typeof d === "string" ? d : "업로드에 실패했습니다.");
    } finally {
      setUploading(false);
    }
  };

  const onDelete = async (mediaId) => {
    if (!window.confirm("삭제할까요? 파일은 백업 폴더에 보관됩니다.")) return;
    try {
      await API.delete(`/memorial-rooms/${roomId}/deceased-media/${mediaId}`, {
        params: user?.id ? { actorUserId: user.id } : undefined,
      });
      setDetailItem(null);
      await load();
      onDone?.();
    } catch (err) {
      const d = err.response?.data?.detail;
      setError(typeof d === "string" ? d : "삭제에 실패했습니다.");
    }
  };

  const accept = mediaType === "video"
    ? "video/mp4,video/webm,video/quicktime,.mp4,.webm,.mov"
    : "audio/mpeg,audio/wav,audio/ogg,audio/mp4,.mp3,.wav,.ogg,.m4a,.aac";

  const submitLabel = uploading
    ? "심사·등록 중…"
    : (sameTypeActive ? "교체 등록 · 자동 승인" : "등록 · 자동 승인");

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16, minHeight: 0 }}>
      {!featureEnabled && (
        <div style={{
          padding: 14, borderRadius: 2,
          background: "#fff7ed", border: "1px solid #fed7aa", color: "#9a3412", fontSize: 14,
        }}>
          고인 영상·음성을 이용할 수 없습니다. 이용권이 만료되었을 수 있습니다.
          {planCode ? ` (현재: ${planCode})` : ""}
        </div>
      )}

      {error && (
        <div style={{ padding: 14, background: "#fff", borderRadius: 2, border: "1px solid #fecaca", color: "#b91c1c", fontSize: 14 }}>
          {error}
        </div>
      )}
      {msg && (
        <div style={{ padding: 14, background: "#ecfdf5", borderRadius: 2, border: "1px solid #a7f3d0", color: "#047857", fontSize: 14 }}>
          {msg}
        </div>
      )}

      <form onSubmit={onUpload} style={{ margin: 0 }}>
        {(activeVideo || activeAudio) && (
          <div style={{ marginBottom: 16 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <span style={{
                fontSize: 13, fontWeight: 700, color: "#1F3556",
                overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", flex: 1, minWidth: 0,
              }}>
                현재 등록 · 영상{activeVideo ? " ✓" : " —"} · 음성{activeAudio ? " ✓" : " —"}
              </span>
              <button
                type="button"
                aria-label="현재 등록 안내"
                aria-expanded={activeHelpOpen}
                onClick={() => setActiveHelpOpen((v) => !v)}
                style={{
                  width: 28, height: 28, borderRadius: "50%", border: "1.5px solid rgba(31,53,86,0.22)",
                  background: "#fff", color: "#1F3556", fontWeight: 800, fontSize: 13, cursor: "pointer",
                  display: "inline-flex", alignItems: "center", justifyContent: "center", padding: 0,
                }}
              >
                ?
              </button>
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: 6, marginTop: 8 }}>
              {activeVideo && (
                <div style={{ fontSize: 12, color: "#334155", lineHeight: 1.5 }}>
                  영상 · {activeVideo.title || "(제목 없음)"}
                  {activeVideo.status === "pending" ? " · 심사 중" : " · 승인됨"}
                </div>
              )}
              {activeAudio && (
                <div style={{ fontSize: 12, color: "#334155", lineHeight: 1.5 }}>
                  음성 · {activeAudio.title || "(제목 없음)"}
                  {activeAudio.status === "pending" ? " · 심사 중" : " · 승인됨"}
                </div>
              )}
            </div>
            {activeHelpOpen && (
              <div style={{
                marginTop: 8, padding: "10px 12px", borderRadius: 2, background: "#f8fafc",
                border: "1px solid #e2e8f0", fontSize: 12, color: "#64748b", lineHeight: 1.6,
              }}>
                영상·음성은 각각 1개까지 함께 등록할 수 있습니다. 같은 유형만 새로 등록하면 해당 파일만 교체·백업됩니다.
              </div>
            )}
          </div>
        )}

        <div style={{ fontSize: 12, fontWeight: 700, color: "#64748b", marginBottom: 8 }}>1. 등록 유형</div>
        <div
          role="radiogroup"
          aria-label="등록 유형"
          style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: 8, marginBottom: 16 }}
        >
          {ENTRY_OPTIONS.map((opt) => {
            const active = entryType === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => onPickEntry(opt.id)}
                style={{
                  padding: "12px 6px", borderRadius: 2, cursor: "pointer",
                  border: active ? "2px solid #1F3556" : "1px solid #e2e8f0",
                  background: active ? "#1F3556" : "#fff",
                  color: active ? "#fff" : "#1F3556",
                  display: "flex", flexDirection: "column", alignItems: "center", gap: 4,
                }}
              >
                <span style={{ fontWeight: 800, fontSize: 14 }}>{opt.label}</span>
                <span style={{ fontSize: 11, fontWeight: 600, opacity: active ? 0.78 : 0.55 }}>{opt.hint}</span>
              </button>
            );
          })}
        </div>

        <div style={{ fontSize: 12, fontWeight: 700, color: "#64748b", marginBottom: 8 }}>
          2. {isUrl ? "URL · 클립보드" : "파일 선택"}
        </div>

        <label style={{ display: "block", fontSize: 12, fontWeight: 700, color: "#64748b", marginBottom: 6 }}>
          제목 (선택)
        </label>
        <input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="예: 생전 말씀, 가족 영상"
          style={{
            width: "100%", boxSizing: "border-box", padding: "12px 14px",
            borderRadius: 2, border: "1px solid #e2e8f0", marginBottom: 12, fontSize: 15,
          }}
        />

        {isUrl ? (
          <>
            <div
              role="radiogroup"
              aria-label="URL 미디어 유형"
              style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, marginBottom: 12 }}
            >
              {[
                { id: "video", label: "영상 URL" },
                { id: "audio", label: "음성 URL" },
              ].map((opt) => {
                const active = urlMediaKind === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => setUrlMediaKind(opt.id)}
                    style={{
                      padding: "10px 8px", borderRadius: 2, cursor: "pointer",
                      border: active ? "2px solid #1F3556" : "1px solid #e2e8f0",
                      background: active ? "#eff6ff" : "#fff",
                      color: "#1F3556", fontWeight: 700, fontSize: 13,
                    }}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
            <label style={{ display: "block", fontSize: 12, fontWeight: 700, color: "#64748b", marginBottom: 6 }}>
              URL 등록
            </label>
            <div style={{ display: "flex", gap: 8, marginBottom: 6 }}>
              <input
                value={sourceUrl}
                onChange={(e) => setSourceUrl(e.target.value)}
                placeholder="https://… (YouTube, mp4/mp3 직접링크)"
                inputMode="url"
                style={{
                  flex: 1, minWidth: 0, boxSizing: "border-box", padding: "12px 14px",
                  borderRadius: 2, border: "1px solid #e2e8f0", fontSize: 15,
                }}
              />
              <button
                type="button"
                onClick={pasteFromClipboard}
                disabled={clipboardBusy}
                style={{
                  flexShrink: 0, padding: "0 14px", borderRadius: 2,
                  border: "1.5px solid #1F3556", background: "#fff", color: "#1F3556",
                  fontWeight: 700, fontSize: 13, cursor: clipboardBusy ? "wait" : "pointer",
                  whiteSpace: "nowrap",
                }}
              >
                {clipboardBusy ? "읽는 중…" : "클립보드"}
              </button>
            </div>
            <p style={{ margin: "0 0 14px", fontSize: 12, color: "#94a3b8", lineHeight: 1.5 }}>
              링크를 직접 입력하거나, 복사해 둔 URL을 <strong>클립보드</strong> 버튼으로 가져옵니다.
              {limits ? ` (영상 ${limits.video_max_mb}MB / 음성 ${limits.audio_max_mb}MB)` : ""}
            </p>
          </>
        ) : (
          <>
            <label style={{ display: "block", fontSize: 12, fontWeight: 700, color: "#64748b", marginBottom: 6 }}>
              파일 ({entryType === "video" ? "영상" : "음성"})
            </label>
            <input
              type="file"
              accept={accept}
              onChange={(e) => setFile(e.target.files?.[0] || null)}
              style={{ width: "100%", marginBottom: 6, fontSize: 14 }}
            />
            <p style={{ margin: "0 0 14px", fontSize: 12, color: "#94a3b8" }}>
              {entryType === "video"
                ? "mp4, webm, mov. 파일당 최대 100MB."
                : "mp3, wav, ogg, m4a, aac. 파일당 최대 20MB."}
            </p>
          </>
        )}

        <label style={{
          display: "flex", alignItems: "flex-start", gap: 10,
          marginBottom: 14, fontSize: 14, color: "#1F3556", lineHeight: 1.5, cursor: "pointer",
        }}>
          <input
            type="checkbox"
            checked={confirmed}
            onChange={(e) => setConfirmed(e.target.checked)}
            style={{ marginTop: 3, width: 18, height: 18 }}
          />
          <span>
            이 {isUrl ? "URL" : "파일"}이 고인의 영상·음성임을 확인하며, 추모관 공개 재생에 동의합니다.
          </span>
        </label>
        <button
          type="submit"
          disabled={uploading || !featureEnabled || !confirmed}
          style={{
            width: "100%", padding: "14px 16px", borderRadius: 2, border: "none",
            background: uploading || !featureEnabled || !confirmed ? "#94a3b8" : "#1F3556",
            color: "#fff", fontWeight: 700, fontSize: 15, cursor: uploading ? "wait" : "pointer",
          }}
        >
          {submitLabel}
        </button>
      </form>

      <div>
        <h3 style={{ margin: "0 0 10px", fontSize: 15, fontWeight: 700, color: "#1F3556" }}>등록·이력</h3>
        {loading && <p style={{ color: "#94a3b8", margin: 0 }}>불러오는 중…</p>}
        {!loading && items.length === 0 && (
          <div style={{
            textAlign: "center", padding: "28px 16px", background: "#f8fafc",
            borderRadius: 2, border: "1px solid #e2e8f0", color: "#64748b", fontSize: 14,
          }}>
            아직 등록된 파일이 없습니다.
          </div>
        )}
        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          {items.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setDetailItem(item)}
              style={{
                width: "100%", textAlign: "left", background: "#fff", borderRadius: 2,
                border: "1px solid rgba(31,53,86,0.08)", padding: "12px 14px", cursor: "pointer",
                display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12,
              }}
            >
              <span style={{
                flex: 1, minWidth: 0, fontSize: 14, fontWeight: 700, color: "#1F3556",
                overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap",
              }}>
                {item.title || "(제목 없음)"}
              </span>
              <span style={{ flexShrink: 0, fontSize: 12, color: "#94a3b8" }}>
                {formatDate(item.created_at)}
              </span>
            </button>
          ))}
        </div>
      </div>

      {detailItem && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="등록 상세"
          onClick={() => setDetailItem(null)}
          style={{
            position: "fixed", inset: 0, zIndex: 2100,
            background: "rgba(15, 23, 42, 0.45)",
            display: "flex", alignItems: "center", justifyContent: "center",
            padding: 16,
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              width: "100%", maxWidth: 440, background: "#fff", borderRadius: 2,
              padding: "20px 18px 18px", boxShadow: "0 16px 40px rgba(15,23,42,0.2)",
            }}
          >
            {(() => {
              const st = STATUS_LABEL[detailItem.status] || STATUS_LABEL.pending;
              return (
                <>
                  <div style={{ display: "flex", alignItems: "flex-start", gap: 10, marginBottom: 14 }}>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontSize: 17, fontWeight: 800, color: "#1F3556" }}>
                        {detailItem.title || "(제목 없음)"}
                      </div>
                      <div style={{ marginTop: 6, fontSize: 12, color: "#94a3b8" }}>
                        {formatDate(detailItem.created_at)}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setDetailItem(null)}
                      aria-label="닫기"
                      style={{
                        border: "none", background: "rgba(31,53,86,0.06)", color: "#1F3556",
                        width: 32, height: 32, borderRadius: 2, cursor: "pointer", fontSize: 18,
                      }}
                    >
                      ×
                    </button>
                  </div>
                  <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginBottom: 14 }}>
                    <span style={{ fontSize: 11, fontWeight: 700, padding: "4px 10px", borderRadius: 2, background: st.bg, color: st.color }}>
                      {st.text}
                    </span>
                    <span style={{ fontSize: 11, fontWeight: 700, padding: "4px 10px", borderRadius: 2, background: "#f1f5f9", color: "#475569" }}>
                      {detailItem.media_type === "video" ? "영상" : "음성"}
                    </span>
                    {detailItem.size_bytes ? (
                      <span style={{ fontSize: 11, fontWeight: 700, padding: "4px 10px", borderRadius: 2, background: "#f1f5f9", color: "#475569" }}>
                        {formatBytes(detailItem.size_bytes)}
                      </span>
                    ) : null}
                  </div>
                  {detailItem.ai_review_note && (
                    <p style={{ margin: "0 0 10px", fontSize: 13, color: "#64748b" }}>심사: {detailItem.ai_review_note}</p>
                  )}
                  <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
                    {detailItem.status === "approved" && detailItem.file_url && (
                      <a
                        href={getBackendAssetUrl(detailItem.file_url)}
                        target="_blank"
                        rel="noreferrer"
                        style={{
                          flex: 1, textAlign: "center", textDecoration: "none",
                          padding: "12px 10px", borderRadius: 2, fontSize: 14, fontWeight: 700,
                          background: "#1F3556", color: "#fff",
                        }}
                      >
                        파일 열기
                      </a>
                    )}
                    {(detailItem.status === "approved" || detailItem.status === "pending") ? (
                      <button
                        type="button"
                        onClick={() => onDelete(detailItem.id)}
                        style={{
                          flex: 1, border: "1px solid #fecaca", background: "#fff", color: "#b91c1c",
                          borderRadius: 2, padding: "12px 10px", fontSize: 14, fontWeight: 700, cursor: "pointer",
                        }}
                      >
                        삭제
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setDetailItem(null)}
                        style={{
                          flex: 1, border: "none", background: "#1F3556", color: "#fff",
                          borderRadius: 2, padding: "12px 10px", fontSize: 14, fontWeight: 700, cursor: "pointer",
                        }}
                      >
                        확인
                      </button>
                    )}
                  </div>
                </>
              );
            })()}
          </div>
        </div>
      )}
    </div>
  );
}
