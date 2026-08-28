/**
 * db-connector.js
 * 봉안당 DB 조회 레이어
 *
 * [구조]
 * - 실제 DB가 없는 현재 → 샘플 JSON DB (db-sample.json)로 동작
 * - FastAPI/Redis 연동 시 → HTTP API 모드로 전환 (--mode api)
 * - 향후 실제 시설 DB 연동 시 → 드라이버만 교체
 *
 * [지원 조회]
 *  1. searchByName(name)       고인 이름으로 봉안함 위치 검색
 *  2. getAnniversary(name)     기일 조회
 *  3. getReservations(name)    예약 현황 조회
 *  4. getFacilityInfo(type)    시설 정보 조회
 *
 * 사용법:
 *   node db-connector.js --search "홍길동"
 *   node db-connector.js --anniversary "김영희"
 *   node db-connector.js --facility restroom
 *   node db-connector.js --test
 */

const fs   = require('fs');
const path = require('path');
const http = require('http');

const _DB_DIRECT = path.join(__dirname, 'db-sample.json');
const _DB_PARENT = path.join(__dirname, '..', 'db-sample.json');
const DB_PATH    = (() => {
  const fsCheck = require('fs');
  if (fsCheck.existsSync(_DB_DIRECT)) return _DB_DIRECT;
  if (fsCheck.existsSync(_DB_PARENT)) return _DB_PARENT;
  return _DB_DIRECT;
})();
const API_BASE   = process.env.DB_API_URL || 'http://localhost:8000';

// ─── 샘플 DB 로드 ─────────────────────────────────────────────────────────────
// 인메모리 캐시 (30초 TTL)
let _dbCache = null, _dbCacheTime = 0;
const _DB_CACHE_TTL = 30000;
try { fs.watch(DB_PATH, (e) => { if(e==='change'){_dbCache=null;_dbCacheTime=0;} }); } catch(_){}

function loadDB() {
  const now = Date.now();
  if (_dbCache && (now - _dbCacheTime) < _DB_CACHE_TTL) return _dbCache;
  if (!fs.existsSync(DB_PATH)) return null;
  try {
    _dbCache = JSON.parse(fs.readFileSync(DB_PATH, 'utf-8'));
    _dbCacheTime = now;
    return _dbCache;
  } catch(e) { return _dbCache; }
}

// ─── 이름 유사도 검색 ────────────────────────────────────────────────────────
// 규칙 (2글자 이상 동일 시 후보):
//   1) 완전 포함: "최갑" ⊂ "최갑순" ✅
//   2) DB 이름 내 임의 2글자 연속 부분이 쿼리에 포함: "최갑순"의 "최갑/갑순" ⊂ "최갑재" ❌ / "최순" → "순"만 공통 ❌
//   3) 쿼리의 임의 2글자 연속 부분이 DB 이름에 포함: "최갑재"의 "최갑" ⊂ "최갑순" ✅
//   4) 성(첫글자) 동일 + 이름 어느 한 글자라도 동일: "최갑재" → 성=최 + 갑∈최갑순 ✅
// 주의: 1글자 성만 같은 건 (4)에서 이름글자 조건으로 한정

function _bigrams(s) {
  const r = [];
  for (let i = 0; i < s.length - 1; i++) r.push(s.slice(i, i + 2));
  return r;
}

function matchName(dbName, query) {
  if (!dbName || !query) return false;
  const d = dbName.replace(/\s/g, '');
  const q = query.replace(/\s/g, '');

  // 1) 완전 포함
  if (d.includes(q) || q.includes(d)) return true;

  // 2) 2글자 연속 공통: 쿼리의 bigram이 DB 이름에 포함
  //    "최갑재" → ["최갑","갑재"] → "최갑" ∈ "최갑순" ✅
  if (q.length >= 2) {
    for (const bg of _bigrams(q)) {
      if (d.includes(bg)) return true;
    }
  }

  // 3) DB 이름의 bigram이 쿼리에 포함
  if (d.length >= 2) {
    for (const bg of _bigrams(d)) {
      if (q.includes(bg)) return true;
    }
  }

  // 4) 성(첫글자) 동일 + 이름 글자 중 하나라도 일치
  //    "최순" vs "최갑순" → 성=최 일치, 순 ∈ 갑순 ✅ (외자 이름 / 끝글자 발화 대응)
  if (q.length >= 2 && d.length >= 2 && q[0] === d[0]) {
    const qRest = q.slice(1).split('');
    const dRest = d.slice(1).split('');
    if (qRest.some(ch => dRest.includes(ch))) return true;
  }

  return false;
}

// ─── 1. 봉안함 위치 검색 ─────────────────────────────────────────────────────
function searchByName(name, db) {
  if (!db) return { found: false, message: 'DB 없음' };
  const q = name.replace(/\s/g, '');
  const all = db.deceased || [];

  // 1순위: 정확 일치 (공백 무시)
  const exact = all.filter(r => r.name.replace(/\s/g, '') === q);
  const results = exact.length > 0 ? exact : all.filter(r => matchName(r.name, name));

  if (results.length === 0) return { found: false, name, message: `'${name}' 검색 결과 없음` };
  return {
    found: true,
    count: results.length,
    results: results.map(r => ({
      name:             r.name,
      location:         r.location,
      building:         r.building,
      floor:            r.floor,
      room:             r.room,
      number:           r.number,
      full_location:    r.full_location || `${r.building} ${r.floor} ${r.room} ${r.number}`,
      memorial_room_id: r.memorial_room_id || null,
    }))
  };
}

