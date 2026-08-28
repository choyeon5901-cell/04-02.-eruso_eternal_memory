/* 템플릿 선택 화면 */

const ScreenTemplates = ({ onNav }) => {
  const [selected, setSelected] = React.useState('classic');
  const templates = [
    { id: 'classic', name: '클래식', sub: '세피아 톤의 격조 있는 분위기', img: '../../assets/template-classic.jpg', accent: '#A88845', tags: ['전통', '격조', '세피아'] },
    { id: 'modern', name: '모던', sub: '미니멀한 흑백의 현대적 감각', img: '../../assets/template-modern.jpg', accent: '#1F3556', tags: ['미니멀', '흑백', '갤러리'] },
    { id: 'garden', name: '가든', sub: '수채화 보태니컬의 따뜻한 위로', img: '../../assets/template-garden.jpg', accent: '#8BA888', tags: ['수채화', '꽃', '자연'] },
    { id: 'minimal', name: '미니멀', sub: '여백과 선이 만드는 평온함', img: '../../assets/template-minimal.jpg', accent: '#6B7280', tags: ['여백', '선', '禅'] },
  ];
  return (
    <div style={{ background: '#FAF8F5', minHeight: 'calc(100vh - 80px)' }}>
      <section style={{ padding: '64px 32px 24px', textAlign: 'center' }}>
        <ErusoOverline>step 02 · template</ErusoOverline>
        <h1 style={{ font: '700 40px/1.25 Pretendard', color: '#1F2937', margin: '12px 0 14px', letterSpacing: '-0.022em' }}>
          추모관 양식 선택
        </h1>
        <ErusoGoldDivider width={60} style={{ margin: '0 auto 18px' }}/>
        <p style={{ font: '400 16px/1.7 Pretendard', color: '#4B5563', maxWidth: 540, margin: '0 auto', letterSpacing: '-0.011em' }}>
          고인의 결을 담아낼 네 가지 양식을 정성껏 준비했습니다.<br/>
          어느 모습이 가장 가까우신가요.
        </p>
      </section>

      <section style={{ padding: '24px 32px 60px' }}>
        <div style={{ maxWidth: 1200, margin: '0 auto', display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 24 }}>
          {templates.map(t => (
            <div key={t.id} onClick={() => setSelected(t.id)} style={{
              cursor: 'pointer',
              transition: 'transform .24s cubic-bezier(.22,1,.36,1), box-shadow .24s',
              transform: selected === t.id ? 'translateY(-4px)' : 'translateY(0)',
            }}>
              <ErusoCard style={{
                overflow: 'hidden', padding: 0,
                border: selected === t.id ? `2px solid ${t.accent}` : '1px solid rgba(31,53,86,.06)',
                boxShadow: selected === t.id ? '0 16px 40px rgba(31,53,86,.14)' : '0 6px 18px rgba(31,53,86,.08)',
              }}>
                <div style={{ position: 'relative', aspectRatio: '3/4', background: `url(${t.img}) center/cover` }}>
                  {selected === t.id && (
                    <div style={{ position: 'absolute', top: 12, right: 12, width: 28, height: 28, borderRadius: '50%', background: t.accent, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fff' }}>
                      <i className="ph-fill ph-check" style={{ fontSize: 14 }}></i>
                    </div>
                  )}
                </div>
                <div style={{ padding: 20 }}>
                  <h3 style={{ font: '600 18px/1.3 Pretendard', color: '#1F2937', margin: '0 0 6px', letterSpacing: '-0.012em' }}>{t.name}</h3>
                  <p style={{ font: '400 13px/1.55 Pretendard', color: '#6B7280', margin: '0 0 14px' }}>{t.sub}</p>
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                    {t.tags.map(tg => (
                      <span key={tg} style={{ font: '500 11px/1 Pretendard', padding: '5px 9px', borderRadius: 999, background: '#F5F1E8', color: '#6B7280' }}>{tg}</span>
                    ))}
                  </div>
                </div>
              </ErusoCard>
            </div>
          ))}
        </div>

        <div style={{ maxWidth: 1200, margin: '40px auto 0', display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '20px 24px', background: '#fff', borderRadius: 16, boxShadow: '0 6px 18px rgba(31,53,86,.06)' }}>
          <div>
            <div style={{ font: '500 12px/1 Pretendard', color: '#9CA3AF', marginBottom: 4 }}>선택한 템플릿</div>
            <div style={{ font: '600 16px/1.3 Pretendard', color: '#1F2937' }}>
              {templates.find(t => t.id === selected)?.name} — {templates.find(t => t.id === selected)?.sub}
            </div>
          </div>
          <div style={{ display: 'flex', gap: 10 }}>
            <ErusoButton kind="ghost" onClick={() => onNav('home')}>취소</ErusoButton>
            <ErusoButton kind="navy" onClick={() => onNav('ai')} icon="ph ph-arrow-right">
              다음 단계
            </ErusoButton>
          </div>
        </div>
      </section>

      <ErusoFooter />
    </div>
  );
};

window.ScreenTemplates = ScreenTemplates;
