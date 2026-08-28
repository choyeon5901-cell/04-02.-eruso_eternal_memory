#!/usr/bin/env node
/**
 * alarm-curator.js
 * ─────────────────────────────────────────────────────────────────
 * [4단계] 관제 서버 알람 + 유족 맞춤 추모 콘텐츠 자동 큐레이션
 *
 * ┌─────────────────────────────────────────────────────────────┐
 * │  입력: pipeline result (STT → 방언교정 → NLP → DB 조회 결과) │
 * │                                                             │
 * │  출력 A — 관제 대시보드 알람                                  │
 * │    · severity: INFO / WARNING / CRITICAL                    │
 * │    · 6개 세그먼트 분류 (segment_id 1~6)                      │
 * │    · WebSocket emit  → 관제실 스크린 실시간 표시              │
 * │    · REST POST       → 알람 이력 DB 적재                     │
 * │                                                             │
 * │  출력 B — 유족 맞춤 추모 콘텐츠 큐레이션                      │
 * │    · 방문 목적(intent) × 고인 프로필 → 큐레이션 패키지        │
 * │    · 추모 카드 / 헌화 가이드 / 추모 음악 / 영상 생성 프롬프트  │
 * └─────────────────────────────────────────────────────────────┘
 *
 * 사용법:
 *   node alarm-curator.js --result ./result_pipeline.json
 *   node alarm-curator.js --test
 *   require('./alarm-curator').process(pipelineResult)
 */

'use strict';

const fs   = require('fs');
const path = require('path');
const http = require('http');
const https = require('https');

// ═══════════════════════════════════════════════════════════════
// 설정
// ═══════════════════════════════════════════════════════════════
const CONFIG = {
  // 관제 서버 (WebSocket + REST)
  dashboard: {
    wsUrl:   process.env.DASHBOARD_WS_URL   || 'ws://localhost:4001',
    restUrl: process.env.DASHBOARD_REST_URL || 'http://localhost:4001',
    secret:  process.env.DASHBOARD_SECRET   || 'kiosk-alarm-secret',
  },
  // 알람 이력 저장 경로 (관제 서버 미연결 시 로컬 JSON 적재)
  alarmLog: path.join(__dirname, 'alarm-log.jsonl'),
  // 큐레이션 출력 경로
  curationDir: path.join(__dirname, 'curation-output'),
};

// ═══════════════════════════════════════════════════════════════
// 6개 핵심 세그먼트 정의
// ═══════════════════════════════════════════════════════════════
/**
 * 파이프라인 출력을 6개 세그먼트로 매핑
 *
 * SEG-1  방문자 식별    — 이름 확인 / 신원 불명 여부
 * SEG-2  위치 안내 요청 — 봉안함/위패 위치 문의
 * SEG-3  기일/일정 문의 — 기일·제삿날·예약 관련
 * SEG-4  시설/긴급 지원 — 시설 안내·직원 호출·긴급 상황
 * SEG-5  이상 징후      — 혼돈 발화·반복 오류·아동 동반
 * SEG-6  컨텐츠 요청    — 추모관 열람·추모 콘텐츠 생성
 */
const SEGMENT_MAP = {
  location_query:  { seg: 2, label: '위치 안내 요청',  severity: 'INFO'     },
  anniversary:     { seg: 3, label: '기일/일정 문의',   severity: 'INFO'     },
  reservation:     { seg: 3, label: '참배 예약',        severity: 'INFO'     },
  facility_info:   { seg: 4, label: '시설 안내',        severity: 'INFO'     },
  staff_call:      { seg: 4, label: '직원 호출',        severity: 'WARNING'  },
  greeting:        { seg: 1, label: '방문자 인사',      severity: 'INFO'     },
  unknown:         { seg: 5, label: '이상 징후/미분류', severity: 'WARNING'  },
  child_speech:    { seg: 5, label: '아동 발화 감지',   severity: 'INFO'     },
  memorial_view:   { seg: 6, label: '추모관 열람',      severity: 'INFO'     },
  content_request: { seg: 6, label: '추모 콘텐츠 요청', severity: 'INFO'     },
};

