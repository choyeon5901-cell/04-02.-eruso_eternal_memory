import StableModalShell from "./StableModalShell";
import DeceasedMediaUploadPanel from "./DeceasedMediaUploadPanel";
import { HelpHint } from "./UiFormHints";

/**
 * 고인 영상·음성 업로드 팝업
 */
export default function DeceasedMediaUploadModal({ roomId, roomTitle = "", onClose }) {
  return (
    <StableModalShell onClose={onClose} maxWidth={640} fixedHeight zIndex={10000}>
      <div style={{
        display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 10,
        padding: "14px 16px 10px", flexShrink: 0, borderBottom: "1px solid #f1f5f9",
      }}>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <h2 style={{ margin: 0, fontSize: 17, fontWeight: 900, color: "#1f3556", lineHeight: 1.35 }}>
              고인 영상·음성 등록
            </h2>
            <HelpHint>
              추모관당 1개만 등록됩니다. 영상·음성은 파일로, URL은 링크 입력 또는 클립보드에서 가져올 수 있습니다.
              확인 + AI 심사 통과 시 자동 승인됩니다.
            </HelpHint>
          </div>
          {roomTitle ? (
            <p style={{ margin: "4px 0 0", fontSize: 12, color: "#9ca3af" }}>{roomTitle}</p>
          ) : null}
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="닫기"
          style={{
            width: 28, height: 28, border: "none", background: "transparent",
            color: "#9ca3af", fontSize: 18, cursor: "pointer", lineHeight: 1, flexShrink: 0,
            display: "inline-flex", alignItems: "center", justifyContent: "center",
          }}
        >
          ✕
        </button>
      </div>
      <div style={{
        padding: "12px 16px 16px", overflowY: "auto", flex: 1, minHeight: 0,
        WebkitOverflowScrolling: "touch",
      }}>
        <DeceasedMediaUploadPanel roomId={roomId} />
      </div>
    </StableModalShell>
  );
}
