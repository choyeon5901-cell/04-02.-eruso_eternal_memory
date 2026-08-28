#!/usr/bin/env node
/**
 * kiosk-pipeline.js
 * 키오스크 전체 파이프라인: 음성 입력 → 텍스트 → 의도 분류 → 음성 응답
 *
 *   [어르신 음성]
 *       ↓ ① STT (elderly-stt)
 *   [텍스트 + 방언교정]
 *       ↓ ② NLP (nlp-intent)
 *   [의도 + 신뢰도]
 *       ↓ ③ TTS (tts-response)
 *   [응답 음성 파일]
 *
 * 사용법:
 *   node kiosk-pipeline.js <음성파일>
 *   node kiosk-pipeline.js <음성파일> --output-dir ./out
 *   node kiosk-pipeline.js --test
 */

const { spawnSync } = require('child_process');
const { classify }  = require('./nlp-intent');
const { runTTSWithFallback, getResponseText, renderTemplate, isChildSpeech } = require('./tts-response');
const { query: dbQuery } = require('./db-connector');
const fs   = require('fs');
const path = require('path');

const NODE_EXE   = 'C:\\Users\\user\\AppData\\Roaming\\Genspark Claw\\bin\\node.exe';
const GSK_SCRIPT = 'C:\\Users\\user\\AppData\\Roaming\\Genspark Claw\\bundled-resources\\openclaw\\node_modules\\@genspark\\cli\\dist\\index.js';
const CHILD_ENV  = {
  ...process.env,
  GENCLAW_ELECTRON_BIN: process.env.GENCLAW_ELECTRON_BIN
    || 'C:\\Program Files\\Genspark Claw\\Genspark Claw.exe'
};

const DIALECT_MAP_PATH = path.join(__dirname, 'dialect-map.json');
const ELDERLY_PROMPT = [
  '이 음성은 봉안당(추모공원) 키오스크를 이용하는 방문객이 말하는 내용입니다.',
  '방문객은 주로 고령자(65세 이상)이나 어린이·아동이 동반하는 경우도 있습니다.',
  // 반드시 사용되는 핵심 도메인 어휘 — 유사 발음과 혼동하지 말 것
  '핵심 어휘(반드시 이 단어로 인식): 봉안함 봉안당 봉안 위패 유골함 기일 제삿날 참배 예약 안치.',
  '발음-어휘 매핑: 보난함→봉안함, 봉암함→봉안함, 봉한→봉안함, 공안함→봉안함, 보안함→봉안함.',
  '추가 매핑: 납골함→유골함, 납골당→봉안당, 위체→위패, 위배→위패, 기이→기일.',
  // 고령층 특성
  '고령층 특성: 발음 불명확, 말 속도 느림, 경상도·전라도·충청도·강원도 방언 포함, 중간 휴지 多.',
  '고령층 방언: 어무이(어머니) 아바이(아버지) 할매(할머니) 할배(할아버지) 어데(어디) 인자(이제) 마이(많이).',
  // 아동 특성
  '아동 특성(4~12세): 발음 미숙, 어미 오발음(요→여), 받침 탈락.',
  '아동 오발음 예시: 있어여(있어요) 해여(해요) 주세여(주세요) 바담(바람).',
  // 공통
  '기타 도메인: 추모관 안치실 참배실 49재 천도재 삼우제 고인 유가족 상주.',
  '간투사 무시: 음~ 어~ 그~ 저~.',
  '한국어로 정확하게 전사하세요. 숫자나 외래어로 오인식하지 마세요.',
  '봉안당 방문객의 발화이므로 위치·기일·예약·시설 관련 표현이 자주 나옵니다.',
  '발음이 불명확해도 도메인 어휘(봉안함·기일·위패 등)를 우선 인식하세요.',
].join(' ');

// ── dialect-map.json initial_prompt_hint 기반 도메인 힌트 강화 ───────────────
// (eruso_voice_pipeline_upgrade 패턴 통합)
function _buildEnhancedPrompt() {
  try {
    const dm = JSON.parse(require('fs').readFileSync(DIALECT_MAP_PATH, 'utf-8'));
    const hint = dm.initial_prompt_hint || '';
    if (!hint) return ELDERLY_PROMPT;
    return ELDERLY_PROMPT + ' 다음 용어를 반드시 정확히 인식하세요: ' + hint;
  } catch { return ELDERLY_PROMPT; }
}
const ENHANCED_PROMPT = _buildEnhancedPrompt();

