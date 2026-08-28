/**
 * 가족 계정 — 공개 추모관 화면 위에 붙는 도구
 * 사진갤러리 · 배경음악(포인트) · 포인트 · 방문록/헌화는 본문 기존 UI 사용
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Coins, Images, MusicNotes, X } from "@phosphor-icons/react";
import API from "../api";
import PhotoAlbumPanel from "./PhotoAlbumPanel";
import DeceasedMediaUploadModal from "./DeceasedMediaUploadModal";
import { useAppConfirm } from "./ConfirmModal";
import { getBackendAssetUrl } from "../config";
import { apiErrorMessage } from "../utils/apiError";

const BGM_POINT_HINT = "배경음악 1곡 등록 시 포인트가 차감됩니다.";

function getImageSrc(url) {
  if (!url) return "";
  if (String(url).startsWith("http") || String(url).startsWith("blob:")) return url;
  return getBackendAssetUrl(url);
}

export default function FamilyMemorialTools({
  roomId,
  room,
  currentUser,
  onOpenGuestbook,
  onOpenTribute,
  onRoomPatched,
}) {
  const navigate = useNavigate();
  const [askConfirm, confirmModal] = useAppConfirm();
  const userId = currentUser?.id || currentUser?.user_id;
  const [panel, setPanel] = useState(null); // photo | bgm | null
  const [galleryPhotos, setGalleryPhotos] = useState([]);
  const [imageUrl, setImageUrl] = useState(room?.image_url || "");
  const [bgmTracks, setBgmTracks] = useState([]);
  const [bgmFile, setBgmFile] = useState(null);
  const [bgmTitle, setBgmTitle] = useState("");
  const [bgmBusy, setBgmBusy] = useState(false);
  const [bgmMsg, setBgmMsg] = useState("");
  const [showDeceasedMediaModal, setShowDeceasedMediaModal] = useState(false);
  const [bgmTone, setBgmTone] = useState("info");
  const [bgmHelpOpen, setBgmHelpOpen] = useState(false);
  const [mediaHelpOpen, setMediaHelpOpen] = useState(false);
  const fileRef = useRef(null);

  const loadPhotos = useCallback(async () => {
    if (!roomId) return;
    try {
      const res = await API.get(`/memorial-rooms/${roomId}/photos`);
      setGalleryPhotos(Array.isArray(res.data) ? res.data : []);
    } catch {
      setGalleryPhotos([]);
    }
  }, [roomId]);

  const loadBgm = useCallback(async () => {
    if (!roomId) return;
    try {
      const res = await API.get(`/memorial-rooms/${roomId}/bgm/tracks`);
      setBgmTracks(Array.isArray(res.data?.bgm_tracks) ? res.data.bgm_tracks : []);
      onRoomPatched?.(res.data);
    } catch {
      setBgmTracks([]);
    }
  }, [roomId, onRoomPatched]);

  useEffect(() => {
    setImageUrl(room?.image_url || "");
  }, [room?.image_url]);

  useEffect(() => {
    if (panel === "photo") loadPhotos();
    if (panel === "bgm") loadBgm();
  }, [panel, loadPhotos, loadBgm]);

  const uploadBgm = async (confirm = false) => {
    if (!bgmFile || !userId) return;
    setBgmBusy(true);
    setBgmTone("info");
    setBgmMsg(confirm ? "포인트 차감 후 등록 중…" : "업로드 중…");
    try {
      const fd = new FormData();
      fd.append("file", bgmFile);
      fd.append("bgm_title", bgmTitle || bgmFile.name || "배경음악");
      fd.append("bgm_autoplay", "true");
      fd.append("bgm_volume", "40");
      fd.append("confirm", confirm ? "true" : "false");
      const res = await API.post(`/memorial-rooms/${roomId}/bgm/upload`, fd, {
        params: { current_user_id: userId, current_user_role: "user" },
      });
      setBgmTracks(Array.isArray(res.data?.bgm_tracks) ? res.data.bgm_tracks : []);
      onRoomPatched?.(res.data);
      setBgmFile(null);
      setBgmTitle("");
      if (fileRef.current) fileRef.current.value = "";
      const cost = res.data?.cost;
      setBgmTone("ok");
      setBgmMsg(
        cost
          ? `완료 · ${cost}P`
          : "완료"
      );
    } catch (err) {
      const detail = err?.response?.data?.detail;
      if (err?.response?.status === 402 && detail?.code === "POINT_CONFIRM_REQUIRED") {
        const cost = detail.cost || 500;
        const balance = detail.balance;
        const ok = await askConfirm({
          title: "포인트로 등록",
          message: detail.message || BGM_POINT_HINT,
          confirmLabel: `${Number(cost).toLocaleString("ko-KR")}P로 등록`,
          cancelLabel: "취소",
          variant: "points",
          cost,
          balance,
        });
        if (ok) {
          setBgmBusy(false);
          await uploadBgm(true);
          return;
        }
        setBgmTone("info");
        setBgmMsg(detail.message || BGM_POINT_HINT);
      } else if (detail?.code === "POINTS_INSUFFICIENT") {
        setBgmTone("error");
        setBgmMsg(detail.message || "포인트가 부족합니다.");
        const goCharge = await askConfirm({
          title: "포인트 부족",
          message: "포인트가 부족합니다. 충전 화면으로 이동할까요?",
          confirmLabel: "포인트 충전",
          cancelLabel: "닫기",
          variant: "points",
        });
        if (goCharge) navigate("/points");
      } else {
        setBgmTone("error");
        setBgmMsg(apiErrorMessage(err, "배경음악 등록에 실패했습니다."));
      }
    } finally {
      setBgmBusy(false);
    }
  };

  const deleteBgmTrack = async (trackId) => {
    if (!userId || !trackId) return;
    const ok = await askConfirm({
      title: "곡 삭제",
      message: "이 곡을 삭제할까요?",
      confirmLabel: "삭제",
      cancelLabel: "취소",
      variant: "danger",
    });
    if (!ok) return;
    setBgmBusy(true);
    try {
      const res = await API.delete(`/memorial-rooms/${roomId}/bgm/tracks/${trackId}`, {
        params: { current_user_id: userId, current_user_role: "user" },
      });
      setBgmTracks(Array.isArray(res.data?.bgm_tracks) ? res.data.bgm_tracks : []);
      onRoomPatched?.(res.data);
      setBgmTone("ok");
      setBgmMsg("삭제됨");
    } catch (err) {
      setBgmTone("error");
      setBgmMsg(apiErrorMessage(err, "곡 삭제에 실패했습니다."));
    } finally {
      setBgmBusy(false);
    }
  };

  const chip = {
    display: "inline-flex",
    alignItems: "center",
    gap: 6,
    padding: "8px 12px",
    borderRadius: 2,
    border: "1px solid rgba(31,53,86,0.18)",
    background: "rgba(255,255,255,0.94)",
    color: "#1f3556",
    fontSize: 12,
    fontWeight: 700,
    cursor: "pointer",
    fontFamily: "'Pretendard','Noto Sans KR',sans-serif",
    boxShadow: "0 4px 16px rgba(31,53,86,0.12)",
    whiteSpace: "nowrap",
  };

  return (
    <>
      {confirmModal}
      {showDeceasedMediaModal && (
        <DeceasedMediaUploadModal
          roomId={roomId}
          roomTitle={room?.title || room?.memorial_name || ""}
          onClose={() => setShowDeceasedMediaModal(false)}
        />
      )}
      <div
        style={{
          position: "fixed",
          left: "50%",
          bottom: "max(16px, env(safe-area-inset-bottom))",
          transform: "translateX(-50%)",
          zIndex: 80,
          display: "flex",
          flexWrap: "wrap",
          gap: 8,
          justifyContent: "center",
          maxWidth: "min(96vw, 560px)",
          padding: "0 8px",
        }}
      >
        <button type="button" style={chip} onClick={() => setPanel("photo")}>
          <Images size={15} weight="fill" /> 사진갤러리
        </button>
        <button type="button" style={chip} onClick={() => onOpenTribute?.()}>
          헌화
        </button>
        <button type="button" style={chip} onClick={() => onOpenGuestbook?.()}>
          방문록
        </button>
        <button type="button" style={chip} onClick={() => setPanel("bgm")}>
          <MusicNotes size={15} weight="fill" /> 배경음악
        </button>
        <button type="button" style={chip} onClick={() => navigate("/points")}>
          <Coins size={15} weight="fill" /> 포인트
        </button>
      </div>

      {panel && (
        <div
          role="dialog"
          aria-modal="true"
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 90,
            background: "rgba(26,22,19,0.55)",
            display: "flex",
            alignItems: "flex-end",
            justifyContent: "center",
          }}
          onClick={() => setPanel(null)}
        >
          <div
            style={{
              width: "min(100%, 560px)",
              maxHeight: "90vh",
              overflow: "auto",
              background: "#f4f1eb",
              borderRadius: "20px 20px 0 0",
              padding: "0 0 max(20px, env(safe-area-inset-bottom))",
              boxShadow: "0 -12px 40px rgba(0,0,0,0.25)",
              fontFamily: "'Pretendard','Noto Sans KR',sans-serif",
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div
              style={{
                position: "sticky",
                top: 0,
                zIndex: 2,
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 12,
                padding: "14px 18px",
                background: "rgba(244,241,235,0.96)",
                backdropFilter: "blur(10px)",
                borderBottom: "1px solid rgba(31,53,86,0.08)",
              }}
            >
              <h2 style={{ margin: 0, fontSize: 17, fontWeight: 800, color: "#1f3556", lineHeight: 1.25 }}>
                {panel === "photo" ? "사진갤러리" : "배경음악"}
              </h2>
              <button
                type="button"
                onClick={() => setPanel(null)}
                aria-label="닫기"
                style={iconBtn}
              >
                <X size={18} />
              </button>
            </div>

            <div style={{ padding: "16px 18px 12px" }}>
            {panel === "photo" && (
              <PhotoAlbumPanel
                room={room}
                galleryPhotos={galleryPhotos}
                imageUrl={imageUrl}
                setImageUrl={setImageUrl}
                currentUserId={userId}
                canUseAiRestore={false}
                restoreTarget={null}
                setRestoreTarget={() => {}}
                onRegisterImageUrl={null}
                onGoToAiRestore={null}
                fetchData={async () => {
                  await loadPhotos();
                  try {
                    const res = await API.get(`/memorial-rooms/${roomId}`);
                    if (res.data) {
                      setImageUrl(res.data.image_url || "");
                      onRoomPatched?.(res.data);
                    }
                  } catch {
                    /* ignore */
                  }
                }}
                getImageSrc={getImageSrc}
                canManage
              />
            )}

            {panel === "bgm" && (
              <div style={{ display: "flex", flexDirection: "column", gap: 12, textAlign: "center" }}>
                <section style={card}>
                  <div style={sectionHead}>
                    <h3 style={sectionTitle}>고인 영상·음성</h3>
                    <button
                      type="button"
                      aria-label="안내"
                      aria-expanded={mediaHelpOpen}
                      onClick={() => setMediaHelpOpen((v) => !v)}
                      style={helpBtn}
                    >
                      ?
                    </button>
                  </div>
                  {mediaHelpOpen && (
                    <div style={helpBox}>
                      심사 통과 시 자동 승인 · 추모관당 1개
                    </div>
                  )}
                  <div style={btnRow}>
                    <button
                      type="button"
                      onClick={() => setShowDeceasedMediaModal(true)}
                      style={primaryBtn}
                    >
                      업로드
                    </button>
                  </div>
                </section>

                <section style={card}>
                  <div style={sectionHead}>
                    <h3 style={sectionTitle}>
                      등록곡 <span style={{ color: "#64748b", fontWeight: 700 }}>{bgmTracks.length}/10</span>
                    </h3>
                    <button
                      type="button"
                      aria-label="안내"
                      aria-expanded={bgmHelpOpen}
                      onClick={() => setBgmHelpOpen((v) => !v)}
                      style={helpBtn}
                    >
                      ?
                    </button>
                  </div>

                  {bgmHelpOpen && (
                    <div style={helpBox}>
                      1곡당 포인트 차감 · 최대 10곡 · 오디오 파일
                    </div>
                  )}

                  <div style={{ display: "flex", flexDirection: "column", gap: 8, marginBottom: 14 }}>
                    {bgmTracks.length === 0 ? (
                      <div style={emptyState}>등록된 곡 없음</div>
                    ) : (
                      bgmTracks.map((tr, idx) => (
                        <div key={tr.id} style={trackRow}>
                          <span style={trackIndex}>{idx + 1}</span>
                          <span style={trackTitle}>{tr.title || `곡 ${idx + 1}`}</span>
                          <button
                            type="button"
                            disabled={bgmBusy}
                            onClick={() => deleteBgmTrack(tr.id)}
                            style={ghostDangerBtn}
                          >
                            삭제
                          </button>
                        </div>
                      ))
                    )}
                  </div>

                  <div style={formBlock}>
                    <label style={{ display: "block", width: "100%", textAlign: "left" }}>
                      <span style={{
                        display: "block", marginBottom: 6, fontSize: 12, fontWeight: 700, color: "#64748b",
                      }}>
                        제목 입력
                      </span>
                      <input
                        type="text"
                        placeholder="곡 제목을 입력하세요"
                        value={bgmTitle}
                        onChange={(e) => setBgmTitle(e.target.value)}
                        style={{ ...textInput, textAlign: "left" }}
                      />
                    </label>
                    <input
                      ref={fileRef}
                      type="file"
                      accept=".mp3,.wav,.ogg,.m4a,.aac,.flac,audio/*"
                      style={{ display: "none" }}
                      onChange={(e) => setBgmFile(e.target.files?.[0] || null)}
                    />
                    <div>
                      <span style={{
                        display: "block", marginBottom: 6, fontSize: 12, fontWeight: 700,
                        color: "#64748b", textAlign: "left",
                      }}>
                        파일 선택{" "}
                        <span style={{ color: "#dc2626", fontWeight: 800 }} aria-label="필수">*</span>
                      </span>
                      <div style={btnRow}>
                        <button
                          type="button"
                          onClick={() => fileRef.current?.click()}
                          style={filePickBtn}
                        >
                          {bgmFile ? <span className="file-upload-name">{bgmFile.name}</span> : "파일 선택"}
                        </button>
                      </div>
                      <p className="file-upload-hint">mp3, wav, ogg, m4a. 최대 10곡.</p>
                    </div>
                    <div style={btnRow}>
                      <button
                        type="button"
                        disabled={!bgmFile || bgmBusy || bgmTracks.length >= 10}
                        onClick={() => uploadBgm(false)}
                        style={{
                          ...primaryBtn,
                          background: bgmFile && !bgmBusy && bgmTracks.length < 10 ? "#1f3556" : "#cbd5e1",
                          cursor: bgmFile && !bgmBusy && bgmTracks.length < 10 ? "pointer" : "not-allowed",
                        }}
                      >
                        {bgmBusy ? "처리 중…" : "등록 · 500P"}
                      </button>
                    </div>
                    {bgmMsg && (
                      <p
                        style={{
                          margin: 0,
                          padding: "10px 12px",
                          borderRadius: 2,
                          fontSize: 13,
                          lineHeight: 1.45,
                          textAlign: "center",
                          background:
                            bgmTone === "ok"
                              ? "rgba(22,101,52,0.08)"
                              : bgmTone === "error"
                                ? "rgba(153,27,27,0.08)"
                                : "rgba(31,53,86,0.05)",
                          color:
                            bgmTone === "ok" ? "#166534" : bgmTone === "error" ? "#991b1b" : "#64748b",
                        }}
                      >
                        {bgmMsg}
                      </p>
                    )}
                  </div>
                </section>
              </div>
            )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}

