/**
 * StyleSelector.jsx — AI 추모 콘텐츠 스타일 선택 화면
 *
 * 사용법:
 *   import StyleSelector from "@/ui_kits/memoria/StyleSelector";
 *
 *   <StyleSelector
 *     uploadedImageSrc="/path/to/photo.jpg"   // 업로드된 원본 사진 URL (4개 카드 공유)
 *     initialStyle="misty-veil"               // 초기 선택 스타일 ID (선택사항)
 *     onStyleChange={(id) => console.log(id)} // 스타일 변경 콜백
 *     onPrev={() => navigate(-1)}             // [이전] 버튼
 *     onGenerate={(id) => startGenerate(id)}  // [AI 생성 →] 버튼
 *   />
 *
 * Props:
 *   uploadedImageSrc : string | null  — 업로드된 원본 사진 URL
 *   initialStyle     : string         — 초기 선택 ID (기본: 'misty-veil')
 *   onStyleChange    : (id) => void
 *   onPrev           : () => void
 *   onGenerate       : (id) => void
 */

import { useState, useCallback, useRef } from "react";

/* ─────────────────────────────────────────────
   1. 스타일 데이터
   새 스타일 추가 = 여기에 객체 하나만 추가
   ───────────────────────────────────────────── */
const STYLES = [
  {
    id: "misty-veil",
    label: "A",
    name: "안개 베일",
    description: "청회색 안개 속에서 인물이 은은하게 떠오르는 무드",
    tags: ["몽환", "부드러움"],
    // 사진 필터 (CSS filter)
    photoFilter: "grayscale(0.9) contrast(1.05) brightness(1.02)",
    // 사진 위 오버레이 레이어
    photoOverlay: [
      "radial-gradient(ellipse 80% 40% at 30% 15%, rgba(230,236,245,0.30) 0%, transparent 65%)",
      "radial-gradient(ellipse 100% 70% at 60% 55%, rgba(155,175,195,0.35) 0%, transparent 70%)",
      "radial-gradient(ellipse 80% 45% at 50% 95%, rgba(50,65,85,0.40) 0%, transparent 72%)",
    ].join(", "),
    // 마스크 — 인물 뜨오르는 효과
    photoMask:
      "radial-gradient(ellipse 65% 75% at 50% 45%, #000 28%, rgba(0,0,0,0.85) 56%, rgba(0,0,0,0.25) 82%, transparent 100%)",
    // 카드 배경색
    cardBg: "#0F1A2E",
    // 텍스트 색상 (어두운 카드 = 밝은 텍스트)
    nameColor: "#F5EFE6",
    descColor: "#8896AE",
    tagColor: "#C7A65B",
    tagBorder: "rgba(199,166,91,0.4)",
  },
  {
    id: "ink-wash",
    label: "B",
    name: "수묵 번짐",
    description: "동양적 먹번짐 텍스처로 한국적 정서를 담은 격조",
    tags: ["수묵", "한국적"],
    photoFilter: "grayscale(1) contrast(1.15) brightness(0.95) sepia(0.06)",
    photoOverlay: [
      "radial-gradient(ellipse 40% 30% at 25% 30%, rgba(35,50,75,0.55) 0%, transparent 62%)",
      "radial-gradient(ellipse 50% 45% at 70% 28%, rgba(60,75,100,0.45) 0%, transparent 66%)",
      "radial-gradient(ellipse 70% 55% at 50% 78%, rgba(20,30,50,0.70) 0%, transparent 72%)",
      // 수묵 번짐 — 하단으로 잉크가 스미는 효과
      "linear-gradient(180deg, transparent 40%, rgba(8,12,24,0.85) 100%)",
    ].join(", "),
    photoMask:
      "radial-gradient(ellipse 60% 70% at 50% 42%, #000 24%, rgba(0,0,0,0.9) 52%, rgba(0,0,0,0.3) 80%, transparent 100%)",
    cardBg: "#0F1A2E",
    nameColor: "#F5EFE6",
    descColor: "#8896AE",
    tagColor: "#C7A65B",
    tagBorder: "rgba(199,166,91,0.4)",
  },
  {
    id: "aurora-silk",
    label: "C",
    name: "오로라 실크",
    description: "청보라 그라디언트가 흐르는 실크같은 우아함",
    tags: ["우아함", "현대적"],
    photoFilter: "grayscale(0.55) contrast(1.03) brightness(1.06) hue-rotate(-12deg)",
    photoOverlay: [
      // 청보라 실크 오버레이
      "linear-gradient(160deg, rgba(48,77,115,0.38) 0%, rgba(166,142,199,0.30) 55%, rgba(48,77,115,0.28) 100%)",
      "radial-gradient(ellipse 60% 40% at 30% 18%, rgba(200,215,235,0.22) 0%, transparent 68%)",
      "radial-gradient(ellipse 70% 55% at 68% 82%, rgba(45,55,82,0.55) 0%, transparent 72%)",
    ].join(", "),
    photoMask:
      "radial-gradient(ellipse 63% 72% at 50% 42%, #000 28%, rgba(0,0,0,0.85) 56%, rgba(0,0,0,0.28) 82%, transparent 100%)",
    cardBg: "#0F1A2E",
    nameColor: "#F5EFE6",
    descColor: "#B8C5D6",
    tagColor: "#C7A65B",
    tagBorder: "rgba(199,166,91,0.4)",
  },
  {
    id: "morning-mist",
    label: "D",
    name: "아침 안개",
    description: "첨부해주신 참고 이미지를 재현한 아침 안개 무드",
    tags: ["참고 이미지 재현"],
    // 밝은 배경 카드 — 다른 톤
    photoFilter: "grayscale(1) contrast(1.18) brightness(1.05)",
    photoOverlay: [
      "radial-gradient(ellipse 40% 25% at 25% 18%, rgba(255,255,255,0.9) 0%, transparent 70%)",
      "radial-gradient(ellipse 50% 35% at 75% 14%, rgba(255,255,255,0.65) 0%, transparent 66%)",
      "radial-gradient(ellipse 60% 42% at 60% 92%, rgba(70,90,115,0.45) 0%, transparent 72%)",
    ].join(", "),
    photoMask:
      "radial-gradient(ellipse 60% 68% at 50% 45%, #000 22%, rgba(0,0,0,0.9) 48%, rgba(0,0,0,0.3) 76%, transparent 100%)",
    // 밝은 카드
    cardBg: "#EAE1CF",
    nameColor: "#0F1A2E",
    descColor: "#3D5070",
    tagColor: "#8B6D3F",
    tagBorder: "rgba(139,109,63,0.4)",
    // 사진 배경도 밝게
    photoBg: "linear-gradient(180deg, #E8EDF2 0%, #D5DCE4 50%, #A8B4C2 100%)",
  },
];

