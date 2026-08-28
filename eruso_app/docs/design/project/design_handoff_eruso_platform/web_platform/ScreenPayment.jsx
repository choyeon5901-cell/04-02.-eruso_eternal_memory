/* 부스 예약 결제 — 결제 정보 입력 + 예약 요약 */

const ScreenPayment = ({ onNav }) => {
  const [method, setMethod] = React.useState('card');
  const [agreeAll, setAgreeAll] = React.useState(false);

  return (
    <div style={{ background: '#F7F5F2', minHeight: 'calc(100vh - 80px)', padding: '48px 32px 80px' }}>
      <div style={{ maxWidth: 1080, margin: '0 auto' }}>
        {/* HEADER */}
        <div style={{ marginBottom: 36 }}>
          <button onClick={() => onNav('reservation')} style={{ background: 'none', border: 'none', cursor: 'pointer', font: '500 13px/1 Pretendard', color: '#6B7280', padding: 0, marginBottom: 14, display: 'inline-flex', alignItems: 'center', gap: 4 }}>
            <i className="ph-light ph-arrow-left" style={{ fontSize: 14 }}></i> 예약으로 돌아가기
          </button>
          <ErusoOverline>payment</ErusoOverline>
          <h1 style={{ font: '700 32px/1.25 Pretendard', color: '#1F2937', margin: '12px 0 12px', letterSpacing: '-0.022em' }}>
            결제 안내
          </h1>
          <ErusoGoldDivider width={48} style={{ marginBottom: 14 }}/>
          <p style={{ font: '400 15px/1.7 Pretendard', color: '#4B5563', margin: 0 }}>
            가족이 함께하실 프라이빗 부스의 예약을 마무리해 주세요.
          </p>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 380px', gap: 28, alignItems: 'flex-start' }}>
          {/* LEFT — 결제 입력 */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
            {/* 예약자 정보 */}
            <ErusoCard style={{ padding: 28 }}>
              <h3 style={{ font: '600 16px/1.3 Pretendard', color: '#1F2937', margin: '0 0 18px', letterSpacing: '-0.012em' }}>
                <i className="ph-light ph-user" style={{ marginRight: 8, color: '#A88845' }}></i>
                예약자 정보
              </h3>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }}>
                <PayField label="이름" placeholder="김민수" value="김민수"/>
                <PayField label="휴대전화" placeholder="010-0000-0000" value="010-1234-5678"/>
                <PayField label="이메일" placeholder="example@iruso.kr" value="minsoo@iruso.kr" wide/>
                <PayField label="방문 인원" value="4명" select={['1명','2명','3명','4명','5명 이상']} wide/>
              </div>
            </ErusoCard>

            {/* 결제 수단 */}
            <ErusoCard style={{ padding: 28 }}>
              <h3 style={{ font: '600 16px/1.3 Pretendard', color: '#1F2937', margin: '0 0 18px', letterSpacing: '-0.012em' }}>
                <i className="ph-light ph-credit-card" style={{ marginRight: 8, color: '#A88845' }}></i>
                결제 수단
              </h3>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 10, marginBottom: 22 }}>
                {[
                  { id: 'card',    ic: 'ph-light ph-credit-card', l: '신용카드' },
                  { id: 'bank',    ic: 'ph-light ph-bank',        l: '계좌이체' },
                  { id: 'kakao',   ic: 'ph-light ph-chat-circle', l: '카카오페이' },
                  { id: 'naver',   ic: 'ph-light ph-wallet',      l: '네이버페이' },
                ].map(m => (
                  <button key={m.id} onClick={() => setMethod(m.id)} style={{
                    padding: '16px 12px', borderRadius: 12,
                    border: method === m.id ? '2px solid #C7A65B' : '1px solid #E5E7EB',
                    background: method === m.id ? 'rgba(199,166,91,.06)' : '#fff',
                    color: method === m.id ? '#A88845' : '#4B5563',
                    cursor: 'pointer',
                    display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6,
                    font: '500 13px/1 Pretendard',
                    transition: 'all .18s',
                  }}>
                    <i className={m.ic} style={{ fontSize: 22 }}></i>
                    {m.l}
                  </button>
                ))}
              </div>

              {method === 'card' && (
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }}>
                  <PayField label="카드 번호" placeholder="0000 - 0000 - 0000 - 0000" wide/>
                  <PayField label="유효 기간" placeholder="MM / YY"/>
                  <PayField label="CVC" placeholder="3자리"/>
                  <PayField label="카드 비밀번호 (앞 2자리)" placeholder="••" wide/>
                  <div style={{ gridColumn: 'span 2' }}>
                    <label style={{ display: 'block', font: '500 12px/1 Pretendard', color: '#4B5563', marginBottom: 8 }}>할부 개월</label>
                    <select style={{ width: '100%', font: '400 14px/1 Pretendard', padding: '13px 14px', borderRadius: 10, border: '1px solid #E5E7EB', background: '#fff', cursor: 'pointer', outline: 'none' }}>
                      <option>일시불</option>
                      <option>2개월 무이자</option>
                      <option>3개월 무이자</option>
                      <option>6개월 무이자</option>
                    </select>
                  </div>
                </div>
              )}
              {method === 'bank' && (
                <div style={{ padding: '20px', background: '#FAF8F5', borderRadius: 10, font: '400 14px/1.7 Pretendard', color: '#4B5563' }}>
                  결제 다음 단계에서 입금받을 가상계좌가 발급됩니다. 발급 후 <b style={{ color: '#1F2937' }}>24시간 이내 입금</b>하시면 예약이 확정됩니다.
                </div>
              )}
              {(method === 'kakao' || method === 'naver') && (
                <div style={{ padding: '20px', background: '#FAF8F5', borderRadius: 10, font: '400 14px/1.7 Pretendard', color: '#4B5563' }}>
                  결제하기를 누르시면 {method === 'kakao' ? '카카오페이' : '네이버페이'} 인증 화면으로 안내해 드립니다.
                </div>
              )}
            </ErusoCard>

            {/* 환불 정책 */}
            <ErusoCard style={{ padding: 28 }}>
              <h3 style={{ font: '600 16px/1.3 Pretendard', color: '#1F2937', margin: '0 0 14px', letterSpacing: '-0.012em' }}>
                <i className="ph-light ph-arrow-counter-clockwise" style={{ marginRight: 8, color: '#A88845' }}></i>
                예약 변경 및 환불 안내
              </h3>
              <div style={{ font: '400 13px/1.75 Pretendard', color: '#4B5563', letterSpacing: '-0.011em' }}>
                <div style={{ padding: '10px 0', display: 'flex', justifyContent: 'space-between' }}>
                  <span>방문 7일 전까지</span><span style={{ color: '#3F7551', fontWeight: 600 }}>전액 환불</span>
                </div>
                <div style={{ padding: '10px 0', borderTop: '1px solid rgba(31,53,86,.04)', display: 'flex', justifyContent: 'space-between' }}>
                  <span>방문 3일 전까지</span><span style={{ color: '#A88845', fontWeight: 600 }}>50% 환불</span>
                </div>
                <div style={{ padding: '10px 0', borderTop: '1px solid rgba(31,53,86,.04)', display: 'flex', justifyContent: 'space-between' }}>
                  <span>방문 1일 전부터</span><span style={{ color: '#9CA3AF', fontWeight: 600 }}>환불 불가</span>
                </div>
              </div>
            </ErusoCard>

            {/* 약관 동의 */}
            <ErusoCard style={{ padding: 24 }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: 12, cursor: 'pointer', padding: '8px 0' }}>
                <CheckPay checked={agreeAll} onChange={setAgreeAll} large/>
                <span style={{ font: '600 14px/1.3 Pretendard', color: '#1F2937' }}>아래 약관에 모두 동의합니다</span>
              </label>
              <div style={{ marginTop: 10, paddingTop: 10, borderTop: '1px solid rgba(31,53,86,.06)', display: 'flex', flexDirection: 'column', gap: 8 }}>
                {[
                  '예약 및 결제 약관 (필수)',
                  '환불 정책 안내 (필수)',
                  '개인정보 제3자 제공 동의 (필수)',
                ].map(t => (
                  <label key={t} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '6px 0', cursor: 'pointer' }}>
                    <CheckPay checked={agreeAll}/>
                    <span style={{ font: '400 13px/1.4 Pretendard', color: '#4B5563', flex: 1 }}>{t}</span>
                    <span style={{ font: '500 12px/1 Pretendard', color: '#9CA3AF', cursor: 'pointer' }}>보기</span>
                  </label>
                ))}
              </div>
            </ErusoCard>
          </div>

          {/* RIGHT — 결제 요약 (sticky) */}
          <aside style={{ position: 'sticky', top: 100 }}>
            <ErusoCard style={{ padding: 0, overflow: 'hidden' }}>
              {/* 헤더 */}
              <div style={{
                padding: '20px 24px',
                background: 'linear-gradient(135deg, #1F3556, #304D73)',
                color: '#F5F1E8',
              }}>
                <div style={{ font: '500 11px/1 Pretendard', letterSpacing: '0.18em', color: '#C9A961', textTransform: 'uppercase', marginBottom: 6 }}>
                  reservation summary
                </div>
                <div style={{ font: '600 16px/1.3 Pretendard', color: '#F5F1E8' }}>故 김민서 님 추모관</div>
                <div style={{ font: '400 12px/1.5 Pretendard', color: 'rgba(245,241,232,.7)', marginTop: 4 }}>프라이빗 부스 · 4인 · 90분</div>
              </div>

              {/* 내역 */}
              <div style={{ padding: '20px 24px' }}>
                {[
                  ['방문 일자', '2025. 07. 15 (화)'],
                  ['방문 시간', '오후 2:00 – 3:30'],
                  ['부스', '프라이빗 (4인)'],
                  ['방문 인원', '4명'],
                ].map(([k, v]) => (
                  <div key={k} style={{ display: 'flex', justifyContent: 'space-between', padding: '7px 0' }}>
                    <span style={{ font: '400 13px/1.5 Pretendard', color: '#6B7280' }}>{k}</span>
                    <span style={{ font: '500 13px/1.5 Pretendard', color: '#1F2937' }}>{v}</span>
                  </div>
                ))}
              </div>

              <ErusoGoldDivider width="100%"/>

              {/* 금액 내역 */}
              <div style={{ padding: '20px 24px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', padding: '6px 0' }}>
                  <span style={{ font: '400 13px/1.5 Pretendard', color: '#6B7280' }}>부스 이용료</span>
                  <span style={{ font: '500 13px/1.5 Pretendard', color: '#1F2937' }}>50,000원</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', padding: '6px 0' }}>
                  <span style={{ font: '400 13px/1.5 Pretendard', color: '#6B7280' }}>다과 옵션</span>
                  <span style={{ font: '500 13px/1.5 Pretendard', color: '#1F2937' }}>+ 12,000원</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', padding: '6px 0', color: '#3F7551' }}>
                  <span style={{ font: '400 13px/1.5 Pretendard' }}>가족 회원 할인 (10%)</span>
                  <span style={{ font: '500 13px/1.5 Pretendard' }}>− 6,200원</span>
                </div>
                <div style={{
                  display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                  padding: '14px 0 6px',
                  marginTop: 8,
                  borderTop: '1px solid rgba(31,53,86,.08)',
                }}>
                  <span style={{ font: '600 14px/1 Pretendard', color: '#1F2937' }}>최종 결제 금액</span>
                  <span style={{ font: '700 22px/1 Pretendard', color: '#A88845', letterSpacing: '-0.018em' }}>55,800원</span>
                </div>
              </div>

              {/* CTA */}
              <div style={{ padding: '0 24px 24px' }}>
                <ErusoButton
                  onClick={() => onNav('dashboard')}
                  style={{ width: '100%', justifyContent: 'center', minHeight: 52, fontSize: 15, opacity: agreeAll ? 1 : 0.5, cursor: agreeAll ? 'pointer' : 'not-allowed' }}
                  disabled={!agreeAll}>
                  55,800원 결제하기
                </ErusoButton>
                <div style={{ marginTop: 12, textAlign: 'center', font: '400 11px/1.6 Pretendard', color: '#9CA3AF', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: '100%', gap: 4 }}>
                  <i className="ph-light ph-lock-key" style={{ fontSize: 13 }}></i>
                  결제 정보는 안전하게 암호화되어 전송됩니다
                </div>
              </div>
            </ErusoCard>
          </aside>
        </div>
      </div>
    </div>
  );
};

