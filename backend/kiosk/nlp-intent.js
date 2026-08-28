#!/usr/bin/env node
/**
 * nlp-intent.js
 * 봉안당 키오스크 발화 의도 분류기 (NLP Intent Classifier)
 *
 * [지원 의도]
 *  1. location_query  — 봉안함/위패 위치
 *  2. reservation     — 참배·제사 예약
 *  3. anniversary     — 기일·제삿날
 *  4. facility_info   — 시설 안내
 *  5. staff_call      — 직원 호출
 *  6. greeting        — 인사
 *  7. unknown
 *
 * [동작]
 *  1차: 우선순위 규칙 + 키워드 (오프라인)
 *  2차: 신뢰도 낮을 때 OpenAI 재분류 (OPENAI_API_KEY)
 */

const { spawnSync } = require('child_process');
const readline = require('readline');
const fs = require('fs');
const path = require('path');
const https = require('https');
const os = require('os');

const INTENTS = {
  location_query: {
    label: '위치 문의',
    emoji: '📍',
    description: '봉안함·위패·유골함 위치 안내 요청',
    response_template: '{name}님의 봉안함은 {location}에 있습니다.',
    keywords: [
      '어디', '어데', '워디', '어드메', '위치', '찾', '어느', '몇 동', '몇 호', '호수',
      '봉안함', '봉안당', '위패', '유골함', '안치', '납골', '자리', '있는교',
      '있어요', '있나요', '알려줘', '알려주세요', '모르겠', '찾아',
      '어따', '어느쪽', '몇층', '몇 층', '보러왔어', '뵈러왔어',
      '있능교', '있는교', '어디계셔', '어디 있어',
      '봉안됐', '봉안돼', '안치됐', '안치돼', '모신', '모셔진', '계신 곳',
      '어머니', '아버지', '할머니', '할아버지', '어무이', '아바이', '할매', '할배',
      '아들', '딸', '남편', '아내', '배우자',
      '뵈러', '보러', '찾고', '찾는데', '찾으러',
      '어디있', '어딨', '몇호',
      '어디 있어요', '어디예요', '어디에요', '어딨어요', '보고 싶어요', '보러 왔어요',
    ],
  },
  reservation: {
    label: '예약',
    emoji: '📅',
    description: '참배·제사·행사 예약 및 일정 관련',
    response_template: '예약을 도와드리겠습니다. 희망 날짜를 말씀해 주세요.',
    keywords: [
      '예약', '신청', '등록', '참배', '오고 싶', '언제 가', '가능한',
      '날짜 변경', '할게요', '하고 싶', '부탁',
      '추모식', '행사', '취소', '변경', '바꾸', '예약하고', '예약할',
    ],
  },
  anniversary: {
    label: '기일 문의',
    emoji: '🗓️',
    description: '기일·제삿날·49재 등 날짜 문의',
    response_template: '{name}님의 기일은 {date}입니다.',
    keywords: [
      '기일', '제삿날', '제사날', '49재', '사십구재', '천도재', '삼우제',
      '돌아가신 날', '몇 월', '몇 일', '기념일', '추기',
      '기일 확인', '기일확인', '제삿날 언제', '기일이 언제',
    ],
  },
  facility_info: {
    label: '시설 안내',
    emoji: '🏛️',
    description: '주차·화장실·운영시간·편의시설 안내',
    response_template: '시설 안내를 도와드리겠습니다.',
    keywords: [
      '화장실', '주차', '주차장', '식당', '카페', '편의점', '엘리베이터', '휠체어',
      '운영시간', '몇 시까지', '몇 시', '열어', '닫아', '쉬는', '휴일', '입구',
      '출구', '가는 길', '오는 길', '교통', '버스', '지하철', '안내데스크',
      '매점', '휴게실', '수유실', '자판기',
    ],
  },
  staff_call: {
    label: '직원 호출',
    emoji: '🙋',
    description: '직원·안내원 호출 요청',
    response_template: '직원을 호출하겠습니다. 잠시만 기다려 주세요.',
    keywords: [
      '직원', '안내원', '담당자', '관리자',
      '불러', '호출', '도움', '도와줘', '모르겠어', '힘들어',
      '여기요', '저기요', '급해', '긴급',
      '불러주세요', '도와주세요', '도움주세요', '못하겠어',
    ],
  },
  greeting: {
    label: '인사',
    emoji: '👋',
    description: '인사 및 대화 시작',
    response_template: '안녕하세요. 무엇을 도와드릴까요?',
    keywords: [
      '안녕', '안녕하세요', '반갑', '처음이에요', '고마워', '감사', '수고',
      '안녕하세여', '감사합니다', '고마워요', '수고하세요',
    ],
  },
};