// ═══════════════════════════════════════════════════════════════
// A. 알람 생성
// ═══════════════════════════════════════════════════════════════
function buildAlarm(pipelineResult) {
  const ts      = new Date().toISOString();
  const stt     = pipelineResult.steps?.stt  || {};
  const nlp     = pipelineResult.steps?.nlp  || {};
  const db      = pipelineResult.steps?.db   || {};
  const uniqueId = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

  const intent  = nlp.intent  || 'unknown';
  //const conf    = nlp.confidence ?? 0;
  const conf = Number(
    nlp.confidence ??
    stt.confidence ??
    stt.conf ??
    0
  );
  const subKey  = db.subKey   || '';
  const vars    = db.vars     || {};

  // 세그먼트 결정
  let segInfo = SEGMENT_MAP[intent] || SEGMENT_MAP.unknown;

  // 이상 징후 승격 조건
  let severity = segInfo.severity;
  if (conf < 0.35)                         severity = 'WARNING';   // 신뢰도 낮음
  if (intent === 'unknown' && conf < 0.2)  severity = 'CRITICAL';  // 완전 미분류
  if (intent === 'staff_call')             severity = 'WARNING';
  if (subKey === 'not_found' && vars.name) severity = 'WARNING';   // DB 미검색

  // 이상 징후 상세 메시지
  const anomalyFlags = [];
  if (conf < 0.35)     anomalyFlags.push(`낮은 인식 신뢰도 (${Math.round(conf*100)}%)`);
  if (subKey === 'not_found') anomalyFlags.push(`DB 미검색: "${vars.name || '?'}"`);
  if (pipelineResult._childMode) anomalyFlags.push('아동 발화 감지');

  const alarm = {
    alarm_id:   `ALM-${uniqueId}`,
    timestamp:  ts,
    source:     'kiosk-pipeline',

    // ── 세그먼트 & 심각도
    segment_id:    segInfo.seg,
    segment_label: segInfo.label,
    severity,                           // INFO | WARNING | CRITICAL

    // ── 발화 요약
    transcript: {
      raw:       stt.raw_text       || '',
      corrected: stt.corrected_text || '',
      confidence: conf,
    },

    // ── 의도 분류
    intent: {
      code:       intent,
      label:      nlp.intent_info?.label || intent,
      confidence: conf,
    },

    // ── DB 조회 결과
    db_result: {
      found:    db.raw?.found ?? false,
      sub_key:  subKey,
      name:     vars.name     || null,
      location: vars.location || null,
      date:     vars.date     || null,
    },

    // ── 이상 플래그
    anomaly_flags: anomalyFlags,

    // ── 대시보드 표시용 요약 (단일 라인)
    summary: buildSummaryLine({ intent, subKey, vars, conf, anomalyFlags }),
  };

  return alarm;
}

function buildSummaryLine({ intent, subKey, vars, conf, anomalyFlags }) {
  const pct = Math.round(conf * 100);
  const name = vars.name ? `「${vars.name}」` : '';
  const loc  = vars.location ? ` → ${vars.location}` : '';

  const base = {
    location_query: subKey === 'found'
      ? `📍 위치 문의${name}${loc}`
      : subKey === 'not_found'
        ? `⚠️ 위치 문의${name} — DB 미검색`
        : `📍 위치 문의 (성함 확인 중)`,
    anniversary: subKey === 'found'
      ? `📅 기일 문의${name} → ${vars.date || '?'}`
      : `📅 기일 문의${name}`,
    reservation:   `📋 참배 예약${name}`,
    facility_info: `🏢 시설 안내 요청`,
    staff_call:    `🚨 직원 호출 요청`,
    greeting:      `👋 방문자 인사`,
    unknown:       `❓ 미분류 발화 (신뢰도 ${pct}%)`,
  }[intent] || `❓ 알 수 없는 의도 (${intent})`;

  const flags = anomalyFlags.length ? ` [${anomalyFlags.join(', ')}]` : '';
  return base + flags;
}

function buildDirections(vars = {}) {
  const floor = vars.floor || '?';
  const room = vars.room || '?';

  const floorText = String(floor).includes('층') ? String(floor) : `${floor}층`;
  const roomText = String(room).includes('구역') || String(room).includes('동')
    ? String(room)
    : `${room}구역`;

  return `엘리베이터 탑승 → ${floorText} → ${roomText} 표지판`;
}