const PayField = ({ label, placeholder, value, wide, select }) => (
  <div style={{ gridColumn: wide ? 'span 2' : 'span 1' }}>
    <label style={{ display: 'block', font: '500 12px/1 Pretendard', color: '#4B5563', marginBottom: 8 }}>{label}</label>
    {select ? (
      <select defaultValue={value}
        style={{ width: '100%', font: '400 14px/1 Pretendard', padding: '13px 14px', borderRadius: 10, border: '1px solid #E5E7EB', background: '#fff', cursor: 'pointer', outline: 'none' }}>
        {select.map(o => <option key={o}>{o}</option>)}
      </select>
    ) : (
      <input defaultValue={value} placeholder={placeholder}
        style={{ width: '100%', boxSizing: 'border-box', font: '400 14px/1 Pretendard', padding: '13px 14px', borderRadius: 10, border: '1px solid #E5E7EB', background: '#fff', outline: 'none', letterSpacing: '-0.011em' }}/>
    )}
  </div>
);

const CheckPay = ({ checked, onChange, large }) => {
  const size = large ? 22 : 18;
  return (
    <span onClick={() => onChange && onChange(!checked)} style={{
      width: size, height: size, borderRadius: 5,
      border: checked ? 'none' : '1.5px solid #D1D5DB',
      background: checked ? '#C7A65B' : '#fff',
      display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
      cursor: 'pointer', flexShrink: 0,
    }}>
      {checked && <i className="ph-bold ph-check" style={{ color: '#fff', fontSize: size * 0.65 }}></i>}
    </span>
  );
};

window.ScreenPayment = ScreenPayment;
