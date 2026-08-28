/**
 * KioskApp.js — 키오스크 메인 (별도 운영 대응)
 *
 * /kiosk 한 화면에서 전체 흐름:
 *   idle → 음성/텍스트 → 위치 | 기일 | 동명이인 | 시설 | 오류
 */
import React, { useState, useCallback, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { getCurrentUser } from '../../auth';
import IdleScreen from './components/IdleScreen';
import MicButton from './components/MicButton';
import ResultCard from './components/ResultCard';
import TTSSettingsModal from './components/TTSSettingsModal';
import { useVoice } from './hooks/useVoice';
import { useTTS } from './hooks/useTTS';

const KIOSK_API = process.env.REACT_APP_KIOSK_API || 'http://localhost:1220';
const STANDALONE = String(process.env.REACT_APP_KIOSK_STANDALONE || '').toLowerCase() === 'true'
  || String(process.env.REACT_APP_KIOSK_STANDALONE || '') === '1';
const IDLE_TIMEOUT = 25000;
const GOLD = '#c8a96e';

// ── 위치 결과 카드 ────────────────────────────────────────────────
function LocationCard({ item, onReset, onMemorial, speak }) {
  return (
    <div style={{ width: '100%', maxWidth: 680, display: 'flex', flexDirection: 'column',
      alignItems: 'center', gap: 20 }}>
      <div style={{ width: '100%', background: 'rgba(200,169,110,0.1)',
        border: `1px solid rgba(200,169,110,0.4)`, borderRadius: 2, padding: '32px 36px',
        textAlign: 'center' }}>
        <p style={{ color: 'rgba(240,240,240,0.6)', fontSize: 18, margin: '0 0 8px' }}>봉안함 위치</p>
        <p style={{ color: GOLD, fontSize: 44, fontWeight: 900, margin: '0 0 8px' }}>{item.name}</p>
        <p style={{ color: '#fff', fontSize: 30, fontWeight: 700, margin: '0 0 20px' }}>
          {item.full_location || item.location}
        </p>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 12 }}>
          {[
            ['건물', item.building],
            ['층', (item.floor || '') + '층'],
            ['위치', (item.room || '') + '실 ' + (item.number || '') + '호'],
          ].map(([label, val]) => val && val !== '층' && val !== '실 호' ? (
            <div key={label} style={{ background: 'rgba(200,169,110,0.1)', borderRadius: 2, padding: '12px 8px' }}>
              <p style={{ fontSize: 13, color: 'rgba(240,240,240,0.5)', margin: '0 0 4px' }}>{label}</p>
              <p style={{ fontSize: 20, fontWeight: 700, color: '#f0f0f0', margin: 0 }}>{val}</p>
            </div>
          ) : null)}
        </div>
        <p style={{ fontSize: 15, color: 'rgba(240,240,240,0.4)', marginTop: 16 }}>
          엘리베이터로 {item.floor}층 이동 후 안내 표지판을 따라가세요
        </p>
      </div>
      <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', justifyContent: 'center' }}>
        <button onClick={() => speak(`${item.name}님의 봉안함은 ${item.full_location || item.location}입니다.`)}
          style={S.gold}>다시 듣기</button>
        {item.memorial_room_id && (
          <button onClick={() => onMemorial(item)} style={S.memorial}>추모관 방문</button>
        )}
        <button onClick={onReset} style={S.ghost}>← 처음으로</button>
      </div>
    </div>
  );
}