// ─── STT ─────────────────────────────────────────────────────────────────────

// 신뢰도 평가 (간단 휴리스틱)
function _evalConfidence(text) {
  if (!text || text.length < 2) return 0;
  let score = 1.0;
  const kor = (text.match(/[\uAC00-\uD7AF]/g) || []).length;
  const total = text.replace(/\s/g, '').length || 1;
  if (kor / total < 0.3) score -= 0.35;
  if (text.length < 4)   score -= 0.3;
  if (/(.)\1{4,}/.test(text)) score -= 0.3;
  const domainWords = ['봉안','추모','위패','기일','참배','고인','유골','납골','안치','어머니','아버지'];
  if (domainWords.some(w => text.includes(w))) score += 0.1;
  return Math.max(0, Math.min(1, score));
}

// 텍스트 추출 헬퍼
function _extractText(out) {
  const s = out.indexOf('{'), e = out.lastIndexOf('}');
  if (s === -1) return '';
  const json = JSON.parse(out.slice(s, e + 1));
  const dataKey = Object.keys(json.data || {})[0];
  const entry = json.data?.[dataKey] || {};

  // full_text 우선, 없으면 segments에서 추출
  let text = (entry.full_text || '').trim();
  if (!text && entry.segments) {
    text = entry.segments.split('\n')
      .map(l => { const m = l.match(/^[\d.]+-[\d.]+:\s*(.+)$/); return m ? m[1] : ''; })
      .filter(Boolean).join(' ');
  }
  return text.trim();
}

const STT_MODELS = ['elevenlabs_scribe_v2', 'whisper-1'];
const CONFIDENCE_THRESHOLD = 0.45; // 이 미만이면 다음 모델로 재시도


// ── whisper-server STT (로컬 faster-whisper, 포트 1230) ──────────────────────
const WHISPER_SERVER = process.env.WHISPER_SERVER_URL || 'http://localhost:1230';

// whisper-server 건강 확인
function whisperServerAlive() {
  try {
    const r = spawnSync(NODE_EXE, ['-e',
      `const h=require('http');const req=h.get('${WHISPER_SERVER}/health',r=>{let d='';r.on('data',c=>d+=c);r.on('end',()=>process.stdout.write(d));});req.on('error',()=>process.exit(1));`
    ], { encoding:'utf-8', timeout:3000 });
    return r.status === 0 && r.stdout.includes('"ok"');
  } catch { return false; }
}

