/* 추모관 대시보드 — Hero Banner + Tabs + 3열 위젯 */

const ScreenDashboard = ({ onNav }) => {
  const [tab, setTab] = React.useState('home');
  const tabs = [
    { id: 'home', label: '홈', ic: 'ph-light ph-house' },
    { id: 'sched', label: '추모 일정', ic: 'ph-light ph-calendar' },
    { id: 'info', label: '고인 정보', ic: 'ph-light ph-identification-card' },
    { id: 'book', label: '추모록', ic: 'ph-light ph-book-open' },
    { id: 'photos', label: '사진첩', ic: 'ph-light ph-images' },
    { id: 'settings', label: '설정', ic: 'ph-light ph-gear' },
  ];

  return (
    <div style={{ background: '#F7F5F2', minHeight: 'calc(100vh - 80px)' }}>
      {/* HERO BANNER */}
      <section style={{
        position: 'relative',
        height: 260,
        background: `linear-gradient(135deg, rgba(31,53,86,0.85), rgba(48,77,115,0.7)), url(../../assets/bg-memorial-park.jpg) center/cover`,
        padding: '40px 32px',
        display: 'flex', alignItems: 'flex-end',
        color: '#F5F1E8',
      }}>
        <div style={{ maxWidth: 1200, margin: '0 auto', width: '100%', display: 'flex', alignItems: 'flex-end', gap: 24 }}>
          <div style={{ width: 96, height: 96, borderRadius: '50%', overflow: 'hidden', border: '3px solid rgba(245,241,232,.55)', boxShadow: '0 8px 24px rgba(0,0,0,.3)' }}>
            <div style={{ width: '100%', height: '100%', background: `url(../../assets/chrysanthemum.jpg) center/cover` }}/>
          </div>
          <div style={{ flex: 1 }}>
            <ErusoOverline color="#C9A961">memorial dashboard</ErusoOverline>
            <h1 style={{ font: '700 32px/1.25 Pretendard', color: '#F5F1E8', margin: '8px 0 4px', letterSpacing: '-0.02em' }}>
              故 김민서 님의 추모관
            </h1>
            <div style={{ font: '400 14px/1.5 Pretendard', color: 'rgba(245,241,232,.78)' }}>
              1958.03.12 · 2024.05.18 · 향년 66세
            </div>
          </div>
          <div style={{ display: 'flex', gap: 10 }}>
            <ErusoButton kind="ghost" icon="ph-light ph-share-network"
              style={{ background: 'rgba(255,255,255,0.08)', border: '1px solid rgba(245,241,232,0.32)', color: '#F5F1E8' }}>공유</ErusoButton>
            <ErusoButton kind="ghost" icon="ph-light ph-pencil-simple"
              style={{ background: 'rgba(255,255,255,0.08)', border: '1px solid rgba(245,241,232,0.32)', color: '#F5F1E8' }}>편집</ErusoButton>
          </div>
        </div>
      </section>

      {/* TABS */}
      <div style={{ background: '#fff', borderBottom: '1px solid rgba(31,53,86,.06)', padding: '0 32px' }}>
        <div style={{ maxWidth: 1200, margin: '0 auto', display: 'flex', gap: 4 }}>
          {tabs.map(t => (
            <button key={t.id} onClick={() => setTab(t.id)}
              style={{
                background: 'transparent', border: 'none',
                padding: '16px 18px', cursor: 'pointer',
                font: '500 14px/1 Pretendard',
                color: tab === t.id ? '#304D73' : '#6B7280',
                fontWeight: tab === t.id ? 600 : 500,
                borderBottom: tab === t.id ? '2px solid #C7A65B' : '2px solid transparent',
                display: 'inline-flex', alignItems: 'center', gap: 6,
              }}>
              <i className={t.ic} style={{ fontSize: 16 }}></i>
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {/* WIDGET GRID */}
      <section style={{ padding: '40px 32px 60px' }}>
        <div style={{ maxWidth: 1200, margin: '0 auto', display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 20 }}>
          {/* 추모 일정 */}
          <ErusoCard style={{ padding: 24 }}>
            <WidgetHeader icon="ph-light ph-calendar" title="추모 일정"/>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              {[
                { d: '07.05', t: '49재 추모식', s: '오전 10시', tag: 'lavender' },
                { d: '08.18', t: '백일 추모식', s: '오전 11시', tag: 'gold' },
                { d: '12.25', t: '가족 모임', s: '온라인', tag: 'sage' },
              ].map((e, i) => (
                <div key={i} style={{ display: 'flex', gap: 14, alignItems: 'center', padding: 12, borderRadius: 10, background: '#FAF8F5' }}>
                  <div style={{ font: '600 14px/1 Pretendard', color: '#304D73', minWidth: 44 }}>{e.d}</div>
                  <div style={{ flex: 1 }}>
                    <div style={{ font: '500 14px/1.3 Pretendard', color: '#1F2937' }}>{e.t}</div>
                    <div style={{ font: '400 12px/1.4 Pretendard', color: '#6B7280', marginTop: 2 }}>{e.s}</div>
                  </div>
                </div>
              ))}
            </div>
          </ErusoCard>

          {/* 추모록 미리보기 */}
          <ErusoCard style={{ padding: 24 }}>
            <WidgetHeader icon="ph-light ph-book-open" title="추모록 미리보기" badge="248"/>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              {[
                { n: '이OO', m: '늘 따뜻한 미소로 맞아 주시던 모습이 그립습니다.', t: '3시간 전' },
                { n: '박OO', m: '평생 감사한 마음을 안고 살겠습니다.', t: '어제' },
              ].map((msg, i) => (
                <div key={i} style={{ padding: '10px 0', borderTop: i > 0 ? '1px solid rgba(31,53,86,.06)' : 'none', paddingTop: i > 0 ? 14 : 0 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
                    <div style={{ width: 24, height: 24, borderRadius: '50%', background: 'linear-gradient(135deg,#A68EC7,#C8B8DC)', color: '#fff', font: '600 11px/1 Pretendard', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>{msg.n[0]}</div>
                    <span style={{ font: '500 13px/1 Pretendard', color: '#1F2937' }}>{msg.n} 님</span>
                    <span style={{ font: '400 11px/1 Pretendard', color: '#9CA3AF', marginLeft: 'auto' }}>{msg.t}</span>
                  </div>
                  <p style={{ font: '400 13px/1.55 Pretendard', color: '#4B5563', margin: 0, paddingLeft: 32 }}>{msg.m}</p>
                </div>
              ))}
            </div>
            <ErusoButton kind="ghost" onClick={() => onNav('message')} style={{ width: '100%', justifyContent: 'center', marginTop: 16 }} icon="ph ph-pencil-line">메시지 남기기</ErusoButton>
          </ErusoCard>

          {/* 고인 정보 */}
          <ErusoCard style={{ padding: 24 }}>
            <WidgetHeader icon="ph-light ph-identification-card" title="고인 정보"/>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {[
                ['생년월일', '1958. 03. 12'],
                ['소천일', '2024. 05. 18'],
                ['고향', '경상북도 안동'],
                ['좋아하시던 것', '바이올린, 정원 가꾸기'],
                ['좌우명', '오늘을 사랑하라'],
              ].map(([k, v]) => (
                <div key={k} style={{ display: 'flex', gap: 12, padding: '8px 0', borderBottom: '1px solid rgba(31,53,86,.04)' }}>
                  <div style={{ font: '500 12px/1.5 Pretendard', color: '#9CA3AF', minWidth: 80 }}>{k}</div>
                  <div style={{ font: '500 13px/1.5 Pretendard', color: '#1F2937' }}>{v}</div>
                </div>
              ))}
            </div>
          </ErusoCard>

          {/* 최근 사진첩 */}
          <ErusoCard style={{ padding: 24, gridColumn: 'span 2' }}>
            <WidgetHeader icon="ph-light ph-images" title="최근 사진첩" badge="32"/>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(6, 1fr)', gap: 8 }}>
              {Array.from({ length: 12 }).map((_, i) => (
                <div key={i} style={{
                  aspectRatio: '1',
                  background: `url(${['../../assets/chrysanthemum.jpg', '../../assets/bg-memorial-park.jpg', '../../assets/template-garden.jpg'][i % 3]}) center/cover`,
                  borderRadius: 8,
                  opacity: i < 6 ? 1 : 0.65,
                }}/>
              ))}
            </div>
          </ErusoCard>

          {/* 빠른 링크 */}
          <ErusoCard style={{ padding: 24 }}>
            <WidgetHeader icon="ph-light ph-link" title="빠른 링크"/>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {[
                { ic: 'ph-light ph-sparkle', l: 'AI 콘텐츠 생성', g: 'ai' },
                { ic: 'ph-light ph-users-three', l: '가족 초대', g: 'invite' },
                { ic: 'ph-light ph-calendar', l: '방문 예약', g: 'reservation' },
                { ic: 'ph-light ph-share-network', l: '추모관 공유', g: 'memorial-detail' },
              ].map(l => (
                <button key={l.l} onClick={() => onNav(l.g)} style={{
                  display: 'flex', alignItems: 'center', gap: 10,
                  padding: '12px 14px',
                  background: '#FAF8F5', border: 'none', borderRadius: 10,
                  cursor: 'pointer',
                  font: '500 14px/1 Pretendard', color: '#1F2937', textAlign: 'left',
                }}>
                  <i className={l.ic} style={{ fontSize: 18, color: '#A88845' }}></i>
                  <span style={{ flex: 1 }}>{l.l}</span>
                  <i className="ph ph-arrow-right" style={{ fontSize: 14, color: '#9CA3AF' }}></i>
                </button>
              ))}
            </div>
          </ErusoCard>
        </div>
      </section>

      <ErusoFooter />
    </div>
  );
};

const WidgetHeader = ({ icon, title, badge }) => (
  <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 18, paddingBottom: 14, borderBottom: '1px solid rgba(31,53,86,.06)' }}>
    <i className={icon} style={{ fontSize: 18, color: '#304D73' }}></i>
    <h3 style={{ font: '600 15px/1.3 Pretendard', color: '#1F2937', margin: 0, flex: 1 }}>{title}</h3>
    {badge && <span style={{ font: '500 11px/1 Pretendard', padding: '4px 8px', borderRadius: 999, background: 'rgba(199,166,91,.12)', color: '#A88845' }}>{badge}</span>}
  </div>
);

window.ScreenDashboard = ScreenDashboard;