// ── 동명이인 선택 ─────────────────────────────────────────────────
function ChooseCard({ candidates, title, onSelect, onReset }) {
  return (
    <div style={{ width: '100%', maxWidth: 680, display: 'flex', flexDirection: 'column', gap: 16 }}>
      <p style={{ color: GOLD, fontSize: 22, fontWeight: 700, textAlign: 'center', margin: 0 }}>
        {title || '찾으시는 분을 선택해 주세요'}
      </p>
      {candidates.map((item, i) => (
        <div key={i} onClick={() => onSelect(item)}
          style={{ padding: '20px 24px', background: 'rgba(255,255,255,0.06)',
            border: `1px solid rgba(200,169,110,0.3)`, borderRadius: 2,
            display: 'flex', alignItems: 'center', gap: 16, cursor: 'pointer',
            minHeight: 72 }}
          onMouseEnter={e => { e.currentTarget.style.background = 'rgba(200,169,110,0.12)'; }}
          onMouseLeave={e => { e.currentTarget.style.background = 'rgba(255,255,255,0.06)'; }}>
          {candidates.length > 1 && (
            <div style={{ width: 44, height: 44, borderRadius: '50%',
              background: 'rgba(200,169,110,0.25)', border: `2px solid rgba(200,169,110,0.6)`,
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              fontSize: 20, fontWeight: 900, color: GOLD, flexShrink: 0 }}>
              {i + 1}
            </div>
          )}
          <div>
            <strong style={{ fontSize: 22, color: GOLD }}>{item.name}</strong>
            <span style={{ marginLeft: 12, color: 'rgba(240,240,240,0.7)', fontSize: 17 }}>
              {item.full_location || item.location || item.date || ''}
            </span>
          </div>
        </div>
      ))}
      <button onClick={onReset} style={{ ...S.ghost, alignSelf: 'center', marginTop: 8 }}>← 처음으로</button>
    </div>
  );
}

// ── 이름 입력 요청 ────────────────────────────────────────────────
function AskNameCard({ onSearch, onVoice, onReset, title, hint }) {
  const [name, setName] = useState('');
  const ref = useRef(null);
  useEffect(() => { setTimeout(() => ref.current?.focus(), 150); }, []);

  return (
    <div style={{ width: '100%', maxWidth: 560, display: 'flex', flexDirection: 'column', gap: 18 }}>
      <p style={{ color: GOLD, fontSize: 26, fontWeight: 800, textAlign: 'center', margin: 0 }}>
        {title || '봉안함 위치 찾기'}
      </p>
      <p style={{ color: 'rgba(255,255,255,0.65)', fontSize: 18, textAlign: 'center', margin: 0 }}>
        {hint || '고인의 성함을 입력하시거나 음성으로 말씀해 주세요'}
      </p>
      <input
        ref={ref}
        value={name}
        onChange={e => setName(e.target.value)}
        onKeyDown={e => e.key === 'Enter' && name.trim() && onSearch(name.trim())}
        placeholder="예: 홍길동"
        autoComplete="off"
        style={{ fontSize: 28, padding: '18px 22px', borderRadius: 2,
          border: `2px solid rgba(200,169,110,0.5)`, background: 'rgba(255,255,255,0.08)',
          color: '#fff', outline: 'none' }}
      />
      <div style={{ display: 'flex', gap: 12 }}>
        <button onClick={() => name.trim() && onSearch(name.trim())}
          disabled={!name.trim()}
          style={{ ...S.gold, flex: 1, fontSize: 20, opacity: name.trim() ? 1 : 0.5, minHeight: 56 }}>
          검색
        </button>
        <button onClick={onVoice} style={{ ...S.blue, padding: '16px 28px', fontSize: 20, minHeight: 56 }}>
          음성
        </button>
      </div>
      <button onClick={onReset} style={{ ...S.ghost, alignSelf: 'center' }}>← 처음으로</button>
    </div>
  );
}

const S = {
  gold: {
    padding: '16px 32px', fontSize: 18, fontWeight: 700, background: GOLD,
    color: '#0a1628', border: 'none', borderRadius: 2, cursor: 'pointer',
  },
  ghost: {
    padding: '14px 32px', fontSize: 18, background: 'rgba(255,255,255,0.08)',
    border: '1px solid rgba(255,255,255,0.2)', borderRadius: 2, color: '#fff', cursor: 'pointer',
  },
  blue: {
    background: 'linear-gradient(135deg,#1e88e5,#1565c0)', border: 'none',
    borderRadius: 2, color: '#fff', cursor: 'pointer', fontWeight: 700,
  },
  memorial: {
    padding: '16px 32px', fontSize: 18, fontWeight: 700,
    background: 'linear-gradient(135deg,rgba(100,181,246,0.25),rgba(30,136,229,0.25))',
    border: '1px solid rgba(100,181,246,0.5)', borderRadius: 2, color: '#90caf9', cursor: 'pointer',
  },
};

