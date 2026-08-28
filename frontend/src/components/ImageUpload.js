import { useId, useRef, useState } from "react";
import { uploadRoomImage } from "../api/memorialRoomApi";
import { FileUploadHint } from "./UiFormHints";
import {
  armFocusRestoreAfterFileDialog,
  restoreAppFocus,
} from "../utils/restoreAppFocus";

const IMAGE_HINT = "jpg, png, webp, heic. 한 장씩 고른 뒤 등록합니다.(사이즈 : 최대 1080×1440, 8MB)";

function ImageUpload({ roomId, authentication, onSuccess, compact = false, submitFile }) {
  const [file, setFile] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [status, setStatus] = useState("");
  const [tone, setTone] = useState("info"); // info | ok | err
  const fileInputId = useId();
  const hintId = useId();
  const pickRef = useRef(null);
  const focusCleanupRef = useRef(null);

  const handleUpload = async (overrideFile) => {
    const target = overrideFile || file;
    if (!roomId) {
      setTone("err");
      setStatus("추모관 정보를 찾을 수 없습니다.");
      return;
    }
    if (!target) {
      setTone("err");
      setStatus("등록할 이미지를 선택해 주세요.");
      return;
    }
    const actorUserId = authentication?.actorUserId ?? authentication?.actor_user_id;
    if (!submitFile && !actorUserId) {
      setTone("err");
      setStatus("로그인이 필요합니다.");
      return;
    }

    try {
      setUploading(true);
      setTone("info");
      setStatus("등록 중…");
      if (submitFile) {
        await submitFile(target);
        setTone("ok");
        setStatus("사진이 등록되었습니다.");
      } else {
        const formData = new FormData();
        formData.append("image", target);
        const response = await uploadRoomImage(roomId, formData, authentication);
        const n = response.data?.scheduled_sms_change_count || 0;
        setTone("ok");
        setStatus(`사진이 등록되었습니다. 변경이력 ${n}건이 저장되었습니다.`);
      }
      setFile(null);
      if (onSuccess) await onSuccess();
      restoreAppFocus(pickRef.current);
    } catch (err) {
      console.error("이미지 업로드 오류:", err);
      const detail = err.response?.data?.detail || err.message || "이미지 업로드에 실패했습니다.";
      const msg =
        err.response?.status === 401
          ? "로그인이 만료되었습니다. 다시 로그인해 주세요."
          : (typeof detail === "string" ? detail : "이미지 업로드에 실패했습니다.");
      setTone("err");
      setStatus(msg);
      restoreAppFocus(pickRef.current);
    } finally {
      setUploading(false);
    }
  };

  const onPick = (e) => {
    if (focusCleanupRef.current) {
      try { focusCleanupRef.current(); } catch { /* ignore */ }
      focusCleanupRef.current = null;
    }
    restoreAppFocus(pickRef.current);
    const next = e.target.files?.[0] || null;
    setFile(next);
    setTone("info");
    setStatus(next ? next.name : "");
    // 같은 파일 재선택 가능하도록
    e.target.value = "";
  };

  const armFocus = () => {
    if (focusCleanupRef.current) {
      try { focusCleanupRef.current(); } catch { /* ignore */ }
    }
    focusCleanupRef.current = armFocusRestoreAfterFileDialog(pickRef.current);
  };

  if (compact) {
    return (
      <div
        className="photo-upload-compact"
        style={{
          display: "flex",
          flexDirection: "column",
          gap: 10,
          width: "100%",
          maxWidth: "100%",
          boxSizing: "border-box",
          padding: 12,
          borderRadius: 2,
          background: "#FAF8F5",
          border: "1px solid rgba(31,53,86,0.1)",
        }}
      >
        <label
          ref={pickRef}
          htmlFor={fileInputId}
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            minHeight: 48,
            borderRadius: 2,
            border: file ? "2px solid #1F3556" : "1.5px dashed rgba(31,53,86,0.35)",
            background: "#fff",
            cursor: uploading ? "wait" : "pointer",
            fontSize: 14,
            fontWeight: 600,
            color: "#1F3556",
            padding: "0 14px",
            textAlign: "center",
            wordBreak: "keep-all",
          }}
        >
          {uploading ? "등록 중…" : file ? (
            <span className="file-upload-name">선택됨 · {file.name}</span>
          ) : "사진 파일 선택"}
          <input
            id={fileInputId}
            className="visually-hidden"
            type="file"
            accept="image/*,.heic,.heif"
            disabled={uploading}
            aria-describedby={hintId}
            onClick={armFocus}
            onChange={onPick}
          />
        </label>
        <FileUploadHint id={hintId}>{IMAGE_HINT}</FileUploadHint>
        <button
          type="button"
          onClick={() => handleUpload()}
          disabled={uploading || !file}
          style={{
            minHeight: 48,
            width: "100%",
            border: "none",
            borderRadius: 2,
            background: file && !uploading ? "#1F3556" : "#D1D5DB",
            color: "#fff",
            fontWeight: 700,
            fontSize: 14,
            cursor: file && !uploading ? "pointer" : "not-allowed",
            boxShadow: file && !uploading ? "0 4px 12px rgba(31,53,86,0.22)" : "none",
          }}
        >
          {uploading ? "등록 중…" : "갤러리에 등록"}
        </button>
        {status ? (
          <p
            role="status"
            style={{
              margin: 0,
              fontSize: 12,
              color:
                tone === "ok" ? "#166534"
                : tone === "err" ? "#991B1B"
                : "#6B7280",
              wordBreak: "keep-all",
              lineHeight: 1.45,
            }}
          >
            {status}
          </p>
        ) : null}
      </div>
    );
  }

  return (
    <div className="upload-form">
      <label className="file-input" htmlFor={fileInputId} ref={pickRef}>
        <span>이미지 선택</span>
        <input
          id={fileInputId}
          className="visually-hidden"
          type="file"
          accept="image/*,.heic,.heif"
          disabled={uploading}
          aria-describedby={hintId}
          onClick={armFocus}
          onChange={onPick}
        />
      </label>
      <FileUploadHint id={hintId}>{IMAGE_HINT}</FileUploadHint>
      {file && <p className="status-text file-upload-name">선택한 파일: {file.name}</p>}
      <button
        className="secondary-button"
        type="button"
        onClick={() => handleUpload()}
        disabled={uploading || !file}
      >
        {uploading ? "등록 중..." : "사진 등록"}
      </button>
      {status ? (
        <p
          className="status-text"
          role="status"
          style={{
            color:
              tone === "ok" ? "#166534"
              : tone === "err" ? "#991B1B"
              : undefined,
          }}
        >
          {status}
        </p>
      ) : null}
    </div>
  );
}

export default ImageUpload;