/* ─────────────────────────────────────────────
   2. Stepper 컴포넌트
   ───────────────────────────────────────────── */
const STEPS = ["사진 업로드", "문구 작성", "스타일 선택", "생성 완료"];
const CURRENT_STEP = 2; // 0-indexed

function Stepper() {
  return (
    <div style={{
      display: "flex", alignItems: "center", gap: 0,
      marginBottom: 48,
    }}>
      {STEPS.map((label, idx) => {
        const done = idx < CURRENT_STEP;
        const active = idx === CURRENT_STEP;
        return (
          <div key={label} style={{ display: "flex", alignItems: "center", flex: 1 }}>
            {/* 원형 인디케이터 */}
            <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 6 }}>
              <div style={{
                width: 36, height: 36, borderRadius: "50%",
                display: "flex", alignItems: "center", justifyContent: "center",
                background: done ? "#C7A65B"
                  : active ? "transparent" : "transparent",
                border: active
                  ? "2px solid #C7A65B"
                  : done ? "2px solid #C7A65B"
                  : "2px solid rgba(136,150,174,0.4)",
                boxShadow: active ? "0 0 0 4px rgba(199,166,91,0.18)" : "none",
                transition: "all 0.3s",
                flexShrink: 0,
              }}>
                {done
                  ? <span style={{ color: "#0F1A2E", fontSize: 14, fontWeight: 700 }}>✓</span>
                  : <span style={{
                      width: 8, height: 8, borderRadius: "50%",
                      background: active ? "#C7A65B" : "rgba(136,150,174,0.3)",
                      display: "block",
                    }} />
                }
              </div>
              <span style={{
                fontSize: 11, fontWeight: active ? 600 : 400,
                color: active ? "#C7A65B" : done ? "rgba(199,166,91,0.7)" : "rgba(136,150,174,0.5)",
                letterSpacing: "0.04em",
                whiteSpace: "nowrap",
                fontFamily: "var(--eruso-font-sans,'Pretendard',sans-serif)",
              }}>{label}</span>
            </div>
            {/* 연결선 */}
            {idx < STEPS.length - 1 && (
              <div style={{
                flex: 1, height: 1, margin: "0 8px", marginBottom: 22,
                background: idx < CURRENT_STEP
                  ? "linear-gradient(90deg, #C7A65B, rgba(199,166,91,0.4))"
                  : "rgba(136,150,174,0.2)",
                transition: "background 0.3s",
              }} />
            )}
          </div>
        );
      })}
    </div>
  );
}

