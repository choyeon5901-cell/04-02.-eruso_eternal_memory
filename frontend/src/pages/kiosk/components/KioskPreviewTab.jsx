/**
 * KioskPreviewTab.jsx
 * 대시보드 내 키오스크 미리보기 탭
 * - iframe으로 kiosk-ui (port 3001 / 3000) 임베드
 * - 서버 미연결 시 직접 테스트 UI 제공
 */
import React, { useState, useEffect } from 'react';

const KIOSK_URL    = process.env.REACT_APP_KIOSK_URL || 'http://localhost:3001';
const KIOSK_API    = process.env.REACT_APP_KIOSK_API || 'http://localhost:1220';

export default function KioskPreviewTab() {
  const [serverOk, setServerOk] = useState(null); // null=checking, true, false
  const [activeView, setActiveView] = useState('preview'); // preview | test | logs
  const [logs, setLogs] = useState([]);
  const [testText, setTestText] = useState('어머니 봉안함이 어디 있어요?');
  const [testResult, setTestResult] = useState(null);
  const [testing, setTesting] = useState(false);

  // 서버 상태 체크
  useEffect(() => {
    fetch(`${KIOSK_API}/api/health`)
      .then(r => r.json())
      .then(d => setServerOk(d.status === 'ok'))
      .catch(() => setServerOk(false));
  }, []);

  // 텍스트 → TTS 직접 테스트 (파이프라인 우회)
  const handleTextTest = async () => {
    setTesting(true);
    setTestResult(null);
    const ts = new Date().toLocaleTimeString('ko-KR');
    addLog(`[${ts}] 테스트 입력: "${testText}"`);

    try {
      // TTS API 직접 호출
      const res = await fetch(`${KIOSK_API}/api/text-pipeline`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: testText }),
      });
      const data = await res.json();
      setTestResult(data);
      addLog(`[${ts}] 의도: ${data.nlp?.intent} | DB: ${data.db?.subKey} | TTS: ${data.tts?.audio_url ? '✅' : '❌'}`);
    } catch (err) {
      addLog(`[${ts}] ❌ 오류: ${err.message}`);
    }
    setTesting(false);
  };

  const addLog = (msg) => setLogs(prev => [msg, ...prev].slice(0, 50));

  // 직원 호출 테스트
  const testStaffCall = async () => {
    const ts = new Date().toLocaleTimeString('ko-KR');
    try {
      const res = await fetch(`${KIOSK_API}/api/staff-call`, { method: 'POST' });
      const d = await res.json();
      addLog(`[${ts}] 직원 호출: ${d.message}`);
    } catch { addLog(`[${ts}] 직원 호출 실패`); }
  };

  return (
    <div style={{ padding: 24, background: '#0d1117', minHeight: '100%', color: '#fff' }}>

      {/* 헤더 */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 16, marginBottom: 24 }}>
        <h2 style={{ fontSize: 24, fontWeight: 700 }}>🎙️ 키오스크 AI 안내 시스템</h2>
        <StatusBadge ok={serverOk} />
      </div>

      {/* 탭 */}
      <div style={{ display: 'flex', gap: 4, marginBottom: 20, borderBottom: '1px solid #30363d' }}>
        {[
          { key: 'preview', label: '🖥️ 화면 미리보기' },
          { key: 'test',    label: '🧪 파이프라인 테스트' },
          { key: 'logs',    label: `📋 로그 (${logs.length})` },
        ].map(t => (
          <button key={t.key} onClick={() => setActiveView(t.key)} style={{
            padding: '10px 20px', fontSize: 14, border: 'none', cursor: 'pointer',
            background: activeView === t.key ? '#1e88e5' : 'transparent',
            color: activeView === t.key ? '#fff' : '#8b949e',
            borderRadius: '8px 8px 0 0',
          }}>{t.label}</button>
        ))}
      </div>

      {/* ── 미리보기 ── */}
      {activeView === 'preview' && (
        <div>
          {serverOk === false ? (
            <div style={infoBox('warning')}>
              ⚠️ 키오스크 UI 서버 미연결 (http://localhost:3001)<br />
              <code style={{ fontSize: 13, opacity: 0.8 }}>
                cd kiosk-ui && npm install && npm start
              </code>
            </div>
          ) : (
            <iframe
              src={KIOSK_URL}
              style={{
                width: '100%', height: 'calc(100vh - 220px)',
                border: '1px solid #30363d', borderRadius: 2,
                background: '#0a0e1a',
              }}
              title="키오스크 미리보기"
            />
          )}
        </div>
      )}

      {/* ── 파이프라인 테스트 ── */}
      {activeView === 'test' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 20, maxWidth: 700 }}>
          <div style={infoBox('info')}>
            실제 음성 없이 텍스트로 파이프라인 전체를 테스트합니다.<br />
            NLP → DB 조회 → TTS 응답 생성 순서로 실행됩니다.
          </div>

          {/* 입력 */}
          <div style={{ display: 'flex', gap: 12 }}>
            <input
              value={testText}
              onChange={e => setTestText(e.target.value)}
              onKeyDown={e => e.key === 'Enter' && handleTextTest()}
              style={{
                flex: 1, padding: '12px 16px', fontSize: 18,
                background: '#161b22', border: '1px solid #30363d',
                borderRadius: 2, color: '#fff', outline: 'none',
              }}
              placeholder="예: 어머니 봉안함이 어디 있어요?"
            />
            <button
              onClick={handleTextTest}
              disabled={testing}
              style={{
                padding: '12px 24px', fontSize: 16, fontWeight: 700,
                background: testing ? '#30363d' : '#1e88e5',
                border: 'none', borderRadius: 2, color: '#fff', cursor: testing ? 'wait' : 'pointer',
              }}
            >
              {testing ? '처리 중...' : '▶ 실행'}
            </button>
          </div>

          {/* 빠른 예시 */}
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {['홍길동 봉안함 위치', '어머니 기일이 언제예요', '화장실 어디예요', '직원 불러주세요'].map(ex => (
              <button key={ex} onClick={() => setTestText(ex)} style={{
                padding: '6px 14px', fontSize: 13, background: '#21262d',
                border: '1px solid #30363d', borderRadius: 2, color: '#8b949e', cursor: 'pointer',
              }}>{ex}</button>
            ))}
          </div>

          {/* 결과 */}
          {testResult && <TestResultView result={testResult} />}

          {/* 직원 호출 테스트 */}
          <div style={{ marginTop: 12, paddingTop: 16, borderTop: '1px solid #21262d' }}>
            <button onClick={testStaffCall} style={{
              padding: '10px 20px', background: '#e65100',
              border: 'none', borderRadius: 2, color: '#fff', cursor: 'pointer', fontSize: 14,
            }}>
              🔔 직원 호출 테스트
            </button>
          </div>
        </div>
      )}

      {/* ── 로그 ── */}
      {activeView === 'logs' && (
        <div style={{ fontFamily: 'monospace', fontSize: 13 }}>
          {logs.length === 0
            ? <div style={{ color: '#8b949e' }}>로그 없음 — 테스트를 실행하면 여기에 표시됩니다.</div>
            : logs.map((l, i) => (
              <div key={i} style={{
                padding: '6px 10px', borderBottom: '1px solid #21262d',
                color: l.includes('❌') ? '#f85149' : l.includes('✅') ? '#3fb950' : '#c9d1d9',
              }}>{l}</div>
            ))}
        </div>
      )}
    </div>
  );
}

