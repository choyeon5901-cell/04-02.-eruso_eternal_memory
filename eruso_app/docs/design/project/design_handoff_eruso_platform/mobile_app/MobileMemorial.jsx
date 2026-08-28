/* 모바일 추모관 상세 화면 */

const MobileMemorial = ({ onTap }) => {
  const [tab, setTab] = React.useState('book');
  return (
    <div style={{ height: '100%', overflow: 'auto', background: '#FAF8F5' }}>
      {/* HERO IMG */}
      <div style={{ position: 'relative', height: 260, background: `linear-gradient(180deg, rgba(31,53,86,.05), rgba(31,53,86,.7)), url(../../assets/template-classic.jpg) center/cover` }}>
        <button onClick={() => onTap('home')} style={{ position: 'absolute', top: 16, left: 16, width: 36, height: 36, borderRadius: '50%', background: 'rgba(255,255,255,.92)', border: 'none', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <i className="ph-light ph-arrow-left" style={{ fontSize: 18, color: '#1F2937' }}></i>
        </button>
        <button style={{ position: 'absolute', top: 16, right: 16, width: 36, height: 36, borderRadius: '50%', background: 'rgba(255,255,255,.92)', border: 'none', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <i className="ph-light ph-share-network" style={{ fontSize: 18, color: '#1F2937' }}></i>
        </button>
      </div>

      {/* PROFILE CARD (overlap) */}
      <div style={{ margin: '-50px 16px 0', padding: 20, background: '#fff', borderRadius: 16, boxShadow: '0 8px 24px rgba(31,53,86,.10)', display: 'flex', gap: 14, alignItems: 'flex-end', position: 'relative' }}>
        <div style={{ width: 74, height: 92, borderRadius: 10, overflow: 'hidden', boxShadow: '0 4px 14px rgba(31,53,86,.18)', flexShrink: 0, marginTop: -32 }}>
          <div style={{ width: '100%', height: '100%', background: `url(../../assets/chrysanthemum.jpg) center/cover` }}/>
        </div>
        <div style={{ flex: 1 }}>
          <div style={{ font: '500 10px/1 Pretendard', color: '#A88845', letterSpacing: '.14em', textTransform: 'uppercase', marginBottom: 4 }}>memorial</div>
          <div style={{ font: '700 18px/1.2 Pretendard', color: '#1F2937', marginBottom: 3 }}>故 김민서 님</div>
          <div style={{ font: '400 11px/1.4 Pretendard', color: '#6B7280' }}>1958.03.12 · 2024.05.18</div>
        </div>
      </div>

      {/* STATS */}
      <div style={{ margin: '12px 16px 0', padding: '14px 18px', background: '#fff', borderRadius: 14, display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 0 }}>
        {[['오늘', '24', '방문'], ['누적', '1,842', '방문'], ['추모록', '248', '메시지']].map(([l, n, s], i) => (
          <div key={l} style={{ textAlign: 'center', padding: '0 6px', borderRight: i < 2 ? '1px solid rgba(31,53,86,.06)' : 'none' }}>
            <div style={{ font: '400 10px/1 Pretendard', color: '#9CA3AF', marginBottom: 4 }}>{l}</div>
            <div style={{ font: '700 18px/1 Pretendard', color: '#1F2937', marginBottom: 2 }}>{n}</div>
            <div style={{ font: '400 10px/1 Pretendard', color: '#6B7280' }}>{s}</div>
          </div>
        ))}
      </div>

      {/* TABS */}
      <div style={{ margin: '20px 16px 0', display: 'flex', background: '#fff', borderRadius: 10, padding: 4, boxShadow: '0 4px 12px rgba(31,53,86,.04)' }}>
        {[
          { id: 'book', l: '추모록' },
          { id: 'photo', l: '사진첩' },
          { id: 'video', l: 'AI 영상' },
          { id: 'life', l: '삶' },
        ].map(t => (
          <button key={t.id} onClick={() => setTab(t.id)} style={{
            flex: 1, padding: '10px 6px',
            background: tab === t.id ? '#1F3556' : 'transparent',
            color: tab === t.id ? '#fff' : '#6B7280',
            border: 'none', borderRadius: 8,
            font: tab === t.id ? '600 12px/1 Pretendard' : '500 12px/1 Pretendard',
            cursor: 'pointer',
          }}>{t.l}</button>
        ))}
      </div>

      {/* TAB CONTENT */}
      {tab === 'book' && (
        <div style={{ padding: '16px 16px 100px' }}>
          {[
            { n: '이지영', m: '늘 따뜻한 미소로 맞아 주시던 모습이 그립습니다.', t: '3시간 전', c: '#A68EC7' },
            { n: '박준호', m: '평생 감사한 마음을 안고 살겠습니다.', t: '어제', c: '#8BA888' },
            { n: '최민수', m: '항상 응원해 주셨던 마음, 영원히 기억하겠습니다.', t: '2일 전', c: '#C9A0A0' },
          ].map((msg, i) => (
            <div key={i} style={{ padding: 16, background: '#fff', borderRadius: 14, marginBottom: 10, boxShadow: '0 3px 10px rgba(31,53,86,.04)' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
                <div style={{ width: 30, height: 30, borderRadius: '50%', background: msg.c, color: '#fff', font: '600 12px/1 Pretendard', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>{msg.n[0]}</div>
                <div style={{ flex: 1 }}>
                  <div style={{ font: '500 13px/1.2 Pretendard', color: '#1F2937' }}>{msg.n} 님</div>
                  <div style={{ font: '400 10px/1 Pretendard', color: '#9CA3AF', marginTop: 2 }}>{msg.t}</div>
                </div>
              </div>
              <p style={{ font: '400 13px/1.65 Pretendard, serif', color: '#3A3A3A', margin: 0, paddingLeft: 38 }}>{msg.m}</p>
            </div>
          ))}
        </div>
      )}

      {tab === 'photo' && (
        <div style={{ padding: '16px 16px 100px', display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 6 }}>
          {Array.from({ length: 9 }).map((_, i) => (
            <div key={i} style={{
              aspectRatio: '1',
              background: `url(${['../../assets/chrysanthemum.jpg', '../../assets/bg-memorial-park.jpg', '../../assets/template-garden.jpg'][i % 3]}) center/cover`,
              borderRadius: 8,
            }}/>
          ))}
        </div>
      )}

      {tab === 'video' && (
        <div style={{ padding: '16px 16px 100px' }}>
          {[1, 2].map(i => (
            <div key={i} style={{ background: '#fff', borderRadius: 14, overflow: 'hidden', marginBottom: 10, boxShadow: '0 3px 10px rgba(31,53,86,.04)' }}>
              <div style={{ position: 'relative', aspectRatio: '16/9', background: `url(../../assets/bg-bokeh-candles.jpg) center/cover` }}>
                <div style={{ position: 'absolute', inset: 0, background: 'rgba(31,53,86,.45)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <div style={{ width: 44, height: 44, borderRadius: '50%', background: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    <i className="ph-fill ph-play" style={{ fontSize: 16, color: '#304D73' }}></i>
                  </div>
                </div>
              </div>
              <div style={{ padding: 12 }}>
                <div style={{ font: '600 13px/1.3 Pretendard', color: '#1F2937' }}>추모 영상 #{i}</div>
                <div style={{ font: '400 11px/1.3 Pretendard', color: '#9CA3AF', marginTop: 2 }}>AI 생성 · 1:24</div>
              </div>
            </div>
          ))}
        </div>
      )}

      {tab === 'life' && (
        <div style={{ padding: '16px 16px 100px' }}>
          <div style={{ padding: 20, background: '#fff', borderRadius: 14 }}>
            <p style={{ font: '400 14px/1.85 Pretendard, serif', color: '#3A3A3A', margin: 0, letterSpacing: '-0.011em' }}>
              1958년 봄, 경상북도 안동에서 태어났습니다. 평생 음악과 정원을 사랑하셨고, 가족과 이웃들에게 따뜻한 미소로 다가가셨던 분입니다.
            </p>
          </div>
        </div>
      )}

      {/* FLOATING WRITE CTA */}
      <button onClick={() => onTap('message')} style={{
        position: 'fixed', bottom: 30, left: '50%', transform: 'translateX(-50%)',
        background: '#C7A65B', color: '#fff', border: 'none',
        padding: '14px 24px', borderRadius: 999,
        font: '600 14px/1 Pretendard', cursor: 'pointer',
        display: 'inline-flex', alignItems: 'center', gap: 8,
        boxShadow: '0 8px 24px rgba(199,166,91,.42)',
        zIndex: 5,
      }}>
        <i className="ph ph-pencil-line"></i> 메시지 남기기
      </button>
    </div>
  );
};

window.MobileMemorial = MobileMemorial;