/* ─────────────────────────────────────────────
   3. 보케 입자 배경 (SVG + CSS animation)
   ───────────────────────────────────────────── */
const BOKEH_PARTICLES = Array.from({ length: 18 }, (_, i) => ({
  id: i,
  x: 5 + Math.sin(i * 2.3) * 45 + 45,   // 5~95
  y: 2 + Math.cos(i * 1.7) * 30 + 28,   // 2~58 (상단 집중)
  r: 1.5 + (i % 5) * 0.8,
  opacity: 0.12 + (i % 4) * 0.06,
  delay: (i * 0.4) % 3,
}));

function BokehBackground() {
  return (
    <div style={{
      position: "absolute", inset: 0, pointerEvents: "none", overflow: "hidden",
    }}>
      <svg width="100%" height="100%" style={{ position: "absolute", inset: 0 }}>
        {BOKEH_PARTICLES.map(p => (
          <circle
            key={p.id}
            cx={`${p.x}%`}
            cy={`${p.y}%`}
            r={p.r * 6}
            fill={`rgba(199,166,91,${p.opacity})`}
            style={{
              animation: `bokehFloat ${3 + p.delay}s ease-in-out ${p.delay}s infinite alternate`,
            }}
          />
        ))}
      </svg>
      <style>{`
        @keyframes bokehFloat {
          from { transform: translateY(0px) scale(1); opacity: 1; }
          to   { transform: translateY(-12px) scale(1.08); opacity: 0.6; }
        }
      `}</style>
    </div>
  );
}

/* ─────────────────────────────────────────────
   4. 개별 스타일 카드
   ───────────────────────────────────────────── */
