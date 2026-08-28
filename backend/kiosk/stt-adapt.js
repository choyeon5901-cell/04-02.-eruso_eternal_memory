#!/usr/bin/env node
/**
 * stt-adapt.js
 * 남녀노소·사투리 STT 적응 후처리 + NLP 복구 헬퍼
 *
 * 목적:
 *  - Whisper 원문이 깨져도 (방언/아동/고령 발음) 도메인 문장으로 복원
 *  - 화자 프로필(auto/child/adult_f/adult_m/elderly)별 교정 레이어 적용
 *  - NLP 전에 의도 단서·이름 후보를 살려 인식률을 올림
 *
 * 사용:
 *   const { adaptSttText, detectSpeaker, repairForNlp } = require('./stt-adapt');
 *   const r = adaptSttText('어무이 공안함이 어데 있는교');
 */

const fs = require('fs');
const path = require('path');

const ROOT = __dirname;
const LEXICON_PATH = path.join(ROOT, 'memorial-domain-lexicon.json');
const DIALECT_PATH = path.join(ROOT, 'dialect-map.json');
const GLOSSARY_CSV = path.join(ROOT, 'voice_glossary.csv');

const VALID_PROFILES = ['auto', 'child', 'adult_f', 'adult_m', 'elderly'];

let _lex = null;
let _dialect = null;
let _csvGlossary = null;
let _lexMtime = 0;
let _dialectMtime = 0;

function _safeJson(p) {
  try {
    if (!fs.existsSync(p)) return null;
    return JSON.parse(fs.readFileSync(p, 'utf-8'));
  } catch {
    return null;
  }
}

function loadLexicon() {
  if (!fs.existsSync(LEXICON_PATH)) return { corrections: {}, profiles: {}, detection: {} };
  const mtime = fs.statSync(LEXICON_PATH).mtimeMs;
  if (_lex && mtime === _lexMtime) return _lex;
  _lex = _safeJson(LEXICON_PATH) || { corrections: {}, profiles: {}, detection: {} };
  _lexMtime = mtime;
  return _lex;
}

function loadDialect() {
  if (!fs.existsSync(DIALECT_PATH)) return {};
  const mtime = fs.statSync(DIALECT_PATH).mtimeMs;
  if (_dialect && mtime === _dialectMtime) return _dialect;
  _dialect = _safeJson(DIALECT_PATH) || {};
  _dialectMtime = mtime;
  return _dialect;
}

function loadCsvGlossary() {
  if (_csvGlossary) return _csvGlossary;
  _csvGlossary = {};
  if (!fs.existsSync(GLOSSARY_CSV)) return _csvGlossary;
  try {
    const lines = fs.readFileSync(GLOSSARY_CSV, 'utf-8').replace(/^\uFEFF/, '').split(/\r?\n/);
    lines.forEach((line, i) => {
      const parts = line.split(',').map((p) => p.trim());
      if (parts.length < 2) return;
      if (i === 0 && /잘못|wrong|from|src/i.test(parts[0])) return;
      const [wrong, right] = parts;
      if (wrong && right && wrong !== right) _csvGlossary[wrong] = right;
    });
  } catch (_) {}
  return _csvGlossary;
}

function normalizeProfile(v) {
  const p = String(v || 'auto').trim().toLowerCase();
  return VALID_PROFILES.includes(p) ? p : 'auto';
}

// ── 한글 자모 분해 (발음 유사 이름 매칭용) ───────────────────────────────────
const CHO = 'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ';
const JUNG = 'ㅏㅐㅑㅒㅓㅔㅕㅖㅗㅘㅙㅚㅛㅜㅝㅞㅟㅠㅡㅢㅣ';
const JONG = ['', 'ㄱ', 'ㄲ', 'ㄳ', 'ㄴ', 'ㄵ', 'ㄶ', 'ㄷ', 'ㄹ', 'ㄺ', 'ㄻ', 'ㄼ', 'ㄽ', 'ㄾ', 'ㄿ', 'ㅀ', 'ㅁ', 'ㅂ', 'ㅄ', 'ㅅ', 'ㅆ', 'ㅇ', 'ㅈ', 'ㅊ', 'ㅋ', 'ㅌ', 'ㅍ', 'ㅎ'];

