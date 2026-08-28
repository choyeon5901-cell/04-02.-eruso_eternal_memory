#!/usr/bin/env node
/**
 * tts-response.js
 * 봉안당 키오스크 TTS 응답 생성기 (고령층 + 아동 지원)
 *
 * [특징]
 * - 의도별 응답 템플릿 → 음성 자동 생성
 * - 고령자 친화 목소리: 느리고 명확한 발음, 따뜻한 톤
 * - 아동 발화 감지 → 아동 친화 응답 자동 전환 (AI Hub 011 기반)
 * - 모델: google/gemini-3.1-flash-tts-preview (한국어 최고품질)
 * - 폴백: fal-ai/minimax/speech-2.8-hd (한국어 특화)
 *
 * 사용법:
 *   node tts-response.js --intent location_query --name "홍길동" --location "2관 3층 B-47호"
 *   node tts-response.js --intent reservation
 *   node tts-response.js --intent anniversary --name "김영희" --date "음력 7월 15일"
 *   node tts-response.js --text "직접 입력할 텍스트" --output ./out.mp3
 *   node tts-response.js --child          ← 아동 친화 모드 강제 사용
 *   node tts-response.js --test
 */

const { spawnSync } = require('child_process');
const fs   = require('fs');
const path = require('path');

// ─── 경로 설정 ────────────────────────────────────────────────────────────────
const NODE_EXE   = 'C:\\Users\\user\\AppData\\Roaming\\Genspark Claw\\bin\\node.exe';
const GSK_SCRIPT = 'C:\\Users\\user\\AppData\\Roaming\\Genspark Claw\\bundled-resources\\openclaw\\node_modules\\@genspark\\cli\\dist\\index.js';
const CHILD_ENV  = {
  ...process.env,
  GENCLAW_ELECTRON_BIN: process.env.GENCLAW_ELECTRON_BIN
    || 'C:\\Program Files\\Genspark Claw\\Genspark Claw.exe'
};
const OUTPUT_DIR = path.join(__dirname, 'tts-output');

// ─── 아동 발화 감지 (AI Hub 011 기반) ───────────────────────────────────────
// 아동 교정 전 원문에서 나타나는 특유 표현으로 감지
const CHILD_SPEECH_PATTERNS = [
  // 어미 오발음 (교정 전 원문에서 감지)
  /있어여|해여|주세여|안녕하세여|어여|아여$/,
  // 아동 특유 어휘
  /엄마랑|아빠랑|할머니랑|할아버지랑|언니랑|오빠랑|누나랑/,
  // 아동 발음 오류 패턴
  /바담|우이(?![가를은는])|이음이|장나까|돈물|고원에/,
  // 짧고 단순한 요청
  /^(?:어디야|어딨어|보고 싶어|거기 어디|여기가 뭐야)\?*$/,
];

/**
 * 입력 텍스트가 아동 발화인지 감지
 * @param {string} rawText - STT 원문 (교정 전)
 * @param {string} correctedText - 교정 후 텍스트
 * @returns {boolean}
 */
function isChildSpeech(rawText = '', correctedText = '') {
  const src = rawText || correctedText;
  return CHILD_SPEECH_PATTERNS.some(pat => pat.test(src));
}

// ─── TTS 설정 ────────────────────────────────────────────────────────────────
// 고령자 친화
const TTS_VOICE_REQUIREMENTS =
  '따뜻하고 친절한 중년 여성 목소리. 말 속도는 보통보다 약간 느리게. ' +
  '발음은 명확하고 또렷하게. 노인분들이 잘 들을 수 있도록 차분하고 안정적인 톤. ' +
  '존댓말 사용. 한국어.';

// 아동 친화
const TTS_VOICE_REQUIREMENTS_CHILD =
  '밝고 친근한 젊은 여성 목소리. 말 속도는 약간 빠르고 경쾌하게. ' +
  '발음은 또렷하고 친절하게. 어린이가 이해하기 쉽도록 부드러운 톤. ' +
  '존댓말 사용. 한국어.';

const TTS_MODELS = [
  { id: 'google/gemini-3.1-flash-tts-preview', label: 'Gemini TTS (최고품질)' },
  { id: 'fal-ai/minimax/speech-2.8-hd',        label: 'MiniMax HD (한국어 특화)' },
  { id: 'elevenlabs/v3-tts',                   label: 'ElevenLabs v3' }
];