const iconBtn = {
  width: 36,
  height: 36,
  borderRadius: 2,
  border: "1px solid rgba(31,53,86,0.12)",
  background: "#fff",
  cursor: "pointer",
  display: "inline-flex",
  alignItems: "center",
  justifyContent: "center",
  color: "#1f3556",
  flexShrink: 0,
  padding: 0,
};

const helpBtn = {
  boxSizing: "border-box",
  width: 28,
  height: 28,
  minWidth: 28,
  maxWidth: 28,
  minHeight: 28,
  maxHeight: 28,
  aspectRatio: "1 / 1",
  borderRadius: "50%",
  border: "1px solid rgba(31,53,86,0.16)",
  background: "#fff",
  color: "#1f3556",
  fontWeight: 800,
  fontSize: 13,
  cursor: "pointer",
  flex: "0 0 28px",
  flexShrink: 0,
  display: "inline-flex",
  alignItems: "center",
  justifyContent: "center",
  padding: 0,
  margin: 0,
  lineHeight: 1,
  overflow: "hidden",
  WebkitAppearance: "none",
  appearance: "none",
};

const helpBox = {
  margin: "0 0 12px",
  padding: "10px 12px",
  borderRadius: 2,
  background: "rgba(31,53,86,0.04)",
  border: "1px solid rgba(31,53,86,0.08)",
  fontSize: 12,
  color: "#64748b",
  lineHeight: 1.5,
  textAlign: "center",
};