// whisper-server로 STT 요청 (multipart/form-data)
function runWhisperSTT(audioFile) {
  const fs = require('fs');
  const path = require('path');

  if (!fs.existsSync(audioFile)) throw new Error(`파일 없음: ${audioFile}`);

  const audioData = fs.readFileSync(audioFile);
  const ext = path.extname(audioFile) || '.webm';
  const boundary = '----WhisperBoundary' + Date.now();

  // multipart body 직접 조립
  const CRLF = '\r\n';
  const header = Buffer.from(
    `--${boundary}${CRLF}` +
    `Content-Disposition: form-data; name="audio"; filename="audio${ext}"${CRLF}` +
    `Content-Type: audio/webm${CRLF}${CRLF}`
  );
  const footer = Buffer.from(`${CRLF}--${boundary}--${CRLF}`);
  const body = Buffer.concat([header, audioData, footer]);

  // Node.js http.request (동기 시뮬레이션 — spawnSync 내장 스크립트)
  const nodeScript = `
const http = require('http');
const fs   = require('fs');
const body = fs.readFileSync(${JSON.stringify(audioFile + '.multipart')});
const req  = http.request({
  hostname: 'localhost', port: 1230, path: '/transcribe', method: 'POST',
  headers: {
    'Content-Type': 'multipart/form-data; boundary=----WhisperBoundary${Date.now()}',
    'Content-Length': body.length,
  }
}, res => {
  let d = '';
  res.on('data', c => d += c);
  res.on('end', () => { process.stdout.write(d); });
});
req.on('error', e => { process.stderr.write(e.message); process.exit(1); });
req.write(body);
req.end();
`.trim();

  // multipart body 임시 파일 저장
  const tmpBody = audioFile + '.multipart';
  const tmpScript = audioFile + '.node.js';

  // boundary 고정값 사용
  const fixedBoundary = '----WhisperBoundary12345';
  const hdr = Buffer.from(
    `--${fixedBoundary}\r\n` +
    `Content-Disposition: form-data; name="audio"; filename="audio${ext}"\r\n` +
    `Content-Type: audio/webm\r\n\r\n`
  );
  const ftr = Buffer.from(`\r\n--${fixedBoundary}--\r\n`);
  const finalBody = Buffer.concat([hdr, audioData, ftr]);

  const scriptContent = `
const http = require('http');
const fs   = require('fs');
const body = fs.readFileSync(${JSON.stringify(tmpBody)});
const req  = http.request({
  hostname: 'localhost', port: 1230, path: '/transcribe', method: 'POST',
  headers: {
    'Content-Type': 'multipart/form-data; boundary=----WhisperBoundary12345',
    'Content-Length': body.length,
  }
}, res => {
  let d = '';
  res.on('data', c => d += c);
  res.on('end', () => process.stdout.write(d));
});
req.on('error', e => { process.stderr.write('ERR:'+e.message); process.exit(1); });
req.write(body); req.end();
`.trim();

  fs.writeFileSync(tmpBody, finalBody);
  fs.writeFileSync(tmpScript, scriptContent);

  try {
    const result = spawnSync(NODE_EXE, [tmpScript], {
      encoding: 'utf-8', timeout: 60000, maxBuffer: 5*1024*1024
    });

    if (result.error) throw result.error;

    const out = (result.stdout || '').trim();
    if (!out) throw new Error('whisper-server 응답 없음: ' + (result.stderr || ''));

    const data = JSON.parse(out);
    if (!data.success) throw new Error(data.error || 'whisper-server 오류');

    console.error(`[STT] whisper: "${data.text}" (conf=${data.confidence}, ${data.elapsed_ms}ms)`);
    return { text: data.text, confidence: data.confidence, model: 'faster-whisper/' + data.model };

  } finally {
    try { fs.unlinkSync(tmpBody); } catch(_){}
    try { fs.unlinkSync(tmpScript); } catch(_){}
  }
}

// ── STT 메인: whisper-server 우선, 실패 시 gsk 폴백 ─────────────────────────
function runSTTSingle(audioFile, model) {
  // whisper-server가 살아있으면 그것 사용
  if (whisperServerAlive()) {
    try {
      const r = runWhisperSTT(audioFile);
      return r.text;
    } catch(e) {
      console.error(`[STT] whisper-server 오류, gsk 폴백: ${e.message}`);
    }
  }
  // gsk 폴백
  try {
    const result = spawnSync(NODE_EXE, [
      GSK_SCRIPT, 'transcribe', '-i', audioFile, '-m', model, '--prompt', ELDERLY_PROMPT
    ], { encoding: 'utf-8', timeout: 60000, maxBuffer: 10*1024*1024, env: CHILD_ENV });
    if (result.error || result.status !== 0) return '';
    const out = (result.stdout || '').trim();
    const js = out.slice(out.indexOf('{'), out.lastIndexOf('}') + 1);
    if (!js) return '';
    const parsed = JSON.parse(js);
    const dataObj = parsed.data && Object.values(parsed.data)[0];
    if (!dataObj) return '';
    let text = (dataObj.full_text || '').trim();
    if (!text && typeof dataObj.segments === 'string') {
      text = dataObj.segments.split('\n')
        .map(l => { const m = l.match(/^[\d.]+-[\d.]+:\s*(.+)$/); return m ? m[1] : ''; })
        .filter(Boolean).join(' ').trim();
    }
    return text;
  } catch(e) { return ''; }
}

