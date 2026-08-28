/**
 * 한글 공공·비즈니스 문서 타이포 / 줄바꿈 / 검수 모듈
 *
 * 근거 요약:
 * - 행정안전부 행정업무운영 편람·공공문서 관행 (줄간격·어절 줄바꿈·끝. 표시)
 * - 한글 타이포그래피: 자간 소폭 축소, 어절 단위 줄바꿈, 금칙(禁則)
 * - 웹: docs/00. 메뉴얼/# 줄간격 공통 가이드.md 제2장
 *   line-height 1.5~1.6, letter-spacing -0.025~-0.05em, 문단 1~1.5em
 */

/* ── 1. 표준 수치 ── */
export const KO_TYPO = {
  /** 본문 자간 */
  bodyLetterSpacing: "-0.025em",
  /** 제목/헤드라인 자간 */
  titleLetterSpacing: "-0.04em",
  /** 본문 줄간격 (웹 1.5~1.6) */
  bodyLineHeight: 1.55,
  /** 제목 줄간격 */
  titleLineHeight: 1.3,
  /** 부고·카드 등 좁은 폭 본문 한 줄 권장 글자 수 */
  memorialMaxChars: 14,
  /** 일반 문서 본문 한 줄 권장(화면) */
  docMaxChars: 22,
};

/** React/inline style 토큰 */
export const koBodyStyle = {
  letterSpacing: KO_TYPO.bodyLetterSpacing,
  lineHeight: KO_TYPO.bodyLineHeight,
  wordBreak: "keep-all",
  overflowWrap: "break-word",
};

export const koTitleStyle = {
  letterSpacing: KO_TYPO.titleLetterSpacing,
  lineHeight: KO_TYPO.titleLineHeight,
  wordBreak: "keep-all",
  overflowWrap: "break-word",
  fontWeight: 800,
};

/* ── 2. 금칙(禁則) ── */
/** 행두 금칙 — 줄 맨 앞에 오면 안 됨 */
export const KINSOKU_LINE_START = new Set([
  ")", "）", "]", "】", "}", "｝", "〉", "》", "」", "』",
  ".", "。", "·", "・", ",", "，", "、",
  "?", "？", "!", "！", ":", "：", ";", "；",
  "%", "‰", "℃", "°",
  "”", "’", "\"", "'",
]);

/** 행미 금칙 — 줄 맨 끝에 오면 안 됨 */
export const KINSOKU_LINE_END = new Set([
  "(", "（", "[", "【", "{", "｛", "〈", "《", "「", "『",
  "“", "‘", "₩", "$", "€", "¥", "£",
]);

export function isKinsokuLineStart(ch) {
  return !!ch && KINSOKU_LINE_START.has(ch);
}

export function isKinsokuLineEnd(ch) {
  return !!ch && KINSOKU_LINE_END.has(ch);
}

/* ── 3. 줄바꿈 ── */
function compactKorean(text) {
  return String(text || "").replace(/\s+/g, "");
}

function breakScoreAfter(ch, nextCh) {
  if (!ch) return 0;
  if (/\s/.test(ch)) return 100;
  if (/[,，、]/.test(ch)) return 95;
  if (/[.。!！?？]/.test(ch)) return 90;
  if (/[;；:：]/.test(ch)) return 85;
  if (ch === "며") return 80;
  if (/[고와과및]/.test(ch)) return 70;
  // 어절 경계: 공백이 없으면 조사 뒤를 약한 후보로
  if (/[을를은는의에로]/.test(ch) && nextCh && /[가-힣A-Za-z]/.test(nextCh)) return 35;
  return 0;
}

function wrapByEojeol(clause, maxLen) {
  const src = String(clause || "").replace(/\s+/g, " ").trim();
  if (!src) return [];
  if (src.length <= maxLen) return [src];

  // 1차: 공백(어절) 단위로 묶기
  const tokens = src.split(/(\s+)/).filter((t) => t.length);
  const lines = [];
  let cur = "";

  const pushCur = () => {
    const t = cur.trim();
    if (t) lines.push(t);
    cur = "";
  };

  for (let ti = 0; ti < tokens.length; ti += 1) {
    const tok = tokens[ti];
    if (/^\s+$/.test(tok)) {
      if (cur) cur += " ";
      continue;
    }
    const next = cur ? `${cur} ${tok}` : tok;
    if (next.length <= maxLen) {
      cur = next;
      continue;
    }
    if (cur) pushCur();
    if (tok.length <= maxLen) {
      cur = tok;
      continue;
    }
    // 어절이 maxLen보다 길면 문자 단위(점수 기반)로 분할
    lines.push(...wrapLongToken(tok, maxLen));
    cur = "";
  }
  pushCur();
  return applyKinsoku(lines);
}