function toJamo(str) {
  let out = '';
  for (const ch of String(str || '')) {
    const code = ch.charCodeAt(0);
    if (code < 0xac00 || code > 0xd7a3) {
      out += ch;
      continue;
    }
    const n = code - 0xac00;
    const cho = Math.floor(n / 588);
    const jung = Math.floor((n % 588) / 28);
    const jong = n % 28;
    out += CHO[cho] + JUNG[jung] + (JONG[jong] || '');
  }
  return out;
}

/** 자모 기반 유사도 0~1 */
function jamoSimilarity(a, b) {
  const x = toJamo(String(a || '').replace(/[^가-힣]/g, ''));
  const y = toJamo(String(b || '').replace(/[^가-힣]/g, ''));
  if (!x || !y) return 0;
  if (x === y) return 1;
  const max = Math.max(x.length, y.length);
  let same = 0;
  const min = Math.min(x.length, y.length);
  for (let i = 0; i < min; i += 1) {
    if (x[i] === y[i]) same += 1;
  }
  // 부분 포함
  let bonus = 0;
  if (x.includes(y) || y.includes(x)) bonus = 0.15;
  return Math.min(1, same / max + bonus);
}

// ── 화자 감지 ────────────────────────────────────────────────────────────────
function detectSpeaker(text, hint = 'auto') {
  const hinted = normalizeProfile(hint);
  if (hint && hint !== 'auto' && hinted !== 'auto') {
    return { profile: hinted, source: 'form' };
  }

  const lex = loadLexicon();
  const det = lex.detection || {};
  const t = String(text || '');

  const childCues = det.child_cues || ['여요', '시퍼여', '할머이', '할버지', '고마워여', '사랑해여', '있어여'];
  const elderlyCues = det.elderly_cues || ['어무이', '아바이', '할매', '할배', '어데', '인자', '마이', '있는교', '능교', '뭐라카노', '그래유'];

  const childHits = childCues.filter((c) => c && t.includes(c)).length;
  const elderHits = elderlyCues.filter((c) => c && t.includes(c)).length;

  if (childHits >= 1 || /여$|여요$|시퍼여|할머이|할버지/.test(t)) {
    return { profile: 'child', source: 'heuristic' };
  }
  if (elderHits >= 1 || /있는교|있능교|어데|어무이|아바이|할매|할배/.test(t)) {
    return { profile: 'elderly', source: 'heuristic' };
  }
  return { profile: 'auto', source: 'default' };
}

function layersFor(profile) {
  const lex = loadLexicon();
  const meta = (lex.profiles || {})[profile] || {};
  if (Array.isArray(meta.apply_layers) && meta.apply_layers.length) return meta.apply_layers;
  if (profile === 'child') return ['domain', 'child'];
  if (profile === 'elderly') return ['domain', 'elderly', 'dialect_phonetic'];
  if (profile === 'auto') return ['domain', 'child_light', 'elderly_light'];
  return ['domain'];
}

function mergeTable(table, src, { light = false } = {}) {
  if (!src || typeof src !== 'object') return;
  const entries = Object.entries(src)
    .filter(([k, v]) => k && !k.startsWith('_') && v !== undefined && k !== v)
    .filter(([k, v]) => !(v === '' && light)); // light 모드에서 삭제형 교정 스킵
  for (const [k, v] of entries) {
    if (k.length < 2 && !light) continue; // 1글자 오교정 방지
    if (light && k.length < 2) continue;
    table[k] = v;
  }
}