function runSTT(audioFile) {
  // 1순위: whisper-server (로컬 faster-whisper)
  if (whisperServerAlive()) {
    try {
      const r = runWhisperSTT(audioFile);
      if (r.text && r.text.trim()) {
        console.error(`[STT] whisper-server 성공 (conf=${r.confidence})`);
        return r.text;
      }
    } catch(e) {
      console.error(`[STT] whisper-server 실패: ${e.message}`);
    }
  } else {
    console.error('[STT] whisper-server 미실행 → gsk 폴백');
  }

  // 2순위: gsk elevenlabs_scribe_v2
  for (const model of STT_MODELS) {
    try {
      console.error(`[STT] gsk 모델 시도: ${model}`);
      const result = spawnSync(NODE_EXE, [
        GSK_SCRIPT, 'transcribe', '-i', audioFile, '-m', model, '--prompt', ELDERLY_PROMPT
      ], { encoding:'utf-8', timeout:180000, maxBuffer:10*1024*1024, env:CHILD_ENV });

      if (result.error || result.status !== 0) {
        console.error(`[STT] ${model} 실패: ${result.stderr?.slice(0,100)}`);
        continue;
      }
      const out = (result.stdout||'').trim();
      const js = out.slice(out.indexOf('{'), out.lastIndexOf('}')+1);
      if (!js) { console.error(`[STT] ${model} JSON 없음`); continue; }
      const parsed = JSON.parse(js);
      const dataObj = parsed.data && Object.values(parsed.data)[0];
      const text = (dataObj?.full_text||'').trim() ||
        (typeof dataObj?.segments==='string'
          ? dataObj.segments.split('\n').map(l=>{const m=l.match(/^[\d.]+-[\d.]+:\s*(.+)$/);return m?m[1]:'';}).filter(Boolean).join(' ').trim()
          : '');
      if (text) { console.error(`[STT] ${model} 성공: "${text}"`); return text; }
      console.error(`[STT] ${model} 빈 결과`);
    } catch(e) {
      console.error(`[STT] ${model} 예외: ${e.message}`);
    }
  }

  throw new Error('모든 STT 모델 실패: 빈 결과');
}


// ─── 방언 교정 ────────────────────────────────────────────────────────────────
const path_dm = require('path').join(__dirname, 'dialect-map.json');
let _dialectRules = null;
let _dialectMtime = 0;

function _loadDialectRules() {
  try {
    const fs = require('fs');
    const stat = fs.statSync(path_dm);
    if (stat.mtimeMs === _dialectMtime && _dialectRules) return _dialectRules;
    const dm = JSON.parse(fs.readFileSync(path_dm, 'utf-8'));

    const buildPhoneticRules = (obj) =>
      Object.entries(obj || {}).sort(([a], [b]) => b.length - a.length)
        .map(([from, to]) => {
          try {
            const esc = from.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
            const pattern = from.length <= 4
              ? new RegExp(`(?<![가-힣])${esc}(?![가-힣])`, 'g')
              : new RegExp(esc, 'g');
            return { pattern, to };
          } catch { return { literal: from, to }; }
        });

    const buildMishearRules = (obj) =>
      Object.entries(obj || {}).sort(([a], [b]) => b.length - a.length)
        .map(([from, to]) => {
          try {
            const esc = from.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
            return { pattern: new RegExp(esc, 'g'), to };
          } catch { return { literal: from, to }; }
        });

    _dialectRules = {
      phonetic: buildPhoneticRules(dm.phonetic_corrections),
      mishear:  buildMishearRules(dm.common_mishearings),
    };
    _dialectMtime = stat.mtimeMs;
    return _dialectRules;
  } catch (e) {
    console.error('[dialect] 로드 실패:', e.message);
    return { phonetic: [], mishear: [] };
  }
}

function applyDialectCorrection(text) {
  const rules = _loadDialectRules();
  let t = text;
  // 1) 오인식 교정 먼저 (경계 없음)
  for (const r of rules.mishear) {
    if (r.pattern) t = t.replace(r.pattern, r.to);
    else while (t.includes(r.literal)) t = t.replace(r.literal, r.to);
  }
  // 2) 방언 교정 (경계 있음)
  for (const r of rules.phonetic) {
    if (r.pattern) t = t.replace(r.pattern, r.to);
    else while (t.includes(r.literal)) t = t.replace(r.literal, r.to);
  }
  return t;
}

