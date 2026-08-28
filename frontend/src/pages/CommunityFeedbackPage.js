/**
 * 의견게시판 — 일반 게시판 형태 (목록 / 상세 / 글쓰기)
 * GET/POST /api/community/feedback
 */
import React, { useCallback, useEffect, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import API from "../api";
import { getCurrentUser } from "../auth";
import { AdminDashPeriodBar, AdminButton, rangeForAdminPreset } from "../components/admin";
import StableModalShell from "../components/StableModalShell";
import UserSiteChrome from "../components/UserSiteChrome";

const CATEGORIES = [
  { value: "feature_request", label: "기능 제안" },
  { value: "bug_report", label: "오류 신고" },
  { value: "ui_ux", label: "UI/UX" },
  { value: "content", label: "콘텐츠" },
  { value: "pricing", label: "요금/결제" },
  { value: "other", label: "기타" },
];

const STATUS_LABEL = {
  pending: "신청",
  reviewing: "검토중",
  accepted: "접수",
  approved: "승인",
  applied: "완료",
  rejected: "반려",
  deferred: "보류",
};

function fmtExpected(iso) {
  if (!iso) return "";
  const raw = String(iso);
  const m = raw.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) return `~${Number(m[2])}/${Number(m[3])}`;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return `~${d.getMonth() + 1}/${d.getDate()}`;
}

function boardStatusText(item) {
  if (!item) return "-";
  if (item.status === "approved") {
    const when = fmtExpected(item.expected_at);
    return when ? `승인 ${when}` : "승인";
  }
  if (item.status === "rejected") {
    const reason = (item.reviewer_note || "").trim();
    if (reason && !reason.startsWith("[AI")) {
      return `반려 (반려사유 : ${reason})`;
    }
    return "반려";
  }
  return STATUS_LABEL[item.status] || item.status;
}

function catLabel(value) {
  return CATEGORIES.find((c) => c.value === value)?.label || value || "-";
}

function authorLabel(item) {
  if (item?.author_label) return item.author_label;
  if (item?.is_member) {
    const name = String(item.author_name || "").trim();
    if (!name || name.startsWith("aes256gcm:")) return "(회)";
    return `${name}(회)`;
  }
  return "익명";
}

function writableAuthorName(name) {
  const text = String(name || "").trim();
  if (!text || text.startsWith("aes256gcm:")) return "";
  return text;
}

function BoardModal({ onClose, titleId, title, children, footer, maxWidth = 640, fixedHeight = false }) {
  return (
    <StableModalShell onClose={onClose} maxWidth={maxWidth} fixedHeight={fixedHeight} zIndex={12000}>
      <div className="admin-detail-modal community-board-modal">
        <button
          type="button"
          className="admin-detail-modal__close"
          onClick={onClose}
          aria-label="닫기"
        >
          ×
        </button>
        <div className="admin-detail-modal__body" {...(titleId ? { "aria-labelledby": titleId } : {})}>
          {title ? (
            <h2 id={titleId} className="admin-detail-modal__title">{title}</h2>
          ) : null}
          {children}
        </div>
        {footer ? <div className="admin-detail-modal__footer">{footer}</div> : null}
      </div>
    </StableModalShell>
  );
}