function buildCorrectionTable(profile) {
  const lex = loadLexicon();
  const corr = lex.corrections || {};
  const dialect = loadDialect();
  const csv = loadCsvGlossary();
  const layers = layersFor(profile);
  const table = {};

  // CSV 용어 교정 (항상)
  mergeTable(table, csv);

  for (const layer of layers) {
    if (layer === 'domain') {
      mergeTable(table, corr.domain_mishearings);
      mergeTable(table, corr.phrase_normalize);
      mergeTable(table, corr.relationship_aliases);
    } else if (layer === 'child') {
      mergeTable(table, corr.child);
    } else if (layer === 'child_light') {
      mergeTable(table, corr.child, { light: true });
    } else if (layer === 'elderly') {
      mergeTable(table, corr.elderly);
    } else if (layer === 'elderly_light') {
      mergeTable(table, corr.elderly, { light: true });
    } else if (layer === 'dialect_phonetic') {
      mergeTable(table, dialect.phonetic_corrections);
      mergeTable(table, dialect.common_mishearings);
    }
  }

  // 키오스크 STT 특화 하드 교정 (사투리·오인식 → 도메인)
  mergeTable(table, KIOSK_HARD_CORRECTIONS);
  return table;
}

/** Whisper가 자주 틀리는 봉안당·방언 패턴 */
const KIOSK_HARD_CORRECTIONS = {
  // 봉안함 계열 오인식
  '공안함': '봉안함',
  '공안당': '봉안당',
  '봉암함': '봉안함',
  '보난함': '봉안함',
  '보안함': '봉안함',
  '봉안합': '봉안함',
  '봉하나': '봉안함',
  '봉하 나': '봉안함',
  '공원은 육지': '봉안함 위치',
  '공원은 위치': '봉안함 위치',
  '공원은': '봉안함',
  '고원은': '봉안함',
  '육지': '위치',
  '알겠죠': '알려줘',
  '알겠어': '알려줘',
  // 위패
  '위체': '위패',
  '위배': '위패',
  '위폐': '위패',
  '의패': '위패',
  // 기일
  '이 일': '기일',
  '이일': '기일',
  '기이': '기일',
  '제사날': '제삿날',
  // 방언 → 표준 (핵심만, dialect-map이 더 큼)
  '어무이': '어머니',
  '아바이': '아버지',
  '할매': '할머니',
  '할배': '할아버지',
  '할바이': '할아버지',
  '어데': '어디',
  '워디': '어디',
  '어드메': '어디',
  '있는교': '있나요',
  '있능교': '있나요',
  '있는겨': '있나요',
  '인자': '이제',
  '인제': '이제',
  '마이': '많이',
  '그래유': '그래요',
  // 아동
  '있어여': '있어요',
  '해여': '해요',
  '주세여': '주세요',
  '고마워여': '고마워요',
  '어디여': '어디예요',
  '어디에요여': '어디예요',
};