const FACILITY_ENTITIES = [
  '화장실', '주차', '주차장', '엘리베이터', '식당', '카페', '편의점',
  '휠체어', '안내데스크', '매점', '휴게실', '수유실', '입구', '출구',
  '버스', '지하철', '운영시간', '자판기',
];

const MEMORIAL_LOCATION_ENTITIES = [
  '봉안함', '봉안당', '위패', '유골함', '납골', '안치', '모신', '계신 곳',
];

const CORE_KEYWORDS = {
  location_query: ['봉안함', '위패', '유골함', '봉안당', '납골', '안치'],
  reservation: ['예약', '신청', '참배 예약', '변경'],
  anniversary: ['기일', '제삿날', '제사날', '49재', '천도재', '삼우제'],
  facility_info: ['화장실', '주차', '주차장', '운영시간', '엘리베이터'],
  staff_call: ['직원', '호출', '불러', '여기요', '도와주세요'],
  greeting: ['안녕', '감사', '고마워', '수고'],
};

const WEAK_KEYWORDS = new Set(['어디', '있어요', '있나요', '알려줘', '찾']);

function normalizeText(text) {
  return String(text || '')
    .replace(/[~!?！？。，,·]/g, ' ')
    .replace(/\s+/g, ' ')
    .toLowerCase()
    .trim();
}

function applyPriorityRules(normalized) {
  if (/직원|호출|불러\s*주|여기요|저기요|도와\s*주|도움\s*필요/.test(normalized)
      && !/봉안|위패|유골|기일|제삿/.test(normalized)) {
    return {
      intent: 'staff_call',
      confidence: 0.92,
      matched_keywords: ['우선규칙:직원호출'],
      method: 'priority',
    };
  }

  const hasFacility = FACILITY_ENTITIES.some((e) => normalized.includes(e));
  const hasMemorialLoc = MEMORIAL_LOCATION_ENTITIES.some((e) => normalized.includes(e));
  if (hasFacility && !hasMemorialLoc) {
    return {
      intent: 'facility_info',
      confidence: 0.95,
      matched_keywords: ['우선규칙:시설'],
      method: 'priority',
    };
  }

  if (/기일|제삿날|제사날|49재|사십구재|천도재|삼우제|돌아가신\s*날/.test(normalized)) {
    if (/예약|신청|등록/.test(normalized) && !/기일|제삿날|49재/.test(normalized)) {
      return null;
    }
    return {
      intent: 'anniversary',
      confidence: 0.93,
      matched_keywords: ['우선규칙:기일'],
      method: 'priority',
    };
  }

  if (/예약|신청하|등록하|날짜\s*변경|예약\s*취소/.test(normalized)) {
    return {
      intent: 'reservation',
      confidence: 0.9,
      matched_keywords: ['우선규칙:예약'],
      method: 'priority',
    };
  }

  if (/^(안녕하세요?|안녕|반갑습니다|감사합니다|고마워요?|수고하세요)$/.test(normalized)) {
    return {
      intent: 'greeting',
      confidence: 0.98,
      matched_keywords: ['우선규칙:인사'],
      method: 'priority',
    };
  }

  if (hasMemorialLoc || /봉안|안치\s*위치|자리\s*찾|어디\s*모시/.test(normalized)) {
    return {
      intent: 'location_query',
      confidence: 0.9,
      matched_keywords: ['우선규칙:봉안위치'],
      method: 'priority',
    };
  }

  return null;
}