function fmtDate(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function fmtDateTime(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  const hh = String(d.getHours()).padStart(2, "0");
  const mm = String(d.getMinutes()).padStart(2, "0");
  return `${y}-${m}-${day} ${hh}:${mm}`;
}

const PAGE_SIZE = 12;

function parseFeedbackList(data) {
  if (Array.isArray(data)) return { items: data, total: data.length };
  return {
    items: Array.isArray(data?.items) ? data.items : [],
    total: Number(data?.total) || 0,
  };
}

function visiblePages(current, last) {
  if (last <= 7) return Array.from({ length: last }, (_, i) => i + 1);
  const set = new Set([1, last, current - 1, current, current + 1]);
  return [...set].filter((n) => n >= 1 && n <= last).sort((a, b) => a - b);
}

const BOARD_META = {
  homepage: {
    crumb: "홈페이지 의견게시판",
    title: "홈페이지 의견게시판",
    sub: "홈페이지에서 남긴 의견입니다. 등록하면 바로 게시판에 표시되고, 담당자가 검토합니다.",
    homeTo: "/",
    homeLabel: "이루소",
    basePath: "/community",
  },
  user: {
    crumb: "게시판",
    title: "게시판",
    sub: "추모서비스 이용 중 남긴 글입니다. 등록하면 바로 게시판에 표시되고, 담당자가 검토합니다.",
    homeTo: "/home",
    homeLabel: "추모서비스",
    basePath: "/my/community",
  },
};

const STYLE_ID = "community-board-ui-v9";
const STYLE_CSS = `
.community-board-page { font-size: 16px; line-height: 1.55; }
.community-board-page .community-board-table-wrap { overflow-x: hidden; }
.community-board-page .community-board-table.admin-data-table {
  width: 100%;
  min-width: 0;
  max-width: 100%;
  table-layout: fixed;
  font-size: 16px;
  line-height: 1.55;
}
.community-board-page .community-board-table.admin-data-table th,
.community-board-page .community-board-table.admin-data-table td {
  white-space: normal;
  word-break: keep-all;
  overflow-wrap: anywhere;
  line-height: 1.55;
  vertical-align: middle;
  font-size: 16px;
}
.community-board-page .community-board-table.admin-data-table th {
  font-size: 14px;
  text-align: center;
}
.community-board-page .community-board-table.admin-data-table .admin-cell-wrap,
.community-board-page .community-board-table.admin-data-table td.admin-cell-wrap {
  max-width: none;
  text-align: left;
}
.community-board-page .community-board-table.admin-data-table td.admin-cell-right {
  text-align: right;
  font-variant-numeric: tabular-nums;
}
.community-board-page .community-board-table.admin-data-table td.admin-cell-center {
  text-align: center;
}
.community-board-page .community-board-field {
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin-bottom: 14px;
  min-width: 0;
}
.community-board-page .community-board-field label {
  font-size: 16px;
  font-weight: 700;
  color: #1F3556;
  line-height: 1.5;
}
.community-board-req { color: #C25450; font-weight: 800; margin-left: 2px; }
.community-board-opt { font-size: 14px; font-weight: 600; color: #6B7280; margin-left: 6px; }
.community-board-page .community-board-field input,
.community-board-page .community-board-field select,
.community-board-page .community-board-field textarea {
  width: 100%;
  min-width: 0;
  box-sizing: border-box;
  font-size: 16px;
  line-height: 1.55;
  font-family: inherit;
}
.community-board-page .admin-period-bar-slot {
  position: sticky;
  top: 56px;
  z-index: 8;
  margin: 0;
  font-size: 13px;
  line-height: 1.2;
  overflow-x: visible;
}
.community-board-page .dash-ops__toolbar--page {
  overflow-x: visible;
}
.community-board-page .dash-ops__filter.admin-period-search--extra {
  overflow-x: visible;
}
.community-board-page .dash-ops__filter.admin-period-search--extra .admin-period-search__main {
  grid-template-rows: 32px 32px;
  overflow-x: hidden;
}
.community-board-page .dash-ops__filter.admin-period-search--extra .admin-period-search__left {
  width: max-content;
  max-width: 100%;
  min-width: 0;
}
.community-board-page .dash-ops__filter.admin-period-search--extra .admin-period-search__period,
.community-board-page .dash-ops__filter.admin-period-search--extra .admin-period-search__dates {
  overflow: visible;
  max-width: 100%;
}
.community-board-page .dash-ops__filter.admin-period-search--extra .admin-period-search__extra {
  width: 0;
  min-width: 100%;
  max-width: 100%;
  height: 32px;
  min-height: 32px;
  overflow: visible;
}
.community-board-page .dash-ops__filter.admin-period-search--extra .admin-period-search__extra-fields {
  flex-wrap: nowrap;
  height: 32px;
  overflow: visible;
}
.community-board-page .dash-ops__filter.admin-period-search--extra .admin-period-search__lead .admin-period-search__kw,
.community-board-page .dash-ops__filter.admin-period-search--extra .admin-period-search__tail .admin-period-search__kw {
  grid-template-columns: max-content 12rem;
}
.community-board-page .dash-ops__filter.admin-period-search--extra .admin-period-search__tail .admin-period-search__kw input {
  width: 12rem;
  min-width: 12rem;
}
.community-board-head {
  display: flex;
  justify-content: space-between;
  align-items: flex-end;
  gap: 16px;
}
.community-board-detail-meta {
  margin: 0 0 16px;
}
.community-board-detail-meta__badge {
  margin-bottom: 10px;
}
.community-board-detail-meta__list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.community-board-detail-meta__list li {
  display: flex;
  align-items: baseline;
  gap: 10px;
  font-size: 15px;
  line-height: 1.65;
  color: #4B5563;
}
.community-board-detail-meta__list .label {
  flex: 0 0 56px;
  font-weight: 700;
  color: #6B7280;
}
.community-board-detail-meta__list .value {
  flex: 1 1 auto;
  min-width: 0;
  word-break: keep-all;
}
.community-board-modal .admin-detail-modal__body {
  flex: 0 1 auto;
}
.community-board-modal .admin-detail-modal__footer {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
  flex-wrap: wrap;
}
form.community-board-modal {
  height: 100%;
  min-height: 0;
}
@media (max-width: 720px) {
  .community-board-desktop { display: none !important; }
  .community-board-mobile { display: block !important; }
  .community-board-mobile > button:last-child { border-bottom: 1px solid #E5E7EB !important; }
  .community-board-page main {
    padding-top: 16px !important;
    padding-bottom: 40px !important;
  }
  .community-board-head {
    flex-direction: column;
    align-items: stretch;
    gap: 12px;
    margin-bottom: 14px !important;
    padding-bottom: 12px !important;
  }
  .community-board-head .community-board-sub {
    line-height: 1.75;
    word-break: keep-all;
  }
  .community-board-head__actions {
    display: flex;
    justify-content: flex-end;
  }
  .community-board-page .community-board-bottom-actions {
    display: none !important;
  }
  .community-board-page .admin-period-bar-slot {
    position: static;
    top: auto;
    margin-bottom: 10px;
  }
  .community-board-page .dash-ops__toolbar--page {
    border-radius: 2px;
    padding: 12px 10px;
  }
  .community-board-page .dash-ops__filter.admin-period-search--extra {
    flex-direction: column;
    align-items: stretch;
    gap: 10px;
    --admin-search-field-gap: 8px;
  }
  .community-board-page .dash-ops__filter.admin-period-search--extra .admin-period-search__main {
    display: flex;
    flex-direction: column;
    gap: 10px;
    width: 100%;
    overflow: visible;
  }
  .community-board-page .dash-ops__filter.admin-period-search--extra .admin-period-search__left {
    width: 100%;
    max-width: 100%;
    height: auto;
    gap: 10px;
  }
  .community-board-page .dash-ops__filter.admin-period-search--extra .admin-period-search__period {
    flex-direction: column;
    align-items: stretch;
    width: 100%;
    max-width: 100%;
    height: auto;
    gap: 10px;
  }
  .community-board-page .dash-ops__filter.admin-period-search--extra .admin-period-search__presets {
    width: 100%;
    max-width: 100%;
    min-width: 0;
    overflow-x: auto;
    overflow-y: hidden;
    flex-wrap: nowrap;
    -webkit-overflow-scrolling: touch;
    scrollbar-width: none;
    height: auto;
    padding-bottom: 2px;
  }
  .community-board-page .dash-ops__filter.admin-period-search--extra .admin-period-search__presets::-webkit-scrollbar {
    display: none;
  }
  .community-board-page .dash-ops__filter.admin-period-search--extra .admin-period-search__dates {
    flex-wrap: wrap;
    width: 100%;
    height: auto;
    gap: 8px;
  }
  .community-board-page .dash-ops__filter .admin-period-search__dates label {
    flex: 1 1 calc(50% - 4px);
    min-width: 0;
    height: auto;
    line-height: 1.3;
  }
  .community-board-page .dash-ops__filter .admin-period-search__dates input[type="date"] {
    flex: 1 1 auto;
    width: 100%;
    min-width: 0;
    max-width: none;
    height: 40px;
  }
  .community-board-page .dash-ops__filter.admin-period-search--extra .admin-period-search__extra {
    width: 100%;
    min-width: 0;
    height: auto;
  }
  .community-board-page .dash-ops__filter.admin-period-search--extra .admin-period-search__extra-fields {
    display: block;
    width: 100%;
    height: auto;
  }
  .community-board-page .dash-ops__filter.admin-period-search--extra .admin-period-search__extra-fields > label {
    display: flex;
    flex-direction: column;
    align-items: stretch;
    gap: 4px;
    width: 100%;
    min-width: 0;
    height: auto;
    line-height: 1.35;
    white-space: normal;
  }
  .community-board-page .dash-ops__filter.admin-period-search--extra .admin-period-search__lead,
  .community-board-page .dash-ops__filter.admin-period-search--extra .admin-period-search__tail {
    width: 100%;
    max-width: 100%;
    justify-self: stretch;
  }
  .community-board-page .dash-ops__filter.admin-period-search--extra .admin-period-search__lead .admin-period-search__kw,
  .community-board-page .dash-ops__filter.admin-period-search--extra .admin-period-search__tail .admin-period-search__kw {
    display: flex;
    flex-direction: column;
    align-items: stretch;
    width: 100%;
    max-width: none;
    height: auto;
    grid-template-columns: unset;
  }
  .community-board-page .dash-ops__filter.admin-period-search--extra .admin-period-search__lead .admin-period-search__kw-phrase,
  .community-board-page .dash-ops__filter.admin-period-search--extra .admin-period-search__tail .admin-period-search__kw-phrase {
    line-height: 1.35;
    text-align: left;
    font-size: 12px;
    height: auto;
  }
  .community-board-page .dash-ops__filter.admin-period-search--extra .admin-period-search__lead select,
  .community-board-page .dash-ops__filter.admin-period-search--extra .admin-period-search__tail input,
  .community-board-page .dash-ops__filter.admin-period-search--extra .admin-period-search__extra-fields select {
    width: 100%;
    min-width: 0;
    height: 40px;
    max-height: 40px;
    font-size: 14px;
    line-height: normal;
  }
  .community-board-page .dash-ops__filter .admin-period-search__submit {
    width: 100%;
    flex-direction: row;
    align-items: stretch;
    gap: 8px;
  }
  .community-board-page .dash-ops__filter .admin-period-search__submit .admin-btn {
    flex: 1 1 50%;
    height: 44px;
    min-height: 44px;
  }
  .community-board-modal .admin-detail-modal__body {
    padding: 18px 16px 12px;
    padding-right: 48px;
  }
  .community-board-modal .admin-detail-modal__title {
    font-size: 17px;
    line-height: 1.45;
    margin-bottom: 14px;
  }
  .community-board-modal .admin-detail-modal__footer {
    padding: 12px 16px 16px;
  }
  .community-board-modal .admin-detail-modal__footer button {
    flex: 1 1 calc(50% - 4px);
    min-width: 0;
  }
}
@media (min-width: 721px) {
  .community-board-desktop { display: block !important; }
  .community-board-mobile { display: none !important; }
  .community-board-page .dash-ops__toolbar--page {
    padding: 10px 12px;
  }
}
.community-board-row:hover { background: #EEF2F7; }
`;

export default function CommunityFeedbackPage({ board = "homepage" }) {
  const location = useLocation();
  const navigate = useNavigate();
  const user = getCurrentUser({ context: "user" }) || getCurrentUser();
  const meta = BOARD_META[board] || BOARD_META.homepage;
  const basePath = meta.basePath || "/community";
  const rest = location.pathname.slice(basePath.length).replace(/^\//, "");
  const writeMode = rest === "write";
  const detailId = /^\d+$/.test(rest) ? Number(rest) : null;

  const [list, setList] = useState([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [keywordQ, setKeywordQ] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [periodKey, setPeriodKey] = useState("");
  const [applied, setApplied] = useState({
    category: "all",
    title: "",
    status: "all",
    date_from: "",
    date_to: "",
  });
  const [doneMsg, setDoneMsg] = useState("");
  const [unlockPassword, setUnlockPassword] = useState("");
  const [unlockError, setUnlockError] = useState("");
  const [unlocking, setUnlocking] = useState(false);

  const [category, setCategory] = useState("feature_request");
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [guestName, setGuestName] = useState(() => writableAuthorName(user?.name));
  const [guestPassword, setGuestPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [detailItem, setDetailItem] = useState(null);

  useEffect(() => {
    if (typeof document === "undefined") return undefined;
    document.querySelectorAll('style[id^="community-board-ui-"]').forEach((node) => {
      if (node.id !== STYLE_ID) node.remove();
    });
    let el = document.getElementById(STYLE_ID);
    if (!el) {
      el = document.createElement("style");
      el.id = STYLE_ID;
      document.head.appendChild(el);
    }
    el.textContent = STYLE_CSS;
    return undefined;
  }, []);

  const load = useCallback(async (pageOverride) => {
    const pageNum = Number.isFinite(pageOverride) ? pageOverride : page;
    setLoading(true);
    try {
      const params = {
        board,
        skip: (pageNum - 1) * PAGE_SIZE,
        limit: PAGE_SIZE,
      };
      if (applied.category && applied.category !== "all") params.category = applied.category;
      if (applied.title) params.title = applied.title;
      if (applied.status && applied.status !== "all") {
        params.status = applied.status;
        params.board_status = applied.status;
      }
      if (applied.date_from) params.date_from = applied.date_from;
      if (applied.date_to) params.date_to = applied.date_to;
      const res = await API.get("/community/feedback", {
        params,
        skipAuthRedirect: true,
      });
      const parsed = parseFeedbackList(res.data);
      setList(parsed.items);
      setTotal(parsed.total);
    } catch {
      setList([]);
      setTotal(0);
    } finally {
      setLoading(false);
    }
  }, [board, page, applied]);

  useEffect(() => {
    load();
  }, [load]);

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageItems = list;
  const pagerPages = visiblePages(safePage, totalPages);

  useEffect(() => {
    if (page > totalPages) setPage(totalPages);
  }, [page, totalPages]);

  useEffect(() => {
    if (!detailId) {
      setDetailItem(null);
      return undefined;
    }
    const found = list.find((item) => item.id === detailId);
    if (found) setDetailItem(found);

    let cancelled = false;
    API.get(`/community/feedback/${detailId}`, { skipAuthRedirect: true })
      .then((res) => {
        if (!cancelled) setDetailItem(res.data || null);
      })
      .catch(() => {
        /* 목록에 있으면 유지, 없으면 비움 */
        if (!cancelled && !found) setDetailItem(null);
      });
    return () => { cancelled = true; };
  }, [detailId, list]);

  const selected = detailItem && detailItem.id === detailId ? detailItem : (list.find((item) => item.id === detailId) || null);

  const mode = writeMode ? "write" : detailId ? "detail" : "list";

  const goList = () => {
    navigate(basePath, { replace: true });
    setError("");
    setUnlockPassword("");
    setUnlockError("");
  };

  const goDetail = (id) => {
    setDoneMsg("");
    setUnlockPassword("");
    setUnlockError("");
    navigate(`${basePath}/${id}`);
  };

  const goWrite = () => {
    setDoneMsg("");
    setError("");
    navigate(`${basePath}/write`);
  };

  const applySearch = (nextDates) => {
    const from = nextDates?.from ?? dateFrom;
    const to = nextDates?.to ?? dateTo;
    setPage(1);
    setApplied({
      category: categoryFilter,
      title: keywordQ.trim(),
      status: statusFilter,
      date_from: from,
      date_to: to,
    });
  };

  const handleSearch = (e) => {
    e?.preventDefault?.();
    applySearch();
  };

  const handlePeriodPreset = (key) => {
    const r = rangeForAdminPreset(key);
    setPeriodKey(key);
    setDateFrom(r.from);
    setDateTo(r.to);
    applySearch({ from: r.from, to: r.to });
  };

  const handleReset = () => {
    setCategoryFilter("all");
    setKeywordQ("");
    setStatusFilter("all");
    setDateFrom("");
    setDateTo("");
    setPeriodKey("");
  };

  const handleUnlock = async (e) => {
    e?.preventDefault?.();
    if (!detailId) return;
    setUnlockError("");
    setUnlocking(true);
    try {
      const res = await API.post(
        `/community/feedback/${detailId}/unlock`,
        { password: unlockPassword },
        { skipAuthRedirect: true }
      );
      setDetailItem(res.data || null);
      setUnlockPassword("");
    } catch (err) {
      setUnlockError(err?.response?.data?.detail || "비밀번호가 일치하지 않습니다.");
    } finally {
      setUnlocking(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setDoneMsg("");
    if (!title.trim() || title.trim().length < 2) {
      setError("제목을 2자 이상 입력해 주세요.");
      return;
    }
    if (!content.trim() || content.trim().length < 5) {
      setError("내용을 5자 이상 입력해 주세요.");
      return;
    }
    if (!guestName.trim()) {
      setError("이름을 입력해 주세요.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await API.post(
        "/community/feedback",
        {
          category,
          title: title.trim(),
          content: content.trim(),
          guest_name: guestName.trim(),
          guest_password: guestPassword.trim() || undefined,
          board,
        },
        { skipAuthRedirect: true }
      );
      setTitle("");
      setContent("");
      setGuestPassword("");
      setDoneMsg("등록됐습니다. 게시판에서 확인할 수 있습니다.");
      setPage(1);
      await load(1);
      const newId = res?.data?.id;
      if (newId) navigate(`${basePath}/${newId}`, { replace: true });
      else navigate(basePath, { replace: true });
    } catch (err) {
      setError(
        err?.response?.data?.detail ||
          err?.message ||
          "등록에 실패했습니다. 잠시 후 다시 시도해 주세요."
      );
    } finally {
      setSubmitting(false);
    }
  };

  const isUserBoard = board === "user";

  return (
    <UserSiteChrome
      enabled={isUserBoard}
      activeKey="community"
      className="community-board-page"
      heroTitle={meta.title}
      heroSubtitle={meta.sub}
      heroEyebrow="COMMUNITY"
    >
    <div className="community-board-page" style={S.page}>
      {!isUserBoard && (
      <header id="primary-nav" style={S.topBar}>
        <div style={S.topInner}>
          <Link to={meta.homeTo} style={S.homeLink}>{meta.homeLabel}</Link>
          <span style={S.topSep}>/</span>
          <span style={S.topCurrent}>{meta.crumb}</span>
        </div>
      </header>
      )}

      <main id="main-content" tabIndex={-1} style={S.main}>
        {!isUserBoard && (
        <div className="community-board-head" style={S.boardHead}>
          <div>
            <h1 style={S.h1}>{meta.title}</h1>
            <p className="community-board-sub" style={S.sub}>{meta.sub}</p>
          </div>
          <div className="community-board-head__actions">
            <button type="button" style={S.btnWrite} onClick={goWrite}>
              글쓰기
            </button>
          </div>
        </div>
        )}
        {isUserBoard && (
        <div className="community-board-head" style={{ ...S.boardHead, marginTop: 8 }}>
          <div className="community-board-head__actions" style={{ marginLeft: "auto" }}>
            <button type="button" style={S.btnWrite} onClick={goWrite}>
              글쓰기
            </button>
          </div>
        </div>
        )}

        {doneMsg && <div style={S.alertOk} role="status">{doneMsg}</div>}

        <AdminDashPeriodBar
          activePreset={periodKey}
          onPreset={handlePeriodPreset}
          dateFrom={dateFrom}
          dateTo={dateTo}
          onDateFromChange={(v) => { setPeriodKey(""); setDateFrom(v); }}
          onDateToChange={(v) => { setPeriodKey(""); setDateTo(v); }}
          onSearch={handleSearch}
          extraLead={
            <label className="admin-period-search__kw">
              <span className="admin-period-search__kw-phrase">분류</span>
              <select value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)}>
                <option value="all">전체</option>
                {CATEGORIES.map((c) => (
                  <option key={c.value} value={c.value}>{c.label}</option>
                ))}
              </select>
            </label>
          }
          extra={
            <label className="admin-period-search__kw">
              <span className="admin-period-search__kw-phrase">상태</span>
              <select
                name="board_status"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
              >
                <option value="all">전체</option>
                {Object.entries(STATUS_LABEL).map(([k, v]) => (
                  <option key={k} value={k}>{v}</option>
                ))}
              </select>
            </label>
          }
          extraTail={
            <label className="admin-period-search__kw">
              <span className="admin-period-search__kw-phrase">키워드 검색</span>
              <input
                value={keywordQ}
                onChange={(e) => setKeywordQ(e.target.value)}
                placeholder="제목 검색"
              />
            </label>
          }
          extraActions={
            <AdminButton type="button" variant="secondary" onClick={handleReset}>
              초기화
            </AdminButton>
          }
        />

        <div style={S.toolbar}>
          <span style={S.count}>총 {total.toLocaleString("ko-KR")}건</span>
        </div>

        <div className="community-board-desktop community-board-table-wrap" style={S.tableWrap}>
          <table className="admin-data-table community-board-table">
            <caption className="visually-hidden">의견 목록</caption>
            <thead>
              <tr>
                <th scope="col" style={{ width: "8%" }}>번호</th>
                <th scope="col" style={{ width: "12%" }}>분류</th>
                <th scope="col">제목</th>
                <th scope="col" style={{ width: "12%" }}>작성자</th>
                <th scope="col" style={{ width: "14%" }}>작성일</th>
                <th scope="col" style={{ width: "16%" }}>상태</th>
                <th scope="col" style={{ width: "8%" }}>공감</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={7} className="admin-cell-center" style={S.empty}>불러오는 중…</td>
                </tr>
              ) : pageItems.length === 0 ? (
                <tr>
                  <td colSpan={7} className="admin-cell-center" style={S.empty}>아직 등록된 글이 없습니다.</td>
                </tr>
              ) : (
                pageItems.map((item, idx) => {
                  const no = total - ((safePage - 1) * PAGE_SIZE + idx);
                  return (
                    <tr
                      key={item.id}
                      className="community-board-row"
                      style={S.tr}
                      onClick={() => goDetail(item.id)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          goDetail(item.id);
                        }
                      }}
                      tabIndex={0}
                      role="link"
                    >
                      <td className="admin-cell-center">{no}</td>
                      <td className="admin-cell-center">
                        <span style={S.catBadge}>{catLabel(item.category)}</span>
                      </td>
                      <td className="admin-cell-wrap">
                        {item.has_password ? "🔒 " : ""}
                        {item.public_reply ? "[답변] " : ""}
                        {item.title}
                      </td>
                      <td className="admin-cell-center">{authorLabel(item)}</td>
                      <td className="admin-cell-center">{fmtDate(item.created_at)}</td>
                      <td className="admin-cell-center">{boardStatusText(item)}</td>
                      <td className="admin-cell-right">{item.upvotes ?? 0}</td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        <div className="community-board-mobile" style={S.mobileList}>
          {loading ? (
            <div style={S.emptyBox}>불러오는 중…</div>
          ) : pageItems.length === 0 ? (
            <div style={S.emptyBox}>아직 등록된 글이 없습니다.</div>
          ) : (
            pageItems.map((item, idx) => {
              const no = total - ((safePage - 1) * PAGE_SIZE + idx);
              return (
                <button
                  key={item.id}
                  type="button"
                  style={S.mobileItem}
                  onClick={() => goDetail(item.id)}
                >
                  <div style={S.mobileTop}>
                    <span style={S.catBadge}>{catLabel(item.category)}</span>
                    <span style={S.mobileMeta}>{fmtDate(item.created_at)}</span>
                  </div>
                  <div style={S.mobileTitle}>
                    <span style={S.mobileNo}>{no}.</span> {item.has_password ? "🔒 " : ""}{item.public_reply ? "[답변] " : ""}{item.title}
                  </div>
                  <div style={S.mobileBottom}>
                    <span>{authorLabel(item)}</span>
                    <span>{boardStatusText(item)} · 공감 {item.upvotes ?? 0}</span>
                  </div>
                </button>
              );
            })
          )}
        </div>

        {totalPages > 1 && (
          <div style={S.pager}>
            <button
              type="button"
              style={S.pageBtn}
              disabled={safePage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              이전
            </button>
            {pagerPages.map((n, idx) => (
              <React.Fragment key={n}>
                {idx > 0 && n - pagerPages[idx - 1] > 1 ? <span style={S.pageEllipsis}>…</span> : null}
                <button
                  type="button"
                  style={n === safePage ? S.pageBtnOn : S.pageBtn}
                  onClick={() => setPage(n)}
                >
                  {n}
                </button>
              </React.Fragment>
            ))}
            <button
              type="button"
              style={S.pageBtn}
              disabled={safePage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            >
              다음
            </button>
          </div>
        )}

        <div className="community-board-bottom-actions" style={S.bottomActions}>
          <button type="button" style={S.btnWrite} onClick={goWrite}>
            글쓰기
          </button>
        </div>
      </main>

      {mode === "detail" && (
        <BoardModal
          onClose={goList}
          titleId="community-detail-title"
          title={selected?.title || "글 상세"}
          footer={(
            <>
              <button type="button" style={S.btnSecondary} onClick={goList}>닫기</button>
              <button type="button" style={S.btnWrite} onClick={goWrite}>글쓰기</button>
            </>
          )}
        >
          {!selected && !loading ? (
            <p style={{ ...S.emptyBox, border: "none" }}>글을 찾을 수 없습니다.</p>
          ) : selected ? (
            <>
              <div className="community-board-detail-meta">
                <div className="community-board-detail-meta__badge">
                  <span style={S.catBadge}>{catLabel(selected.category)}</span>
                </div>
                <ul className="community-board-detail-meta__list">
                  <li>
                    <span className="label">작성자</span>
                    <span className="value">{authorLabel(selected)}</span>
                  </li>
                  <li>
                    <span className="label">작성일</span>
                    <span className="value">{fmtDateTime(selected.created_at)}</span>
                  </li>
                  <li>
                    <span className="label">상태</span>
                    <span className="value">{boardStatusText(selected)}</span>
                  </li>
                  <li>
                    <span className="label">공감</span>
                    <span className="value">{selected.upvotes ?? 0}</span>
                  </li>
                </ul>
              </div>
              {selected.content_locked ? (
                <form onSubmit={handleUnlock} className="community-board-field">
                  <p style={{ margin: "0 0 10px", fontSize: 16, color: "#4B5563", lineHeight: 1.55 }}>
                    비밀번호가 있는 글입니다. 비밀번호를 입력하면 내용과 답변을 확인할 수 있습니다.
                  </p>
                  <label htmlFor="community-unlock-password">비밀번호</label>
                  <input
                    id="community-unlock-password"
                    type="password"
                    value={unlockPassword}
                    onChange={(e) => setUnlockPassword(e.target.value)}
                    style={S.input}
                    autoComplete="current-password"
                    required
                  />
                  {unlockError ? <p style={S.error} role="alert">{unlockError}</p> : null}
                  <button type="submit" style={{ ...S.btnWrite, marginTop: 10 }} disabled={unlocking}>
                    {unlocking ? "확인 중…" : "내용 확인"}
                  </button>
                </form>
              ) : (
                <>
                  <div style={S.detailBody}>{selected.content}</div>
                  {selected.public_reply ? (
                    <div style={S.replyBox} role="region" aria-label="운영 답변글">
                      <div style={S.replyHead}>
                        <span style={S.replyBadge}>답변</span>
                        <span style={S.replyMeta}>
                          운영자
                          {selected.replied_at ? ` · ${fmtDateTime(selected.replied_at)}` : ""}
                        </span>
                      </div>
                      <div style={S.replyBody}>{selected.public_reply}</div>
                    </div>
                  ) : null}
                </>
              )}
              {(!selected.content_locked && (selected.ai_summary
                || (selected.status === "approved" && selected.expected_at)
                || (selected.status === "rejected"
                  && selected.reviewer_note
                  && !String(selected.reviewer_note).startsWith("[AI 자동처리]")
                  && !selected.public_reply))) && (
                <div style={S.detailNote}>
                  {selected.ai_summary && (
                    <p style={S.noteLine}><strong>요약</strong> {selected.ai_summary}</p>
                  )}
                  {selected.status === "approved" && selected.expected_at && (
                    <p style={S.noteLine}><strong>적용예상시간</strong> {fmtExpected(selected.expected_at)}</p>
                  )}
                  {selected.status === "rejected"
                    && selected.reviewer_note
                    && !String(selected.reviewer_note).startsWith("[AI 자동처리]")
                    && !selected.public_reply && (
                    <p style={S.noteLine}><strong>반려사유</strong> {selected.reviewer_note}</p>
                  )}
                </div>
              )}
            </>
          ) : (
            <p style={{ ...S.emptyBox, border: "none" }}>불러오는 중…</p>
          )}
        </BoardModal>
      )}

      {mode === "write" && (
        <StableModalShell onClose={goList} maxWidth={640} fixedHeight zIndex={12000}>
          <form className="admin-detail-modal community-board-modal" onSubmit={handleSubmit}>
            <button
              type="button"
              className="admin-detail-modal__close"
              onClick={goList}
              aria-label="닫기"
            >
              ×
            </button>
            <div className="admin-detail-modal__body" aria-labelledby="community-write-title">
              <h2 id="community-write-title" className="admin-detail-modal__title">의견 등록</h2>
              <p style={{ margin: "0 0 16px", fontSize: 16, color: "#4B5563", lineHeight: 1.55 }}>
                등록하면 바로 게시판에 표시됩니다. 담당자가 검토합니다.
              </p>
              <div className="community-board-field">
                <label htmlFor="community-write-category">분류</label>
                <select
                  id="community-write-category"
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  style={S.input}
                >
                  {CATEGORIES.map((c) => (
                    <option key={c.value} value={c.value}>{c.label}</option>
                  ))}
                </select>
              </div>
              <div className="community-board-field">
                <label htmlFor="community-write-name">
                  이름 <span className="community-board-req" aria-hidden="true">*</span>
                  <span className="visually-hidden">필수</span>
                </label>
                <input
                  id="community-write-name"
                  value={guestName}
                  onChange={(e) => setGuestName(e.target.value)}
                  style={S.input}
                  placeholder="이름 또는 닉네임"
                  autoComplete="name"
                  required
                  maxLength={100}
                />
              </div>
              <div className="community-board-field">
                <label htmlFor="community-write-password">
                  비밀번호 <span className="community-board-opt">(선택)</span>
                </label>
                <input
                  id="community-write-password"
                  type="password"
                  value={guestPassword}
                  onChange={(e) => setGuestPassword(e.target.value)}
                  style={S.input}
                  placeholder="내용을 확인할 때 사용합니다"
                  autoComplete="new-password"
                  maxLength={64}
                />
              </div>
              <div className="community-board-field">
                <label htmlFor="community-write-title-input">제목</label>
                <input
                  id="community-write-title-input"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  style={S.input}
                  placeholder="제목을 입력하세요"
                  maxLength={200}
                />
              </div>
              <div className="community-board-field">
                <label htmlFor="community-write-content">내용</label>
                <textarea
                  id="community-write-content"
                  value={content}
                  onChange={(e) => setContent(e.target.value)}
                  style={S.textarea}
                  placeholder="내용을 입력하세요"
                  maxLength={2000}
                />
              </div>
              {error && <p style={S.error} role="alert">{error}</p>}
            </div>
            <div className="admin-detail-modal__footer">
              <button type="button" style={S.btnSecondary} onClick={goList}>취소</button>
              <button type="submit" style={S.btnWrite} disabled={submitting}>
                {submitting ? "등록 중…" : "등록"}
              </button>
            </div>
          </form>
        </StableModalShell>
      )}
    </div>
    </UserSiteChrome>
  );
}

const S = {
  page: {
    minHeight: "100vh",
    background: "#f3f4f6",
    fontFamily: "'Noto Sans KR', 'Malgun Gothic', sans-serif",
    color: "#111827",
    fontSize: 16,
    lineHeight: 1.55,
  },
  topBar: {
    background: "#1F3556",
    borderBottom: "3px solid #C7A65B",
  },
  topInner: {
    maxWidth: 960,
    margin: "0 auto",
    padding: "12px 16px",
    display: "flex",
    alignItems: "center",
    gap: 8,
    fontSize: 13,
  },
  homeLink: {
    color: "#FAF8F5",
    textDecoration: "none",
    fontWeight: 700,
  },
  topSep: { color: "rgba(255,255,255,0.35)" },
  topCurrent: { color: "#C7A65B", fontWeight: 700 },
  main: {
    maxWidth: 960,
    margin: "0 auto",
    padding: "24px 16px 56px",
  },
  boardHead: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "flex-end",
    gap: 16,
    marginBottom: 16,
    paddingBottom: 14,
    borderBottom: "2px solid #1F3556",
  },
  h1: {
    margin: 0,
    fontSize: 24,
    fontWeight: 800,
    color: "#1F3556",
    letterSpacing: "-0.02em",
  },
  sub: {
    margin: "6px 0 0",
    fontSize: 16,
    color: "#4B5563",
    lineHeight: 1.55,
  },
  btnWrite: {
    border: "none",
    borderRadius: 2,
    background: "#1F3556",
    color: "#fff",
    fontSize: 16,
    fontWeight: 700,
    padding: "10px 18px",
    minHeight: 44,
    cursor: "pointer",
    whiteSpace: "nowrap",
    lineHeight: 1.5,
  },
  btnSecondary: {
    border: "1px solid #D1D5DB",
    borderRadius: 2,
    background: "#fff",
    color: "#374151",
    fontSize: 16,
    fontWeight: 600,
    padding: "10px 18px",
    minHeight: 44,
    cursor: "pointer",
    lineHeight: 1.5,
  },
  alertOk: {
    background: "#ECFDF5",
    border: "1px solid #A7F3D0",
    color: "#065F46",
    padding: "10px 14px",
    borderRadius: 2,
    marginBottom: 12,
    fontSize: 14,
    fontWeight: 600,
  },
  toolbar: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 12,
    marginBottom: 10,
    flexWrap: "wrap",
  },
  filterRow: {
    display: "flex",
    flexWrap: "wrap",
    gap: 6,
  },
  filter: {
    border: "1px solid #E5E7EB",
    background: "#fff",
    color: "#4B5563",
    borderRadius: 2,
    padding: "8px 12px",
    minHeight: 44,
    fontSize: 14,
    fontWeight: 600,
    cursor: "pointer",
    lineHeight: 1.5,
  },
  filterOn: {
    border: "1px solid #1F3556",
    background: "#1F3556",
    color: "#fff",
    borderRadius: 2,
    padding: "8px 12px",
    minHeight: 44,
    fontSize: 14,
    fontWeight: 700,
    cursor: "pointer",
    lineHeight: 1.5,
  },
  count: { fontSize: 16, color: "#6B7280", fontWeight: 600 },
  tableWrap: {
    background: "#fff",
    border: "none",
    borderTop: "2px solid #1F3556",
    overflowX: "hidden",
  },
  table: {
    width: "100%",
    minWidth: 0,
    borderCollapse: "collapse",
    tableLayout: "fixed",
  },
  th: {
    background: "#E8E2D6",
    borderBottom: "1px solid rgba(31, 53, 86, 0.14)",
    padding: "11px 8px",
    fontSize: 14,
    fontWeight: 700,
    color: "#374151",
    textAlign: "center",
    lineHeight: 1.55,
  },
  tr: {
    cursor: "pointer",
    borderBottom: "1px solid #F3F4F6",
  },
  tdCenter: {
    padding: "12px 8px",
    fontSize: 16,
    color: "#4B5563",
    textAlign: "center",
    verticalAlign: "middle",
    lineHeight: 1.55,
    wordBreak: "keep-all",
    overflowWrap: "anywhere",
  },
  tdTitle: {
    padding: "12px 10px",
    fontSize: 16,
    color: "#111827",
    fontWeight: 600,
    textAlign: "left",
    verticalAlign: "middle",
    lineHeight: 1.55,
    wordBreak: "keep-all",
    overflowWrap: "anywhere",
  },
  empty: {
    padding: "48px 16px",
    textAlign: "center",
    color: "#9CA3AF",
    fontSize: 16,
    lineHeight: 1.55,
  },
  catBadge: {
    display: "inline-block",
    fontSize: 11,
    fontWeight: 700,
    color: "#1F3556",
    background: "#EEF2FF",
    borderRadius: 2,
    padding: "2px 6px",
    whiteSpace: "nowrap",
  },
  mobileList: {
    display: "none",
    background: "#fff",
    borderTop: "2px solid #1F3556",
  },
  mobileItem: {
    width: "100%",
    textAlign: "left",
    background: "#fff",
    border: "1px solid #E5E7EB",
    borderBottom: "none",
    padding: "14px 14px",
    cursor: "pointer",
    fontFamily: "inherit",
  },
  mobileTop: {
    display: "flex",
    justifyContent: "space-between",
    marginBottom: 6,
  },
  mobileMeta: { fontSize: 12, color: "#9CA3AF" },
  mobileTitle: {
    fontSize: 15,
    fontWeight: 700,
    color: "#111827",
    lineHeight: 1.55,
    wordBreak: "keep-all",
  },
  mobileNo: { color: "#9CA3AF", fontWeight: 600 },
  mobileBottom: {
    marginTop: 8,
    display: "flex",
    justifyContent: "space-between",
    gap: 8,
    fontSize: 12,
    color: "#6B7280",
    lineHeight: 1.5,
    flexWrap: "wrap",
  },
  emptyBox: {
    background: "#fff",
    border: "1px solid #E5E7EB",
    padding: "48px 16px",
    textAlign: "center",
    color: "#9CA3AF",
    fontSize: 14,
  },
  pager: {
    display: "flex",
    justifyContent: "center",
    gap: 4,
    marginTop: 16,
    flexWrap: "wrap",
  },
  pageEllipsis: {
    minWidth: 20,
    color: "#9CA3AF",
    fontSize: 14,
    lineHeight: "34px",
  },
  pageBtn: {
    minWidth: 34,
    height: 34,
    border: "1px solid #E5E7EB",
    background: "#fff",
    color: "#374151",
    borderRadius: 2,
    fontSize: 13,
    fontWeight: 600,
    cursor: "pointer",
  },
  pageBtnOn: {
    minWidth: 34,
    height: 34,
    border: "1px solid #1F3556",
    background: "#1F3556",
    color: "#fff",
    borderRadius: 2,
    fontSize: 13,
    fontWeight: 700,
    cursor: "pointer",
  },
  bottomActions: {
    display: "flex",
    justifyContent: "flex-end",
    marginTop: 16,
  },
  panel: {
    background: "#fff",
    border: "1px solid #E5E7EB",
    borderTop: "2px solid #1F3556",
    padding: "0 0 20px",
  },
  detailHead: {
    padding: "20px 20px 14px",
    borderBottom: "1px solid #E5E7EB",
  },
  detailTitle: {
    margin: "10px 0 0",
    fontSize: 20,
    fontWeight: 800,
    color: "#111827",
    lineHeight: 1.4,
  },
  detailMeta: {
    margin: "0 0 16px",
    display: "flex",
    flexWrap: "wrap",
    gap: "8px 16px",
    fontSize: 16,
    color: "#4B5563",
    lineHeight: 1.55,
  },
  detailBody: {
    padding: "0 0 16px",
    fontSize: 16,
    lineHeight: 1.6,
    color: "#1F2937",
    whiteSpace: "pre-wrap",
    minHeight: 80,
    wordBreak: "keep-all",
    overflowWrap: "anywhere",
  },
  replyBox: {
    margin: "0 0 16px",
    padding: "14px 16px",
    background: "rgba(31,53,86,0.04)",
    border: "1.5px solid rgba(31,53,86,0.18)",
    borderLeft: "4px solid #1F3556",
    borderRadius: 2,
  },
  replyHead: {
    display: "flex",
    alignItems: "center",
    gap: 10,
    marginBottom: 10,
    flexWrap: "wrap",
  },
  replyBadge: {
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    padding: "3px 10px",
    borderRadius: 2,
    background: "#1F3556",
    color: "#FAF8F5",
    fontSize: 12,
    fontWeight: 700,
    letterSpacing: "0.02em",
  },
  replyMeta: {
    fontSize: 13,
    color: "#6B7280",
    fontWeight: 600,
  },
  replyBody: {
    fontSize: 16,
    lineHeight: 1.65,
    color: "#1F2937",
    whiteSpace: "pre-wrap",
    wordBreak: "keep-all",
    overflowWrap: "anywhere",
  },
  detailNote: {
    margin: "0",
    padding: "14px 16px",
    background: "#F9FAFB",
    border: "1px solid #E5E7EB",
    borderRadius: 2,
    fontSize: 16,
    color: "#4B5563",
    lineHeight: 1.6,
  },
  noteLine: { margin: "0 0 6px" },
  detailActions: {
    display: "flex",
    justifyContent: "flex-end",
    gap: 8,
    padding: "16px 20px 0",
  },
  writeTitle: {
    margin: 0,
    padding: "18px 20px",
    fontSize: 18,
    fontWeight: 800,
    color: "#1F3556",
    borderBottom: "1px solid #E5E7EB",
  },
  formTable: {
    width: "100%",
    borderCollapse: "collapse",
  },
  formTh: {
    width: 96,
    background: "#F9FAFB",
    borderBottom: "1px solid #E5E7EB",
    padding: "14px 12px",
    fontSize: 13,
    fontWeight: 700,
    color: "#374151",
    textAlign: "center",
    verticalAlign: "middle",
  },
  formTd: {
    borderBottom: "1px solid #E5E7EB",
    padding: "10px 12px",
  },
  input: {
    width: "100%",
    boxSizing: "border-box",
    border: "1px solid #D1D5DB",
    borderRadius: 2,
    padding: "10px 12px",
    fontSize: 16,
    lineHeight: 1.55,
    fontFamily: "inherit",
    outline: "none",
  },
  textarea: {
    width: "100%",
    boxSizing: "border-box",
    border: "1px solid #D1D5DB",
    borderRadius: 2,
    padding: "12px",
    fontSize: 16,
    lineHeight: 1.55,
    fontFamily: "inherit",
    outline: "none",
    minHeight: 180,
    resize: "vertical",
    lineHeight: 1.6,
  },
  error: {
    margin: "12px 20px 0",
    color: "#B91C1C",
    fontSize: 14,
    fontWeight: 600,
  },
};
