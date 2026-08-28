/* AI 추모 콘텐츠 생성 화면 — Stepper + 3열 카드 */

const ScreenAI = ({ onNav }) => {
  const [step, setStep] = React.useState(2); // 0:upload, 1:text, 2:style, 3:done
  const [style, setStyle] = React.useState('classic');
  const steps = ['사진 업로드', '문구 작성', '스타일 선택', '생성 완료'];

  return (
    <div style={{ background: '#E8EDF2', minHeight: 'calc(100vh - 80px)' }}>
      {/* HEADER */}
      <div style={{ background: '#fff', padding: '24px 32px', borderBottom: '1px solid rgba(31,53,86,.06)' }}>
        <div style={{ maxWidth: 1200, margin: '0 auto', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div>
            <ErusoOverline>ai content</ErusoOverline>
            <h1 style={{ font: '700 28px/1.25 Pretendard', color: '#1F2937', margin: '6px 0 4px', letterSpacing: '-0.018em' }}>
              AI 추모 콘텐츠 생성
            </h1>
            <p style={{ font: '400 14px/1.5 Pretendard', color: '#6B7280', margin: 0 }}>
              사진 업로드, 문구 작성, 스타일 선택을 통해 감성적인 추모 콘텐츠를 생성합니다
            </p>
          </div>
          <div style={{ display: 'flex', gap: 10 }}>
            <ErusoButton kind="ghost" onClick={() => onNav('home')}>취소</ErusoButton>
            <ErusoButton kind="navy" icon="ph ph-sparkle" onClick={() => onNav('ai-preview')}>AI 콘텐츠 생성</ErusoButton>
          </div>
        </div>
      </div>

      {/* STEPPER */}
      <div style={{ background: '#fff', padding: '0 32px 28px', borderBottom: '1px solid rgba(31,53,86,.06)' }}>
        <div style={{ maxWidth: 800, margin: '0 auto', display: 'flex', alignItems: 'center' }}>
          {steps.map((s, i) => (
            <React.Fragment key={i}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, flex: '0 0 auto' }} onClick={() => setStep(i)}>
                <div style={{
                  width: 32, height: 32, borderRadius: 999,
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  font: '600 13px/1 Pretendard',
                  background: i < step ? '#304D73' : i === step ? '#C7A65B' : '#fff',
                  color: i <= step ? '#fff' : '#9CA3AF',
                  border: i > step ? '1px solid #D1D5DB' : 'none',
                  boxShadow: i === step ? '0 0 0 4px rgba(199,166,91,.18)' : 'none',
                  cursor: 'pointer',
                }}>
                  {i < step ? <i className="ph-fill ph-check" style={{ fontSize: 14 }}></i> : (i + 1)}
                </div>
                <div style={{ font: '500 13px/1 Pretendard',
                  color: i === step ? '#1F2937' : i < step ? '#304D73' : '#9CA3AF',
                  fontWeight: i === step ? 600 : 500,
                }}>{s}</div>
              </div>
              {i < steps.length - 1 && (
                <div style={{ flex: 1, height: 2, background: i < step ? '#304D73' : '#D1D5DB', margin: '0 14px' }}/>
              )}
            </React.Fragment>
          ))}
        </div>
      </div>

      {/* 3-COLUMN CARDS */}
      <div style={{ padding: '40px 32px 60px' }}>
        <div style={{ maxWidth: 1200, margin: '0 auto', display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 24 }}>
          {/* 1. 사진 업로드 */}
          <ErusoCard style={{ padding: 28 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 18 }}>
              <div style={{ width: 36, height: 36, borderRadius: 10, background: 'rgba(48,77,115,.08)', color: '#304D73', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <i className="ph-light ph-images" style={{ fontSize: 18 }}></i>
              </div>
              <h3 style={{ font: '600 17px/1.3 Pretendard', color: '#1F2937', margin: 0 }}>사진 업로드</h3>
            </div>
            <div style={{
              borderRadius: 12,
              border: '2px dashed rgba(48,77,115,.18)',
              background: '#FAF8F5',
              padding: '36px 20px',
              textAlign: 'center',
              marginBottom: 14,
            }}>
              <i className="ph-light ph-cloud-arrow-up" style={{ fontSize: 36, color: '#A88845' }}></i>
              <div style={{ font: '500 14px/1.5 Pretendard', color: '#1F2937', marginTop: 10 }}>사진을 끌어다 놓거나</div>
              <div style={{ font: '400 13px/1.5 Pretendard', color: '#6B7280', marginTop: 2 }}>최대 12장까지 업로드 가능합니다</div>
              <button style={{ marginTop: 12, background: '#fff', border: '1px solid #E5E7EB', borderRadius: 8, padding: '8px 16px', font: '500 13px/1 Pretendard', color: '#304D73', cursor: 'pointer' }}>파일 선택</button>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 6 }}>
              {[1,2,3].map(i => (
                <div key={i} style={{ aspectRatio: '1', background: `url(../../assets/chrysanthemum.jpg) center/cover`, borderRadius: 6, opacity: i === 1 ? 1 : 0.4 }}/>
              ))}
              <div style={{ aspectRatio: '1', background: '#F3F4F6', borderRadius: 6, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#9CA3AF' }}>
                <i className="ph ph-plus"></i>
              </div>
            </div>
          </ErusoCard>

          {/* 2. 문구 작성 */}
          <ErusoCard style={{ padding: 28, border: '2px solid #C7A65B' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 18 }}>
              <div style={{ width: 36, height: 36, borderRadius: 10, background: 'rgba(199,166,91,.14)', color: '#A88845', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <i className="ph-light ph-pencil-line" style={{ fontSize: 18 }}></i>
              </div>
              <h3 style={{ font: '600 17px/1.3 Pretendard', color: '#1F2937', margin: 0 }}>문구 작성</h3>
              <span style={{ marginLeft: 'auto', font: '500 11px/1 Pretendard', padding: '4px 8px', borderRadius: 4, background: 'rgba(199,166,91,.14)', color: '#A88845' }}>진행 중</span>
            </div>
            <textarea
              defaultValue={'당신의 모든 날이 우리에게 선물이었습니다.\n그 따뜻한 미소를 영원히 기억하겠습니다.'}
              style={{
                width: '100%', boxSizing: 'border-box', minHeight: 160,
                font: '400 15px/1.7 Pretendard',
                padding: '14px 16px',
                borderRadius: 10,
                border: '1px solid #E5E7EB',
                background: '#FAF8F5',
                resize: 'none', outline: 'none',
                marginBottom: 12,
                letterSpacing: '-0.011em',
              }}
            />
            <div style={{ font: '500 11px/1 Pretendard', color: '#9CA3AF', marginBottom: 8, letterSpacing: '.06em' }}>추천 표현</div>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {['사랑합니다', '그리움', '영원히', '고맙습니다'].map(k => (
                <span key={k} style={{ font: '500 12px/1 Pretendard', padding: '6px 10px', borderRadius: 999, background: 'rgba(166,142,199,.12)', color: '#A68EC7', cursor: 'pointer' }}>+ {k}</span>
              ))}
            </div>
          </ErusoCard>

          {/* 3. 스타일 선택 */}
          <ErusoCard style={{ padding: 28 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 18 }}>
              <div style={{ width: 36, height: 36, borderRadius: 10, background: 'rgba(48,77,115,.08)', color: '#304D73', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <i className="ph-light ph-palette" style={{ fontSize: 18 }}></i>
              </div>
              <h3 style={{ font: '600 17px/1.3 Pretendard', color: '#1F2937', margin: 0 }}>스타일 선택</h3>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
              {[
                { id: 'classic', n: '클래식', img: '../../assets/template-classic.jpg' },
                { id: 'modern', n: '모던', img: '../../assets/template-modern.jpg' },
                { id: 'garden', n: '가든', img: '../../assets/template-garden.jpg' },
                { id: 'minimal', n: '미니멀', img: '../../assets/template-minimal.jpg' },
              ].map(s => (
                <div key={s.id} onClick={() => setStyle(s.id)} style={{
                  borderRadius: 10, overflow: 'hidden', cursor: 'pointer',
                  border: style === s.id ? '2px solid #C7A65B' : '2px solid transparent',
                  position: 'relative',
                }}>
                  <div style={{ aspectRatio: '4/5', background: `url(${s.img}) center/cover` }}/>
                  <div style={{ padding: '6px 8px', font: '500 12px/1 Pretendard', color: '#1F2937', background: '#fff' }}>{s.n}</div>
                  {style === s.id && (
                    <div style={{ position: 'absolute', top: 6, right: 6, width: 22, height: 22, borderRadius: '50%', background: '#C7A65B', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                      <i className="ph-fill ph-check" style={{ fontSize: 12 }}></i>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </ErusoCard>
        </div>
      </div>
    </div>
  );
};

window.ScreenAI = ScreenAI;