function classifyByKeyword(text) {
  const normalized = normalizeText(text);
  const priority = applyPriorityRules(normalized);
  if (priority) {
    return { ...priority, all_scores: { [priority.intent]: 10 } };
  }

  const scores = {};
  for (const [intentId, intent] of Object.entries(INTENTS)) {
    let score = 0;
    const matched = [];
    for (const kw of intent.keywords) {
      if (normalized.includes(kw)) {
        score += WEAK_KEYWORDS.has(kw) ? 0.5 : 1;
        matched.push(kw);
      }
    }
    for (const ck of (CORE_KEYWORDS[intentId] || [])) {
      if (normalized.includes(ck)) score += 2.5;
    }
    scores[intentId] = { score, matched };
  }

  if (FACILITY_ENTITIES.some((e) => normalized.includes(e))) {
    scores.facility_info.score += 3;
  }

  const sorted = Object.entries(scores).sort((a, b) => b[1].score - a[1].score);
  const [topId, topData] = sorted[0];
  const second = sorted[1]?.[1]?.score || 0;
  const totalScore = sorted.reduce((s, [, d]) => s + d.score, 0);

  if (topData.score === 0) {
    const contextPatterns = [
      /뭐\s*하러/, /왜\s*왔/, /어디\s*가/, /어디\s*있지/, /어디\s*갔/,
      /찾아\s*왔/, /보러\s*왔/, /뵈러\s*왔/, /찾아야/, /가야\s*해/,
    ];
    if (contextPatterns.some((p) => p.test(normalized))) {
      return {
        intent: 'location_query',
        confidence: 0.55,
        matched_keywords: ['맥락유추'],
        all_scores: Object.fromEntries(sorted.map(([id, d]) => [id, d.score])),
        method: 'context',
      };
    }
  }

  let confidence = 0;
  if (totalScore > 0 && topData.score > 0) {
    confidence = topData.score / totalScore;
    if (topData.score - second >= 2) confidence = Math.min(confidence + 0.15, 1);
    if (topData.score >= 3) confidence = Math.min(confidence * 1.15, 1);
  }

  return {
    intent: topData.score > 0 ? topId : 'unknown',
    confidence: Math.round(confidence * 100) / 100,
    matched_keywords: topData.matched,
    all_scores: Object.fromEntries(sorted.map(([id, d]) => [id, d.score])),
    method: 'keyword',
  };
}

function buildAIPrompt(text) {
  return `
봉안당(추모시설) 키오스크 방문객 발화입니다. 아래 의도 중 하나로 분류하고 JSON만 출력하세요.

의도:
- location_query: 봉안함·위패·유골함·고인 자리 위치
- reservation: 참배·제사·행사 예약/변경/취소
- anniversary: 기일·제삿날·49재 날짜 문의
- facility_info: 화장실·주차·운영시간·엘리베이터 등 시설
- staff_call: 직원 호출·도움 요청
- greeting: 인사·감사
- unknown: 해당 없음

규칙:
- "화장실/주차 + 어디" → facility_info (location_query 아님)
- "기일/제삿날" → anniversary
- "봉안함/위패 + 어디" → location_query

발화: "${String(text).replace(/"/g, "'")}"

형식: {"intent":"...","confidence":0.0,"reason":"..."}
`.trim();
}

function classifyByAI(text) {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) {
    return { intent: 'unknown', confidence: 0, reason: 'OPENAI_API_KEY 없음', method: 'ai_skipped' };
  }

  try {
    const tmpJs = path.join(os.tmpdir(), `kiosk-nlp-${Date.now()}.js`);
    const code = `
const https=require('https');
const body=JSON.stringify({
  model: process.env.KIOSK_NLP_MODEL||'gpt-4o-mini',
  temperature:0,
  response_format:{type:'json_object'},
  messages:[
    {role:'system',content:'봉안당 키오스크 의도 분류기. JSON만 응답.'},
    {role:'user',content:${JSON.stringify(buildAIPrompt(text))}}
  ]
});
const req=https.request({
  hostname:'api.openai.com',path:'/v1/chat/completions',method:'POST',
  headers:{'Content-Type':'application/json','Authorization':'Bearer '+process.env.OPENAI_API_KEY,'Content-Length':Buffer.byteLength(body)},
  timeout:12000
},res=>{let d='';res.on('data',c=>d+=c);res.on('end',()=>{try{const p=JSON.parse(d);const c=p.choices[0].message.content;const s=c.indexOf('{'),e=c.lastIndexOf('}');process.stdout.write(c.slice(s,e+1));}catch(e){process.exit(2)}})});
req.on('error',()=>process.exit(3));
req.write(body);req.end();
`;
    fs.writeFileSync(tmpJs, code, 'utf8');
    const r = spawnSync(process.execPath, [tmpJs], {
      encoding: 'utf-8',
      timeout: 15000,
      env: process.env,
      windowsHide: true,
    });
    try { fs.unlinkSync(tmpJs); } catch (_) {}
    if (r.status !== 0 || !r.stdout) {
      return { intent: 'unknown', confidence: 0, reason: 'AI 호출 실패', method: 'ai_failed' };
    }
    const parsed = JSON.parse(r.stdout.trim());
    return {
      intent: parsed.intent || 'unknown',
      confidence: Number(parsed.confidence) || 0.5,
      reason: parsed.reason || '',
      method: 'ai',
    };
  } catch (err) {
    return { intent: 'unknown', confidence: 0, reason: err.message, method: 'ai_failed' };
  }
}

