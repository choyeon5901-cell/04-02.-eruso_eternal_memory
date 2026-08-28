/**
 * kiosk-server/index.js
 * 키오스크 백엔드 API 서버 (Express, port 1220)
 *
 * [파이프라인 흐름]
 *   음성 입력
 *     ↓ 1단계: STT  (faster-whisper 로컬)
 *     ↓ 2단계: 남녀노소·사투리 적응 후처리 (stt-adapt.js)
 *     ↓ 3단계: NLP 의도 분류 + 깨진 발화 복구 (nlp-intent.js)
 *     ↓ 4단계: 이름 자모 fuzzy + DB 조회
 *     ↓ [응답] 화면 액션
 *
 * POST /api/stt          — 음성 → STT → NLP → DB → {action} 반환
 * POST /api/text-pipeline — 텍스트 직접 입력 (STT 우회, 테스트용)
 * POST /api/staff-call   — 직원 호출
 * GET  /api/health       — 헬스체크
 * GET  /api/location     — 봉안함 위치 검색
 * GET  /api/anniversary  — 기일 조회
 * GET  /api/facility     — 시설 정보
 * GET  /api/reservations — 예약 현황
 */

// .env.kiosk 직접 파싱 (dotenv 패키지 없이, 없어도 무시)
(function loadEnvKiosk() {
  try {
    var _p = require('path').join(__dirname, '..', '.env.kiosk');
    if (!require('fs').existsSync(_p)) return;
    require('fs').readFileSync(_p, 'utf-8').split(/\r?\n/).forEach(function(line) {
      var m = line.match(/^\s*([^#=\s][^=]*)=(.*)/);
      if (m && !process.env[m[1].trim()]) process.env[m[1].trim()] = m[2].trim();
    });
    console.log('[kiosk] .env.kiosk 로드 OK');
  } catch(_) {}
})();

const express  = require('express');
const multer   = require('multer');
const path     = require('path');
const fs       = require('fs');
const os       = require('os');
const cors     = require('cors');
const { spawnSync } = require('child_process');

// ─── 프로젝트 모듈 ────────────────────────────────────────────────────────────
const PROJECT_ROOT = path.resolve(__dirname, '..');
const { classify }    = require(path.join(PROJECT_ROOT, 'nlp-intent.js'));
const { isChildSpeech } = require(path.join(PROJECT_ROOT, 'tts-response.js'));
const { adaptSttText, repairForNlp, jamoSimilarity, getDbNamesFromSample } = require(path.join(PROJECT_ROOT, 'stt-adapt.js'));
const _dbModule = require(path.join(PROJECT_ROOT, 'db-connector.js'));
const { query: dbQuery } = _dbModule;

const _dbFile = path.join(PROJECT_ROOT, 'db-sample.json');
function _loadDB() {
  try { return JSON.parse(fs.readFileSync(_dbFile, 'utf-8')); }
  catch(e) { console.error('[db] 로드 실패:', e.message); return null; }
}
const searchByName    = (name) => _dbModule.searchByName(name, _loadDB());
const getAnniversary  = (name) => _dbModule.getAnniversary(name, _loadDB());
const getReservations = (name) => _dbModule.getReservations(name, _loadDB());
const getFacilityInfo = (type) => _dbModule.getFacilityInfo(type, _loadDB());


// ─── AI intent/entity ranker 연동 ─────────────────────────────────────────────
const AI_DIR = path.join(PROJECT_ROOT, 'ai');
const AI_INFER_SCRIPT = path.join(AI_DIR, 'infer_intent_entity.py');
const AI_MODEL_DIR = path.join(AI_DIR, 'model');

function getDbRows(db) {
  if (!db) return [];
  if (Array.isArray(db)) return db;
  if (Array.isArray(db.deceased)) return db.deceased;
  if (Array.isArray(db.memorials)) return db.memorials;
  if (Array.isArray(db.people)) return db.people;
  if (Array.isArray(db.data)) return db.data;
  return [];
}

function getAllDbNames() {
  const rows = getDbRows(_loadDB());
  const names = [];
  for (const row of rows) {
    const name = String(row?.name || '').replace(/[^가-힣]/g, '').trim();
    if (name && !names.includes(name)) names.push(name);
  }
  return names;
}

async function inferIntentEntityWithPython({ text, intentHint, confidence }) {
  if (!fs.existsSync(AI_INFER_SCRIPT)) return null;

  const payload = {
    text: text || '',
    intentHint: intentHint || null,
    confidence: Number(confidence || 0),
    dbNames: getAllDbNames(),
    topK: 5,
  };

  const py = process.env.KIOSK_AI_PYTHON || 'python';
  const r = spawnSync(py, [AI_INFER_SCRIPT, '--model-dir', AI_MODEL_DIR], {
    input: JSON.stringify(payload),
    encoding: 'utf-8',
    timeout: 8000,
    maxBuffer: 1024 * 1024 * 5,
  });

  if (r.error) {
    console.warn('[AI-RANKER] 실행 실패:', r.error.message);
    return null;
  }
  if (r.status !== 0) {
    console.warn('[AI-RANKER] 비정상 종료:', r.stderr || r.stdout);
    return null;
  }

  try {
    return JSON.parse((r.stdout || '').trim());
  } catch (e) {
    console.warn('[AI-RANKER] 응답 파싱 실패:', e.message, r.stdout);
    return null;
  }
}

// ─── 방언 교정 ────────────────────────────────────────────────────────────────
const DIALECT_MAP_PATH = path.join(PROJECT_ROOT, 'dialect-map.json');
let _dialectRules = null, _dialectMtime = 0;

function _loadDialectRules() {
  if (!fs.existsSync(DIALECT_MAP_PATH)) return null;
  const mtime = fs.statSync(DIALECT_MAP_PATH).mtimeMs;
  if (_dialectRules && mtime === _dialectMtime) return _dialectRules;
  const map = JSON.parse(fs.readFileSync(DIALECT_MAP_PATH, 'utf-8'));
  const buildRules = (obj) =>
    Object.entries(obj || {}).sort(([a],[b]) => b.length - a.length)
      .map(([from, to]) => {
        try {
          const pattern = from.length <= 4
            ? new RegExp(`(?<![가-힣])${from}(?![가-힣])`, 'g')
            : new RegExp(from, 'g');
          return { pattern, to };
        } catch { return { pattern: null, literal: from, to }; }
      });
  _dialectRules = {
    phonetic: buildRules(map.phonetic_corrections),
    mishear:  buildRules(map.common_mishearings),
  };
  _dialectMtime = mtime;
  return _dialectRules;
}

function applyDialectCorrection(text) {
  const rules = _loadDialectRules();
  if (!rules) return text;
  let r = text;
  const apply = (list) => list.forEach(rule => {
    if (rule.pattern) r = r.replace(rule.pattern, rule.to);
    else while (r.includes(rule.literal)) r = r.replace(rule.literal, rule.to);
  });
  apply(rules.mishear);
  apply(rules.phonetic);
  return r;
}

// ─── 이름 추출 ────────────────────────────────────────────────────────────────
const NAME_BLACKLIST = new Set([
  '봉안','공안','추모','위패','납골','유골','안치','참배',
  '봉안함','봉안당','유골함','안치함','위패함',           // 3글자 도메인어 추가
  '화장','기일','제사','이장','직원','시설','위치','안내',
  '어디','여기','저기','그쪽','이쪽','저쪽',
  '할아버지','할머니','아버지','어머니','아내','남편',
  '아저씨','아주머니','유가족','상주',
  '찾아줘','알려줘','알려주','가르쳐','어디예요','어디있',  // 동사구 실수 방지
]);
function extractPersonName(text, intent = 'location') {
  const honorific = text.match(/([가-힣]{2,4})(?:님|씨)\b/);
  if (honorific && !NAME_BLACKLIST.has(honorific[1])) return honorific[1];
  const possessive = text.match(/([가-힣]{2,4})(?:의|네)\s*(?:봉안함?|위패|유골함?|안치함?)/);
  if (possessive && !NAME_BLACKLIST.has(possessive[1])) return possessive[1];
  if (intent === 'anniversary') {
    const anniv = text.match(/([가-힣]{2,4})\s*(?:기일|제삿날|제사날|기제사)/);
    if (anniv && !NAME_BLACKLIST.has(anniv[1])) return anniv[1];
  }
  // loose: "이름 + 위치/봉안함 위치/위치 알려줘" 패턴
  const looseLocation = text.match(/([가-힣]{2,4})\s*(?:봉안함\s*위치|봉안\s*위치|위치\s*알려|위치|봉안함|봉안당|유골함|위패)/);
  if (looseLocation && !NAME_BLACKLIST.has(looseLocation[1])) return looseLocation[1];

  // loose: "이름 + 봉안함/위패/유골함" 또는 "이름 + 봉안/찾아" 패턴
  const loose1 = text.match(/([가-힣]{2,4})\s*(?:봉안함|위패|유골함|봉안당|납골함)/);
  if (loose1 && !NAME_BLACKLIST.has(loose1[1])) return loose1[1];
  const loose2 = text.match(/([가-힣]{2,4})\s*(?:봉안|찾아)/);
  if (loose2 && !NAME_BLACKLIST.has(loose2[1])) return loose2[1];
  // 이름만 단독 발화: 2~4글자 한국어가 전부인 경우 (공백 포함 가능)
  const nameOnly = text.trim().match(/^([가-힣]{2,4})(?:\s+[가-힣]{1,2})?$/);
  if (nameOnly && !NAME_BLACKLIST.has(nameOnly[1])) return nameOnly[0].replace(/\s/g, '');
  return null;
}

function normalizeKoreanNameValue(value = "") {
  return String(value || "")
    .replace(/[^가-힣]/g, "")
    .trim();
}

function simpleNameSimilarity(a = "", b = "") {
  const x = normalizeKoreanNameValue(a);
  const y = normalizeKoreanNameValue(b);

  if (!x || !y) return 0;
  if (x === y) return 1;

  // 자모 유사도 — 사투리·발음 오인식 대응
  const jamo = jamoSimilarity(x, y);
  if (jamo >= 0.85) return jamo;

  let score = jamo * 0.7;
  if (x.length === y.length) score += 0.1;
  if (x[0] && y[0] && x[0] === y[0]) score += 0.15;

  const maxLen = Math.max(x.length, y.length);
  const minLen = Math.min(x.length, y.length);
  let samePos = 0;
  for (let i = 0; i < minLen; i += 1) {
    if (x[i] === y[i]) samePos += 1;
  }
  score += (samePos / maxLen) * 0.2;
  if (x.includes(y) || y.includes(x)) score += 0.15;

  return Math.min(score, 1);
}

async function findSimilarPersonCandidates(inputName, qType) {
  const heardName = normalizeKoreanNameValue(inputName);
  if (!heardName) return [];

  const db = _loadDB();
  const rows = getDbRows(db);

  const candidates = [];

  for (const row of rows) {
    const rowName = normalizeKoreanNameValue(row.name);
    if (!rowName) continue;

    const score = simpleNameSimilarity(heardName, rowName);
    const isExact = heardName === rowName;

    // 자모 유사도 0.65 이상도 후보 (사투리·발음 오인식)
    const likelyKoreanName =
      heardName.length >= 2 &&
      rowName.length >= 2 &&
      heardName[0] === rowName[0] &&
      heardName[heardName.length - 1] === rowName[rowName.length - 1];

    if (!isExact && score < 0.65 && !likelyKoreanName) continue;

    try {
      const raw = await dbQuery(qType, { name: rowName });

      if (raw?.found) {
        let item = null;

        if (qType === "search" && raw.results?.[0]) {
          const r = raw.results[0];

          item = {
            name: r.name,
            full_location: r.full_location,
            location: r.full_location,
            building: r.building,
            floor: r.floor,
            room: r.room,
            number: r.number,
            memorial_room_id: r.memorial_room_id || null,
            room_id: r.memorial_room_id || null,
            match_score: score,
            exact: isExact,
            reason: isExact ? "인식된 이름과 정확히 일치" : "발음이 비슷한 이름",
          };
        } else if (qType === "anniversary") {
          item = {
            name: raw.name || rowName,
            date: raw.anniversary_lunar || raw.anniversary_solar_display || "",
            dday: raw.dday ?? null,
            match_score: score,
            exact: isExact,
            reason: isExact ? "인식된 이름과 정확히 일치" : "발음이 비슷한 이름",
          };
        }

        if (item) candidates.push(item);
      }
    } catch (_) {}
  }

  const dedup = new Map();
  for (const c of candidates) {
    if (!dedup.has(c.name)) dedup.set(c.name, c);
  }

  return Array.from(dedup.values())
    .sort((a, b) => {
      if (a.exact && !b.exact) return -1;
      if (!a.exact && b.exact) return 1;
      return Number(b.match_score || 0) - Number(a.match_score || 0);
    })
    .slice(0, 5);
}

function buildVarsFromSimilarCandidate(candidate, qType) {
  if (!candidate) return null;

  if (qType === "search") {
    return {
      name: candidate.name,
      location: candidate.full_location || candidate.location || "",
      building: candidate.building || null,
      floor: candidate.floor || null,
      room: candidate.room || null,
      number: candidate.number || null,
      room_id: candidate.memorial_room_id || candidate.room_id || null,
    };
  }

  if (qType === "anniversary") {
    return {
      name: candidate.name,
      date: candidate.date || "",
      dday: candidate.dday ?? null,
    };
  }

  return null;
}


// ─── 의도 → 화면 액션 매핑 ────────────────────────────────────────────────────
/**
 * 파이프라인 결과를 프론트엔드 UI 액션으로 변환
 *
 * action 타입:
 *   navigate   — 해당 URL로 자동 이동
 *   show_card  — 현재 화면에 결과 카드 표시
 *   ask_input  — 추가 입력 요청 (이름/날짜)
 *   staff_call — 직원 호출 알림
 */
function buildAction(intent, subKey, vars, childMode) {
  const name     = vars.name     || null;
  const location = vars.location || null;
  const roomId   = vars.room_id  || null;
  const date     = vars.date     || null;

  switch (intent) {

    case 'location_query':
      if (subKey === 'choose_person') {
        return {
          type: 'choose_person',
          url: '/kiosk/location',
          candidates: vars.candidates || [],
          display: {
            title: '성함을 확인해 주세요',
            content: `\"${vars.heard_name || ''}\"로 들었습니다. 찾으시는 분을 선택해 주세요.`,
            icon: '👥',
          },
          speak: '비슷한 성함이 여러 명 있습니다. 화면에서 찾으시는 분을 선택해 주세요.',
        };
      }

      if (subKey === 'found' && location) {
        return {
          type:    'navigate',
          url:     '/kiosk/location',
          // 결과를 query param으로 전달하여 KioskLocationPage에서 바로 표시
          params:  { name, location,
                     building: vars.building || null,
                     floor:    vars.floor    || null,
                     room:     vars.room     || null,
                     number:   vars.number   || null,
                     room_id:  roomId },
          display: {
            title:   `${name || '고인'}님 봉안함 위치`,
            content: location,
            icon:    '📍',
          },
          // 브라우저 내장 TTS 안내문 (외부 API 불필요)
          speak: `${name || '고인'}님의 봉안함은 ${location}입니다.`,
        };
      }
      if (subKey === 'not_found') {
        return {
          type:    'show_card',
          display: { title: '검색 결과 없음', content: `'${name}' 검색 결과가 없습니다. 안내데스크에 문의해 주세요.`, icon: '⚠️' },
          speak:   '잘 못들었습니다. 다시 말씀해 주세요.',
        };
      }
      // 이름을 말하지 않은 경우
      return {
        type:    'ask_input',
        field:   'name',
        url:     '/kiosk/location',
        display: { title: '봉안함 위치 안내', content: '찾으시는 분의 성함을 말씀해 주시거나 입력해 주세요.', icon: '📍' },
        speak:   '찾으시는 분의 성함을 말씀해 주세요.',
      };

    case 'anniversary':
      if (subKey === 'choose_person') {
        return {
          type: 'choose_person',
          url: '/kiosk/anniversary',
          intentHint: 'anniversary',
          candidates: vars.candidates || [],
          display: {
            title: '성함을 확인해 주세요',
            content: `\"${vars.heard_name || ''}\"로 들었습니다. 찾으시는 분을 선택해 주세요.`,
            icon: '👥',
          },
          speak: '비슷한 성함이 여러 명 있습니다. 화면에서 찾으시는 분을 선택해 주세요.',
        };
      }

      if (subKey === 'found' && date) {
        return {
          type:    'show_card',
          url:     '/kiosk/anniversary',
          display: {
            title:   `${name || '고인'}님 기일`,
            content: date,
            dday:    vars.dday ?? null,
            icon:    '📅',
          },
          speak: `${name || '고인'}님의 기일은 ${date}입니다.${vars.dday != null
            ? (Number(vars.dday) === 0 ? ' 오늘이 기일입니다.'
             : Number(vars.dday) > 0  ? ` 기일까지 ${vars.dday}일 남았습니다.`
                                       : ` 기일로부터 ${Math.abs(Number(vars.dday))}일이 지났습니다.`)
            : ''}`,
        };
      }

      return {
        type:    'ask_input',
        field:   'name',
        url:     '/kiosk/anniversary',
        intentHint: 'anniversary',
        display: {
          title:   '기일 확인',
          content: '고인의 성함을 말씀해 주시거나 입력해 주세요.',
          icon:    '📅',
        },
        speak:   '기일을 확인할 분의 성함을 말씀해 주세요.',
      };

    case 'facility_info': {
      const facilityLabel = vars.facility_type || vars.type || '시설';
      const facilityLoc = vars.location || vars.content || null;
      if (facilityLoc) {
        return {
          type: 'show_card',
          url: '/kiosk/facility-info',
          display: {
            title: `${facilityLabel} 안내`,
            content: facilityLoc,
            icon: '🏛️',
          },
          speak: vars.speak || `${facilityLabel} 위치는 ${facilityLoc}입니다.`,
        };
      }
      return {
        type: 'navigate',
        url: '/kiosk/facility-info',
        display: {
          title: '시설 안내',
          content: '원하시는 시설을 선택하시면 안내해 드립니다.',
          icon: '🏛️',
        },
        speak: '시설 안내 화면으로 이동합니다. 원하시는 항목을 선택해 주세요.',
      };
    }

    case 'reservation':
      return {
        type: 'ask_input',
        field: 'name',
        url: '/kiosk/location',
        intentHint: 'reservation',
        display: {
          title: '참배 예약',
          content: '예약하실 고인의 성함을 말씀해 주시거나 입력해 주세요.',
          icon: '🙏',
        },
        speak: '예약하실 분의 성함을 말씀해 주세요.',
      };

    case 'staff_call':
      return {
        type: 'staff_call',
        display: {
          title: '직원 호출',
          content: '직원을 호출했습니다. 잠시만 기다려 주세요.',
          icon: '🔔',
        },
        speak: '직원을 호출했습니다. 잠시만 기다려 주세요.',
      };

    case 'greeting':
      return {
        type: 'show_card',
        display: {
          title: '환영합니다',
          content: '무엇을 도와드릴까요? 봉안함 위치, 기일, 시설 안내를 말씀해 주세요.',
          icon: '👋',
        },
        speak: '안녕하세요. 무엇을 도와드릴까요?',
      };

    default:
      return {
        type:    'show_card',
        display: { title: '안내', content: '죄송합니다. 다시 말씀해 주세요.', icon: '🙏' },
        speak:   '잘 못들었습니다. 다시 말씀해 주세요.',
      };
  }
}

function normalizeSttMishearing(text = "") {
  let value = String(text || "").trim();

  const corrections = [
    ["이 일을 확인하고 싶어요", "기일을 확인하고 싶어요"],
    ["이 일을 확인하고 싶어", "기일을 확인하고 싶어"],
    ["이 일 확인하고 싶어요", "기일 확인하고 싶어요"],
    ["이 일 확인하고 싶어", "기일 확인하고 싶어"],
    ["일 확인하고 싶어", "기일 확인하고 싶어"],
    ["일 확인하고 싶어요", "기일 확인하고 싶어요"],
    ["기일확인", "기일 확인"],
    ["기일 화긴", "기일 확인"],
    ["제삿날", "기일"],
    ["제사날", "기일"],

    // 봉안함 위치 조회 STT 도메인 오인식 보정
    // 예: "박상철 공원은 육지 알겠죠" -> "박상철 봉안함 위치 알려줘"
    ["공원은 육지", "봉안함 위치"],
    ["공원은 위치", "봉안함 위치"],
    ["공원은", "봉안함"],
    ["공원 은", "봉안함"],
    ["고원은", "봉안함"],
    ["고원 은", "봉안함"],
    ["육지", "위치"],
    ["알겠죠", "알려줘"],
    ["알겠지요", "알려줘요"],
    ["알겠어요", "알려줘요"],
    ["알겠어", "알려줘"],
  ];

  for (const [wrong, right] of corrections) {
    value = value.replaceAll(wrong, right);
  }

  return value;
}


function trimToDomainCommand(text) {
  const s = String(text || '').trim();
  if (!s) return '';

  const keywords = [
    '봉안함',
    '봉안당',
    '봉안 위치',
    '공원은 육지',
    '공원은',
    '육지',
    '봉안',
    '위치',
    '어디',
    '찾아',
    '알려줘',
    '안치',
    '유골함',
    '위패',
    '기일',
    '제사',
    '제삿날',
    '화장실',
    '직원'
  ];

  let best = -1;

  for (const kw of keywords) {
    const idx = s.indexOf(kw);
    if (idx >= 0) {
      best = best < 0 ? idx : Math.min(best, idx);
    }
  }

  if (best <= 0) return s;

  const before = s.slice(0, best);
  const after = s.slice(best);

  // 키워드 바로 앞에 붙어 있는 2~5글자 한국어 이름을 살린다.
  // 예: "차별의 자리에 놓쳤다. 박상태 봉안함 위치" -> "박상태 봉안함 위치"
  const nameMatch = before.match(/([가-힣]{2,5})\s*$/);
  if (nameMatch && !NAME_BLACKLIST.has(nameMatch[1])) {
    return `${nameMatch[1]} ${after}`.trim();
  }

  return after.trim();
}

function hasLocationSignal(text, intentHint) {
  const s = String(text || '').trim();
  if (!s) return false;
  // intentHint가 없어도 텍스트 자체에 봉안/위치 신호가 있으면 통과
  const memorialSignal = /봉안|봉안함|봉안당|위패|유골함|안치|납골|공원은|육지/.test(s);
  const locSignal = /위치|어디|어데|찾아|알려줘|알겠죠/.test(s);
  if (intentHint === 'location_query') return memorialSignal || locSignal;
  if (intentHint === 'anniversary') return /기일|제삿|제사날|49재/.test(s);
  if (intentHint === 'facility_info') return /화장실|주차|엘리베이터|운영시간/.test(s);
  // 자유 발화: 도메인 신호 있으면 낮은 conf도 허용
  return memorialSignal || /기일|제삿|화장실|주차|직원|호출|예약/.test(s);
}

// ─── 공통 파이프라인 (STT 결과 → 응답 빌드) ──────────────────────────────────
async function runTextPipeline(rawText, options = {}) {
  const confidence = Number(options.confidence ?? 0);
  const modelsTried = Array.isArray(options.modelsTried) ? options.modelsTried : [];
  const intentHint = options.intentHint || null;
  const speakerHint = options.speaker || 'auto';

  // 0) 구두점 제거
  rawText = (rawText || "").replace(/[.!?,。、·]/g, " ").replace(/\s+/g, " ").trim();

  // 0.5) 남녀노소·사투리 적응 후처리 (깨진 STT 복원)
  const adapted = adaptSttText(rawText, { speaker: speakerHint });
  rawText = adapted.corrected;

  // 기존 하드코딩 보정 + 도메인 명령문 정리
  rawText = trimToDomainCommand(normalizeSttMishearing(rawText));
  if (!rawText.trim()) {
    return {
      success: false,
      stt: {
        success: false,
        raw_text: adapted.raw || "",
        corrected_text: "",
        confidence,
        models_tried: modelsTried,
        speaker: adapted.profile,
        speaker_source: adapted.profileSource,
        adaptations: adapted.applied,
      },
      nlp: {
        intent: "unknown",
        confidence,
        intent_info: { label: "인식 실패" },
      },
      db: {
        sub_key: "stt_empty",
        vars: {},
        found: false,
        raw: null,
      },
      action: {
        type: "retry",
        url: null,
        display: {
          title: "다시 말씀해 주세요",
          content: "음성이 정확히 인식되지 않았습니다. 조금 더 크고 천천히 말씀해 주세요.",
          icon: "🎤",
        },
        speak: "음성이 정확히 인식되지 않았습니다. 다시 말씀해 주세요.",
      },
      child_mode: false,
    };
  }

  // 1) dialect-map 추가 교정
  const corrected = trimToDomainCommand(applyDialectCorrection(rawText));
  const childMode = adapted.profile === 'child' || isChildSpeech(adapted.raw, corrected);

  // 2) STT 객체
  const stt = {
    success: true,
    raw_text: adapted.raw || "",
    corrected_text: corrected || rawText || "",
    confidence,
    models_tried: modelsTried,
    speaker: adapted.profile,
    speaker_source: adapted.profileSource,
    adaptations: adapted.applied,
  };

  // 2.5) NLP 복구 힌트 (의도·이름 후보)
  const dbNames = getAllDbNames().length ? getAllDbNames() : getDbNamesFromSample();
  const repair = repairForNlp(stt.corrected_text, dbNames);

  // 3) NLP 의도 분류
  const nlp = classify(stt.corrected_text);

  // NLP 저신뢰/unknown → 복구 힌트 보강
  if (!intentHint && repair.suggestedIntent) {
    const weak = !nlp.intent || nlp.intent === 'unknown' || Number(nlp.confidence) < 0.5;
    if (weak) {
      nlp.intent = repair.suggestedIntent;
      nlp.confidence = Math.max(Number(nlp.confidence) || 0, 0.7);
      nlp.method = `${nlp.method || 'keyword'}+repair`;
      nlp.repair = repair;
    } else if (nlp.intent === 'location_query' && repair.suggestedIntent === 'facility_info') {
      nlp.intent = 'facility_info';
      nlp.method = `${nlp.method}+repair`;
    }
  }

  // intentHint는 화면/버튼에서 명시적으로 넘긴 경우만 NLP보다 우선.
  // 없으면 NLP 분류 결과를 그대로 사용한다.
  if (intentHint) {
    nlp.intent = intentHint;
    nlp.confidence = Math.max(Number(nlp.confidence) || 0, 0.85);
    nlp.method = `${nlp.method || 'keyword'}+hint`;
    nlp.intent_info = nlp.intent_info || {};
    nlp.intent_info.label =
      intentHint === 'anniversary'
        ? '기일 확인'
        : intentHint === 'location_query'
          ? '위치 문의'
          : intentHint === 'facility_info'
            ? '시설 안내'
            : intentHint === 'staff_call'
              ? '직원 호출'
              : intentHint === 'reservation'
                ? '예약'
                : intentHint;
    nlp.intent_info.forced_by_intent_hint = true;
  }

  if (!nlp.intent_info || !nlp.intent_info.label) {
    const labels = {
      location_query: '위치 문의', anniversary: '기일 문의', reservation: '예약',
      facility_info: '시설 안내', staff_call: '직원 호출', greeting: '인사', unknown: '알 수 없음',
    };
    nlp.intent_info = { ...(nlp.intent_info || {}), label: labels[nlp.intent] || nlp.intent };
  }

  // 4) DB 조회
  let subKey = "default";
  let vars = {};
  let dbRaw = null;

  // 교정된 텍스트에서 이름 추출 시도, 실패 시 원본 raw에서 재시도
  let personName = extractPersonName(stt.corrected_text, nlp.intent);

  if (!personName && stt.raw_text && stt.raw_text !== stt.corrected_text) {
    personName = extractPersonName(stt.raw_text, nlp.intent);
  }

  // 자모 복구 이름 (사투리·오인식)
  if (!personName && repair.nameCandidates?.length) {
    const top = repair.nameCandidates[0];
    if (top.score >= 0.78) {
      personName = top.name;
      nlp.name_repaired = top;
    }
  }

  // 이름만 발화(intent=unknown)인데 DB에 있으면 → location_query로 자동 처리
  if (!intentHint && personName && nlp.intent === 'unknown') {
    const probe = await dbQuery('search', { name: personName });
    if (probe.found) {
      nlp.intent = 'location_query';
    }
  }

  if (["location_query", "anniversary", "unknown"].includes(nlp.intent)) {
    // AI-Hub 기반 후보 랭킹 모델이 있으면 우선 사용한다.
    // nlp.intent가 unknown이면 intentHint를 넘기지 않아 Python 쪽 휴리스틱/모델이 다시 판단하게 한다.
    const rankResult = await inferIntentEntityWithPython({
      text: stt.corrected_text,
      intentHint: intentHint || (nlp.intent !== "unknown" ? nlp.intent : null),
      confidence,
    });

    if (rankResult?.success && rankResult.intent && rankResult.intent !== "unknown") {
      nlp.intent = rankResult.intent;
    }

    const qType = nlp.intent === "anniversary" ? "anniversary" : "search";

    const rankedCandidates = Array.isArray(rankResult?.candidates)
      ? rankResult.candidates.filter(c => c && c.name)
      : [];

    if (rankResult?.decision === "ask_user" && rankedCandidates.length > 1) {
      subKey = "choose_person";
      vars = {
        heard_name: personName || rankResult.heard_text || stt.corrected_text,
        candidates: await Promise.all(rankedCandidates.slice(0, 5).map(async (c) => {
          const raw = await dbQuery(qType, { name: c.name });
          if (qType === "search" && raw?.found && raw.results?.[0]) {
            const r = raw.results[0];
            return {
              name: r.name,
              full_location: r.full_location,
              location: r.full_location,
              building: r.building,
              floor: r.floor,
              room: r.room,
              number: r.number,
              memorial_room_id: r.memorial_room_id || null,
              room_id: r.memorial_room_id || null,
              score: c.score,
              reason: 'AI 후보 랭킹',
            };
          }
          if (qType === "anniversary" && raw?.found) {
            return {
              name: raw.name || c.name,
              date: raw.anniversary_lunar || raw.anniversary_solar_display || "",
              dday: raw.dday ?? null,
              score: c.score,
              reason: 'AI 후보 랭킹',
            };
          }
          return { name: c.name, score: c.score, reason: 'AI 후보 랭킹' };
        })),
      };
    } else {
      const selectedName =
        (rankResult?.decision === "auto" && rankedCandidates[0]?.name)
          ? rankedCandidates[0].name
          : personName;

      if (selectedName) {
        dbRaw = await dbQuery(qType, { name: selectedName });

        // dialect 보정이 이름을 바꿨을 수 있음 → 원본 rawText에서 이름 재추출 후 fallback
        if (!dbRaw.found && stt.raw_text && stt.raw_text !== stt.corrected_text) {
          const rawPersonName = extractPersonName(stt.raw_text.replace(/[.!?,。、·]/g, ' ').trim(), nlp.intent === 'anniversary' ? 'anniversary' : 'location');
          if (rawPersonName && rawPersonName !== selectedName) {
            const rawDbRaw = await dbQuery(qType, { name: rawPersonName });
            if (rawDbRaw.found) {
              dbRaw = rawDbRaw;
              vars.name = rawPersonName;
            }
          }
        }

        if (dbRaw.found) {
          if (qType === "search" && dbRaw.results?.length > 0) {
            if (dbRaw.results.length > 1) {
              // 동명이인: choose_person으로 분기
              subKey = "choose_person";
              vars = {
                heard_name: selectedName,
                candidates: dbRaw.results.map(r => ({
                  name: r.name,
                  full_location: r.full_location,
                  location: r.full_location,
                  building: r.building,
                  floor: r.floor,
                  room: r.room,
                  number: r.number,
                  memorial_room_id: r.memorial_room_id || null,
                  room_id: r.memorial_room_id || null,
                })),
              };
            } else {
              const r = dbRaw.results[0];
              subKey = "found";
              vars = {
                name: r.name,
                location: r.full_location,
                building: r.building,
                floor: r.floor,
                room: r.room,
                number: r.number,
                room_id: r.memorial_room_id || null,
              };
            }
          } else if (qType === "anniversary") {
            subKey = "found";
            vars = {
              name: dbRaw.name,
              date: dbRaw.anniversary_lunar || dbRaw.anniversary_solar_display || "",
              dday: dbRaw.dday ?? null,
            };
          }
        } else {
          const similarCandidates = await findSimilarPersonCandidates(selectedName, qType);
          const topSimilar = similarCandidates[0] || null;

          if (
            topSimilar &&
            (topSimilar.exact || Number(topSimilar.match_score || 0) >= 0.82) &&
            buildVarsFromSimilarCandidate(topSimilar, qType)
          ) {
            subKey = "found";
            vars = buildVarsFromSimilarCandidate(topSimilar, qType);
            dbRaw = {
              found: true,
              source: "similar_name",
              heard_name: selectedName,
              selected_name: topSimilar.name,
              match_score: topSimilar.match_score,
              candidate: topSimilar,
            };
          } else if (similarCandidates.length > 0) {
            subKey = "choose_person";
            vars = {
              heard_name: selectedName,
              candidates: similarCandidates,
            };
          } else {
            subKey = rankedCandidates.length > 1 ? "choose_person" : "not_found";
            vars = rankedCandidates.length > 1
              ? { heard_name: personName || stt.corrected_text, candidates: rankedCandidates }
              : { name: selectedName };
          }
        }
      } else {
        subKey = "ask_name";
      }
    }
  } else if (nlp.intent === "location_query" && !personName) {
    subKey = "ask_name";
  } else if (nlp.intent === "anniversary" && !personName) {
    subKey = "ask_name";
  } else if (nlp.intent === "facility_info") {
    const typeMap = {
      "화장실": "restroom",
      "주차": "parking",
      "엘리베이터": "elevator",
      "운영": "hours",
      "입구": "entrance",
    };
    const labelMap = {
      restroom: '화장실',
      parking: '주차장',
      elevator: '엘리베이터',
      hours: '운영시간',
      entrance: '입구',
    };

    const ft = Object.entries(typeMap).find(([kw]) => stt.corrected_text.includes(kw))?.[1];
    const facRes = await dbQuery("facility", { type: ft });

    if (facRes?.location) {
      subKey = ft || "default";
      vars = {
        facility_type: labelMap[ft] || '시설',
        type: ft,
        location: facRes.location,
        detail: facRes.detail,
        speak: facRes.detail
          ? `${labelMap[ft] || '시설'}은 ${facRes.location}입니다. ${facRes.detail}`
          : `${labelMap[ft] || '시설'}은 ${facRes.location}입니다.`,
      };
    } else {
      subKey = 'default';
      vars = { facility_type: labelMap[ft] || '시설' };
    }
  }

  // 5) 화면 액션 빌드
  const action = buildAction(nlp.intent, subKey, vars, childMode);

  return {
    success: true,

    // STT 레이어
    stt,

    // NLP 레이어
    nlp: {
      intent: nlp.intent,
      confidence: nlp.confidence ?? confidence,
      intent_info: nlp.intent_info,
    },

    // DB 레이어
    db: {
      sub_key: subKey,
      vars,
      found: dbRaw?.found ?? (subKey === "found"),
      raw: dbRaw,
    },

    // UI 액션
    action,

    // 아동 발화 여부
    child_mode: childMode,
  };
}

// ─── Express 설정 ─────────────────────────────────────────────────────────────
const app  = express();
const PORT = process.env.KIOSK_PORT || 1220;

// ─── STT 모드 스위치 ────────────────────────────────────────────────
// STT_FALLBACK_MODE 환경변수로 제어:
//   "local"  (Default) : 로컴 Whisper(1230)만 사용. 무료. 서버 꼬지면 오류.
//   "openai"           : 로컴 실패 시 OpenAI Whisper-1 자동 폴백. OPENAI_API_KEY 필수.
const STT_FALLBACK_MODE = (process.env.STT_FALLBACK_MODE || 'local').toLowerCase();
const OPENAI_API_KEY    = process.env.OPENAI_API_KEY || null;

// 모드 확인 로그
console.log('[STT] 폴백 모드:', STT_FALLBACK_MODE,
  STT_FALLBACK_MODE === 'openai'
    ? (OPENAI_API_KEY ? '(키 설정 OK)' : '(⚠️ OPENAI_API_KEY 없음!)')
    : '(로컴 Whisper만 사용)');

const UPLOAD_DIR = path.join(os.tmpdir(), 'kiosk-uploads');
if (!fs.existsSync(UPLOAD_DIR)) fs.mkdirSync(UPLOAD_DIR, { recursive: true });

app.use(cors({ origin: '*', methods: ['GET','POST','OPTIONS'], allowedHeaders: ['Content-Type','bypass-tunnel-reminder'] }));
app.options('*', cors());
app.use((req, res, next) => { res.setHeader('bypass-tunnel-reminder', '1'); next(); });
app.use(express.json());

app.get("/health", (req, res) => {
  res.json({
    success: true,
    service: "kiosk-server",
    status: "ok",
    port: PORT,
    time: new Date().toISOString(),
  });
});

app.get("/api/stt/health", (req, res) => {
  res.json({
    success: true,
    service: "kiosk-stt",
    status: "ok",
    time: new Date().toISOString(),
  });
});

const upload = multer({
  dest: UPLOAD_DIR,
  limits: { fileSize: 20 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const mt = (file.mimetype || '').toLowerCase();
    // MediaRecorder가 octet-stream/빈 타입을 주는 경우 허용 (확장자로 보완)
    const ok = !mt
      || mt === 'application/octet-stream'
      || /audio\/(webm|wav|mp3|ogg|mpeg|mp4|x-wav|wave)|video\/webm/.test(mt)
      || /\.(webm|wav|mp3|ogg|m4a)$/i.test(file.originalname || '');
    cb(ok ? null : new Error('오디오 파일만 허용'), ok);
  },
});

// ═══════════════════════════════════════════════════════════════
// POST /api/stt  — 음성 → STT → 방언교정 → NLP → DB → UI액션
// ═══════════════════════════════════════════════════════════════
app.post('/api/stt', upload.single('audio'), async (req, res) => {
  // intentHint는 화면/버튼에서 명시적으로 넘긴 경우만 사용.
  // 기본값을 location_query로 두면 NLP 분류가 전부 무시됨.
  const intentHint = (req.body?.intentHint || '').trim() || null;

  if (!req.file) {
    return res.status(400).json({
      success: false,
      error: '오디오 파일 없음',
    });
  }

  const audioPath = req.file.path;
  console.log(
    `[STT] 처리 시작: ${req.file.originalname} (${(req.file.size / 1024).toFixed(1)} KB) intentHint=${intentHint || '-'}`
  );

  const debugAudioDir = path.join(PROJECT_ROOT, 'debug-audio');
  if (!fs.existsSync(debugAudioDir)) {
    fs.mkdirSync(debugAudioDir, { recursive: true });
  }

  const debugAudioPath = path.join(
    debugAudioDir,
    `stt-${Date.now()}-${req.file.originalname || 'recording.webm'}`
  );

  try {
    fs.copyFileSync(audioPath, debugAudioPath);
    console.log('[STT] debug audio saved:', debugAudioPath);
  } catch (e) {
    console.log('[STT] debug audio save failed:', e.message);
  }

  try {
    // ── Step 1: STT (faster-whisper 로컬 우선, 실패 시 OpenAI Whisper 폴백)
    let rawText = '';
    let sttConfidence = 0;
    const modelsTried = [];

    // 로컬 Whisper 서버 시도 (port 1230)
    try {
      modelsTried.push('whisper-server');

      const whisperResult = await callWhisperServer(audioPath);

      const conf = Number(
        whisperResult?.confidence ??
        whisperResult?.conf ??
        0
      );

      const whisperText = String(whisperResult?.text || '').trim();

      sttConfidence = conf;

      const normalizedWhisperText = normalizeSttMishearing(whisperText || '');
      const correctedWhisperText = trimToDomainCommand(
        applyDialectCorrection(normalizedWhisperText)
      );

      const minSttConf = intentHint ? 0.12 : 0.15;
      const domainSignal = hasLocationSignal(correctedWhisperText || whisperText, intentHint);

      if (whisperText && (conf >= minSttConf || domainSignal)) {
        rawText = correctedWhisperText || whisperText;
        console.log(
          `[STT] Whisper conf=${conf.toFixed(3)} min=${minSttConf} domainSignal=${domainSignal} → "${rawText}"`
        );
      } else {
        console.log(
          `[STT] Whisper conf=${conf.toFixed(3)} 낮음 또는 텍스트 없음 (text="${whisperText}") → 재시도 요청`
        );

        try {
          fs.unlinkSync(audioPath);
        } catch (_) {}

        return res.status(200).json({
          success: false,
          error: '음성이 정확히 인식되지 않았습니다. 조금 더 크고 천천히 다시 말씀해 주세요.',
          text: correctedWhisperText || whisperText,
          raw_text: whisperText,
          corrected_text: correctedWhisperText || whisperText,
          confidence: conf,
          conf,
          intent: 'unknown',
          intentHint,
          action: {
            type: 'retry',
            url: null,
          },
          hint: 'retry',
          retryRequired: true,
          manualInputRequired: true,
        });
      }
    } catch (e) {
      console.log('[STT] 로컬 Whisper 불가, gsk/openai 폴백:', e.message);
    }

    // OpenAI Whisper 폴백
    if (!rawText) {
      modelsTried.push('openai-whisper');

      rawText = await callGskSTT(audioPath);

      // OpenAI Whisper API는 confidence를 직접 주지 않으므로 기본값 부여
      if (!sttConfidence) {
        sttConfidence = 0.6;
      }
    }

    try {
      fs.unlinkSync(audioPath);
    } catch (_) {}

    if (!rawText) {
      throw new Error('STT 실패: 텍스트 추출 불가');
    }

    rawText = String(rawText).trim();

    if (!rawText) {
      throw new Error('STT 실패: 빈 텍스트');
    }

    console.log(`[STT] 인식: "${rawText}"`);

    // ── Step 2~4: 방언교정 → NLP → DB → 액션 빌드
    const result = await runTextPipeline(rawText, {
      confidence: sttConfidence,
      modelsTried,
      intentHint,
    });

    console.log(
      `[STT] 완료: intent=${result.nlp?.intent || 'unknown'} action=${result.action?.type || '-'} url=${result.action?.url || '-'}`
    );

    return res.json(result);

  } catch (err) {
    console.error('[STT] 오류:', err.message);

    try {
      fs.unlinkSync(audioPath);
    } catch (_) {}

    return res.status(500).json({
      success: false,
      error: err.message,
      intentHint,
    });
  }
});

// ─── 로컬 Whisper 서버 호출 ───────────────────────────────────────────────────
function callWhisperServer(audioPath) {
  return new Promise((resolve, reject) => {
    const fs2   = require('fs');
    const http2 = require('http');
    const boundary = `----FormBoundary${Date.now()}`;
    const fileBuffer = fs2.readFileSync(audioPath);
    const header = Buffer.from(
      `--${boundary}\r\nContent-Disposition: form-data; name="audio"; filename="audio.webm"\r\nContent-Type: audio/webm\r\n\r\n`
    );
    const footer = Buffer.from(`\r\n--${boundary}--\r\n`);
    const body   = Buffer.concat([header, fileBuffer, footer]);

    const req = http2.request({
      hostname: 'localhost', port: 1230, path: '/transcribe', method: 'POST',
      headers: { 'Content-Type': `multipart/form-data; boundary=${boundary}`, 'Content-Length': body.length },
      timeout: 45000,
    }, (r) => {
      let data = '';
      r.on('data', c => data += c);
      r.on('end', () => {
        try { resolve(JSON.parse(data)); }
        catch { reject(new Error('Whisper 응답 파싱 실패')); }
      });
    });
    req.on('error',   reject);
    req.on('timeout', () => { req.destroy(); reject(new Error('Whisper timeout')); });
    req.write(body);
    req.end();
  });
}


// -- OpenAI Whisper API 폴백 STT (gsk/dist/cli.js 의존 완전 제거) --
function callGskSTT(audioPath) {
  return new Promise((resolve, reject) => {
    if (STT_FALLBACK_MODE !== 'openai') {
      reject(new Error('[STT] Whisper 서버 응답 없음 — 잠시 후 다시 시도해 주세요.'));
      return;
    }
    if (!OPENAI_API_KEY) {
      reject(new Error('[STT] STT_FALLBACK_MODE=openai 인데 OPENAI_API_KEY 없음 — .env.kiosk에 키를 추가하세요.'));
      return;
    }
    var https    = require('https');
    var fs2      = require('fs');
    var pathMod  = require('path');
    var boundary = '----WB' + Date.now();
    var PROMPT   = '봉안함 봉안당 위패 유골함 기일 참배 안치 추모관';
    var fileBuffer = fs2.readFileSync(audioPath);
    var ext  = pathMod.extname(audioPath).toLowerCase() || '.webm';
    var mime = ext === '.mp3' ? 'audio/mpeg'
             : ext === '.wav' ? 'audio/wav'
             : ext === '.mp4' ? 'audio/mp4'
             : 'audio/webm';
    var part1 = Buffer.from(
      '--' + boundary + '\r\n' +
      'Content-Disposition: form-data; name="file"; filename="audio' + ext + '"\r\n' +
      'Content-Type: ' + mime + '\r\n\r\n'
    );
    var part2 = Buffer.from(
      '\r\n--' + boundary + '\r\n' +
      'Content-Disposition: form-data; name="model"\r\n\r\nwhisper-1' +
      '\r\n--' + boundary + '\r\n' +
      'Content-Disposition: form-data; name="language"\r\n\r\nko' +
      '\r\n--' + boundary + '\r\n' +
      'Content-Disposition: form-data; name="prompt"\r\n\r\n' + PROMPT +
      '\r\n--' + boundary + '--\r\n'
    );
    var body = Buffer.concat([part1, fileBuffer, part2]);
    console.log('[STT] OpenAI Whisper API 폴백 시도...');
    var req = https.request({
      hostname: 'api.openai.com',
      path:     '/v1/audio/transcriptions',
      method:   'POST',
      headers: {
        'Authorization':  'Bearer ' + OPENAI_API_KEY,
        'Content-Type':   'multipart/form-data; boundary=' + boundary,
        'Content-Length': body.length,
      },
      timeout: 60000,
    }, function(r) {
      var data = '';
      r.on('data', function(c) { data += c; });
      r.on('end', function() {
        try {
          var parsed = JSON.parse(data);
          if (parsed.text) {
            console.log('[STT] OpenAI 폴백 성공: "' + parsed.text.slice(0,50) + '"');
            resolve(parsed.text);
          } else {
            reject(new Error('OpenAI 응답 오류: ' + data.slice(0, 200)));
          }
        } catch (_) {
          reject(new Error('OpenAI 응답 파싱 실패: ' + data.slice(0, 200)));
        }
      });
    });
    req.on('error',   function(e) { reject(new Error('OpenAI 요청 실패: ' + e.message)); });
    req.on('timeout', function()  { req.destroy(); reject(new Error('OpenAI Whisper timeout')); });
    req.write(body);
    req.end();
  });
}


// ═══════════════════════════════════════════════════════════════

// ─────────────────────────────────────────────────────────────────────────
// POST /api/stt-only  → 음성 파일만 STT → 텍스트 반환 (파이프라인 없음)
//   KioskLocationPage / KioskAnniversaryPage 전용: CORS 우회용 프록시
// ─────────────────────────────────────────────────────────────────────────
app.post('/api/stt-only', upload.single('audio'), async (req, res) => {
  // 화면에서 명시적으로 넘긴 경우만 사용 (기본값 강제 금지)
  const intentHint = (req.body?.intentHint || '').trim() || null;

  console.log('[STT] file info:', {
    originalname: req.file?.originalname,
    mimetype: req.file?.mimetype,
    size: req.file?.size,
    path: req.file?.path,
  });

  if (!req.file) {
    return res.status(400).json({
      success: false,
      error: '오디오 파일 없음',
      hint: 'no_audio',
      retryRequired: true,
      manualInputRequired: true,
    });
  }

  const audioPath = req.file.path;

  console.log(
    `[STT-ONLY] 처리 시작: ${req.file.originalname} (${(req.file.size / 1024).toFixed(1)} KB) intentHint=${intentHint || '-'}`
  );

  try {
    const whisperResult = await callWhisperServer(audioPath);

    const conf = Number(
      whisperResult?.confidence ??
      whisperResult?.conf ??
      0
    );

    const rawText = String(whisperResult?.text || '').trim();

    try {
      fs.unlinkSync(audioPath);
    } catch (_) {}

    // 1) 텍스트 자체가 없으면 재시도
    if (!rawText) {
      console.log('[STT-ONLY] 인식 텍스트 없음 → 재시도 요청');

      return res.json({
        success: false,
        text: '',
        raw_text: '',
        corrected_text: '',
        conf,
        confidence: conf,
        intentHint,
        error: '음성이 정확히 인식되지 않았습니다. 다시 말씀해 주세요.',
        hint: 'retry',
        retryRequired: true,
        manualInputRequired: true,
        needConfirm: false,
      });
    }

    // 2) STT 오인식 보정 + 방언 교정 + 도메인 명령문 정리
    const normalizedText = normalizeSttMishearing(rawText);
    const correctedText = trimToDomainCommand(applyDialectCorrection(normalizedText));

    const minSttOnlyConf = intentHint === 'location_query' ? 0.12 : 0.18;
    const locationSignal = hasLocationSignal(correctedText || rawText, intentHint);

    // 3) 너무 낮은 신뢰도라도 위치조회 신호가 있으면 버리지 않고 확인 단계로 넘긴다.
    if (conf < minSttOnlyConf && !locationSignal) {
      console.log(
        `[STT-ONLY] conf=${conf.toFixed(3)} 너무 낮음 raw="${rawText}" corrected="${correctedText}" → 재시도 요청`
      );

      return res.json({
        success: false,
        text: correctedText,
        raw_text: rawText,
        corrected_text: correctedText,
        conf,
        confidence: conf,
        intentHint,
        error: '음성이 정확히 인식되지 않았습니다. 조금 더 크고 천천히 다시 말씀해 주세요.',
        hint: 'retry',
        retryRequired: true,
        manualInputRequired: true,
        needConfirm: false,
      });
    }

    // 4) 애매한 신뢰도 또는 locationSignal 통과는 확인 후 진행하도록 반환
    if (conf < 0.35 || locationSignal) {
      console.log(
        `[STT-ONLY] conf=${conf.toFixed(3)} locationSignal=${locationSignal} raw="${rawText}" corrected="${correctedText}" → 확인 필요`
      );

      return res.json({
        success: true,
        text: correctedText,
        raw_text: rawText,
        corrected_text: correctedText,
        conf,
        confidence: conf,
        intentHint,
        hint: 'confirm',
        retryRequired: false,
        manualInputRequired: false,
        needConfirm: true,
        message: `"${correctedText}"라고 들었습니다. 맞으면 확인을 눌러주세요.`,
      });
    }

    // 5) 정상 인식
    console.log(
      `[STT-ONLY] 성공 raw="${rawText}" corrected="${correctedText}" conf=${conf.toFixed(3)} intentHint=${intentHint || '-'}`
    );

    return res.json({
      success: true,
      text: correctedText,
      raw_text: rawText,
      corrected_text: correctedText,
      conf,
      confidence: conf,
      intentHint,
      hint: 'ok',
      retryRequired: false,
      manualInputRequired: false,
      needConfirm: false,
    });

  } catch (err) {
    try {
      fs.unlinkSync(audioPath);
    } catch (_) {}

    console.error('[STT-ONLY] 오류:', err.message);

    return res.json({
      success: false,
      text: '',
      raw_text: '',
      corrected_text: '',
      conf: 0,
      confidence: 0,
      intentHint,
      error: err.message,
      hint: 'stt_error',
      retryRequired: true,
      manualInputRequired: true,
      needConfirm: false,
    });
  }
});

// POST /api/text-pipeline  — 텍스트 직접 입력 (STT 우회, 테스트용)
// ═══════════════════════════════════════════════════════════════
app.post('/api/text-pipeline', async (req, res) => {
  const { text, intentHint } = req.body;
  if (!text) return res.status(400).json({ success: false, error: '텍스트 없음' });
  console.log(`[TEXT] 파이프라인: "${text}"`);
  try {
    const result = await runTextPipeline(text, {
      confidence: 1,
      modelsTried: ['text-input'],
      intentHint,
    });
    console.log(`[TEXT] 완료: intent=${result.nlp.intent} action=${result.action.type}`);
    res.json(result);
  } catch (err) {
    console.error('[TEXT] 오류:', err.message);
    res.status(500).json({ success: false, error: err.message });
  }
});

// ═══════════════════════════════════════════════════════════════
// POST /api/staff-call
// ═══════════════════════════════════════════════════════════════
app.post('/api/staff-call', (req, res) => {
  const ts = new Date().toLocaleString('ko-KR');
  console.log(`\n🔔 [${ts}] ===== 직원 호출 =====\n`);
  res.json({ success: true, message: '직원 호출 완료', timestamp: ts });
});

// ═══════════════════════════════════════════════════════════════
// DB 조회 API
// ═══════════════════════════════════════════════════════════════
app.get('/api/location', (req, res) => {
  const name = (req.query.name || '').trim();
  if (!name) return res.status(400).json({ found: false, message: '이름을 입력하세요' });
  try { res.json(searchByName(name)); }
  catch (e) { res.status(500).json({ found: false, message: e.message }); }
});

app.get('/api/anniversary', (req, res) => {
  const name = (req.query.name || '').trim();
  if (!name) return res.status(400).json({ found: false, message: '이름을 입력하세요' });
  try { res.json(getAnniversary(name)); }
  catch (e) { res.status(500).json({ found: false, message: e.message }); }
});

app.get('/api/facility', (req, res) => {
  const type = (req.query.type || '').trim();
  try { res.json(getFacilityInfo(type || null)); }
  catch (e) { res.status(500).json({ message: e.message }); }
});

app.get('/api/reservations', (req, res) => {
  const name = (req.query.name || '').trim();
  const date = (req.query.date || '').trim();
  if (!name) return res.status(400).json({ found: false, message: '이름을 입력하세요' });
  try {
    const result = getReservations(name);
    if (date && result.reservations) {
      result.reservations = result.reservations.filter(r => r.date === date);
      result.count = result.reservations.length;
      result.found = result.count > 0;
    }
    res.json(result);
  } catch (e) { res.status(500).json({ found: false, message: e.message }); }
});

app.get('/api/memorial-rooms/kiosk', async (req, res) => {
  const q = (req.query.q || '').trim();
  try {
    const http2 = require('http');
    const url   = `https://api.erum2026.co.kr/api/memorial-rooms/public${q ? '?q=' + encodeURIComponent(q) : ''}`;
    http2.get(url, (r2) => {
      let data = '';
      r2.on('data', c => data += c);
      r2.on('end', () => { try { res.json(JSON.parse(data)); } catch { res.json([]); } });
    }).on('error', () => res.json([]));
  } catch { res.json([]); }
});

// ═══════════════════════════════════════════════════════════════
// 헬스체크 + 정적 파일
// ═══════════════════════════════════════════════════════════════
app.get('/api/health', async (req, res) => {
  const whisperUrl = process.env.WHISPER_URL || 'http://localhost:1230';
  let whisper = { status: 'unknown' };
  try {
    const http = require('http');
    whisper = await new Promise((resolve) => {
      const reqW = http.get(`${whisperUrl}/health`, { timeout: 2000 }, (r) => {
        let body = '';
        r.on('data', (c) => { body += c; });
        r.on('end', () => {
          try { resolve({ status: 'ok', ...JSON.parse(body) }); }
          catch { resolve({ status: r.statusCode === 200 ? 'ok' : 'error' }); }
        });
      });
      reqW.on('error', () => resolve({ status: 'down' }));
      reqW.on('timeout', () => { reqW.destroy(); resolve({ status: 'timeout' }); });
    });
  } catch {
    whisper = { status: 'down' };
  }

  const dbOk = !!_loadDB();
  res.json({
    status: 'ok',
    service: 'kiosk-server',
    port: PORT,
    time: new Date().toISOString(),
    stt_fallback_mode: STT_FALLBACK_MODE,
    whisper,
    db: dbOk ? 'ok' : 'missing',
    standalone: true,
  });
});

const PUBLIC_DIR = path.resolve(__dirname, '../../../frontend/public');
const BUILD_DIR  = path.resolve(__dirname, '../../../frontend/build');

app.get('/mic-test', (req, res) => res.sendFile(path.join(PUBLIC_DIR, 'mic-test.html')));

if (fs.existsSync(BUILD_DIR)) {
  app.use(express.static(BUILD_DIR));
  app.get('/', (req, res) => res.sendFile(path.join(BUILD_DIR, 'index.html')));
  console.log('📦 빌드 파일 서빙: ' + BUILD_DIR);
} else {
  app.get('/', (req, res) => res.redirect('/mic-test'));
}

// ─── 서버 시작 ────────────────────────────────────────────────────────────────
app.listen(PORT, '0.0.0.0', () => {
  console.log(`\n🎙️  키오스크 API 서버 시작`);
  console.log(`   포트:     ${PORT}`);
  console.log(`   헬스:     http://localhost:${PORT}/api/health`);
  console.log(`   마이크테스트: http://localhost:${PORT}/mic-test\n`);
});