function StyleCard({ style, imageSrc, selected, onSelect }) {
  const [hovered, setHovered] = useState(false);

  const isSelected = selected;
  const isLight = style.cardBg.startsWith("#E") || style.cardBg.startsWith("#F");

  return (
    <div
      onClick={() => onSelect(style.id)}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      style={{
        cursor: "pointer",
        borderRadius: 2,
        overflow: "hidden",
        background: style.cardBg,
        border: isSelected
          ? "2px solid #C7A65B"
          : "2px solid rgba(255,255,255,0.06)",
        boxShadow: isSelected
          ? "0 0 0 4px rgba(199,166,91,0.22), 0 24px 60px rgba(0,0,0,0.6)"
          : hovered
          ? "0 0 0 1px rgba(199,166,91,0.18), 0 20px 48px rgba(0,0,0,0.5)"
          : "0 8px 32px rgba(0,0,0,0.4)",
        transform: hovered || isSelected ? "translateY(-4px)" : "translateY(0px)",
        transition: "all 260ms cubic-bezier(0.32,0.72,0,1)",
        flex: "1 1 0",
        minWidth: 0,
        display: "flex",
        flexDirection: "column",
        userSelect: "none",
      }}
    >
      {/* ── 사진 영역 (65%) ── */}
      <div style={{
        position: "relative",
        height: 320,
        background: style.photoBg ||
          "linear-gradient(180deg, #1A2438 0%, #0F1729 100%)",
        overflow: "hidden",
        flexShrink: 0,
        borderRadius: "18px 18px 0 0",
      }}>
        {/* 배경 안개/텍스처 오버레이 */}
        <div style={{
          position: "absolute", inset: 0,
          background: style.photoOverlay,
          pointerEvents: "none",
          zIndex: 1,
        }} />

        {/* 인물 사진 (or 故 플레이스홀더) */}
        {imageSrc ? (
          <div style={{
            position: "absolute",
            bottom: 0, left: "10%",
            width: "80%", height: "92%",
            backgroundImage: `url(${imageSrc})`,
            backgroundSize: "cover",
            backgroundPosition: "center 18%",
            filter: style.photoFilter,
            WebkitMaskImage: style.photoMask,
            maskImage: style.photoMask,
            zIndex: 2,
          }} />
        ) : (
          /* 사진 없을 때 플레이스홀더 */
          <div style={{
            position: "absolute", inset: 0, zIndex: 2,
            display: "flex", alignItems: "center", justifyContent: "center",
            flexDirection: "column", gap: 10,
          }}>
            <div style={{
              width: 56, height: 56, borderRadius: "50%",
              border: `1.5px solid ${isLight ? "rgba(15,26,46,0.2)" : "rgba(199,166,91,0.3)"}`,
              display: "flex", alignItems: "center", justifyContent: "center",
            }}>
              <span style={{
                fontSize: 22,
                fontFamily: "'Noto Serif KR',serif",
                color: isLight ? "rgba(15,26,46,0.35)" : "rgba(245,239,230,0.3)",
              }}>故</span>
            </div>
            <span style={{
              fontSize: 11, letterSpacing: "0.14em",
              color: isLight ? "rgba(15,26,46,0.35)" : "rgba(136,150,174,0.5)",
              fontFamily: "var(--eruso-font-sans,'Pretendard',sans-serif)",
            }}>사진을 업로드하면 미리보기가 표시됩니다</span>
          </div>
        )}

        {/* 선택 체크 뱃지 */}
        {isSelected && (
          <div style={{
            position: "absolute", top: 12, right: 12, zIndex: 10,
            width: 28, height: 28, borderRadius: "50%",
            background: "#C7A65B",
            display: "flex", alignItems: "center", justifyContent: "center",
            boxShadow: "0 2px 10px rgba(0,0,0,0.4)",
          }}>
            <span style={{ color: "#0F1A2E", fontSize: 13, fontWeight: 800, lineHeight: 1 }}>✓</span>
          </div>
        )}

        {/* Hover 시 골드 글로우 림 */}
        {hovered && !isSelected && (
          <div style={{
            position: "absolute", inset: 0, zIndex: 9, pointerEvents: "none",
            borderRadius: "18px 18px 0 0",
            boxShadow: "inset 0 0 0 1px rgba(199,166,91,0.3)",
          }} />
        )}
      </div>

      {/* ── 텍스트 영역 (35%) ── */}
      <div style={{
        padding: "18px 20px 20px",
        display: "flex", flexDirection: "column", alignItems: "center",
        gap: 8, flex: 1,
        textAlign: "center",
      }}>
        {/* STYLE · A/B/C/D */}
        <div style={{
          fontSize: 12, fontWeight: 500, letterSpacing: "0.18em",
          textTransform: "uppercase",
          color: "#C7A65B",
          fontFamily: "var(--eruso-font-sans,'Pretendard',sans-serif)",
        }}>
          STYLE · {style.label}
        </div>

        {/* 스타일 이름 */}
        <div style={{
          fontSize: 22, fontWeight: 500,
          color: isSelected ? "#C7A65B" : style.nameColor,
          fontFamily: "'Noto Serif KR','Nanum Myeongjo',serif",
          letterSpacing: "-0.015em",
          lineHeight: 1.3,
          transition: "color 200ms ease",
        }}>
          {isSelected && <span style={{ marginRight: 4 }}>✓</span>}
          {style.name}
        </div>

        {/* 구분선 */}
        <div style={{
          width: 32, height: 1,
          background: isLight
            ? "rgba(15,26,46,0.18)"
            : "rgba(199,166,91,0.3)",
          flexShrink: 0,
        }} />

        {/* 설명 */}
        <p style={{
          margin: 0, fontSize: 13, lineHeight: 1.65,
          color: style.descColor,
          fontFamily: "var(--eruso-font-sans,'Pretendard',sans-serif)",
          flex: 1,
        }}>
          {style.description}
        </p>

        {/* 태그 칩 */}
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap", justifyContent: "center" }}>
          {style.tags.map(tag => (
            <span key={tag} style={{
              padding: "6px 14px",
              borderRadius: 2,
              border: `1px solid ${style.tagBorder}`,
              color: style.tagColor,
              fontSize: 12,
              fontFamily: "var(--eruso-font-sans,'Pretendard',sans-serif)",
              letterSpacing: "0.04em",
              background: "transparent",
            }}>{tag}</span>
          ))}
        </div>
      </div>
    </div>
  );
}