// ─── 의도별 응답 템플릿 ───────────────────────────────────────────────────────
// {name}, {location}, {date}, {time} 등 플레이스홀더 사용
const RESPONSE_SCRIPTS = {
  location_query: {
    found: `
안녕하세요. {name}님의 봉안함 위치를 안내해 드리겠습니다.
{name}님의 봉안함은 {location}에 모셔져 있습니다.
이쪽 안내 화면에서 위치를 확인하시거나, 직원에게 도움을 요청하실 수 있습니다.
천천히 이동하시면 됩니다.
    `.trim(),
    not_found: `
죄송합니다. 해당 정보를 찾지 못했습니다.
성함을 다시 한번 말씀해 주시거나, 직원에게 문의해 주시면 바로 도와드리겠습니다.
    `.trim(),
    ask_name: `
안녕하세요. 봉안함 위치를 안내해 드리겠습니다.
찾으시는 분의 성함을 말씀해 주시겠어요?
    `.trim()
  },

  reservation: {
    default: `
참배 예약을 도와드리겠습니다.
희망하시는 날짜와 시간을 말씀해 주세요.
예를 들어, "다음 주 화요일 오전 열 시" 처럼 말씀해 주시면 됩니다.
    `.trim(),
    confirmed: `
{date} {time}에 예약이 완료되었습니다.
예약 확인증을 출력해 드릴까요?
    `.trim(),
    cancelled: `
예약이 취소되었습니다.
다른 날짜로 다시 예약하시겠습니까?
    `.trim()
  },

  anniversary: {
    found: `
{name}님의 기일은 {date}입니다.
올해 기일까지는 {dday}일 남았습니다.
기일에 맞춰 참배 예약을 도와드릴까요?
    `.trim(),
    not_found: `
해당 정보를 찾지 못했습니다.
성함을 다시 한번 말씀해 주시거나, 직원에게 문의해 주세요.
    `.trim(),
    ask_name: `
기일을 확인해 드리겠습니다.
찾으시는 분의 성함을 말씀해 주시겠어요?
    `.trim()
  },

  facility_info: {
    restroom: `
화장실은 이 건물 일 층 정면 입구 오른쪽에 있습니다.
엘리베이터를 이용하시면 각 층마다 화장실이 있습니다.
    `.trim(),
    parking: `
주차장은 건물 뒤편 지하 일 층과 이 층에 있습니다.
방문객은 두 시간 무료 주차가 가능합니다.
    `.trim(),
    hours: `
운영 시간은 오전 아홉 시부터 오후 여섯 시까지입니다.
매주 월요일은 휴관일입니다.
    `.trim(),
    default: `
시설 안내를 도와드리겠습니다.
화장실, 주차, 운영 시간 중 어떤 것이 궁금하신가요?
    `.trim()
  },

  staff_call: {
    default: `
직원을 호출하겠습니다. 잠시만 기다려 주세요.
곧 직원이 도와드리러 오겠습니다.
    `.trim()
  },

  greeting: {
    default: `
안녕하세요. 추모 시설 안내 서비스입니다.
봉안함 위치 안내, 참배 예약, 기일 확인 등을 도와드릴 수 있습니다.
무엇을 도와드릴까요?
    `.trim(),
    farewell: `
이용해 주셔서 감사합니다.
편안한 시간 되세요.
    `.trim()
  },

  unknown: {
    default: `
죄송합니다. 말씀을 잘 듣지 못했습니다.
다시 한번 천천히 말씀해 주시겠어요?
봉안함 위치, 예약, 기일 확인, 시설 안내 중 원하시는 것을 말씀해 주세요.
    `.trim()
  }
};

// ─── 아동 친화 응답 템플릿 (AI Hub 011 기반) ─────────────────────────────────
const CHILD_RESPONSE_SCRIPTS = {
  location_query: {
    found: `
안녕하세요! {name}님이 계신 곳을 알려드릴게요.
{name}님은 {location}에 계세요.
엄마, 아빠랑 함께 이쪽으로 가시면 돼요!
    `.trim(),
    not_found: `
아, 죄송해요. 잘 못 찾겠어요.
어른분께 다시 여쭤봐 주실 수 있나요?
    `.trim(),
    ask_name: `
안녕! 누구를 찾고 있어요?
이름을 말해줄 수 있어요?
    `.trim()
  },
  greeting: {
    default: `
안녕하세요! 반가워요.
누구를 찾고 있나요? 도와드릴게요!
    `.trim()
  },
  staff_call: {
    default: `
알겠어요! 어른을 불러드릴게요.
잠깐만 기다려 주세요!
    `.trim()
  },
  unknown: {
    default: `
어? 잘 못 들었어요. 다시 한번 말해줄 수 있어요?
    `.trim()
  }
};

