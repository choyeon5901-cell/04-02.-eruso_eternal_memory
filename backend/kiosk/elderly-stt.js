#!/usr/bin/env node
/**
 * elderly-stt.js
 * 남녀노소(아동·성인 여/남·고령) 적응형 음성인식 파이프라인
 * (하위 호환: 기본 speaker=auto, 기존 고령 특화 로직 유지)
 *
 * [구조]
 * 1. 음성 파일 입력
 * 2. 화자 프로필별 prompt 주입 + gsk transcribe
 * 3. 방언/아동 발음 오류 후처리 교정
 * 4. 신뢰도 기반 재시도 로직
 * 5. 최종 결과 출력 (JSON + 텍스트)
 *
 * 사용법:
 *   node elderly-stt.js <audio_file_path_or_url> [options]
 *
 * 옵션:
 *   --model <model>       STT 모델 (기본: elevenlabs_scribe_v2)
 *   --speaker <profile>   auto|child|adult_f|adult_m|elderly (기본: auto)
 *   --region <region>     방언 지역 (gyeongsan|jeolla|chungcheong|seoul, 기본: auto)
 *   --domain              봉안당/추모시설 도메인 vocab 적용 (기본: true)
 *   --output <file>       결과 저장 경로
 *   --verbose             상세 로그 출력
 */

