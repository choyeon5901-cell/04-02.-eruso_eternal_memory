/* 회원가입 / 로그인 — 좌측 브랜드 패널 + 우측 폼 (split layout) */

const ScreenSignup = ({ onNav }) => {
  const [mode, setMode] = React.useState('signup'); // signup | login
  const [step, setStep] = React.useState(1); // 1: 약관, 2: 정보, 3: 인증
  const [agreed, setAgreed] = React.useState({ all: false, service: true, privacy: true, marketing: false });

  return (
    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', minHeight: 'calc(100vh - 80px)' }}>
      {/* LEFT — 브랜드 패널 */}
      <section style={{
        position: 'relative',
        background: `linear-gradient(165deg, rgba(31,53,86,.78), rgba(48,77,115,.86)), url(../../assets/bg-memorial-park.jpg) center/cover`,
        padding: '64px 56px',
        color: '#F5F1E8',
        display: 'flex', flexDirection: 'column', justifyContent: 'space-between',
      }}>
        <IrusoLogo height={56} light/>
        <div>
          <ErusoOverline color="#C9A961">welcome</ErusoOverline>
          <h2 style={{ font: '700 36px/1.3 Pretendard', color: '#F5F1E8', margin: '14px 0 14px', letterSpacing: '-0.022em' }}>
            가족의 자리를<br/>함께 마련하시겠습니까
          </h2>
          <ErusoGoldDivider width={56} style={{ margin: '0 0 18px' }}/>
          <p style={{ font: '400 15px/1.75 Pretendard', color: 'rgba(245,241,232,.78)', maxWidth: 420, letterSpacing: '-0.011em' }}>
            이루소는 사랑하는 이를 위한 디지털 추모의 자리입니다.
            가족이 모은 사진과 마음이 영원의 공간에 머무릅니다.
          </p>
          <div style={{ marginTop: 32, display: 'flex', flexDirection: 'column', gap: 14 }}>
            {[
              { ic: 'ph-light ph-flower', t: '추모관 무료 개설', d: '기본 양식과 사진첩, 추모록까지' },
              { ic: 'ph-light ph-sparkle', t: 'AI 추모 콘텐츠', d: '월 3편까지 무료 생성' },
              { ic: 'ph-light ph-users-three', t: '가족 초대 5인', d: '함께 추모관을 가꾸는 분들' },
            ].map(b => (
              <div key={b.t} style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                <div style={{ width: 40, height: 40, borderRadius: 10, background: 'rgba(199,166,91,.18)', color: '#C9A961', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                  <i className={b.ic} style={{ fontSize: 18 }}></i>
                </div>
                <div>
                  <div style={{ font: '600 14px/1.3 Pretendard', color: '#F5F1E8' }}>{b.t}</div>
                  <div style={{ font: '400 12px/1.5 Pretendard', color: 'rgba(245,241,232,.6)', marginTop: 2 }}>{b.d}</div>
                </div>
              </div>
            ))}
          </div>
        </div>
        <div style={{ font: '400 11px/1.6 Pretendard', color: 'rgba(245,241,232,.5)', letterSpacing: '0.04em' }}>
          © 2025 이루소 · eternal memory
        </div>
      </section>

      {/* RIGHT — 폼 */}
      <section style={{ background: '#FAF8F5', padding: '64px 56px', display: 'flex', flexDirection: 'column' }}>
        <div style={{ maxWidth: 420, width: '100%', margin: '0 auto', flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
          {/* 모드 토글 */}
          <div style={{ display: 'flex', gap: 0, marginBottom: 36, borderBottom: '1px solid rgba(31,53,86,.08)' }}>
            {[
              { id: 'signup', l: '회원가입' },
              { id: 'login', l: '로그인' },
            ].map(t => (
              <button key={t.id} onClick={() => setMode(t.id)} style={{
                flex: 1, padding: '14px 0',
                background: 'transparent', border: 'none', cursor: 'pointer',
                font: '600 15px/1 Pretendard',
                color: mode === t.id ? '#1F3556' : '#9CA3AF',
                borderBottom: mode === t.id ? '2px solid #C7A65B' : '2px solid transparent',
                marginBottom: -1,
                letterSpacing: '-0.011em',
              }}>{t.l}</button>
            ))}
          </div>

          {mode === 'signup' ? (
            <>
              {/* 스텝 인디케이터 */}
              <div style={{ display: 'flex', gap: 6, marginBottom: 28 }}>
                {[1, 2, 3].map(n => (
                  <div key={n} style={{
                    flex: 1, height: 3, borderRadius: 2,
                    background: n <= step ? '#C7A65B' : '#E5E7EB',
                    transition: 'background .2s',
                  }}/>
                ))}
              </div>
              <div style={{ font: '500 11px/1 Pretendard', color: '#A88845', letterSpacing: '0.18em', textTransform: 'uppercase', marginBottom: 8 }}>
                Step {step} / 3
              </div>
              <h1 style={{ font: '700 28px/1.3 Pretendard', color: '#1F2937', margin: '0 0 8px', letterSpacing: '-0.018em' }}>
                {step === 1 && '약관에 동의해 주세요'}
                {step === 2 && '회원 정보를 알려 주세요'}
                {step === 3 && '본인 인증을 마쳐 주세요'}
              </h1>
              <p style={{ font: '400 14px/1.65 Pretendard', color: '#6B7280', margin: '0 0 28px' }}>
                {step === 1 && '서비스 이용을 위해 약관을 확인해 주십시오.'}
                {step === 2 && '가입 후에도 마이페이지에서 수정하실 수 있습니다.'}
                {step === 3 && '안전한 추모관 운영을 위해 본인 확인이 필요합니다.'}
              </p>

              {step === 1 && (
                <div style={{ background: '#fff', borderRadius: 14, padding: 22, boxShadow: '0 4px 12px rgba(31,53,86,.04)' }}>
                  <label style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '12px 0', borderBottom: '1px solid rgba(31,53,86,.06)', cursor: 'pointer' }}>
                    <Check checked={agreed.all} onChange={v => setAgreed({ all: v, service: v, privacy: v, marketing: v })} large/>
                    <span style={{ font: '600 15px/1.3 Pretendard', color: '#1F2937', letterSpacing: '-0.011em' }}>전체 약관에 동의합니다</span>
                  </label>
                  {[
                    { k: 'service', l: '서비스 이용약관', req: true },
                    { k: 'privacy', l: '개인정보 수집 및 이용 동의', req: true },
                    { k: 'marketing', l: '마케팅 정보 수신 동의', req: false },
                  ].map(item => (
                    <label key={item.k} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '10px 0', cursor: 'pointer' }}>
                      <Check checked={agreed[item.k]} onChange={v => setAgreed({ ...agreed, [item.k]: v, all: false })}/>
                      <span style={{ font: '400 14px/1.4 Pretendard', color: '#4B5563', flex: 1 }}>
                        <span style={{ color: item.req ? '#C25450' : '#9CA3AF', marginRight: 4 }}>{item.req ? '(필수)' : '(선택)'}</span>
                        {item.l}
                      </span>
                      <i className="ph-light ph-caret-right" style={{ color: '#9CA3AF', fontSize: 14 }}></i>
                    </label>
                  ))}
                </div>
              )}

              {step === 2 && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                  <Field label="이름" placeholder="실명을 입력해 주세요"/>
                  <Field label="이메일" placeholder="example@iruso.kr" type="email"/>
                  <Field label="비밀번호" placeholder="영문·숫자·특수문자 포함 8자 이상" type="password" hint="안전한 비밀번호를 설정해 주세요"/>
                  <Field label="비밀번호 확인" placeholder="다시 한 번 입력해 주세요" type="password"/>
                </div>
              )}

              {step === 3 && (
                <div style={{ background: '#fff', borderRadius: 14, padding: 28, textAlign: 'center', boxShadow: '0 4px 12px rgba(31,53,86,.04)' }}>
                  <div style={{ width: 64, height: 64, borderRadius: '50%', background: 'rgba(199,166,91,.14)', color: '#C7A65B', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', marginBottom: 18 }}>
                    <i className="ph-light ph-shield-check" style={{ fontSize: 30 }}></i>
                  </div>
                  <h3 style={{ font: '600 17px/1.3 Pretendard', color: '#1F2937', margin: '0 0 8px' }}>휴대전화 인증</h3>
                  <p style={{ font: '400 13px/1.6 Pretendard', color: '#6B7280', margin: '0 0 22px' }}>
                    본인 명의의 휴대전화로 인증을 진행합니다.
                  </p>
                  <ErusoButton kind="navy" icon="ph ph-device-mobile" style={{ width: '100%', justifyContent: 'center' }}>
                    휴대전화 본인 인증
                  </ErusoButton>
                  <button style={{ marginTop: 10, background: 'none', border: 'none', font: '500 12px/1.4 Pretendard', color: '#6B7280', cursor: 'pointer' }}>
                    또는 이메일 인증으로 진행하기
                  </button>
                </div>
              )}

              <div style={{ display: 'flex', gap: 10, marginTop: 28 }}>
                {step > 1 && <ErusoButton kind="ghost" onClick={() => setStep(step - 1)} style={{ flex: 1, justifyContent: 'center' }}>이전</ErusoButton>}
                <ErusoButton
                  onClick={() => step < 3 ? setStep(step + 1) : onNav('templates')}
                  style={{ flex: step > 1 ? 1 : '1 1 100%', justifyContent: 'center' }}>
                  {step < 3 ? '다음' : '가입 완료'}
                </ErusoButton>
              </div>

              {step === 1 && (
                <div style={{ marginTop: 32, textAlign: 'center' }}>
                  <ErusoGoldDivider width="100%" style={{ marginBottom: 20 }}/>
                  <div style={{ font: '500 12px/1 Pretendard', color: '#9CA3AF', marginBottom: 14 }}>또는 간편 가입</div>
                  <div style={{ display: 'flex', gap: 8 }}>
                    {[
                      { l: '카카오', bg: '#FEE500', c: '#191919' },
                      { l: '네이버', bg: '#03C75A', c: '#fff' },
                      { l: 'Apple', bg: '#000', c: '#fff' },
                    ].map(p => (
                      <button key={p.l} style={{
                        flex: 1, padding: '12px 0', borderRadius: 8,
                        background: p.bg, color: p.c, border: 'none',
                        font: '600 13px/1 Pretendard', cursor: 'pointer',
                      }}>{p.l}</button>
                    ))}
                  </div>
                </div>
              )}
            </>
          ) : (
            <>
              <h1 style={{ font: '700 28px/1.3 Pretendard', color: '#1F2937', margin: '0 0 8px', letterSpacing: '-0.018em' }}>
                다시 만나 반갑습니다
              </h1>
              <p style={{ font: '400 14px/1.65 Pretendard', color: '#6B7280', margin: '0 0 28px' }}>
                추모관과 가족이 기다리고 있습니다.
              </p>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                <Field label="이메일" placeholder="example@iruso.kr" type="email"/>
                <Field label="비밀번호" placeholder="비밀번호를 입력해 주세요" type="password"/>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 12 }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: 8, font: '400 13px/1 Pretendard', color: '#6B7280', cursor: 'pointer' }}>
                  <Check small/> 로그인 상태 유지
                </label>
                <button style={{ background: 'none', border: 'none', font: '500 13px/1 Pretendard', color: '#304D73', cursor: 'pointer' }}>비밀번호 찾기</button>
              </div>
              <ErusoButton onClick={() => onNav('dashboard')} style={{ width: '100%', justifyContent: 'center', marginTop: 24 }}>로그인</ErusoButton>
            </>
          )}
        </div>
      </section>
    </div>
  );
};