// ─── TTS 실행 함수 ────────────────────────────────────────────────────────────

function runTTS(text, outputPath, modelId = TTS_MODELS[0].id) {
  if (!fs.existsSync(OUTPUT_DIR)) fs.mkdirSync(OUTPUT_DIR, { recursive: true });

  const outFile = outputPath || path.join(OUTPUT_DIR, `response_${Date.now()}.mp3`);

  console.error(`[tts] 생성 중: ${modelId}`);
  console.error(`[tts] 텍스트: "${text.slice(0, 60)}..."`);

  // 아동 모드 voiceReq override 지원
  const voiceReq = global._ttsVoiceReqOverride || TTS_VOICE_REQUIREMENTS;

  const result = spawnSync(NODE_EXE, [
    GSK_SCRIPT, 'audio',
    text,
    '-m', modelId,
    '-r', voiceReq,
    '-o', outFile
  ], {
    encoding: 'utf-8',
    timeout: 120000,
    maxBuffer: 20 * 1024 * 1024,
    windowsHide: true,
    shell: false,
    env: CHILD_ENV
  });

  if (result.error) throw result.error;

  const out = (result.stdout || '').trim();
  const err = (result.stderr || '').trim();

  // 오류 확인
  if (result.status !== 0 && !fs.existsSync(outFile)) {
    throw new Error(`TTS 실패 (exit ${result.status}): ${err.slice(0, 300)}`);
  }

  // 파일 존재 확인
  if (!fs.existsSync(outFile)) {
    throw new Error(`출력 파일 없음: ${outFile}\nstderr: ${err.slice(0, 200)}`);
  }

  const stat = fs.statSync(outFile);
  return { path: outFile, size: stat.size, model: modelId };
}

// ─── 폴백 포함 TTS 실행 ───────────────────────────────────────────────────────

function runTTSWithFallback(text, outputPath, opts = {}) {
  // 아동 모드: 보이스 요구사항 전환
  const voiceReq = opts.childMode
    ? TTS_VOICE_REQUIREMENTS_CHILD
    : TTS_VOICE_REQUIREMENTS;

  for (const model of TTS_MODELS) {
    try {
      // runTTS 내부의 voiceReq를 opts로 주입하기 위해 임시 override
      const origReq = global._ttsVoiceReqOverride;
      global._ttsVoiceReqOverride = voiceReq;
      const result = runTTS(text, outputPath, model.id);
      global._ttsVoiceReqOverride = origReq;
      console.error(`[tts] ✅ 성공: ${model.label} ${opts.childMode ? '(아동모드)' : ''} (${(result.size/1024).toFixed(1)} KB)`);
      return result;
    } catch (err) {
      console.error(`[tts] ❌ ${model.label} 실패: ${err.message.slice(0, 100)}`);
    }
  }
  throw new Error('모든 TTS 모델 실패');
}

// ─── 템플릿 렌더링 ────────────────────────────────────────────────────────────

function renderTemplate(template, vars = {}) {
  return template.replace(/\{(\w+)\}/g, (_, key) => vars[key] || `[${key}]`);
}

function getResponseText(intent, subKey = 'default', vars = {}, opts = {}) {
  // 아동 모드: 아동 친화 템플릿 우선, 없으면 기본 템플릿
  const scripts = opts.childMode
    ? (CHILD_RESPONSE_SCRIPTS[intent] || RESPONSE_SCRIPTS[intent] || RESPONSE_SCRIPTS.unknown)
    : (RESPONSE_SCRIPTS[intent] || RESPONSE_SCRIPTS.unknown);
  const template = scripts[subKey] || scripts.default || scripts[Object.keys(scripts)[0]];
  return renderTemplate(template, vars);
}

// ─── 내장 테스트 ──────────────────────────────────────────────────────────────

