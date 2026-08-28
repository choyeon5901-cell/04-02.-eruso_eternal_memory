/**
 * ResultCard.jsx
 * 파이프라인 결과 표시 카드
 *
 * 서버 응답 구조:
 *   { stt, nlp, db, action, child_mode }
 *
 * action.type:
 *   navigate   → 이동 중 안내 표시
 *   show_card  → 결과 카드 (기일/시설/인사 등)
 *   ask_input  → 추가 입력 안내
 *   staff_call → 직원 호출 확인
 */
import React from 'react';
import { useNavigate } from 'react-router-dom';

const INTENT_ICON = {
  location_query: '📍',
  anniversary:    '📅',
  reservation:    '📋',
  facility_info:  '🏢',
  staff_call:     '🔔',
  greeting:       '👋',
  unknown:        '🎤',
};

export default function ResultCard({ result }) {
  const navigate = useNavigate();
  if (!result) return null;

  const { stt, nlp, db, action, child_mode } = result;
  const intent  = nlp?.intent  || 'unknown';
  const conf    = nlp?.confidence ?? 0;
  const display = action?.display || {};
  const vars    = db?.vars || {};

  return (
    <div style={S.card}>
      <style>{`@keyframes fadeSlide{from{opacity:0;transform:translateY(12px)}to{opacity:1;transform:translateY(0)}}`}</style>

      {/* ── 인식된 발화 ── */}
      {stt?.corrected_text && (
        <div style={S.transcriptBox}>
          <span style={S.transcriptLabel}>🎙️ 인식</span>
          <span style={S.transcriptText}>"{stt.corrected_text}"</span>
          {stt.corrected_text !== stt.raw_text && (
            <span style={S.corrected}>교정됨</span>
          )}
          {child_mode && (
            <span style={{ ...S.corrected, background: 'rgba(76,175,80,0.2)', color: '#81c784' }}>
              👦 아동
            </span>
          )}
        </div>
      )}

      {/* ── 의도 배지 ── */}
      <div style={S.intentRow}>
        <span style={S.intentIcon}>{INTENT_ICON[intent] || '❓'}</span>
        <span style={S.intentLabel}>
          {nlp?.intent_info?.label || intent}
        </span>
        <span style={S.confBadge(conf)}>
          {Math.round(conf * 100)}%
        </span>
      </div>

      <hr style={S.divider} />

      {/* ── 메인 결과 ── */}
      <div style={S.mainBox(action?.type)}>

        {/* 이동 중 */}
        {(action?.type === 'navigate' || action?.type === 'ask_input') && (
          <div style={{ textAlign: 'center' }}>
            <div style={{ fontSize: 52, marginBottom: 12 }}>{display.icon || '→'}</div>
            <div style={S.mainTitle}>{display.title}</div>
            <div style={S.mainContent}>{display.content}</div>
            <div style={{ marginTop: 16, color: 'rgba(255,255,255,0.4)', fontSize: 16 }}>
              ⏳ 화면으로 이동합니다…
            </div>
          </div>
        )}

        {/* 결과 카드 */}
        {action?.type === 'show_card' && (
          <>
            <div style={{ fontSize: 44, marginBottom: 10 }}>{display.icon || '✅'}</div>
            <div style={S.mainTitle}>{display.title}</div>
            <div style={S.mainContent}>{display.content}</div>

            {/* 기일 D-day */}
            {display.dday != null && (
              <div style={S.ddayBox}>
                {Number(display.dday) === 0 ? '🌸 오늘이 기일입니다'
                : Number(display.dday) > 0  ? `⏳ 기일까지 ${display.dday}일`
                                             : `📖 기일로부터 ${Math.abs(Number(display.dday))}일`}
              </div>
            )}

            {/* 추모관 바로가기 (봉안함 위치가 있고 room_id가 있을 때) */}
            {vars.room_id && (
              <button
                onClick={() => navigate(`/memorial/${vars.room_id}/public`, { state: { from: 'kiosk' } })}
                style={S.memorialBtn}
              >
                🕯️ {vars.name || '고인'}님 추모관 방문하기 →
              </button>
            )}
          </>
        )}

        {/* 직원 호출 */}
        {action?.type === 'staff_call' && (
          <>
            <div style={{ fontSize: 52, marginBottom: 12 }}>🔔</div>
            <div style={S.mainTitle}>직원을 호출했습니다</div>
            <div style={S.mainContent}>잠시만 기다려 주세요.</div>
          </>
        )}

        {/* ask_input 추가 안내 */}
        {action?.type === 'ask_input' && (
          <div style={{ marginTop: 12, color: 'rgba(255,255,255,0.5)', fontSize: 17 }}>
            성함을 직접 입력하시거나 🎤 음성으로 말씀해 주세요
          </div>
        )}
      </div>
    </div>
  );
}

