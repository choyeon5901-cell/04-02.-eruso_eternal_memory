/* 메인 홈 / 랜딩 페이지 */

const ScreenHome = ({ onNav }) => {
  return (
    <div>
      {/* ============ HERO ============ */}
      <section style={{
        position: 'relative',
        background: 'linear-gradient(135deg, #1F3556 0%, #2C4A6B 60%, #3D5A80 100%)',
        padding: '88px 32px 100px',
        overflow: 'hidden',
        color: '#F5F1E8',
      }}>
        {/* 골드 라디얼 글로우 */}
        <div style={{ position: 'absolute', inset: 0, background: 'radial-gradient(ellipse at 78% 30%, rgba(199,166,91,0.18) 0%, transparent 55%)' }}/>
        {/* 보케 오버레이 */}
        <div style={{ position: 'absolute', inset: 0, opacity: 0.18,
          background: 'url(../../assets/bg-bokeh-candles.jpg) center/cover',
          mixBlendMode: 'screen' }}/>

        <div style={{ position: 'relative', maxWidth: 1200, margin: '0 auto' }}>
          <ErusoOverline color="#C9A961">eternal memory · 영원의 기억</ErusoOverline>
          <h1 style={{
            font: '700 60px/1.18 Pretendard, sans-serif',
            letterSpacing: '-0.026em',
            color: '#F5F1E8',
            margin: '16px 0 20px',
            maxWidth: 780,
          }}>
            기억은 가장 오래된<br/>사랑의 모습입니다
          </h1>
          <ErusoGoldDivider width={80} style={{ margin: '0 0 24px' }}/>
          <p style={{
            font: '400 17px/1.75 Pretendard, sans-serif',
            color: 'rgba(245,241,232,0.82)',
            maxWidth: 540,
            margin: '0 0 38px',
            letterSpacing: '-0.011em',
          }}>
            이루소는 사랑하는 이를 위한 디지털 추모의 자리입니다.<br/>
            가족이 모은 사진과 마음을, AI가 영원의 콘텐츠로 곁에 둡니다.
          </p>
          <div style={{ display: 'flex', gap: 12 }}>
            <ErusoButton onClick={() => onNav('templates')} icon="ph ph-flower" style={{ fontSize: 15, padding: '15px 28px', minHeight: 52 }}>
              추모관 개설하기
            </ErusoButton>
            <ErusoButton kind="ghost" onClick={() => onNav('memorials')}
              style={{ fontSize: 15, padding: '15px 28px', minHeight: 52, background: 'rgba(255,255,255,0.08)', border: '1px solid rgba(245,241,232,0.32)', color: '#F5F1E8' }}>
              추모관 둘러보기
            </ErusoButton>
          </div>
        </div>
      </section>

      {/* ============ FEATURE 3 COLUMN ============ */}
      <section style={{ background: '#FAF8F5', padding: '80px 32px' }}>
        <div style={{ maxWidth: 1200, margin: '0 auto' }}>
          <div style={{ textAlign: 'center', marginBottom: 56 }}>
            <ErusoOverline>service</ErusoOverline>
            <h2 style={{ font: '600 34px/1.3 Pretendard, sans-serif', color: '#1F2937', margin: '10px 0 14px', letterSpacing: '-0.02em' }}>
              마음을 영원에 두는 세 가지 방법
            </h2>
            <ErusoGoldDivider width={48} style={{ margin: '0 auto' }}/>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 24 }}>
            {[
              { ic: 'ph-light ph-sparkle', t: 'AI 추모 콘텐츠', d: '사진과 문구를 올려 주시면, 고인의 모습을 닮은 감성적인 추모 콘텐츠로 정성껏 빚어 드립니다.', cta: 'AI 콘텐츠 만들기', go: 'ai' },
              { ic: 'ph-light ph-flower', t: '네 가지 추모관 양식', d: '클래식, 모던, 가든, 미니멀 — 고인의 결을 가장 잘 담아낼 양식을 골라 주세요.', cta: '양식 살펴보기', go: 'templates' },
              { ic: 'ph-light ph-house-line', t: '프라이빗 부스', d: '가족이 한자리에 모여 조용히 추모할 수 있도록, 독립된 공간을 마련해 두었습니다.', cta: '방문 예약', go: 'reservation' },
            ].map((f, i) => (
              <ErusoCard key={i} style={{ padding: 32 }}>
                <div style={{
                  width: 56, height: 56, borderRadius: 14,
                  background: 'linear-gradient(135deg, rgba(199,166,91,0.12), rgba(199,166,91,0.04))',
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  marginBottom: 20,
                }}>
                  <i className={f.ic} style={{ fontSize: 26, color: '#C7A65B' }}></i>
                </div>
                <h3 style={{ font: '600 20px/1.3 Pretendard', color: '#1F2937', margin: '0 0 10px', letterSpacing: '-0.012em' }}>{f.t}</h3>
                <p style={{ font: '400 14px/1.7 Pretendard', color: '#4B5563', margin: '0 0 18px' }}>{f.d}</p>
                <button onClick={() => onNav(f.go)} style={{ background: 'none', border: 'none', font: '500 13px/1 Pretendard', color: '#304D73', padding: 0, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                  {f.cta} <i className="ph ph-arrow-right" style={{ fontSize: 14 }}></i>
                </button>
              </ErusoCard>
            ))}
          </div>
        </div>
      </section>

      {/* ============ RECENT MEMORIALS ============ */}
      <section style={{ background: '#F7F5F2', padding: '80px 32px' }}>
        <div style={{ maxWidth: 1200, margin: '0 auto' }}>
          <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', marginBottom: 36 }}>
            <div>
              <ErusoOverline>recent</ErusoOverline>
              <h2 style={{ font: '600 28px/1.3 Pretendard, sans-serif', color: '#1F2937', margin: '8px 0 0', letterSpacing: '-0.016em' }}>
                많은 마음이 머무는 추모관
              </h2>
            </div>
            <button onClick={() => onNav('memorials')} style={{ background: 'none', border: 'none', font: '500 14px/1 Pretendard', color: '#304D73', cursor: 'pointer' }}>전체 보기 →</button>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 20 }}>
            {[
              { n: '故 김OO 님', d: '2024.05.18', v: 248, img: '../../assets/template-classic.jpg', t: '클래식' },
              { n: '故 이OO 님', d: '2024.04.22', v: 156, img: '../../assets/template-garden.jpg', t: '가든' },
              { n: '故 박OO 님', d: '2024.03.10', v: 312, img: '../../assets/template-modern.jpg', t: '모던' },
              { n: '故 최OO 님', d: '2024.02.05', v: 98, img: '../../assets/template-minimal.jpg', t: '미니멀' },
            ].map((m, i) => (
              <ErusoCard key={i} onClick={() => onNav('memorial-detail')} style={{ overflow: 'hidden', padding: 0 }}>
                <div style={{ aspectRatio: '4/3', background: `url(${m.img}) center/cover` }}/>
                <div style={{ padding: 18 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 6 }}>
                    <h4 style={{ font: '600 16px/1.3 Pretendard', color: '#1F2937', margin: 0, letterSpacing: '-0.01em' }}>{m.n}</h4>
                    <span style={{ font: '500 10px/1 Pretendard', padding: '4px 8px', borderRadius: 4, background: 'rgba(199,166,91,0.12)', color: '#A88845' }}>{m.t}</span>
                  </div>
                  <div style={{ font: '400 12px/1.5 Pretendard', color: '#6B7280', display: 'flex', justifyContent: 'space-between' }}>
                    <span>{m.d}</span>
                    <span>방문 {m.v}</span>
                  </div>
                </div>
              </ErusoCard>
            ))}
          </div>
        </div>
      </section>

      {/* ============ FINAL CTA ============ */}
      <section style={{
        position: 'relative',
        padding: '88px 32px',
        background: `linear-gradient(rgba(31,53,86,0.78), rgba(31,53,86,0.88)), url(../../assets/bg-memorial-park.jpg) center/cover`,
        textAlign: 'center',
        color: '#F5F1E8',
      }}>
        <ErusoOverline color="#C9A961">join us</ErusoOverline>
        <h2 style={{ font: '700 40px/1.3 Pretendard', color: '#F5F1E8', margin: '12px 0 14px', letterSpacing: '-0.022em' }}>
          잊지 않는 일은 가장 깊은 사랑입니다
        </h2>
        <ErusoGoldDivider width={56} style={{ margin: '0 auto 18px' }}/>
        <p style={{ font: '400 16px/1.7 Pretendard', color: 'rgba(245,241,232,0.82)', maxWidth: 500, margin: '0 auto 32px', letterSpacing: '-0.011em' }}>
          이루소가 사랑하는 이의 자리를 정성껏 마련합니다.<br/>
          처음이라도 괜찮습니다. 가족과 함께 천천히 만들어 가세요.
        </p>
        <ErusoButton onClick={() => onNav('templates')} style={{ padding: '15px 32px', minHeight: 52, fontSize: 15 }}>
          추모관 개설하기
        </ErusoButton>
      </section>

      <ErusoFooter />
    </div>
  );
};

window.ScreenHome = ScreenHome;
