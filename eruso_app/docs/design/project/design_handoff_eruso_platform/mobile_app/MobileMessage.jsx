/* 모바일 메시지 작성 — 보케 배경 + 글래스 시트 */

const MobileMessage = ({ onTap }) => {
  const [text, setText] = React.useState('잊지 않겠습니다.\n늘 사랑하겠습니다.');
  const [active, setActive] = React.useState('사랑합니다');

  return (
    <div style={{
      height: '100%',
      position: 'relative', overflow: 'auto',
      background: `linear-gradient(rgba(31,53,86,.7), rgba(31,53,86,.88)), url(../../assets/bg-bokeh-candles.jpg) center/cover`,
    }}>
      {/* HEADER */}
      <div style={{ padding: '16px 20px', display: 'flex', alignItems: 'center', gap: 14, color: '#F5F1E8' }}>
        <button onClick={() => onTap('home')} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#F5F1E8', padding: 4 }}>
          <i className="ph-light ph-arrow-left" style={{ fontSize: 22 }}></i>
        </button>
        <div style={{ flex: 1 }}>
          <div style={{ font: '500 10px/1 Pretendard', letterSpacing: '.18em', color: '#C9A961', textTransform: 'uppercase', marginBottom: 4 }}>memorial</div>
          <div style={{ font: '600 16px/1.2 Pretendard', color: '#F5F1E8' }}>추모 메시지 작성</div>
        </div>
      </div>

      {/* GLASS SHEET */}
      <div style={{
        margin: '12px 20px 80px',
        padding: 22,
        background: 'rgba(255,255,255,0.92)',
        backdropFilter: 'blur(24px) saturate(140%)',
        borderRadius: 20,
        border: '1px solid rgba(255,255,255,.55)',
        boxShadow: '0 8px 32px rgba(0,0,0,.18), inset 0 1px 0 rgba(255,255,255,.7)',
      }}>
        <div style={{ font: '500 11px/1 Pretendard', color: '#A88845', letterSpacing: '.12em', textTransform: 'uppercase', marginBottom: 10 }}>
          故 김OO 님께
        </div>
        <textarea
          value={text}
          onChange={e => setText(e.target.value)}
          style={{
            width: '100%', boxSizing: 'border-box', minHeight: 140,
            font: '400 15px/1.7 Pretendard, serif',
            padding: 0,
            border: 'none',
            background: 'transparent',
            resize: 'none', outline: 'none',
            color: '#1F2937',
            letterSpacing: '-0.011em',
          }}/>
        <div style={{ height: 1, background: 'linear-gradient(90deg, transparent, #C7A65B, transparent)', margin: '12px 0' }}/>
        <div style={{ font: '500 11px/1 Pretendard', color: '#9CA3AF', letterSpacing: '.06em', marginBottom: 8 }}>추천 표현</div>
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 18 }}>
          {['사랑합니다', '그리움', '영원히', '고맙습니다', '보고싶습니다'].map(k => (
            <button key={k} onClick={() => setActive(k)} style={{
              font: '500 12px/1 Pretendard',
              padding: '7px 12px', borderRadius: 999,
              border: active === k ? 'none' : '1px solid #E5E7EB',
              background: active === k ? '#A68EC7' : '#fff',
              color: active === k ? '#fff' : '#4B5563',
              cursor: 'pointer',
              boxShadow: active === k ? '0 3px 10px rgba(166,142,199,.32)' : 'none',
            }}>{k}</button>
          ))}
        </div>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 14 }}>
          <button style={{ flex: 1, background: '#fff', border: '1px solid #E5E7EB', borderRadius: 10, padding: '10px 12px', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 6, font: '500 12px/1 Pretendard', color: '#4B5563', cursor: 'pointer' }}>
            <i className="ph-light ph-microphone" style={{ fontSize: 14 }}></i> 음성으로 작성
          </button>
        </div>
        <button onClick={() => onTap('home')} style={{
          width: '100%', padding: '14px', borderRadius: 12,
          background: '#C7A65B', color: '#fff', border: 'none',
          font: '600 14px/1 Pretendard', cursor: 'pointer',
          boxShadow: '0 4px 14px rgba(199,166,91,.32)',
        }}>등록하기</button>
      </div>
    </div>
  );
};

window.MobileMessage = MobileMessage;
