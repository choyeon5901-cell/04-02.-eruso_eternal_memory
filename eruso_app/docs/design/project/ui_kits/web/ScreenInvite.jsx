/* 가족 초대 — 추모관에 가족 구성원 초대 / 권한 부여 */

const ScreenInvite = ({ onNav }) => {
  const [invited, setInvited] = React.useState([
    { name: '김서연', email: 'seoyeon@kakao.com', role: '편집자', rel: '딸', status: 'accepted',  c: '#A68EC7' },
    { name: '박준호', email: 'junho@gmail.com',   role: '편집자', rel: '아들', status: 'pending', c: '#8BA888' },
    { name: '이지영', email: 'jiyoung@naver.com', role: '방문자', rel: '며느리', status: 'accepted', c: '#C9A0A0' },
  ]);
  const [draftEmail, setDraftEmail] = React.useState('');
  const [draftRole, setDraftRole] = React.useState('편집자');
  const [draftRel, setDraftRel] = React.useState('가족');

  return (
    <div style={{ background: '#FAF8F5', minHeight: 'calc(100vh - 80px)', padding: '56px 32px' }}>
      <div style={{ maxWidth: 1080, margin: '0 auto' }}>
        {/* HEADER */}
        <div style={{ marginBottom: 40 }}>
          <ErusoOverline>family</ErusoOverline>
          <h1 style={{ font: '700 36px/1.25 Pretendard', color: '#1F2937', margin: '12px 0 14px', letterSpacing: '-0.022em' }}>
            가족을 초대해 주세요
          </h1>
          <ErusoGoldDivider width={60} style={{ marginBottom: 18 }}/>
          <p style={{ font: '400 16px/1.7 Pretendard', color: '#4B5563', margin: 0, maxWidth: 620, letterSpacing: '-0.011em' }}>
            추모관을 함께 가꿀 분들을 모셔 주세요. 초대를 받으신 분은 사진과 메시지를 더하고, 일정에 함께 참여하실 수 있습니다.
          </p>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 320px', gap: 28 }}>
          {/* LEFT — 초대 + 목록 */}
          <div>
            {/* 초대 폼 */}
            <ErusoCard style={{ padding: 28, marginBottom: 24 }}>
              <h3 style={{ font: '600 16px/1.3 Pretendard', color: '#1F2937', margin: '0 0 18px', letterSpacing: '-0.012em' }}>
                <i className="ph-light ph-paper-plane-tilt" style={{ marginRight: 8, color: '#A88845' }}></i>
                새로운 가족 초대
              </h3>
              <div style={{ display: 'grid', gridTemplateColumns: '1.4fr 1fr 1fr auto', gap: 10, alignItems: 'flex-end' }}>
                <div>
                  <label style={{ display: 'block', font: '500 12px/1 Pretendard', color: '#4B5563', marginBottom: 6 }}>이메일 주소</label>
                  <input value={draftEmail} onChange={e => setDraftEmail(e.target.value)}
                    placeholder="example@email.com"
                    style={{ width: '100%', boxSizing: 'border-box', font: '400 14px/1 Pretendard', padding: '12px 14px', borderRadius: 10, border: '1px solid #E5E7EB', background: '#fff', outline: 'none' }}/>
                </div>
                <div>
                  <label style={{ display: 'block', font: '500 12px/1 Pretendard', color: '#4B5563', marginBottom: 6 }}>관계</label>
                  <select value={draftRel} onChange={e => setDraftRel(e.target.value)}
                    style={{ width: '100%', font: '400 14px/1 Pretendard', padding: '12px 14px', borderRadius: 10, border: '1px solid #E5E7EB', background: '#fff', outline: 'none', cursor: 'pointer' }}>
                    {['가족', '배우자', '자녀', '부모', '형제·자매', '친지', '지인'].map(r => <option key={r}>{r}</option>)}
                  </select>
                </div>
                <div>
                  <label style={{ display: 'block', font: '500 12px/1 Pretendard', color: '#4B5563', marginBottom: 6 }}>권한</label>
                  <select value={draftRole} onChange={e => setDraftRole(e.target.value)}
                    style={{ width: '100%', font: '400 14px/1 Pretendard', padding: '12px 14px', borderRadius: 10, border: '1px solid #E5E7EB', background: '#fff', outline: 'none', cursor: 'pointer' }}>
                    <option>편집자</option>
                    <option>방문자</option>
                  </select>
                </div>
                <ErusoButton icon="ph ph-plus" onClick={() => {
                  if (draftEmail) {
                    setInvited([...invited, { name: draftEmail.split('@')[0], email: draftEmail, role: draftRole, rel: draftRel, status: 'pending', c: '#4A6B96' }]);
                    setDraftEmail('');
                  }
                }}>초대장 보내기</ErusoButton>
              </div>
              <div style={{ marginTop: 14, padding: '10px 14px', background: '#FAF8F5', borderRadius: 8, font: '400 12px/1.55 Pretendard', color: '#6B7280' }}>
                <i className="ph-light ph-info" style={{ marginRight: 6, color: '#A88845' }}></i>
                초대장은 입력하신 이메일로 발송되며, 7일 이내에 수락하셔야 합니다.
              </div>
            </ErusoCard>

            {/* 초대된 가족 목록 */}
            <ErusoCard style={{ padding: 0, overflow: 'hidden' }}>
              <div style={{ padding: '22px 28px 16px', borderBottom: '1px solid rgba(31,53,86,.06)' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
                  <h3 style={{ font: '600 16px/1.3 Pretendard', color: '#1F2937', margin: 0 }}>
                    초대된 가족
                    <span style={{ marginLeft: 8, font: '500 13px/1 Pretendard', padding: '3px 9px', borderRadius: 999, background: 'rgba(199,166,91,.14)', color: '#A88845' }}>{invited.length}명</span>
                  </h3>
                  <span style={{ font: '400 12px/1 Pretendard', color: '#9CA3AF' }}>최대 5명까지 초대하실 수 있습니다</span>
                </div>
              </div>
              {invited.map((p, i) => (
                <div key={i} style={{
                  display: 'flex', alignItems: 'center', gap: 16,
                  padding: '18px 28px',
                  borderBottom: i < invited.length - 1 ? '1px solid rgba(31,53,86,.04)' : 'none',
                }}>
                  <div style={{ width: 44, height: 44, borderRadius: '50%', background: p.c, color: '#fff', font: '600 16px/1 Pretendard', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                    {p.name[0]}
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <span style={{ font: '600 15px/1.3 Pretendard', color: '#1F2937' }}>{p.name}</span>
                      <span style={{ font: '500 11px/1 Pretendard', padding: '3px 8px', borderRadius: 4, background: '#F5F1E8', color: '#6B7280' }}>{p.rel}</span>
                    </div>
                    <div style={{ font: '400 12px/1.4 Pretendard', color: '#9CA3AF', marginTop: 3 }}>{p.email}</div>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    {p.status === 'accepted' ? (
                      <span style={{ font: '500 12px/1 Pretendard', padding: '5px 10px', borderRadius: 999, background: 'rgba(107,155,122,.14)', color: '#3F7551' }}>● 수락 완료</span>
                    ) : (
                      <span style={{ font: '500 12px/1 Pretendard', padding: '5px 10px', borderRadius: 999, background: 'rgba(212,162,76,.14)', color: '#A88845' }}>● 대기 중</span>
                    )}
                  </div>
                  <select defaultValue={p.role} style={{ font: '500 13px/1 Pretendard', padding: '8px 30px 8px 12px', borderRadius: 8, border: '1px solid #E5E7EB', background: '#fff', color: '#4B5563', cursor: 'pointer' }}>
                    <option>편집자</option>
                    <option>방문자</option>
                  </select>
                  <button style={{ background: 'none', border: 'none', padding: 6, cursor: 'pointer', color: '#9CA3AF' }} aria-label="더보기">
                    <i className="ph ph-dots-three-vertical" style={{ fontSize: 18 }}></i>
                  </button>
                </div>
              ))}
            </ErusoCard>
          </div>

          {/* RIGHT — 권한 안내 + 공유링크 */}
          <aside style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <ErusoCard style={{ padding: 22 }}>
              <h4 style={{ font: '600 14px/1.3 Pretendard', color: '#1F2937', margin: '0 0 14px', letterSpacing: '-0.011em' }}>
                <i className="ph-light ph-key" style={{ marginRight: 6, color: '#A88845' }}></i>
                권한 안내
              </h4>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                <div>
                  <div style={{ font: '600 13px/1.3 Pretendard', color: '#304D73', marginBottom: 4 }}>편집자</div>
                  <div style={{ font: '400 12px/1.6 Pretendard', color: '#6B7280' }}>
                    사진 추가, 메시지 검토, 일정 등록 등 추모관 운영을 함께합니다.
                  </div>
                </div>
                <div style={{ height: 1, background: 'rgba(31,53,86,.06)' }}/>
                <div>
                  <div style={{ font: '600 13px/1.3 Pretendard', color: '#8BA888', marginBottom: 4 }}>방문자</div>
                  <div style={{ font: '400 12px/1.6 Pretendard', color: '#6B7280' }}>
                    추모록에 메시지를 남기고 사진첩을 조용히 살펴보실 수 있습니다.
                  </div>
                </div>
              </div>
            </ErusoCard>

            <ErusoCard style={{ padding: 22 }}>
              <h4 style={{ font: '600 14px/1.3 Pretendard', color: '#1F2937', margin: '0 0 12px', letterSpacing: '-0.011em' }}>
                <i className="ph-light ph-link" style={{ marginRight: 6, color: '#A88845' }}></i>
                공유 링크
              </h4>
              <p style={{ font: '400 12px/1.6 Pretendard', color: '#6B7280', margin: '0 0 12px' }}>
                이메일을 모르시면 링크로 안내해 주셔도 됩니다.
              </p>
              <div style={{
                display: 'flex', alignItems: 'center', gap: 0,
                background: '#FAF8F5', borderRadius: 8, padding: '10px 4px 10px 14px',
                border: '1px solid rgba(31,53,86,.06)',
              }}>
                <span style={{ flex: 1, font: '500 12px/1 Pretendard', color: '#4B5563', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  iruso.kr/m/kim-ms/invite?t=…
                </span>
                <button style={{ background: '#fff', border: '1px solid #E5E7EB', borderRadius: 6, padding: '6px 12px', font: '500 12px/1 Pretendard', color: '#304D73', cursor: 'pointer' }}>
                  복사
                </button>
              </div>
              <div style={{ marginTop: 14, padding: '10px 12px', background: 'rgba(199,166,91,.08)', borderRadius: 8, font: '400 11px/1.6 Pretendard', color: '#A88845' }}>
                <i className="ph-light ph-shield" style={{ marginRight: 4 }}></i>
                링크는 7일 후 자동 만료됩니다.
              </div>
            </ErusoCard>

            <button onClick={() => onNav('dashboard')} style={{
              padding: '14px', borderRadius: 10,
              background: '#fff', border: '1px solid #DCE5F3',
              font: '500 14px/1 Pretendard', color: '#304D73', cursor: 'pointer',
              display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 6,
            }}>
              나중에 초대하기 →
            </button>
          </aside>
        </div>
      </div>

      <ErusoFooter />
    </div>
  );
};

window.ScreenInvite = ScreenInvite;