const { execSync, spawnSync, execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');

// ─── 설정 ───────────────────────────────────────────────────────────────────
const SCRIPT_DIR = __dirname;
const DIALECT_MAP_PATH = path.join(SCRIPT_DIR, 'dialect-map.json');
const MEMORIAL_LEXICON_PATH = path.join(SCRIPT_DIR, 'memorial-domain-lexicon.json');
const DEFAULT_MODEL = 'elevenlabs_scribe_v2';
const DEFAULT_SPEAKER = 'auto';

function loadMemorialLexicon() {
  if (!fs.existsSync(MEMORIAL_LEXICON_PATH)) return null;
  try {
    return JSON.parse(fs.readFileSync(MEMORIAL_LEXICON_PATH, 'utf-8'));
  } catch (e) {
    console.error(`[경고] memorial-domain-lexicon.json 로드 실패: ${e.message}`);
    return null;
  }
}

const MEMORIAL_LEXICON = loadMemorialLexicon();

const DOMAIN_VOCAB = (() => {
  const vocab = (MEMORIAL_LEXICON && MEMORIAL_LEXICON.prompt_vocab) || [
    '추모관', '추모록', '방명록', '고인', '유가족', '기일', '제삿날', '위패', '봉안함', '유골함',
  ];
  return [
    `추모록·봉안당 도메인 어휘: ${vocab.join(' ')}.`,
    '간투사 무시: 음~ 어~ 그~ 저~ 거시기 뭐시냐.',
    '의미 전달을 최우선으로 전사하세요. 한국어로 답하세요.',
  ].join(' ');
})();

const SPEAKER_PROMPTS = (() => {
  const templates = (MEMORIAL_LEXICON && MEMORIAL_LEXICON.prompt_templates) || {};
  const fallback = {
    child: [
      '이 음성은 어린이(약 4~12세)가 말하는 내용입니다.',
      '아동 특성: 발음 미숙, 어미 오발음(요→여), 받침 탈락, 유음 대체, 짧은 문장.',
      '아동 오발음 예시: 있어여(있어요) 해여(해요) 주세여(주세요) 바담(바람) 우이(우리) 이음(이름).',
      DOMAIN_VOCAB,
    ].join(' '),
    adult_f: [
      '이 음성은 성인 여성이 추모관/키오스크에서 말하는 내용입니다.',
      '표준 한국어 발화이며 또렷한 발음을 가정합니다.',
      DOMAIN_VOCAB,
    ].join(' '),
    adult_m: [
      '이 음성은 성인 남성이 추모관/키오스크에서 말하는 내용입니다.',
      '표준 한국어 발화이며 또렷한 발음을 가정합니다.',
      DOMAIN_VOCAB,
    ].join(' '),
    elderly: [
      '이 음성은 고령자(65세 이상)가 말하는 내용입니다.',
      '고령층 특성: 발음 불명확, 말 속도 느림, 경상도·전라도·충청도·강원도 방언 혼용, 중간 휴지 多.',
      '고령층 방언: 어무이(어머니) 아바이(아버지) 할매(할머니) 할배(할아버지) 어데(어디) 인자(이제) 마이(많이).',
      DOMAIN_VOCAB,
    ].join(' '),
    auto: [
      '이 음성은 봉안당(추모공원) 키오스크/추모록을 이용하는 방문객이 말하는 내용입니다.',
      '방문객은 아동·성인 남녀·고령자 모두 가능합니다.',
      DOMAIN_VOCAB,
    ].join(' '),
  };
  const out = {};
  for (const key of Object.keys(fallback)) {
    out[key] = templates[key] ? `${templates[key]} ${DOMAIN_VOCAB}` : fallback[key];
  }
  return out;
})();

// 하위 호환 별칭
const ELDERLY_PROMPT = SPEAKER_PROMPTS.auto;

const CHILD_CORRECTIONS = {
  ...((MEMORIAL_LEXICON && MEMORIAL_LEXICON.corrections && MEMORIAL_LEXICON.corrections.child) || {}),
  있어여: '있어요',
  해여: '해요',
  주세여: '주세요',
  바담: '바람',
  우이: '우리',
  이음: '이름',
  돈물: '동물',
  장나까: '장난감',
  고마워여: '고마워요',
  사랑해여: '사랑해요',
  보고시퍼여: '보고싶어요',
};

const DOMAIN_MISHEARINGS = (MEMORIAL_LEXICON && MEMORIAL_LEXICON.corrections && MEMORIAL_LEXICON.corrections.domain_mishearings) || {};
const PHRASE_NORMALIZE = (MEMORIAL_LEXICON && MEMORIAL_LEXICON.corrections && MEMORIAL_LEXICON.corrections.phrase_normalize) || {};
const ELDERLY_CORRECTIONS = (MEMORIAL_LEXICON && MEMORIAL_LEXICON.corrections && MEMORIAL_LEXICON.corrections.elderly) || {};
const LEXICON_HINT = (MEMORIAL_LEXICON && MEMORIAL_LEXICON.initial_prompt_hint) || '';
const LEXICON_VERSION = (MEMORIAL_LEXICON && MEMORIAL_LEXICON.version) || '0';

// ─── 유틸 함수 ───────────────────────────────────────────────────────────────

function log(msg, verbose = false, isVerboseMode = false) {
  if (!verbose || isVerboseMode) {
    console.error(`[elderly-stt] ${msg}`);
  }
}

function loadDialectMap() {
  if (!fs.existsSync(DIALECT_MAP_PATH)) {
    console.error(`[경고] dialect-map.json 없음: ${DIALECT_MAP_PATH}`);
    return null;
  }
  return JSON.parse(fs.readFileSync(DIALECT_MAP_PATH, 'utf-8'));
}

// ── dialect-map.json initial_prompt_hint → Whisper 도메인 힌트 구성 ──────────
// (eruso_voice_pipeline_upgrade run_voice_pipeline.py glossary→prompt 패턴 채택)
function buildEnhancedPrompt(dialectMap, speaker = DEFAULT_SPEAKER) {
  const key = SPEAKER_PROMPTS[speaker] ? speaker : 'auto';
  const base = SPEAKER_PROMPTS[key] || ELDERLY_PROMPT;
  const hints = [];
  if (LEXICON_HINT) hints.push(LEXICON_HINT);
  if (dialectMap && dialectMap.initial_prompt_hint) hints.push(dialectMap.initial_prompt_hint);
  if (!hints.length) return base;
  return base + ' 다음 용어를 반드시 정확히 인식하세요: ' + hints.join(' ');
}

function detectSpeakerFromText(text, preferred = 'auto') {
  if (preferred && preferred !== 'auto' && SPEAKER_PROMPTS[preferred]) return preferred;
  const t = text || '';
  if (Object.keys(CHILD_CORRECTIONS).some((k) => t.includes(k))) return 'child';
  if (/(거시기|뭐시냐|할매|할배|어무이|아바이|인자)/.test(t)) return 'elderly';
  return preferred || 'auto';
}

// ─── 후처리: 방언/발음 교정 ──────────────────────────────────────────────────

function postProcess(rawText, dialectMap, options = {}) {
  if (!rawText) return { text: rawText || '', corrections: [] };
  if (!dialectMap) dialectMap = {};

  let text = rawText;
  const corrections = [];
  const speaker = options.speaker || 'auto';

  // 0. 아동 발음 교정
  if (speaker === 'child' || speaker === 'auto') {
    for (const [wrong, correct] of Object.entries(CHILD_CORRECTIONS)) {
      if (!wrong || !correct || wrong === correct) continue;
      if (text.includes(wrong)) {
        corrections.push({ type: '아동발음교정', from: wrong, to: correct });
        text = text.split(wrong).join(correct);
      }
    }
  }

  // 0.5 추모 도메인 오인식 / 관용구 정규화 (전 프로필)
  const domainTables = [DOMAIN_MISHEARINGS, PHRASE_NORMALIZE];
  if (speaker === 'elderly' || speaker === 'auto') {
    domainTables.push(ELDERLY_CORRECTIONS);
  }
  for (const table of domainTables) {
    for (const [wrong, correct] of Object.entries(table)) {
      if (!wrong || wrong === correct) continue;
      if (correct === '') continue; // 빈 값(간투사 제거용)은 filler 단계에서
      if (text.includes(wrong)) {
        corrections.push({ type: '도메인교정', from: wrong, to: correct });
        text = text.split(wrong).join(correct);
      }
    }
  }

  // 1. 방언 교정 (고령/auto)
  const phonetic = dialectMap.phonetic_corrections || {};
  if (speaker === 'elderly' || speaker === 'auto') {
    for (const [dialect, standard] of Object.entries(phonetic)) {
      const regex = new RegExp(dialect, 'g');
      if (regex.test(text)) {
        corrections.push({ type: '방언교정', from: dialect, to: standard });
        text = text.replace(new RegExp(dialect, 'g'), standard);
      }
    }
  }

  // 2. 도메인 용어 오인식 교정
  const mishearings = dialectMap.common_mishearings || {};
  for (const [wrong, correct] of Object.entries(mishearings)) {
    if (text.includes(wrong)) {
      corrections.push({ type: '오인식교정', from: wrong, to: correct });
      text = text.replace(new RegExp(wrong, 'g'), correct);
    }
  }

  // 3. 필러 단어 정리 (선택적) — 단어 경계(\b 대신 앞뒤 공백/문장부호 기준)
  if (options.removeFiller) {
    const fillers = dialectMap.filler_words || [];
    for (const filler of fillers) {
      // "음~", "어~" 등에서 '~' 제거 후 순수 단어만 추출
      const clean = filler.replace(/~/g, '').trim();
      if (!clean) continue;
      // 앞뒤가 공백, 쉼표, 문장 시작/끝인 경우에만 매칭 (단어 내부는 건드리지 않음)
      const pattern = new RegExp(
        '(?<=[\\s,，.。!?!?]|^)' + clean.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '[~]?(?=[\\s,，.。!?!?]|$)',
        'gm'
      );
      text = text.replace(pattern, '').trim();
    }
    text = text.replace(/\s+/g, ' ').replace(/,\s*,/g, ',').trim();
  }

  return { text, corrections };
}

// ─── 핵심: gsk transcribe 실행 ───────────────────────────────────────────────

function runGskTranscribe(audioInput, model, prompt) {
  console.error(`[elderly-stt] 실행 중: gsk transcribe -m ${model} ...`);

  // 프롬프트 한 줄로 압축
  const promptOneLine = prompt.replace(/\r?\n/g, ' ');

  // gsk = node.exe + @genspark/cli 스크립트
  const GSK_SCRIPT = 'C:\\Users\\user\\AppData\\Roaming\\Genspark Claw\\bundled-resources\\openclaw\\node_modules\\@genspark\\cli\\dist\\index.js';
  const NODE_EXE   = 'C:\\Users\\user\\AppData\\Roaming\\Genspark Claw\\bin\\node.exe';

  const args = [
    GSK_SCRIPT,
    'transcribe',
    '-i', audioInput,
    '-m', model,
    '--prompt', promptOneLine
  ];

  // 외부 터미널에서 실행 시 OpenClaw 필수 환경변수 주입
  const childEnv = {
    ...process.env,
    GENCLAW_ELECTRON_BIN: process.env.GENCLAW_ELECTRON_BIN
      || 'C:\\Program Files\\Genspark Claw\\Genspark Claw.exe'
  };

  try {
    const result = spawnSync(NODE_EXE, args, {
      encoding: 'utf-8',
      timeout: 180000, // 3분
      maxBuffer: 10 * 1024 * 1024,
      windowsHide: true,
      shell: false,
      env: childEnv
    });

    if (result.error) throw result.error;

    // gsk: INFO 로그 → stderr, JSON 결과 → stdout
    const out = (result.stdout || '').trim();
    const errOut = (result.stderr || '').trim();

    // stdout에서 JSON 객체 블록만 뽑기 (cmd 배너 등 노이즈 앞부분 무시)
    // 첫 번째 '{' 위치부터 마지막 '}' 위치까지 슬라이스
    const jsonStart = out.indexOf('{');
    const jsonEnd = out.lastIndexOf('}');
    if (jsonStart !== -1 && jsonEnd !== -1 && jsonEnd > jsonStart) {
      return out.slice(jsonStart, jsonEnd + 1);
    }

    // stdout에 JSON 없으면 stderr에서 시도
    const errStart = errOut.indexOf('{');
    const errEnd = errOut.lastIndexOf('}');
    if (errStart !== -1 && errEnd !== -1 && errEnd > errStart) {
      return errOut.slice(errStart, errEnd + 1);
    }

    throw new Error(`gsk JSON 응답 없음.\nstdout: ${out.slice(0, 300)}\nstderr: ${errOut.slice(0, 300)}`);
  } catch (err) {
    const msg = err.message || String(err);
    throw new Error(`transcribe 실행 실패: ${msg}`);
  }
}

// ─── 결과 파싱 ───────────────────────────────────────────────────────────────

function parseTranscribeOutput(rawOutput) {
  try {
    const parsed = JSON.parse(rawOutput);

    // gsk 응답 구조: parsed.data = { [audio_url]: { segments, full_text, ... } }
    let resultObj = null;
    if (parsed.data && typeof parsed.data === 'object') {
      const keys = Object.keys(parsed.data);
      if (keys.length > 0) resultObj = parsed.data[keys[0]];
    }

    if (resultObj) {
      // full_text가 비어있으면 segments에서 텍스트 추출
      let text = (resultObj.full_text || '').trim();
      if (!text && resultObj.segments) {
        // segments 형식: "0.16-0.96: 어무이,\n1.88-4.94: 아바이..."
        text = resultObj.segments
          .split('\n')
          .map(line => {
            const m = line.match(/^[\d.]+-[\d.]+:\s*(.+)$/);
            return m ? m[1].trim() : line.trim();
          })
          .filter(Boolean)
          .join(' ');
      }

      return {
        text,
        raw: parsed,
        format: 'json',
        segments: resultObj.segments || '',
        words: resultObj.words || '',
        language: resultObj.language || 'kor'
      };
    }

    // fallback: text/transcript 필드
    return {
      text: parsed.text || parsed.transcript || JSON.stringify(parsed),
      raw: parsed,
      format: 'json'
    };
  } catch {
    return {
      text: rawOutput.trim(),
      raw: null,
      format: 'text'
    };
  }
}

// ─── 재시도 로직 (모델 폴백) ─────────────────────────────────────────────────

const FALLBACK_MODELS = [
  'elevenlabs_scribe_v2',
  'gemini-3-flash-preview',
  'whisper-1'
];

function transcribeWithFallback(audioInput, preferredModel, prompt, verbose) {
  const models = preferredModel === FALLBACK_MODELS[0]
    ? FALLBACK_MODELS
    : [preferredModel, ...FALLBACK_MODELS.filter(m => m !== preferredModel)];

  let lastError = null;
  for (const model of models) {
    try {
      console.error(`[elderly-stt] 모델 시도: ${model}`);
      const raw = runGskTranscribe(audioInput, model, prompt);
      const parsed = parseTranscribeOutput(raw);
      parsed.modelUsed = model;
      return parsed;
    } catch (err) {
      console.error(`[elderly-stt] ${model} 실패: ${err.message}`);
      lastError = err;
    }
  }
  throw new Error(`모든 모델 실패. 마지막 오류: ${lastError?.message}`);
}

// ─── 신뢰도 평가 (휴리스틱) ──────────────────────────────────────────────────

function evaluateConfidence(text) {
  if (!text || text.length < 2) return 0.1;

  let score = 1.0;

  // 한국어 비율
  const koreanChars = (text.match(/[\uAC00-\uD7AF]/g) || []).length;
  const totalChars = text.replace(/\s/g, '').length;
  const koreanRatio = totalChars > 0 ? koreanChars / totalChars : 0;
  if (koreanRatio < 0.3) score -= 0.3;

  // 매우 짧은 텍스트
  if (text.length < 5) score -= 0.3;

  // 반복 문자 패턴 (인식 실패 징조)
  if (/(.)\1{4,}/.test(text)) score -= 0.3;

  // 도메인 키워드 존재 시 보너스
  const domainWords = ['봉안', '추모', '위패', '기일', '참배', '고인', '유골', '납골'];
  const hasDomain = domainWords.some(w => text.includes(w));
  if (hasDomain) score += 0.1;

  return Math.max(0, Math.min(1, score));
}

// ─── 메인 함수 ───────────────────────────────────────────────────────────────

function main() {
  const args = process.argv.slice(2);

  if (args.length === 0 || args.includes('--help') || args.includes('-h')) {
    console.log(`
남녀노소 적응형 음성인식 (Inclusive STT / elderly-stt)
======================================================
사용법: node elderly-stt.js <audio_file_or_url> [옵션]

옵션:
  --model <model>        STT 모델 (elevenlabs_scribe_v2 | whisper-1 | gemini-3-flash-preview)
                         기본값: elevenlabs_scribe_v2
  --speaker <profile>    auto | child | adult_f | adult_m | elderly  (기본: auto)
  --no-filler            간투사 제거 (음~, 어~, 그~ 등)
  --output <file>        결과 JSON 저장 경로
  --verbose              상세 로그
  --help                 도움말

예시:
  node elderly-stt.js ./recording.mp3
  node elderly-stt.js ./recording.wav --speaker elderly --no-filler --output result.json
  node elderly-stt.js ./kid.webm --speaker child --model whisper-1
`);
    process.exit(0);
  }

  // 인수 파싱
  const audioInput = args[0];
  const model = args.includes('--model') ? args[args.indexOf('--model') + 1] : DEFAULT_MODEL;
  const speakerArg = args.includes('--speaker') ? args[args.indexOf('--speaker') + 1] : DEFAULT_SPEAKER;
  const speaker = SPEAKER_PROMPTS[speakerArg] ? speakerArg : DEFAULT_SPEAKER;
  const removeFiller = args.includes('--no-filler');
  const outputFile = args.includes('--output') ? args[args.indexOf('--output') + 1] : null;
  const verbose = args.includes('--verbose');

  // 파일 존재 확인 (URL이 아닌 경우)
  if (!audioInput.startsWith('http') && !fs.existsSync(audioInput)) {
    console.error(`[오류] 파일 없음: ${audioInput}`);
    process.exit(1);
  }

  console.error(`[elderly-stt] 남녀노소 적응형 음성인식 시작`);
  console.error(`[elderly-stt] 입력: ${audioInput}`);
  console.error(`[elderly-stt] 모델: ${model}`);
  console.error(`[elderly-stt] 화자: ${speaker}`);

  // 방언 사전 로드
  const dialectMap = loadDialectMap();

  // STT 실행 (폴백 포함)
  let transcribeResult;
  try {
    transcribeResult = transcribeWithFallback(
      audioInput,
      model,
      buildEnhancedPrompt(dialectMap, speaker),
      verbose
    );
  } catch (err) {
    console.error(`[오류] 음성인식 실패: ${err.message}`);
    process.exit(1);
  }

  console.error(`[elderly-stt] 원문 인식 완료 (모델: ${transcribeResult.modelUsed})`);

  const resolvedSpeaker = detectSpeakerFromText(transcribeResult.text, speaker);

  // 후처리
  const postResult = postProcess(transcribeResult.text, dialectMap, {
    removeFiller,
    speaker: resolvedSpeaker,
  });
  const finalText = postResult?.text || transcribeResult.text;
  const corrections = postResult?.corrections || [];

  // 신뢰도 평가
  const confidence = evaluateConfidence(finalText);
  const dialectMap2 = loadDialectMap();
  const thresholds = dialectMap2?.confidence_thresholds || { high: 0.85, medium: 0.65, low: 0.45 };
  const confidenceLabel =
    confidence >= thresholds.high ? '높음' :
    confidence >= thresholds.medium ? '보통' :
    confidence >= thresholds.low ? '낮음' : '매우낮음';

  // 결과 구성
  const result = {
    success: true,
    timestamp: new Date().toISOString(),
    input: audioInput,
    speaker_profile: resolvedSpeaker,
    speaker_requested: speaker,
    lexicon_version: LEXICON_VERSION,
    model_used: transcribeResult.modelUsed,
    language: transcribeResult.language || 'kor',
    confidence: {
      score: Math.round(confidence * 100) / 100,
      label: confidenceLabel
    },
    original_text: transcribeResult.text,
    corrected_text: finalText,
    segments: transcribeResult.segments || '',
    words: transcribeResult.words || '',
    corrections_applied: corrections,
    corrections_count: corrections.length,
    filler_removed: removeFiller
  };

  // 출력
  if (outputFile) {
    fs.writeFileSync(outputFile, JSON.stringify(result, null, 2), 'utf-8');
    console.error(`[elderly-stt] 결과 저장: ${outputFile}`);
  }

  // stdout에 최종 결과 (JSON)
  console.log(JSON.stringify(result, null, 2));

  // 요약 출력
  console.error('\n========== 인식 결과 ==========');
  console.error(`👤 화자:   ${resolvedSpeaker}`);
  console.error(`📝 원문:   ${transcribeResult.text}`);
  if (corrections.length > 0) {
    console.error(`✏️  교정문: ${finalText}`);
    console.error(`🔧 교정 ${corrections.length}건: ${corrections.map(c => `${c.from}→${c.to}`).join(', ')}`);
  }
  console.error(`📊 신뢰도: ${Math.round(confidence * 100)}% (${confidenceLabel})`);
  console.error(`🤖 모델:   ${transcribeResult.modelUsed}`);
  console.error('================================\n');
}

if (require.main === module) {
  main();
}

module.exports = {
  SPEAKER_PROMPTS,
  buildEnhancedPrompt,
  postProcess,
  detectSpeakerFromText,
  evaluateConfidence,
  loadDialectMap,
  loadMemorialLexicon,
  LEXICON_VERSION,
};