/* ─────────────────────────────────────────────
   5. 메인 컴포넌트
   ───────────────────────────────────────────── */
export default function StyleSelector({
  uploadedImageSrc = null,
  initialStyle = "misty-veil",
  onStyleChange,
  onPrev,
  onGenerate,
}) {
  const [selected, setSelected] = useState(initialStyle);
  const fileInputRef = useRef(null);
  const [previewSrc, setPreviewSrc] = useState(uploadedImageSrc);

  const handleSelect = useCallback((id) => {
    setSelected(id);
    onStyleChange?.(id);
  }, [onStyleChange]);

  const handleGenerate = useCallback(() => {
    onGenerate?.(selected);
  }, [onGenerate, selected]);

  /* 이미지 업로드 핸들러 (이 화면 자체에서도 교체 가능) */
  const handleFileChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const url = URL.createObjectURL(file);
    setPreviewSrc(url);
  };

  const selectedStyle = STYLES.find(s => s.id === selected) || STYLES[0];

  return (
    <div style={{
      position: "relative",
      minHeight: "100vh",
      background: "linear-gradient(180deg, #0A1428 0%, #0F1A2E 60%, #0A1428 100%)",
      padding: "48px 40px 80px",
      boxSizing: "border-box",
      fontFamily: "var(--eruso-font-sans,'Pretendard',sans-serif)",
      overflow: "hidden",
    }}>
      {/* 보케 배경 */}
      <BokehBackground />

      <div style={{ position: "relative", zIndex: 1, maxWidth: 1360, margin: "0 auto" }}>

        {/* ── 상단: 제목 + 버튼 ── */}
        <div style={{
          display: "flex", justifyContent: "space-between",
          alignItems: "flex-start", marginBottom: 8,
        }}>
          <div>
            <p style={{
              margin: "0 0 6px",
              fontSize: 11, fontWeight: 500, letterSpacing: "0.24em",
              textTransform: "uppercase", color: "#C7A65B",
            }}>AI MEMORIAL CONTENT</p>
            <h1 style={{
              margin: "0 0 8px",
              fontFamily: "'Noto Serif KR','Nanum Myeongjo',serif",
              fontSize: "clamp(26px,3vw,34px)", fontWeight: 700,
              color: "#F5EFE6", letterSpacing: "-0.022em", lineHeight: 1.2,
            }}>스타일 선택</h1>
            <p style={{
              margin: 0, fontSize: 14, color: "#8896AE", lineHeight: 1.6,
            }}>고인의 모습에 어울리는 무드를 선택해주세요</p>
          </div>

          {/* 이전 / AI 생성 버튼 */}
          <div style={{ display: "flex", gap: 10, alignItems: "center", paddingTop: 8 }}>
            <button
              type="button"
              onClick={onPrev}
              style={{
                padding: "11px 22px",
                borderRadius: 2, border: "1px solid rgba(136,150,174,0.3)",
                background: "transparent", color: "#8896AE",
                fontSize: 14, fontFamily: "inherit", cursor: "pointer",
                transition: "all 180ms ease",
              }}
              onMouseEnter={e => {
                e.currentTarget.style.borderColor = "rgba(199,166,91,0.4)";
                e.currentTarget.style.color = "#C7A65B";
              }}
              onMouseLeave={e => {
                e.currentTarget.style.borderColor = "rgba(136,150,174,0.3)";
                e.currentTarget.style.color = "#8896AE";
              }}
            >
              이전
            </button>
            <button
              type="button"
              onClick={handleGenerate}
              style={{
                padding: "11px 26px",
                borderRadius: 2, border: "none",
                background: "linear-gradient(135deg, #C7A65B 0%, #A8883A 100%)",
                color: "#0F1A2E",
                fontSize: 14, fontWeight: 700, fontFamily: "inherit",
                cursor: "pointer", letterSpacing: "-0.01em",
                boxShadow: "0 4px 18px rgba(199,166,91,0.35)",
                display: "flex", alignItems: "center", gap: 7,
                transition: "all 180ms ease",
              }}
              onMouseEnter={e => {
                e.currentTarget.style.boxShadow = "0 6px 24px rgba(199,166,91,0.5)";
                e.currentTarget.style.transform = "translateY(-1px)";
              }}
              onMouseLeave={e => {
                e.currentTarget.style.boxShadow = "0 4px 18px rgba(199,166,91,0.35)";
                e.currentTarget.style.transform = "translateY(0)";
              }}
            >
              AI 생성
              <span style={{ fontSize: 16 }}>→</span>
            </button>
          </div>
        </div>

        {/* ── Stepper ── */}
        <Stepper />

        {/* ── 선택된 스타일 안내 ── */}
        <div style={{
          marginBottom: 28,
          display: "flex", alignItems: "center", gap: 12,
        }}>
          <div style={{
            width: 4, height: 18, borderRadius: 2,
            background: "#C7A65B",
          }} />
          <span style={{
            fontSize: 13, color: "rgba(199,166,91,0.85)",
            letterSpacing: "0.02em",
          }}>
            현재 선택: <strong style={{ color: "#C7A65B" }}>{selectedStyle.name}</strong>
          </span>
          {/* 사진 교체 버튼 */}
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            style={{
              marginLeft: "auto",
              padding: "7px 16px",
              borderRadius: 2,
              border: "1px dashed rgba(199,166,91,0.35)",
              background: "transparent",
              color: "rgba(199,166,91,0.7)",
              fontSize: 12, fontFamily: "inherit", cursor: "pointer",
              letterSpacing: "0.04em",
              transition: "all 180ms ease",
            }}
            onMouseEnter={e => {
              e.currentTarget.style.borderColor = "#C7A65B";
              e.currentTarget.style.color = "#C7A65B";
            }}
            onMouseLeave={e => {
              e.currentTarget.style.borderColor = "rgba(199,166,91,0.35)";
              e.currentTarget.style.color = "rgba(199,166,91,0.7)";
            }}
          >
            + 사진 교체
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            style={{ display: "none" }}
            onChange={handleFileChange}
          />
        </div>

        {/* ── 4개 카드 그리드 ── */}
        <div style={{
          display: "grid",
          gridTemplateColumns: "repeat(4, 1fr)",
          gap: 24,
        }}>
          {STYLES.map(style => (
            <StyleCard
              key={style.id}
              style={style}
              imageSrc={previewSrc}
              selected={selected === style.id}
              onSelect={handleSelect}
            />
          ))}
        </div>

        {/* ── 하단 CTA 반복 ── */}
        <div style={{
          marginTop: 40,
          display: "flex", justifyContent: "center", gap: 14,
        }}>
          <button
            type="button"
            onClick={handleGenerate}
            style={{
              padding: "14px 40px",
              borderRadius: 2, border: "none",
              background: "linear-gradient(135deg, #C7A65B 0%, #A8883A 100%)",
              color: "#0F1A2E",
              fontSize: 15, fontWeight: 700, fontFamily: "inherit",
              cursor: "pointer", letterSpacing: "-0.01em",
              boxShadow: "0 6px 24px rgba(199,166,91,0.4)",
              display: "flex", alignItems: "center", gap: 8,
              transition: "all 180ms ease",
            }}
            onMouseEnter={e => {
              e.currentTarget.style.boxShadow = "0 8px 32px rgba(199,166,91,0.55)";
              e.currentTarget.style.transform = "translateY(-2px)";
            }}
            onMouseLeave={e => {
              e.currentTarget.style.boxShadow = "0 6px 24px rgba(199,166,91,0.4)";
              e.currentTarget.style.transform = "translateY(0)";
            }}
          >
            <span style={{ fontSize: 16 }}>✨</span>
            {selectedStyle.name} 스타일로 AI 생성 시작
            <span style={{ fontSize: 16 }}>→</span>
          </button>
        </div>

        {/* ── 반응형 미디어쿼리 ── */}
        <style>{`
          @media (max-width: 1100px) {
            /* 1100px 미만: 2열 */
          }
          @media (max-width: 1100px) {
            [data-style-grid] { grid-template-columns: repeat(2, 1fr) !important; }
          }
          @media (max-width: 640px) {
            [data-style-grid] { grid-template-columns: 1fr !important; }
          }
        `}</style>
      </div>
    </div>
  );
}
