/* 공개 추모관 — 비회원도 접근 가능한 풀 페이지 */

const PublicMemorial = () => {
  return (
    <div style={{ background: '#FAF8F5', font: '400 14px/1.65 Pretendard, sans-serif', color: '#1F2937' }}>
      {/* MINIMAL HEADER */}
      <header style={{
        position: 'sticky', top: 0, zIndex: 30,
        background: 'rgba(250,248,245,0.88)',
        backdropFilter: 'blur(20px) saturate(140%)',
        borderBottom: '1px solid rgba(31,53,86,.06)',
        padding: '14px 32px',
        display: 'flex', justifyContent: 'space-between', alignItems: 'center',
      }}>
        <img src="../../assets/logo-eruso.svg" style={{ height: 36 }}/>
        <div style={{ display: 'flex', gap: 10 }}>
          <button style={{ padding: '10px 16px', background: 'transparent', border: '1px solid #DCE5F3', borderRadius: 8, font: '500 13px/1 Pretendard', color: '#304D73', cursor: 'pointer' }}>
            <i className="ph-light ph-share-network" style={{ marginRight: 5 }}></i> 공유
          </button>
          <button style={{ padding: '10px 18px', background: '#C7A65B', border: 'none', borderRadius: 8, font: '500 13px/1 Pretendard', color: '#fff', cursor: 'pointer', boxShadow: '0 4px 14px rgba(199,166,91,.28)' }}>
            <i className="ph ph-pencil-line" style={{ marginRight: 5 }}></i> 메시지 남기기
          </button>
        </div>
      </header>

      {/* HERO — FULL BLEED */}
      <section style={{
        position: 'relative', height: 560,
        background: `linear-gradient(180deg, rgba(31,53,86,0.15) 0%, rgba(31,53,86,0.4) 60%, rgba(31,53,86,0.85) 100%), url(../../assets/bg-memorial-park.jpg) center/cover`,
        display: 'flex', alignItems: 'flex-end',
        padding: '64px 32px',
        color: '#F5F1E8',
      }}>
        <div style={{ maxWidth: 1200, margin: '0 auto', width: '100%' }}>
          <div style={{ font: '500 11px/1 Pretendard', letterSpacing: '.22em', color: '#C9A961', textTransform: 'uppercase', marginBottom: 14 }}>
            in loving memory
          </div>
          <h1 style={{ font: '700 64px/1.15 Pretendard, serif', color: '#F5F1E8', margin: '0 0 14px', letterSpacing: '-0.024em' }}>
            故 김민서 님
          </h1>
          <div style={{ height: 1, width: 80, background: 'linear-gradient(90deg, transparent, #C7A65B, transparent)', marginBottom: 18 }}/>
          <p style={{ font: '400 17px/1.7 Pretendard, serif', color: 'rgba(245,241,232,.88)', maxWidth: 540, margin: 0, letterSpacing: '-0.011em' }}>
            1958년 3월 12일 — 2024년 5월 18일 · 향년 66세<br/>
            "오늘을 사랑하라"
          </p>
        </div>
      </section>

      {/* BIO + STATS */}
      <section style={{ padding: '80px 32px', background: '#FAF8F5' }}>
        <div style={{ maxWidth: 920, margin: '0 auto', textAlign: 'center' }}>
          <div style={{ font: '500 11px/1 Pretendard', letterSpacing: '.22em', color: '#A88845', textTransform: 'uppercase', marginBottom: 14 }}>
            life story
          </div>
          <h2 style={{ font: '700 32px/1.3 Pretendard', color: '#1F2937', margin: '0 0 24px', letterSpacing: '-0.018em' }}>
            평생 따뜻한 미소로<br/>다가가셨던 분
          </h2>
          <div style={{ height: 1, width: 60, background: 'linear-gradient(90deg, transparent, #C7A65B, transparent)', margin: '0 auto 36px' }}/>
          <p style={{ font: '400 17px/1.85 Pretendard, serif', color: '#3A3A3A', margin: '0 0 18px', letterSpacing: '-0.011em' }}>
            1958년 봄, 경상북도 안동의 한 마을에서 태어나셨습니다. 어린 시절부터 음악을 사랑하셨던 그녀는 바이올린을 배워 평생의 친구로 삼으셨습니다.
          </p>
          <p style={{ font: '400 17px/1.85 Pretendard, serif', color: '#3A3A3A', margin: 0, letterSpacing: '-0.011em' }}>
            결혼 후에는 가족을 위해 정원을 가꾸셨고, 그 정원은 이웃들에게도 위로의 공간이 되었습니다.
          </p>
        </div>
      </section>

      {/* STATS BAR */}
      <section style={{ padding: '0 32px 80px', background: '#FAF8F5' }}>
        <div style={{
          maxWidth: 920, margin: '0 auto',
          background: '#fff', borderRadius: 18,
          padding: '32px 40px',
          boxShadow: '0 12px 32px rgba(31,53,86,.08)',
          display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)',
        }}>
          {[
            ['1,842', '누적 방문', '명'],
            ['248', '추모 메시지', '건'],
            ['32', '추억의 사진', '장'],
            ['4', 'AI 추모 영상', '편'],
          ].map(([n, l, u], i) => (
            <div key={l} style={{ textAlign: 'center', padding: '0 12px', borderRight: i < 3 ? '1px solid rgba(31,53,86,.08)' : 'none' }}>
              <div style={{ font: '700 36px/1 Pretendard', color: '#1F3556', letterSpacing: '-0.02em', marginBottom: 6 }}>{n}<span style={{ font: '500 14px/1 Pretendard', color: '#A88845', marginLeft: 4 }}>{u}</span></div>
              <div style={{ font: '500 12px/1 Pretendard', color: '#6B7280', letterSpacing: '.04em' }}>{l}</div>
            </div>
          ))}
        </div>
      </section>

      {/* MEMORIAL BOOK SAMPLE */}
      <section style={{ padding: '80px 32px', background: '#F7F5F2' }}>
        <div style={{ maxWidth: 1200, margin: '0 auto' }}>
          <div style={{ textAlign: 'center', marginBottom: 48 }}>
            <div style={{ font: '500 11px/1 Pretendard', letterSpacing: '.22em', color: '#A88845', textTransform: 'uppercase', marginBottom: 12 }}>memorial book</div>
            <h2 style={{ font: '700 32px/1.3 Pretendard', color: '#1F2937', margin: '0 0 14px', letterSpacing: '-0.018em' }}>
              따뜻한 마음이 모인 곳
            </h2>
            <div style={{ height: 1, width: 60, background: 'linear-gradient(90deg, transparent, #C7A65B, transparent)', margin: '0 auto' }}/>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 16 }}>
            {[
              { n: '이지영', m: '늘 따뜻한 미소로 맞아 주시던 모습이 그립습니다. 천상에서 평안하시길 기도합니다.', t: '3시간 전', c: '#A68EC7' },
              { n: '박준호', m: '평생 감사한 마음을 안고 살겠습니다. 어머니께서 가르쳐주신 사랑을 잊지 않겠습니다.', t: '어제', c: '#8BA888' },
              { n: '최민수', m: '항상 응원해 주셨던 마음, 영원히 기억하겠습니다.', t: '2일 전', c: '#C9A0A0' },
              { n: '김서연', m: '어머니, 보고싶습니다. 그곳에서 평안히 쉬세요.', t: '3일 전', c: '#C9A961' },
              { n: '정민호', m: '함께한 모든 순간이 큰 축복이었습니다.', t: '4일 전', c: '#4A6B96' },
              { n: '윤지혜', m: '바이올린 연주 들려주시던 그 시간을 잊지 못합니다.', t: '5일 전', c: '#D4A24C' },
            ].map((msg, i) => (
              <div key={i} style={{ padding: 24, background: '#fff', borderRadius: 14, boxShadow: '0 4px 14px rgba(31,53,86,.06)' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 14 }}>
                  <div style={{ width: 36, height: 36, borderRadius: '50%', background: msg.c, color: '#fff', font: '600 14px/1 Pretendard', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>{msg.n[0]}</div>
                  <div>
                    <div style={{ font: '500 14px/1.3 Pretendard', color: '#1F2937' }}>{msg.n} 님</div>
                    <div style={{ font: '400 11px/1.3 Pretendard', color: '#9CA3AF', marginTop: 1 }}>{msg.t}</div>
                  </div>
                </div>
                <p style={{ font: '400 14px/1.75 Pretendard, serif', color: '#3A3A3A', margin: 0, letterSpacing: '-0.011em' }}>{msg.m}</p>
              </div>
            ))}
          </div>
          <div style={{ textAlign: 'center', marginTop: 36 }}>
            <button style={{ padding: '13px 28px', background: '#fff', border: '1px solid #DCE5F3', borderRadius: 999, font: '500 14px/1 Pretendard', color: '#304D73', cursor: 'pointer' }}>
              메시지 전체 보기 (248개) →
            </button>
          </div>
        </div>
      </section>

      {/* PHOTO STRIP */}
      <section style={{ padding: '80px 32px', background: '#FAF8F5' }}>
        <div style={{ maxWidth: 1200, margin: '0 auto' }}>
          <div style={{ textAlign: 'center', marginBottom: 48 }}>
            <div style={{ font: '500 11px/1 Pretendard', letterSpacing: '.22em', color: '#A88845', textTransform: 'uppercase', marginBottom: 12 }}>memories in photos</div>
            <h2 style={{ font: '700 32px/1.3 Pretendard', color: '#1F2937', margin: 0, letterSpacing: '-0.018em' }}>
              빛나는 순간들
            </h2>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 12 }}>
            {[
              '../../assets/chrysanthemum.jpg',
              '../../assets/bg-memorial-park.jpg',
              '../../assets/template-garden.jpg',
              '../../assets/template-classic.jpg',
              '../../assets/template-minimal.jpg',
              '../../assets/bg-bokeh-candles.jpg',
              '../../assets/chrysanthemum.jpg',
              '../../assets/template-garden.jpg',
            ].map((src, i) => (
              <div key={i} style={{
                aspectRatio: i % 5 === 0 ? '3/4' : '1',
                background: `url(${src}) center/cover`,
                borderRadius: 12,
                gridColumn: i === 0 ? 'span 2' : 'span 1',
                gridRow: i === 0 ? 'span 2' : 'span 1',
              }}/>
            ))}
          </div>
        </div>
      </section>

      {/* CTA — LEAVE A MESSAGE */}
      <section style={{
        padding: '88px 32px', textAlign: 'center', color: '#F5F1E8',
        background: `linear-gradient(135deg, rgba(31,53,86,0.92), rgba(48,77,115,0.88)), url(../../assets/bg-bokeh-candles.jpg) center/cover`,
      }}>
        <div style={{ font: '500 11px/1 Pretendard', letterSpacing: '.22em', color: '#C9A961', textTransform: 'uppercase', marginBottom: 12 }}>join us</div>
        <h2 style={{ font: '700 40px/1.3 Pretendard', color: '#F5F1E8', margin: '0 0 14px', letterSpacing: '-0.022em' }}>
          따뜻한 마음을 남겨 주세요
        </h2>
        <div style={{ height: 1, width: 60, background: 'linear-gradient(90deg, transparent, #C7A65B, transparent)', margin: '0 auto 18px' }}/>
        <p style={{ font: '400 16px/1.7 Pretendard', color: 'rgba(245,241,232,.78)', maxWidth: 460, margin: '0 auto 32px' }}>
          가족에게 큰 위로가 됩니다. 추모관 방문이 처음이신가요?<br/>이름과 한 줄의 마음만으로도 충분합니다.
        </p>
        <button style={{ padding: '15px 32px', background: '#C7A65B', border: 'none', borderRadius: 8, color: '#fff', font: '600 15px/1 Pretendard', cursor: 'pointer', boxShadow: '0 8px 24px rgba(199,166,91,.32)' }}>
          메시지 남기기 →
        </button>
      </section>

      {/* FOOTER */}
      <footer style={{ padding: '40px 32px', background: '#1F3556', color: 'rgba(245,241,232,.55)', textAlign: 'center' }}>
        <img src="../../assets/logo-eruso-light.svg" style={{ height: 40, marginBottom: 14 }}/>
        <div style={{ font: '400 12px/1.5 Pretendard' }}>
          이 추모관은 eruso 디지털 추모 서비스로 만들어졌습니다 · © 2025 eruso. eternal memory.
        </div>
      </footer>
    </div>
  );
};

window.PublicMemorial = PublicMemorial;