function wrapLongToken(token, maxLen) {
  const src = String(token);
  const lines = [];
  let i = 0;
  while (i < src.length) {
    const hardEnd = Math.min(i + maxLen, src.length);
    if (hardEnd >= src.length) {
      lines.push(src.slice(i));
      break;
    }
    let best = -1;
    let bestScore = -1;
    for (let j = i; j < hardEnd; j += 1) {
      const score = breakScoreAfter(src[j], src[j + 1]);
      if (score > 0 && j + 1 - i >= Math.min(4, maxLen - 2) && score >= bestScore) {
        bestScore = score;
        best = j + 1;
      }
    }
    const cut = best > i ? best : hardEnd;
    lines.push(src.slice(i, cut));
    i = cut;
  }
  return lines;
}

/**
 * 금칙 보정: 행두 금칙은 이전 줄 끝으로, 행미 금칙은 다음 줄 앞으로
 */
export function applyKinsoku(lines) {
  const out = lines.map((l) => String(l || "").trim()).filter(Boolean);
  if (out.length <= 1) return out;

  for (let pass = 0; pass < 3; pass += 1) {
    let changed = false;
    for (let i = 1; i < out.length; i += 1) {
      // 행두 금칙
      while (out[i] && isKinsokuLineStart(out[i][0])) {
        out[i - 1] += out[i][0];
        out[i] = out[i].slice(1).trimStart();
        changed = true;
        if (!out[i]) break;
      }
      // 행미 금칙
      while (out[i - 1] && isKinsokuLineEnd(out[i - 1][out[i - 1].length - 1])) {
        const ch = out[i - 1][out[i - 1].length - 1];
        out[i - 1] = out[i - 1].slice(0, -1).trimEnd();
        out[i] = ch + out[i];
        changed = true;
      }
    }
    // 빈 줄 제거
    for (let i = out.length - 1; i >= 0; i -= 1) {
      if (!out[i]) out.splice(i, 1);
    }
    if (!changed) break;
  }
  return out.filter(Boolean);
}

/** 자주 쓰는 부고 혜량 문구 프리셋 */
const LINE_PRESETS = new Map([
  [
    compactKorean("일일이 한분한분 연락드리지 못함에 널리 혜량해 주시길 바랍니다."),
    ["일일이 한분한분", "연락드리지못함에", "널리 혜량해", "주시기 바랍니다."],
  ],
  [
    compactKorean("일일이 한분한분 연락드리지못함에 널리 혜량해 주시기 바랍니다."),
    ["일일이 한분한분", "연락드리지못함에", "널리 혜량해", "주시기 바랍니다."],
  ],
]);

/**
 * 표준 줄바꿈
 * @param {string} text
 * @param {{ maxLen?: number, respectNewlines?: boolean }} opts
 */
export function breakKoreanLines(text, opts = {}) {
  const maxLen = opts.maxLen ?? KO_TYPO.docMaxChars;
  const respectNewlines = opts.respectNewlines !== false;
  const raw = String(text || "").trim();
  if (!raw) return [];

  const preset = LINE_PRESETS.get(compactKorean(raw));
  if (preset) return applyKinsoku(preset);

  const paragraphs = raw
    .split(/\n+/)
    .map((p) => p.trim())
    .filter(Boolean);

  if (respectNewlines && paragraphs.length >= 2) {
    return applyKinsoku(paragraphs.flatMap((p) => wrapByEojeol(p, maxLen)));
  }

  const single = (paragraphs[0] || raw).replace(/\s+/g, " ").trim();
  return applyKinsoku(wrapByEojeol(single, maxLen));
}

/** 부고/추모 카드용 (좁은 폭) */
export function breakKoreanMemorialLines(text, { maxLen = KO_TYPO.memorialMaxChars } = {}) {
  return breakKoreanLines(text, { maxLen, respectNewlines: true });
}