// ═══════════════════════════════════════════════════════════════
// B. 추모 콘텐츠 큐레이션 패키지 생성
// ═══════════════════════════════════════════════════════════════
function buildCuration(pipelineResult, alarm) {
  const nlp   = pipelineResult.steps?.nlp || {};
  const db    = pipelineResult.steps?.db  || {};
  const vars  = db.vars || {};
  const intent = nlp.intent || 'unknown';

  const name     = vars.name     || null;
  const location = vars.location || null;
  const date     = vars.date     || null;
  const roomId   = db.raw?.results?.[0]?.memorial_room_id || null;

  const uniqueId = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

  const pkg = {
    curation_id: `CUR-${uniqueId}`,
    timestamp:   alarm.timestamp,
    visitor_name: name,
    intent,
    items: [],
    actions: [],
  };

  // ── 큐레이션 아이템 빌드 ──────────────────────────────────────

  // 1) 방문 안내 카드 (항상 포함)
  pkg.items.push({
    type: 'info_card',
    priority: 1,
    title: '방문 안내',
    content: name
      ? `${name}님 봉안함${location ? ` (${location})` : ''}으로 안내드립니다.`
      : '안내데스크에서 성함을 확인해 주세요.',
    display: 'kiosk_screen',
  });

  // 2) 봉안함 위치 카드 (location_query + found)
  if (intent === 'location_query' && location) {
    pkg.items.push({
      type: 'location_card',
      priority: 1,
      title: `${name || '고인'}님 봉안함 위치`,
      location,
      directions: buildDirections(vars),
      display: 'kiosk_screen',
    });
  }

  // 3) 기일 D-day 알림 카드
  if ((intent === 'anniversary' || intent === 'location_query') && date) {
    pkg.items.push({
      type: 'anniversary_card',
      priority: 2,
      title: `${name || '고인'}님 기일 안내`,
      date,
      dday: vars.dday ?? null,
      message: vars.dday != null
        ? (Number(vars.dday) === 0 ? '오늘이 기일입니다.' :
           Number(vars.dday) > 0  ? `기일까지 ${vars.dday}일 남았습니다.` :
                                     `기일로부터 ${Math.abs(vars.dday)}일 지났습니다.`)
        : null,
      display: 'dashboard_and_kiosk',
    });
  }

  // 4) 온라인 추모관 바로가기
  if (roomId) {
    pkg.items.push({
      type: 'memorial_link',
      priority: 2,
      title: `${name || '고인'}님 온라인 추모관`,
      url: `/memorial/${roomId}/public`,
      actions_available: ['헌화', '방명록 작성', '추모 사진 보기'],
      display: 'kiosk_screen',
    });
  }

  // 5) 추모 콘텐츠 생성 프롬프트 (AI 큐레이션)
  if (name) {
    pkg.items.push({
      type: 'ai_content_prompt',
      priority: 3,
      title: '맞춤 추모 콘텐츠',
      prompts: {
        memorial_card: `${name}님을 추모하는 따뜻한 헌화 카드를 만들어 주세요. 방문일: ${new Date().toLocaleDateString('ko-KR')}.`,
        music_mood:    `${name}님 추모에 어울리는 잔잔하고 위로가 되는 음악을 추천해 주세요.`,
        video_prompt:  `${name}님의 봉안당 방문 추모 영상 생성용 프롬프트: 따뜻한 조명, 국화꽃, 잔잔한 배경음악`,
      },
      memorial_room_id: roomId,
      display: 'background_generation',
    });
  }

  // 6) 직원 호출 액션 (staff_call / WARNING 이상)
  if (intent === 'staff_call' || alarm.severity === 'WARNING') {
    pkg.actions.push({
      action_type: 'staff_dispatch',
      priority: 'HIGH',
      message: `키오스크 앞 방문객 지원 요청 — ${alarm.summary}`,
      channel: ['dashboard_alert', 'staff_app_push'],
    });
  }

  // 7) 이상 징후 플래그 → 관제 자동 로깅
  if (alarm.anomaly_flags.length > 0) {
    pkg.actions.push({
      action_type: 'anomaly_log',
      priority: 'NORMAL',
      flags: alarm.anomaly_flags,
      transcript: alarm.transcript.corrected || alarm.transcript.raw,
    });
  }

  return pkg;
}

// ═══════════════════════════════════════════════════════════════
// C. 대시보드 전송 (WebSocket / REST / 로컬 폴백)
// ═══════════════════════════════════════════════════════════════
function sendToDashboard(alarm, curation) {
  const payload = JSON.stringify({ alarm, curation }, null, 0);

  const line = JSON.stringify({ alarm, curation }) + '\n';
  try {
    fs.appendFileSync(CONFIG.alarmLog, line, 'utf8');
  } catch (e) { /* silent */ }

  return new Promise((resolve) => {
    const url  = new URL('/api/kiosk-alarm', CONFIG.dashboard.restUrl);
    const client = url.protocol === 'https:' ? https : http;
    const body = Buffer.from(payload, 'utf8');

    const req = client.request({
      hostname: url.hostname,
      port: url.port || (url.protocol === 'https:' ? 443 : 80),
      path: url.pathname,
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Content-Length': body.length,
        'X-Kiosk-Secret': CONFIG.dashboard.secret,
      },
      timeout: 3000,
    }, (res) => {
      resolve({ sent: true, status: res.statusCode, channel: 'rest' });
    });

    req.on('error',   () => resolve({ sent: false, channel: 'local_log_only' }));
    req.on('timeout', () => { req.destroy(); resolve({ sent: false, channel: 'local_log_only' }); });
    req.write(body);
    req.end();
  });
}