const btnRow = {
  display: "flex",
  justifyContent: "center",
  alignItems: "center",
  width: "100%",
};

const primaryBtn = {
  width: "100%",
  maxWidth: 280,
  height: 44,
  border: "none",
  borderRadius: 2,
  background: "#1f3556",
  color: "#fff",
  fontWeight: 700,
  fontSize: 14,
  cursor: "pointer",
  display: "inline-flex",
  alignItems: "center",
  justifyContent: "center",
};

const card = {
  padding: 16,
  borderRadius: 2,
  border: "1px solid rgba(31,53,86,0.1)",
  background: "#fff",
  textAlign: "left",
};

const sectionHead = {
  display: "flex",
  alignItems: "center",
  justifyContent: "space-between",
  gap: 10,
  marginBottom: 12,
};

const sectionTitle = {
  margin: 0,
  fontSize: 15,
  fontWeight: 800,
  color: "#1f3556",
  lineHeight: 1.3,
  textAlign: "left",
};

const emptyState = {
  padding: "22px 14px",
  borderRadius: 2,
  background: "rgba(31,53,86,0.04)",
  border: "1px dashed rgba(31,53,86,0.16)",
  textAlign: "center",
  fontSize: 13,
  color: "#94a3b8",
  lineHeight: 1.4,
};

