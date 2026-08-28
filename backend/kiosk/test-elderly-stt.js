#!/usr/bin/env node
/**
 * test-elderly-stt.js
 * 고령층 STT 파이프라인 단위 테스트
 * (실제 음성 파일 없이 후처리 로직만 검증)
 * 
 * 사용법: node test-elderly-stt.js
 */

const fs = require('fs');
const path = require('path');

const DIALECT_MAP_PATH = path.join(__dirname, 'dialect-map.json');

// ─── 테스트 대상 함수 (elderly-stt.js에서 복사) ──────────────────────────────

function loadDialectMap() {
  return JSON.parse(fs.readFileSync(DIALECT_MAP_PATH, 'utf-8'));
}

function postProcess(rawText, dialectMap, options = {}) {
  if (!rawText || !dialectMap) return rawText;
  let text = rawText;
  const corrections = [];

  const phonetic = dialectMap.phonetic_corrections || {};
  for (const [dialect, standard] of Object.entries(phonetic)) {
    if (text.includes(dialect)) {
      corrections.push({ type: '방언교정', from: dialect, to: standard });
      text = text.replace(new RegExp(dialect, 'g'), standard);
    }
  }

  const mishearings = dialectMap.common_mishearings || {};
  for (const [wrong, correct] of Object.entries(mishearings)) {
    if (text.includes(wrong)) {
      corrections.push({ type: '오인식교정', from: wrong, to: correct });
      text = text.replace(new RegExp(wrong, 'g'), correct);
    }
  }

  if (options.removeFiller) {
    const fillers = dialectMap.filler_words || [];
    for (const filler of fillers) {
      const clean = filler.replace(/~/g, '').trim();
      text = text.replace(new RegExp(clean, 'g'), '').trim();
    }
    text = text.replace(/\s+/g, ' ').trim();
  }

  return { text, corrections };
}

function evaluateConfidence(text) {
  if (!text || text.length < 2) return 0.1;
  let score = 1.0;
  const koreanChars = (text.match(/[\uAC00-\uD7AF]/g) || []).length;
  const totalChars = text.replace(/\s/g, '').length;
  const koreanRatio = totalChars > 0 ? koreanChars / totalChars : 0;
  if (koreanRatio < 0.3) score -= 0.3;
  if (text.length < 5) score -= 0.3;
  if (/(.)\1{4,}/.test(text)) score -= 0.3;
  const domainWords = ['봉안', '추모', '위패', '기일', '참배', '고인', '유골', '납골'];
  if (domainWords.some(w => text.includes(w))) score += 0.1;
  return Math.max(0, Math.min(1, score));
}

// ─── 테스트 케이스 ───────────────────────────────────────────────────────────

const TEST_CASES = [
  {
    name: '경상도 방언 - 기본',
    input: '어무이, 아바이 봉안함이 어데 있는교?',
    expected_contains: ['어머니', '아버지', '어디'],
    description: '어무이→어머니, 아바이→아버지, 어데→어디 교정'
  },
  {
    name: '경상도 방언 - 위치 문의',
    input: '할매 뫼신 자리가 인자 어데있심더',
    expected_contains: ['할머니', '이제'],
    description: '할매→할머니, 인자→이제 교정'
  },
  {
    name: '전라도 방언 - 위패 문의',
    input: '아재, 워디 가믄 위패 볼 수 있당가요?',
    expected_contains: ['아저씨', '어디'],
    description: '아재→아저씨, 워디→어디 교정'
  },
  {
    name: '도메인 용어 오인식',
    input: '고인을 납골당에 모시러 왔어요',
    expected_contains: ['봉안'],
    description: '납골 → 봉안 표준화'
  },
  {
    name: '간투사 포함 발화',
    input: '음~ 저기 그~ 봉안당이 어디 있는지 알고 싶어요',
    options: { removeFiller: true },
    expected_not_contains: ['음~', '그~'],
    description: '간투사 제거'
  },
  {
    name: '신뢰도: 도메인 키워드 포함',
    input: '봉안함 위치가 어떻게 되나요?',
    expected_confidence_min: 0.9,
    description: '도메인 키워드 있으면 신뢰도 높음'
  },
  {
    name: '신뢰도: 매우 짧은 텍스트',
    input: '응',
    expected_confidence_max: 0.8,
    description: '짧은 텍스트는 신뢰도 낮음'
  }
];

// ─── 테스트 실행 ─────────────────────────────────────────────────────────────

function runTests() {
  const dialectMap = loadDialectMap();
  let passed = 0;
  let failed = 0;
  const results = [];

  console.log('\n🧪 고령층 STT 후처리 단위 테스트\n' + '='.repeat(50));

  for (const tc of TEST_CASES) {
    const options = tc.options || {};
    const postResult = postProcess(tc.input, dialectMap, options);
    const text = postResult?.text || tc.input;
    const confidence = evaluateConfidence(text);

    let ok = true;
    const errors = [];

    if (tc.expected_contains) {
      for (const expected of tc.expected_contains) {
        if (!text.includes(expected)) {
          ok = false;
          errors.push(`'${expected}' 없음 (결과: "${text}")`);
        }
      }
    }

    if (tc.expected_not_contains) {
      for (const notExpected of tc.expected_not_contains) {
        if (text.includes(notExpected)) {
          ok = false;
          errors.push(`'${notExpected}' 여전히 존재 (결과: "${text}")`);
        }
      }
    }

    if (tc.expected_confidence_min !== undefined) {
      if (confidence < tc.expected_confidence_min) {
        ok = false;
        errors.push(`신뢰도 ${confidence.toFixed(2)} < ${tc.expected_confidence_min}`);
      }
    }

    if (tc.expected_confidence_max !== undefined) {
      if (confidence > tc.expected_confidence_max) {
        ok = false;
        errors.push(`신뢰도 ${confidence.toFixed(2)} > ${tc.expected_confidence_max}`);
      }
    }

    const status = ok ? '✅ PASS' : '❌ FAIL';
    if (ok) passed++; else failed++;

    console.log(`\n${status} [${tc.name}]`);
    console.log(`   설명: ${tc.description}`);
    console.log(`   입력: "${tc.input}"`);
    console.log(`   결과: "${text}"`);
    console.log(`   신뢰도: ${Math.round(confidence * 100)}%`);
    if (postResult?.corrections?.length > 0) {
      console.log(`   교정: ${postResult.corrections.map(c => `${c.from}→${c.to}`).join(', ')}`);
    }
    if (errors.length > 0) {
      console.log(`   오류: ${errors.join('; ')}`);
    }

    results.push({ ...tc, ok, errors, output: text, confidence });
  }

  console.log('\n' + '='.repeat(50));
  console.log(`\n📊 결과: ${passed}/${TEST_CASES.length} 통과 (${failed} 실패)\n`);

  if (failed > 0) {
    process.exit(1);
  }
}

runTests();
