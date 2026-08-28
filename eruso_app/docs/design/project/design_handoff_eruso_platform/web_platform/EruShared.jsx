/* 이루소 — 웹 플랫폼 공통 컴포넌트
   ─ 실제 로고 + 격조 있는 한국어 톤 + Tweaks 연동 */

/* ─── 로고 컴포넌트: 개인/법인 자동 분기 ─────────────────── */
//   window.__irusoLogoMode를 읽음 — Tweaks 패널에서 전역으로 토글
const IrusoLogo = ({ mode, height = 44, light = false }) => {
  const m = mode || window.__irusoLogoMode || 'personal';
  const src = m === 'corporate'
    ? '../../assets/logo-iruso-corporate.png'
    : '../../assets/logo-iruso-personal.png';
  return (
    <img
      src={src}
      alt="이루소"
      style={{
        height,
        width: 'auto',
        objectFit: 'contain',
        filter: light ? 'brightness(0) invert(1) opacity(0.92)' : 'none',
      }}
    />
  );
};

/* ─── 네비게이션 ───────────────────────────────────────── */
const ErusoNav = ({ active, onNav, user, logoMode = 'personal' }) => {
  const items = [
    { id: 'home',        label: '홈' },
    { id: 'memorials',   label: '추모관 둘러보기' },
    { id: 'templates',   label: '추모관 개설' },
    { id: 'reservation', label: '방문 예약' },
    { id: 'dashboard',   label: '나의 추모관' },
  ];
  return (
    <nav style={{
      position: 'sticky', top: 0, zIndex: 50,
      background: 'rgba(250, 248, 245, 0.88)',
      backdropFilter: 'blur(22px) saturate(140%)',
      WebkitBackdropFilter: 'blur(22px) saturate(140%)',
      borderBottom: '1px solid rgba(31,53,86,0.06)',
      padding: '12px 32px',
      display: 'flex', alignItems: 'center', gap: 28,
    }}>
      <div onClick={() => onNav('home')} style={{ cursor: 'pointer', display: 'flex', alignItems: 'center' }}>
        <IrusoLogo mode={logoMode} height={48}/>
      </div>
      <div style={{ flex: 1, display: 'flex', gap: 2, marginLeft: 18 }}>
        {items.map(item => (
          <button key={item.id} onClick={() => onNav(item.id)}
            style={{
              background: 'transparent', border: 'none',
              padding: '10px 14px', cursor: 'pointer',
              font: '500 14px/1 Pretendard, sans-serif',
              color: active === item.id ? '#1F3556' : '#6B7280',
              fontWeight: active === item.id ? 600 : 500,
              borderRadius: 8,
              position: 'relative',
              whiteSpace: 'nowrap',
              letterSpacing: '-0.011em',
            }}>
            {item.label}
            {active === item.id && (
              <div style={{ position: 'absolute', bottom: -14, left: '50%', transform: 'translateX(-50%)', width: 22, height: 2, background: '#C7A65B', borderRadius: 2 }}/>
            )}
          </button>
        ))}
      </div>
      <button style={{ background: 'transparent', border: 'none', cursor: 'pointer', padding: 8, color: '#4B5563' }} aria-label="알림">
        <i className="ph-light ph-bell" style={{ fontSize: 20 }}></i>
      </button>
      {user ? (
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <div style={{
            width: 34, height: 34, borderRadius: '50%',
            background: 'linear-gradient(135deg,#A68EC7,#C8B8DC)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            color: '#fff', font: '600 13px/1 Pretendard',
          }}>김</div>
          <div style={{ font: '500 13px/1.2 Pretendard, sans-serif', color: '#1F2937', whiteSpace: 'nowrap' }}>김민서 님</div>
        </div>
      ) : (
        <button onClick={() => onNav('signup')} style={{ ...btnPrimary, whiteSpace: 'nowrap' }}>회원가입 · 로그인</button>
      )}
    </nav>
  );
};

/* ─── 버튼 스타일 ───────────────────────────────────── */
const btnPrimary = {
  font: '500 14px/1 Pretendard, sans-serif',
  letterSpacing: '-0.008em',
  padding: '11px 22px', minHeight: 42,
  border: 'none', borderRadius: 8,
  background: '#C7A65B', color: '#fff', cursor: 'pointer',
  display: 'inline-flex', alignItems: 'center', gap: 8,
  boxShadow: '0 4px 14px rgba(199,166,91,.28)',
  transition: 'all .18s cubic-bezier(.4,0,.2,1)',
};
const btnNavy = { ...btnPrimary, background: '#304D73', boxShadow: 'none' };
const btnGhost = { ...btnPrimary, background: 'transparent', color: '#304D73', border: '1px solid #DCE5F3', boxShadow: 'none' };
const btnText = { ...btnPrimary, background: 'transparent', color: '#6B7280', boxShadow: 'none', padding: '10px 12px' };

const ErusoButton = ({ kind = 'primary', icon, children, onClick, style, ...rest }) => {
  const base = kind === 'primary' ? btnPrimary : kind === 'navy' ? btnNavy : kind === 'ghost' ? btnGhost : btnText;
  return (
    <button onClick={onClick} style={{ ...base, ...style }} {...rest}>
      {icon && <i className={icon}></i>}
      {children}
    </button>
  );
};

