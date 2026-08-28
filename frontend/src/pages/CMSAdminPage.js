import React, { useState, useEffect, useCallback, useMemo, useRef } from "react";
import {
  Article,
  Bug,
  CalendarBlank,
  ChartBar,
  ChatCircle,
  CheckCircle,
  CreditCard,
  CurrencyCircleDollar,
  Lightbulb,
  LockKey,
  Palette,
  Robot,
  Smiley,
  SmileyMeh,
  SmileySad,
  Users,
  XCircle,
  Bell,
  Wallet,
  ClipboardText,
  LinkSimple,
} from "@phosphor-icons/react";
import { getCurrentUser } from "../auth";
import API, { freshGet } from "../api";
import SystemSecondaryGate from "../components/SystemSecondaryGate";
import {
  AdminPage,
  AdminSection,
  AdminButton,
  AdminDashPeriodBar,
  AdminStatGrid,
  AdminStatTile,
  AdminStatChips,
  AdminDataTable,
  AdminSortableTh,
  AdminBadge,
  AdminEmptyState,
  AdminIconLabel,
  AdminHelpTip,
  VisitUrlPanel,
  rangeForAdminPreset,
  AdminExcelDownload,
  AdminDetailModalShell,
} from "../components/admin";
import { useTableSort } from "../hooks/useTableSort";
import useAdminPeriodSearch from "../hooks/useAdminPeriodSearch";
import { openInNewTab } from "../utils/safeWindowOpen";
import DashboardTab from "../components/admin/DashboardTab";

/** API 에러 detail 을 사람이 읽을 수 있는 문자열로 */
function apiErr(e, fallback = "요청 실패") {
  const d = e?.response?.data?.detail;
  if (typeof d === "string") return d;
  if (Array.isArray(d)) {
    return d.map((x) => (typeof x === "string" ? x : x?.msg || JSON.stringify(x))).join(", ");
  }
  if (d && typeof d === "object") {
    return d.message || d.msg || JSON.stringify(d);
  }
  return e?.message || fallback;
}

const SYSTEM_MENUS = [
  { id: "deposits", title: "입금 확인", Icon: Wallet },
  { id: "decrypt", title: "PII 복호화", Icon: LockKey },
  { id: "members", title: "회원 및 권한", Icon: Users },
  { id: "billing", title: "요금제·정산", Icon: CurrencyCircleDollar },
];

const SECTION_META = {
  dashboard:   { title: "대시보드", sub: "운영 요약" },
  stats:       { title: "통계 및 로그", sub: "기간별 검색 · 앱 가입 · 추모관 · 커뮤니티" },
  "page-visits": { title: "접속 URL 통계", sub: "추모_홈페이지 · 추모서비스_사용자 · 추모서비스_공개추모관 URL별 접속" },
  community:   { title: "커뮤니티 의견", sub: "추모서비스·홈페이지 의견 통합 접수 · 검토 · 반영" },
  "community-user": { title: "커뮤니티 의견", sub: "추모서비스·홈페이지 의견 통합 접수 · 검토 · 반영" },
  "community-homepage": { title: "커뮤니티 의견", sub: "추모서비스·홈페이지 의견 통합 접수 · 검토 · 반영" },
  system:      { title: "시스템 관리", sub: "입금 확인 · PII 복호화 · 회원 권한 · 요금제 정산" },
};

const COMMUNITY_SORT_COLUMNS = [
  { key: "id", sortType: "number" },
  { key: "board" },
  { key: "category" },
  { key: "title" },
  { key: "author_name" },
  { key: "ai_analyzed_at", sortType: "date" },
  { key: "ai_priority" },
  { key: "ai_sentiment" },
  { key: "status" },
  { key: "expected_at", sortType: "date" },
  { key: "upvotes", sortType: "number" },
  { key: "created_at", sortType: "date" },
  { key: "actions", sortable: false },
];

function communityBoardLabel(board) {
  const code = String(board || "").toLowerCase();
  if (code === "user") return "추모서비스";
  if (code === "homepage") return "홈페이지";
  return code || "-";
}

function communityAuthorName(item) {
  if (item?.author_label) return item.author_label;
  const text = String(item?.author_name || item || "").trim();
  if (item?.is_member) {
    if (!text || text.startsWith("aes256gcm:")) return "(회)";
    return `${text}(회)`;
  }
  if (!text || text.startsWith("aes256gcm:")) return "익명";
  if (typeof item === "object") return `${text}(익명)`;
  return text;
}

const USER_LIST_SORT_COLUMNS = [
  { key: "id", sortType: "number" },
  { key: "login_id" },
  { key: "name" },
  { key: "email" },
  { key: "phone" },
  { key: "room_count", sortType: "number" },
  { key: "is_paid", sortType: "boolean" },
  { key: "plan_code" },
  { key: "role" },
  { key: "created_at", sortType: "date" },
  { key: "change", sortable: false },
];

const DEPOSIT_SORT_COLUMNS = [
  { key: "order_id" },
  {
    key: "user",
    sortValue: (o) => `${o.user_id || ""} ${o.login_id || ""} ${o.user_name || ""}`,
  },
  { key: "product_code" },
  { key: "amount_krw", sortType: "number" },
  { key: "status" },
  { key: "created_at", sortType: "date" },
  { key: "actions", sortable: false },
];

const TX_SORT_COLUMNS = [
  { key: "id", sortType: "number" },
  { key: "type" },
  { key: "amount", sortType: "number" },
  { key: "balance_after", sortType: "number" },
  { key: "memo" },
  { key: "created_at", sortType: "date" },
];

const PLAN_DETAIL_SORT_COLUMNS = [
  { key: "plan_code" },
  { key: "count", sortType: "number" },
  { key: "price_krw", sortType: "number" },
  { key: "subtotal", sortType: "number" },
];

const POINT_DETAIL_SORT_COLUMNS = [
  { key: "product_code" },
  { key: "count", sortType: "number" },
  { key: "subtotal", sortType: "number" },
];

const PLAN_BREAKDOWN_SORT_COLUMNS = [
  { key: "plan_name" },
  { key: "plan_code" },
  { key: "is_paid", sortType: "boolean" },
  { key: "count", sortType: "number" },
];

const DAILY_SIGNUP_SORT_COLUMNS = [
  { key: "date", sortType: "date" },
  { key: "count", sortType: "number" },
];

/* ── CSS var 스타일 객체 (v0.2) ───────────────────────────────── */
const S = {
  page: {
    padding: "24px 32px", height: "100%", minHeight: 0, overflow: "hidden",
    display: "flex", flexDirection: "column",
    background: "var(--eruso-cream-50, #FAF8F5)",
    fontFamily: "'Noto Sans KR', sans-serif",
    boxSizing: "border-box",
  },
  header:    { marginBottom: 20 },
  title: {
    fontSize: 22, fontWeight: 900, color: "var(--eruso-ink-900, #1F2937)",
    margin: "0 0 4px", lineHeight: 1.35, letterSpacing: "-0.02em", wordBreak: "keep-all",
  },
  sub: {
    fontSize: 13, color: "var(--eruso-ink-500, #6B7280)", margin: 0,
    lineHeight: 1.5, wordBreak: "keep-all",
  },
  tabBar: {
    display: "flex", gap: 4, marginBottom: 12,
    borderBottom: "2px solid var(--eruso-border, #E9E5DE)", paddingBottom: 0,
    flexWrap: "wrap",
  },
  tab: (active) => ({
    padding: "7px 14px", border: "none", background: "none",
    fontSize: 13, fontWeight: active ? 700 : 500,
    color: active ? "var(--eruso-navy-900, #1F3556)" : "var(--eruso-ink-400, #9CA3AF)",
    cursor: "pointer",
    borderBottom: active
      ? "2px solid var(--eruso-navy-900, #1F3556)"
      : "2px solid transparent",
    marginBottom: -2, transition: "all 0.15s",
  }),
  scroll:   { flex: 1, overflowY: "auto", paddingRight: 4, WebkitOverflowScrolling: "touch" },
  card: {
    background: "transparent",
    borderRadius: 0,
    padding: "16px 0",
    marginBottom: 8,
    borderWidth: 0,
    borderStyle: "solid",
    borderColor: "transparent",
    borderBottomWidth: 1,
    borderBottomColor: "rgba(31,53,86,0.08)",
    boxShadow: "none",
  },
  cardTitle: {
    fontSize: 16, fontWeight: 800, color: "var(--eruso-ink-900, #1F2937)",
    margin: "0 0 6px", lineHeight: 1.35, letterSpacing: "-0.01em",
    wordBreak: "keep-all",
  },
  cardDesc:  {
    fontSize: 13, color: "var(--eruso-ink-500, #6B7280)",
    margin: "0 0 12px", lineHeight: 1.5, wordBreak: "keep-all",
  },
  statsGrid: {
    display: "grid",
    gridTemplateColumns: "repeat(4, minmax(0, 1fr))",
    gap: 14,
    marginBottom: 20,
  },
  statCard: (color) => ({
    background: "rgba(255,255,255,0.55)",
    borderRadius: 2,
    padding: "14px 12px",
    boxShadow: "none",
    borderWidth: 1,
    borderStyle: "solid",
    borderColor: "rgba(31,53,86,0.08)",
    borderTopWidth: 3,
    borderTopColor: color,
    minWidth: 0,
    textAlign: "center",
  }),
  statNum:   { fontSize: 26, fontWeight: 900, color: "var(--eruso-ink-900, #1F2937)", margin: "0 0 4px", wordBreak: "break-word" },
  statLabel: { fontSize: 12, color: "var(--eruso-ink-500, #6B7280)", wordBreak: "keep-all" },
  wipBadge: {
    display: "inline-block", padding: "3px 8px", borderRadius: 2,
    background: "rgba(199,166,91,0.12)", color: "var(--eruso-gold-700, #9E7C2B)",
    fontSize: 11, fontWeight: 700,
    border: "1px solid rgba(199,166,91,0.3)", marginLeft: 8,
  },
  tableWrap: { overflowX: "auto", WebkitOverflowScrolling: "touch" },
  table:     { width: "100%", minWidth: 720 },
  th: {
    /* 시각 스타일은 .admin-data-table 공통 CSS 사용 */
  },
  td: {
    /* 시각 스타일은 .admin-data-table 공통 CSS 사용 */
  },
  badge: (color, bg) => ({
    display: "inline-flex", alignItems: "center", justifyContent: "center",
    padding: "2px 8px", borderRadius: 2,
    fontSize: 11, fontWeight: 700, color, background: bg,
    whiteSpace: "nowrap", lineHeight: 1.3,
  }),
  searchRow: { display: "flex", gap: 8, marginBottom: 16, alignItems: "stretch", flexWrap: "wrap" },
  input: {
    padding: "0 14px", borderRadius: 2, height: 40, boxSizing: "border-box",
    borderWidth: 1.5, borderStyle: "solid", borderColor: "var(--eruso-border, #E9E5DE)",
    fontSize: 13, outline: "none", flex: 1, minWidth: 140, maxWidth: "100%",
    background: "var(--eruso-surface, #FFFFFF)",
    color: "var(--eruso-ink-900, #1F2937)", lineHeight: 1.4,
  },
  pgRow: { display: "flex", justifyContent: "center", gap: 6, marginTop: 16 },
  pgBtn: (active) => ({
    padding: "6px 12px", borderRadius: 2, border: "1.5px solid",
    borderColor: active ? "var(--eruso-navy-900, #1F3556)" : "var(--eruso-border, #E9E5DE)",
    background: active ? "var(--eruso-navy-900, #1F3556)" : "var(--eruso-surface, #FFFFFF)",
    color: active ? "var(--eruso-cream-50, #FAF8F5)" : "var(--eruso-ink-600, #4B5563)",
    fontSize: 13, fontWeight: active ? 700 : 500, cursor: "pointer",
  }),
  chartWrap: { display: "flex", alignItems: "flex-end", gap: 6, height: 120, marginTop: 8 },
  bar: (pct, color) => ({
    flex: 1, height: `${Math.max(pct * 100, 4)}%`,
    background: color, borderRadius: "4px 4px 0 0", position: "relative",
  }),
  label: {
    display: "block", fontSize: 12, fontWeight: 700,
    color: "var(--eruso-ink-600,#4B5563)", marginBottom: 6,
  },
  textarea: {
    width: "100%", boxSizing: "border-box",
    padding: "10px 14px", borderRadius: 2,
    border: "1.5px solid var(--eruso-border,#E9E5DE)",
    fontSize: 13, fontFamily: "ui-monospace, monospace",
    background: "var(--eruso-surface,#FFFFFF)",
    color: "var(--eruso-ink-900,#1F2937)", resize: "vertical",
  },
  primaryBtn: {
    padding: "0 16px", borderRadius: 2, border: "none", height: 40, boxSizing: "border-box",
    background: "var(--eruso-navy-900,#1F3556)", color: "var(--eruso-cream-50,#FAF8F5)",
    fontSize: 13, fontWeight: 700, cursor: "pointer", whiteSpace: "nowrap",
    display: "inline-flex", alignItems: "center", justifyContent: "center",
  },
  ghostBtn: {
    padding: "0 14px", borderRadius: 2, height: 40, boxSizing: "border-box",
    borderWidth: 1.5, borderStyle: "solid", borderColor: "var(--eruso-border,#E9E5DE)",
    background: "var(--eruso-surface,#FFFFFF)",
    color: "var(--eruso-ink-500,#6B7280)", fontSize: 13, cursor: "pointer",
    whiteSpace: "nowrap",
    display: "inline-flex", alignItems: "center", justifyContent: "center",
  },
  resultBox: {
    padding: "12px 14px", borderRadius: 2, marginBottom: 8,
    background: "var(--eruso-cream-50,#FAF8F5)",
    border: "1px solid var(--eruso-border,#E9E5DE)",
  },
  modalOverlay: {
    position: "fixed", inset: 0, background: "rgba(15,23,42,0.45)",
    display: "flex", alignItems: "center", justifyContent: "center",
    zIndex: 1000, padding: 20,
  },
  modalCard: {
    width: "min(720px, 100%)", maxHeight: "80vh", overflowY: "auto",
    background: "rgba(255,255,255,0.96)", borderRadius: 2, padding: "22px 26px",
    boxShadow: "0 12px 40px rgba(31,53,86,0.2)",
    border: "1px solid rgba(31,53,86,0.08)",
  },
};

/* ── 상태 메타 (v0.2 CSS var 기반) ───────────────────────────── */
const STATUS_META = {
  pending:   { label: "신청",   color: "var(--eruso-ink-500,#6B7280)",  bg: "var(--eruso-cream-100,#F3EFE8)" },
  reviewing: { label: "검토중", color: "var(--eruso-gold-700,#9E7C2B)", bg: "rgba(199,166,91,0.12)" },
  accepted:  { label: "접수",   color: "var(--eruso-navy-700,#254278)", bg: "rgba(45,83,144,0.1)" },
  approved:  { label: "승인",   color: "var(--eruso-success-dark,#065f46)", bg: "var(--eruso-success-bg,#d1fae5)" },
  applied:   { label: "완료",   color: "var(--eruso-gold-700,#9E7C2B)", bg: "rgba(199,166,91,0.1)" },
  rejected:  { label: "반려",   color: "var(--eruso-error-dark,#991b1b)", bg: "var(--eruso-error-bg,#fee2e2)" },
  deferred:  { label: "보류",   color: "var(--eruso-ai,#6d28d9)", bg: "var(--eruso-ai-bg,#ede9fe)" },
};
const STATUS_BADGE_TONE = {
  pending: "neutral",
  reviewing: "warning",
  accepted: "info",
  approved: "success",
  applied: "brand",
  rejected: "danger",
  deferred: "info",
};
const COMMUNITY_STATUS_CHIPS = [
  { id: "all", label: "전체", statKey: "total" },
  { id: "pending", label: "신청" },
  { id: "reviewing", label: "검토중" },
  { id: "accepted", label: "접수" },
  { id: "approved", label: "승인" },
  { id: "applied", label: "완료" },
  { id: "rejected", label: "반려" },
];
const STATS_VIEWS = [
  { id: "period", label: "기간별 검색", Icon: CalendarBlank },
  { id: "plans",  label: "회원 요금제", Icon: CreditCard },
  { id: "daily",  label: "기간 일별 가입", Icon: ChartBar },
  { id: "visits", label: "접속 URL", Icon: LinkSimple },
  { id: "users",  label: "앱 가입자 현황", Icon: Users },
];
const PRIORITY_META = {
  low:    { label: "낮음", color: "var(--eruso-ink-400,#9CA3AF)" },
  medium: { label: "보통", color: "var(--eruso-gold-700,#9E7C2B)" },
  high:   { label: "높음", color: "var(--eruso-warning,#ea580c)" },
  urgent: { label: "긴급", color: "var(--eruso-warning-dark,#dc2626)" },
};
const CAT_META = {
  feature_request: { label: "기능 제안", Icon: Lightbulb },
  bug_report:      { label: "오류 신고", Icon: Bug },
  ui_ux:           { label: "UI/UX", Icon: Palette },
  content:         { label: "콘텐츠", Icon: Article },
  pricing:         { label: "요금", Icon: CreditCard },
  other:           { label: "기타", Icon: ChatCircle },
};
const CAT_LABELS = Object.fromEntries(
  Object.entries(CAT_META).map(([k, v]) => [k, v.label])
);

const SENTIMENT_META = {
  positive: { label: "긍정", Icon: Smiley },
  negative: { label: "부정", Icon: SmileySad },
  neutral:  { label: "중립", Icon: SmileyMeh },
};

function renderCategory(key) {
  const meta = CAT_META[key];
  if (!meta) return key || "-";
  return <AdminIconLabel Icon={meta.Icon}>{meta.label}</AdminIconLabel>;
}

function renderSentiment(value) {
  if (!value) return "-";
  const meta = SENTIMENT_META[value];
  if (!meta) return value;
  return <AdminIconLabel Icon={meta.Icon}>{meta.label}</AdminIconLabel>;
}