// ─── 2. 기일 조회 ─────────────────────────────────────────────────────────────
function getAnniversary(name, db) {
  if (!db) return { found: false, message: 'DB 없음' };
  const record = (db.deceased || []).find(r => matchName(r.name, name));
  if (!record) return { found: false, name, message: `'${name}' 정보 없음` };

  const today = new Date();
  const anniversaryDate = new Date(record.anniversary_solar || record.death_date);
  const dday = Math.ceil((anniversaryDate - today) / (1000 * 60 * 60 * 24));
  const ddayText = dday > 0 ? `${dday}일 후` : dday === 0 ? '오늘' : `${Math.abs(dday)}일 전`;

  return {
    found: true,
    name: record.name,
    death_date: record.death_date,
    anniversary_lunar: record.anniversary_lunar || '',
    anniversary_solar: record.anniversary_solar_display || record.anniversary_solar || '',
    anniversary_solar_iso: record.anniversary_solar || '',
    dday,
    dday_text: isNaN(dday) ? '' : ddayText
  };
}

// ─── 3. 예약 현황 조회 ────────────────────────────────────────────────────────
function getReservations(name, db) {
  if (!db) return { found: false };
  const records = (db.reservations || []).filter(r =>
    r.visitor_name && matchName(r.visitor_name, name)
  );
  return {
    found: records.length > 0,
    count: records.length,
    reservations: records
  };
}

// ─── 4. 시설 정보 조회 ────────────────────────────────────────────────────────
function getFacilityInfo(type, db) {
  if (!db) return null;
  const info = db.facility_info || {};
  if (type && info[type]) return info[type];
  return info;
}

// ─── FastAPI REST API 연동 (선택) ─────────────────────────────────────────────
function queryAPI(endpoint) {
  return new Promise((resolve, reject) => {
    const url = `${API_BASE}${endpoint}`;
    http.get(url, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        try { resolve(JSON.parse(data)); }
        catch { resolve({ raw: data }); }
      });
    }).on('error', reject);
  });
}

// ─── 통합 조회 함수 ───────────────────────────────────────────────────────────
async function query(type, params = {}, mode = 'local') {
  const db = loadDB();

  if (mode === 'api') {
    try {
      const endpoint = {
        search:      `/api/deceased/search?name=${encodeURIComponent(params.name)}`,
        anniversary: `/api/deceased/anniversary?name=${encodeURIComponent(params.name)}`,
        reservation: `/api/reservation?visitor=${encodeURIComponent(params.name)}`,
        facility:    `/api/facility?type=${params.type || ''}`
      }[type];
      if (endpoint) return await queryAPI(endpoint);
    } catch (err) {
      console.error(`[db] API 연동 실패, 로컬 폴백: ${err.message}`);
    }
  }

  // 로컬 DB 조회
  switch (type) {
    case 'search':      return searchByName(params.name, db);
    case 'anniversary': return getAnniversary(params.name, db);
    case 'reservation': return getReservations(params.name, db);
    case 'facility':    return getFacilityInfo(params.type, db);
    default:            return { error: `알 수 없는 조회 유형: ${type}` };
  }
}

// ─── 내장 테스트 ──────────────────────────────────────────────────────────────
async function runTests() {
  const db = loadDB();
  if (!db) { console.error('db-sample.json 없음'); process.exit(1); }

  console.log('\n🧪 DB 연동 테스트\n' + '='.repeat(50));
  let pass = 0, fail = 0;

  const tests = [
    { label: '이름 검색 - 홍길동',      type: 'search',      params: { name: '홍길동' },  check: r => r.found },
    { label: '이름 검색 - 없는 이름',   type: 'search',      params: { name: 'XXXXX' },   check: r => !r.found },
    { label: '기일 조회 - 홍길동',      type: 'anniversary', params: { name: '홍길동' },  check: r => r.found && r.death_date },
    { label: '예약 조회 - 김철수',      type: 'reservation', params: { name: '김철수' },  check: r => typeof r.found === 'boolean' },
    { label: '시설 정보 - 화장실',      type: 'facility',    params: { type: 'restroom' }, check: r => r && r.location },
    { label: '시설 정보 - 주차',        type: 'facility',    params: { type: 'parking' },  check: r => r && r.location },
  ];

  for (const tc of tests) {
    const result = await query(tc.type, tc.params);
    const ok = tc.check(result);
    if (ok) pass++; else fail++;
    console.log(`\n${ok ? '✅' : '❌'} [${tc.label}]`);
    console.log(`   결과: ${JSON.stringify(result).slice(0, 120)}`);
  }

  console.log(`\n${'='.repeat(50)}\n📊 ${pass}/${tests.length} 통과\n`);
  if (fail > 0) process.exit(1);
}

// ─── CLI ─────────────────────────────────────────────────────────────────────
async function main() {
  const args = process.argv.slice(2);

  if (args.includes('--test')) return runTests();

  const get = f => { const i = args.indexOf(f); return i !== -1 ? args[i+1] : null; };
  const mode = args.includes('--api') ? 'api' : 'local';

  let result;
  if (args.includes('--search')) {
    result = await query('search', { name: get('--search') }, mode);
  } else if (args.includes('--anniversary')) {
    result = await query('anniversary', { name: get('--anniversary') }, mode);
  } else if (args.includes('--reservation')) {
    result = await query('reservation', { name: get('--reservation') }, mode);
  } else if (args.includes('--facility')) {
    result = await query('facility', { type: get('--facility') }, mode);
  } else {
    console.log('사용법: node db-connector.js --search "이름" | --anniversary "이름" | --facility <type> | --test');
    process.exit(0);
  }

  console.log(JSON.stringify(result, null, 2));
}

if (require.main === module) main().catch(console.error);
module.exports = { query, searchByName, getAnniversary, getReservations, getFacilityInfo };