// ═══════════════════════════════════════════════════════════════
// D. 큐레이션 패키지 파일 저장
// ═══════════════════════════════════════════════════════════════
function saveCuration(curation) {
  if (!fs.existsSync(CONFIG.curationDir)) {
    fs.mkdirSync(CONFIG.curationDir, { recursive: true });
  }
  const fname = `${curation.curation_id}.json`;
  const fpath = path.join(CONFIG.curationDir, fname);
  fs.writeFileSync(fpath, JSON.stringify(curation, null, 2), 'utf8');
  return fpath;
}

// ═══════════════════════════════════════════════════════════════
// 메인 처리 함수 (pipeline.js 4단계 진입점)
// ═══════════════════════════════════════════════════════════════
// async function process(pipelineResult) {
async function processPipelineResult(pipelineResult) {
  const t0 = Date.now();

  // 1) 알람 생성
  const alarm = buildAlarm(pipelineResult);

  // 2) 큐레이션 패키지 생성
  const curation = buildCuration(pipelineResult, alarm);

  // 3) 파일 저장
  const curationPath = saveCuration(curation);

  // 4) 대시보드 전송
  const sendResult = await sendToDashboard(alarm, curation);

  const elapsed = Date.now() - t0;

  return {
    success:        true,
    elapsed_ms:     elapsed,
    alarm,
    curation,
    curation_path:  curationPath,
    dashboard_sent: sendResult,
  };
}

// ═══════════════════════════════════════════════════════════════
// CLI / 테스트
// ═══════════════════════════════════════════════════════════════
if (require.main === module) {
  //const args = process.argv.slice(2);
  const args = global.process.argv.slice(2);

  // --test 모드
  if (args.includes('--test')) {
    const mockResult = {
      success: true,
      steps: {
        stt: {
          success: true,
          raw_text: '어무이 봉안함이 어데 있는교',
          corrected_text: '어머니 봉안함이 어디 있나요',
          confidence: 0.82,
          models_tried: ['whisper-server'],
        },
        nlp: {
          success: true,
          intent: 'location_query',
          confidence: 0.91,
          intent_info: { emoji: '📍', label: '위치 문의' },
        },
        db: {
          intent:  'location_query',
          subKey:  'found',
          vars: {
            name: '홍길동',
            location: '2관 3층 A-301호',
            floor: '3층',
            room: 'A동',
          },
          raw: {
            found: true,
            results: [{ name: '홍길동', full_location: '2관 3층 A-301호', memorial_room_id: 1 }],
          },
        },
      },
    };

    //process(mockResult).then(r => {
      //console.log(JSON.stringify(r, null, 2));
    //});
    processPipelineResult(mockResult).then(r => {
      console.log(JSON.stringify(r, null, 2));
    });
    return;
  }

  // --result <file> 모드
  const ri = args.indexOf('--result');
  if (ri >= 0) {
    const fpath = args[ri + 1];
    if (!fpath || !fs.existsSync(fpath)) {
      //console.error('파일 없음:', fpath); process.exit(1);
      console.error('파일 없음:', fpath);
      global.process.exit(1);
    }
    const pipelineResult = JSON.parse(fs.readFileSync(fpath, 'utf8'));
    //process(pipelineResult).then(r => console.log(JSON.stringify(r, null, 2)));
    processPipelineResult(pipelineResult).then(r => console.log(JSON.stringify(r, null, 2)));
    return;
  }

  // stdin 모드
  let buf = '';
  require('readline').createInterface({ input: global.process.stdin })
    .on('line', l => buf += l)
    .on('close', () => {
      try {
        const pipelineResult = JSON.parse(buf);
        //process(pipelineResult).then(r => console.log(JSON.stringify(r, null, 2)));
        processPipelineResult(pipelineResult).then(r => console.log(JSON.stringify(r, null, 2)));
      //} catch (e) {
        //console.error('JSON 파싱 오류:', e.message);
        //process.exit(1);
        //if (!fpath || !fs.existsSync(fpath)) {
          //console.error('파일 없음:', fpath);
          //global.process.exit(1);
        //}
      } catch (e) {
        console.error('JSON 파싱 오류:', e.message);
        global.process.exit(1);
      }
    });
}

//module.exports = { process, buildAlarm, buildCuration, SEGMENT_MAP, CONFIG };
module.exports = {
  processPipelineResult,
  process: processPipelineResult,
  buildAlarm,
  buildCuration,
  SEGMENT_MAP,
  CONFIG,
};