/* ── 대시보드 탭 ──────────────────────────────────────────────── */
const PLAN_BADGE = {
  FREE:      { color: "#64748b", bg: "#f1f5f9" },
  PRESERVE:  { color: "#0369a1", bg: "#e0f2fe" },
  SHARE:     { color: "#b45309", bg: "#fef3c7" },
  ETERNAL:   { color: "#7c3aed", bg: "#ede9fe" },
};

function CardHead({ title, tip, tipLabel, style }) {
  return (
    <h3 style={{ ...S.cardTitle, display: "flex", alignItems: "center", gap: 8, margin: "0 0 8px", ...style }}>
      {title}
      {tip ? (
        <AdminHelpTip label={tipLabel || `${title} 안내`} align="start">
          <p className="admin-help-tip__note" style={{ margin: 0 }}>{tip}</p>
        </AdminHelpTip>
      ) : null}
    </h3>
  );
}

function PlanBreakdownCard({ title, freeCount, paidCount, breakdown, compact = false }) {
  const rows = breakdown || [];
  const { sortKey, sortDir, toggleSort, sortedRows } = useTableSort(rows, PLAN_BREAKDOWN_SORT_COLUMNS, {
    defaultKey: "count",
    defaultDir: "desc",
  });
  if (compact) {
    return (
      <div className="admin-members-plans">
        <span className="admin-members-plans__free">무료 {freeCount ?? 0}</span>
        <span className="admin-members-plans__paid">유료 {paidCount ?? 0}</span>
        {rows.map((r) => {
          const badge = PLAN_BADGE[r.plan_code] || PLAN_BADGE.FREE;
          return (
            <span key={r.plan_code} style={S.badge(badge.color, badge.bg)}>
              {r.plan_name} {r.count}
            </span>
          );
        })}
      </div>
    );
  }
  return (
    <AdminSection title={title || "회원 요금제"}>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12, marginBottom: 16 }}>
        <div style={{ padding: "12px 14px", borderRadius: 2, background: "var(--eruso-cream-100,#F3EFE8)", border: "1px solid rgba(31,53,86,0.08)" }}>
          <div style={{ fontSize: 12, color: "var(--eruso-ink-500,#6B7280)", marginBottom: 4 }}>무료 회원</div>
          <div style={{ fontSize: 24, fontWeight: 800, color: "var(--eruso-ink-600,#4B5563)" }}>{freeCount ?? 0}</div>
        </div>
        <div style={{ padding: "12px 14px", borderRadius: 2, background: "rgba(199,166,91,0.1)", border: "1px solid rgba(199,166,91,0.3)" }}>
          <div style={{ fontSize: 12, color: "var(--eruso-gold-700,#9E7C2B)", marginBottom: 4 }}>유료 회원</div>
          <div style={{ fontSize: 24, fontWeight: 800, color: "var(--eruso-gold-700,#9E7C2B)" }}>{paidCount ?? 0}</div>
        </div>
      </div>
      {rows.length > 0 && (
        <div style={{ marginTop: 14 }}>
          <AdminDataTable caption="요금제별 회원 수">
            <thead>
              <tr>
                {[
                  { key: "plan_name", label: "요금제" },
                  { key: "plan_code", label: "코드" },
                  { key: "is_paid", label: "유형" },
                  { key: "count", label: "회원 수" },
                ].map((col) => (
                  <AdminSortableTh
                    key={col.key}
                    label={col.label}
                    sortKey={col.key}
                    activeKey={sortKey}
                    sortDir={sortDir}
                    onSort={toggleSort}
                    style={S.th}
                    className={col.key === "count" ? "admin-cell-num" : undefined}
                  />
                ))}
              </tr>
            </thead>
            <tbody>
              {sortedRows.map((r) => {
                const badge = PLAN_BADGE[r.plan_code] || PLAN_BADGE.FREE;
                return (
                  <tr key={r.plan_code}>
                    <td className="admin-cell-left" style={S.td}>
                      <span style={{ fontWeight: 700, color: badge.color }}>{r.plan_name}</span>
                    </td>
                    <td className="admin-cell-center" style={{ ...S.td, color: "#94a3b8", fontSize: 12 }}>{r.plan_code}</td>
                    <td className="admin-cell-center" style={S.td}>
                      <span style={S.badge(
                        r.is_paid ? "#b45309" : "#64748b",
                        r.is_paid ? "#fef3c7" : "#f1f5f9"
                      )}>
                        {r.is_paid ? "유료" : "무료"}
                      </span>
                    </td>
                    <td className="admin-cell-num" style={{ ...S.td, fontWeight: 700, color: badge.color }}>{r.count}</td>
                  </tr>
                );
              })}
            </tbody>
          </AdminDataTable>
        </div>
      )}
    </AdminSection>
  );
}


/* ── 커뮤니티 의견 관리 탭 ───────────────────────────────────── */
const COMMUNITY_ADMIN_PAGE_SIZE = 12;

function communityAdminPages(current, last) {
  if (last <= 7) return Array.from({ length: last }, (_, i) => i + 1);
  const set = new Set([1, last, current - 1, current, current + 1]);
  return [...set].filter((n) => n >= 1 && n <= last).sort((a, b) => a - b);
}