/* ── 4. 끝. 표시 (공식 문서) ── */
/**
 * 본문 끝에 표준 「끝.」 부여
 * - 이미 끝. 있으면 유지
 * - 마지막 글자 뒤 공백 2칸 + 끝.
 */
export function ensureOfficialEndMark(text) {
  let t = String(text || "").trimEnd();
  if (!t) return t;
  if (/끝\.\s*$/.test(t)) return t.replace(/\s*끝\.\s*$/, "  끝.");
  // 표 아래 단독 표기 등은 호출측에서 처리
  return `${t}  끝.`;
}

export function hasOfficialEndMark(text) {
  return /끝\.\s*$/.test(String(text || "").trim());
}

/* ── 5. 검수 모듈 ── */
/**
 * @typedef {{ code: string, severity: 'error'|'warn'|'info', message: string, hint?: string }} KoAuditIssue
 */

/**
 * 문서/화면 문구 검수
 * @param {string} text
 * @param {{ requireEndMark?: boolean, maxLen?: number, checkTypographyHints?: boolean }} options
 * @returns {{ ok: boolean, issues: KoAuditIssue[], normalizedLines: string[] }}
 */
export function auditKoreanDocument(text, options = {}) {
  const {
    requireEndMark = false,
    maxLen = KO_TYPO.docMaxChars,
    checkTypographyHints = true,
  } = options;

  const issues = [];
  const raw = String(text || "");
  const normalizedLines = breakKoreanLines(raw, { maxLen });

  // 금칙: 정규화 전 수동 줄바꿈 기준 검사
  const manualLines = raw.split(/\n/).map((l) => l.trimEnd());
  manualLines.forEach((line, idx) => {
    if (!line) return;
    const first = line[0];
    const last = line[line.length - 1];
    if (isKinsokuLineStart(first)) {
      issues.push({
        code: "KINSOKU_LINE_START",
        severity: "warn",
        message: `${idx + 1}행 맨 앞에 올 수 없는 부호「${first}」가 있습니다.`,
        hint: "행두 금칙: 닫는 괄호·마침표·쉼표·?! 등은 줄 앞으로 오지 않게 하세요.",
      });
    }
    if (isKinsokuLineEnd(last)) {
      issues.push({
        code: "KINSOKU_LINE_END",
        severity: "warn",
        message: `${idx + 1}행 맨 끝에 올 수 없는 부호「${last}」가 있습니다.`,
        hint: "행미 금칙: 여는 괄호·따옴표·통화기호는 줄 끝에 두지 마세요.",
      });
    }
  });

  // 어절 중간 강제 개행 흔적(하이픈 등) — 정보성
  if (/\w-\n\w/.test(raw)) {
    issues.push({
      code: "WORD_SPLIT",
      severity: "warn",
      message: "단어 중간에서 줄이 나뉜 흔적이 있습니다.",
      hint: "어절 단위 줄바꿈(word-break: keep-all)을 권장합니다.",
    });
  }

  if (requireEndMark && !hasOfficialEndMark(raw)) {
    issues.push({
      code: "MISSING_END_MARK",
      severity: "error",
      message: "공식 문서 본문 끝에 「끝.」 표기가 없습니다.",
      hint: "마지막 글자에서 2칸 띄운 뒤 「끝.」을 표기하세요. (예: ~ 함.  끝.)",
    });
  }

  if (checkTypographyHints && raw.length > 80 && !/\n/.test(raw)) {
    issues.push({
      code: "LONG_SINGLE_LINE",
      severity: "info",
      message: "긴 문장이 한 줄로만 되어 있습니다. 화면에서는 자동 줄바꿈이 적용됩니다.",
      hint: "필요하면 Enter로 어절 단위 줄바꿈을 직접 지정할 수 있습니다.",
    });
  }

  // 정규화 결과와 원문이 크게 다르면 info
  const joined = normalizedLines.join("\n");
  if (normalizedLines.length >= 2 && compactKorean(raw) === compactKorean(joined)) {
    // ok — structural only
  }

  const ok = !issues.some((i) => i.severity === "error");
  return { ok, issues, normalizedLines };
}

/**
 * 검수 후 화면 표시용으로 정규화된 텍스트(줄바꿈 포함) 반환
 */
export function normalizeKoreanDocumentText(text, options = {}) {
  const { normalizedLines } = auditKoreanDocument(text, options);
  return normalizedLines.join("\n");
}