async function runTests() {
  console.log('\n🧪 TTS 응답 생성 테스트');
  console.log('='.repeat(50));

  const testCases = [
    {
      label: '위치 안내 (이름+위치 있음)',
      intent: 'location_query', subKey: 'found',
      vars: { name: '홍길동', location: '2관 3층 B-47호' },
      outFile: path.join(OUTPUT_DIR, 'test_location.mp3')
    },
    {
      label: '기일 안내',
      intent: 'anniversary', subKey: 'found',
      vars: { name: '김영희', date: '음력 7월 15일', dday: '23' },
      outFile: path.join(OUTPUT_DIR, 'test_anniversary.mp3')
    },
    {
      label: '인사 / 초기 안내',
      intent: 'greeting', subKey: 'default',
      vars: {},
      outFile: path.join(OUTPUT_DIR, 'test_greeting.mp3')
    }
  ];

  let passed = 0, failed = 0;

  for (const tc of testCases) {
    const text = getResponseText(tc.intent, tc.subKey, tc.vars);
    console.log(`\n📌 [${tc.label}]`);
    console.log(`   텍스트: "${text.split('\n')[0]}..."`);

    try {
      const result = runTTSWithFallback(text, tc.outFile);
      console.log(`   ✅ 생성 완료: ${result.path} (${(result.size/1024).toFixed(1)} KB)`);
      passed++;
    } catch (err) {
      console.log(`   ❌ 실패: ${err.message}`);
      failed++;
    }
  }

  console.log('\n' + '='.repeat(50));
  console.log(`\n📊 결과: ${passed}/${testCases.length} 통과\n`);
  if (passed > 0) {
    console.log(`🎵 생성된 파일 위치: ${OUTPUT_DIR}\`\n`);
  }
}

// ─── CLI 진입점 ───────────────────────────────────────────────────────────────

function main() {
  const args = process.argv.slice(2);

  if (args.includes('--help') || args.includes('-h')) {
    console.log(`
고령층 특화 TTS 응답 생성기
============================
사용법:
  node tts-response.js --intent <의도> [옵션]
  node tts-response.js --text "직접 텍스트" --output ./out.mp3
  node tts-response.js --test

의도 목록:
  location_query   위치 안내
  reservation      예약 안내
  anniversary      기일 안내
  facility_info    시설 안내
  staff_call       직원 호출
  greeting         인사

옵션:
  --intent <의도>      의도 지정
  --sub <서브키>        템플릿 서브키 (found/not_found/ask_name/default 등)
  --name <이름>         고인 성함
  --location <위치>     봉안함 위치
  --date <날짜>         기일 날짜
  --dday <숫자>         기일까지 남은 일수
  --time <시간>         예약 시간
  --text <텍스트>       직접 텍스트 입력 (--intent 대신)
  --output <파일>       출력 파일 경로
  --model <모델ID>      TTS 모델 직접 지정
  --test               내장 테스트 실행
`);
    process.exit(0);
  }

  if (args.includes('--test')) return runTests();

  // 인수 파싱
  const get = (flag) => {
    const i = args.indexOf(flag);
    return i !== -1 ? args[i + 1] : null;
  };

  const intentArg  = get('--intent');
  const subKey     = get('--sub') || 'default';
  const directText = get('--text');
  const outputFile = get('--output') || path.join(OUTPUT_DIR, `response_${Date.now()}.mp3`);
  const modelArg   = get('--model');

  const vars = {
    name:     get('--name')     || '',
    location: get('--location') || '',
    date:     get('--date')     || '',
    dday:     get('--dday')     || '',
    time:     get('--time')     || ''
  };

  if (!intentArg && !directText) {
    console.error('오류: --intent <의도> 또는 --text <텍스트> 필요');
    console.error('       node tts-response.js --help');
    process.exit(1);
  }

  const text = directText || getResponseText(intentArg, subKey, vars);

  console.error('\n========== TTS 응답 생성 ==========');
  console.error(`📋 의도: ${intentArg || '직접입력'} / 서브키: ${subKey}`);
  console.error(`📝 텍스트:\n${text}\n`);

  try {
    const result = modelArg
      ? runTTS(text, outputFile, modelArg)
      : runTTSWithFallback(text, outputFile);

    console.error(`✅ 생성 완료!`);
    console.error(`📁 파일: ${result.path}`);
    console.error(`📦 크기: ${(result.size / 1024).toFixed(1)} KB`);
    console.error(`🤖 모델: ${result.model}`);
    console.error('====================================\n');

    console.log(JSON.stringify({
      success: true,
      intent: intentArg,
      text,
      audio_path: result.path,
      audio_size_kb: Math.round(result.size / 1024),
      model: result.model,
      timestamp: new Date().toISOString()
    }, null, 2));

  } catch (err) {
    console.error(`❌ TTS 실패: ${err.message}`);
    process.exit(1);
  }
}

if (require.main === module) main();

module.exports = {
  runTTSWithFallback, getResponseText, renderTemplate,
  isChildSpeech,
  RESPONSE_SCRIPTS, CHILD_RESPONSE_SCRIPTS,
  TTS_VOICE_REQUIREMENTS, TTS_VOICE_REQUIREMENTS_CHILD
};
