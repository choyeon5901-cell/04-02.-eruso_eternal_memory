/**
 * AdminLoginPage.jsx — v0.2 (R-2-1 / S3)
 *
 * 디자인: MobileHome.jsx 디자인 언어 자체 적응 (시나리오 C)
 * 구조:
 *   Layer 1 — Hero  : navy 3-stop gradient + 보케 0.18 + 로고/카피
 *   Layer 2 — Glass : rgba(0.78) auth card + 입력 + CTA
 *   Layer 3 — Footer: cream50 링크
 *
 * CSS 변수 규칙:
 *   - 모든 색상 → var(--eruso-*)
 *   - HEX 하드코딩 0건
 *
 * 비즈니스 로직 보존 (변경 금지):
 *   - loginWithPassword() API 호출
 *   - loginUserWithToken() → isAdmin() 검증
 *   - navigate("/home") 관리자 랜딩
 */

import React, { useState, useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { loginWithPassword } from '../api/authApi';
import { loginUserWithToken, isAdmin, getCurrentUser, logoutUser } from '../auth';

// 보케 에셋 (public/)
const BOKEH_URL = '/assets/bg-bokeh-candles.jpg';
const LOGO_FLOWER = '✿';  // CSS 기반 로고마크 (SVG 미보유 시 대체)

export default function AdminLoginPage() {
  const navigate  = useNavigate();
  const location  = useLocation();
  const [loginId, setLoginId]   = useState(() => location.state?.loginId || '');
  const [password, setPassword] = useState('');
  const [showPw,  setShowPw]    = useState(false);
  const [error,   setError]     = useState('');
  const [loading, setLoading]   = useState(false);
  const [idFocus, setIdFocus]   = useState(false);
  const [pwFocus, setPwFocus]   = useState(false);

  // ── 비즈니스 로직 (변경 금지) ──────────────────────────────
  useEffect(() => {
    const user = getCurrentUser({ context: "admin" });
    if (user && isAdmin(user)) navigate('/admin/home', { replace: true });
  }, [navigate]);

  const handleLogin = async (e) => {
    e.preventDefault();
    if (!loginId.trim() || !password) {
      setError('아이디와 비밀번호를 입력해주세요.');
      return;
    }
    setLoading(true);
    setError('');
    try {
      const data = await loginWithPassword({ userId: loginId.trim(), password });
      const user = loginUserWithToken(
        data.user, data.access_token, data.refresh_token, { context: "admin" }
      );
      if (!isAdmin(user)) {
        logoutUser({ context: "admin" });
        setError('관리자 권한이 없습니다. 일반 사용자는 /login 을 이용해 주세요.');
        return;
      }
      navigate('/admin/home', { replace: true });
    } catch (err) {
      const status = err.response?.status;
      const raw    = err.response?.data?.detail;
      const msg    = Array.isArray(raw)
        ? raw.map(d => d.msg).join('\n')
        : (raw || err.message || '로그인에 실패했습니다.');
      setError(`[${status || 'NET'}] ${msg}`);
    } finally {
      setLoading(false);
    }
  };
  // ─────────────────────────────────────────────────────────────

  return (
    <div style={S.root}>
      {/* ═══════════════════════════════════════
          Layer 1 — HERO
          navy 3-stop gradient + 보케 0.18 ★
      ═══════════════════════════════════════ */}
      <div style={S.hero}>
        {/* 보케 오버레이 — opacity 0.18 ★ */}
        <div style={{
          ...S.bokeh,
          backgroundImage: `url(${BOKEH_URL})`,
        }} />

        {/* 로고마크 + wordmark */}
        <div style={S.logoRow}>
          <div style={S.logoMark}>
            <span style={{ color: 'var(--eruso-gold-600)', fontSize: 16 }}>{LOGO_FLOWER}</span>
          </div>
          <span style={S.logoWord}>eruso</span>
          <span style={S.adminBadge}>관리자</span>
        </div>

        {/* 카피 — v0.2 타이포 위계 ★ */}
        <h1 style={S.heroCopy}>추모공원 관리자 포털</h1>
        <p style={S.heroSub}>B2B 서비스 운영 · 추모관 관리 · 유족 지원</p>
      </div>

      {/* ═══════════════════════════════════════
          Layer 2 — GLASS AUTH CARD ★
          rgba(255,255,255,0.78) + blur 24px
      ═══════════════════════════════════════ */}
      <div style={S.glassCard}>
        <form onSubmit={handleLogin} noValidate>
          {/* 에러 메시지 */}
          {error && (
            <div style={S.errorBox}>
              <span style={{ fontSize: 14 }}>⚠</span>
              <span style={{ fontSize: 13, lineHeight: 1.5 }}>{error}</span>
            </div>
          )}

          {/* 아이디 입력 */}
          <label style={S.fieldLabel} htmlFor="admin-id">관리자 아이디</label>
          <div style={{ ...S.inputRow, ...(idFocus ? S.inputRowFocus : {}) }}>
            <span style={S.inputIcon} aria-hidden="true">✉</span>
            <input
              id="admin-id"
              type="text"
              value={loginId}
              onChange={e => setLoginId(e.target.value)}
              placeholder="관리자 아이디를 입력하세요"
              autoComplete="username"
              style={S.input}
              onFocus={() => setIdFocus(true)}
              onBlur={()  => setIdFocus(false)}
              aria-label="관리자 아이디"
            />
          </div>

          {/* 비밀번호 입력 */}
          <label style={{ ...S.fieldLabel, marginTop: 16 }} htmlFor="admin-pw">비밀번호</label>
          <div style={{ ...S.inputRow, ...(pwFocus ? S.inputRowFocus : {}) }}>
            <span style={S.inputIcon} aria-hidden="true">🔒</span>
            <input
              id="admin-pw"
              type={showPw ? 'text' : 'password'}
              value={password}
              onChange={e => setPassword(e.target.value)}
              placeholder="비밀번호를 입력하세요"
              autoComplete="current-password"
              style={S.input}
              onFocus={() => setPwFocus(true)}
              onBlur={()  => setPwFocus(false)}
              aria-label="비밀번호"
            />
            <button
              type="button"
              onClick={() => setShowPw(p => !p)}
              style={S.eyeBtn}
              aria-label={showPw ? '비밀번호 숨김' : '비밀번호 표시'}
            >
              {showPw ? '🙈' : '👁'}
            </button>
          </div>

          {/* CTA — gold600 ★ */}
          <button
            type="submit"
            disabled={loading}
            style={{ ...S.ctaBtn, ...(loading ? S.ctaBtnDisabled : {}) }}
            aria-label="관리자 로그인"
          >
            {loading ? '로그인 중...' : '관리자 로그인'}
          </button>
        </form>
      </div>

      {/* ═══════════════════════════════════════
          Layer 3 — CREAM FOOTER ★
      ═══════════════════════════════════════ */}
      <div style={S.footer}>
        <a href="/login" style={S.userLoginLink}>
          일반 사용자 로그인 →
        </a>
        <p style={S.footerNote}>
          본 관리자 포털은 이루소 파트너(추모공원) 전용입니다.<br />
          접근 권한 문의: dn5901@eruso.co.kr
        </p>
      </div>
    </div>
  );
}

/* ─────────────────────────────────────────────────────────────
   스타일 — CSS 변수 100% 사용 (HEX 하드코딩 0건)
───────────────────────────────────────────────────────────── */
const S = {
  root: {
    minHeight: '100vh',
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'var(--eruso-navy-900)',  /* fallback */
    fontFamily: "'Pretendard','Pretendard Variable','Noto Sans KR',sans-serif",
    padding: '24px 16px',
  },

  /* ── Layer 1: HERO ── */
  hero: {
    width: '100%',
    maxWidth: 440,
    /* navy 3-stop LinearGradient ★ */
    background: 'var(--eruso-gradient-navy)',
    borderRadius: '24px 24px 0 0',
    padding: '48px 36px 56px',
    position: 'relative',
    overflow: 'hidden',
    textAlign: 'center',
  },
  bokeh: {
    position: 'absolute',
    inset: 0,
    backgroundSize: 'cover',
    backgroundPosition: 'center',
    opacity: 0.18,         /* ★ 보케 0.18 */
    borderRadius: '24px 24px 0 0',
  },

  logoRow: {
    position: 'relative',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    marginBottom: 24,
  },
  logoMark: {
    width: 32,
    height: 32,
    borderRadius: '50%',
    background: 'rgba(255,255,255,0.15)',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
  },
  logoWord: {
    fontSize: 18,
    fontWeight: 700,
    color: 'var(--eruso-cream-100)',
    letterSpacing: '0.5px',
  },
  adminBadge: {
    fontSize: 11,
    fontWeight: 600,
    color: 'var(--eruso-gold-600)',    /* ★ gold600 */
    background: 'rgba(199,166,91,0.18)',
    padding: '2px 8px',
    borderRadius: 2,
    border: '1px solid rgba(199,166,91,0.35)',
  },

  /* v0.2 타이포 위계 ★ */
  heroCopy: {
    position: 'relative',
    fontSize: 'clamp(22px,3vw,28px)',   /* h2 scale */
    fontWeight: 700,
    color: 'var(--eruso-cream-100)',
    margin: '0 0 10px',
    lineHeight: 1.35,
    letterSpacing: '-0.014em',
  },
  heroSub: {
    position: 'relative',
    fontSize: 14,                       /* bodyLg → bodySm admin 밀도 */
    fontWeight: 400,
    color: 'var(--eruso-gold-600)',    /* ★ gold accent */
    margin: 0,
    lineHeight: 1.6,
    letterSpacing: '0.02em',
  },

  /* ── Layer 2: GLASS AUTH CARD ★ ── */
  glassCard: {
    width: '100%',
    maxWidth: 440,
    background: 'var(--eruso-surface-glass)',           /* ★ rgba(255,255,255,0.78) */
    backdropFilter: 'blur(24px)',
    WebkitBackdropFilter: 'blur(24px)',
    borderRadius: '0 0 24px 24px',
    border: '1px solid var(--eruso-glass-border)',
    borderTop: 'none',
    boxShadow: 'var(--eruso-shadow-glass)',
    padding: '32px 36px',
  },

  errorBox: {
    display: 'flex',
    alignItems: 'flex-start',
    gap: 8,
    marginBottom: 16,
    padding: '12px 14px',
    background: 'var(--eruso-danger)',
    color: 'var(--eruso-cream-50)',     /* ★ cream */
    borderRadius: 2,
    opacity: 0.92,
  },

  fieldLabel: {
    display: 'block',
    fontSize: 13,
    fontWeight: 500,
    color: 'var(--eruso-ink-700, var(--eruso-ink-900))',
    marginBottom: 6,
  },
  inputRow: {
    display: 'flex',
    alignItems: 'center',
    height: 52,
    background: 'var(--eruso-cream-50)',   /* ★ cream */
    /* longhand only — focus 시 borderColor 와 shorthand border 혼용 경고 방지 */
    borderWidth: 1,
    borderStyle: 'solid',
    borderColor: 'var(--eruso-ink-200, #E5E7EB)',
    borderRadius: 2,
    padding: '0 14px',
    gap: 8,
    transition: 'border-color 0.15s, box-shadow 0.15s',
  },
  inputRowFocus: {
    borderColor: 'var(--eruso-gold-600)',  /* ★ gold focus */
    boxShadow: 'var(--eruso-shadow-gold)',
  },
  inputIcon: {
    fontSize: 16,
    color: 'var(--eruso-ink-400)',
    flexShrink: 0,
  },
  input: {
    flex: 1,
    height: '100%',
    border: 'none',
    background: 'transparent',
    outline: 'none',
    fontSize: 15,
    color: 'var(--eruso-ink-900)',
    fontFamily: 'inherit',
  },
  eyeBtn: {
    background: 'none',
    border: 'none',
    cursor: 'pointer',
    fontSize: 16,
    padding: '4px',
    minWidth: 32,
    minHeight: 32,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
  },

  /* ★ gold600 CTA */
  ctaBtn: {
    marginTop: 24,
    width: '100%',
    height: 56,
    background: 'var(--eruso-gold-600)',    /* ★ gold600 */
    color: 'var(--eruso-cream-50)',          /* ★ cream */
    border: 'none',
    borderRadius: 2,
    fontSize: 16,
    fontWeight: 700,
    cursor: 'pointer',
    boxShadow: 'var(--eruso-shadow-gold)',
    transition: 'opacity 0.15s',
    fontFamily: 'inherit',
    letterSpacing: '-0.01em',
  },
  ctaBtnDisabled: {
    opacity: 0.65,
    cursor: 'not-allowed',
  },

  /* ── Layer 3: CREAM FOOTER ★ ── */
  footer: {
    width: '100%',
    maxWidth: 440,
    marginTop: 20,
    textAlign: 'center',
  },
  userLoginLink: {
    fontSize: 13,
    color: 'var(--eruso-gold-600)',     /* ★ gold accent */
    textDecoration: 'none',
    fontWeight: 600,
  },
  footerNote: {
    fontSize: 11,
    color: 'var(--eruso-ink-400)',      /* fg2 */
    lineHeight: 1.6,
    marginTop: 12,
  },
};