// ── 메인 ─────────────────────────────────────────────────────────
export default function KioskApp() {
  const navigate = useNavigate();
  const currentUser = getCurrentUser();
  const { voices, settings, updateSettings, speak, cancel: cancelTTS } = useTTS();

  // screen: idle | listening | ask_name | choose | location | result | error | staff
  const [screen, setScreen] = useState('idle');
  const [showSettings, setShowSettings] = useState(false);
  const [locItem, setLocItem] = useState(null);
  const [candidates, setCandidates] = useState([]);
  const [chooseTitle, setChooseTitle] = useState('');
  const [chooseMode, setChooseMode] = useState('location'); // location | anniversary
  const [pipelineResult, setPipelineResult] = useState(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [askIntent, setAskIntent] = useState('location'); // location | anniversary
  const [apiOnline, setApiOnline] = useState(true);
  const idleResetRef = useRef(null);

  // API 헬스 폴링 (별도 운영 현장용)
  useEffect(() => {
    let alive = true;
    const check = async () => {
      try {
        const r = await fetch(`${KIOSK_API}/api/health`, { signal: AbortSignal.timeout(3000) });
        if (alive) setApiOnline(r.ok);
      } catch {
        if (alive) setApiOnline(false);
      }
    };
    check();
    const t = setInterval(check, 15000);
    return () => { alive = false; clearInterval(t); };
  }, []);

  // 결과 화면 자동 복귀
  useEffect(() => {
    if (!['location', 'choose', 'result', 'staff'].includes(screen)) return undefined;
    const t = setTimeout(() => goIdle(), IDLE_TIMEOUT);
    return () => clearTimeout(t);
  }, [screen]); // eslint-disable-line react-hooks/exhaustive-deps

  const goIdle = useCallback(() => {
    cancelTTS();
    setScreen('idle');
    setLocItem(null);
    setCandidates([]);
    setChooseTitle('');
    setErrorMsg('');
    setPipelineResult(null);
    setAskIntent('location');
    setChooseMode('location');
  }, [cancelTTS]);

  const showLocation = useCallback((item) => {
    const normalized = {
      ...item,
      full_location: item.full_location || item.location || '',
      memorial_room_id: item.memorial_room_id || item.room_id || null,
    };
    setLocItem(normalized);
    setScreen('location');
    speak(`${normalized.name}님의 봉안함은 ${normalized.full_location}입니다.`);
  }, [speak]);

  const searchByName = useCallback(async (name) => {
    try {
      const res = await fetch(`${KIOSK_API}/api/location?name=${encodeURIComponent(name)}`);
      const data = await res.json();
      if (data.found && data.results?.length > 0) {
        if (data.results.length === 1) {
          showLocation(data.results[0]);
        } else {
          setCandidates(data.results);
          setChooseMode('location');
          setChooseTitle(`${data.results.length}명의 결과가 있습니다. 찾으시는 분을 선택해 주세요.`);
          setScreen('choose');
          const names = data.results.map((r, i) => `${i + 1}번 ${r.name}`).join(', ');
          speak(`${data.results.length}명의 결과가 있습니다. ${names}. 화면을 눌러 선택해 주세요.`);
        }
      } else {
        speak('해당 성함을 찾지 못했습니다. 다시 입력해 주세요.');
        setErrorMsg('해당 성함을 찾지 못했습니다. 다시 입력해 주세요.');
        setAskIntent('location');
        setScreen('ask_name');
      }
    } catch {
      speak('서버 연결에 문제가 있습니다. 잠시 후 다시 시도해 주세요.');
      setErrorMsg('서버 오류가 발생했습니다.');
      setAskIntent('location');
      setScreen('ask_name');
    }
  }, [speak, showLocation]);

  const searchAnniversary = useCallback(async (name) => {
    try {
      const res = await fetch(`${KIOSK_API}/api/anniversary?name=${encodeURIComponent(name)}`);
      const data = await res.json();

      // 응답 형태: { found, name, date, dday, ... } 또는 { results: [...] }
      if (data.results?.length > 1) {
        setCandidates(data.results);
        setChooseMode('anniversary');
        setChooseTitle(`${data.results.length}명의 결과가 있습니다. 기일을 확인할 분을 선택해 주세요.`);
        setScreen('choose');
        speak(`${data.results.length}명의 결과가 있습니다. 화면에서 선택해 주세요.`);
        return;
      }

      const row = data.results?.[0] || (data.found ? data : null);
      const date = row?.date
        || row?.anniversary_solar
        || row?.anniversary_solar_display
        || row?.anniversary_lunar
        || '';
      if (row && date) {
        const person = row.name || name;
        const dday = row.dday ?? null;
        const result = {
          nlp: { intent: 'anniversary', intent_info: { label: '기일 안내' }, confidence: 1 },
          db: { vars: { name: person, date, dday, room_id: row.memorial_room_id || row.room_id } },
          action: {
            type: 'show_card',
            display: {
              title: `${person}님 기일`,
              content: date,
              dday,
              icon: '📅',
            },
            speak: `${person}님의 기일은 ${date}입니다.`,
          },
        };
        setPipelineResult(result);
        setScreen('result');
        speak(result.action.speak);
      } else {
        speak('해당 성함의 기일을 찾지 못했습니다. 다시 입력해 주세요.');
        setErrorMsg('해당 성함의 기일을 찾지 못했습니다.');
        setAskIntent('anniversary');
        setScreen('ask_name');
      }
    } catch {
      speak('서버 연결에 문제가 있습니다.');
      setErrorMsg('서버 오류가 발생했습니다.');
      setAskIntent('anniversary');
      setScreen('ask_name');
    }
  }, [speak]);

  const handleChooseSelect = useCallback((item) => {
    if (chooseMode === 'anniversary') {
      searchAnniversary(item.name);
    } else {
      showLocation(item);
    }
  }, [chooseMode, searchAnniversary, showLocation]);

  // 파이프라인 응답 처리
  const handleResult = useCallback((data) => {
    const action = data.action || {};
    if (action.speak) speak(action.speak);

    if (action.type === 'navigate' && action.params?.name) {
      showLocation({
        name: action.params.name,
        full_location: action.params.location,
        building: action.params.building,
        floor: action.params.floor,
        room: action.params.room,
        number: action.params.number,
        memorial_room_id: action.params.room_id || null,
      });
      return;
    }

    if (action.type === 'choose_person' && action.candidates?.length > 0) {
      setCandidates(action.candidates);
      setChooseMode(action.intentHint === 'anniversary' ? 'anniversary' : 'location');
      setChooseTitle(action.display?.content || '찾으시는 분을 선택해 주세요.');
      setScreen('choose');
      return;
    }

    if (action.type === 'ask_input') {
      setErrorMsg('');
      setAskIntent(action.intentHint === 'anniversary' || action.field === 'anniversary' ? 'anniversary' : 'location');
      setScreen('ask_name');
      return;
    }

    if (action.type === 'show_card') {
      // 기일·시설·예약 등 성공 카드 (이전에는 오류로 잘못 처리됨)
      const isNotFound = /없|못|실패|오류/.test(action.display?.title || '')
        || /없|못|실패/.test(action.display?.content || '');
      if (isNotFound && data.nlp?.intent === 'location_query') {
        setErrorMsg(action.display?.content || '해당 성함을 찾지 못했습니다.');
        setAskIntent('location');
        setScreen('ask_name');
        return;
      }
      setPipelineResult(data);
      setScreen('result');
      return;
    }

    if (action.type === 'staff_call') {
      fetch(`${KIOSK_API}/api/staff-call`, { method: 'POST' }).catch(() => {});
      setPipelineResult(data);
      setScreen('staff');
      return;
    }

    if (action.url && !action.url.startsWith('/kiosk/location') && !action.url.startsWith('/kiosk/anniversary')) {
      navigate(action.url, { state: { from: 'kiosk', ...action.params } });
      return;
    }

    // 미처리 응답 → 결과 카드로 표시
    if (data.nlp || action.display) {
      setPipelineResult(data);
      setScreen('result');
    }
  }, [speak, navigate, showLocation]);

  const handleError = useCallback((rawMsg) => {
    speak('잘 못들었습니다. 다시 말씀해 주세요.');
    setErrorMsg(rawMsg || '잘 못들었습니다. 다시 말씀해 주세요.');
    setScreen('error');
    setTimeout(() => setScreen('idle'), 3500);
  }, [speak]);

  const { status: voiceStatus, startListening, stopListening } = useVoice({
    onResult: handleResult,
    onError: handleError,
  });

  const handleStartVoice = useCallback(() => {
    if (idleResetRef.current) idleResetRef.current();
    setScreen('listening');
    startListening();
  }, [startListening]);

  const goMemorial = (item) => {
    cancelTTS();
    if (item.memorial_room_id) {
      navigate(`/memorial/${item.memorial_room_id}/public`, { state: { from: 'kiosk', guestVerified: true } });
    }
  };

  const handleAskSearch = useCallback((name) => {
    if (askIntent === 'anniversary') searchAnniversary(name);
    else searchByName(name);
  }, [askIntent, searchAnniversary, searchByName]);

  return (
    <div style={{ height: '100vh', overflow: 'hidden',
      background: 'radial-gradient(ellipse 90% 70% at 50% -10%, #1F3556 0%, #0B1220 55%, #070B14 100%)',
      display: 'flex', flexDirection: 'column',
      fontFamily: "'Pretendard','Pretendard Variable','Noto Sans KR',sans-serif" }}>

      {showSettings && (
        <TTSSettingsModal
          voices={voices}
          settings={settings}
          onUpdate={updateSettings}
          onClose={() => setShowSettings(false)}
          onTest={() => speak('추모관에 오신 것을 환영합니다. 무엇을 도와드릴까요?')}
        />
      )}

      {/* 상단 바 */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center',
        background: 'rgba(8,12,20,0.92)', borderBottom: '1px solid rgba(199,166,91,0.18)',
        padding: '12px 22px', flexShrink: 0 }}>
        {STANDALONE ? (
          <span style={{ color: 'rgba(245,241,232,0.45)', fontSize: 14, letterSpacing: '0.04em' }}>현장 안내</span>
        ) : (
          <button
            onClick={() => { if (!currentUser) navigate('/login'); else navigate('/home'); }}
            style={NAV_BTN}
          >
            {currentUser ? '추모관 홈' : '로그인'}
          </button>
        )}
        <span style={{ color: 'rgba(245,241,232,0.55)', fontSize: 14, letterSpacing: '0.12em', textTransform: 'uppercase' }}>
          안내 키오스크
        </span>
        <button onClick={() => setShowSettings(true)}
          style={{ ...NAV_BTN, background: 'rgba(199,166,91,0.12)', borderColor: 'rgba(199,166,91,0.35)', color: '#F5F1E8' }}>
          음성 설정
        </button>
      </div>

      {screen === 'idle' && (
        <IdleScreen
          onStartVoice={handleStartVoice}
          onRegisterReset={(fn) => { idleResetRef.current = fn; }}
          onSearchName={(name) => { setAskIntent('location'); searchByName(name); }}
          onAnniversarySearch={(name) => { setAskIntent('anniversary'); searchAnniversary(name); }}
          onStaffCall={() => {
            fetch(`${KIOSK_API}/api/staff-call`, { method: 'POST' }).catch(() => {});
            speak('직원을 호출했습니다. 잠시만 기다려 주세요.');
            setScreen('staff');
            setPipelineResult({
              action: {
                type: 'staff_call',
                display: { title: '직원 호출', content: '잠시만 기다려 주세요.', icon: '' },
              },
            });
          }}
          apiOnline={apiOnline}
        />
      )}

      {screen === 'listening' && (
        <div style={CENTER}>
          <div style={{ color: '#fff', fontSize: 26, marginBottom: 32, opacity: 0.7 }}>
            {voiceStatus === 'processing' ? '분석 중...' : '무엇을 도와드릴까요?'}
          </div>
          <MicButton status={voiceStatus} onPress={startListening} onRelease={() => stopListening()} />
          {voiceStatus === 'listening' && (
            <button onClick={() => stopListening()} style={STOP_BTN}>그만 말하기</button>
          )}
          {voiceStatus === 'processing' && (
            <div style={{ color: 'rgba(255,255,255,0.5)', fontSize: 18, marginTop: 24 }}>음성 분석 중…</div>
          )}
          <button onClick={goIdle} style={{ ...S.ghost, marginTop: 28 }}>← 취소</button>
        </div>
      )}

      {screen === 'ask_name' && (
        <div style={CENTER}>
          {errorMsg && (
            <div style={{ marginBottom: 16, padding: '12px 24px', background: 'rgba(239,83,80,0.15)',
              border: '1px solid rgba(239,83,80,0.4)', borderRadius: 2,
              color: '#ef9a9a', fontSize: 17, textAlign: 'center' }}>
              {errorMsg}
            </div>
          )}
          <AskNameCard
            title={askIntent === 'anniversary' ? '기일 확인하기' : '봉안함 위치 찾기'}
            hint={askIntent === 'anniversary'
              ? '기일을 확인할 고인의 성함을 입력해 주세요'
              : '고인의 성함을 입력하시거나 음성으로 말씀해 주세요'}
            onSearch={handleAskSearch}
            onVoice={handleStartVoice}
            onReset={goIdle}
          />
        </div>
      )}

      {screen === 'choose' && (
        <div style={CENTER}>
          <ChooseCard
            candidates={candidates}
            title={chooseTitle}
            onSelect={handleChooseSelect}
            onReset={goIdle}
          />
        </div>
      )}

      {screen === 'location' && locItem && (
        <div style={CENTER}>
          <LocationCard item={locItem} onReset={goIdle} onMemorial={goMemorial} speak={speak} />
          <div style={{ color: 'rgba(255,255,255,0.3)', fontSize: 14, marginTop: 8 }}>
            잠시 후 자동으로 처음 화면으로 돌아갑니다
          </div>
        </div>
      )}

      {(screen === 'result' || screen === 'staff') && (
        <div style={CENTER}>
          <div style={{ width: '100%', maxWidth: 640 }}>
            <ResultCard result={pipelineResult} />
          </div>
          <button onClick={goIdle} style={{ ...S.ghost, marginTop: 20 }}>← 처음으로</button>
          <div style={{ color: 'rgba(255,255,255,0.3)', fontSize: 14, marginTop: 8 }}>
            잠시 후 자동으로 처음 화면으로 돌아갑니다
          </div>
        </div>
      )}

      {screen === 'error' && (
        <div style={CENTER}>
          <div style={{ color: '#F5F1E8', fontSize: 24, fontWeight: 650, marginBottom: 8, letterSpacing: '-0.02em' }}>잘 못들었습니다</div>
          <div style={{ color: 'rgba(245,241,232,0.55)', fontSize: 17 }}>{errorMsg}</div>
        </div>
      )}
    </div>
  );
}

const NAV_BTN = {
  background: 'rgba(245,241,232,0.06)', border: '1px solid rgba(199,166,91,0.28)',
  borderRadius: 2, padding: '10px 18px', color: '#F5F1E8', fontSize: 14, cursor: 'pointer',
  letterSpacing: '-0.01em',
};
const CENTER = {
  flex: 1, display: 'flex', flexDirection: 'column',
  alignItems: 'center', justifyContent: 'center',
  overflow: 'auto', padding: '24px',
};
const STOP_BTN = {
  marginTop: 24, padding: '14px 36px', fontSize: 18, fontWeight: 700,
  background: 'rgba(229,57,53,0.2)', border: '1px solid rgba(229,57,53,0.5)',
  borderRadius: 2, color: '#ef9a9a', cursor: 'pointer',
};