// ─── 이름 추출 ────────────────────────────────────────────────────────────────
const NAME_BLACKLIST = new Set([
  '봉안', '공안', '추모', '위패', '납골', '유골', '안치', '참배',
  '화장', '기일', '제사', '이장', '직원', '시설', '위치', '안내',
  '어디', '여기', '저기', '그쪽', '이쪽', '저쪽',
  '할아버지', '할머니', '아버지', '어머니', '아내', '남편',
  '아저씨', '아주머니', '유가족', '상주'
]);

function extractPersonName(text, intent = 'location') {
  const honorific  = text.match(/([가-힣]{2,4})(?:님|씨)\b/);
  if (honorific  && !NAME_BLACKLIST.has(honorific[1]))  return honorific[1];
  const possessive = text.match(/([가-힣]{2,4})(?:의|네)\s*(?:봉안함?|위패|유골함?|안치함?)/);
  if (possessive && !NAME_BLACKLIST.has(possessive[1])) return possessive[1];
  if (intent === 'anniversary') {
    const anniv = text.match(/([가-힣]{2,4})\s*(?:기일|제삿날|제사날|기제사)/);
    if (anniv && !NAME_BLACKLIST.has(anniv[1])) return anniv[1];
  }
  const loose = text.match(/([가-힣]{2,4})\s*(?:봉안|찾아|있는|위치)/);
  if (loose && !NAME_BLACKLIST.has(loose[1])) return loose[1];
  return null;
}


