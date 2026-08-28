/* 관리자 운영 대시보드 */

const AdminDashboard = () => {
  return (
    <div style={{ display: 'flex', minHeight: '100vh', font: '400 14px/1.5 Pretendard, sans-serif', background: '#F1F4F8' }}>
      {/* SIDEBAR */}
      <aside style={{ width: 240, background: '#1F3556', color: '#F5F1E8', padding: '24px 0', display: 'flex', flexDirection: 'column' }}>
        <div style={{ padding: '0 24px 28px', borderBottom: '1px solid rgba(245,241,232,.08)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 4 }}>
            <img src="../../assets/logo-mark.svg" style={{ width: 28, height: 28, filter: 'brightness(2)' }}/>
            <div>
              <div style={{ font: '600 15px/1 Pretendard', color: '#F5F1E8' }}>eruso</div>
              <div style={{ font: '500 9px/1 Pretendard', color: '#C9A961', letterSpacing: '.18em', marginTop: 3 }}>ADMIN</div>
            </div>
          </div>
        </div>
        <nav style={{ padding: '20px 14px', flex: 1 }}>
          {[
            { ic: 'ph-light ph-chart-line', l: '대시보드', active: true },
            { ic: 'ph-light ph-flower', l: '추모관 관리' },
            { ic: 'ph-light ph-users', l: '사용자 관리' },
            { ic: 'ph-light ph-calendar', l: '예약 관리', badge: '12' },
            { ic: 'ph-light ph-chat-circle', l: '메시지 승인', badge: '3' },
            { ic: 'ph-light ph-images', l: '콘텐츠 관리' },
            { ic: 'ph-light ph-question', l: '문의 관리' },
            { ic: 'ph-light ph-chart-bar', l: '통계/리포트' },
            { ic: 'ph-light ph-gear', l: '설정' },
          ].map(it => (
            <div key={it.l} style={{
              display: 'flex', alignItems: 'center', gap: 12,
              padding: '11px 14px', borderRadius: 8, marginBottom: 2,
              cursor: 'pointer',
              background: it.active ? 'rgba(199,166,91,.12)' : 'transparent',
              color: it.active ? '#C9A961' : 'rgba(245,241,232,.78)',
              font: '500 13px/1 Pretendard',
            }}>
              <i className={it.ic} style={{ fontSize: 17 }}></i>
              <span style={{ flex: 1 }}>{it.l}</span>
              {it.badge && (
                <span style={{ font: '600 10px/1 Pretendard', padding: '3px 7px', borderRadius: 999, background: '#C25450', color: '#fff' }}>{it.badge}</span>
              )}
            </div>
          ))}
        </nav>
        <div style={{ padding: '14px 24px', borderTop: '1px solid rgba(245,241,232,.08)', display: 'flex', alignItems: 'center', gap: 10 }}>
          <div style={{ width: 32, height: 32, borderRadius: '50%', background: '#C7A65B', color: '#fff', font: '600 13px/1 Pretendard', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>관</div>
          <div style={{ flex: 1 }}>
            <div style={{ font: '500 12px/1.3 Pretendard', color: '#F5F1E8' }}>관리자</div>
            <div style={{ font: '400 10px/1.3 Pretendard', color: 'rgba(245,241,232,.55)', marginTop: 2 }}>admin@eruso.kr</div>
          </div>
          <i className="ph-light ph-sign-out" style={{ fontSize: 16, color: 'rgba(245,241,232,.55)' }}></i>
        </div>
      </aside>

      {/* MAIN */}
      <main style={{ flex: 1, padding: '24px 32px', overflow: 'auto' }}>
        {/* TOPBAR */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 28 }}>
          <div>
            <div style={{ font: '500 11px/1 Pretendard', letterSpacing: '.14em', color: '#A88845', textTransform: 'uppercase', marginBottom: 6 }}>operation</div>
            <h1 style={{ font: '700 26px/1.2 Pretendard', color: '#1F2937', margin: 0, letterSpacing: '-0.018em' }}>운영 대시보드</h1>
          </div>
          <div style={{ display: 'flex', gap: 10 }}>
            <button style={{ padding: '10px 14px', border: '1px solid #D1D5DB', background: '#fff', borderRadius: 8, font: '500 13px/1 Pretendard', color: '#4B5563', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <i className="ph-light ph-calendar"></i> 2025.06.29
            </button>
            <button style={{ padding: '10px 14px', border: 'none', background: '#C7A65B', borderRadius: 8, font: '500 13px/1 Pretendard', color: '#fff', cursor: 'pointer', boxShadow: '0 4px 12px rgba(199,166,91,.28)' }}>
              + 추모관 등록
            </button>
          </div>
        </div>

        {/* METRIC GRID */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 16, marginBottom: 24 }}>
          {[
            { l: '오늘 방문', n: '342', d: '+12%', up: true, ic: 'ph-light ph-users-three', c: '#304D73' },
            { l: '신규 추모관', n: '8', d: '+3', up: true, ic: 'ph-light ph-flower', c: '#A68EC7' },
            { l: '예약 대기', n: '12', d: '5건 처리 필요', up: false, ic: 'ph-light ph-clock', c: '#D4A24C' },
            { l: '승인 대기 메시지', n: '3', d: '-1', up: true, ic: 'ph-light ph-chat-circle', c: '#8BA888' },
          ].map(m => (
            <div key={m.l} style={{ padding: 22, background: '#fff', borderRadius: 14, boxShadow: '0 4px 12px rgba(31,53,86,.04)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 14 }}>
                <div style={{ width: 40, height: 40, borderRadius: 10, background: `${m.c}1a`, color: m.c, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <i className={m.ic} style={{ fontSize: 20 }}></i>
                </div>
                <span style={{ font: '500 11px/1 Pretendard', color: m.up ? '#6B9B7A' : '#9CA3AF', display: 'inline-flex', alignItems: 'center', gap: 3 }}>
                  {m.d}
                </span>
              </div>
              <div style={{ font: '700 28px/1 Pretendard', color: '#1F2937', marginBottom: 4, letterSpacing: '-0.02em' }}>{m.n}</div>
              <div style={{ font: '500 12px/1 Pretendard', color: '#6B7280' }}>{m.l}</div>
            </div>
          ))}
        </div>

        {/* MAIN GRID */}
        <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: 16 }}>
          {/* CHART */}
          <div style={{ padding: 24, background: '#fff', borderRadius: 14, boxShadow: '0 4px 12px rgba(31,53,86,.04)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 18 }}>
              <h3 style={{ font: '600 16px/1.3 Pretendard', color: '#1F2937', margin: 0 }}>주간 방문 추이</h3>
              <div style={{ display: 'flex', gap: 4, background: '#F5F1E8', borderRadius: 8, padding: 3 }}>
                {['일간', '주간', '월간'].map((t, i) => (
                  <button key={t} style={{
                    padding: '6px 12px', border: 'none',
                    background: i === 1 ? '#fff' : 'transparent',
                    borderRadius: 6,
                    font: '500 12px/1 Pretendard',
                    color: i === 1 ? '#1F2937' : '#9CA3AF',
                    cursor: 'pointer',
                    boxShadow: i === 1 ? '0 1px 2px rgba(0,0,0,.06)' : 'none',
                  }}>{t}</button>
                ))}
              </div>
            </div>
            {/* Mock SVG line chart */}
            <svg viewBox="0 0 600 200" style={{ width: '100%', height: 200 }}>
              <defs>
                <linearGradient id="lg" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#C7A65B" stopOpacity="0.32"/>
                  <stop offset="100%" stopColor="#C7A65B" stopOpacity="0"/>
                </linearGradient>
              </defs>
              {[0, 40, 80, 120, 160].map(y => (
                <line key={y} x1="0" y1={y} x2="600" y2={y} stroke="#F3F4F6" strokeWidth="1"/>
              ))}
              <path d="M0,140 L100,110 L200,130 L300,70 L400,90 L500,40 L600,60 L600,200 L0,200 Z" fill="url(#lg)"/>
              <path d="M0,140 L100,110 L200,130 L300,70 L400,90 L500,40 L600,60" fill="none" stroke="#C7A65B" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"/>
              {[[0,140],[100,110],[200,130],[300,70],[400,90],[500,40],[600,60]].map(([x,y]) => (
                <circle key={x} cx={x} cy={y} r="4" fill="#fff" stroke="#C7A65B" strokeWidth="2.5"/>
              ))}
              {['월','화','수','목','금','토','일'].map((d, i) => (
                <text key={d} x={i * 100} y="195" font-size="11" font-family="Pretendard" fill="#9CA3AF" text-anchor="middle">{d}</text>
              ))}
            </svg>
          </div>

          {/* PENDING ITEMS */}
          <div style={{ padding: 24, background: '#fff', borderRadius: 14, boxShadow: '0 4px 12px rgba(31,53,86,.04)' }}>
            <h3 style={{ font: '600 16px/1.3 Pretendard', color: '#1F2937', margin: '0 0 18px' }}>처리 대기</h3>
            {[
              { t: '메시지 승인', n: '이OO 님의 메시지', m: '3분 전' },
              { t: '예약 변경', n: '故 김OO 추모관', m: '1시간 전' },
              { t: '문의 접수', n: 'AI 콘텐츠 관련', m: '3시간 전' },
              { t: '신고 검토', n: '부적절 콘텐츠', m: '어제' },
            ].map((it, i) => (
              <div key={i} style={{ padding: '12px 0', borderBottom: i < 3 ? '1px solid #F3F4F6' : 'none' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
                  <span style={{ font: '500 12px/1 Pretendard', color: '#A88845', padding: '3px 8px', background: 'rgba(199,166,91,.1)', borderRadius: 4 }}>{it.t}</span>
                  <span style={{ font: '400 11px/1 Pretendard', color: '#9CA3AF', alignSelf: 'center' }}>{it.m}</span>
                </div>
                <div style={{ font: '500 13px/1.4 Pretendard', color: '#1F2937', marginTop: 6 }}>{it.n}</div>
              </div>
            ))}
          </div>
        </div>

        {/* RECENT MEMORIALS TABLE */}
        <div style={{ marginTop: 16, padding: 24, background: '#fff', borderRadius: 14, boxShadow: '0 4px 12px rgba(31,53,86,.04)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 18 }}>
            <h3 style={{ font: '600 16px/1.3 Pretendard', color: '#1F2937', margin: 0 }}>최근 등록된 추모관</h3>
            <span style={{ font: '500 12px/1 Pretendard', color: '#A88845', cursor: 'pointer' }}>전체 보기 →</span>
          </div>
          <table style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead>
              <tr style={{ font: '500 11px/1 Pretendard', color: '#9CA3AF', textTransform: 'uppercase', letterSpacing: '.06em' }}>
                {['고인', '템플릿', '등록일', '방문수', '상태', ''].map(h => (
                  <th key={h} style={{ textAlign: 'left', padding: '12px 8px', borderBottom: '1px solid #F3F4F6' }}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {[
                { n: '故 김민서 님', t: '클래식', d: '2024.05.18', v: 1842, s: '공개' },
                { n: '故 이종현 님', t: '가든', d: '2024.04.22', v: 956, s: '공개' },
                { n: '故 박상희 님', t: '모던', d: '2024.03.10', v: 1232, s: '검토 중' },
                { n: '故 최은영 님', t: '미니멀', d: '2024.02.05', v: 480, s: '비공개' },
              ].map((r, i) => (
                <tr key={i} style={{ font: '400 13px/1.5 Pretendard', color: '#1F2937' }}>
                  <td style={{ padding: '14px 8px', borderBottom: '1px solid #F3F4F6', fontWeight: 500 }}>{r.n}</td>
                  <td style={{ padding: '14px 8px', borderBottom: '1px solid #F3F4F6' }}>
                    <span style={{ font: '500 11px/1 Pretendard', padding: '4px 8px', borderRadius: 4, background: 'rgba(199,166,91,.12)', color: '#A88845' }}>{r.t}</span>
                  </td>
                  <td style={{ padding: '14px 8px', borderBottom: '1px solid #F3F4F6', color: '#6B7280' }}>{r.d}</td>
                  <td style={{ padding: '14px 8px', borderBottom: '1px solid #F3F4F6' }}>{r.v.toLocaleString()}</td>
                  <td style={{ padding: '14px 8px', borderBottom: '1px solid #F3F4F6' }}>
                    <span style={{
                      font: '500 11px/1 Pretendard',
                      padding: '4px 8px', borderRadius: 999,
                      background: r.s === '공개' ? 'rgba(107,155,122,.14)' : r.s === '검토 중' ? 'rgba(212,162,76,.14)' : 'rgba(156,163,175,.14)',
                      color: r.s === '공개' ? '#3F7551' : r.s === '검토 중' ? '#A88845' : '#6B7280',
                    }}>● {r.s}</span>
                  </td>
                  <td style={{ padding: '14px 8px', borderBottom: '1px solid #F3F4F6', textAlign: 'right' }}>
                    <i className="ph ph-dots-three-vertical" style={{ color: '#9CA3AF', cursor: 'pointer' }}></i>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </main>
    </div>
  );
};

window.AdminDashboard = AdminDashboard;
