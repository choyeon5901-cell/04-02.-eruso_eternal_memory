/* 추모 메시지 작성 화면 — 촛불 보케 + 글래스 카드 */

const ScreenMessage = ({ onNav }) => {
  const [activeKeyword, setActiveKeyword] = React.useState('사랑합니다');
  const [text, setText] = React.useState('당신을 알게 된 모든 날이 선물이었습니다.\n잊지 않겠습니다. 그리고 계속 사랑하겠습니다.');
  const keywords = ['사랑합니다', '그리움', '영원히', '고맙습니다', '보고싶습니다', '잊지 않겠습니다', '편히 쉬세요', '늘 함께'];

  return (
    <div style={{
      minHeight: 'calc(100vh - 80px)',
      position: 'relative',
      background: `linear-gradient(rgba(31,53,86,0.65), rgba(31,53,86,0.85)), url(../../assets/bg-bokeh-candles.jpg) center/cover fixed`,
      padding: '64px 32px',
    }}>
      <div style={{ maxWidth: 960, margin: '0 auto' }}>
        <div style={{ textAlign: 'center', marginBottom: 36 }}>
          <ErusoOverline color="#C9A961">memorial message</ErusoOverline>
          <h1 style={{ font: '700 38px/1.25 Pretendard', color: '#F5F1E8', margin: '12px 0 12px', letterSpacing: '-0.022em' }}>
            추모 메시지 작성
          </h1>
          <ErusoGoldDivider width={60} style={{ margin: '0 auto 14px' }}/>
          <p style={{ font: '400 15px/1.65 Pretendard', color: 'rgba(245,241,232,0.78)', margin: 0 }}>
            故 김OO 님의 추모록에 따뜻한 마음을 남겨 주세요
          </p>
        </div>

        <ErusoCard glass style={{ padding: '32px', display: 'grid', gridTemplateColumns: '1fr 280px', gap: 32 }}>
          {/* LEFT: composer */}
          <div>
            <div style={{ font: '500 12px/1 Pretendard', color: '#6B7280', letterSpacing: '.06em', marginBottom: 10 }}>키워드 선택</div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 20 }}>
              {keywords.slice(0, 4).map(k => (
                <ErusoChip key={k} active={activeKeyword === k} onClick={() => setActiveKeyword(k)}>{k}</ErusoChip>
              ))}
            </div>

            <textarea
              value={text}
              onChange={e => setText(e.target.value)}
              style={{
                width: '100%', boxSizing: 'border-box', minHeight: 220,
                font: '400 16px/1.7 Pretendard, serif',
                padding: '20px 22px',
                borderRadius: 12,
                border: '1px solid rgba(31,53,86,.10)',
                background: 'rgba(255,255,255,0.65)',
                resize: 'none', outline: 'none',
                color: '#1F2937',
                letterSpacing: '-0.011em',
              }}
              placeholder="따뜻한 마음을 담아 메시지를 남겨 주세요…"
            />

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 14 }}>
              <div style={{ display: 'flex', gap: 8 }}>
                <button style={{ background: '#fff', border: '1px solid #E5E7EB', borderRadius: 8, padding: '8px 12px', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 6, font: '500 13px/1 Pretendard', color: '#4B5563' }}>
                  <i className="ph-light ph-microphone" style={{ fontSize: 15 }}></i> 음성으로 작성
                </button>
                <span style={{ font: '400 12px/1 Pretendard', color: '#6B7280', alignSelf: 'center' }}>{text.length} / 500</span>
              </div>
            </div>

            <div style={{ display: 'flex', gap: 10, marginTop: 22 }}>
              <ErusoButton style={{ flex: 1, justifyContent: 'center' }}>등록하기</ErusoButton>
              <ErusoButton kind="ghost" style={{ flex: 1, justifyContent: 'center' }}>임시 저장</ErusoButton>
              <ErusoButton kind="text" onClick={() => onNav('memorial-detail')}>취소</ErusoButton>
            </div>
          </div>

          {/* RIGHT: recommendations */}
          <div style={{ borderLeft: '1px solid rgba(31,53,86,.08)', paddingLeft: 28 }}>
            <div style={{ font: '500 12px/1 Pretendard', color: '#A88845', letterSpacing: '.12em', textTransform: 'uppercase', marginBottom: 12 }}>
              추천 표현
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 22 }}>
              {keywords.map(k => (
                <button key={k} onClick={() => setActiveKeyword(k)}
                  style={{
                    background: activeKeyword === k ? 'rgba(166,142,199,0.14)' : 'transparent',
                    border: '1px solid ' + (activeKeyword === k ? 'rgba(166,142,199,.4)' : 'rgba(31,53,86,.08)'),
                    borderRadius: 10,
                    padding: '10px 14px',
                    textAlign: 'left',
                    font: '400 14px/1.4 Pretendard',
                    color: activeKeyword === k ? '#A68EC7' : '#4B5563',
                    cursor: 'pointer',
                  }}>
                  {k}
                </button>
              ))}
            </div>
            <ErusoGoldDivider width="100%" style={{ marginBottom: 18 }}/>
            <div style={{ font: '400 13px/1.65 Pretendard', color: '#6B7280' }}>
              <i className="ph-light ph-info" style={{ marginRight: 6, color: '#A88845' }}></i>
              남기신 메시지는 가족 검토 후 추모록에 공개됩니다
            </div>
          </div>
        </ErusoCard>
      </div>
    </div>
  );
};

window.ScreenMessage = ScreenMessage;