async function runPipeline(audioFile, opts = {}) {

  // ── textOverride: STT 없이 직접 텍스트 입력 (테스트/키오스크 재청취용) ──
  if (opts.textOverride) {
    const rawText      = opts.textOverride;
    const correctedText = applyDialectCorrection(rawText);
    console.error('[STT 우회] ' + rawText + ' -> ' + correctedText);
    // STT 완료로 처리하고 NLP 이후 단계만 수행
    return runPipeline(null, {
      ...opts,
      textOverride: null,
      _sttResult: { success: true, raw_text: rawText, corrected_text: correctedText, model: 'text-override' },
      _correctedText: correctedText,
    });
  }
  const outputDir = opts.outputDir || path.join(__dirname, 'tts-output');
  if (!fs.existsSync(outputDir)) fs.mkdirSync(outputDir, { recursive: true });

  const ts = Date.now();
  const result = {
    success: false,
    timestamp: new Date().toISOString(),
    audio_input: audioFile,
    steps: {}
  };

  // ── 1단계: STT ──
  console.error('\n🎙️  [1/3] STT 음성인식...');
  let rawText, correctedText;
  if (opts._sttResult) {
    rawText = opts._sttResult.raw_text;
    correctedText = opts._sttResult.corrected_text;
    result.steps.stt = opts._sttResult;
    console.error('[STT 재사용] ' + rawText + ' -> ' + correctedText);
  } else {
  try {
    rawText = runSTT(audioFile);
    correctedText = applyDialectCorrection(rawText);
    console.error(`✅ 인식: "${rawText}"`);
    if (rawText !== correctedText) {
      console.error(`✏️  교정: "${correctedText}"`);
    }
    result.steps.stt = { success: true, raw_text: rawText, corrected_text: correctedText };
  } catch (err) {
    console.error(`❌ STT 실패: ${err.message}`);
    result.steps.stt = { success: false, error: err.message };
    return result;
  }
  }  // end STT else

  // ── 2단계: NLP ──
  console.error('\n🧠 [2/3] NLP 의도 분류...');
  let nlp;
  try {
    nlp = classify(correctedText, { verbose: opts.verbose });
    const info = nlp.intent_info;
    console.error(`✅ 의도: ${info.emoji} ${info.label} (신뢰도 ${Math.round(nlp.confidence*100)}%)`);
    result.steps.nlp = {
      success: true,
      intent: nlp.intent,
      intent_label: nlp.intent_info?.label,
      confidence: nlp.confidence,
      matched_keywords: nlp.matched_keywords
    };
  } catch (err) {
    console.error(`❌ NLP 실패: ${err.message}`);
    result.steps.nlp = { success: false, error: err.message };
    nlp = { intent: 'unknown', confidence: 0, intent_info: { emoji:'❓', label:'알수없음', response_template:'' } };
  }

  // ── 2.3단계: STT unknown 재시도 (whisper-1) ──
  // NLP가 unknown이고 다른 모델로 STT하지 않았으면 whisper-1로 한 번 더 시도
  if (nlp.intent === 'unknown' && audioFile && !audioFile.startsWith('__text__')) {
    const triedModels = result.steps.stt?.models_tried || [];
    if (!triedModels.includes('whisper-1')) {
      console.error('\n🔄 [재시도] NLP unknown → whisper-1로 STT 재시도...');
      try {
        const retryText = runSTTSingle(audioFile, 'whisper-1');
        if (retryText && retryText.trim()) {
          const retryCorrected = applyDialectCorrection(retryText);
          const retryNlp = classify(retryCorrected, { verbose: opts.verbose });
          if (retryNlp.intent !== 'unknown' || retryNlp.confidence > nlp.confidence) {
            console.error(`  ✅ 재시도 성공: "${retryCorrected}" → ${retryNlp.intent}`);
            rawText = retryText;
            correctedText = retryCorrected;
            nlp = retryNlp;
            result.steps.stt.raw_text       = rawText;
            result.steps.stt.corrected_text = correctedText;
            result.steps.nlp = {
              success: true,
              intent: nlp.intent,
              intent_label: nlp.intent_info?.label,
              confidence: nlp.confidence,
              matched_keywords: nlp.matched_keywords,
              retry: true
            };
          }
        }
      } catch(e) {
        console.error(`  ⚠️  재시도 실패: ${e.message}`);
      }
    }
  }

  // ── 2.5단계: DB 조회 ──
  console.error('\n🗄️  [2.5/3] DB 조회...');
  let dbResult = null;
  let dbVars = opts.vars || {};
  let ttsSubKey = 'default';

  try {
    if (nlp.intent === 'location_query') {
      const searchName = extractPersonName(correctedText, 'location');

      if (searchName) {
        dbResult = await dbQuery('search', { name: searchName });
        if (dbResult.found && dbResult.results?.length > 0) {
          const r = dbResult.results[0];
          dbVars = { name: r.name, location: r.full_location };
          ttsSubKey = 'found';
          console.error(`✅ DB 검색: ${r.name} → ${r.full_location}`);
        } else {
          ttsSubKey = 'not_found';
          console.error(`❌ DB 검색: '${searchName}' 없음`);
        }
      } else {
        ttsSubKey = 'ask_name';
        console.error(`ℹ️  이름 추출 실패 → 이름 재요청`);
      }
    } else if (nlp.intent === 'anniversary') {
      const searchName = extractPersonName(correctedText, 'anniversary');
      if (searchName) {
        dbResult = await dbQuery('anniversary', { name: searchName });
        if (dbResult.found) {
          dbVars = { name: dbResult.name, date: dbResult.anniversary_lunar || dbResult.anniversary_solar, dday: String(Math.abs(dbResult.dday)) };
          ttsSubKey = 'found';
          console.error(`✅ 기일 조회: ${dbResult.name} → ${dbResult.anniversary_lunar}`);
        } else {
          ttsSubKey = 'not_found';
        }
      } else {
        ttsSubKey = 'ask_name';
      }
    } else if (nlp.intent === 'facility_info') {
      const typeMap = { '화장실': 'restroom', '주차': 'parking', '엘리베이터': 'elevator', '운영시간': 'hours', '시간': 'hours', '입구': 'entrance' };
      const facilityType = Object.entries(typeMap).find(([kw]) => correctedText.includes(kw))?.[1] || null;
      dbResult = await dbQuery('facility', { type: facilityType });
      if (dbResult?.location) {
        dbVars = { location: dbResult.location, detail: dbResult.detail || '' };
        ttsSubKey = facilityType || 'default';
      }
    }
  } catch (err) {
    console.error(`⚠️  DB 조회 오류 (무시하고 계속): ${err.message}`);
  }

  result.steps.db = { intent: nlp.intent, subKey: ttsSubKey, vars: dbVars, raw: dbResult };

  // ── 3단계: TTS (아동 발화 감지 → 자동 분기) ──
  console.error('\n🔊 [3/3] TTS 음성 생성...');

  // 아동 발화 여부 판단 (rawText 기준 — 교정 전 원문)
  const childMode = opts.childMode === true || isChildSpeech(rawText, correctedText);
  if (childMode) console.error('👦 아동 발화 감지 → 아동 친화 응답 전환');

  const responseText = getResponseText(nlp.intent, ttsSubKey, dbVars, { childMode });
  const audioOutPath = path.join(outputDir, `response_${ts}.mp3`);

  try {
    const ttsResult = runTTSWithFallback(responseText, audioOutPath, { childMode });
    console.error(`✅ 생성: ${ttsResult.path} (${(ttsResult.size/1024).toFixed(1)} KB)`);
    result.steps.tts = {
      success: true,
      text: responseText,
      audio_path: ttsResult.path,
      audio_size_kb: Math.round(ttsResult.size / 1024),
      model: ttsResult.model,
      sub_key: ttsSubKey   // ask_name 여부를 프론트엔드에서 판단하기 위해
    };
  } catch (err) {
    console.error(`❌ TTS 실패: ${err.message}`);
    result.steps.tts = { success: false, error: err.message, text: responseText };
  }

  result.success = result.steps.stt.success && result.steps.nlp.success;

  // ── 최종 요약 ──
  console.error('\n╔══════════════ 키오스크 파이프라인 결과 ══════════════╗');
  console.error(`║ 🗣️  발화:  "${rawText}"`);
  if (rawText !== correctedText)
    console.error(`║ ✏️  교정:  "${correctedText}"`);
  console.error(`║ ${nlp.intent_info?.emoji} 의도:  ${nlp.intent_info?.label} (${nlp.intent}) ${Math.round(nlp.confidence*100)}%`);
  console.error(`║ 💬 응답:  "${responseText.split('\n')[0]}..."`);
  if (result.steps.tts?.audio_path)
    console.error(`║ 🎵 음성:  ${result.steps.tts.audio_path}`);
  console.error('╚═══════════════════════════════════════════════════════╝\n');

  return result;
}