/* ─── 보조 컴포넌트 ──────────────────────────── */
const Check = ({ checked, onChange, large, small }) => {
  const size = large ? 22 : small ? 16 : 18;
  return (
    <span onClick={() => onChange && onChange(!checked)} style={{
      width: size, height: size, borderRadius: 5,
      border: checked ? 'none' : '1.5px solid #D1D5DB',
      background: checked ? '#C7A65B' : '#fff',
      display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
      cursor: 'pointer', flexShrink: 0,
      transition: 'all .15s',
    }}>
      {checked && <i className="ph-bold ph-check" style={{ color: '#fff', fontSize: size * 0.65 }}></i>}
    </span>
  );
};

const Field = ({ label, placeholder, type = 'text', hint }) => (
  <div>
    <label style={{ display: 'block', font: '500 12px/1 Pretendard', color: '#4B5563', marginBottom: 8, letterSpacing: '-0.008em' }}>
      {label}
    </label>
    <input
      type={type}
      placeholder={placeholder}
      style={{
        width: '100%', boxSizing: 'border-box',
        font: '400 14px/1 Pretendard',
        padding: '13px 14px',
        borderRadius: 10,
        border: '1px solid #E5E7EB',
        background: '#fff',
        outline: 'none',
        letterSpacing: '-0.011em',
      }}
    />
    {hint && <div style={{ font: '400 12px/1.4 Pretendard', color: '#9CA3AF', marginTop: 6 }}>{hint}</div>}
  </div>
);

window.ScreenSignup = ScreenSignup;
