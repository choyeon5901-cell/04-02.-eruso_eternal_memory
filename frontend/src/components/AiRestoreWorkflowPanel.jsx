/**
 * AI 복원 업무 파이프라인
 *
 * 순서:
 *  1) 사진복원 (옛사진/스크래치) — photo_restore
 *  2) 사진·배경·상황·음성멘트 등록
 *  3) AI 복원 → 이미지 생성
 *  4) AI 아바타 → 상황/멘트 → 아바타 영상
 */
import React, { useState } from "react";
import AlbumPhotoRestorePanel from "./AlbumPhotoRestorePanel";

const STEPS = [
  { id: 1, key: "denoise",  label: "사진복원",   hint: "옛사진·스크래치 복원" },
  { id: 2, key: "assets",   label: "자료등록",   hint: "사진·배경·상황·음성" },
  { id: 3, key: "image",    label: "이미지생성", hint: "AI 복원 이미지" },
  { id: 4, key: "avatar",   label: "아바타영상", hint: "상황·멘트로 영상" },
];

export default function AiRestoreWorkflowPanel({
  galleryPhotos = [],
  onRefresh,
  // step 2 inputs
  photos = [],
  photoPreviews = [],
  onPhotosChange,
  audio,
  onAudioChange,
  voiceSampleSeconds = 0,
  onVoiceSecondsChange,
  concept = "",
  onConceptChange,
  situation = "",
  onSituationChange,
  scriptText = "",
  onScriptChange,
  photoCount = 0,
  onPhotoCountChange,
  consent = false,
  onConsentChange,
  // generation
  working = false,
  message = "",
  result = null,
  onGenerateImage,
  onGoToAvatar,
  onGoToPhoto,
  FullBodyRender,
  RestorationAssetHistory,
  restorationAssets = [],
  currentUser,
  currentUserRole,
  fetchData,
}) {
  const [step, setStep] = useState(1);

  const photoOk = photos.length > 0 || Number(photoCount) > 0;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      {/* 업무 순서 */}
      <div style={{
        background: "rgba(44,62,80,0.05)",
        border: "1.5px solid rgba(44,62,80,0.12)",
        borderRadius: 2,
        padding: "14px 16px",
      }}>
        <strong style={{ display: "block", marginBottom: 10, color: "var(--navy,#2C3E50)", fontSize: 14 }}>
          AI 복원 업무 순서
        </strong>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
          {STEPS.map((s, i) => {
            const on = step === s.id;
            const done = step > s.id;
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => setStep(s.id)}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 8,
                  border: on ? "1.5px solid #C7A65B" : "1px solid #EAECEF",
                  background: on ? "rgba(199,166,91,0.14)" : done ? "rgba(22,163,74,0.08)" : "#fff",
                  borderRadius: 2,
                  padding: "8px 14px",
                  cursor: "pointer",
                  fontWeight: 700,
                  fontSize: 12,
                  color: on ? "#A8873A" : "#304D73",
                }}
              >
                <span style={{
                  width: 22, height: 22, borderRadius: "50%",
                  background: on ? "#C7A65B" : done ? "#16a34a" : "#E5E7EB",
                  color: on || done ? "#fff" : "#6B7280",
                  display: "inline-flex", alignItems: "center", justifyContent: "center",
                  fontSize: 11,
                }}>
                  {done ? "✓" : s.id}
                </span>
                <span>
                  {s.label}
                  {i < STEPS.length - 1 ? "" : ""}
                  <span style={{ display: "block", fontWeight: 500, color: "#888", fontSize: 10 }}>{s.hint}</span>
                </span>
              </button>
            );
          })}
        </div>
        <p style={{ margin: "10px 0 0", fontSize: 12, color: "#666", lineHeight: 1.6 }}>
          사진·음성·상황설명을 넣으면 분석해 <strong>복원 사진 + 배경 + 음성</strong>이 나타나도록 구성합니다.
          이후 아바타 단계에서 영상으로 이어집니다.
        </p>
      </div>

      {/* STEP 1 — 사진복원 */}
      {step === 1 && (
        <section>
          <div style={sectionHead}>
            <h3 style={h3}>1. 사진복원 (옛사진·스크래치)</h3>
            <button type="button" onClick={() => setStep(2)} style={nextBtn}>다음: 자료등록 →</button>
          </div>
          <p style={hint}>
            손상·흑백·흐린 사진을 먼저 복원한 뒤, 복원본을 대표사진에 저장하세요. 다음 단계에서 그 사진을 사용합니다.
          </p>
          <AlbumPhotoRestorePanel photos={galleryPhotos} onRefresh={onRefresh} />
          <div style={{ display: "flex", gap: 8, marginTop: 12 }}>
            <button type="button" onClick={onGoToPhoto} style={ghostBtn}>대표사진에서 확인</button>
            <button type="button" onClick={() => setStep(2)} style={primaryBtn}>복원 완료 → 자료등록</button>
          </div>
        </section>
      )}

      {/* STEP 2 — 자료 등록 */}
      {step === 2 && (
        <article className="feature-panel restoration-panel">
          <div style={sectionHead}>
            <h3 style={h3}>2. 사진 / 배경 / 상황 / 음성멘트 등록</h3>
            <button type="button" onClick={() => setStep(3)} style={nextBtn}>다음: 이미지 생성 →</button>
          </div>

          <div className="asset-upload-grid">
            <label className="file-input">
              <span>
                고인 사진 선택
                {photos.length > 0 && (
                  <strong style={badge}>{photos.length}장</strong>
                )}
              </span>
              <input
                type="file"
                accept="image/*"
                multiple
                onChange={(e) => {
                  const files = Array.from(e.target.files || []);
                  onPhotosChange?.(files);
                  onPhotoCountChange?.(files.length);
                }}
              />
            </label>
            <label className="file-input">
              <span>
                음성 파일 (참고용)
                {audio && <strong style={{ ...badge, background: "var(--navy,#2C3E50)" }}>1개</strong>}
              </span>
              <input
                type="file"
                accept="audio/*"
                onChange={(e) => {
                  const file = e.target.files?.[0] || null;
                  onAudioChange?.(file);
                  if (file) {
                    const url = URL.createObjectURL(file);
                    const a = new Audio(url);
                    a.addEventListener("loadedmetadata", () => {
                      const secs = Math.floor(a.duration);
                      onVoiceSecondsChange?.(isFinite(secs) ? Math.max(1, secs) : 1);
                      URL.revokeObjectURL(url);
                    });
                    a.addEventListener("error", () => {
                      onVoiceSecondsChange?.(1);
                      URL.revokeObjectURL(url);
                    });
                  } else {
                    onVoiceSecondsChange?.(0);
                  }
                }}
              />
            </label>
          </div>

          {(photos.length > 0 || audio) && (
            <div className="asset-preview-panel" style={{ marginTop: 12 }}>
              {photos.length > 0 && (
                <div className="asset-thumb-grid">
                  {photos.map((photo, index) => (
                    <figure key={`${photo.name}-${index}`}>
                      <img src={photoPreviews[index]} alt={photo.name} />
                      <figcaption>{photo.name}</figcaption>
                    </figure>
                  ))}
                </div>
              )}
              {audio && (
                <div style={{
                  display: "flex", alignItems: "center", gap: 10,
                  background: "rgba(44,62,80,0.06)", borderRadius: 2, padding: "10px 14px", marginTop: 8,
                }}>
                  <span style={{ fontSize: 20 }}>🎙️</span>
                  <div>
                    <strong style={{ display: "block", fontSize: 13 }}>{audio.name}</strong>
                    {Number(voiceSampleSeconds) > 0 && (
                      <span style={{ fontSize: 12, color: "#C7A65B", fontWeight: 700 }}>{voiceSampleSeconds}초</span>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}

          <label style={{ display: "block", marginTop: 14 }}>
            <span className="field-label">성격·말투·추억 (분석용)</span>
            <textarea
              value={concept}
              onChange={(e) => onConceptChange?.(e.target.value)}
              placeholder="예: 손주에게 존댓말로 다정하셨고, 바닷가 가족 여행을 좋아하셨습니다."
              rows={3}
              style={textarea}
            />
          </label>
          <label style={{ display: "block", marginTop: 10 }}>
            <span className="field-label">상황 설명</span>
            <textarea
              value={situation}
              onChange={(e) => onSituationChange?.(e.target.value)}
              placeholder="예: 정원에서 가족에게 안부를 전하는 따뜻한 오후"
              rows={2}
              style={textarea}
            />
          </label>
          <label style={{ display: "block", marginTop: 10 }}>
            <span className="field-label">음성 멘트 (이미지 이후 아바타에서 사용)</span>
            <textarea
              value={scriptText}
              onChange={(e) => onScriptChange?.(e.target.value)}
              placeholder="영상에 넣을 말을 입력하세요. 비우면 성격·상황을 분석해 생성합니다."
              rows={2}
              style={textarea}
            />
          </label>

          <div style={{ display: "flex", gap: 8, marginTop: 14, flexWrap: "wrap" }}>
            <button type="button" onClick={() => setStep(1)} style={ghostBtn}>← 사진복원</button>
            <button
              type="button"
              onClick={() => setStep(3)}
              disabled={!photoOk}
              style={{ ...primaryBtn, opacity: photoOk ? 1 : 0.5 }}
            >
              자료등록 완료 → 이미지 생성
            </button>
          </div>
        </article>
      )}

      {/* STEP 3 — AI 복원 이미지 생성 */}
      {step === 3 && (
        <article className="feature-panel restoration-panel">
          <div style={sectionHead}>
            <h3 style={h3}>3. AI 복원 → 이미지 생성</h3>
          </div>
          <p style={hint}>
            등록한 사진·상황·멘트를 분석해 복원 이미지(배경 포함)를 생성합니다.
          </p>

          <label
            className="consent-row"
            style={{
              display: "flex", gap: 10, alignItems: "flex-start",
              margin: "12px 0", padding: "12px 14px", borderRadius: 2, cursor: "pointer",
              border: consent ? "1.5px solid var(--gold,#C9A961)" : "1.5px solid #e53e3e",
              background: consent ? "rgba(201,169,97,0.08)" : "rgba(229,62,62,0.05)",
            }}
          >
            <input
              type="checkbox"
              checked={consent}
              onChange={(e) => onConsentChange?.(e.target.checked)}
              style={{ width: 18, height: 18, marginTop: 2 }}
            />
            <span style={{ fontSize: 13, lineHeight: 1.55 }}>
              <strong style={{ display: "block", marginBottom: 2, color: consent ? "#A8873A" : "#e53e3e" }}>
                {consent ? "동의 완료" : "유가족 동의 필요"}
              </strong>
              유가족 동의, AI 생성 표시, 가족 검수 절차를 확인했습니다.
            </span>
          </label>

          {FullBodyRender && result && <FullBodyRender data={result} />}

          <button
            className="primary-button"
            type="button"
            onClick={onGenerateImage}
            disabled={working || !consent || !photoOk}
            style={{
              width: "100%", minHeight: 48, marginTop: 8,
              opacity: working || !consent || !photoOk ? 0.55 : 1,
              cursor: working || !consent || !photoOk ? "not-allowed" : "pointer",
            }}
          >
            {working ? "이미지 생성 중…" : "✨ AI 복원 이미지 생성"}
          </button>

          {message && (
            <p className="status-text" style={{ marginTop: 10, fontSize: 13 }}>{message}</p>
          )}

          {RestorationAssetHistory && (
            <div style={{ marginTop: 16 }}>
              <RestorationAssetHistory
                assets={restorationAssets}
                currentUser={currentUser}
                currentUserRole={currentUserRole}
                onRefresh={fetchData}
              />
            </div>
          )}

          <div style={{ display: "flex", gap: 8, marginTop: 14, flexWrap: "wrap" }}>
            <button type="button" onClick={() => setStep(2)} style={ghostBtn}>← 자료등록</button>
            <button type="button" onClick={() => setStep(4)} style={primaryBtn}>
              이미지 완료 → 아바타 영상
            </button>
          </div>
        </article>
      )}

      {/* STEP 4 — 아바타 */}
      {step === 4 && (
        <article className="feature-panel">
          <div style={sectionHead}>
            <h3 style={h3}>4. AI 아바타 → 영상 생성</h3>
          </div>
          <p style={hint}>
            생성된 이미지와 상황설명·음성멘트를 바탕으로 립싱크 아바타 영상을 만듭니다.
            아바타 탭에서 장면·바람감·멘트를 확정한 뒤 영상을 생성하세요.
          </p>
          <ul style={{ margin: "0 0 14px 18px", fontSize: 13, color: "#555", lineHeight: 1.7 }}>
            <li>상황설명 / 음성멘트 최종 확인</li>
            <li>장면(산·바다·실내) 및 바람감 설정</li>
            <li>추모 아바타 영상 생성</li>
          </ul>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <button type="button" onClick={() => setStep(3)} style={ghostBtn}>← 이미지 생성</button>
            <button type="button" onClick={onGoToAvatar} style={primaryBtn}>
              🤖 추모 아바타 탭으로 이동
            </button>
          </div>
        </article>
      )}
    </div>
  );
}

const sectionHead = {
  display: "flex",
  alignItems: "center",
  justifyContent: "space-between",
  gap: 12,
  flexWrap: "wrap",
  marginBottom: 8,
};
const h3 = { margin: 0, fontSize: 16, color: "#1F3556" };
const hint = { fontSize: 13, color: "#666", lineHeight: 1.6, margin: "0 0 12px" };
const primaryBtn = {
  border: "none",
  borderRadius: 2,
  minHeight: 42,
  padding: "0 16px",
  background: "#C7A65B",
  color: "#fff",
  fontWeight: 700,
  fontSize: 13,
  cursor: "pointer",
};
const nextBtn = { ...primaryBtn, borderRadius: 2, minHeight: 34, fontSize: 12 };
const ghostBtn = {
  border: "1.5px solid rgba(44,62,80,0.25)",
  borderRadius: 2,
  minHeight: 42,
  padding: "0 14px",
  background: "transparent",
  color: "#2C3E50",
  fontWeight: 700,
  fontSize: 13,
  cursor: "pointer",
};
const badge = {
  marginLeft: 6, fontSize: 11, fontWeight: 700,
  background: "var(--gold,#C9A961)", color: "#fff",
  borderRadius: 2, padding: "1px 7px",
};
const textarea = {
  width: "100%",
  marginTop: 6,
  borderRadius: 2,
  border: "1px solid #E5E7EB",
  padding: 10,
  fontSize: 13,
  fontFamily: "inherit",
  boxSizing: "border-box",
};