function applyTable(text, table) {
  let value = String(text || '');
  const keys = Object.keys(table).sort((a, b) => b.length - a.length);
  const applied = [];
  for (const from of keys) {
    const to = table[from];
    if (!from || value.indexOf(from) === -1) continue;
    const next = value.split(from).join(to);
    if (next !== value) {
      applied.push({ from, to });
      value = next;
    }
  }
  // 간투사 약식 제거 (양끝/단독)
  value = value
    .replace(/(^|\s)(음+|어+|그+|저+|에+|아+)(~|\s|$)/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return { text: value, applied };
}

/**
 * STT 원문 → 화자적응 교정
 * @returns {{ raw, corrected, profile, profileSource, applied, layers }}
 */
function adaptSttText(rawText, opts = {}) {
  const raw = String(rawText || '').replace(/[.!?,。、·]/g, ' ').replace(/\s+/g, ' ').trim();
  const { profile, source } = detectSpeaker(raw, opts.speaker || 'auto');
  const table = buildCorrectionTable(profile);
  const { text, applied } = applyTable(raw, table);
  return {
    raw,
    corrected: text || raw,
    profile,
    profileSource: source,
    applied,
    layers: layersFor(profile),
  };
}

/**
 * NLP 복구: 깨진 문장에서도 의도 단서·이름 후보를 살림
 * @param {string} text 교정된 텍스트
 * @param {string[]} dbNames DB 고인 이름 목록
 */
function repairForNlp(text, dbNames = []) {
  const t = String(text || '').trim();
  const cues = {
    location: /봉안|위패|유골|안치|납골|위치|어디|어데|찾아|알려|모셨|계신/.test(t),
    anniversary: /기일|제삿|제사날|49재|사십구재|천도재/.test(t),
    facility: /화장실|주차|엘리베이터|운영시간|입구|출구/.test(t),
    staff: /직원|호출|불러|여기요|도와/.test(t),
    reservation: /예약|신청|등록|참배\s*예약/.test(t),
    greeting: /^(안녕|감사|고마워|수고)/.test(t),
  };

  let suggestedIntent = null;
  if (cues.facility) suggestedIntent = 'facility_info';
  else if (cues.staff) suggestedIntent = 'staff_call';
  else if (cues.anniversary) suggestedIntent = 'anniversary';
  else if (cues.reservation) suggestedIntent = 'reservation';
  else if (cues.location) suggestedIntent = 'location_query';
  else if (cues.greeting) suggestedIntent = 'greeting';

  // 이름 후보: 자모 유사도 ≥ 0.72
  const nameCandidates = [];
  const compact = t.replace(/\s/g, '');
  for (const name of dbNames) {
    const n = String(name || '').replace(/[^가-힣]/g, '');
    if (n.length < 2) continue;
    if (compact.includes(n)) {
      nameCandidates.push({ name: n, score: 1, reason: 'exact_in_text' });
      continue;
    }
    // 텍스트 내 2~4글자 조각과 비교
    for (let len = Math.min(4, compact.length); len >= 2; len -= 1) {
      for (let i = 0; i <= compact.length - len; i += 1) {
        const slice = compact.slice(i, i + len);
        if (!/^[가-힣]+$/.test(slice)) continue;
        const score = jamoSimilarity(slice, n);
        if (score >= 0.72) {
          nameCandidates.push({ name: n, score, heard: slice, reason: 'jamo' });
        }
      }
    }
  }

  // 점수순 중복 제거
  const seen = new Map();
  for (const c of nameCandidates.sort((a, b) => b.score - a.score)) {
    if (!seen.has(c.name)) seen.set(c.name, c);
  }

  return {
    suggestedIntent,
    cues,
    nameCandidates: Array.from(seen.values()).slice(0, 5),
  };
}

function getDbNamesFromSample() {
  try {
    const db = _safeJson(path.join(ROOT, 'db-sample.json'));
    return (db?.deceased || []).map((d) => d.name).filter(Boolean);
  } catch {
    return [];
  }
}

// CLI
if (require.main === module) {
  const args = process.argv.slice(2);
  if (args.includes('--test')) {
    const cases = [
      { in: '어무이 공안함이 어데 있는교', expectHas: '봉안함' },
      { in: '할매 위체가 어디여', expectHas: '위패' },
      { in: '아버지 이 일 확인', expectHas: '기일' },
      { in: '화장실이 어디 있어요', expectHas: '화장실' },
      { in: '봉하나 위치 알겠어', expectHas: '봉안함' },
      { in: '고마워여 할머이', expectProfile: 'child' },
    ];
    let ok = 0;
    for (const tc of cases) {
      const r = adaptSttText(tc.in);
      const pass = tc.expectHas
        ? r.corrected.includes(tc.expectHas)
        : r.profile === tc.expectProfile;
      console.log(`${pass ? 'OK' : 'FAIL'} "${tc.in}" → "${r.corrected}" [${r.profile}]`);
      if (pass) ok += 1;
    }
    // NLP 복구
    const names = getDbNamesFromSample();
    const repaired = repairForNlp(adaptSttText('어무이 공안함이 어데 있는교').corrected, names);
    console.log('repair intent:', repaired.suggestedIntent, 'names:', repaired.nameCandidates.slice(0, 3));
    console.log(`\n${ok}/${cases.length} 통과`);
    process.exit(ok === cases.length ? 0 : 1);
  }

  const text = args.find((a) => !a.startsWith('--'));
  if (!text) {
    console.log('사용법: node stt-adapt.js "발화" | --test');
    process.exit(1);
  }
  const r = adaptSttText(text);
  const repair = repairForNlp(r.corrected, getDbNamesFromSample());
  console.log(JSON.stringify({ ...r, repair }, null, 2));
}

module.exports = {
  adaptSttText,
  detectSpeaker,
  repairForNlp,
  jamoSimilarity,
  toJamo,
  buildCorrectionTable,
  getDbNamesFromSample,
  VALID_PROFILES,
};
