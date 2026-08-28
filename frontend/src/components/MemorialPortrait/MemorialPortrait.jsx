import { getPortraitTemplate } from '../../config/portraitTemplates';
import './portrait-styles.css';

/**
 * 고인 사진 렌더 컴포넌트
 *
 * ⚠️ JSX 구조 수정 금지. 3개 레이어 순서 필수:
 *    1. portrait__bg-layer-1  (배경 텍스처)
 *    2. portrait__bg-layer-2  (노이즈/그레인)
 *    3. portrait__image        (인물 사진 — img 태그 X, background-image 사용)
 *
 * @param {string} src        - 이미지 URL
 * @param {string} alt        - 고인 이름 (접근성)
 * @param {string} templateId - portraitTemplates.js id
 * @param {string} size       - 'sm' | 'md' | 'lg' | 'xl'
 */
/**
 * @param {'default'|'hero'} variant
 *   'default' — 카드/그리드 용 (배경 그라디언트 유지)
 *   'hero'    — Hero 섹션 용 (portrait--hero-embed 클래스 추가, 배경 투명화 + 마스크 강화)
 */
export function MemorialPortrait({ src, alt, templateId, size = 'lg', variant = 'default', className = '' }) {
  const template = getPortraitTemplate(templateId);
  const heroClass = variant === 'hero' ? 'portrait--hero-embed' : '';
  const safeSrc = src || '';

  return (
    <div
      className={`memorial-portrait portrait--${template.id} portrait-size--${size} ${heroClass} ${className}`.trim()}
      role="img"
      aria-label={alt ? `故 ${String(alt).replace(/^故\s*/u, "")}` : "고인"}
    >
      {/* ⭐ 배경 텍스처 — 절대 삭제 금지 */}
      <div className="portrait__bg-layer-1" aria-hidden="true" />
      <div className="portrait__bg-layer-2" aria-hidden="true" />

      {/* ⭐ img 태그 금지(데스크톱) — mask/blend 위해 background-image 사용
          모바일 히어로는 CSS로 img.portrait__image-photo 를 켜서 가시성 보장 */}
      <div
        className="portrait__image"
        style={{ backgroundImage: safeSrc ? `url("${safeSrc.replace(/"/g, '\\"')}")` : 'none' }}
        aria-hidden="true"
      >
        {safeSrc ? (
          <img
            className="portrait__image-photo"
            src={safeSrc}
            alt=""
            draggable={false}
            onError={(e) => {
              e.currentTarget.style.display = "none";
            }}
          />
        ) : null}
      </div>
    </div>
  );
}