// ── 스타일 ────────────────────────────────────────────────────────
const S = {
  card: {
    background: 'rgba(255,255,255,0.06)',
    border: '1px solid rgba(255,255,255,0.12)',
    borderRadius: 2, padding: '28px 36px',
    maxWidth: 680, width: '100%',
    animation: 'fadeSlide 0.35s ease',
    display: 'flex', flexDirection: 'column', gap: 0,
  },
  transcriptBox: {
    display: 'flex', alignItems: 'center', gap: 10,
    marginBottom: 16, flexWrap: 'wrap',
  },
  transcriptLabel: {
    color: 'rgba(255,255,255,0.4)', fontSize: 15,
  },
  transcriptText: {
    color: 'rgba(255,255,255,0.8)', fontSize: 20, fontStyle: 'italic',
  },
  corrected: {
    fontSize: 12, padding: '2px 8px', borderRadius: 2,
    background: 'rgba(200,169,110,0.2)', color: '#c8a96e',
  },
  intentRow: {
    display: 'flex', alignItems: 'center', gap: 10, marginBottom: 16,
  },
  intentIcon: { fontSize: 28 },
  intentLabel: { color: 'rgba(255,255,255,0.7)', fontSize: 18, flex: 1 },
  confBadge: (conf) => ({
    fontSize: 13, padding: '3px 10px', borderRadius: 2,
    background: conf >= 0.7 ? 'rgba(76,175,80,0.2)'
              : conf >= 0.45 ? 'rgba(255,193,7,0.2)'
              : 'rgba(239,83,80,0.2)',
    color: conf >= 0.7 ? '#81c784' : conf >= 0.45 ? '#ffd54f' : '#ef9a9a',
  }),
  divider: { border: 'none', borderTop: '1px solid rgba(255,255,255,0.08)', margin: '0 0 20px' },
  mainBox: (type) => ({
    display: 'flex', flexDirection: 'column', alignItems: 'center',
    padding: '20px 16px', borderRadius: 2, textAlign: 'center',
    background: type === 'staff_call'
      ? 'rgba(239,83,80,0.1)'
      : type === 'navigate' || type === 'ask_input'
        ? 'rgba(30,136,229,0.1)'
        : 'rgba(200,169,110,0.08)',
    border: `1px solid ${
      type === 'staff_call' ? 'rgba(239,83,80,0.3)'
      : type === 'navigate' || type === 'ask_input' ? 'rgba(30,136,229,0.3)'
      : 'rgba(200,169,110,0.25)'
    }`,
  }),
  mainTitle: {
    color: '#f0d97a', fontSize: 30, fontWeight: 800, marginBottom: 8,
  },
  mainContent: {
    color: 'rgba(255,255,255,0.75)', fontSize: 22, lineHeight: 1.6,
  },
  ddayBox: {
    marginTop: 14, padding: '10px 20px',
    background: 'rgba(30,136,229,0.15)', borderRadius: 2,
    fontSize: 20, color: '#90caf9', fontWeight: 700,
  },
  memorialBtn: {
    marginTop: 18, padding: '14px 28px', fontSize: 17, fontWeight: 700,
    background: 'rgba(100,181,246,0.2)', border: '1px solid rgba(100,181,246,0.45)',
    borderRadius: 2, color: '#90caf9', cursor: 'pointer',
  },
};
