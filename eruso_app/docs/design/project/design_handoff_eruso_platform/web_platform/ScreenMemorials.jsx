/* 공개 추모관 목록 */

const ScreenMemorials = ({ onNav }) => {
  const [filter, setFilter] = React.useState('all');
  const filters = [
    { id: 'all', l: '전체' },
    { id: 'classic', l: '클래식' },
    { id: 'modern', l: '모던' },
    { id: 'garden', l: '가든' },
    { id: 'minimal', l: '미니멀' },
  ];
  const memorials = [
    { n: '故 김민서 님', d: '2024.05.18', v: 1842, msg: 248, img: '../../assets/template-classic.jpg', t: '클래식', f: 'classic' },
    { n: '故 이종현 님', d: '2024.04.22', v: 956, msg: 156, img: '../../assets/template-garden.jpg', t: '가든', f: 'garden' },
    { n: '故 박상희 님', d: '2024.03.10', v: 1232, msg: 312, img: '../../assets/template-modern.jpg', t: '모던', f: 'modern' },
    { n: '故 최은영 님', d: '2024.02.05', v: 480, msg: 98, img: '../../assets/template-minimal.jpg', t: '미니멀', f: 'minimal' },
    { n: '故 정수현 님', d: '2024.01.18', v: 720, msg: 124, img: '../../assets/template-classic.jpg', t: '클래식', f: 'classic' },
    { n: '故 윤지원 님', d: '2023.12.30', v: 412, msg: 87, img: '../../assets/template-garden.jpg', t: '가든', f: 'garden' },
    { n: '故 강미라 님', d: '2023.11.22', v: 588, msg: 134, img: '../../assets/template-modern.jpg', t: '모던', f: 'modern' },
    { n: '故 임재훈 님', d: '2023.10.08', v: 332, msg: 67, img: '../../assets/template-minimal.jpg', t: '미니멀', f: 'minimal' },
  ];

  return (
    <div style={{ background: '#FAF8F5', minHeight: 'calc(100vh - 80px)', padding: '64px 32px' }}>
      <div style={{ maxWidth: 1200, margin: '0 auto' }}>
        <div style={{ marginBottom: 36 }}>
          <ErusoOverline>memorials</ErusoOverline>
          <h1 style={{ font: '700 36px/1.25 Pretendard', color: '#1F2937', margin: '12px 0 10px', letterSpacing: '-0.022em' }}>
            공개 추모관
          </h1>
          <p style={{ font: '400 15px/1.65 Pretendard', color: '#6B7280', margin: 0 }}>
            가족이 공개한 추모관에서 추모 메시지를 남길 수 있습니다
          </p>
        </div>

        {/* SEARCH + FILTERS */}
        <div style={{ display: 'flex', gap: 16, alignItems: 'center', marginBottom: 28 }}>
          <div style={{ flex: 1, position: 'relative' }}>
            <i className="ph-light ph-magnifying-glass" style={{ position: 'absolute', left: 14, top: '50%', transform: 'translateY(-50%)', color: '#9CA3AF', fontSize: 16 }}></i>
            <input placeholder="이름 또는 추모관명을 검색해 주세요"
              style={{
                width: '100%', boxSizing: 'border-box',
                font: '400 14px/1 Pretendard',
                padding: '14px 14px 14px 42px',
                borderRadius: 10,
                border: '1px solid #E5E7EB',
                background: '#fff',
                outline: 'none',
              }}/>
          </div>
          <select style={{ font: '500 13px/1 Pretendard', padding: '12px 32px 12px 14px', border: '1px solid #E5E7EB', borderRadius: 10, background: '#fff', color: '#4B5563', cursor: 'pointer', minWidth: 140 }}>
            <option>최근 방문순</option>
            <option>최신 등록순</option>
            <option>메시지 많은 순</option>
          </select>
        </div>

        <div style={{ display: 'flex', gap: 8, marginBottom: 28, flexWrap: 'wrap' }}>
          {filters.map(f => (
            <ErusoChip key={f.id} active={filter === f.id} onClick={() => setFilter(f.id)}>{f.l}</ErusoChip>
          ))}
        </div>

        {/* GRID */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 20 }}>
          {memorials.filter(m => filter === 'all' || m.f === filter).map((m, i) => (
            <ErusoCard key={i} onClick={() => onNav('memorial-detail')} style={{ overflow: 'hidden', padding: 0 }}>
              <div style={{ position: 'relative', aspectRatio: '4/3', background: `url(${m.img}) center/cover` }}>
                <span style={{ position: 'absolute', top: 10, left: 10, font: '500 10px/1 Pretendard', padding: '5px 9px', borderRadius: 999, background: 'rgba(255,255,255,.92)', color: '#A88845' }}>{m.t}</span>
              </div>
              <div style={{ padding: 18 }}>
                <h4 style={{ font: '600 16px/1.3 Pretendard', color: '#1F2937', margin: '0 0 4px', letterSpacing: '-0.01em' }}>{m.n}</h4>
                <div style={{ font: '400 12px/1.5 Pretendard', color: '#6B7280', marginBottom: 12 }}>{m.d} 소천</div>
                <div style={{ display: 'flex', gap: 12, font: '400 12px/1 Pretendard', color: '#9CA3AF', alignItems: 'center' }}>
                  <span><i className="ph-light ph-eye" style={{ marginRight: 4 }}></i>{m.v.toLocaleString()}</span>
                  <span><i className="ph-light ph-chat-circle" style={{ marginRight: 4 }}></i>{m.msg}</span>
                </div>
              </div>
            </ErusoCard>
          ))}
        </div>
      </div>

      <ErusoFooter />
    </div>
  );
};

window.ScreenMemorials = ScreenMemorials;