function callOpenAIJson(prompt) {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) return Promise.resolve(null);

  return new Promise((resolve) => {
    const body = JSON.stringify({
      model: process.env.KIOSK_NLP_MODEL || 'gpt-4o-mini',
      temperature: 0,
      response_format: { type: 'json_object' },
      messages: [
        { role: 'system', content: '봉안당 키오스크 의도 분류기. JSON만 응답.' },
        { role: 'user', content: prompt },
      ],
    });
    const req = https.request({
      hostname: 'api.openai.com',
      path: '/v1/chat/completions',
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
        'Content-Length': Buffer.byteLength(body),
      },
      timeout: 12000,
    }, (res) => {
      let data = '';
      res.on('data', (c) => { data += c; });
      res.on('end', () => {
        try {
          const parsed = JSON.parse(data);
          const content = parsed.choices?.[0]?.message?.content || '';
          const start = content.indexOf('{');
          const end = content.lastIndexOf('}');
          if (start < 0) return resolve(null);
          resolve(JSON.parse(content.slice(start, end + 1)));
        } catch {
          resolve(null);
        }
      });
    });
    req.on('error', () => resolve(null));
    req.on('timeout', () => { req.destroy(); resolve(null); });
    req.write(body);
    req.end();
  });
}

const AI_FALLBACK_THRESHOLD = 0.45;

function withIntentInfo(result) {
  return {
    ...result,
    intent_info: INTENTS[result.intent] || {
      label: '알 수 없음',
      emoji: '❓',
      response_template: '다시 말씀해 주시겠어요?',
    },
  };
}

function classify(text, opts = {}) {
  const kwResult = classifyByKeyword(text);

  if (kwResult.confidence >= AI_FALLBACK_THRESHOLD || opts.noAI || kwResult.method === 'priority') {
    return withIntentInfo(kwResult);
  }

  if (opts.verbose) console.error('[nlp] 신뢰도 낮음, AI 재분류 중...');
  const aiResult = classifyByAI(text);
  const final = (aiResult.confidence > kwResult.confidence && aiResult.intent !== 'unknown')
    ? aiResult
    : kwResult;

  return withIntentInfo({
    ...final,
    keyword_result: kwResult,
    ai_result: aiResult,
  });
}

async function classifyAsync(text, opts = {}) {
  const kwResult = classifyByKeyword(text);
  if (kwResult.confidence >= AI_FALLBACK_THRESHOLD || opts.noAI || kwResult.method === 'priority') {
    return withIntentInfo(kwResult);
  }

  const parsed = await callOpenAIJson(buildAIPrompt(text));
  if (parsed?.intent) {
    const aiResult = {
      intent: parsed.intent,
      confidence: Number(parsed.confidence) || 0.5,
      reason: parsed.reason || '',
      method: 'ai',
    };
    const final = aiResult.confidence > kwResult.confidence ? aiResult : kwResult;
    return withIntentInfo({
      ...final,
      keyword_result: kwResult,
      ai_result: aiResult,
    });
  }
  return classify(text, { ...opts, noAI: true });
}