// ─── CLI ─────────────────────────────────────────────────────────────────────

async function main() {
  const args = process.argv.slice(2);

  if (args.includes('--test')) {
    // 테스트: 실제 음성파일로 전체 파이프라인 실행
    const testFile = path.join(__dirname, 'test_slow_speech.mp3');
    if (!fs.existsSync(testFile)) {
      console.error(`테스트 파일 없음: ${testFile}`);
      process.exit(1);
    }
    const result = await runPipeline(testFile, { verbose: true });
    console.log(JSON.stringify(result, null, 2));
    return;
  }

  // --text "직접 텍스트" 옵션: STT 우회하고 NLP+DB+TTS만 테스트
  if (args.includes('--text')) {
    const textIdx  = args.indexOf('--text');
    const inputText = args[textIdx + 1];
    if (!inputText) { console.error('--text 뒤에 텍스트를 입력하세요'); process.exit(1); }
    console.error('[--text] 전체 파이프라인 실행: ' + inputText);
    const textResult = await runPipeline(null, { textOverride: inputText });
    console.log(JSON.stringify(textResult, null, 2));
    return;
  }

  const audioFile = args.find(a => !a.startsWith('--'));
  if (!audioFile) {
    console.error('사용법: node kiosk-pipeline.js <음성파일>');
    console.error('       node kiosk-pipeline.js --text "봉안함이 어디 있나요"');
    process.exit(1);
  }

  const outputDir = args.includes('--output-dir')
    ? args[args.indexOf('--output-dir') + 1]
    : path.join(__dirname, 'tts-output');

  const result = await runPipeline(audioFile, { outputDir, verbose: args.includes('--verbose') });

  const outJson = args.includes('--output')
    ? args[args.indexOf('--output') + 1]
    : null;
  if (outJson) fs.writeFileSync(outJson, JSON.stringify(result, null, 2));

  console.log(JSON.stringify(result, null, 2));
}

main();

module.exports = { runPipeline };