// 서버 상태 배지
function StatusBadge({ ok }) {
  if (ok === null) return <span style={badge('#8b949e')}>⏳ 확인 중</span>;
  return ok
    ? <span style={badge('#238636')}>🟢 서버 연결됨</span>
    : <span style={badge('#da3633')}>🔴 서버 미연결</span>;
}

// 테스트 결과 표시
function TestResultView({ result }) {
  const { nlp, db, tts } = result;
  return (
    <div style={{ background: '#161b22', border: '1px solid #30363d', borderRadius: 2, padding: 20 }}>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 16, marginBottom: 16 }}>
        <Cell label="NLP 의도" value={`${nlp?.intent || '-'} (${Math.round((nlp?.confidence||0)*100)}%)`} />
        <Cell label="DB 결과"  value={db?.subKey || '-'} />
        <Cell label="TTS"      value={tts?.audio_url ? '✅ 생성됨' : '❌'} />
      </div>
      {tts?.text && (
        <div style={{ padding: '12px 16px', background: '#0d1117', borderRadius: 2, color: '#e6edf3', fontSize: 15, lineHeight: 1.7, whiteSpace: 'pre-line' }}>
          {tts.text}
        </div>
      )}
      {tts?.audio_url && (
        <audio controls src={`${KIOSK_API}${tts.audio_url}`} aria-label="안내 음성" style={{ marginTop: 12, width: '100%' }} />
      )}
    </div>
  );
}

function Cell({ label, value }) {
  return (
    <div style={{ background: '#0d1117', borderRadius: 2, padding: '10px 14px' }}>
      <div style={{ color: '#8b949e', fontSize: 12, marginBottom: 4 }}>{label}</div>
      <div style={{ color: '#e6edf3', fontSize: 14, fontWeight: 600 }}>{value}</div>
    </div>
  );
}

const badge = (bg) => ({
  padding: '4px 12px', borderRadius: 2,
  background: bg + '33', border: `1px solid ${bg}`,
  color: '#fff', fontSize: 13,
});

const infoBox = (type) => ({
  padding: '14px 18px', borderRadius: 2, fontSize: 14, lineHeight: 1.7,
  background: type === 'warning' ? 'rgba(187,128,9,0.15)' : 'rgba(30,136,229,0.1)',
  border: `1px solid ${type === 'warning' ? 'rgba(187,128,9,0.4)' : 'rgba(30,136,229,0.3)'}`,
  color: '#e6edf3',
});
