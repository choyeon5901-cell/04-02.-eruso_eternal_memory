import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { loginWithPassword } from '../api/authApi';
import { loginUserWithToken, isAdmin, getCurrentUser, logoutUser } from '../auth';

export default function AdminLoginPage() {
  const navigate = useNavigate();

  // ── Hooks는 모두 최상단에 ──────────────────────────────────
  const [userId,       setUserId]       = useState('');
  const [password,     setPassword]     = useState('');
  const [error,        setError]        = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  // 이미 로그인된 관리자라면 바로 이동 (useEffect로)
  useEffect(() => {
    const currentUser = getCurrentUser();
    if (currentUser && isAdmin(currentUser)) {
      navigate('/home', { replace: true });
    }
  }, [navigate]);

  // ── 로그인 제출 ───────────────────────────────────────────
  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (!userId.trim() || !password.trim()) {
      setError('아이디와 비밀번호를 입력해주세요.');
      return;
    }
    setIsSubmitting(true);
    try {
      const result = await loginWithPassword({ userId: userId.trim(), password });
      const user   = loginUserWithToken(
        result.user || result,
        result.access_token,
        result.refresh_token,
      );

      if (!isAdmin(user)) {
        logoutUser();
        setError('관리자 계정이 아닙니다. 일반 사용자는 사용자 로그인을 이용하세요.');
        return;
      }
      navigate('/home', { replace: true });
    } catch (err) {
      const msg = err?.response?.data?.detail || '';
      setError(msg || '아이디 또는 비밀번호가 올바르지 않습니다.');
    } finally {
      setIsSubmitting(false);
    }
  };

  // ── 스타일 ────────────────────────────────────────────────
  const inputStyle = {
    width: '100%', padding: '12px 14px', borderRadius: 10,
    border: '1.5px solid rgba(255,255,255,0.15)',
    background: 'rgba(255,255,255,0.08)',
    color: '#fff', fontSize: 15,
    outline: 'none', boxSizing: 'border-box',
    fontFamily: 'inherit',
  };

  const handleFocus = (e) => { e.target.style.borderColor = 'rgba(200,169,110,0.7)'; };
  const handleBlur  = (e) => { e.target.style.borderColor = 'rgba(255,255,255,0.15)'; };

  // ── 렌더 ─────────────────────────────────────────────────
  return (
    <div style={{
      minHeight: '100vh',
      background: 'linear-gradient(135deg, #0d1728 0%, #1c2a44 50%, #0d1728 100%)',
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      fontFamily: "'Noto Sans KR', sans-serif", padding: '20px',
    }}>
      <div style={{
        width: '100%', maxWidth: 420,
        background: 'rgba(255,255,255,0.04)',
        border: '1px solid rgba(200,169,110,0.25)',
        borderRadius: 24, padding: '44px 40px',
        boxShadow: '0 24px 80px rgba(0,0,0,0.5)',
      }}>
        {/* 로고 */}
        <div style={{ textAlign: 'center', marginBottom: 36 }}>
          <div style={{
            width: 56, height: 56, borderRadius: 16,
            background: 'linear-gradient(135deg, #c8a96e, #a07840)',
            margin: '0 auto 14px',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            fontSize: 26,
          }}>🛡</div>
          <h1 style={{ color: '#fff', fontSize: 22, fontWeight: 800, margin: '0 0 6px' }}>
            관리자 로그인
          </h1>
          <p style={{ color: 'rgba(255,255,255,0.45)', fontSize: 13, margin: 0 }}>
            Eternal Memory 관리자 전용 접속
          </p>
        </div>

        {/* 폼 */}
        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div>
            <label style={{ display: 'block', fontSize: 13, color: 'rgba(255,255,255,0.6)', marginBottom: 6 }}>
              관리자 아이디
            </label>
            <input
              type="text"
              value={userId}
              onChange={e => setUserId(e.target.value)}
              autoComplete="username"
              autoFocus
              placeholder="admin"
              style={inputStyle}
              onFocus={handleFocus}
              onBlur={handleBlur}
            />
          </div>

          <div>
            <label style={{ display: 'block', fontSize: 13, color: 'rgba(255,255,255,0.6)', marginBottom: 6 }}>
              비밀번호
            </label>
            <input
              type="password"
              value={password}
              onChange={e => setPassword(e.target.value)}
              autoComplete="current-password"
              style={inputStyle}
              onFocus={handleFocus}
              onBlur={handleBlur}
            />
          </div>

          {error && (
            <div style={{
              padding: '10px 14px', borderRadius: 8,
              background: 'rgba(220,50,50,0.12)',
              border: '1px solid rgba(220,50,50,0.3)',
              color: '#ff8080', fontSize: 13, lineHeight: 1.5,
            }}>
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={isSubmitting}
            style={{
              marginTop: 8, padding: '14px', borderRadius: 12, border: 'none',
              background: isSubmitting
                ? 'rgba(200,169,110,0.4)'
                : 'linear-gradient(135deg, #c8a96e, #a07840)',
              color: '#fff', fontSize: 16, fontWeight: 800,
              cursor: isSubmitting ? 'not-allowed' : 'pointer',
              transition: 'all 0.18s', width: '100%',
            }}
          >
            {isSubmitting ? '로그인 중...' : '🛡 관리자 로그인'}
          </button>
        </form>

        <p style={{ textAlign: 'center', marginTop: 24, fontSize: 12, color: 'rgba(255,255,255,0.25)' }}>
          일반 사용자는{' '}
          <a href="/login" style={{ color: 'rgba(200,169,110,0.7)', textDecoration: 'none' }}>
            사용자 로그인
          </a>
          으로 접속하세요.
        </p>
      </div>
    </div>
  );
}