function CommunityTab({ board = "all" }) {
  const [items,    setItems]    = useState([]);
  const [stats,    setStats]    = useState(null);
  const [loading,  setLoading]  = useState(true);
  const [selected, setSelected] = useState(null);
  const [focusReport, setFocusReport] = useState(false);
  const [note,     setNote]     = useState("");
  const [publicReply, setPublicReply] = useState("");
  const [savingReply, setSavingReply] = useState(false);
  const [expectedAt, setExpectedAt] = useState("");
  const [applying, setApplying] = useState(false);
  const reportRef = useRef(null);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);

  useEffect(() => {
    setPage(1);
  }, [board]);

  // 검색 조건
  const [category, setCategory] = useState("");
  const [titleQ,   setTitleQ]   = useState("");
  const [author,   setAuthor]   = useState("");
  const [status,   setStatus]   = useState("all");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo,   setDateTo]   = useState("");
  const [periodKey, setPeriodKey] = useState("");
  const [applied,  setApplied]  = useState({
    category: "", title: "", author: "", status: "all", date_from: "", date_to: "",
  });

  const { sortKey, sortDir, toggleSort, sortedRows } = useTableSort(items, COMMUNITY_SORT_COLUMNS, {
    defaultKey: "created_at",
    defaultDir: "desc",
  });

  const loadAll = useCallback((f, pageNum = 1) => {
    setLoading(true);
    const params = new URLSearchParams();
    if (f.status && f.status !== "all") params.set("status", f.status);
    if (f.category) params.set("category", f.category);
    if (f.title) params.set("title", f.title);
    if (f.author) params.set("author", f.author);
    if (f.date_from) params.set("date_from", f.date_from);
    if (f.date_to) params.set("date_to", f.date_to);
    if (board && board !== "all") params.set("board", board);
    params.set("limit", String(COMMUNITY_ADMIN_PAGE_SIZE));
    params.set("skip", String((Math.max(1, pageNum) - 1) * COMMUNITY_ADMIN_PAGE_SIZE));
    Promise.all([
      API.get("/community/admin/feedback?" + params.toString()),
      API.get("/community/admin/feedback/stats?" + (board && board !== "all" ? `board=${encodeURIComponent(board)}` : "")),
    ]).then(([r, s]) => {
      const payload = r.data;
      const list = Array.isArray(payload) ? payload : (payload?.items || []);
      setItems(list);
      setTotal(Array.isArray(payload) ? list.length : Number(payload?.total) || 0);
      setStats(s.data);
    }).catch(() => {}).finally(() => setLoading(false));
  }, [board]);

  useEffect(() => { loadAll(applied, page); }, [loadAll, applied, page]);

  const openDetail = useCallback((item, opts = {}) => {
    setSelected(item);
    setNote(item.reviewer_note || "");
    setPublicReply(item.public_reply || "");
    setExpectedAt((item.expected_at || "").toString().slice(0, 10));
    setFocusReport(!!opts.focusReport);
  }, []);

  const closeDetail = useCallback(() => {
    setSelected(null);
    setFocusReport(false);
  }, []);

  useEffect(() => {
    if (!selected || !focusReport || !selected.ai_report) return undefined;
    const timer = window.setTimeout(() => {
      reportRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 50);
    return () => window.clearTimeout(timer);
  }, [selected, focusReport]);

  const handleSearch = (e) => {
    e?.preventDefault?.();
    setPage(1);
    setApplied({
      category,
      title: titleQ.trim(),
      author: author.trim(),
      status,
      date_from: dateFrom,
      date_to: dateTo,
    });
  };

  const applyCommunityDates = (from, to) => {
    setDateFrom(from);
    setDateTo(to);
    setPage(1);
    setApplied({
      category,
      title: titleQ.trim(),
      author: author.trim(),
      status,
      date_from: from,
      date_to: to,
    });
  };

  const handlePeriodPreset = (key) => {
    const r = rangeForAdminPreset(key);
    setPeriodKey(key);
    applyCommunityDates(r.from, r.to);
  };

  const handleReset = () => {
    setCategory("");
    setTitleQ("");
    setAuthor("");
    setStatus("all");
    setDateFrom("");
    setDateTo("");
    setPeriodKey("");
  };

  const handleAnalyze = async (id) => {
    try {
      await API.post(`/community/admin/feedback/${id}/ai-analyze`);
      loadAll(applied, page);
      if (selected?.id === id) closeDetail();
    } catch (e) { alert("AI 분석 실패: " + (e?.response?.data?.detail || e.message)); }
  };

  const handleReview = async (id, nextStatus, extraNote, extra = {}) => {
    setApplying(true);
    try {
      const payload = {
        status: nextStatus,
        reviewer_note: extraNote || note || undefined,
      };
      if (extra.expected_at) payload.expected_at = extra.expected_at;
      if (extra.applied_note) payload.applied_note = extra.applied_note;
      const replyText = (publicReply || "").trim();
      if (replyText) payload.public_reply = replyText;
      await API.patch(`/community/admin/feedback/${id}/review`, payload);
      setNote("");
      setPublicReply("");
      closeDetail();
      loadAll(applied, page);
    } catch (e) { alert("처리 실패: " + (e?.response?.data?.detail || e.message)); }
    finally { setApplying(false); }
  };

  const handleSaveReply = async (id) => {
    const replyText = (publicReply || "").trim();
    if (replyText.length < 2) {
      alert("답변글은 2자 이상 입력해 주세요.");
      return;
    }
    setSavingReply(true);
    try {
      const res = await API.patch(`/community/admin/feedback/${id}/reply`, {
        public_reply: replyText,
      });
      const saved = res.data || {};
      setSelected((prev) => (prev && prev.id === id
        ? { ...prev, public_reply: saved.public_reply || replyText, replied_at: saved.replied_at || prev.replied_at }
        : prev));
      setItems((prev) => prev.map((row) => (row.id === id
        ? { ...row, public_reply: saved.public_reply || replyText, replied_at: saved.replied_at || row.replied_at }
        : row)));
      alert("답변글이 저장되었습니다. 게시판 상세에 표시됩니다.");
    } catch (e) {
      alert("답변 저장 실패: " + (e?.response?.data?.detail || e.message));
    } finally {
      setSavingReply(false);
    }
  };

  const handleApprove = (id) => {
    if (!expectedAt) {
      alert("적용예상일을 선택해 주세요. 예: 9/30");
      return;
    }
    handleReview(id, "approved", note || "기능개선 결정", { expected_at: expectedAt });
  };

  const handleReject = (id) => {
    handleReview(id, "rejected", (note || "").trim() || "기존 기능유지");
  };

  const fmtDate = (iso) => iso ? new Date(iso).toLocaleDateString("ko-KR", { month:"2-digit", day:"2-digit" }) : "-";
  const fmtFull = (iso) => iso ? new Date(iso).toLocaleString("ko-KR") : "-";

  return (
    <div>
      <AdminDashPeriodBar
        activePreset={periodKey}
        onPreset={handlePeriodPreset}
        dateFrom={dateFrom}
        dateTo={dateTo}
        onDateFromChange={(v) => { setPeriodKey(""); setDateFrom(v); }}
        onDateToChange={(v) => { setPeriodKey(""); setDateTo(v); }}
        onSearch={handleSearch}
        extra={
          <>
            <label>
              상태
              <select value={status} onChange={(e) => setStatus(e.target.value)}>
                <option value="all">전체</option>
                {Object.entries(STATUS_META).map(([k, v]) => (
                  <option key={k} value={k}>{v.label}</option>
                ))}
              </select>
            </label>
            <label>
              카테고리
              <select value={category} onChange={(e) => setCategory(e.target.value)}>
                <option value="">전체</option>
                {Object.entries(CAT_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>{v}</option>
                ))}
              </select>
            </label>
            <label>
              작성자
              <input
                value={author}
                onChange={(e) => setAuthor(e.target.value)}
                placeholder="이름·아이디"
              />
            </label>
          </>
        }
        extraTail={
          <label className="admin-period-search__kw">
            <span className="admin-period-search__kw-phrase">키워드 검색</span>
            <input
              value={titleQ}
              onChange={(e) => setTitleQ(e.target.value)}
              placeholder="예: 수목원 → 포함 글 검색"
            />
          </label>
        }
        extraActions={
          <AdminButton type="button" variant="secondary" onClick={handleReset}>
            초기화
          </AdminButton>
        }
      />

      <AdminStatChips
        value={applied.status || "all"}
        onChange={(id) => {
          setStatus(id);
          setPage(1);
          setApplied((prev) => ({ ...prev, status: id }));
        }}
        items={COMMUNITY_STATUS_CHIPS.map(({ id, label, statKey }) => ({
          id,
          label,
          count: stats?.[statKey || id] ?? 0,
        }))}
      />

      <AdminSection
        title="커뮤니티 의견"
        Icon={ChatCircle}
        count={total}
        action={(
          <AdminExcelDownload
            name="커뮤니티의견_통합"
            columns={[
              { key: "id", label: "ID" },
              {
                key: "board",
                label: "출처",
                exportValue: (r) => communityBoardLabel(r.board),
              },
              {
                key: "category",
                label: "카테고리",
                exportValue: (r) => CAT_LABELS[r.category] || r.category || "",
              },
              { key: "title", label: "제목" },
              { key: "author_name", label: "작성자", exportValue: (r) => r.author_label || r.author_name || "" },
              { key: "ai_analyzed_at", label: "AI분석" },
              {
                key: "ai_priority",
                label: "우선순위",
                exportValue: (r) => PRIORITY_META[r.ai_priority]?.label || r.ai_priority || "",
              },
              {
                key: "ai_sentiment",
                label: "감성",
                exportValue: (r) => SENTIMENT_META[r.ai_sentiment]?.label || r.ai_sentiment || "",
              },
              {
                key: "status",
                label: "상태",
                exportValue: (r) => STATUS_META[r.status]?.label || r.status || "",
              },
              { key: "expected_at", label: "적용예상일" },
              { key: "upvotes", label: "공감" },
              { key: "public_reply", label: "답변글" },
              { key: "created_at", label: "날짜" },
            ]}
            data={sortedRows}
          />
        )}
      >
        {loading ? (
          <div style={{ textAlign:"center", padding:"30px 0", color:"var(--eruso-ink-400,#9CA3AF)" }}>불러오는 중...</div>
        ) : items.length === 0 ? (
          <AdminEmptyState title="해당 조건의 의견이 없습니다" />
        ) : (
          <AdminDataTable caption="의견 목록">
            <thead>
              <tr>
                {[
                  { key: "id", label: "ID" },
                  { key: "board", label: "출처" },
                  { key: "category", label: "카테고리" },
                  { key: "title", label: "제목" },
                  { key: "author_name", label: "작성자" },
                  { key: "ai_analyzed_at", label: "AI분석" },
                  { key: "ai_priority", label: "우선순위" },
                  { key: "ai_sentiment", label: "감성" },
                  { key: "status", label: "상태" },
                  { key: "upvotes", label: "공감" },
                  { key: "created_at", label: "날짜" },
                  { key: "actions", label: "액션", sortable: false },
                ].map((col) => (
                  <AdminSortableTh
                    key={col.key}
                    label={col.label}
                    sortKey={col.key}
                    activeKey={sortKey}
                    sortDir={sortDir}
                    onSort={toggleSort}
                    sortable={col.sortable !== false}
                  />
                ))}
              </tr>
            </thead>
            <tbody>
              {sortedRows.map(item => {
                const st  = STATUS_META[item.status]   || { label: item.status };
                const pri = PRIORITY_META[item.ai_priority] || null;
                const needsAction = ["pending", "reviewing", "accepted", "approved"].includes(item.status);
                return (
                  <tr key={item.id}
                    style={{ background: needsAction ? "rgba(199,166,91,0.06)" : "", cursor:"pointer" }}
                    onMouseEnter={e => { if (!needsAction) e.currentTarget.style.background="var(--eruso-cream-50,#FAF8F5)"; }}
                    onMouseLeave={e => { e.currentTarget.style.background = needsAction ? "rgba(199,166,91,0.06)" : ""; }}
                  >
                    <td className="admin-cell-center" style={{ color:"var(--eruso-ink-400,#9CA3AF)", fontWeight:600, fontSize:11 }}>#{item.id}</td>
                    <td className="admin-cell-center" style={{ fontSize:11 }}>{communityBoardLabel(item.board)}</td>
                    <td className="admin-cell-center" style={{ fontSize:11 }}>{renderCategory(item.category)}</td>
                    <td className="admin-cell-wrap" style={{ maxWidth:180 }}>
                      <div style={{ fontWeight:700, color:"var(--eruso-ink-900,#1F2937)", fontSize:12, marginBottom:2, lineHeight:1.4, wordBreak:"keep-all" }}>
                        {item.title}
                      </div>
                      {item.ai_summary && (
                        <div style={{ fontSize:11, color:"var(--eruso-ink-500,#6B7280)", overflow:"hidden",
                          textOverflow:"ellipsis", whiteSpace:"nowrap", maxWidth:160, lineHeight:1.4 }}>
                          {item.ai_summary}
                        </div>
                      )}
                    </td>
                    <td className="admin-cell-center" style={{ fontSize:11 }}>{communityAuthorName(item)}</td>
                    <td className="admin-cell-center">
                      {item.ai_analyzed_at ? (
                        item.ai_report ? (
                          <button
                            type="button"
                            title="AI 조치 권고 보고서 보기"
                            onClick={(e) => { e.stopPropagation(); openDetail(item, { focusReport: true }); }}
                            style={{
                              padding: 0, border: "none", background: "transparent",
                              cursor: "pointer", display: "inline-flex",
                            }}
                          >
                            <AdminBadge tone="success">
                              <AdminIconLabel Icon={ClipboardText} gap={4}>보고서</AdminIconLabel>
                            </AdminBadge>
                          </button>
                        ) : (
                          <AdminBadge tone="success">
                            <AdminIconLabel Icon={CheckCircle} gap={4}>완료</AdminIconLabel>
                          </AdminBadge>
                        )
                      ) : (
                        <button onClick={() => handleAnalyze(item.id)}
                          style={{ padding:"3px 8px", borderRadius:2,
                            border:"1.5px solid var(--eruso-navy-600,#2D5390)",
                            background:"rgba(45,83,144,0.08)", color:"var(--eruso-navy-700,#254278)",
                            fontSize:11, cursor:"pointer", fontWeight:700 }}>
                          분석
                        </button>
                      )}
                    </td>
                    <td className="admin-cell-center">
                      {pri ? (
                        <span style={{ color: pri.color, fontSize:11, fontWeight:700 }}>{pri.label}</span>
                      ) : "-"}
                    </td>
                    <td className="admin-cell-center" style={{ fontSize:13 }}>
                      {renderSentiment(item.ai_sentiment)}
                    </td>
                    <td className="admin-cell-center" style={{ verticalAlign: "middle" }}>
                      <div style={{ display: "inline-flex", flexDirection: "column", alignItems: "center", gap: 3 }}>
                        <AdminBadge tone={STATUS_BADGE_TONE[item.status] || "neutral"}>
                          {st.label}
                        </AdminBadge>
                        {item.reviewer_note?.startsWith("[AI 자동처리]") && (
                          <AdminBadge tone="info">
                            <AdminIconLabel Icon={Robot} gap={4}>자동처리</AdminIconLabel>
                          </AdminBadge>
                        )}
                      </div>
                    </td>
                    <td className="admin-cell-right" style={{ fontSize:12 }}>
                      {item.upvotes}
                    </td>
                    <td className="admin-cell-center" style={{ fontSize:11, color:"var(--eruso-ink-400,#9CA3AF)" }}>{fmtDate(item.created_at)}</td>
                    <td className="admin-cell-center" style={{ whiteSpace:"nowrap" }}>
                      <div style={{ display:"flex", gap:4, justifyContent:"center" }}>
                        <button type="button" onClick={() => openDetail(item)}
                          style={{ padding:"3px 8px", borderRadius:2,
                            border:"1.5px solid var(--eruso-border,#E9E5DE)",
                            background:"var(--eruso-cream-50,#FAF8F5)",
                            color:"var(--eruso-ink-600,#4B5563)", fontSize:11, cursor:"pointer" }}>
                          상세
                        </button>
                        {item.status === "pending" && (
                          <button onClick={() => handleReview(item.id, "reviewing")}
                            style={{ padding:"3px 8px", borderRadius:2, border:"1.5px solid var(--eruso-gold-600,#C7A65B)",
                              background:"rgba(199,166,91,0.12)", color:"var(--eruso-gold-700,#9E7C2B)", fontSize:11, cursor:"pointer", fontWeight:700 }}>
                            검토
                          </button>
                        )}
                        {item.status === "reviewing" && (
                          <button onClick={() => handleReview(item.id, "accepted")}
                            style={{ padding:"3px 8px", borderRadius:2, border:"1.5px solid var(--eruso-navy-600,#2D5390)",
                              background:"rgba(45,83,144,0.08)", color:"var(--eruso-navy-700,#254278)", fontSize:11, cursor:"pointer", fontWeight:700 }}>
                            접수
                          </button>
                        )}
                        {item.status === "accepted" && (
                          <button type="button" onClick={() => openDetail(item)}
                            style={{ padding:"3px 8px", borderRadius:2, border:"1.5px solid var(--eruso-success,#10b981)",
                              background:"var(--eruso-success-bg,#d1fae5)", color:"var(--eruso-success-dark,#065f46)", fontSize:11, cursor:"pointer", fontWeight:700 }}>
                            승인/반려
                          </button>
                        )}
                        {item.status === "approved" && (
                          <button onClick={() => handleReview(item.id, "applied", "기능개선완료")}
                            style={{ padding:"3px 8px", borderRadius:2,
                              border:"1.5px solid var(--eruso-gold-600,#C7A65B)",
                              background:"rgba(199,166,91,0.1)",
                              color:"var(--eruso-gold-700,#9E7C2B)", fontSize:11, cursor:"pointer", fontWeight:700 }}>
                            반영
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </AdminDataTable>
        )}
        {total > COMMUNITY_ADMIN_PAGE_SIZE && (
          <div style={{ display: "flex", justifyContent: "center", gap: 6, flexWrap: "wrap", marginTop: 12 }}>
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              style={{ minWidth: 36, minHeight: 32 }}
            >
              이전
            </button>
            {communityAdminPages(page, Math.max(1, Math.ceil(total / COMMUNITY_ADMIN_PAGE_SIZE))).map((n, idx, arr) => (
              <React.Fragment key={n}>
                {idx > 0 && n - arr[idx - 1] > 1 ? <span style={{ color: "#9CA3AF" }}>…</span> : null}
                <button
                  type="button"
                  onClick={() => setPage(n)}
                  style={{
                    minWidth: 36,
                    minHeight: 32,
                    fontWeight: n === page ? 800 : 600,
                    background: n === page ? "var(--eruso-navy-700,#254278)" : "#fff",
                    color: n === page ? "#fff" : "inherit",
                  }}
                >
                  {n}
                </button>
              </React.Fragment>
            ))}
            <button
              type="button"
              disabled={page >= Math.max(1, Math.ceil(total / COMMUNITY_ADMIN_PAGE_SIZE))}
              onClick={() => setPage((p) => p + 1)}
              style={{ minWidth: 36, minHeight: 32 }}
            >
              다음
            </button>
          </div>
        )}
      </AdminSection>

      {/* 상세 모달 — body 포털로 레이아웃 overflow에 가리지 않게 */}
      {selected && (
        <AdminDetailModalShell
          onClose={closeDetail}
          maxWidth={720}
          ariaLabelledBy="community-feedback-detail-title"
        >
            <div style={{ fontSize:11, color:"var(--eruso-ink-400,#9CA3AF)", marginBottom:4 }}>
              #{selected.id} · {communityBoardLabel(selected.board)} · {CAT_LABELS[selected.category]} · {fmtFull(selected.created_at)}
            </div>
            <h3 id="community-feedback-detail-title" className="admin-detail-modal__title" style={{ marginBottom: 8 }}>{selected.title}</h3>
            <div style={{ fontSize:13, color:"var(--eruso-ink-500,#6B7280)", marginBottom: 16 }}>
              작성자: {communityAuthorName(selected)} · 공감 {selected.upvotes}
              {selected.public_reply ? " · 답변 등록됨" : ""}
            </div>

            {/* 원문 */}
            <div style={{
              background:"var(--eruso-cream-50,#FAF8F5)", borderRadius:2, padding:16,
              marginBottom:16, fontSize:13, lineHeight:1.7, color:"var(--eruso-ink-800,#374151)",
              border:"1px solid var(--eruso-border,#E9E5DE)",
            }}>
              {selected.content}
            </div>

            {selected.public_reply ? (
              <div style={{
                marginBottom:16, padding:14, borderRadius:2,
                background:"rgba(31,53,86,0.05)",
                border:"1.5px solid rgba(31,53,86,0.2)",
                borderLeft:"4px solid var(--eruso-navy-900,#1F3556)",
              }}>
                <div style={{ fontSize:12, fontWeight:700, color:"var(--eruso-navy-900,#1F3556)", marginBottom:8 }}>
                  게시판 표시 중인 답변
                </div>
                <div style={{ fontSize:13, lineHeight:1.65, color:"var(--eruso-ink-800,#374151)", whiteSpace:"pre-wrap" }}>
                  {selected.public_reply}
                </div>
              </div>
            ) : null}

            {/* AI 분석 결과 */}
            <div style={{
              background:"rgba(199,166,91,0.06)", borderRadius:2, padding:16,
              marginBottom:16, border:"1px solid rgba(199,166,91,0.25)",
            }}>
              <div style={{ fontWeight:700, color:"var(--eruso-gold-700,#9E7C2B)", marginBottom:10, fontSize:13 }}>
                <AdminIconLabel Icon={Robot}>AI 분석 결과</AdminIconLabel>
              </div>
              {selected.ai_analyzed_at ? (
                <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:8 }}>
                  <div><span style={{ fontSize:11, color:"var(--eruso-ink-400,#9CA3AF)" }}>우선순위</span><br/>
                    <span style={{ fontWeight:700, color: PRIORITY_META[selected.ai_priority]?.color || "var(--eruso-ink-500,#6B7280)" }}>
                      {PRIORITY_META[selected.ai_priority]?.label || "-"}
                    </span>
                  </div>
                  <div><span style={{ fontSize:11, color:"var(--eruso-ink-400,#9CA3AF)" }}>감성</span><br/>
                    <span style={{ fontWeight:700 }}>
                      {renderSentiment(selected.ai_sentiment)}
                    </span>
                  </div>
                  <div><span style={{ fontSize:11, color:"var(--eruso-ink-400,#9CA3AF)" }}>중요도 점수</span><br/>
                    <span style={{ fontWeight:700, color:"var(--eruso-navy-900,#1F3556)" }}>{selected.ai_score ?? "-"}/100</span>
                  </div>
                  <div><span style={{ fontSize:11, color:"var(--eruso-ink-400,#9CA3AF)" }}>분석일시</span><br/>
                    <span style={{ fontSize:12 }}>{fmtFull(selected.ai_analyzed_at)}</span>
                  </div>
                  {selected.ai_summary && (
                    <div style={{ gridColumn:"1/-1" }}>
                      <span style={{ fontSize:11, color:"var(--eruso-ink-400,#9CA3AF)" }}>AI 요약</span><br/>
                      <span style={{ fontSize:13, color:"var(--eruso-ink-800,#374151)" }}>{selected.ai_summary}</span>
                    </div>
                  )}
                  {(Array.isArray(selected.ai_tags) ? selected.ai_tags : []).length > 0 && (
                    <div style={{ gridColumn:"1/-1" }}>
                      <span style={{ fontSize:11, color:"var(--eruso-ink-400,#9CA3AF)" }}>태그</span><br/>
                      <div style={{ display:"flex", flexWrap:"wrap", gap:4, marginTop:4 }}>
                        {(Array.isArray(selected.ai_tags) ? selected.ai_tags : []).map((t,i) => (
                          <span key={i} style={{
                            padding:"2px 8px", borderRadius:2,
                            background:"rgba(45,83,144,0.1)", color:"var(--eruso-navy-700,#254278)",
                            fontSize:11, fontWeight:600,
                          }}>
                            #{t}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                  {selected.ai_report && (
                    <div ref={reportRef} style={{ gridColumn:"1/-1", marginTop:8,
                      background:"rgba(16,185,129,0.06)", borderRadius:2, padding:14,
                      border:"1.5px solid rgba(16,185,129,0.3)",
                      ...(focusReport ? { boxShadow:"0 0 0 3px rgba(16,185,129,0.25)" } : {}) }}>
                      <div style={{ fontWeight:700, color:"var(--eruso-teal-dark,#166534)", fontSize:13, marginBottom:8 }}>
                        <AdminIconLabel Icon={ClipboardText}>AI 조치 권고 보고서</AdminIconLabel>
                      </div>
                      <p style={{ margin:"0 0 10px", fontSize:12, color:"var(--eruso-ink-500,#6B7280)", lineHeight:1.5 }}>
                        이 글 내용 기준으로 작성했습니다. 분류 문장이 아니라 바로 할 일을 적습니다.
                      </p>
                      <pre style={{ margin:0, fontSize:13, color:"var(--eruso-ink-800,#374151)",
                        whiteSpace:"pre-wrap", lineHeight:1.75, fontFamily:"inherit" }}>
                        {selected.ai_report}
                      </pre>
                    </div>
                  )}
                </div>
              ) : (
                <div style={{ textAlign:"center", padding:"10px 0" }}>
                  <button onClick={() => handleAnalyze(selected.id)}
                    style={{ padding:"8px 20px", borderRadius:2, border:"none",
                      background:"var(--eruso-navy-900,#1F3556)", color:"var(--eruso-cream-50,#FAF8F5)",
                      fontSize:13, fontWeight:700, cursor:"pointer" }}>
                    <AdminIconLabel Icon={Robot}>AI 분석 실행</AdminIconLabel>
                  </button>
                </div>
              )}
            </div>

            {/* AI 자동처리 근거 */}
            {selected.reviewer_note?.startsWith("[AI 자동처리]") && (
              <div style={{
                background:"rgba(109,40,217,0.05)", borderRadius:2, padding:14, marginBottom:14,
                border:"1.5px solid rgba(109,40,217,0.2)",
              }}>
                <div style={{ fontWeight:700, color:"var(--eruso-ai,#6d28d9)", fontSize:12, marginBottom:6 }}>
                  <AdminIconLabel Icon={Robot}>AI 자동처리 근거</AdminIconLabel>
                </div>
                <div style={{ fontSize:13, color:"var(--eruso-ai-dark,#4c1d95)", lineHeight:1.6 }}>
                  {selected.reviewer_note.replace("[AI 자동처리] ", "")}
                </div>
                <div style={{ fontSize:11, color:"var(--eruso-ai-accent,#7c3aed)", marginTop:8 }}>
                  ※ 이 결정에 이의가 있으면 아래에서 직접 변경할 수 있습니다.
                </div>
              </div>
            )}

            {/* 게시판 공개 답변글 */}
            <div style={{
              marginBottom:16,
              padding:14,
              borderRadius:2,
              background:"rgba(31,53,86,0.04)",
              border:"1.5px solid rgba(31,53,86,0.16)",
            }}>
              <label style={{ fontSize:12, color:"var(--eruso-ink-500,#6B7280)", fontWeight:700, display:"block", marginBottom:6 }}>
                답변글 (게시판 공개)
              </label>
              <p style={{ margin:"0 0 8px", fontSize:12, color:"var(--eruso-ink-500,#6B7280)", lineHeight:1.5 }}>
                사용자 게시판 글 상세 하단에 「답변」으로 표시됩니다. 상태 변경 없이 먼저 저장할 수 있습니다.
              </p>
              <textarea
                value={publicReply}
                onChange={(e) => setPublicReply(e.target.value)}
                placeholder="예: 검토 후 반영 예정입니다. / 현재 기능으로 이용 가능합니다."
                style={{
                  width:"100%", height:88, padding:"10px 12px", borderRadius:2,
                  border:"1.5px solid var(--eruso-border,#E9E5DE)", fontSize:13, resize:"vertical",
                  outline:"none", boxSizing:"border-box",
                  background:"var(--eruso-cream-50,#FAF8F5)", color:"var(--eruso-ink-900,#1F2937)",
                }}
              />
              <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", gap:8, marginTop:8, flexWrap:"wrap" }}>
                <span style={{ fontSize:12, color:"var(--eruso-ink-400,#9CA3AF)" }}>
                  {selected.replied_at
                    ? `최근 답변: ${fmtFull(selected.replied_at)}`
                    : "아직 게시판에 등록된 답변글이 없습니다."}
                </span>
                <button
                  type="button"
                  onClick={() => handleSaveReply(selected.id)}
                  disabled={savingReply}
                  style={{
                    padding:"8px 16px", borderRadius:2, border:"none",
                    background:"var(--eruso-navy-900,#1F3556)", color:"#fff",
                    fontSize:13, cursor: savingReply ? "wait" : "pointer", fontWeight:700,
                  }}
                >
                  {savingReply ? "저장 중…" : "답변글 저장"}
                </button>
              </div>
            </div>

            {/* 검토 메모 · 적용예상일 */}
            <div style={{ marginBottom:16 }}>
              <label style={{ fontSize:12, color:"var(--eruso-ink-500,#6B7280)", fontWeight:700, display:"block", marginBottom:6 }}>
                {selected.status === "accepted" || selected.status === "rejected" ? "반려 사유 / 검토 메모 (내부)" : "검토 메모 (내부)"}
              </label>
              <textarea value={note} onChange={e => setNote(e.target.value)}
                placeholder={selected.status === "accepted" ? "반려 시 사유 (비우면: 기존 기능유지)" : "처리 내용, 반려 사유 등을 입력하세요..."}
                style={{ width:"100%", height:72, padding:"10px 12px", borderRadius:2,
                  border:"1.5px solid var(--eruso-border,#E9E5DE)", fontSize:13, resize:"vertical",
                  outline:"none", boxSizing:"border-box",
                  background:"var(--eruso-cream-50,#FAF8F5)", color:"var(--eruso-ink-900,#1F2937)" }}
              />
            </div>
            {(selected.status === "accepted" || selected.status === "approved") && (
              <div style={{ marginBottom:16 }}>
                <label style={{ fontSize:12, color:"var(--eruso-ink-500,#6B7280)", fontWeight:700, display:"block", marginBottom:6 }}>
                  적용예상일
                </label>
                <input
                  type="date"
                  value={expectedAt}
                  onChange={(e) => setExpectedAt(e.target.value)}
                  style={{ padding:"8px 12px", borderRadius:2, border:"1.5px solid var(--eruso-border,#E9E5DE)",
                    fontSize:13, background:"var(--eruso-cream-50,#FAF8F5)" }}
                />
                <span style={{ marginLeft:8, fontSize:12, color:"var(--eruso-ink-400,#9CA3AF)" }}>게시판에 ~월/일로 표시됩니다</span>
              </div>
            )}

            {/* 액션 버튼 — 신청 → 검토 → 접수 → 승인/반려 → 반영 */}
            <div style={{ display:"flex", gap:8, justifyContent:"flex-end", flexWrap:"wrap" }}>
              {!selected.ai_analyzed_at && (
                <button onClick={() => handleAnalyze(selected.id)}
                  style={{ padding:"8px 16px", borderRadius:2,
                    border:"1.5px solid var(--eruso-navy-600,#2D5390)",
                    background:"rgba(45,83,144,0.08)", color:"var(--eruso-navy-700,#254278)",
                    fontSize:13, cursor:"pointer", fontWeight:700 }}>
                  <AdminIconLabel Icon={Robot}>AI 분석</AdminIconLabel>
                </button>
              )}
              {selected.status === "pending" && (
                <button onClick={() => handleReview(selected.id, "reviewing")}
                  disabled={applying}
                  style={{ padding:"8px 16px", borderRadius:2, border:"none",
                    background:"var(--eruso-gold-600,#C7A65B)", color:"#fff",
                    fontSize:13, cursor:"pointer", fontWeight:700 }}>
                  검토
                </button>
              )}
              {selected.status === "reviewing" && (
                <button onClick={() => handleReview(selected.id, "accepted")}
                  disabled={applying}
                  style={{ padding:"8px 16px", borderRadius:2, border:"none",
                    background:"var(--eruso-navy-700,#254278)", color:"#fff",
                    fontSize:13, cursor:"pointer", fontWeight:700 }}>
                  접수
                </button>
              )}
              {selected.status === "accepted" && (
                <>
                  <button onClick={() => handleReject(selected.id)}
                    disabled={applying}
                    style={{ padding:"8px 16px", borderRadius:2, border:"1.5px solid var(--eruso-error,#ef4444)",
                      background:"var(--eruso-error-bg,#fee2e2)", color:"var(--eruso-error-dark,#991b1b)", fontSize:13, cursor:"pointer", fontWeight:700 }}>
                    반려 (기능개선 불필요)
                  </button>
                  <button onClick={() => handleApprove(selected.id)}
                    disabled={applying}
                    style={{ padding:"8px 16px", borderRadius:2, border:"none",
                      background:"var(--eruso-success,#10b981)", color:"#fff",
                      fontSize:13, cursor:"pointer", fontWeight:700 }}>
                    {applying ? "처리 중..." : "승인 (기능개선)"}
                  </button>
                </>
              )}
              {selected.status === "approved" && (
                <button onClick={() => handleReview(selected.id, "applied", note || "기능개선완료")}
                  disabled={applying}
                  style={{ padding:"8px 16px", borderRadius:2, border:"none",
                    background:"var(--eruso-gold-600,#C7A65B)", color:"#fff",
                    fontSize:13, cursor:"pointer", fontWeight:700 }}>
                  반영 (완료)
                </button>
              )}
            </div>
        </AdminDetailModalShell>
      )}
    </div>
  );
}


/* ── 앱 가입자 현황 탭 ───────────────────────────────────────── */
function AppUsersTab({ dateFrom = "", dateTo = "", search = "", embedded = false } = {}) {
  const [data,    setData]    = useState({ users: [], total: 0, pages: 1 });
  const [page,    setPage]    = useState(1);
  const [loading, setLoading] = useState(false);
  const [detail,  setDetail]  = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);

  const { sortKey, sortDir, toggleSort, sortedRows } = useTableSort(
    data.users,
    USER_LIST_SORT_COLUMNS,
    { defaultKey: "created_at", defaultDir: "desc" }
  );

  const load = useCallback((pg, q, from, to) => {
    setLoading(true);
    const params = new URLSearchParams({
      page: String(pg),
      limit: "15",
      search: q || "",
    });
    if (from) params.set("date_from", from);
    if (to) params.set("date_to", to);
    API.get(`/admin/stats/users?${params.toString()}`)
      .then(r => {
        setData(r.data);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    setPage(1);
    load(1, search, dateFrom, dateTo);
  }, [dateFrom, dateTo, search, load]);

  const goPage = (pg) => { setPage(pg); load(pg, search, dateFrom, dateTo); };

  const openDetail = async (userId) => {
    setDetailLoading(true);
    setDetail(null);
    try {
      const r = await API.get(`/admin/crypto/users/${userId}`);
      setDetail(r.data);
    } catch (e) {
      alert("복호화 조회 실패: " + (e.response?.data?.detail || e.message));
    } finally {
      setDetailLoading(false);
    }
  };

  const panel = (
    <>
      {loading ? (
        <div style={{ textAlign:"center", padding:"30px 0", color:"var(--eruso-ink-400,#9CA3AF)" }}>불러오는 중...</div>
      ) : (
        <div style={S.tableWrap}>
          <table className="admin-data-table" style={S.table}>
            <caption className="visually-hidden">앱 가입자 목록</caption>
            <thead>
              <tr>
                {[
                  { key: "id", label: "ID" },
                  { key: "login_id", label: "아이디" },
                  { key: "name", label: "이름" },
                  { key: "email", label: "이메일" },
                  { key: "phone", label: "휴대폰" },
                  { key: "room_count", label: "추모관" },
                  { key: "is_paid", label: "회원유형" },
                  { key: "plan_code", label: "요금제" },
                  { key: "created_at", label: "가입일" },
                ].map((col) => (
                  <AdminSortableTh
                    key={col.key}
                    label={col.label}
                    sortKey={col.key}
                    activeKey={sortKey}
                    sortDir={sortDir}
                    onSort={toggleSort}
                    style={S.th}
                  />
                ))}
              </tr>
            </thead>
            <tbody>
              {sortedRows.length === 0 ? (
                <tr><td colSpan={9} style={{ ...S.td, textAlign:"center", color:"var(--eruso-ink-400,#9CA3AF)" }}>
                  가입자가 없습니다.
                </td></tr>
              ) : sortedRows.map(u => (
                <tr key={u.id} style={{ transition:"background 0.1s", cursor:"pointer" }}
                  onClick={() => openDetail(u.id)}
                  onMouseEnter={e => e.currentTarget.style.background = "var(--eruso-cream-50,#FAF8F5)"}
                  onMouseLeave={e => e.currentTarget.style.background = ""}>
                  <td className="admin-cell-center" style={{ ...S.td, color:"var(--eruso-ink-400,#9CA3AF)", fontWeight:600 }}>#{u.id}</td>
                  <td className="admin-cell-left" style={{ ...S.td, fontWeight:700 }}>{u.login_id}</td>
                  <td className="admin-cell-center" style={S.td}>{u.name || "-"}</td>
                  <td className="admin-cell-left" style={{ ...S.td, color:"var(--eruso-ink-500,#6B7280)" }}>{u.email || "-"}</td>
                  <td className="admin-cell-center" style={{ ...S.td, color:"var(--eruso-ink-500,#6B7280)" }}>{u.phone || "-"}</td>
                  <td className="admin-cell-right" style={S.td}>
                    <span style={S.badge(
                      u.room_count > 0 ? "var(--eruso-success-dark,#065f46)" : "var(--eruso-ink-400,#9CA3AF)",
                      u.room_count > 0 ? "var(--eruso-success-bg,#d1fae5)" : "var(--eruso-cream-100,#F3EFE8)"
                    )}>
                      {u.room_count}개
                    </span>
                  </td>
                  <td className="admin-cell-center" style={S.td}>
                    <span style={S.badge(
                      u.is_paid ? "#b45309" : "#64748b",
                      u.is_paid ? "#fef3c7" : "#f1f5f9"
                    )}>
                      {u.member_type || (u.is_paid ? "유료" : "무료")}
                    </span>
                  </td>
                  <td className="admin-cell-center" style={S.td}>
                    {(() => {
                      const badge = PLAN_BADGE[u.plan_code] || PLAN_BADGE.FREE;
                      return (
                        <span style={S.badge(badge.color, badge.bg)}>
                          {u.plan_name || u.plan_code || "무료"}
                        </span>
                      );
                    })()}
                  </td>
                  <td className="admin-cell-center" style={{ ...S.td, color:"var(--eruso-ink-400,#9CA3AF)", fontSize:12 }}>
                    {u.created_at ? new Date(u.created_at).toLocaleDateString("ko-KR") : new Date().toLocaleDateString("ko-KR")}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {data.pages > 1 && (
        <div style={S.pgRow}>
          {Array.from({ length: data.pages }, (_, i) => i + 1).map(pg => (
            <button key={pg} onClick={() => goPage(pg)} style={S.pgBtn(pg === page)}>
              {pg}
            </button>
          ))}
        </div>
      )}

      {(detail || detailLoading) && (
        <AdminDetailModalShell
          onClose={() => setDetail(null)}
          maxWidth={720}
          ariaLabelledBy="app-user-decrypt-title"
        >
            <h3 id="app-user-decrypt-title" className="admin-detail-modal__title">복호화 상세</h3>
            {detailLoading ? (
              <div style={{ color:"var(--eruso-ink-400,#9CA3AF)" }}>복호화 중...</div>
            ) : detail && (
              <>
                <p style={S.cardDesc}>#{detail.id} · {detail.login_id} · {detail.user_type}</p>
                <table className="admin-data-table">
                  <caption className="visually-hidden">복호화 상세</caption>
                  <thead>
                    <tr>
                      {["필드","평문","암호화 여부","상태"].map(h => <th key={h}>{h}</th>)}
                    </tr>
                  </thead>
                  <tbody>
                    {["name","email","phone","address"].map(key => {
                      const f = detail.fields?.[key] || {};
                      return (
                        <tr key={key}>
                          <td className="admin-cell-left" style={{ fontWeight:700 }}>{key}</td>
                          <td className="admin-cell-left">{f.plaintext || "-"}</td>
                          <td className="admin-cell-center">{f.encrypted ? "예" : "아니오"}</td>
                          <td className="admin-cell-center">{f.ok ? "OK" : (f.error || "실패")}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </>
            )}
        </AdminDetailModalShell>
      )}
    </>
  );

  if (embedded) {
    return (
      <AdminSection
        title="앱 가입자 목록"
        Icon={Users}
        count={data.total}
        unit="명"
        className="admin-list-section"
        action={(
          <AdminExcelDownload
            name="앱가입자"
            columns={[
              { key: "id", label: "ID" },
              { key: "login_id", label: "아이디" },
              { key: "name", label: "이름" },
              { key: "email", label: "이메일" },
              { key: "phone", label: "휴대폰" },
              { key: "room_count", label: "추모관" },
              {
                key: "is_paid",
                label: "회원유형",
                exportValue: (u) => u.member_type || (u.is_paid ? "유료" : "무료"),
              },
              {
                key: "plan_code",
                label: "요금제",
                exportValue: (u) => u.plan_name || u.plan_code || "무료",
              },
              { key: "created_at", label: "가입일" },
            ]}
            data={sortedRows}
          />
        )}
      >
        {panel}
      </AdminSection>
    );
  }

  return (
    <AdminSection
      title="앱 가입자 현황"
      count={data.total}
      unit="명"
      action={(
        <AdminExcelDownload
          name="앱가입자"
          columns={[
            { key: "id", label: "ID" },
            { key: "login_id", label: "아이디" },
            { key: "name", label: "이름" },
            { key: "email", label: "이메일" },
            { key: "phone", label: "휴대폰" },
            { key: "room_count", label: "추모관" },
            {
              key: "is_paid",
              label: "회원유형",
              exportValue: (u) => u.member_type || (u.is_paid ? "유료" : "무료"),
            },
            {
              key: "plan_code",
              label: "요금제",
              exportValue: (u) => u.plan_name || u.plan_code || "무료",
            },
            { key: "created_at", label: "가입일" },
          ]}
          data={sortedRows}
        />
      )}
    >
      {panel}
    </AdminSection>
  );
}


/* ── PII 복호화/재저장 도구 탭 ───────────────────────────────── */
function DecryptToolTab() {
  const [ciphertext, setCiphertext] = useState("");
  const [plaintextIn, setPlaintextIn] = useState("");
  const [result, setResult] = useState(null);
  const [encResult, setEncResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [status, setStatus] = useState(null);
  const [userId, setUserId] = useState("");
  const [userResult, setUserResult] = useState(null);
  const [editFields, setEditFields] = useState({ name: "", email: "", phone: "", address: "", password: "" });
  const [migrateResult, setMigrateResult] = useState(null);
  const [saveField, setSaveField] = useState("phone");

  useEffect(() => {
    API.get("/admin/crypto/status")
      .then(r => setStatus(r.data))
      .catch(() => setStatus(null));
  }, []);

  const applyUserResult = (data) => {
    setUserResult(data);
    setEditFields({
      name: data.fields?.name?.plaintext || "",
      email: data.fields?.email?.plaintext || "",
      phone: data.fields?.phone?.plaintext || "",
      address: data.fields?.address?.plaintext || "",
      password: "", // 기존 해시는 복호화 불가 — 새 값만 입력
    });
  };

  const handleDecrypt = async () => {
    const lines = ciphertext.split(/\r?\n/).map(s => s.trim()).filter(Boolean);
    if (!lines.length) return alert("암호문을 입력하세요.");
    setLoading(true);
    setResult(null);
    try {
      const payload = lines.length === 1 ? { ciphertext: lines[0] } : { ciphertext: lines };
      const r = await API.post("/admin/crypto/decrypt", payload);
      setResult(r.data);
    } catch (e) {
      alert("복호화 실패: " + (e.response?.data?.detail || e.message));
    } finally {
      setLoading(false);
    }
  };

  const handleEncrypt = async () => {
    if (!plaintextIn.trim()) return alert("평문을 입력하세요.");
    setLoading(true);
    setEncResult(null);
    try {
      const r = await API.post("/admin/crypto/encrypt", { plaintext: plaintextIn });
      setEncResult(r.data);
    } catch (e) {
      alert("암호화 실패: " + (e.response?.data?.detail || e.message));
    } finally {
      setLoading(false);
    }
  };

  const handleUserLookup = async () => {
    const q = userId.trim();
    if (!q) return alert("사용자 ID 또는 login_id를 입력하세요.");
    setLoading(true);
    setUserResult(null);
    try {
      const path = /^\d+$/.test(q)
        ? `/admin/crypto/users/${q}`
        : `/admin/crypto/users/by-login/${encodeURIComponent(q)}`;
      const r = await API.get(path);
      applyUserResult(r.data);
    } catch (e) {
      alert("조회 실패: " + apiErr(e));
    } finally {
      setLoading(false);
    }
  };

  const handleSavePii = async () => {
    if (!userResult?.id) return alert("먼저 사용자를 조회하세요.");
    const newPw = (editFields.password || "").trim();
    const msg = newPw
      ? `#${userResult.id} (${userResult.login_id}) PII + 비밀번호를 저장할까요?\n(비밀번호는 bcrypt 해싱)`
      : `#${userResult.id} (${userResult.login_id}) PII를 암호화해 DB에 저장할까요?`;
    if (!window.confirm(msg)) return;
    setLoading(true);
    try {
      const body = {
        name: editFields.name,
        email: editFields.email,
        phone: editFields.phone,
        address: editFields.address,
      };
      if (newPw) body.password = newPw;
      const r = await API.patch(`/admin/crypto/users/${userResult.id}`, body);
      alert(r.data.message || "저장 완료");
      applyUserResult(r.data.user);
    } catch (e) {
      alert("저장 실패: " + (e.response?.data?.detail || e.message));
    } finally {
      setLoading(false);
    }
  };

  const handleSaveEncryptToField = async () => {
    if (!userResult?.id) return alert("먼저 사용자를 조회하세요.");
    if (!plaintextIn.trim()) return alert("저장할 평문을 입력하세요.");
    if (!window.confirm(`#${userResult.id} 의 ${saveField} 값을 암호화해 DB에 저장할까요?`)) return;
    setLoading(true);
    try {
      const body = { [saveField]: plaintextIn };
      const r = await API.patch(`/admin/crypto/users/${userResult.id}`, body);
      alert(r.data.message || "저장 완료");
      applyUserResult(r.data.user);
      const enc = await API.post("/admin/crypto/encrypt", { plaintext: plaintextIn });
      setEncResult(enc.data);
    } catch (e) {
      alert("저장 실패: " + (e.response?.data?.detail || e.message));
    } finally {
      setLoading(false);
    }
  };

  const handleMigrate = async (dryRun, scopeUserId = undefined) => {
    const targetId = scopeUserId === undefined ? (userResult?.id || null) : scopeUserId;
    const scope = targetId ? `사용자 #${targetId}` : "전체 사용자";
    if (!dryRun && !window.confirm(`${scope} PII를 현재 AES 키로 암호화/재암호화해 DB에 저장할까요?`)) return;
    setLoading(true);
    setMigrateResult(null);
    try {
      const r = await API.post("/admin/crypto/users/migrate-encrypt", {
        dry_run: dryRun,
        user_id: targetId,
        fields: ["name", "email", "phone", "address"],
      });
      setMigrateResult(r.data);
      if (!dryRun && targetId) {
        const again = await API.get(`/admin/crypto/users/${targetId}`);
        applyUserResult(again.data);
      }
    } catch (e) {
      alert("마이그레이션 실패: " + (e.response?.data?.detail || e.message));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div>
      <div style={S.card}>
        <CardHead
          title="PII 복호화 모듈"
          tip={`AES-256-GCM 처리는 서버에서만 수행됩니다. AES 키는 브라우저에 내려가지 않습니다. 비밀번호는 bcrypt라 복호화할 수 없고, 새 평문 입력 시 재설정만 가능합니다.${status?.prefix ? ` prefix ${status.prefix}` : ""}`}
        />

        <label style={S.label}>암호문 (여러 줄 가능)</label>
        <textarea
          style={S.textarea}
          rows={4}
          placeholder="aes256gcm:v1:...."
          value={ciphertext}
          onChange={e => setCiphertext(e.target.value)}
        />
        <div style={{ display:"flex", gap:8, marginTop:10 }}>
          <button type="button" disabled={loading} onClick={handleDecrypt} style={S.primaryBtn}>
            {loading ? "처리 중..." : "복호화"}
          </button>
          <button type="button" onClick={() => { setCiphertext(""); setResult(null); }} style={S.ghostBtn}>
            지우기
          </button>
        </div>

        {result && (
          <div style={{ marginTop:16 }}>
            <div style={{ fontSize:13, fontWeight:700, marginBottom:8, color: result.ok ? "var(--eruso-success-dark,#065f46)" : "var(--eruso-danger,#C25450)" }}>
              결과 {result.ok ? "성공" : "일부/전체 실패"} · {result.count}건
            </div>
            {(result.results || []).map((row, i) => (
              <div key={i} style={S.resultBox}>
                <div style={{ fontSize:12, color:"var(--eruso-ink-400,#9CA3AF)", marginBottom:4 }}>
                  #{i + 1} · {row.encrypted ? "암호화됨" : "평문 그대로"} · {row.ok ? "OK" : row.error}
                </div>
                <div style={{ fontFamily:"ui-monospace, monospace", fontSize:13, wordBreak:"break-all" }}>
                  {row.plaintext ?? "(null)"}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <div style={S.card}>
        <CardHead
          title="사용자 PII 조회 · 수정 · DB 저장"
          tip="숫자 ID 또는 login_id로 조회한 뒤 평문을 수정하고 저장하면, 서버가 AES로 암호화해 DB 암호문을 교체합니다."
        />
        <div style={{ display:"flex", gap:8, flexWrap:"wrap" }}>
          <input
            style={{ ...S.input, maxWidth:220 }}
            placeholder="user id 또는 login_id"
            value={userId}
            onChange={e => setUserId(e.target.value)}
          />
          <button type="button" disabled={loading} onClick={handleUserLookup} style={S.primaryBtn}>조회</button>
        </div>

        {userResult && (
          <div style={{ marginTop:16 }}>
            <div style={{ fontSize:13, marginBottom:12, color:"var(--eruso-ink-500,#6B7280)" }}>
              #{userResult.id} · {userResult.login_id} · {userResult.user_type}
            </div>
            {["name","email","phone","address"].map((key) => (
              <div key={key} style={{ marginBottom:10 }}>
                <label style={S.label}>
                  {key}
                  {userResult.fields?.[key]?.encrypted ? " (DB 암호화됨)" : " (DB 평문/비어있음)"}
                </label>
                <input
                  style={{ ...S.input, maxWidth:"100%" }}
                  value={editFields[key] || ""}
                  onChange={e => setEditFields(prev => ({ ...prev, [key]: e.target.value }))}
                />
              </div>
            ))}
            <div style={{ marginBottom:10 }}>
              <label style={S.label}>
                password (재설정)
                {userResult.fields?.password?.set
                  ? ` · 해시 설정됨 ${userResult.fields.password.hash_prefix || ""}`
                  : " · 미설정"}
              </label>
              <input
                type="password"
                autoComplete="new-password"
                style={{ ...S.input, maxWidth:"100%" }}
                placeholder="비워두면 비밀번호 변경 안 함 / 새 평문 입력 시 bcrypt 재설정"
                value={editFields.password || ""}
                onChange={e => setEditFields(prev => ({ ...prev, password: e.target.value }))}
              />
            </div>
            <div style={{ display:"flex", gap:8, flexWrap:"wrap", marginTop:8 }}>
              <button type="button" disabled={loading} onClick={handleSavePii} style={S.primaryBtn}>
                암호화·해싱 후 DB 저장
              </button>
              <button type="button" disabled={loading} onClick={() => handleMigrate(true)} style={S.ghostBtn}>
                이 사용자 재암호화 미리보기
              </button>
              <button type="button" disabled={loading} onClick={() => handleMigrate(false)} style={S.ghostBtn}>
                이 사용자 재암호화 저장
              </button>
            </div>
          </div>
        )}
      </div>

      <div style={S.card}>
        <CardHead
          title="평문 → 암호문 테스트 · 필드에 저장"
          tip={'검증용 암호화입니다. 아래 “필드에 저장”을 누르면 조회된 사용자의 해당 컬럼을 DB에 암호화 저장합니다.'}
        />
        <input
          style={S.input}
          placeholder="평문 입력"
          value={plaintextIn}
          onChange={e => setPlaintextIn(e.target.value)}
        />
        <div style={{ display:"flex", gap:8, marginTop:10, flexWrap:"wrap", alignItems:"center" }}>
          <button type="button" disabled={loading} onClick={handleEncrypt} style={S.primaryBtn}>암호화(미리보기)</button>
          <select
            value={saveField}
            onChange={e => setSaveField(e.target.value)}
            style={{ ...S.input, maxWidth:140, flex:"none" }}
          >
            <option value="name">name</option>
            <option value="email">email</option>
            <option value="phone">phone</option>
            <option value="address">address</option>
          </select>
          <button type="button" disabled={loading || !userResult} onClick={handleSaveEncryptToField} style={S.primaryBtn}>
            선택 필드에 DB 저장
          </button>
        </div>
        {encResult && (
          <div style={{ ...S.resultBox, marginTop:12 }}>
            <div style={{ fontSize:12, color:"var(--eruso-ink-400,#9CA3AF)", marginBottom:4 }}>ciphertext</div>
            <div style={{ fontFamily:"ui-monospace, monospace", fontSize:12, wordBreak:"break-all" }}>
              {encResult.ciphertext}
            </div>
          </div>
        )}
      </div>

      <div style={S.card}>
        <CardHead
          title="전체 DB PII 일괄 암호화/재암호화"
          tip="평문으로 남아 있는 값은 암호화하고, 이미 암호문인 값은 현재 키로 다시 감쌉니다. 먼저 미리보기를 권장합니다."
        />
        <div style={{ display:"flex", gap:8, flexWrap:"wrap" }}>
          <button
            type="button"
            disabled={loading}
            onClick={() => handleMigrate(true, null)}
            style={S.ghostBtn}
          >
            전체 미리보기
          </button>
          <button
            type="button"
            disabled={loading}
            onClick={() => handleMigrate(false, null)}
            style={S.primaryBtn}
          >
            전체 DB 저장
          </button>
        </div>
        {migrateResult && (
          <div style={{ ...S.resultBox, marginTop:12, fontSize:13 }}>
            <div><b>{migrateResult.message}</b> · dry_run={String(migrateResult.dry_run)}</div>
            <div style={{ marginTop:6, color:"var(--eruso-ink-500,#6B7280)" }}>
              scanned {migrateResult.scanned} · updated_users {migrateResult.updated_users} ·
              encrypted {migrateResult.encrypted} · reencrypted {migrateResult.reencrypted} ·
              skipped {migrateResult.skipped} · failed {migrateResult.failed}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}


/* ── 메인 컴포넌트 ───────────────────────────────────────────── */

/* ── 계좌이체 입금 확인 (시범운영) ─────────────────────────── */
function DepositConfirmTab() {
  const [depositOrders, setDepositOrders] = React.useState([]);
  const [depositLoading, setDepositLoading] = React.useState(false);
  const [depositBusyId, setDepositBusyId] = React.useState("");
  const [depositFilter, setDepositFilter] = React.useState("pending");
  const period = useAdminPeriodSearch({ defaultKey: "14" });

  const fmtWon = (n) => `₩${Number(n || 0).toLocaleString("ko-KR")}`;
  const { sortKey, sortDir, toggleSort, sortedRows } = useTableSort(
    depositOrders,
    DEPOSIT_SORT_COLUMNS,
    { defaultKey: "created_at", defaultDir: "desc" }
  );

  const loadDeposits = React.useCallback(async () => {
    setDepositLoading(true);
    try {
      const r = await freshGet("/admin/pricing/orders/pending-deposits", {
        params: {
          status: depositFilter,
          limit: 100,
          date_from: period.applied.from || undefined,
          date_to: period.applied.to || undefined,
        },
      });
      setDepositOrders(r.data?.orders || []);
    } catch (e) {
      alert("입금 대기 목록 조회 실패: " + apiErr(e));
    } finally {
      setDepositLoading(false);
    }
  }, [depositFilter, period.applied.from, period.applied.to, period.reloadAt]);

  React.useEffect(() => {
    loadDeposits();
  }, [loadDeposits]);

  const confirmDeposit = async (orderId) => {
    if (!window.confirm(`주문 ${orderId} 입금을 확인하시겠습니까?\n확인 즉시 요금제/포인트/제사당 1회 이용권이 활성화됩니다.`)) return;
    setDepositBusyId(orderId);
    try {
      await API.post(`/admin/pricing/orders/${encodeURIComponent(orderId)}/confirm-deposit`, {
        memo: "CMS 입금 확인",
      });
      await loadDeposits();
      alert("입금 확인 완료 — 주문이 활성화되었습니다.");
    } catch (e) {
      alert("입금 확인 실패: " + apiErr(e));
    } finally {
      setDepositBusyId("");
    }
  };

  return (
    <div style={S.card}>
      <CardHead
        title="계좌이체 입금 확인"
        tip="사용자가 계좌이체로 신청한 대기 주문을 확인합니다. 입금 확인 버튼을 누르면 요금제·포인트·제사당 1회 이용권이 즉시 활성화됩니다."
      />
      <AdminDashPeriodBar {...period.barProps}>
        <label className="admin-period-row__filter" title="입금 상태">
          <span className="admin-period-row__filter-label">입금상태</span>
          <select
            value={depositFilter}
            onChange={(e) => setDepositFilter(e.target.value)}
            aria-label="입금 상태"
          >
            <option value="all">전체</option>
            <option value="pending">대기</option>
            <option value="paid">완료</option>
          </select>
        </label>
      </AdminDashPeriodBar>

      <AdminSection
        title="입금 확인 목록"
        count={depositOrders.length}
        action={(
          <AdminExcelDownload
            name="입금확인"
            columns={[
              { key: "order_id", label: "주문번호" },
              {
                key: "user",
                label: "회원",
                exportValue: (o) => [`#${o.user_id}`, o.login_id, o.user_name].filter(Boolean).join(" "),
              },
              {
                key: "product_code",
                label: "상품",
                exportValue: (o) => `${o.product_code || ""} (${o.kind === "subscription" ? "요금제" : "포인트/상품"})`,
              },
              { key: "amount_krw", label: "금액" },
              {
                key: "status",
                label: "상태",
                exportValue: (o) => (o.status === "pending" ? "입금 대기" : o.status || ""),
              },
              { key: "created_at", label: "신청시각" },
            ]}
            data={depositOrders}
          />
        )}
      >
      {depositOrders.length === 0 ? (
        <div style={{ padding: 24, textAlign: "center", color: "var(--eruso-ink-400,#9CA3AF)", fontSize: 13 }}>
          {depositLoading ? "조회 중…" : "해당 조건의 주문이 없습니다."}
        </div>
      ) : (
        <div style={{ overflowX: "auto" }}>
          <table className="admin-data-table" style={S.table}>
            <caption className="visually-hidden">입금 확인 목록</caption>
            <thead>
              <tr>
                {[
                  { key: "order_id", label: "주문번호" },
                  { key: "user", label: "회원" },
                  { key: "product_code", label: "상품" },
                  { key: "amount_krw", label: "금액" },
                  { key: "status", label: "상태" },
                  { key: "created_at", label: "신청시각" },
                  { key: "actions", label: "처리", sortable: false },
                ].map((col) => (
                  <AdminSortableTh
                    key={col.key}
                    label={col.label}
                    sortKey={col.key}
                    activeKey={sortKey}
                    sortDir={sortDir}
                    onSort={toggleSort}
                    sortable={col.sortable !== false}
                    style={S.th}
                  />
                ))}
              </tr>
            </thead>
            <tbody>
              {sortedRows.map((o) => (
                <tr key={o.order_id}>
                  <td className="admin-cell-center" style={S.td}>
                    <code style={{ fontSize: 11 }}>{o.order_id}</code>
                  </td>
                  <td className="admin-cell-left" style={S.td}>
                    <div style={{ fontWeight: 600 }}>#{o.user_id} {o.login_id}</div>
                    <div style={{ fontSize: 11, color: "var(--eruso-ink-400,#9CA3AF)" }}>{o.user_name}</div>
                  </td>
                  <td className="admin-cell-left" style={S.td}>
                    <div>{o.product_code}</div>
                    <div style={{ fontSize: 11, color: "var(--eruso-ink-400,#9CA3AF)" }}>
                      {o.kind === "subscription" ? "요금제" : "포인트/상품"}
                    </div>
                  </td>
                  <td className="admin-cell-right" style={S.td}>{fmtWon(o.amount_krw)}</td>
                  <td className="admin-cell-center" style={S.td}>
                    <span style={S.badge(
                      o.status === "pending" ? "var(--eruso-ink-500,#6B7280)" : "var(--eruso-navy-700,#304D73)",
                      o.status === "pending" ? "var(--eruso-cream-100,#F3EFE8)" : "rgba(48,77,115,0.1)"
                    )}>
                      {o.status === "pending" ? "입금 대기" : o.status}
                    </span>
                  </td>
                  <td className="admin-cell-center" style={S.td}>
                    {o.created_at ? new Date(o.created_at).toLocaleString("ko-KR") : "-"}
                  </td>
                  <td className="admin-cell-center" style={S.td}>
                    {o.status === "pending" ? (
                      <button
                        type="button"
                        disabled={depositBusyId === o.order_id}
                        onClick={() => confirmDeposit(o.order_id)}
                        style={{
                          padding: "6px 12px",
                          borderRadius: 2,
                          border: "none",
                          background: "var(--eruso-gold-600,#C7A65B)",
                          color: "#0a1628",
                          fontSize: 12,
                          fontWeight: 700,
                          cursor: "pointer",
                          opacity: depositBusyId === o.order_id ? 0.7 : 1,
                        }}
                      >
                        {depositBusyId === o.order_id ? "처리 중…" : "입금 확인"}
                      </button>
                    ) : (
                      <span style={{ fontSize: 12, color: "var(--eruso-ink-400,#9CA3AF)" }}>
                        {o.paid_at ? new Date(o.paid_at).toLocaleString("ko-KR") : "완료"}
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      </AdminSection>
    </div>
  );
}

/* ── BillingTab: 요금제·정산 관리 ─────────────────────────── */
function BillingTab() {
  const [activeSection, setActiveSection] = React.useState("user");
  const [userId,   setUserId]   = React.useState("");
  const [userData, setUserData] = React.useState(null);
  const [userLoading, setUserLoading] = React.useState(false);

  // 포인트 지급/차감
  const [ptAction, setPtAction] = React.useState("grant");
  const [ptAmount, setPtAmount] = React.useState("");
  const [ptReason, setPtReason] = React.useState("");
  const [ptLoading, setPtLoading] = React.useState(false);

  // 구독 수동 부여
  const [subPlan,   setSubPlan]   = React.useState("SHARE");
  const [subSource, setSubSource] = React.useState("admin_gift");
  const [subReason, setSubReason] = React.useState("");
  const [subLoading, setSubLoading] = React.useState(false);

  // 환불
  const [refOrderId, setRefOrderId] = React.useState("");
  const [refReason,  setRefReason]  = React.useState("");
  const [refReclaim, setRefReclaim] = React.useState(true);
  const [refLoading, setRefLoading] = React.useState(false);

  // 정산 리포트
  const reportPeriod = useAdminPeriodSearch({ defaultKey: "this_month" });
  const [reportData,   setReportData]   = React.useState(null);
  const [reportLoading,setReportLoading]= React.useState(false);

  // 알림 현황
  const [notifData,   setNotifData]    = React.useState(null);
  const [notifLoading,setNotifLoading] = React.useState(false);

  const { sortKey: txSortKey, sortDir: txSortDir, toggleSort: toggleTxSort, sortedRows: sortedTx } = useTableSort(
    userData?.recent_transactions || [],
    TX_SORT_COLUMNS,
    { defaultKey: "created_at", defaultDir: "desc" }
  );
  const { sortKey: planSortKey, sortDir: planSortDir, toggleSort: togglePlanSort, sortedRows: sortedPlanDetails } = useTableSort(
    reportData?.plan_details || [],
    PLAN_DETAIL_SORT_COLUMNS,
    { defaultKey: "subtotal", defaultDir: "desc" }
  );
  const { sortKey: pointSortKey, sortDir: pointSortDir, toggleSort: togglePointSort, sortedRows: sortedPointDetails } = useTableSort(
    reportData?.point_details || [],
    POINT_DETAIL_SORT_COLUMNS,
    { defaultKey: "subtotal", defaultDir: "desc" }
  );
  const { sortKey: jesaSortKey, sortDir: jesaSortDir, toggleSort: toggleJesaSort, sortedRows: sortedJesaDetails } = useTableSort(
    reportData?.jesa_details || [],
    POINT_DETAIL_SORT_COLUMNS,
    { defaultKey: "subtotal", defaultDir: "desc" }
  );

  const loadUser = async () => {
    const q = userId.trim();
    if (!q) return alert("사용자 ID 또는 login_id를 입력하세요.");
    setUserLoading(true);
    setUserData(null);
    try {
      const r = await API.get(`/admin/pricing/users/${encodeURIComponent(q)}`);
      setUserData(r.data);
    } catch (e) {
      // 단건 실패 시 후보 검색으로 안내
      try {
        const s = await API.get("/admin/pricing/users/search", { params: { q } });
        const items = s.data?.items || [];
        if (items.length === 1) {
          const r2 = await API.get(`/admin/pricing/users/${items[0].id}`);
          setUserData(r2.data);
        } else if (items.length > 1) {
          const pick = items.map((it) => it.label).join("\n");
          alert(`여러 계정이 검색되었습니다. 아래 중 DB번호(#id)로 다시 조회하세요.\n\n${pick}`);
        } else {
          alert("조회 실패: " + apiErr(e));
        }
      } catch {
        alert("조회 실패: " + apiErr(e));
      }
    } finally { setUserLoading(false); }
  };

  const handlePointsAdjust = async () => {
    if (!userData) return alert("먼저 사용자를 조회하세요.");
    if (!ptAmount || !ptReason.trim()) return alert("금액과 사유를 입력하세요.");
    if (!window.confirm(`${userData.user.login_id}에게 ${ptAction === "grant" ? "지급" : "차감"} ${ptAmount}P?`)) return;
    setPtLoading(true);
    try {
      const r = await API.post(`/admin/pricing/users/${userData.user.id}/points`, {
        action: ptAction, amount: parseInt(ptAmount), reason: ptReason,
      });
      alert(`완료. 새 잔액: ${r.data.new_balance}P`);
      setPtAmount(""); setPtReason("");
      loadUser();
    } catch (e) {
      alert("실패: " + apiErr(e));
    } finally { setPtLoading(false); }
  };

  const handleGrantSub = async () => {
    if (!userData) return alert("먼저 사용자를 조회하세요.");
    if (!subReason.trim()) return alert("사유를 입력하세요.");
    if (!window.confirm(`${userData.user.login_id}에게 ${subPlan} 요금제를 부여하시겠습니까?`)) return;
    setSubLoading(true);
    try {
      const r = await API.post(`/admin/pricing/users/${userData.user.id}/subscription`, {
        plan_code: subPlan, source: subSource, reason: subReason,
      });
      alert(`완료. 만료: ${new Date(r.data.expires_at).toLocaleDateString("ko-KR")}`);
      setSubReason("");
      loadUser();
    } catch (e) {
      alert("실패: " + apiErr(e));
    } finally { setSubLoading(false); }
  };

  const handleRefund = async () => {
    if (!userData) return alert("먼저 사용자를 조회하세요.");
    if (!refOrderId.trim() || !refReason.trim()) return alert("주문 ID와 사유를 입력하세요.");
    if (!window.confirm(`주문 ${refOrderId} 환불 처리하시겠습니까?`)) return;
    setRefLoading(true);
    try {
      const r = await API.post(`/admin/pricing/users/${userData.user.id}/refund`, {
        order_id: refOrderId, reason: refReason, reclaim_points: refReclaim,
      });
      alert(`환불 완료. 회수 포인트: ${r.data.reclaimed_points}P`);
      setRefOrderId(""); setRefReason("");
      loadUser();
    } catch (e) {
      alert("실패: " + apiErr(e));
    } finally { setRefLoading(false); }
  };

  const loadReport = async (from = reportPeriod.applied.from, to = reportPeriod.applied.to) => {
    setReportLoading(true);
    setReportData(null);
    try {
      const params = new URLSearchParams();
      if (from && to) {
        params.set("date_from", from);
        params.set("date_to", to);
        params.set("month", String(to).slice(0, 7));
      }
      const r = await API.get(`/admin/pricing/reports/settlement?${params.toString()}`);
      setReportData(r.data);
    } catch (e) {
      alert("정산 조회 실패: " + apiErr(e));
    } finally { setReportLoading(false); }
  };

  const downloadCsv = () => {
    const from = reportPeriod.applied.from;
    const to = reportPeriod.applied.to;
    const params = new URLSearchParams({ fmt: "csv" });
    if (from && to) {
      params.set("date_from", from);
      params.set("date_to", to);
      params.set("month", String(to).slice(0, 7));
    }
    openInNewTab(`/api/admin/pricing/reports/settlement?${params.toString()}`);
  };

  const loadNotif = async () => {
    setNotifLoading(true);
    try {
      const r = await API.get("/admin/pricing/notifications/expiry");
      setNotifData(r.data);
    } catch (e) {
      alert("조회 실패: " + apiErr(e));
    } finally { setNotifLoading(false); }
  };

  React.useEffect(() => { loadNotif(); }, []);

  const sectionTabs = [
    { id: "user",    label: "사용자 관리", Icon: Users },
    { id: "report",  label: "월간 정산", Icon: Wallet },
    { id: "notif",   label: "알림 현황", Icon: Bell },
  ];

  const fmtWon = (n) => `₩${Number(n||0).toLocaleString("ko-KR")}`;
  const fmtPt  = (n) => `${Number(n||0).toLocaleString("ko-KR")}P`;

  return (
    <div>
      {/* 섹션 탭 */}
      <div style={{ display:"flex", gap:4, marginBottom:18, borderBottom:"2px solid var(--eruso-border,#E9E5DE)" }}>
        {sectionTabs.map(t => (
          <button key={t.id} onClick={() => setActiveSection(t.id)}
            style={S.tab(activeSection === t.id)}>
            <AdminIconLabel Icon={t.Icon}>{t.label}</AdminIconLabel>
          </button>
        ))}
      </div>

      {/* ── 사용자 관리 섹션 ── */}
      {activeSection === "user" && (
        <div>
          {/* 사용자 검색 */}
          <div style={S.card}>
            <CardHead
              title="사용자 검색"
              tip="login_id(아이디) 또는 DB 번호(user id)로 검색합니다. 숫자 아이디(예: login_id 66)도 지원합니다."
            />
            <div style={S.searchRow}>
              <input style={S.input} placeholder="예: 66 (아이디) 또는 14 (DB번호)..."
                value={userId} onChange={e => setUserId(e.target.value)}
                onKeyDown={e => e.key === "Enter" && loadUser()} />
              <button onClick={loadUser} disabled={userLoading}
                style={{ padding:"8px 18px", borderRadius:2, border:"none",
                  background:"var(--eruso-navy-900,#1F3556)", color:"var(--eruso-cream-50,#FAF8F5)",
                  fontSize:13, fontWeight:700, cursor:"pointer", opacity: userLoading ? 0.7 : 1 }}>
                {userLoading ? "조회 중..." : "조회"}
              </button>
            </div>

            {/* 사용자 요약 */}
            {userData && (
              <div style={{ marginTop:16 }}>
                <div style={{ display:"grid", gridTemplateColumns:"repeat(2, minmax(0, 1fr))", gap:12 }} className="admin-user-summary-grid">
                  {/* 기본 정보 */}
                  <div style={{ background:"var(--eruso-cream-100,#F3EFE8)", borderRadius:2, padding:14 }}>
                    <div style={{ fontSize:11, color:"var(--eruso-ink-400,#9CA3AF)", marginBottom:4 }}>사용자 정보</div>
                    <div style={{ fontWeight:700, fontSize:15 }}>#{userData.user.id} {userData.user.login_id}</div>
                    <div style={{ fontSize:12, color:"var(--eruso-ink-500,#6B7280)" }}>
                      DB번호 #{userData.user.id} · 아이디 {userData.user.login_id}
                    </div>
                    <div style={{ fontSize:12, color:"var(--eruso-ink-500,#6B7280)" }}>{userData.user.email}</div>
                    <div style={{ fontSize:11, color:"#94a3b8", marginTop:4 }}>
                      가입일 {userData.user.created_at
                        ? new Date(userData.user.created_at).toLocaleDateString("ko-KR")
                        : "-"}
                    </div>
                  </div>
                  {/* 회원유형 */}
                  <div style={{
                    background: userData.membership?.is_paid ? "#fffbeb" : "#f8fafc",
                    borderRadius:2, padding:14,
                    border: userData.membership?.is_paid ? "1px solid #fde68a" : "1px solid #e2e8f0",
                  }}>
                    <div style={{ fontSize:11, color:"var(--eruso-ink-400,#9CA3AF)", marginBottom:4 }}>회원 유형</div>
                    <div style={{
                      fontWeight:700, fontSize:15,
                      color: userData.membership?.is_paid ? "#b45309" : "#64748b",
                    }}>
                      {userData.membership?.member_type
                        || (userData.membership?.is_paid ? "유료" : "무료")}
                    </div>
                    <div style={{ fontSize:12, color:"var(--eruso-ink-500,#6B7280)" }}>
                      {userData.membership?.plan_name
                        || userData.subscription?.plan_code
                        || "FREE"}
                    </div>
                  </div>
                  {/* 구독 */}
                  <div style={{ background:"rgba(45,83,144,0.07)", borderRadius:2, padding:14 }}>
                    <div style={{ fontSize:11, color:"var(--eruso-ink-400,#9CA3AF)", marginBottom:4 }}>현재 요금제</div>
                    <div style={{ fontWeight:700, fontSize:15, color:"var(--eruso-navy-900,#1F3556)" }}>
                      {userData.membership?.plan_name || userData.subscription?.plan_code || "-"}
                      <span style={{ fontSize:11, fontWeight:500, marginLeft:6, opacity:0.7 }}>
                        {userData.subscription?.plan_code || userData.membership?.plan_code}
                      </span>
                    </div>
                    <div style={{ fontSize:12, color:"var(--eruso-ink-500,#6B7280)" }}>
                      {userData.subscription?.expires_at
                        ? `~${new Date(userData.subscription.expires_at).toLocaleDateString("ko-KR")}`
                        : "없음"}
                    </div>
                  </div>
                  {/* 포인트 */}
                  <div style={{ background:"rgba(199,166,91,0.10)", borderRadius:2, padding:14 }}>
                    <div style={{ fontSize:11, color:"var(--eruso-ink-400,#9CA3AF)", marginBottom:4 }}>포인트 잔액</div>
                    <div style={{ fontWeight:900, fontSize:18, color:"var(--eruso-gold-600,#C7A65B)" }}>
                      {fmtPt(userData.wallet?.balance)}
                    </div>
                    <div style={{ fontSize:12, color:"var(--eruso-ink-500,#6B7280)" }}>
                      30일내 만료: {fmtPt(userData.wallet?.expiring_soon)}
                    </div>
                  </div>
                </div>

                {/* 최근 거래 */}
                {userData.recent_transactions?.length > 0 && (
                  <div style={{ marginTop:14 }}>
                    <div style={{ fontSize:12, fontWeight:700, color:"var(--eruso-ink-600,#4B5563)", marginBottom:8 }}>최근 거래 내역</div>
                    <div style={S.tableWrap}>
                      <table className="admin-data-table" style={{ ...S.table, fontSize:12 }}>
                        <caption className="visually-hidden">최근 거래 내역</caption>
                        <thead><tr>
                          {[
                            { key: "id", label: "ID" },
                            { key: "type", label: "유형" },
                            { key: "amount", label: "금액" },
                            { key: "balance_after", label: "잔액" },
                            { key: "memo", label: "메모" },
                            { key: "created_at", label: "일시" },
                          ].map((col) => (
                            <AdminSortableTh
                              key={col.key}
                              label={col.label}
                              sortKey={col.key}
                              activeKey={txSortKey}
                              sortDir={txSortDir}
                              onSort={toggleTxSort}
                              style={S.th}
                            />
                          ))}
                        </tr></thead>
                        <tbody>
                          {sortedTx.map(tx => (
                            <tr key={tx.id}>
                              <td className="admin-cell-center" style={S.td}>#{tx.id}</td>
                              <td className="admin-cell-center" style={S.td}>
                                <span style={{ padding:"2px 7px", borderRadius:2, fontSize:11, fontWeight:700,
                                  background: tx.type.includes("grant") ? "rgba(16,185,129,0.1)" :
                                              tx.type.includes("deduct") ? "rgba(239,68,68,0.1)" :
                                              tx.type === "charge" ? "rgba(45,83,144,0.1)" :
                                              "var(--eruso-cream-100,#F3EFE8)",
                                  color: tx.type.includes("grant") ? "var(--eruso-success-dark,#065f46)" :
                                         tx.type.includes("deduct") ? "var(--eruso-error-dark,#991b1b)" :
                                         tx.type === "charge" ? "var(--eruso-navy-700,#254278)" :
                                         "var(--eruso-ink-600,#4B5563)",
                                }}>
                                  {tx.type}
                                </span>
                              </td>
                              <td className="admin-cell-right" style={{ ...S.td, fontWeight:700,
                                color: tx.amount > 0 ? "var(--eruso-success,#10b981)" : "var(--eruso-error,#ef4444)" }}>
                                {tx.amount > 0 ? "+" : ""}{fmtPt(tx.amount)}
                              </td>
                              <td className="admin-cell-right" style={S.td}>{fmtPt(tx.balance_after)}</td>
                              <td className="admin-cell-left" style={{ ...S.td, maxWidth:180, overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap" }}>
                                {tx.memo || "-"}
                              </td>
                              <td className="admin-cell-center" style={{ ...S.td, fontSize:11, color:"var(--eruso-ink-400,#9CA3AF)" }}>
                                {tx.created_at ? new Date(tx.created_at).toLocaleDateString("ko-KR") : "-"}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* 포인트 지급/차감 */}
          <div style={S.card}>
            <CardHead
              title="포인트 지급 / 차감"
              tip="모든 조정은 감사 로그(type=admin_grant|admin_deduct)에 기록됩니다."
            />
            <div style={{ display:"flex", gap:8, flexWrap:"wrap", alignItems:"stretch" }}>
              <select value={ptAction} onChange={e => setPtAction(e.target.value)}
                style={{ ...S.input, flex:"0 0 100px", maxWidth:100 }}>
                <option value="grant">지급</option>
                <option value="deduct">차감</option>
              </select>
              <input style={{ ...S.input, flex:"1 1 120px", maxWidth:160 }} type="number" min="1"
                placeholder="포인트 수량" value={ptAmount} onChange={e => setPtAmount(e.target.value)} />
              <input style={{ ...S.input, flex:"2 1 180px" }}
                placeholder="사유 (필수)" value={ptReason} onChange={e => setPtReason(e.target.value)} />
              <button onClick={handlePointsAdjust} disabled={ptLoading || !userData}
                style={{
                  ...S.primaryBtn,
                  background: ptAction === "grant" ? "var(--eruso-success,#10b981)" : "var(--eruso-error,#ef4444)",
                  opacity: (!userData || ptLoading) ? 0.5 : 1,
                  flex: "0 0 auto",
                }}>
                {ptLoading ? "처리 중..." : ptAction === "grant" ? "지급" : "차감"}
              </button>
            </div>
          </div>

          {/* 구독 수동 부여 */}
          <div style={S.card}>
            <CardHead
              title="요금제 수동 부여"
              tip="CS 보상, 프로모션 등 — subscription_history에 기록됩니다."
            />
            <div style={{ display:"flex", gap:10, flexWrap:"wrap", alignItems:"flex-end" }}>
              <select value={subPlan} onChange={e => setSubPlan(e.target.value)}
                style={{ ...S.input, flex:"0 0 120px" }}>
                {["PRESERVE","SHARE","ETERNAL"].map(p => <option key={p} value={p}>{p}</option>)}
              </select>
              <select value={subSource} onChange={e => setSubSource(e.target.value)}
                style={{ ...S.input, flex:"0 0 150px" }}>
                <option value="admin_gift">관리자 선물</option>
                <option value="promo">프로모션</option>
                <option value="cs_compensation">CS 보상</option>
              </select>
              <input style={{ ...S.input, flex:1 }}
                placeholder="사유 (필수)" value={subReason} onChange={e => setSubReason(e.target.value)} />
              <button onClick={handleGrantSub} disabled={subLoading || !userData}
                style={{ padding:"8px 18px", borderRadius:2, border:"none",
                  background:"var(--eruso-navy-900,#1F3556)", color:"var(--eruso-cream-50,#FAF8F5)",
                  fontSize:13, fontWeight:700, cursor:"pointer",
                  opacity: (!userData || subLoading) ? 0.5 : 1 }}>
                {subLoading ? "처리 중..." : "부여"}
              </button>
            </div>
          </div>

          {/* 환불 처리 */}
          <div style={S.card}>
            <CardHead
              title="환불 처리"
              tip="원 결제 주문 ID를 입력하면 상태를 refunded로 변경하고 포인트를 회수합니다."
            />
            {userData?.recent_orders?.length > 0 && (
              <div style={{ marginBottom:12 }}>
                <div style={{ fontSize:11, color:"var(--eruso-ink-400,#9CA3AF)", marginBottom:6 }}>최근 결제 주문</div>
                {userData.recent_orders.map(o => (
                  <div key={o.order_id}
                    onClick={() => setRefOrderId(o.order_id)}
                    style={{ display:"flex", justifyContent:"space-between", padding:"8px 12px",
                      borderRadius:2, marginBottom:4, cursor:"pointer",
                      background: refOrderId === o.order_id ? "rgba(199,166,91,0.12)" : "var(--eruso-cream-100,#F3EFE8)",
                      border: refOrderId === o.order_id ? "1.5px solid var(--eruso-gold-600,#C7A65B)" : "1px solid transparent",
                      transition:"all 0.1s",
                    }}>
                    <span style={{ fontSize:12, fontWeight:700, fontFamily:"monospace" }}>{o.order_id}</span>
                    <span style={{ fontSize:12, color:"var(--eruso-ink-500,#6B7280)" }}>
                      {o.product_code} · {fmtWon(o.amount_krw)} · {o.status}
                    </span>
                  </div>
                ))}
              </div>
            )}
            <div style={{ display:"flex", gap:10, flexWrap:"wrap", alignItems:"center" }}>
              <input style={{ ...S.input, flex:"0 0 260px", fontFamily:"monospace" }}
                placeholder="주문 ID" value={refOrderId} onChange={e => setRefOrderId(e.target.value)} />
              <input style={{ ...S.input, flex:1 }}
                placeholder="환불 사유 (필수)" value={refReason} onChange={e => setRefReason(e.target.value)} />
              <label style={{ display:"flex", alignItems:"center", gap:6, fontSize:13, cursor:"pointer" }}>
                <input type="checkbox" checked={refReclaim} onChange={e => setRefReclaim(e.target.checked)} />
                포인트 회수
              </label>
              <button onClick={handleRefund} disabled={refLoading || !userData}
                style={{ padding:"8px 18px", borderRadius:2, border:"none",
                  background:"var(--eruso-error,#ef4444)", color:"#fff",
                  fontSize:13, fontWeight:700, cursor:"pointer",
                  opacity: (!userData || refLoading) ? 0.5 : 1 }}>
                {refLoading ? "처리 중..." : "환불"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── 월간 정산 섹션 ── */}
      {activeSection === "report" && (
        <div>
          <div style={S.card}>
            <CardHead
              title="월간 정산 리포트"
              tip="요금제 / 제사당 이용 / 포인트·부가 / 환불 / PG 수수료(3%) / 순매출"
            />
            <AdminDashPeriodBar
              {...reportPeriod.barProps}
              onSearch={(e) => {
                e?.preventDefault?.();
                reportPeriod.handleSearch(e);
                loadReport(reportPeriod.dateFrom, reportPeriod.dateTo);
              }}
              onPreset={(key) => {
                reportPeriod.applyPreset(key);
                const r = rangeForAdminPreset(key);
                loadReport(r.from, r.to);
              }}
            />
            {reportData ? (
              <div style={{ display: "flex", justifyContent: "flex-end", marginBottom: 16 }}>
                <AdminButton variant="gold" onClick={downloadCsv}>
                  CSV 다운로드
                </AdminButton>
              </div>
            ) : null}

            {reportData && (
              <div>
                {/* 요약 카드 */}
                <div style={{ display:"grid", gridTemplateColumns:"repeat(5,1fr)", gap:12, marginBottom:18 }}>
                  {[
                    { label:"요금제 매출",      val: fmtWon(reportData.summary.plan_revenue),   color:"var(--eruso-navy-600,#2D5390)" },
                    { label:"제사당 이용 매출",  val: fmtWon(reportData.summary.jesa_revenue || 0), color:"#8B5E3C" },
                    { label:"포인트·부가 매출",  val: fmtWon(reportData.summary.point_revenue),  color:"var(--eruso-gold-600,#C7A65B)" },
                    { label:"환불",              val: fmtWon(reportData.summary.refund_total),   color:"var(--eruso-error,#ef4444)" },
                    { label:"수수료 차감 순매출", val: fmtWon(reportData.summary.net_after_fee), color:"var(--eruso-success,#10b981)" },
                  ].map(c => (
                    <div key={c.label} style={S.statCard(c.color)}>
                      <p style={S.statNum}>{c.val}</p>
                      <p style={S.statLabel}>{c.label}</p>
                    </div>
                  ))}
                </div>

                {/* 추가 수치 */}
                <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr 1fr", gap:10, marginBottom:16 }}>
                  <div style={{ background:"var(--eruso-cream-100,#F3EFE8)", borderRadius:2, padding:14 }}>
                    <div style={{ fontSize:11, color:"var(--eruso-ink-400,#9CA3AF)" }}>총 매출</div>
                    <div style={{ fontWeight:700, fontSize:16 }}>{fmtWon(reportData.summary.gross_revenue)}</div>
                  </div>
                  <div style={{ background:"var(--eruso-cream-100,#F3EFE8)", borderRadius:2, padding:14 }}>
                    <div style={{ fontSize:11, color:"var(--eruso-ink-400,#9CA3AF)" }}>PG 수수료(3%)</div>
                    <div style={{ fontWeight:700, fontSize:16, color:"var(--eruso-error,#ef4444)" }}>
                      -{fmtWon(reportData.summary.pg_fee_3pct)}
                    </div>
                  </div>
                  <div style={{ background:"var(--eruso-cream-100,#F3EFE8)", borderRadius:2, padding:14 }}>
                    <div style={{ fontSize:11, color:"var(--eruso-ink-400,#9CA3AF)" }}>만료 소진 포인트</div>
                    <div style={{ fontWeight:700, fontSize:16 }}>{fmtPt(reportData.misc.expired_points)}</div>
                  </div>
                </div>

                {/* 요금제별 상세 */}
                {reportData.plan_details.length > 0 && (
                  <div style={{ marginBottom:14 }}>
                    <div style={{ fontSize:12, fontWeight:700, color:"var(--eruso-ink-600,#4B5563)", marginBottom:8 }}>요금제별 매출</div>
                    <div style={S.tableWrap}>
                      <table className="admin-data-table" style={{ ...S.table, fontSize:12 }}>
                        <caption className="visually-hidden">요금제별 매출</caption>
                        <thead><tr>
                          {[
                            { key: "plan_code", label: "요금제" },
                            { key: "count", label: "건수" },
                            { key: "price_krw", label: "단가" },
                            { key: "subtotal", label: "소계" },
                          ].map((col) => (
                            <AdminSortableTh
                              key={col.key}
                              label={col.label}
                              sortKey={col.key}
                              activeKey={planSortKey}
                              sortDir={planSortDir}
                              onSort={togglePlanSort}
                              style={S.th}
                            />
                          ))}
                        </tr></thead>
                        <tbody>
                          {sortedPlanDetails.map(r => (
                            <tr key={r.plan_code}>
                              <td className="admin-cell-left" style={S.td}><b>{r.plan_code}</b></td>
                              <td className="admin-cell-right" style={S.td}>{r.count}건</td>
                              <td className="admin-cell-right" style={S.td}>{fmtWon(r.price_krw)}</td>
                              <td className="admin-cell-right" style={{ ...S.td, fontWeight:700 }}>{fmtWon(r.subtotal)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}

                {/* 제사당 이용 매출 */}
                {(reportData.jesa_details || []).length > 0 && (
                  <div style={{ marginBottom:14 }}>
                    <div style={{ fontSize:12, fontWeight:700, color:"var(--eruso-ink-600,#4B5563)", marginBottom:8 }}>제사당 이용 매출</div>
                    <div style={S.tableWrap}>
                      <table className="admin-data-table" style={{ ...S.table, fontSize:12 }}>
                        <caption className="visually-hidden">제사당 이용 매출</caption>
                        <thead><tr>
                          {[
                            { key: "product_code", label: "상품코드" },
                            { key: "count", label: "건수" },
                            { key: "subtotal", label: "소계" },
                          ].map((col) => (
                            <AdminSortableTh
                              key={col.key}
                              label={col.label}
                              sortKey={col.key}
                              activeKey={jesaSortKey}
                              sortDir={jesaSortDir}
                              onSort={toggleJesaSort}
                              style={S.th}
                            />
                          ))}
                        </tr></thead>
                        <tbody>
                          {sortedJesaDetails.map(r => (
                            <tr key={r.product_code}>
                              <td className="admin-cell-left" style={S.td}><b>{r.product_code}</b></td>
                              <td className="admin-cell-right" style={S.td}>{r.count}건</td>
                              <td className="admin-cell-right" style={{ ...S.td, fontWeight:700 }}>{fmtWon(r.subtotal)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}

                {/* 포인트 상품별 */}
                {reportData.point_details.length > 0 && (
                  <div>
                    <div style={{ fontSize:12, fontWeight:700, color:"var(--eruso-ink-600,#4B5563)", marginBottom:8 }}>포인트·부가 상품별 매출</div>
                    <div style={S.tableWrap}>
                      <table className="admin-data-table" style={{ ...S.table, fontSize:12 }}>
                        <caption className="visually-hidden">포인트·부가 상품별 매출</caption>
                        <thead><tr>
                          {[
                            { key: "product_code", label: "상품코드" },
                            { key: "count", label: "건수" },
                            { key: "subtotal", label: "소계" },
                          ].map((col) => (
                            <AdminSortableTh
                              key={col.key}
                              label={col.label}
                              sortKey={col.key}
                              activeKey={pointSortKey}
                              sortDir={pointSortDir}
                              onSort={togglePointSort}
                              style={S.th}
                            />
                          ))}
                        </tr></thead>
                        <tbody>
                          {sortedPointDetails.map(r => (
                            <tr key={r.product_code}>
                              <td className="admin-cell-left" style={S.td}>{r.product_code}</td>
                              <td className="admin-cell-right" style={S.td}>{r.count}건</td>
                              <td className="admin-cell-right" style={{ ...S.td, fontWeight:700 }}>{fmtWon(r.subtotal)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ── 알림 현황 섹션 ── */}
      {activeSection === "notif" && (
        <div>
          <div style={S.card}>
            <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom:16 }}>
              <div>
                <CardHead
                  title="포인트 만료 알림 현황"
                  tip="30일 이내 만료 예정 포인트 알림 발송 상태"
                  style={{ margin: 0 }}
                />
              </div>
              <AdminButton
                variant="primary"
                onClick={loadNotif}
                disabled={notifLoading}
                loading={notifLoading}
              >
                새로고침
              </AdminButton>
            </div>

            {notifData && (
              <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr 1fr", gap:12 }}>
                <div style={{ background:"rgba(239,68,68,0.07)", borderRadius:2, padding:16,
                  border:"1px solid rgba(239,68,68,0.2)" }}>
                  <div style={{ fontSize:11, color:"var(--eruso-error-dark,#991b1b)", fontWeight:700, marginBottom:8 }}>
                    알림 미발송 (D-30)
                  </div>
                  <div style={{ fontSize:22, fontWeight:900, color:"var(--eruso-error,#ef4444)" }}>
                    {notifData.expiry_notify_d30.pending_users}명
                  </div>
                  <div style={{ fontSize:12, color:"var(--eruso-ink-500,#6B7280)", marginTop:4 }}>
                    {fmtPt(notifData.expiry_notify_d30.pending_points)} 만료 예정
                  </div>
                </div>
                <div style={{ background:"rgba(16,185,129,0.07)", borderRadius:2, padding:16,
                  border:"1px solid rgba(16,185,129,0.2)" }}>
                  <div style={{ fontSize:11, color:"var(--eruso-success-dark,#065f46)", fontWeight:700, marginBottom:8 }}>
                    알림 발송 완료 (D-30)
                  </div>
                  <div style={{ fontSize:22, fontWeight:900, color:"var(--eruso-success,#10b981)" }}>
                    {notifData.expiry_notify_d30.sent_users}명
                  </div>
                  <div style={{ fontSize:12, color:"var(--eruso-ink-500,#6B7280)", marginTop:4 }}>
                    {fmtPt(notifData.expiry_notify_d30.sent_points)}
                  </div>
                </div>
                <div style={{ background: notifData.overdue_expiry.batches > 0
                    ? "rgba(239,68,68,0.07)" : "var(--eruso-cream-100,#F3EFE8)",
                  borderRadius:2, padding:16,
                  border: notifData.overdue_expiry.batches > 0
                    ? "1px solid rgba(239,68,68,0.2)" : "1px solid var(--eruso-border,#E9E5DE)" }}>
                  <div style={{ fontSize:11, color:"var(--eruso-ink-500,#6B7280)", fontWeight:700, marginBottom:8 }}>
                    만료 처리 미완료
                  </div>
                  <div style={{ fontSize:22, fontWeight:900,
                    color: notifData.overdue_expiry.batches > 0 ? "var(--eruso-error,#ef4444)" : "var(--eruso-success,#10b981)" }}>
                    {notifData.overdue_expiry.batches > 0 ? notifData.overdue_expiry.batches+"건" : "정상"}
                  </div>
                  {notifData.overdue_expiry.batches > 0 && (
                    <div style={{ fontSize:12, color:"var(--eruso-error-dark,#991b1b)", marginTop:4 }}>
                      {fmtPt(notifData.overdue_expiry.points)} 미처리
                    </div>
                  )}
                  <div style={{ fontSize:11, color:"var(--eruso-ink-400,#9CA3AF)", marginTop:6 }}>
                    {notifData.overdue_expiry.note}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}


/* ── 회원 및 권한 탭 ─────────────────────────────────────────── */
const ROLE_META = {
  admin: { label: "관리자", color: "#92400e", bg: "#fef3c7" },
  staff: { label: "스태프", color: "#1e40af", bg: "#dbeafe" },
  user:  { label: "일반",   color: "#475569", bg: "#f1f5f9" },
};

function MembersTab() {
  const [data, setData]       = useState({ users: [], total: 0, pages: 1, role_counts: {}, free_members: 0, paid_members: 0, plan_breakdown: [] });
  const [page, setPage]       = useState(1);
  const [search, setSearch]   = useState("");
  const [roleFilter, setRole] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError]     = useState("");
  const [savingId, setSaving] = useState(null);
  const me = getCurrentUser();
  const period = useAdminPeriodSearch({ defaultKey: "" });

  const { sortKey, sortDir, toggleSort, sortedRows } = useTableSort(
    data.users,
    USER_LIST_SORT_COLUMNS,
    { defaultKey: "created_at", defaultDir: "desc" }
  );

  const load = useCallback((pg, q, role, from, to) => {
    setLoading(true);
    setError("");
    const params = new URLSearchParams({
      page: String(pg),
      limit: "15",
      include_admin: "1",
    });
    if (q) params.set("search", q);
    if (role) params.set("role", role);
    if (from) params.set("date_from", from);
    if (to) params.set("date_to", to);

    const applyPayload = (payload) => {
      const users = (payload.users || []).map(u => ({
        ...u,
        role: u.role || (
          u.user_type === "admin" ? "admin" :
          u.user_type === "staff" ? "staff" : "user"
        ),
      }));
      setData({
        users,
        total: payload.total || 0,
        pages: payload.pages || 1,
        role_counts: payload.role_counts || {
          admin: users.filter(u => u.role === "admin").length,
          staff: users.filter(u => u.role === "staff").length,
          user: users.filter(u => u.role === "user").length,
        },
        free_members: payload.free_members ?? 0,
        paid_members: payload.paid_members ?? 0,
        plan_breakdown: payload.plan_breakdown || [],
      });
    };

    // 1순위: /members → 404면 기존 /users 폴백
    API.get(`/admin/stats/members?${params.toString()}`)
      .then(r => applyPayload(r.data || {}))
      .catch(() =>
        API.get(`/admin/stats/users?${params.toString()}`)
          .then(r => applyPayload(r.data || {}))
          .catch(e => {
            const msg = e.response?.data?.detail || e.message || "회원 목록을 불러오지 못했습니다.";
            setError(typeof msg === "string" ? msg : JSON.stringify(msg));
            setData({ users: [], total: 0, pages: 1, role_counts: {}, free_members: 0, paid_members: 0, plan_breakdown: [] });
          })
      )
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    setPage(1);
    load(1, search, roleFilter, period.applied.from, period.applied.to);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [load, period.applied.from, period.applied.to]);

  const handleSearch = (e) => {
    e.preventDefault();
    setPage(1);
    load(1, search, roleFilter, period.applied.from, period.applied.to);
  };

  const changeRole = async (userId, nextRole) => {
    if (!window.confirm(`권한을 "${ROLE_META[nextRole]?.label || nextRole}"(으)로 변경할까요?`)) return;
    setSaving(userId);
    try {
      try {
        await API.patch(`/admin/stats/members/${userId}/role`, { role: nextRole });
      } catch (e) {
        if (e.response?.status !== 404) throw e;
        // members 미배포 환경: crypto 사용자 패치로 user_type 동기화 시도 불가 → 안내
        throw new Error("권한 변경 API가 아직 배포되지 않았습니다. 백엔드를 재시작해 주세요.");
      }
      load(page, search, roleFilter, period.applied.from, period.applied.to);
    } catch (e) {
      alert(e.response?.data?.detail || e.message || "권한 변경 실패");
    } finally {
      setSaving(null);
    }
  };

  const counts = data.role_counts || {};

  return (
    <div className="admin-members-layout">
      <AdminDashPeriodBar
        {...period.barProps}
        onSearch={(e) => {
          period.handleSearch(e);
          handleSearch(e);
        }}
        extraLead={
          <label className="admin-period-search__kw">
            <span className="admin-period-search__kw-phrase">권한</span>
            <select
              value={roleFilter}
              onChange={(e) => setRole(e.target.value)}
            >
              <option value="">전체 권한</option>
              <option value="admin">관리자</option>
              <option value="staff">스태프</option>
              <option value="user">일반</option>
            </select>
          </label>
        }
        extraTail={
          <label className="admin-period-search__kw">
            <span className="admin-period-search__kw-phrase">키워드 검색</span>
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="아이디·이름 검색"
            />
          </label>
        }
        extraActions={
          <AdminButton
            type="button"
            variant="secondary"
            onClick={() => { setSearch(""); setRole(""); }}
          >
            초기화
          </AdminButton>
        }
      />
      <AdminStatChips
        value={roleFilter || "all"}
        onChange={(id) => {
          const role = id === "all" ? "" : id;
          setRole(role);
          setPage(1);
          load(1, search, role, period.applied.from, period.applied.to);
        }}
        items={[
          {
            id: "plans",
            label: [
              `요금제 유료 ${(data.paid_members || 0).toLocaleString("ko-KR")}`,
              `무료 ${(data.free_members || 0).toLocaleString("ko-KR")}`,
              ...(data.plan_breakdown || []).map(
                (r) => `${r.plan_name} ${Number(r.count || 0).toLocaleString("ko-KR")}`
              ),
            ].join(" · "),
            filter: false,
          },
          { id: "all", label: "전체", count: data.total || 0 },
          { id: "admin", label: "관리자", count: counts.admin || 0 },
          { id: "staff", label: "스태프", count: counts.staff || 0 },
          { id: "user", label: "일반", count: counts.user || 0 },
        ]}
      />

      <AdminSection
        className="admin-members-layout__list"
        count={data.total}
        unit="명"
        title={(
          <span className="admin-section__title-row">
            회원 및 권한
            <AdminHelpTip label="회원 및 권한 안내" align="start">
              <p className="admin-help-tip__note" style={{ margin: 0 }}>역할 변경은 즉시 반영됩니다.</p>
            </AdminHelpTip>
          </span>
        )}
        action={(
          <AdminExcelDownload
            name="회원및권한"
            columns={[
              { key: "id", label: "ID" },
              { key: "login_id", label: "아이디" },
              { key: "name", label: "이름" },
              { key: "email", label: "이메일" },
              { key: "room_count", label: "추모관" },
              {
                key: "is_paid",
                label: "회원유형",
                exportValue: (u) => u.member_type || (u.is_paid ? "유료" : "무료"),
              },
              {
                key: "plan_code",
                label: "요금제",
                exportValue: (u) => u.plan_name || u.plan_code || "무료",
              },
              {
                key: "role",
                label: "권한",
                exportValue: (u) => ROLE_META[u.role]?.label || u.role || "",
              },
              { key: "created_at", label: "가입일" },
            ]}
            data={sortedRows}
          />
        )}
      >

        {error && (
          <div style={{
            padding:"12px 14px", marginBottom:14, borderRadius:2,
            background:"#fef2f2", border:"1px solid #fecaca", color:"#dc2626", fontSize:13,
          }}>
            불러오기 실패: {error}
            <div style={{ marginTop:6, color:"#991b1b", fontSize:12 }}>
              백엔드를 재시작한 뒤 다시 시도해 주세요. (신규 API: /api/admin/stats/members)
            </div>
          </div>
        )}

        {loading ? (
          <div style={{ textAlign:"center", padding:"30px 0", color:"var(--eruso-ink-400,#9CA3AF)" }}>불러오는 중...</div>
        ) : (
          <div className="admin-members-layout__table">
            <table className="admin-data-table" style={S.table}>
              <caption className="visually-hidden">회원 및 권한</caption>
              <thead>
                <tr>
                  {[
                    { key: "id", label: "ID" },
                    { key: "login_id", label: "아이디" },
                    { key: "name", label: "이름" },
                    { key: "email", label: "이메일" },
                    { key: "room_count", label: "추모관" },
                    { key: "is_paid", label: "회원유형" },
                    { key: "plan_code", label: "요금제" },
                    { key: "role", label: "권한" },
                    { key: "created_at", label: "가입일" },
                    { key: "change", label: "변경", sortable: false },
                  ].map((col) => (
                    <AdminSortableTh
                      key={col.key}
                      label={col.label}
                      sortKey={col.key}
                      activeKey={sortKey}
                      sortDir={sortDir}
                      onSort={toggleSort}
                      sortable={col.sortable !== false}
                      style={col.key === "change" ? { ...S.th, textAlign: "center" } : S.th}
                    />
                  ))}
                </tr>
              </thead>
              <tbody>
                {sortedRows.length === 0 ? (
                  <tr><td colSpan={10} style={{ ...S.td, textAlign:"center", color:"#94a3b8", padding:28 }}>회원이 없습니다.</td></tr>
                ) : sortedRows.map(u => {
                  const meta = ROLE_META[u.role] || ROLE_META.user;
                  const isMe = String(me?.id) === String(u.id);
                  const planBadge = PLAN_BADGE[u.plan_code] || PLAN_BADGE.FREE;
                  return (
                    <tr key={u.id}>
                      <td className="admin-cell-center" style={S.td}>{u.id}</td>
                      <td className="admin-cell-left" style={{ ...S.td, fontWeight:700 }}>
                        {u.login_id}{isMe ? <span style={{ marginLeft:6, fontSize:11, color:"#c7a65b" }}>나</span> : null}
                      </td>
                      <td className="admin-cell-center" style={S.td}>{u.name || "-"}</td>
                      <td className="admin-cell-left" style={S.td}>{u.email || "-"}</td>
                      <td className="admin-cell-right" style={S.td}>{u.room_count}</td>
                      <td className="admin-cell-center" style={S.td}>
                        <span style={S.badge(
                          u.is_paid ? "#b45309" : "#64748b",
                          u.is_paid ? "#fef3c7" : "#f1f5f9"
                        )}>
                          {u.member_type || (u.is_paid ? "유료" : "무료")}
                        </span>
                      </td>
                      <td className="admin-cell-center" style={S.td}>
                        <span style={S.badge(planBadge.color, planBadge.bg)}>
                          {u.plan_name || u.plan_code || "무료"}
                        </span>
                      </td>
                      <td className="admin-cell-center" style={S.td}>
                        <span style={S.badge(meta.color, meta.bg)}>{meta.label}</span>
                      </td>
                      <td className="admin-cell-center" style={{ ...S.td, whiteSpace:"nowrap", color:"#94a3b8" }}>
                        {u.created_at
                          ? new Date(u.created_at).toLocaleDateString("ko-KR")
                          : new Date().toLocaleDateString("ko-KR")}
                      </td>
                      <td className="admin-cell-center" style={S.td}>
                        <select
                          value={u.role}
                          disabled={savingId === u.id || isMe}
                          onChange={e => changeRole(u.id, e.target.value)}
                          style={{
                            padding:"5px 8px", borderRadius:2, border:"1.5px solid #e2e8f0",
                            fontSize:12, cursor: isMe ? "not-allowed" : "pointer",
                            opacity: isMe ? 0.55 : 1, background:"#fff",
                          }}
                          title={isMe ? "본인 권한은 변경할 수 없습니다" : "권한 변경"}
                        >
                          <option value="user">일반</option>
                          <option value="staff">스태프</option>
                          <option value="admin">관리자</option>
                        </select>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {data.pages > 1 && (
          <div style={S.pgRow}>
            {Array.from({ length: data.pages }, (_, i) => i + 1).map(p => (
              <button key={p} style={S.pgBtn(p === page)}
                onClick={() => { setPage(p); load(p, search, roleFilter, period.applied.from, period.applied.to); }}>
                {p}
              </button>
            ))}
          </div>
        )}
      </AdminSection>
    </div>
  );
}


/* ── 통계 및 로그 탭 ─────────────────────────────────────────── */
function periodPreset(key) {
  return rangeForAdminPreset(key);
}

function StatsTab({ initialView = "period", viewOnly = false }) {
  const initial = periodPreset("30");
  const [activeView, setActiveView] = useState(initialView);
  const [dateFrom, setDateFrom] = useState(initial.from);
  const [dateTo, setDateTo]     = useState(initial.to);
  const [applied, setApplied]   = useState(initial);
  const [preset, setPreset]     = useState("30");
  const [ops, setOps]           = useState(null);
  const [daily, setDaily]       = useState([]);
  const [pageVisits, setPageVisits] = useState(null);
  const [visitKind, setVisitKind] = useState("");
  const [visitKindQ, setVisitKindQ] = useState("");
  const [visitUrlQ, setVisitUrlQ] = useState("");
  const [visitKindApplied, setVisitKindApplied] = useState("");
  const [visitUrlApplied, setVisitUrlApplied] = useState("");
  const [loading, setLoading]   = useState(true);
  const [err, setErr]           = useState("");
  const [userQ, setUserQ] = useState("");
  const [userQApplied, setUserQApplied] = useState("");

  const loadPeriod = useCallback(async (from, to, kind = "") => {
    setLoading(true);
    setErr("");
    try {
      const q = `date_from=${encodeURIComponent(from)}&date_to=${encodeURIComponent(to)}`;
      const kindQ = kind ? `&page_kind=${encodeURIComponent(kind)}` : "";
      const [opsRes, dailyRes, visitRes] = await Promise.all([
        API.get(`/admin/stats/ops-summary?${q}`),
        API.get(`/admin/stats/daily-signups?${q}`),
        API.get(`/admin/stats/page-visits?${q}${kindQ}&limit=200`),
      ]);
      setOps(opsRes.data);
      setDaily(dailyRes.data || []);
      setPageVisits(visitRes.data || null);
      setApplied({ from, to });
    } catch (e) {
      setErr(apiErr(e, "기간 통계를 불러오지 못했습니다."));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { loadPeriod(initial.from, initial.to, visitKind); }, [loadPeriod]); // eslint-disable-line react-hooks/exhaustive-deps

  const applyPreset = (key) => {
    const p = periodPreset(key);
    setPreset(key);
    setDateFrom(p.from);
    setDateTo(p.to);
    loadPeriod(p.from, p.to, visitKind);
  };

  const handleSearch = (e) => {
    e?.preventDefault?.();
    if (!dateFrom || !dateTo) {
      setErr("시작일과 종료일을 모두 선택해 주세요.");
      return;
    }
    if (dateFrom > dateTo) {
      setErr("시작일이 종료일보다 늦을 수 없습니다.");
      return;
    }
    setPreset("custom");
    loadPeriod(dateFrom, dateTo, visitKind);
  };

  const maxCount = Math.max(...daily.map(d => d.count), 1);
  const {
    sortKey: dailySortKey,
    sortDir: dailySortDir,
    toggleSort: toggleDailySort,
    sortedRows: sortedDaily,
  } = useTableSort(daily, DAILY_SIGNUP_SORT_COLUMNS, {
    defaultKey: "date",
    defaultDir: "asc",
  });
  const fbMap = {
    pending: "신청",
    reviewing: "검토중",
    accepted: "접수",
    approved: "승인",
    applied: "완료",
    rejected: "반려",
    deferred: "보류",
  };
  const fbByStatus = ops?.feedback_by_status || {};
  const periodFilter = (noteSuffix, extras) => (
    <AdminDashPeriodBar
      activePreset={preset}
      onPreset={applyPreset}
      dateFrom={dateFrom}
      dateTo={dateTo}
      onDateFromChange={(v) => { setDateFrom(v); setPreset("custom"); }}
      onDateToChange={(v) => { setDateTo(v); setPreset("custom"); }}
      onSearch={(e) => {
        handleSearch(e);
        extras?.onSearch?.();
      }}
      extraLead={extras?.extraLead}
      extra={extras?.extra}
      extraTail={extras?.extraTail}
      extraActions={extras?.extraActions}
      note={noteSuffix || undefined}
    />
  );

  return (
    <div>
      {!viewOnly && (
      <div className="admin-subtabs" style={S.tabBar} role="tablist" aria-label="통계 보기">
        {STATS_VIEWS.map((view) => (
          <button
            key={view.id}
            type="button"
            role="tab"
            aria-selected={activeView === view.id}
            className={`admin-subtabs__btn${activeView === view.id ? " is-on" : ""}`}
            onClick={() => setActiveView(view.id)}
            style={S.tab(activeView === view.id)}
          >
            <AdminIconLabel Icon={view.Icon}>{view.label}</AdminIconLabel>
          </button>
        ))}
      </div>
      )}

      {err && (
        <div style={{ padding: "8px 12px", marginBottom: 10, borderRadius: 2, background: "var(--eruso-error-bg,#fee2e2)", color: "var(--eruso-error-dark,#991b1b)", fontSize: 12 }}>
          {err}
        </div>
      )}

      {loading && !ops ? (
        <div className="admin-stats-panel" style={{ padding: 32, textAlign: "center", color: "var(--eruso-ink-400,#9CA3AF)" }}>
          불러오는 중...
        </div>
      ) : (
        <>
          {activeView === "period" && (
            <div className="admin-stats-panel" role="tabpanel">
              {periodFilter()}
              <AdminStatGrid style={{ opacity: loading ? 0.6 : 1 }}>
                {[
                  { label: "기간 앱 가입", value: ops?.period_new_users, color: "#0369a1" },
                  { label: "기간 신규 추모관", value: ops?.period_new_rooms, color: "var(--eruso-gold-600,#C7A65B)" },
                  { label: "기간 공개 추모관", value: ops?.period_public_rooms, color: "var(--eruso-success,#10b981)" },
                  { label: "기간 커뮤니티", value: ops?.period_feedback ?? ops?.feedback_total, color: "var(--eruso-ai-light,#8b5cf6)" },
                  { label: "전체 회원(누적)", value: ops?.total_users, color: "var(--eruso-navy-600,#2D5390)" },
                  { label: "유료 회원(현재)", value: ops?.paid_members, color: "#b45309" },
                  { label: "무료 회원(현재)", value: ops?.free_members, color: "#64748b" },
                  { label: "전체 추모관(누적)", value: ops?.total_rooms, color: "#475569" },
                ].map(s => (
                  <AdminStatTile
                    key={s.label}
                    label={s.label}
                    value={s.value ?? "-"}
                    accent={s.color}
                  />
                ))}
              </AdminStatGrid>
              <AdminSection title="기간 커뮤니티 의견 상태">
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                  {Object.keys(fbMap).map(key => (
                    <AdminStatTile
                      key={key}
                      label={fbMap[key]}
                      value={fbByStatus[key] || 0}
                      style={{ minWidth: 100 }}
                    />
                  ))}
                </div>
              </AdminSection>
            </div>
          )}

          {activeView === "plans" && (
            <div className="admin-stats-panel" role="tabpanel">
              {periodFilter()}
              <PlanBreakdownCard
                freeCount={ops?.free_members}
                paidCount={ops?.paid_members}
                breakdown={ops?.plan_breakdown}
              />
            </div>
          )}

          {activeView === "daily" && (
            <div className="admin-stats-panel" role="tabpanel">
              {periodFilter()}
              <div style={{ display: "grid", gridTemplateColumns: "1.2fr 0.8fr", gap: 12 }}>
                <AdminSection title="기간 일별 가입">
                  {daily.length === 0 ? (
                    <AdminEmptyState title="해당 기간 가입 데이터 없음" />
                  ) : (
                    <>
                      <div style={{ ...S.chartWrap, height: 140 }}>
                        {daily.map(d => (
                          <div key={d.date} title={`${d.date}: ${d.count}명`}
                            style={S.bar(d.count / maxCount, "var(--eruso-navy-600,#2D5390)")} />
                        ))}
                      </div>
                      <div style={{ display: "flex", justifyContent: "space-between", fontSize: 10, color: "var(--eruso-ink-400,#9CA3AF)", marginTop: 4 }}>
                        <span>{daily[0]?.date?.slice(5)}</span>
                        <span>{daily[daily.length - 1]?.date?.slice(5)}</span>
                      </div>
                      <div style={{ marginTop: 14 }}>
                        <AdminDataTable caption="일별 가입 상세">
                          <thead>
                            <tr>
                              {[
                                { key: "date", label: "날짜" },
                                { key: "count", label: "가입 수" },
                              ].map((col) => (
                                <AdminSortableTh
                                  key={col.key}
                                  label={col.label}
                                  sortKey={col.key}
                                  activeKey={dailySortKey}
                                  sortDir={dailySortDir}
                                  onSort={toggleDailySort}
                                  style={S.th}
                                  className={col.key === "count" ? "admin-cell-num" : undefined}
                                />
                              ))}
                            </tr>
                          </thead>
                          <tbody>
                            {sortedDaily.map((d) => (
                              <tr key={d.date}>
                                <td className="admin-cell-center" style={S.td}>{d.date}</td>
                                <td className="admin-cell-num" style={{ ...S.td, fontWeight: 700 }}>{d.count}</td>
                              </tr>
                            ))}
                          </tbody>
                        </AdminDataTable>
                      </div>
                    </>
                  )}
                </AdminSection>
                <AdminSection title="기간 요약">
                  <div style={{ display: "grid", gap: 10 }}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
                      <span style={{ fontSize: 13, color: "var(--eruso-ink-500,#6B7280)" }}>앱 가입</span>
                      <strong style={{ fontSize: 20 }}>{ops?.period_new_users ?? 0}</strong>
                    </div>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
                      <span style={{ fontSize: 13, color: "var(--eruso-ink-500,#6B7280)" }}>신규 추모관</span>
                      <strong style={{ fontSize: 20 }}>{ops?.period_new_rooms ?? 0}</strong>
                    </div>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
                      <span style={{ fontSize: 13, color: "var(--eruso-ink-500,#6B7280)" }}>커뮤니티 의견</span>
                      <strong style={{ fontSize: 20 }}>{ops?.period_feedback ?? 0}</strong>
                    </div>
                  </div>
                </AdminSection>
              </div>
            </div>
          )}

          {activeView === "visits" && (
            <div className="admin-stats-panel" role="tabpanel">
              <VisitUrlPanel
                periodFilter={(extras) => periodFilter(undefined, extras)}
                pageVisits={pageVisits}
                loading={loading}
                applied={applied}
                visitKind={visitKind}
                onKindChange={(id) => {
                  setVisitKind(id);
                  loadPeriod(applied.from || dateFrom, applied.to || dateTo, id);
                }}
                visitKindQ={visitKindQ}
                setVisitKindQ={setVisitKindQ}
                visitUrlQ={visitUrlQ}
                setVisitUrlQ={setVisitUrlQ}
                visitKindApplied={visitKindApplied}
                visitUrlApplied={visitUrlApplied}
                onApplyFilter={() => {
                  setVisitKindApplied(visitKindQ);
                  setVisitUrlApplied(visitUrlQ.trim());
                }}
                onResetFilter={() => {
                  setVisitKindQ("");
                  setVisitUrlQ("");
                  setVisitKindApplied("");
                  setVisitUrlApplied("");
                }}
                tabStyle={S.tab}
              />
            </div>
          )}

          {activeView === "users" && (
            <div className="admin-stats-panel" role="tabpanel">
              {periodFilter(undefined, {
                extraTail: (
                  <label className="admin-period-search__kw">
                    <span className="admin-period-search__kw-phrase">키워드 검색</span>
                    <input
                      value={userQ}
                      onChange={(e) => setUserQ(e.target.value)}
                      placeholder="아이디·이름"
                    />
                  </label>
                ),
                extraActions: (
                  <AdminButton type="button" variant="secondary" onClick={() => setUserQ("")}>
                    초기화
                  </AdminButton>
                ),
                onSearch: () => setUserQApplied(userQ.trim()),
              })}
              <AppUsersTab
                dateFrom={applied.from}
                dateTo={applied.to}
                search={userQApplied}
                embedded
              />
            </div>
          )}
        </>
      )}
    </div>
  );
}

export default function CMSAdminPage({ section = "system", board }) {
  const [activeMenu, setActiveMenu] = useState("deposits");
  const currentUser = getCurrentUser({ context: "admin" });
  const meta = section === "community"
    ? SECTION_META.community
    : (SECTION_META[section] || SECTION_META.system);
  const userLabel = currentUser?.name || currentUser?.login_id || "";

  return (
    <AdminPage
      variant="navy"
      className={[
        "admin-cms-page",
        section === "dashboard" ? "admin-cms-page--dash" : "",
        section === "system" ? "admin-system-page" : "",
      ].filter(Boolean).join(" ")}
      title={meta.title}
      sub={`${meta.sub} · ${userLabel} 관리자`}
    >
      {section === "dashboard" && <DashboardTab />}
      {section === "stats" && <StatsTab />}
      {section === "page-visits" && <StatsTab initialView="visits" viewOnly />}
      {section === "community" && <CommunityTab board={board || "all"} />}
      {section === "system" && (
        <SystemSecondaryGate>
          <div
            className="admin-subtabs admin-subtabs--nowrap"
            style={{ ...S.tabBar, flexWrap: "nowrap" }}
            role="tablist"
            aria-label="시스템 관리"
          >
            {SYSTEM_MENUS.map(m => (
              <button
                key={m.id}
                type="button"
                role="tab"
                aria-selected={activeMenu === m.id}
                className={`admin-subtabs__btn${activeMenu === m.id ? " is-on" : ""}`}
                onClick={() => setActiveMenu(m.id)}
                style={S.tab(activeMenu === m.id)}
              >
                <AdminIconLabel Icon={m.Icon}>{m.title}</AdminIconLabel>
              </button>
            ))}
          </div>
          {activeMenu === "deposits" && <DepositConfirmTab />}
          {activeMenu === "decrypt" && <DecryptToolTab />}
          {activeMenu === "members" && <MembersTab />}
          {activeMenu === "billing" && <BillingTab />}
        </SystemSecondaryGate>
      )}
    </AdminPage>
  );
}