const trackRow = {
  display: "flex",
  alignItems: "center",
  gap: 10,
  padding: "10px 12px",
  borderRadius: 2,
  background: "rgba(31,53,86,0.03)",
  border: "1px solid rgba(31,53,86,0.08)",
  textAlign: "left",
};

const trackIndex = {
  width: 26,
  height: 26,
  borderRadius: 2,
  background: "#1f3556",
  color: "#fff",
  fontSize: 12,
  fontWeight: 800,
  display: "inline-flex",
  alignItems: "center",
  justifyContent: "center",
  flexShrink: 0,
};

const trackTitle = {
  flex: 1,
  minWidth: 0,
  fontSize: 14,
  fontWeight: 600,
  color: "#1f3556",
  overflow: "hidden",
  textOverflow: "ellipsis",
  whiteSpace: "nowrap",
  textAlign: "left",
};

const ghostDangerBtn = {
  flexShrink: 0,
  height: 30,
  padding: "0 10px",
  borderRadius: 2,
  border: "1px solid rgba(153,27,27,0.25)",
  background: "#fff",
  color: "#991b1b",
  fontSize: 12,
  fontWeight: 700,
  cursor: "pointer",
  display: "inline-flex",
  alignItems: "center",
  justifyContent: "center",
};

const formBlock = {
  display: "flex",
  flexDirection: "column",
  alignItems: "stretch",
  gap: 10,
  paddingTop: 14,
  borderTop: "1px solid rgba(31,53,86,0.08)",
};

const filePickBtn = {
  width: "100%",
  maxWidth: 280,
  boxSizing: "border-box",
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  gap: 8,
  minHeight: 44,
  height: 44,
  padding: "0 14px",
  borderRadius: 2,
  border: "none",
  background: "#1f3556",
  cursor: "pointer",
  fontSize: 14,
  fontWeight: 700,
  color: "#fff",
  textAlign: "center",
  overflow: "hidden",
  textOverflow: "ellipsis",
  whiteSpace: "nowrap",
  margin: "0 auto",
};

const textInput = {
  width: "100%",
  boxSizing: "border-box",
  padding: "12px 14px",
  borderRadius: 2,
  border: "1px solid #e2e8f0",
  fontSize: 14,
  color: "#1f3556",
  background: "#fff",
  textAlign: "center",
};
