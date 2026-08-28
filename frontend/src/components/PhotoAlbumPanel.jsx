/**
 * PhotoAlbumPanel — 사진갤러리 탭
 * 좌: 대표(히어로) 사진 / 우: 갤러리 사진 관리 (추가·수정·삭제)
 */
import React, { useId, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import ImageUpload from "./ImageUpload";
import PhotoRestoreModal from "./PhotoRestoreModal";
import { useAppConfirm } from "./ConfirmModal";
import { getBackendAssetUrl } from "../config";
import {
  uploadAlbumPhoto,
  updateAlbumPhoto,
  deleteAlbumPhoto,
  getMemorialUsage,
} from "../api/memorialRoomApi";
import { imageFilesFromPasteEvent, readClipboardImageFile } from "../utils/clipboard";
import {
  armFocusRestoreAfterFileDialog,
  restoreAppFocus,
} from "../utils/restoreAppFocus";
import DetailTabShell from "./DetailTabShell";

function buildCandidates(raw, getImageSrc) {
  if (!raw) return [];
  const list = [];
  const push = (u) => {
    const s = String(u || "").trim();
    if (s && !list.includes(s)) list.push(s);
  };
  // 상대 경로·로컬 프록시 해석을 최우선 (운영 절대 URL이 로컬 파일을 가리지 않게)
  push(getBackendAssetUrl(raw));
  if (getImageSrc) push(getImageSrc(raw));
  const normalized = String(raw).trim().replace(/\\/g, "/");
  if (normalized) {
    push(normalized.startsWith("/") ? normalized : `/${normalized}`);
  }
  return list;
}

function getApiError(err, fallback) {
  const d = err?.response?.data?.detail;
  if (typeof d === "string") return d;
  if (d && typeof d === "object" && typeof d.message === "string") return d.message;
  if (Array.isArray(d)) return d.map((x) => x?.msg || String(x)).join(", ");
  return err?.message || fallback;
}

function isSubscriptionExpiredError(err) {
  const detail = err?.response?.data?.detail;
  return (
    err?.response?.status === 403
    && (detail?.code === "SUBSCRIPTION_EXPIRED" || detail?.upgrade_required === true)
  );
}

const GALLERY_PAGE_SIZE = 18;

function visiblePages(current, last) {
  if (last <= 7) return Array.from({ length: last }, (_, i) => i + 1);
  const set = new Set([1, last, current - 1, current, current + 1]);
  return [...set].filter((n) => n >= 1 && n <= last).sort((a, b) => a - b);
}

export default function PhotoAlbumPanel({
  room,
  galleryPhotos = [],
  imageUrl,
  setImageUrl,
  currentUserId,
  canUseAiRestore,
  restoreTarget,
  setRestoreTarget,
  onRegisterImageUrl,
  onGoToAiRestore,
  fetchData,
  getImageSrc,
  canManage = true,
}) {
  const navigate = useNavigate();
  const [askConfirm, confirmModal] = useAppConfirm();
  const fileRef = useRef(null);
  const uploadBtnRef = useRef(null);
  const focusCleanupRef = useRef(null);
  const fileInputId = useId();
  const [imgAttempt, setImgAttempt] = useState(0);
  const [uploading, setUploading] = useState(false);
  const [busyId, setBusyId] = useState(null);
  const [editingId, setEditingId] = useState(null);
  const [editCaption, setEditCaption] = useState("");
  const [banner, setBanner] = useState(null); // { tone: 'ok'|'err'|'info', text: string }
  const [addSource, setAddSource] = useState("url"); // url | clipboard
  const [clipFile, setClipFile] = useState(null);
  const [clipPreview, setClipPreview] = useState("");
  const [clipBusy, setClipBusy] = useState(false);
  const [clipMsg, setClipMsg] = useState("");
  const pasteZoneRef = useRef(null);
  const [page, setPage] = useState(1);
  const [photoUsage, setPhotoUsage] = useState(null);

  const portraitCandidates = useMemo(
    () => buildCandidates(room?.image_url, getImageSrc),
    [room?.image_url, getImageSrc]
  );
  const portraitSrc = portraitCandidates[imgAttempt] || "";
  const imgBroken = !!room?.image_url && imgAttempt >= portraitCandidates.length;
  const totalPages = Math.max(1, Math.ceil(galleryPhotos.length / GALLERY_PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageItems = useMemo(() => {
    const start = (safePage - 1) * GALLERY_PAGE_SIZE;
    return galleryPhotos.slice(start, start + GALLERY_PAGE_SIZE);
  }, [galleryPhotos, safePage]);
  const pagerPages = visiblePages(safePage, totalPages);

  React.useEffect(() => {
    setImgAttempt(0);
  }, [room?.image_url]);

  React.useEffect(() => {
    if (page > totalPages) setPage(totalPages);
  }, [page, totalPages]);

  const refreshPhotoUsage = React.useCallback(async () => {
    if (!room?.id) {
      setPhotoUsage(null);
      return;
    }
    try {
      const { data } = await getMemorialUsage(room.id);
      setPhotoUsage(data?.photo || null);
    } catch {
      setPhotoUsage(null);
    }
  }, [room?.id]);

  React.useEffect(() => {
    refreshPhotoUsage();
  }, [refreshPhotoUsage, galleryPhotos.length]);

  React.useEffect(() => {
    if (!clipFile) {
      setClipPreview("");
      return undefined;
    }
    const url = URL.createObjectURL(clipFile);
    setClipPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [clipFile]);

  const setClipboardFile = (file) => {
    if (!file) return;
    setClipFile(file);
    setClipMsg(`${file.name || "clipboard"} · 가져왔습니다. 등록을 눌러 주세요.`);
  };

  const grabClipboardImage = async () => {
    setClipBusy(true);
    setClipMsg("");
    try {
      const file = await readClipboardImageFile();
      setClipboardFile(file);
    } catch (err) {
      const name = err?.name || "";
      if (name === "NotAllowedError") {
        setClipMsg("클립보드 권한이 필요합니다. 브라우저에서 허용한 뒤, 이 칸에 Ctrl+V로 붙여넣어 주세요.");
      } else {
        setClipMsg("클립보드에 이미지가 없습니다. PC에서 사진을 Ctrl+C로 복사한 뒤, 가져오기 또는 이 칸에 Ctrl+V를 해 주세요.");
      }
    } finally {
      setClipBusy(false);
    }
  };

  const onClipboardPaste = (e) => {
    const files = imageFilesFromPasteEvent(e);
    if (!files.length) return;
    e.preventDefault();
    setClipboardFile(files[0]);
  };

  const registerClipboardImage = async () => {
    if (!clipFile || !room?.id) return;
    if (!currentUserId) {
      setClipMsg("로그인이 필요합니다.");
      return;
    }
    setClipBusy(true);
    setClipMsg("등록 중…");
    try {
      await handleUploadFiles([clipFile], { asHeroIfEmpty: true });
      setClipFile(null);
      setClipMsg(
        String(room?.image_url || "").trim()
          ? "갤러리에 추가했습니다. 대표 이미지는 바꾸지 않았습니다."
          : "대표 이미지로 등록하고 갤러리에도 올렸습니다."
      );
      setImgAttempt(0);
    } catch (err) {
      setClipMsg(getApiError(err, "클립보드 사진 등록에 실패했습니다."));
    } finally {
      setClipBusy(false);
    }
  };

  const resolveSrc = (ph) => {
    const raw = ph?.restored_url || ph?.url || ph?.photo_url || ph?.image_url || "";
    return buildCandidates(raw, getImageSrc)[0] || "";
  };

  const setAsRepresentative = (ph) => {
    // 표시용 절대 URL이 아니라 저장 경로(/uploads/...)를 넘긴다
    let raw = String(
      ph?.image_url || ph?.url || ph?.photo_url || ph?.restored_url || ""
    ).trim().replace(/\\/g, "/");
    if (!raw) return;
    if (/^https?:\/\//i.test(raw)) {
      try {
        const u = new URL(raw);
        raw = `${u.pathname}${u.search || ""}` || raw;
      } catch {
        /* keep raw */
      }
    }
    if (!raw.startsWith("/")) raw = `/${raw}`;
    setImageUrl(raw);
    onRegisterImageUrl?.(raw);
  };

  const handleUploadFiles = async (fileList, { asHeroIfEmpty = false } = {}) => {
    // 파일 대화상자 직후 — 현재 창이 뒤로 가지 않도록 즉시 포커스 복구
    if (focusCleanupRef.current) {
      try { focusCleanupRef.current(); } catch { /* ignore */ }
      focusCleanupRef.current = null;
    }
    restoreAppFocus(uploadBtnRef.current);

    const files = Array.from(fileList || []).filter((f) => {
      if (!f) return false;
      if (f.type?.startsWith("image/")) return true;
      // Windows HEIC 등 MIME 비어 있는 경우 확장자로 허용
      return /\.(jpe?g|png|gif|webp|bmp|heic|heif)$/i.test(f.name || "");
    });
    if (!files.length || !room?.id) {
      if (fileRef.current) fileRef.current.value = "";
      return;
    }
    setUploading(true);
    setBanner({ tone: "info", text: `사진 ${files.length}장 등록 중…` });
    let ok = 0;
    let fail = 0;
    let lastErr = "";
    let pointsUsed = 0;
    let firstUploadedUrl = "";
    const shouldSetHero = asHeroIfEmpty && !String(room?.image_url || "").trim();
    try {
      for (const file of files) {
        try {
          let res;
          try {
            res = await uploadAlbumPhoto(room.id, file, { confirm: false });
          } catch (e) {
            const detail = e?.response?.data?.detail;
            if (isSubscriptionExpiredError(e)) {
              const msg =
                detail?.message
                || "무료 체험(또는 이용권)이 종료되었습니다. 사진 등록은 유료 요금제 전환 후 이용할 수 있습니다.";
              restoreAppFocus(uploadBtnRef.current);
              const goPricing = await askConfirm({
                title: "이용권 안내",
                message: `${msg}\n\n요금제 안내로 이동할까요?`,
                confirmLabel: "요금제 보기",
                cancelLabel: "닫기",
                variant: "info",
              });
              if (goPricing) navigate("/pricing");
              fail += 1;
              lastErr = msg;
              break;
            }
            const needPoints =
              e?.response?.status === 402
              || detail?.code === "POINT_CONFIRM_REQUIRED";
            if (!needPoints) throw e;
            const cost = detail?.cost ?? 50;
            const bal = detail?.balance;
            const msg =
              detail?.message
              || `요금제 사진 한도를 초과했습니다.\n포인트로 등록하면 한도에 포함되지 않습니다.`;
            restoreAppFocus(uploadBtnRef.current);
            const usePoints = await askConfirm({
              title: "포인트로 등록",
              message: msg,
              confirmLabel: bal != null && Number(bal) < Number(cost)
                ? "포인트 충전하기"
                : `${Number(cost).toLocaleString("ko-KR")}P로 등록`,
              cancelLabel: "취소",
              variant: "points",
              cost,
              balance: bal,
            });
            if (!usePoints) {
              fail += 1;
              lastErr = "포인트 등록을 취소했습니다.";
              continue;
            }
            if (bal != null && Number(bal) < Number(cost)) {
              navigate("/points");
              fail += 1;
              lastErr = "포인트가 부족합니다. 충전 후 다시 시도해 주세요.";
              break;
            }
            res = await uploadAlbumPhoto(room.id, file, { confirm: true });
          }
          ok += 1;
          if (!firstUploadedUrl) {
            firstUploadedUrl = String(res?.data?.image_url || res?.data?.photo_url || "").trim();
          }
          if (res?.data?.quota_source === "points" || res?.data?.charged) pointsUsed += 1;
        } catch (e) {
          fail += 1;
          if (isSubscriptionExpiredError(e)) {
            lastErr = getApiError(
              e,
              "무료 체험(또는 이용권)이 종료되었습니다. 유료 요금제로 전환해 주세요."
            );
            restoreAppFocus(uploadBtnRef.current);
            const goPricing = await askConfirm({
              title: "이용권 안내",
              message: `${lastErr}\n\n요금제 안내로 이동할까요?`,
              confirmLabel: "요금제 보기",
              cancelLabel: "닫기",
              variant: "info",
            });
            if (goPricing) navigate("/pricing");
            break;
          }
          lastErr = getApiError(e, "업로드 실패");
        }
      }
      await fetchData?.({ soft: true });
      await refreshPhotoUsage();
      if (shouldSetHero && firstUploadedUrl) {
        setAsRepresentative({ image_url: firstUploadedUrl });
      }
      const pointsNote = pointsUsed
        ? ` (이 중 ${pointsUsed}장은 포인트 등록 · 요금제 한도 제외)`
        : "";
      // alert 대신 인라인 배너 — 파일 다이얼로그 직후 alert 는 창이 뒤로 가는 원인
      if (ok && !fail) {
        setBanner({ tone: "ok", text: `사진 ${ok}장을 등록했습니다.${pointsNote}` });
      } else if (ok && fail) {
        setBanner({
          tone: "err",
          text: `${ok}장 등록, ${fail}장 실패. ${lastErr}${pointsNote}`,
        });
      } else {
        setBanner({ tone: "err", text: lastErr || "사진 등록에 실패했습니다." });
      }
      restoreAppFocus(uploadBtnRef.current);
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const startEditCaption = (ph) => {
    setEditingId(ph.id);
    setEditCaption(ph.caption || "");
  };

  const saveCaption = async (ph) => {
    if (!room?.id) return;
    setBusyId(ph.id);
    try {
      await updateAlbumPhoto(room.id, ph.id, { caption: editCaption });
      setEditingId(null);
      await fetchData?.({ soft: true });
      await refreshPhotoUsage();
    } catch (e) {
      alert(getApiError(e, "설명 수정에 실패했습니다."));
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (ph) => {
    if (!room?.id) return;
    const ok = await askConfirm({
      title: "사진 삭제",
      message:
        "이 사진을 삭제할까요?\n삭제 후 되돌릴 수 없습니다.\n"
        + "포인트·팩으로 구매한 등록 슬롯은 복구되지 않으며, 다시 등록하면 잔여 개수에서 차감됩니다.",
      confirmLabel: "삭제",
      cancelLabel: "취소",
      variant: "danger",
    });
    if (!ok) return;
    setBusyId(ph.id);
    try {
      await deleteAlbumPhoto(room.id, ph.id);
      if (imageUrl && (imageUrl === resolveSrc(ph) || imageUrl === ph.url || imageUrl === ph.photo_url)) {
        setImageUrl("");
      }
      await fetchData?.({ soft: true });
      await refreshPhotoUsage();
    } catch (e) {
      alert(getApiError(e, "사진 삭제에 실패했습니다."));
    } finally {
      setBusyId(null);
    }
  };

  return (
    <DetailTabShell
      eyebrow="PHOTO GALLERY"
      title="사진갤러리"
      help="대표 이미지는 최초 1장만 등록합니다. 이후 사진은 「사진 추가」로 갤러리에만 쌓이고, 대표를 바꾸려면 목록에서 「대표로 지정」을 누르세요."
      maxWidth={1200}
    >
      {confirmModal}

      <div className="photo-album-layout" style={S.layout}>
        <aside style={S.aside}>
          <div style={S.asideHead}>
            <h3 style={S.sectionTitle}>대표 이미지</h3>
            <span style={S.muted}>추모관 메인</span>
          </div>

          <div className="portrait-frame" style={S.portraitFrame}>
            {portraitSrc && !imgBroken ? (
              <img
                key={`${portraitSrc}-${imgAttempt}`}
                src={portraitSrc}
                alt={room?.title || "고인"}
                style={S.portraitImg}
                onError={() => setImgAttempt((n) => n + 1)}
              />
            ) : (
              <div style={S.portraitEmpty}>
                <span style={{ fontSize: 34, opacity: 0.7 }}>🕊️</span>
                <span style={{ fontSize: 12, wordBreak: "keep-all", textAlign: "center", padding: "0 12px" }}>
                  {room?.image_url && imgBroken
                    ? "이미지를 불러오지 못했습니다. 아래에서 다시 등록해 주세요."
                    : "아직 등록되지 않았습니다"}
                </span>
              </div>
            )}
          </div>

          <ImageUpload
            roomId={room?.id}
            compact
            authentication={{
              actorUserId: currentUserId,
              actorVerificationMethod: "login",
              actorVerificationCode: "",
              actorVerificationConfirmed: true,
            }}
            submitFile={async (file) => {
              await handleUploadFiles([file], { asHeroIfEmpty: true });
            }}
            onSuccess={async () => {
              setImgAttempt(0);
              restoreAppFocus(uploadBtnRef.current);
            }}
          />

          <details style={S.details} open>
            <summary style={S.summary}>URL / 클립보드 등록</summary>
            <div style={S.sourceTabs} role="tablist" aria-label="등록 방식">
              <button
                type="button"
                role="tab"
                aria-selected={addSource === "url"}
                onClick={() => setAddSource("url")}
                style={addSource === "url" ? S.sourceTabOn : S.sourceTabOff}
              >
                URL
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={addSource === "clipboard"}
                onClick={() => {
                  setAddSource("clipboard");
                  setTimeout(() => pasteZoneRef.current?.focus(), 0);
                }}
                style={addSource === "clipboard" ? S.sourceTabOn : S.sourceTabOff}
              >
                클립보드
              </button>
            </div>

            {addSource === "url" ? (
              <>
                <p style={S.urlHint}>jpg·png·webp 직접 링크를 입력합니다. PC에서 복사한 주소는 Ctrl+V로 붙여넣기 하세요.</p>
                <div style={S.urlRow}>
                  <input
                    placeholder="https://…/photo.jpg"
                    value={imageUrl}
                    onChange={(e) => setImageUrl(e.target.value)}
                    onKeyDown={(e) => e.key === "Enter" && onRegisterImageUrl?.()}
                    style={S.urlInput}
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (String(room?.image_url || "").trim()) {
                        setBanner({
                          tone: "info",
                          text: "대표 이미지는 이미 있습니다. 목록에서 「대표로 지정」을 사용하세요. URL은 최초 등록에만 적용됩니다.",
                        });
                        return;
                      }
                      onRegisterImageUrl?.();
                    }}
                    disabled={!String(imageUrl || "").trim() || !onRegisterImageUrl}
                    style={{
                      ...S.urlBtn,
                      background: String(imageUrl || "").trim() && onRegisterImageUrl ? "#1F3556" : "#E5E7EB",
                      color: String(imageUrl || "").trim() && onRegisterImageUrl ? "#fff" : "#9CA3AF",
                      cursor: String(imageUrl || "").trim() && onRegisterImageUrl ? "pointer" : "not-allowed",
                    }}
                  >
                    등록
                  </button>
                </div>
              </>
            ) : (
              <>
                <p style={S.urlHint}>
                  로컬 PC에서 사진·화면을 <strong>Ctrl+C</strong>로 복사한 뒤, 가져오기 또는 아래 칸에 <strong>Ctrl+V</strong>로 붙여넣습니다. (링크 주소는 URL 탭을 이용하세요.)
                </p>
                <div
                  ref={pasteZoneRef}
                  tabIndex={0}
                  role="textbox"
                  aria-label="클립보드 이미지 붙여넣기"
                  onPaste={onClipboardPaste}
                  style={S.pasteZone}
                >
                  {clipPreview ? (
                    <img src={clipPreview} alt="클립보드 미리보기" style={S.clipPreview} />
                  ) : (
                    <span>이 칸을 클릭한 뒤 Ctrl+V</span>
                  )}
                </div>
                <div style={S.urlRow}>
                  <button
                    type="button"
                    onClick={grabClipboardImage}
                    disabled={clipBusy}
                    style={{
                      ...S.urlBtn,
                      background: "#fff",
                      color: "#1F3556",
                      border: "1.5px solid #1F3556",
                      cursor: clipBusy ? "wait" : "pointer",
                    }}
                  >
                    {clipBusy ? "읽는 중…" : "클립보드에서 가져오기"}
                  </button>
                  <button
                    type="button"
                    onClick={registerClipboardImage}
                    disabled={!clipFile || clipBusy || !room?.id}
                    style={{
                      ...S.urlBtn,
                      background: clipFile && !clipBusy ? "#1F3556" : "#E5E7EB",
                      color: clipFile && !clipBusy ? "#fff" : "#9CA3AF",
                      cursor: clipFile && !clipBusy ? "pointer" : "not-allowed",
                    }}
                  >
                    등록
                  </button>
                </div>
                {clipMsg ? <p style={S.urlHint}>{clipMsg}</p> : null}
              </>
            )}
          </details>
        </aside>

        <section style={S.album}>
          <div style={S.albumHead}>
            <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
              <div>
                <h3 style={S.sectionTitle}>등록 사진</h3>
                <div style={S.quotaRow}>
                  <span style={S.quotaItem}>
                    등록사진 <strong>{galleryPhotos.length}</strong>장
                  </span>
                  <span style={S.quotaSep} aria-hidden>·</span>
                  <span style={S.quotaItem}>
                    등록잔여개수{" "}
                    <strong>
                      {photoUsage?.unlimited && !(photoUsage?.point_extra > 0)
                        ? "무제한"
                        : (photoUsage?.point_remaining ?? "—")}
                    </strong>
                    {!(photoUsage?.unlimited && !(photoUsage?.point_extra > 0)) ? "장" : ""}
                  </span>
                </div>
                <p style={S.albumSub}>
                  웹·앱에서 올린 사진을 관리합니다. 대표 지정·설명 수정·사진 복원·삭제가 가능합니다.
                </p>
              </div>
              {canManage && (
                <div>
                  <input
                    id={fileInputId}
                    ref={fileRef}
                    type="file"
                    accept="image/*,.heic,.heif"
                    multiple
                    className="visually-hidden"
                    disabled={uploading || !room?.id}
                    onClick={() => {
                      if (focusCleanupRef.current) {
                        try { focusCleanupRef.current(); } catch { /* ignore */ }
                      }
                      focusCleanupRef.current = armFocusRestoreAfterFileDialog(
                        uploadBtnRef.current
                      );
                    }}
                    onChange={(e) => handleUploadFiles(e.target.files)}
                  />
                  <label
                    ref={uploadBtnRef}
                    htmlFor={fileInputId}
                    tabIndex={0}
                    aria-disabled={uploading || !room?.id}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        if (!uploading && room?.id) fileRef.current?.click();
                      }
                    }}
                    style={{
                      ...S.uploadBtn,
                      display: "inline-flex",
                      alignItems: "center",
                      justifyContent: "center",
                      opacity: uploading || !room?.id ? 0.7 : 1,
                      cursor: uploading || !room?.id ? "not-allowed" : "pointer",
                      pointerEvents: uploading || !room?.id ? "none" : "auto",
                    }}
                  >
                    {uploading ? "등록 중…" : "사진추가"}
                  </label>
                </div>
              )}
            </div>
            {banner ? (
              <div
                role="status"
                style={{
                  ...S.banner,
                  background:
                    banner.tone === "ok" ? "rgba(22,163,74,0.1)"
                    : banner.tone === "err" ? "rgba(185,28,28,0.08)"
                    : "rgba(31,53,86,0.06)",
                  color:
                    banner.tone === "ok" ? "#166534"
                    : banner.tone === "err" ? "#991B1B"
                    : "#1F3556",
                  borderColor:
                    banner.tone === "ok" ? "rgba(22,163,74,0.28)"
                    : banner.tone === "err" ? "rgba(185,28,28,0.22)"
                    : "rgba(31,53,86,0.12)",
                }}
              >
                <span style={{ flex: 1, wordBreak: "keep-all" }}>{banner.text}</span>
                <button
                  type="button"
                  onClick={() => setBanner(null)}
                  style={S.bannerClose}
                  aria-label="안내 닫기"
                >
                  ×
                </button>
              </div>
            ) : null}
          </div>

          {galleryPhotos.length === 0 ? (
            <div style={S.emptyAlbum}>
              <p style={S.emptyTitle}>등록된 사진이 없습니다</p>
              <p style={S.emptySub}>
                {canManage
                  ? "위의 「사진 추가」로 웹에서 바로 등록하거나, 앱에서도 같은 목록에 올릴 수 있습니다."
                  : "권한이 있는 계정으로 사진을 등록해 주세요."}
              </p>
            </div>
          ) : (
            <div style={S.grid}>
              {pageItems.map((ph) => {
                const src = resolveSrc(ph);
                const raw = ph.restored_url || ph.url || ph.photo_url || ph.image_url;
                const roomImg = room?.image_url || "";
                const isCurrentRep = !!(roomImg && (
                  roomImg === raw || roomImg === ph.url || roomImg === ph.photo_url
                  || getBackendAssetUrl(roomImg) === src
                ));
                const selected = !!(imageUrl && (
                  imageUrl === src || imageUrl === raw || imageUrl === ph.url || imageUrl === ph.photo_url
                ));
                const isBusy = busyId === ph.id;
                const isEditing = editingId === ph.id;
                return (
                  <div
                    key={ph.id}
                    style={{
                      ...S.card,
                      outline: selected ? "3px solid #1F3556" : "3px solid transparent",
                      outlineOffset: 0,
                      border: isCurrentRep
                        ? "1px solid #C7A65B"
                        : "1px solid rgba(31,53,86,0.1)",
                      boxShadow: selected
                        ? "0 8px 20px rgba(31,53,86,0.18)"
                        : "0 1px 4px rgba(31,53,86,0.06)",
                      opacity: isBusy ? 0.65 : 1,
                    }}
                  >
                    <button
                      type="button"
                      onClick={() => setImageUrl(src || "")}
                      style={S.thumbBtn}
                      title="선택"
                      aria-pressed={selected}
                    >
                      <img
                        src={src}
                        alt={ph.caption || `사진 ${ph.sort_order}`}
                        style={S.thumbImg}
                        onError={(e) => { e.target.style.opacity = "0.35"; }}
                      />
                      {selected ? (
                        <span style={S.selectedBadge}>✓ 선택됨</span>
                      ) : isCurrentRep ? (
                        <span style={S.repBadge}>현재 대표</span>
                      ) : null}
                      {ph.restored_url ? (
                        <span style={S.restoredBadge}>복원됨</span>
                      ) : null}
                    </button>

                    <div style={S.captionBox}>
                      {isEditing ? (
                        <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                          <input
                            value={editCaption}
                            onChange={(e) => setEditCaption(e.target.value)}
                            maxLength={200}
                            placeholder="사진 설명"
                            style={S.captionInput}
                            onKeyDown={(e) => {
                              if (e.key === "Enter") saveCaption(ph);
                              if (e.key === "Escape") setEditingId(null);
                            }}
                          />
                          <div style={{ display: "flex", gap: 6 }}>
                            <button type="button" style={S.actionSave} disabled={isBusy} onClick={() => saveCaption(ph)}>
                              저장
                            </button>
                            <button type="button" style={S.actionGhost} onClick={() => setEditingId(null)}>
                              취소
                            </button>
                          </div>
                        </div>
                      ) : (
                        <p style={S.captionText} title={ph.caption || ""}>
                          {ph.caption || "설명 없음"}
                        </p>
                      )}
                    </div>

                    <div style={S.cardActions}>
                      <button
                        type="button"
                        onClick={() => setAsRepresentative(ph)}
                        style={selected ? S.actionRepActive : S.actionRep}
                        disabled={isBusy}
                      >
                        대표로 지정
                      </button>
                      {canManage && !isEditing && (
                        <button type="button" onClick={() => startEditCaption(ph)} style={S.actionEdit} disabled={isBusy}>
                          설명 수정
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setRestoreTarget(ph)}
                        style={S.actionRestore}
                        disabled={isBusy}
                      >
                        사진 복원
                      </button>
                      {canManage && (
                        <button type="button" onClick={() => handleDelete(ph)} style={S.actionDelete} disabled={isBusy}>
                          삭제
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
          {galleryPhotos.length > GALLERY_PAGE_SIZE ? (
            <nav style={S.pager} aria-label="등록 사진 페이지">
              <button
                type="button"
                style={S.pageBtn}
                disabled={safePage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                이전
              </button>
              {pagerPages.map((n, idx) => (
                <React.Fragment key={n}>
                  {idx > 0 && n - pagerPages[idx - 1] > 1 ? (
                    <span style={S.pageEllipsis} aria-hidden>…</span>
                  ) : null}
                  <button
                    type="button"
                    style={n === safePage ? S.pageBtnOn : S.pageBtn}
                    aria-current={n === safePage ? "page" : undefined}
                    onClick={() => setPage(n)}
                  >
                    {n}
                  </button>
                </React.Fragment>
              ))}
              <button
                type="button"
                style={S.pageBtn}
                disabled={safePage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              >
                다음
              </button>
            </nav>
          ) : null}
        </section>
      </div>

      <PhotoRestoreModal
        open={!!restoreTarget}
        photo={restoreTarget}
        onClose={() => setRestoreTarget(null)}
        onDone={() => fetchData?.()}
      />

      <style>{`
        @media (max-width: 860px) {
          .photo-album-layout {
            grid-template-columns: 1fr !important;
          }
          .photo-album-layout > aside {
            border-right: none !important;
            border-bottom: 1px solid rgba(31,53,86,0.08);
          }
          .photo-album-panel .photo-album-layout > aside,
          .photo-album-panel .photo-album-layout > section {
            padding: 16px !important;
          }
          .photo-album-panel .portrait-frame,
          .photo-album-panel .photo-upload-compact {
            width: 100% !important;
            max-width: 100% !important;
            box-sizing: border-box !important;
          }
        }
      `}</style>
    </DetailTabShell>
  );
}

const S = {
  header: {
    padding: "28px 28px 20px",
    borderBottom: "1px solid rgba(31,53,86,0.08)",
    display: "flex",
    alignItems: "flex-end",
    justifyContent: "space-between",
    gap: 16,
    flexWrap: "wrap",
    background: "linear-gradient(180deg, #fff 0%, #FAF8F5 100%)",
  },
  eyebrow: {
    margin: 0, fontSize: 11, fontWeight: 600, letterSpacing: "0.18em",
    textTransform: "uppercase", color: "#C7A65B",
  },
  title: {
    margin: "6px 0 0", fontSize: 24, fontWeight: 700,
    color: "#1F3556", letterSpacing: "-0.02em",
  },
  lead: {
    margin: "8px 0 0", fontSize: 13, color: "#6B7280", lineHeight: 1.55, maxWidth: 440,
    wordBreak: "keep-all",
  },
  primaryCta: {
    border: "none", borderRadius: 2, padding: "12px 18px",
    background: "#1F3556", color: "#fff",
    fontWeight: 700, fontSize: 13, cursor: "pointer", flexShrink: 0,
  },
  layout: {
    display: "grid",
    gridTemplateColumns: "minmax(260px, 340px) 1fr",
    gap: 0,
    minHeight: 420,
  },
  aside: {
    padding: 24,
    borderRight: "1px solid rgba(31,53,86,0.08)",
    background: "#fff",
    display: "flex",
    flexDirection: "column",
    alignItems: "stretch",
    minWidth: 0,
  },
  asideHead: {
    display: "flex", alignItems: "baseline", justifyContent: "space-between", marginBottom: 14,
  },
  sectionTitle: { margin: 0, fontSize: 14, fontWeight: 700, color: "#1F3556" },
  muted: { fontSize: 11, color: "#9CA3AF" },
  portraitFrame: {
    position: "relative",
    width: "100%",
    maxWidth: "100%",
    boxSizing: "border-box",
    borderRadius: 2,
    overflow: "hidden",
    aspectRatio: "3 / 4",
    marginBottom: 16,
    background: "linear-gradient(160deg, #1F3556 0%, #3D5A80 100%)",
  },
  portraitImg: { width: "100%", height: "100%", objectFit: "cover", display: "block" },
  portraitEmpty: {
    height: "100%", display: "flex", flexDirection: "column",
    alignItems: "center", justifyContent: "center", gap: 8, color: "rgba(255,255,255,0.65)",
  },
  details: {
    borderTop: "1px solid rgba(31,53,86,0.08)", paddingTop: 12, marginTop: 14,
  },
  summary: {
    cursor: "pointer", fontSize: 12, fontWeight: 600, color: "#6B7280", userSelect: "none",
  },
  urlHint: { fontSize: 11, color: "#9CA3AF", margin: "10px 0 8px", lineHeight: 1.5 },
  sourceTabs: { display: "flex", gap: 6, marginTop: 10 },
  sourceTabOn: {
    flex: 1, height: 36, border: "none", borderRadius: 2,
    background: "#1F3556", color: "#fff", fontWeight: 700, fontSize: 12, cursor: "pointer",
  },
  sourceTabOff: {
    flex: 1, height: 36, borderRadius: 2,
    background: "#fff", color: "#1F3556", fontWeight: 700, fontSize: 12, cursor: "pointer",
    border: "1.5px solid rgba(31,53,86,0.28)",
  },
  pasteZone: {
    minHeight: 96,
    marginBottom: 8,
    borderRadius: 2,
    border: "1.5px dashed rgba(31,53,86,0.35)",
    background: "#FAF8F5",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    color: "#6B7280",
    fontSize: 12,
    fontWeight: 600,
    outline: "none",
    overflow: "hidden",
  },
  clipPreview: {
    display: "block",
    maxWidth: "100%",
    maxHeight: 160,
    objectFit: "contain",
  },
  urlRow: { display: "flex", gap: 6, flexWrap: "wrap", alignItems: "stretch" },
  urlInput: {
    flex: 1, minWidth: 0, height: 38, borderRadius: 2,
    border: "1px solid #E5E7EB", padding: "0 10px", fontSize: 12,
  },
  urlBtn: {
    height: 38, padding: "0 12px", border: "none", borderRadius: 2,
    fontWeight: 700, fontSize: 12,
  },
  album: { padding: 24, background: "#ffffff" },
  albumHead: { marginBottom: 16 },
  quotaRow: {
    display: "flex",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 6,
    marginTop: 6,
    fontSize: 13,
    color: "#4B5563",
  },
  quotaItem: { lineHeight: 1.4 },
  quotaSep: { color: "#D1D5DB", userSelect: "none" },
  albumSub: { margin: "8px 0 0", fontSize: 13, color: "#6B7280", lineHeight: 1.5, wordBreak: "keep-all" },
  uploadBtn: {
    border: "none", borderRadius: 0, padding: "11px 16px",
    background: "#1F3556", color: "#fff", fontWeight: 700, fontSize: 13,
    boxSizing: "border-box",
  },
  banner: {
    marginTop: 12,
    display: "flex",
    alignItems: "flex-start",
    gap: 10,
    padding: "10px 0",
    borderRadius: 0,
    border: "none",
    borderTop: "1px solid",
    borderBottom: "1px solid",
    fontSize: 13,
    fontWeight: 600,
    lineHeight: 1.45,
  },
  bannerClose: {
    border: "none",
    background: "transparent",
    color: "inherit",
    fontSize: 18,
    lineHeight: 1,
    cursor: "pointer",
    padding: "0 2px",
    opacity: 0.7,
  },
  emptyAlbum: {
    border: "none", borderRadius: 0,
    borderTop: "1.5px dashed rgba(31,53,86,0.15)",
    borderBottom: "1.5px dashed rgba(31,53,86,0.15)",
    padding: "48px 24px", textAlign: "center", background: "transparent",
  },
  emptyTitle: { margin: 0, fontSize: 14, fontWeight: 600, color: "#304D73" },
  emptySub: { margin: "8px 0 0", fontSize: 12, color: "#9CA3AF", lineHeight: 1.6 },
  grid: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fill, minmax(148px, 1fr))",
    gap: 14,
  },
  card: { borderRadius: 0, overflow: "hidden", background: "#fff", border: "1px solid rgba(31,53,86,0.08)" },
  thumbBtn: {
    display: "block", width: "100%", padding: 0, border: "none",
    cursor: "pointer", background: "#EDE7D8", aspectRatio: "1", position: "relative",
  },
  thumbImg: { width: "100%", height: "100%", objectFit: "cover", display: "block" },
  selectedBadge: {
    position: "absolute", top: 8, right: 8,
    background: "#1F3556", color: "#fff",
    fontSize: 11, fontWeight: 800, padding: "5px 9px", borderRadius: 2,
    boxShadow: "0 2px 8px rgba(0,0,0,0.25)",
  },
  repBadge: {
    position: "absolute", top: 8, right: 8,
    background: "#C7A65B", color: "#fff",
    fontSize: 11, fontWeight: 800, padding: "5px 9px", borderRadius: 2,
  },
  restoredBadge: {
    position: "absolute", bottom: 8, left: 8,
    background: "rgba(255,255,255,0.92)", color: "#1F3556",
    fontSize: 10, fontWeight: 700, padding: "3px 7px", borderRadius: 2,
    border: "1px solid rgba(31,53,86,0.12)",
  },
  captionBox: {
    padding: "8px 10px 0",
    minHeight: 28,
  },
  captionText: {
    margin: 0, fontSize: 11, color: "#6B7280", lineHeight: 1.4,
    overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap",
  },
  captionInput: {
    width: "100%", boxSizing: "border-box", height: 32, borderRadius: 2,
    border: "1px solid #E5E7EB", padding: "0 8px", fontSize: 12,
  },
  cardActions: {
    display: "flex", flexDirection: "column", gap: 6,
    padding: 8, background: "#fff",
    borderTop: "1px solid rgba(31,53,86,0.08)",
  },
  actionRep: {
    width: "100%", border: "1.5px solid #1F3556", borderRadius: 2,
    background: "#fff", color: "#1F3556",
    padding: "9px 8px", fontSize: 12, fontWeight: 700, cursor: "pointer",
  },
  actionRepActive: {
    width: "100%", border: "1.5px solid #1F3556", borderRadius: 2,
    background: "#1F3556", color: "#fff",
    padding: "9px 8px", fontSize: 12, fontWeight: 700, cursor: "pointer",
  },
  actionEdit: {
    width: "100%", border: "1px solid #CBD5E1", borderRadius: 2,
    background: "#F8FAFC", color: "#334155",
    padding: "8px", fontSize: 12, fontWeight: 600, cursor: "pointer",
  },
  actionSave: {
    flex: 1, border: "none", borderRadius: 2,
    background: "#1F3556", color: "#fff",
    padding: "8px", fontSize: 12, fontWeight: 700, cursor: "pointer",
  },
  actionGhost: {
    flex: 1, border: "1px solid #E5E7EB", borderRadius: 2,
    background: "#fff", color: "#6B7280",
    padding: "8px", fontSize: 12, fontWeight: 600, cursor: "pointer",
  },
  actionRestore: {
    width: "100%", border: "none", borderRadius: 2,
    background: "#C7A65B", color: "#fff",
    padding: "9px 8px", fontSize: 12, fontWeight: 700, cursor: "pointer",
  },
  actionDelete: {
    width: "100%", border: "1px solid #FECACA", borderRadius: 2,
    background: "#FEF2F2", color: "#B91C1C",
    padding: "8px", fontSize: 12, fontWeight: 700, cursor: "pointer",
  },
  pager: {
    display: "flex",
    justifyContent: "center",
    alignItems: "center",
    gap: 6,
    flexWrap: "wrap",
    marginTop: 20,
  },
  pageBtn: {
    minWidth: 36,
    height: 36,
    border: "1px solid rgba(31,53,86,0.18)",
    background: "#fff",
    color: "#1F3556",
    borderRadius: 2,
    fontSize: 13,
    fontWeight: 700,
    cursor: "pointer",
  },
  pageBtnOn: {
    minWidth: 36,
    height: 36,
    border: "1px solid #1F3556",
    background: "#1F3556",
    color: "#fff",
    borderRadius: 2,
    fontSize: 13,
    fontWeight: 700,
    cursor: "pointer",
  },
  pageEllipsis: { color: "#9CA3AF", padding: "0 4px" },
};

