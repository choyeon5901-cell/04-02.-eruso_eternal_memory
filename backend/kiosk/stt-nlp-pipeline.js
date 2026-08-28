#!/usr/bin/env node
/**
 * stt-nlp-pipeline.js
 * STT → NLP 통합 파이프라인
 *
 * 어르신이 말하면 → 텍스트로 변환 → 의도 분류 → 응답 생성
 *
 * 사용법:
 *   node stt-nlp-pipeline.js <음성파일>
 *   node stt-nlp-pipeline.js <음성파일> --output result.json
 */

const { classify } = require('./nlp-intent');
const { execFileSync } = require('child_process');
const fs   = require('fs');
const path = require('path');

const NODE_EXE   = 'C:\\Users\\user\\AppData\\Roaming\\Genspark Claw\\bin\\node.exe';
const GSK_SCRIPT = 'C:\\Users\\user\\AppData\\Roaming\\Genspark Claw\\bundled-resources\\openclaw\\node_modules\\@genspark\\cli\\dist\\index.js';
const CHILD_ENV  = {
  ...process.env,
  GENCLAW_ELECTRON_BIN: process.env.GENCLAW_ELECTRON_BIN
    || 'C:\\Program Files\\Genspark Claw\\Genspark Claw.exe'
};

const ELDERLY_PROMPT = '고령자 음성. 경상도·전라도 방언 포함 가능. 봉안당 추모시설 도메인. 어눌한 발음.';

function runSTT(audioFile) {
  const { spawnSync } = require('child_process');
  const result = spawnSync(NODE_EXE, [
    GSK_SCRIPT, 'transcribe',
    '-i', audioFile,
    '-m', 'elevenlabs_scribe_v2',
    '--prompt', ELDERLY_PROMPT
  ], { encoding: 'utf-8', timeout: 180000, maxBuffer: 10*1024*1024, env: CHILD_ENV });

  const out = (result.stdout || '').trim();
  const s = out.indexOf('{'), e = out.lastIndexOf('}');
  if (s === -1) throw new Error('STT 실패: ' + (result.stderr || '').slice(0, 200));

  const json = JSON.parse(out.slice(s, e + 1));
  const dataKey = Object.keys(json.data || {})[0];
  const seg = json.data?.[dataKey]?.segments || '';
  return seg.split('\n')
    .map(l => { const m = l.match(/^[\d.]+-[\d.]+:\s*(.+)$/); return m ? m[1] : ''; })
    .filter(Boolean).join(' ');
}

function main() {
  const args = process.argv.slice(2);
  const audioFile = args.find(a => !a.startsWith('--'));
  const outputFile = args.includes('--output') ? args[args.indexOf('--output') + 1] : null;

  if (!audioFile) {
    console.error('사용법: node stt-nlp-pipeline.js <음성파일>');
    process.exit(1);
  }

  console.error('\n🎙️  [1단계] STT 음성인식 중...');
  const text = runSTT(audioFile);
  console.error(`✅ 인식 완료: "${text}"`);

  console.error('\n🧠 [2단계] NLP 의도 분류 중...');
  const nlp = classify(text, { verbose: true });
  const info = nlp.intent_info;
  console.error(`✅ 분류 완료: ${info.emoji} ${info.label} (${Math.round(nlp.confidence*100)}%)`);

  const result = {
    success: true,
    timestamp: new Date().toISOString(),
    audio_input: audioFile,
    // STT 결과
    stt: { text, model: 'elevenlabs_scribe_v2' },
    // NLP 결과
    nlp: {
      intent:       nlp.intent,
      intent_label: info.label,
      emoji:        info.emoji,
      confidence:   nlp.confidence,
      matched_keywords: nlp.matched_keywords,
      method:       nlp.method
    },
    // 시스템 응답
    response: {
      template:  info.response_template,
      message:   info.response_template
    }
  };

  console.error('\n========== 최종 결과 ==========');
  console.error(`🗣️  발화:   "${text}"`);
  console.error(`${info.emoji} 의도:   ${info.label} (${nlp.intent})`);
  console.error(`📊 신뢰도: ${Math.round(nlp.confidence*100)}%`);
  console.error(`💬 응답:   ${info.response_template}`);
  console.error('================================\n');

  if (outputFile) {
    fs.writeFileSync(outputFile, JSON.stringify(result, null, 2), 'utf-8');
    console.error(`📁 저장: ${outputFile}`);
  }
  console.log(JSON.stringify(result, null, 2));
}

main();
