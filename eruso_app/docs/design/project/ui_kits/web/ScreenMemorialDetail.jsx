/* 공개 추모관 상세 페이지 */

const ScreenMemorialDetail = ({ onNav }) => {
  const [tab, setTab] = React.useState('book');
  return (
    <div style={{ background: '#FAF8F5', minHeight: 'calc(100vh - 80px)' }}>
      {/* HERO */}
      <section style={{
        position: 'relative',
        height: 320,
        background: `linear-gradient(180deg, rgba(31,53,86,0.05), rgba(31,53,86,0.55)), url(../../assets/template-classic.jpg) center/cover`,
        padding: '32px',
      }}>
      </section>

      {/* MAIN */}
      <section style={{ padding: '0 32px', maxWidth: 1200, margin: '-100px auto 0', position: 'relative' }}>
        <ErusoCard style={{ padding: 36, display: 'flex', gap: 28, alignItems: 'flex-end' }}>
          <div style={{ width: 160, height: 200, borderRadius: 12, overflow: 'hidden', boxShadow: '0 8px 24px rgba(31,53,86,.18)', flexShrink: 0 }}>
            <div style={{ width: '100%', height: '100%', background: `url(../../assets/chrysanthemum.jpg) center/cover` }}/>
          </div>
          <div style={{ flex: 1 }}>
            <ErusoOverline>memorial</ErusoOverline>
            <h1 style={{ font: '700 36px/1.2 Pretendard', color: '#1F2937', margin: '8px 0 6px', letterSpacing: '-0.022em' }}>
              故 김민서 님
            </h1>
            <div style={{ font: '400 15px/1.5 Pretendard', color: '#6B7280', marginBottom: 12 }}>
              1958. 03. 12 — 2024. 05. 18 · 향년 66세
            </div>
            <ErusoGoldDivider width={60} style={{ marginBottom: 16 }}/>
            <p style={{ font: '400 15px/1.7 Pretendard, serif', color: '#3A3A3A', margin: 0, maxWidth: 540 }}>
              "오늘을 사랑하라" — 평생 가족과 이웃에게 따뜻한 미소로 다가가셨던 분. 음악과 정원을 사랑하셨습니다.
            </p>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10, alignItems: 'flex-end' }}>
            <ErusoButton onClick={() => onNav('message')} icon="ph ph-pencil-line">메시지 남기기</ErusoButton>
            <ErusoButton kind="ghost" icon="ph-light ph-share-network">공유하기</ErusoButton>
            <div style={{ font: '400 12px/1.5 Pretendard', color: '#9CA3AF' }}>오늘 방문 24명 · 누적 1,842명</div>
          </div>
        </ErusoCard>

        {/* TABS */}
        <div style={{ display: 'flex', gap: 4, marginTop: 36, borderBottom: '1px solid rgba(31,53,86,.08)' }}>
          {[
            { id: 'book', l: '추모록', n: 248 },
            { id: 'photos', l: '사진첩', n: 32 },
            { id: 'video', l: 'AI 콘텐츠', n: 4 },
            { id: 'life', l: '삶의 이야기', n: null },
          ].map(t => (
            <button key={t.id} onClick={() => setTab(t.id)} style={{
              background: 'transparent', border: 'none',
              padding: '16px 20px', cursor: 'pointer',
              font: '500 14px/1 Pretendard',
              color: tab === t.id ? '#304D73' : '#6B7280',
              fontWeight: tab === t.id ? 600 : 500,
              borderBottom: tab === t.id ? '2px solid #C7A65B' : '2px solid transparent',
            }}>
              {t.l}{t.n != null && <span style={{ marginLeft: 6, color: '#9CA3AF', fontSize: 12 }}>{t.n}</span>}
            </button>
          ))}
        </div>

        {/* TAB CONTENT */}
        {tab === 'book' && (
          <div style={{ padding: '32px 0', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
            {[
              { n: '이지영', m: '늘 따뜻한 미소로 맞아 주시던 모습이 그립습니다. 천상에서 평안하시길 기도합니다.', t: '3시간 전', c: '#A68EC7' },
              { n: '박준호', m: '평생 감사한 마음을 안고 살겠습니다. 어머니께서 가르쳐주신 사랑을 잊지 않겠습니다.', t: '어제', c: '#8BA888' },
              { n: '최민수', m: '항상 응원해 주셨던 마음, 영원히 기억하겠습니다.', t: '2일 전', c: '#C9A0A0' },
              { n: '김서연', m: '어머니, 보고싶습니다. 그곳에서 평안히 쉬세요.', t: '3일 전', c: '#C9A961' },
            ].map((msg, i) => (
              <ErusoCard key={i} style={{ padding: 22 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 12 }}>
                  <div style={{ width: 36, height: 36, borderRadius: '50%', background: msg.c, color: '#fff', font: '600 14px/1 Pretendard', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>{msg.n[0]}</div>
                  <div>
                    <div style={{ font: '500 14px/1.3 Pretendard', color: '#1F2937' }}>{msg.n} 님</div>
                    <div style={{ font: '400 11px/1.3 Pretendard', color: '#9CA3AF' }}>{msg.t}</div>
                  </div>
                </div>
                <p style={{ font: '400 14px/1.7 Pretendard, serif', color: '#3A3A3A', margin: 0, letterSpacing: '-0.011em' }}>{msg.m}</p>
              </ErusoCard>
            ))}
          </div>
        )}

        {tab === 'photos' && (
          <div style={{ padding: '32px 0', display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 12 }}>
            {Array.from({ length: 12 }).map((_, i) => (
              <div key={i} style={{
                aspectRatio: '1',
                background: `url(${['../../assets/chrysanthemum.jpg', '../../assets/bg-memorial-park.jpg', '../../assets/template-garden.jpg', '../../assets/template-classic.jpg'][i % 4]}) center/cover`,
                borderRadius: 12,
              }}/>
            ))}
          </div>
        )}

        {tab === 'video' && (
          <div style={{ padding: '32px 0', display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 16 }}>
            {[1,2,3,4].map(i => (
              <ErusoCard key={i} style={{ overflow: 'hidden', padding: 0 }}>
                <div style={{ position: 'relative', aspectRatio: '16/9', background: `url(../../assets/bg-bokeh-candles.jpg) center/cover` }}>
                  <div style={{ position: 'absolute', inset: 0, background: 'rgba(31,53,86,.45)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    <div style={{ width: 56, height: 56, borderRadius: '50%', background: 'rgba(255,255,255,.92)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                      <i className="ph-fill ph-play" style={{ fontSize: 20, color: '#304D73' }}></i>
                    </div>
                  </div>
                </div>
                <div style={{ padding: 14 }}>
                  <div style={{ font: '600 14px/1.3 Pretendard', color: '#1F2937' }}>추모 영상 #{i}</div>
                  <div style={{ font: '400 12px/1.4 Pretendard', color: '#6B7280', marginTop: 3 }}>AI 생성 · 2024.06.{10+i}</div>
                </div>
              </ErusoCard>
            ))}
          </div>
        )}

        {tab === 'life' && (
          <div style={{ padding: '32px 0' }}>
            <ErusoCard style={{ padding: 36, maxWidth: 720, margin: '0 auto' }}>
              <p style={{ font: '400 16px/1.85 Pretendard, serif', color: '#3A3A3A', letterSpacing: '-0.011em' }}>
                1958년 봄, 경상북도 안동의 한 마을에서 태어났습니다. 어린 시절부터 음악을 사랑하셨던 그녀는 바이올린을 배워 평생의 친구로 삼으셨습니다.
              </p>
              <ErusoGoldDivider width={60} style={{ margin: '24px 0' }}/>
              <p style={{ font: '400 16px/1.85 Pretendard, serif', color: '#3A3A3A', letterSpacing: '-0.011em' }}>
                결혼 후에는 가족을 위해 정원을 가꾸셨고, 그 정원은 이웃들에게도 위로의 공간이 되었습니다. "오늘을 사랑하라"는 좌우명처럼, 매일을 충실히 살아가신 분입니다.
              </p>
            </ErusoCard>
          </div>
        )}
      </section>

      <ErusoFooter />
    </div>
  );
};

window.ScreenMemorialDetail = ScreenMemorialDetail;