const TEST_CASES = [
  { text: '어무이 봉안함이 어데 있는교?', expected: 'location_query' },
  { text: '아버지 유골함 위치 알려주세요', expected: 'location_query' },
  { text: '위패가 어디 있어요?', expected: 'location_query' },
  { text: '할머니 자리 찾아주세요', expected: 'location_query' },
  { text: '홍길동 봉안함 위치', expected: 'location_query' },
  { text: '박상철 봉안함 알려줘', expected: 'location_query' },
  { text: '할매 어디 모셨능교', expected: 'location_query' },
  { text: '다음 주 참배 예약하고 싶어요', expected: 'reservation' },
  { text: '제사 신청하려고 왔어요', expected: 'reservation' },
  { text: '방문 날짜 변경 가능한가요?', expected: 'reservation' },
  { text: '어머니 기일이 언제예요?', expected: 'anniversary' },
  { text: '49재 날짜 확인하고 싶어요', expected: 'anniversary' },
  { text: '제삿날이 몇 월 몇 일인지', expected: 'anniversary' },
  { text: '아버지 기일 확인', expected: 'anniversary' },
  { text: '화장실이 어디 있어요?', expected: 'facility_info' },
  { text: '주차는 어디에 하면 되나요', expected: 'facility_info' },
  { text: '몇 시까지 운영해요?', expected: 'facility_info' },
  { text: '엘리베이터 어디예요', expected: 'facility_info' },
  { text: '화장실 어디', expected: 'facility_info' },
  { text: '직원 좀 불러주세요', expected: 'staff_call' },
  { text: '여기요, 도움이 필요해요', expected: 'staff_call' },
  { text: '도와주세요', expected: 'staff_call' },
  { text: '안녕하세요', expected: 'greeting' },
  { text: '감사합니다 수고하세요', expected: 'greeting' },
];

function runTests() {
  console.log('\nNLP 의도 분류 단위 테스트');
  console.log('='.repeat(55));
  let passed = 0;
  let failed = 0;

  for (const tc of TEST_CASES) {
    const result = classify(tc.text, { noAI: true });
    const ok = result.intent === tc.expected;
    if (ok) passed += 1; else failed += 1;
    const icon = ok ? 'OK' : 'FAIL';
    const conf = Math.round(result.confidence * 100);
    console.log(`\n[${icon}] "${tc.text}"`);
    console.log(`   예상: ${tc.expected} / 결과: ${result.intent} (${conf}%) [${result.method}]`);
    if (!ok) console.log(`   매칭: [${result.matched_keywords?.join(', ')}]`);
  }

  console.log('\n' + '='.repeat(55));
  console.log(`결과: ${passed}/${TEST_CASES.length} 통과 (${failed} 실패)\n`);
  if (failed > 0) process.exit(1);
}

function runInteractive() {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  console.log('\n의도 분류기 — 대화형 모드 (종료: Ctrl+C)\n');
  const ask = () => {
    rl.question('발화 > ', (text) => {
      if (!text.trim()) return ask();
      const result = classify(text.trim(), { verbose: true, noAI: !process.env.OPENAI_API_KEY });
      printResult(result, text);
      ask();
    });
  };
  ask();
}

function printResult(result, inputText) {
  const info = result.intent_info || {};
  const conf = Math.round(result.confidence * 100);
  console.error('\n========== 의도 분류 결과 ==========');
  console.error(`입력: "${inputText}"`);
  console.error(`${info.emoji || '?'} 의도: ${info.label || result.intent} (${result.intent})`);
  console.error(`신뢰도: ${conf}%`);
  console.error(`방법: ${result.method}`);
  if (result.matched_keywords?.length) {
    console.error(`매칭: [${result.matched_keywords.join(', ')}]`);
  }
  if (result.reason) console.error(`이유: ${result.reason}`);
  console.error(`응답안: ${info.response_template || '다시 말씀해 주시겠어요?'}`);
  console.error('=====================================\n');
}

function main() {
  const args = process.argv.slice(2);
  if (args.includes('--help') || args.includes('-h')) {
    console.log(`
봉안당 키오스크 NLP 의도 분류기
  node nlp-intent.js "발화"
  node nlp-intent.js --test
  node nlp-intent.js --interactive
  node nlp-intent.js --no-ai "발화"
`);
    process.exit(0);
  }
  if (args.includes('--test')) return runTests();
  if (args.includes('--interactive')) return runInteractive();

  const noAI = args.includes('--no-ai');
  const verbose = args.includes('--verbose');
  const textArg = args.find((a) => !a.startsWith('--'));
  if (!textArg) {
    console.error('사용법: node nlp-intent.js "발화 텍스트"');
    process.exit(1);
  }
  const result = classify(textArg, { noAI, verbose });
  printResult(result, textArg);
  console.log(JSON.stringify({
    input: textArg,
    intent: result.intent,
    intent_label: result.intent_info?.label,
    confidence: result.confidence,
    method: result.method,
    matched_keywords: result.matched_keywords,
    response_template: result.intent_info?.response_template,
    timestamp: new Date().toISOString(),
  }, null, 2));
}

if (require.main === module) main();

module.exports = {
  classify,
  classifyAsync,
  classifyByKeyword,
  classifyByAI,
  INTENTS,
  applyPriorityRules,
};
