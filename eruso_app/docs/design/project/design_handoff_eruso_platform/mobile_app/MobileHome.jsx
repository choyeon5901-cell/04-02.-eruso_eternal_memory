/* 모바일 홈 화면 — 추천 추모관 + 부스 예약 바로가기 */

const MobileHome = ({ onTap }) => {
  return (
    <div style={{ height: '100%', overflow: 'auto', background: '#FAF8F5', font: '400 14px/1.5 Pretendard, sans-serif' }}>
      {/* HERO */}
      <div style={{
        background: 'linear-gradient(135deg, #1F3556 0%, #2C4A6B 60%, #3D5A80 100%)',
        padding: '20px 20px 28px',
        color: '#F5F1E8',
        position: 'relative', overflow: 'hidden',
      }}>
        <div style={{ position: 'absolute', inset: 0, opacity: 0.18, background: 'url(../../assets/bg-bokeh-candles.jpg) center/cover', mixBlendMode: 'screen' }}/>
        <div style={{ position: 'relative' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 18 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <img src="../../assets/logo-mark.svg" style={{ width: 28, height: 28 }}/>
              <div style={{ font: '600 16px/1 Pretendard', color: '#F5F1E8' }}>eruso</div>
            </div>
            <i className="ph-light ph-bell" style={{ fontSize: 20, color: '#F5F1E8' }}></i>
          </div>
          <div style={{ font: '500 11px/1 Pretendard', letterSpacing: '.18em', color: '#C9A961', textTransform: 'uppercase', marginBottom: 8 }}>
            eternal memory
          </div>
          <div style={{ font: '700 22px/1.3 Pretendard', color: '#F5F1E8', letterSpacing: '-0.02em' }}>
            안녕하세요, 김민서 님<br/>오늘도 따뜻한 하루입니다
          </div>
        </div>
      </div>

      {/* QUICK ACTIONS */}
      <div style={{ padding: '20px 20px 0', marginTop: -16 }}>
        <div style={{ background: '#fff', borderRadius: 16, padding: 14, boxShadow: '0 8px 24px rgba(31,53,86,.08)', display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 4 }}>
          {[
            { ic: 'ph-light ph-sparkle', l: 'AI 콘텐츠', go: 'ai' },
            { ic: 'ph-light ph-pencil-line', l: '메시지', go: 'message' },
            { ic: 'ph-light ph-calendar', l: '예약', go: 'reservation' },
            { ic: 'ph-light ph-house-line', l: '내 추모관', go: 'dashboard' },
          ].map(a => (
            <button key={a.l} onClick={() => onTap(a.go)} style={{
              background: 'none', border: 'none', cursor: 'pointer',
              display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6, padding: '12px 4px',
            }}>
              <div style={{ width: 44, height: 44, borderRadius: 12, background: 'rgba(199,166,91,.12)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <i className={a.ic} style={{ fontSize: 20, color: '#A88845' }}></i>
              </div>
              <div style={{ font: '500 11px/1 Pretendard', color: '#1F2937' }}>{a.l}</div>
            </button>
          ))}
        </div>
      </div>

      {/* RECENT MEMORIALS */}
      <div style={{ padding: '24px 20px 8px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 14 }}>
          <h3 style={{ font: '600 16px/1.3 Pretendard', color: '#1F2937', margin: 0, letterSpacing: '-0.01em' }}>최근 방문한 추모관</h3>
          <span style={{ font: '500 12px/1 Pretendard', color: '#A88845' }}>전체 →</span>
        </div>
        {[
          { n: '故 김민서 님', d: '2024.05.18', img: '../../assets/template-classic.jpg' },
          { n: '故 이종현 님', d: '2024.04.22', img: '../../assets/template-garden.jpg' },
        ].map((m, i) => (
          <div key={i} onClick={() => onTap('memorial')} style={{
            display: 'flex', gap: 14, padding: 14, background: '#fff', borderRadius: 14,
            marginBottom: 10, boxShadow: '0 4px 12px rgba(31,53,86,.04)',
          }}>
            <div style={{ width: 64, height: 64, borderRadius: 10, background: `url(${m.img}) center/cover`, flexShrink: 0 }}/>
            <div style={{ flex: 1 }}>
              <div style={{ font: '600 15px/1.3 Pretendard', color: '#1F2937', marginBottom: 3 }}>{m.n}</div>
              <div style={{ font: '400 12px/1.4 Pretendard', color: '#6B7280', marginBottom: 6 }}>{m.d}</div>
              <div style={{ display: 'flex', gap: 8, font: '400 11px/1 Pretendard', color: '#9CA3AF', alignItems: 'center' }}>
                <span><i className="ph-light ph-chat-circle" style={{ marginRight: 3 }}></i>248</span>
                <span>·</span>
                <span>방문 1,842</span>
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* BOOTH CTA */}
      <div style={{ padding: '12px 20px 100px' }}>
        <div onClick={() => onTap('reservation')} style={{
          background: `linear-gradient(135deg, rgba(31,53,86,.92), rgba(48,77,115,.82)), url(../../assets/bg-memorial-park.jpg) center/cover`,
          borderRadius: 16, padding: 22, color: '#F5F1E8', position: 'relative', overflow: 'hidden',
        }}>
          <div style={{ font: '500 11px/1 Pretendard', letterSpacing: '.18em', color: '#C9A961', textTransform: 'uppercase', marginBottom: 8 }}>
            private booth
          </div>
          <div style={{ font: '600 18px/1.3 Pretendard', marginBottom: 6 }}>가족과 함께 모이는<br/>프라이빗 부스</div>
          <div style={{ font: '400 12px/1.5 Pretendard', color: 'rgba(245,241,232,.78)', marginBottom: 14 }}>
            독립된 공간에서 조용히 추모하는 시간을 가져 보세요
          </div>
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '8px 14px', background: '#C7A65B', borderRadius: 999, font: '500 12px/1 Pretendard' }}>
            예약하기 <i className="ph ph-arrow-right" style={{ fontSize: 12 }}></i>
          </div>
        </div>
      </div>
    </div>
  );
};

window.MobileHome = MobileHome;
