/* AI 결과 미리보기 — 생성 완료 후 결과 확인 / 재생성 / 저장 / 공유 */

const ScreenAIPreview = ({ onNav }) => {
  const [variant, setVariant] = React.useState(0);
  const variants = [
    { img: '../../assets/template-classic.jpg', t: '클래식', l: '세피아 톤의 격조' },
    { img: '../../assets/template-garden.jpg',  t: '가든',   l: '수채화 보태니컬' },
    { img: '../../assets/template-modern.jpg',  t: '모던',   l: '미니멀 흑백' },
  ];
  const v = variants[variant];

  return (
    <div style={{ background: '#F1F4F8', minHeight: 'calc(100vh - 80px)' }}>
      {/* HEADER BAR */}
      <div style={{ background: '#fff', borderBottom: '1px solid rgba(31,53,86,.06)', padding: '20px 32px' }}>
        <div style={{ maxWidth: 1280, margin: '0 auto', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div>
            <ErusoOverline>step 04 · complete</ErusoOverline>
            <h1 style={{ font: '700 24px/1.3 Pretendard', color: '#1F2937', margin: '6px 0 0', letterSpacing: '-0.018em' }}>
              AI 추모 콘텐츠가 완성되었습니다
            </h1>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
            <span style={{ font: '500 12px/1 Pretendard', padding: '6px 12px', borderRadius: 999, background: 'rgba(107,155,122,.12)', color: '#3F7551', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
              <i className="ph-fill ph-check-circle" style={{ fontSize: 14 }}></i> 생성 완료 · 2분 14초
            </span>
            <ErusoButton kind="ghost" onClick={() => onNav('ai')}>다시 만들기</ErusoButton>
          </div>
        </div>
      </div>

      <section style={{ padding: '40px 32px 60px' }}>
        <div style={{ maxWidth: 1280, margin: '0 auto', display: 'grid', gridTemplateColumns: '1fr 360px', gap: 28 }}>
          {/* LEFT — 미리보기 무대 */}
          <div>
            {/* 메인 프리뷰 */}
            <div style={{
              position: 'relative',
              borderRadius: 20,
              overflow: 'hidden',
              boxShadow: '0 24px 56px rgba(31,53,86,.14)',
              background: '#000',
              aspectRatio: '16/10',
            }}>
              <div style={{
                position: 'absolute', inset: 0,
                background: `url(${v.img}) center/cover`,
                filter: 'brightness(0.92)',
              }}/>
              <div style={{
                position: 'absolute', inset: 0,
                background: 'linear-gradient(180deg, transparent 50%, rgba(0,0,0,.55) 100%)',
              }}/>

              {/* 텍스트 오버레이 — 생성된 내용 */}
              <div style={{ position: 'absolute', left: 40, bottom: 40, right: 40, color: '#F5F1E8' }}>
                <div style={{ font: '500 11px/1 Pretendard', letterSpacing: '0.22em', color: '#C9A961', textTransform: 'uppercase', marginBottom: 10 }}>
                  in loving memory
                </div>
                <div style={{ font: '700 32px/1.25 Pretendard, serif', color: '#F5F1E8', letterSpacing: '-0.018em', marginBottom: 10 }}>
                  故 김민서 님
                </div>
                <div style={{ height: 1, width: 48, background: 'linear-gradient(90deg, #C7A65B, transparent)', marginBottom: 14 }}/>
                <p style={{ font: '400 16px/1.7 Pretendard, serif', color: 'rgba(245,241,232,.92)', margin: 0, maxWidth: 480, letterSpacing: '-0.011em' }}>
                  당신의 모든 날이 우리에게 선물이었습니다.<br/>
                  그 따뜻한 미소를 영원히 기억하겠습니다.
                </p>
              </div>

              {/* 재생 컨트롤 */}
              <div style={{ position: 'absolute', left: '50%', top: '50%', transform: 'translate(-50%,-50%)' }}>
                <div style={{
                  width: 84, height: 84, borderRadius: '50%',
                  background: 'rgba(255,255,255,0.92)',
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  boxShadow: '0 12px 32px rgba(0,0,0,.32)',
                  cursor: 'pointer',
                }}>
                  <i className="ph-fill ph-play" style={{ fontSize: 30, color: '#304D73', marginLeft: 4 }}></i>
                </div>
              </div>

              {/* 우상단 양식 배지 */}
              <div style={{ position: 'absolute', top: 20, right: 20, padding: '8px 14px', borderRadius: 999, background: 'rgba(255,255,255,0.92)', font: '500 12px/1 Pretendard', color: '#A88845' }}>
                <i className="ph-light ph-frame-corners" style={{ marginRight: 6 }}></i>
                {v.t} · {v.l}
              </div>

              {/* 하단 타임라인 */}
              <div style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 4, background: 'rgba(255,255,255,0.18)' }}>
                <div style={{ width: '32%', height: '100%', background: '#C7A65B' }}/>
              </div>
            </div>

            {/* 양식 변형 (3개 미리보기) */}
            <div style={{ marginTop: 24 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 14 }}>
                <h3 style={{ font: '600 15px/1.3 Pretendard', color: '#1F2937', margin: 0, letterSpacing: '-0.011em' }}>
                  다른 양식으로도 만들어 드렸습니다
                </h3>
                <span style={{ font: '400 12px/1 Pretendard', color: '#9CA3AF' }}>3가지 양식 중 선택</span>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 12 }}>
                {variants.map((vv, i) => (
                  <div key={i} onClick={() => setVariant(i)} style={{
                    position: 'relative',
                    borderRadius: 12, overflow: 'hidden', cursor: 'pointer',
                    border: variant === i ? '2px solid #C7A65B' : '2px solid transparent',
                    transition: 'all .18s',
                  }}>
                    <div style={{ aspectRatio: '16/10', background: `url(${vv.img}) center/cover` }}/>
                    <div style={{
                      position: 'absolute', left: 0, right: 0, bottom: 0,
                      padding: '10px 12px',
                      background: 'linear-gradient(180deg, transparent, rgba(0,0,0,.65))',
                      color: '#fff',
                    }}>
                      <div style={{ font: '600 13px/1.2 Pretendard' }}>{vv.t}</div>
                      <div style={{ font: '400 11px/1.3 Pretendard', opacity: 0.78, marginTop: 2 }}>{vv.l}</div>
                    </div>
                    {variant === i && (
                      <div style={{ position: 'absolute', top: 8, right: 8, width: 24, height: 24, borderRadius: '50%', background: '#C7A65B', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                        <i className="ph-fill ph-check" style={{ fontSize: 13 }}></i>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* RIGHT — 정보 + 액션 */}
          <aside style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <ErusoCard style={{ padding: 22 }}>
              <h4 style={{ font: '600 15px/1.3 Pretendard', color: '#1F2937', margin: '0 0 18px', letterSpacing: '-0.011em' }}>콘텐츠 정보</h4>
              {[
                ['대상',    '故 김민서 님'],
                ['양식',    `${v.t} (${v.l})`],
                ['길이',    '1분 24초'],
                ['해상도',  '1920 × 1080'],
                ['사진',    '12장 사용'],
                ['음원',    '잔잔한 피아노 (저작권 무료)'],
                ['생성일',  '2025. 06. 29  오후 2:14'],
              ].map(([k, val]) => (
                <div key={k} style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 0', borderBottom: '1px solid rgba(31,53,86,.04)' }}>
                  <div style={{ font: '400 13px/1.5 Pretendard', color: '#6B7280' }}>{k}</div>
                  <div style={{ font: '500 13px/1.5 Pretendard', color: '#1F2937', textAlign: 'right' }}>{val}</div>
                </div>
              ))}
            </ErusoCard>

            <ErusoCard style={{ padding: 22 }}>
              <h4 style={{ font: '600 15px/1.3 Pretendard', color: '#1F2937', margin: '0 0 14px', letterSpacing: '-0.011em' }}>저장 및 공유</h4>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <ErusoButton icon="ph ph-cloud-arrow-up" style={{ width: '100%', justifyContent: 'center' }} onClick={() => onNav('dashboard')}>
                  추모관에 등록하기
                </ErusoButton>
                <ErusoButton kind="ghost" icon="ph-light ph-download-simple" style={{ width: '100%', justifyContent: 'center' }}>
                  영상 파일 내려받기
                </ErusoButton>
                <div style={{ display: 'flex', gap: 8 }}>
                  {[
                    { ic: 'ph-light ph-link',   l: '링크',    c: '#304D73' },
                    { ic: 'ph-light ph-chat',   l: '카카오',  c: '#FEE500' },
                    { ic: 'ph-light ph-envelope', l: '이메일', c: '#A88845' },
                  ].map(s => (
                    <button key={s.l} style={{
                      flex: 1, padding: '10px 6px', borderRadius: 8,
                      border: '1px solid #E5E7EB', background: '#fff',
                      font: '500 12px/1.3 Pretendard', color: '#4B5563', cursor: 'pointer',
                      display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4,
                    }}>
                      <i className={s.ic} style={{ fontSize: 18, color: s.c }}></i>
                      {s.l}
                    </button>
                  ))}
                </div>
              </div>
            </ErusoCard>

            <div style={{ padding: '16px 18px', background: 'rgba(199,166,91,.08)', borderRadius: 12, font: '400 12px/1.65 Pretendard', color: '#A88845', letterSpacing: '-0.011em' }}>
              <i className="ph-light ph-info" style={{ marginRight: 4 }}></i>
              생성된 콘텐츠는 30일간 보관되며, 추모관에 등록하시면 영구 보관됩니다.
            </div>
          </aside>
        </div>
      </section>
    </div>
  );
};

window.ScreenAIPreview = ScreenAIPreview;
