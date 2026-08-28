/* 예약 / 프라이빗 부스 예약 */

const ScreenReservation = ({ onNav }) => {
  const [kind, setKind] = React.useState('booth');
  const [selectedDate, setSelectedDate] = React.useState(15);
  const [selectedTime, setSelectedTime] = React.useState('14:00');
  const [boothType, setBoothType] = React.useState('private');

  return (
    <div style={{ background: '#F7F5F2', minHeight: 'calc(100vh - 80px)', padding: '60px 32px' }}>
      <div style={{ maxWidth: 1200, margin: '0 auto' }}>
        <div style={{ textAlign: 'center', marginBottom: 36 }}>
          <ErusoOverline>reservation</ErusoOverline>
          <h1 style={{ font: '700 36px/1.25 Pretendard', color: '#1F2937', margin: '12px 0 10px', letterSpacing: '-0.022em' }}>
            추모 예약
          </h1>
          <ErusoGoldDivider width={48} style={{ margin: '0 auto 14px' }}/>
          <p style={{ font: '400 15px/1.65 Pretendard', color: '#6B7280', margin: 0 }}>
            방문 일정 또는 프라이빗 부스를 예약해 주세요
          </p>
        </div>

        {/* TYPE SELECTOR */}
        <div style={{ display: 'flex', gap: 12, justifyContent: 'center', marginBottom: 32 }}>
          {[
            { id: 'visit', ic: 'ph-light ph-users-three', l: '일반 방문 예약', d: '가족·친지와 함께' },
            { id: 'booth', ic: 'ph-light ph-house-line', l: '프라이빗 부스', d: '독립된 공간에서' },
          ].map(k => (
            <button key={k.id} onClick={() => setKind(k.id)} style={{
              background: kind === k.id ? '#fff' : 'transparent',
              border: '2px solid ' + (kind === k.id ? '#C7A65B' : 'rgba(31,53,86,.08)'),
              borderRadius: 14, padding: '18px 28px',
              cursor: 'pointer',
              display: 'flex', alignItems: 'center', gap: 14,
              boxShadow: kind === k.id ? '0 8px 20px rgba(199,166,91,.16)' : 'none',
            }}>
              <i className={k.ic} style={{ fontSize: 26, color: kind === k.id ? '#C7A65B' : '#9CA3AF' }}></i>
              <div style={{ textAlign: 'left' }}>
                <div style={{ font: '600 15px/1.3 Pretendard', color: kind === k.id ? '#1F2937' : '#6B7280' }}>{k.l}</div>
                <div style={{ font: '400 12px/1.4 Pretendard', color: '#9CA3AF', marginTop: 2 }}>{k.d}</div>
              </div>
            </button>
          ))}
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 360px', gap: 24 }}>
          {/* CALENDAR + TIME */}
          <ErusoCard style={{ padding: 32 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 22 }}>
              <button style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 6 }}><i className="ph ph-caret-left" style={{ color: '#6B7280' }}></i></button>
              <h3 style={{ font: '600 18px/1 Pretendard', color: '#1F2937', margin: 0 }}>2025년 7월</h3>
              <button style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 6 }}><i className="ph ph-caret-right" style={{ color: '#6B7280' }}></i></button>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: 6 }}>
              {['일','월','화','수','목','금','토'].map(d => (
                <div key={d} style={{ font: '500 11px/1 Pretendard', color: '#9CA3AF', textAlign: 'center', padding: 6 }}>{d}</div>
              ))}
              {Array.from({ length: 31 }).map((_, i) => {
                const day = i + 1;
                const isSelected = day === selectedDate;
                const isPast = day < 10;
                const hasSlot = !isPast && day !== 13 && day !== 20;
                return (
                  <button key={day} disabled={isPast || !hasSlot}
                    onClick={() => setSelectedDate(day)}
                    style={{
                      aspectRatio: 1, border: 'none', cursor: isPast || !hasSlot ? 'not-allowed' : 'pointer',
                      borderRadius: 8,
                      background: isSelected ? '#304D73' : (isPast || !hasSlot) ? 'transparent' : '#FAF8F5',
                      color: isSelected ? '#fff' : isPast ? '#D1D5DB' : !hasSlot ? '#D1D5DB' : '#1F2937',
                      font: isSelected ? '600 14px/1 Pretendard' : '500 14px/1 Pretendard',
                      position: 'relative',
                    }}>
                    {day}
                    {hasSlot && !isSelected && <span style={{ position: 'absolute', bottom: 4, left: '50%', transform: 'translateX(-50%)', width: 4, height: 4, borderRadius: '50%', background: '#C7A65B' }}/>}
                  </button>
                );
              })}
            </div>

            <ErusoGoldDivider width="100%" style={{ margin: '28px 0 22px' }}/>

            <div style={{ font: '500 13px/1 Pretendard', color: '#1F2937', marginBottom: 12 }}>방문 시간 선택</div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: 8 }}>
              {['10:00','11:00','13:00','14:00','15:00','16:00','17:00','18:00'].map(t => (
                <button key={t} onClick={() => setSelectedTime(t)} style={{
                  padding: '10px 6px',
                  border: '1px solid ' + (selectedTime === t ? '#C7A65B' : '#E5E7EB'),
                  borderRadius: 8,
                  background: selectedTime === t ? 'rgba(199,166,91,.08)' : '#fff',
                  color: selectedTime === t ? '#A88845' : '#4B5563',
                  font: selectedTime === t ? '600 13px/1 Pretendard' : '500 13px/1 Pretendard',
                  cursor: 'pointer',
                }}>{t}</button>
              ))}
            </div>
          </ErusoCard>

          {/* SUMMARY */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            {kind === 'booth' && (
              <ErusoCard style={{ padding: 22 }}>
                <h4 style={{ font: '600 14px/1.3 Pretendard', color: '#1F2937', margin: '0 0 14px' }}>부스 타입</h4>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {[
                    { id: 'private', n: '프라이빗', p: '50,000원', d: '4인 · 90분' },
                    { id: 'family', n: '패밀리', p: '80,000원', d: '8인 · 120분' },
                    { id: 'large', n: '라지', p: '120,000원', d: '12인 · 120분' },
                  ].map(b => (
                    <button key={b.id} onClick={() => setBoothType(b.id)} style={{
                      display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                      padding: '12px 14px',
                      border: '1px solid ' + (boothType === b.id ? '#C7A65B' : '#E5E7EB'),
                      borderRadius: 10,
                      background: boothType === b.id ? 'rgba(199,166,91,.06)' : '#fff',
                      cursor: 'pointer', textAlign: 'left',
                    }}>
                      <div>
                        <div style={{ font: '600 14px/1.3 Pretendard', color: '#1F2937' }}>{b.n}</div>
                        <div style={{ font: '400 12px/1.4 Pretendard', color: '#9CA3AF', marginTop: 2 }}>{b.d}</div>
                      </div>
                      <div style={{ font: '600 14px/1 Pretendard', color: '#A88845' }}>{b.p}</div>
                    </button>
                  ))}
                </div>
              </ErusoCard>
            )}

            <ErusoCard style={{ padding: 22 }}>
              <h4 style={{ font: '600 14px/1.3 Pretendard', color: '#1F2937', margin: '0 0 14px' }}>예약 요약</h4>
              {[
                ['추모관', '故 김민서 님'],
                ['날짜', `2025. 07. ${String(selectedDate).padStart(2, '0')} (화)`],
                ['시간', selectedTime],
                ['방문 인원', '4명'],
                kind === 'booth' && ['부스', boothType === 'private' ? '프라이빗' : boothType === 'family' ? '패밀리' : '라지'],
              ].filter(Boolean).map(([k, v]) => (
                <div key={k} style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 0', borderBottom: '1px solid rgba(31,53,86,.04)' }}>
                  <div style={{ font: '400 13px/1.5 Pretendard', color: '#6B7280' }}>{k}</div>
                  <div style={{ font: '500 13px/1.5 Pretendard', color: '#1F2937' }}>{v}</div>
                </div>
              ))}
              {kind === 'booth' && (
                <div style={{ display: 'flex', justifyContent: 'space-between', padding: '14px 0 4px', marginTop: 6 }}>
                  <div style={{ font: '500 14px/1.5 Pretendard', color: '#1F2937' }}>총 금액</div>
                  <div style={{ font: '700 18px/1 Pretendard', color: '#A88845' }}>
                    {boothType === 'private' ? '50,000원' : boothType === 'family' ? '80,000원' : '120,000원'}
                  </div>
                </div>
              )}
              <ErusoButton onClick={() => onNav(kind === 'booth' ? 'payment' : 'dashboard')} style={{ width: '100%', justifyContent: 'center', marginTop: 18 }}>
                {kind === 'booth' ? '결제로 진행' : '예약 확정'}
              </ErusoButton>
            </ErusoCard>
          </div>
        </div>
      </div>
    </div>
  );
};

window.ScreenReservation = ScreenReservation;