/* ─── 카드 ─────────────────────────────────────────── */
const ErusoCard = ({ children, glass, dark, style, onClick }) => {
  const base = glass ? {
    background: 'rgba(255,255,255,0.82)',
    backdropFilter: 'blur(20px) saturate(140%)',
    WebkitBackdropFilter: 'blur(20px) saturate(140%)',
    border: '1px solid rgba(255,255,255,0.55)',
    borderRadius: 16,
    boxShadow: '0 8px 24px rgba(31,53,86,.10), inset 0 1px 0 rgba(255,255,255,.6)',
  } : dark ? {
    background: 'rgba(31,53,86,0.55)',
    backdropFilter: 'blur(16px)',
    border: '1px solid rgba(255,255,255,0.12)',
    color: '#F5F1E8',
    borderRadius: 16,
    boxShadow: '0 8px 24px rgba(0,0,0,.25)',
  } : {
    background: '#fff',
    borderRadius: 16,
    boxShadow: '0 6px 18px rgba(31,53,86,.08), 0 1px 2px rgba(31,53,86,.04)',
    border: '1px solid rgba(31,53,86,.06)',
  };
  return <div onClick={onClick} style={{ ...base, ...style, cursor: onClick ? 'pointer' : 'default' }}>{children}</div>;
};

const ErusoChip = ({ active, children, onClick }) => (
  <button onClick={onClick} style={{
    font: '500 13px/1 Pretendard, sans-serif',
    padding: '9px 16px', borderRadius: 999,
    border: active ? 'none' : '1px solid #E5E7EB',
    background: active ? '#A68EC7' : '#fff',
    color: active ? '#fff' : '#4B5563',
    cursor: 'pointer',
    boxShadow: active ? '0 4px 14px rgba(166,142,199,.32)' : 'none',
    transition: 'all .18s cubic-bezier(.4,0,.2,1)',
  }}>{children}</button>
);

const ErusoOverline = ({ children, color = '#A88845' }) => (
  <div style={{
    font: '500 11px/1 Pretendard, sans-serif',
    letterSpacing: '0.20em',
    textTransform: 'uppercase',
    color,
  }}>{children}</div>
);

const ErusoGoldDivider = ({ width = 60, style }) => (
  <div style={{
    width, height: 1,
    background: 'linear-gradient(90deg, transparent, #C7A65B 50%, transparent)',
    ...style,
  }}/>
);

/* ─── 푸터 ─────────────────────────────────────────── */
//   logoMode prop 미지정 시 IrusoLogo가 window.__irusoLogoMode를 읽음
const ErusoFooter = ({ logoMode }) => (
  <footer style={{
    marginTop: 80,
    padding: '48px 32px 32px',
    borderTop: '1px solid rgba(31,53,86,.06)',
    background: '#F7F5F2',
    font: '400 13px/1.65 Pretendard, sans-serif',
    color: '#6B7280',
  }}>
    <div style={{
      display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start',
      maxWidth: 1200, margin: '0 auto', flexWrap: 'wrap', gap: 32,
    }}>
      <div style={{ maxWidth: 320 }}>
        <IrusoLogo mode={logoMode} height={56}/>
        <p style={{ marginTop: 16, color: '#6B7280', letterSpacing: '-0.011em' }}>
          가족과 함께 모이는 디지털 추모의 자리.<br/>
          소중한 기억을 영원히 간직합니다.
        </p>
        <div style={{ marginTop: 18, font: '500 11px/1 Pretendard', color: '#A88845', letterSpacing: '0.18em', textTransform: 'uppercase' }}>
          eternal memory
        </div>
      </div>
      <div style={{ display: 'flex', gap: 56 }}>
        <div>
          <div style={{ font: '600 12px/1 Pretendard', letterSpacing: '.14em', textTransform: 'uppercase', color: '#1F2937', marginBottom: 14 }}>서비스</div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <a href="#" style={{ color: '#6B7280', textDecoration: 'none' }}>추모관 개설</a>
            <a href="#" style={{ color: '#6B7280', textDecoration: 'none' }}>AI 추모 콘텐츠</a>
            <a href="#" style={{ color: '#6B7280', textDecoration: 'none' }}>프라이빗 부스 예약</a>
            <a href="#" style={{ color: '#6B7280', textDecoration: 'none' }}>가족 초대</a>
          </div>
        </div>
        <div>
          <div style={{ font: '600 12px/1 Pretendard', letterSpacing: '.14em', textTransform: 'uppercase', color: '#1F2937', marginBottom: 14 }}>고객 안내</div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <a href="#" style={{ color: '#6B7280', textDecoration: 'none' }}>자주 묻는 질문</a>
            <a href="#" style={{ color: '#6B7280', textDecoration: 'none' }}>문의 남기기</a>
            <a href="#" style={{ color: '#6B7280', textDecoration: 'none' }}>이용 약관</a>
            <a href="#" style={{ color: '#6B7280', textDecoration: 'none' }}>개인정보 처리방침</a>
          </div>
        </div>
      </div>
    </div>
    <div style={{
      maxWidth: 1200, margin: '36px auto 0',
      paddingTop: 20, borderTop: '1px solid rgba(31,53,86,.06)',
      font: '400 12px/1.6 Pretendard', color: '#9CA3AF',
    }}>
      © 2025 이루소 · 영원의 기억을 함께 만듭니다.
    </div>
  </footer>
);

Object.assign(window, {
  IrusoLogo,
  ErusoNav, ErusoButton, ErusoCard, ErusoChip,
  ErusoOverline, ErusoGoldDivider, ErusoFooter,
  btnPrimary, btnNavy, btnGhost, btnText,
});
