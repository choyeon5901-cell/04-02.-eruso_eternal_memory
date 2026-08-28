import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import API from "../../api";
import AdminSection from "./AdminSection";
import AdminButton from "./AdminButton";
import AdminExcelDownload from "./AdminExcelDownload";
import { downloadAdminExcel } from "../../utils/adminExcel";
import AdminStatChips from "./AdminStatChips";
import AdminEmptyState from "./AdminEmptyState";
import AdminHelpTip from "./AdminHelpTip";
import AdminPeriodFilter from "./AdminPeriodFilter";
import AdminErrorBanner from "./AdminErrorBanner";
import AdminVBars from "./AdminVBars";
import AdminSortableTh from "./AdminSortableTh";
import { rangeForAdminPreset } from "./periodPresets";
import { useTableSort } from "../../hooks/useTableSort";
import { safeWindowOpen } from "../../utils/safeWindowOpen";

const VISIT_DEVICE_SERIES = [
  { key: "pc", label: "PC", color: "#1F3556" },
  { key: "mobile", label: "모바일", color: "#2D5390" },
  { key: "app", label: "앱", color: "#9CA3AF" },
];

const PAGE_KIND_LABEL = {
  homepage: "추모_홈페이지",
  user: "추모서비스_사용자",
  memorial: "추모서비스_공개추모관",
};

function openVisitDetailPopup({ path, pageKind, from, to }) {
  const q = new URLSearchParams({
    path: path || "/",
    page_kind: pageKind || "",
    date_from: from || "",
    date_to: to || "",
  });
  const url = `/admin/page-visits/popup?${q}`;
  const w = Math.min(1100, Math.max(860, (window.screen?.availWidth || 1200) - 80));
  const h = Math.min(820, Math.max(640, (window.screen?.availHeight || 800) - 80));
  const left = Math.max(0, (window.screenX || 0) + ((window.outerWidth || w) - w) / 2);
  const top = Math.max(0, (window.screenY || 0) + ((window.outerHeight || h) - h) / 2);
  const features = [
    "popup=yes",
    `width=${Math.round(w)}`,
    `height=${Math.round(h)}`,
    `left=${Math.round(left)}`,
    `top=${Math.round(top)}`,
    "resizable=yes",
    "scrollbars=yes",
  ].join(",");
  const win = safeWindowOpen(url, "eruso-visit-detail", features);
  if (!win) {
    window.alert("팝업이 차단되었습니다. 브라우저에서 이 사이트의 팝업을 허용해 주세요.");
    return false;
  }
  try { win.focus(); } catch { /* ignore */ }
  return true;
}

const KIND_OPTS = [
  { id: "", label: "전체" },
  { id: "homepage", label: "추모_홈페이지" },
  { id: "user", label: "추모서비스_사용자" },
  { id: "memorial", label: "추모서비스_공개추모관" },
];

function fmtNum(n) {
  return Number(n || 0).toLocaleString("ko-KR");
}

function fmtRate(n) {
  if (n == null || Number.isNaN(Number(n))) return "-";
  return `${Number(n).toFixed(1)}배`;
}

function fmtWhen(raw) {
  return raw ? String(raw).replace("T", " ").slice(0, 19) : "-";
}

function roomLabel(row) {
  const name = String(row?.deceased_name || "").trim();
  const title = String(row?.room_title || "").trim();
  if (name && title && name !== title) return `${name} · ${title}`;
  return name || title || (row?.room_id != null ? `room #${row.room_id}` : "");
}

function referrerText(ref) {
  if (!ref) return "직접";
  const host = String(ref.host || "").trim();
  if (ref.source === "internal" && ref.path) {
    return `내부 ${ref.path}`;
  }
  if (host && ref.label && ref.label !== host) return `${ref.label} · ${host}`;
  return ref.label || host || "직접";
}

function deviceText(dev = {}) {
  return `PC ${fmtNum(dev.pc)} · 모바일 ${fmtNum(dev.mobile)} · 앱 ${fmtNum(dev.app)}`;
}

const VISIT_URL_SORT_COLUMNS = [
  { key: "page_kind", sortValue: (row) => PAGE_KIND_LABEL[row.page_kind] || row.page_kind || "" },
  { key: "visits", sortType: "number" },
  { key: "unique_visitors", sortType: "number" },
  { key: "revisit_rate", sortType: "number" },
  { key: "path" },
  {
    key: "devices",
    sortType: "number",
    sortValue: (row) =>
      Number(row.devices?.pc || 0) + Number(row.devices?.mobile || 0) + Number(row.devices?.app || 0),
  },
  { key: "referrer", sortValue: (row) => referrerText(row.top_referrer) },
  { key: "last_visit_at", sortType: "date" },
  {
    key: "anomaly",
    sortValue: (row) => (row.anomaly ? `${row.anomaly.label || ""} ${row.anomaly.note || ""}`.trim() : ""),
  },
];

const VISIT_ROOM_SORT_COLUMNS = [
  { key: "room", sortValue: (row) => roomLabel(row) },
  { key: "visits", sortType: "number" },
  { key: "unique_visitors", sortType: "number" },
  { key: "revisit_rate", sortType: "number" },
  { key: "path_count", sortType: "number" },
  {
    key: "devices",
    sortType: "number",
    sortValue: (row) =>
      Number(row.devices?.pc || 0) + Number(row.devices?.mobile || 0) + Number(row.devices?.app || 0),
  },
  { key: "last_visit_at", sortType: "date" },
];


function DailyBars({ daily = [], className = "admin-visit-dchart" }) {
  const data = (daily || []).map((d) => ({
    date: d.date,
    count: Number(d.visits || 0),
    pc: Number(d.pc || 0),
    mobile: Number(d.mobile || 0),
    app: Number(d.app || 0),
  }));
  const hasDevices = data.some((d) => d.pc + d.mobile + d.app > 0);
  return (
    <AdminVBars
      className={className}
      data={data}
      title="일별 접속"
      emptyText="기간 데이터가 없습니다"
      color="#2D5390"
      series={hasDevices ? VISIT_DEVICE_SERIES : null}
    />
  );
}

export default function VisitUrlPanel({
  pageVisits,
  loading,
  applied,
  visitKind,
  onKindChange,
  visitKindQ,
  setVisitKindQ,
  visitUrlQ,
  setVisitUrlQ,
  visitKindApplied,
  visitUrlApplied,
  onApplyFilter,
  onResetFilter,
  tabStyle,
  periodFilter,
}) {
  const [listMode, setListMode] = useState("url");
  const [openKey, setOpenKey] = useState("");
  const [dailyMap, setDailyMap] = useState({});
  const [dailyErr, setDailyErr] = useState("");

  const visitRows = useMemo(() => {
    return (pageVisits?.items || []).filter((row) => {
      if (visitKindApplied && row.page_kind !== visitKindApplied) return false;
      if (visitUrlApplied) {
        const q = visitUrlApplied.toLowerCase();
        const hay = [
          row.path,
          row.room_id != null ? `room #${row.room_id}` : "",
          row.room_title,
          row.deceased_name,
          referrerText(row.top_referrer),
        ].join(" ").toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [pageVisits, visitKindApplied, visitUrlApplied]);

  const roomRows = useMemo(() => {
    return (pageVisits?.rooms || []).filter((row) => {
      if (visitUrlApplied) {
        const q = visitUrlApplied.toLowerCase();
        const hay = [
          row.room_title,
          row.deceased_name,
          row.room_id != null ? `room #${row.room_id}` : "",
        ].join(" ").toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [pageVisits, visitUrlApplied]);

  const {
    sortKey: visitSortKey,
    sortDir: visitSortDir,
    toggleSort: toggleVisitSort,
    sortedRows: sortedVisitRows,
  } = useTableSort(visitRows, VISIT_URL_SORT_COLUMNS, {
    defaultKey: "visits",
    defaultDir: "desc",
  });

  const {
    sortKey: roomSortKey,
    sortDir: roomSortDir,
    toggleSort: toggleRoomSort,
    sortedRows: sortedRoomRows,
  } = useTableSort(roomRows, VISIT_ROOM_SORT_COLUMNS, {
    defaultKey: "visits",
    defaultDir: "desc",
  });

  useEffect(() => {
    setOpenKey("");
    setDailyMap({});
    setDailyErr("");
  }, [applied?.from, applied?.to, visitKind]);

  const loadDaily = async (row) => {
    const key = `${row.page_kind}:${row.path}`;
    if (dailyMap[key]) return;
    setDailyErr("");
    try {
      const q = [
        `path=${encodeURIComponent(row.path)}`,
        `page_kind=${encodeURIComponent(row.page_kind || "")}`,
        `date_from=${encodeURIComponent(applied?.from || "")}`,
        `date_to=${encodeURIComponent(applied?.to || "")}`,
      ].join("&");
      const res = await API.get(`/admin/stats/page-visits/daily?${q}`);
      setDailyMap((prev) => ({ ...prev, [key]: res.data || null }));
    } catch {
      setDailyErr("일별 추이를 불러오지 못했습니다.");
    }
  };

  const toggleRow = (row) => {
    const key = `${row.page_kind}:${row.path}`;
    if (openKey === key) {
      setOpenKey("");
      return;
    }
    setOpenKey(key);
    loadDaily(row);
  };

  const exportCsv = () => {
    const from = applied?.from || "";
    const to = applied?.to || "";
    if (listMode === "room") {
      downloadAdminExcel({
        filename: `eruso_visits_rooms_${from}_${to}.csv`,
        headers: ["추모관", "고인", "방ID", "접속수", "접속자수", "재방문율", "URL수", "PC", "모바일", "앱", "최근접속"],
        rows: roomRows.map((r) => [
          r.room_title || "",
          r.deceased_name || "",
          r.room_id ?? "",
          r.visits,
          r.unique_visitors,
          r.revisit_rate ?? "",
          r.path_count,
          r.devices?.pc ?? 0,
          r.devices?.mobile ?? 0,
          r.devices?.app ?? 0,
          fmtWhen(r.last_visit_at),
        ]),
      });
      return;
    }
    downloadAdminExcel({
      filename: `eruso_visits_url_${from}_${to}.csv`,
      headers: ["구분", "접속수", "접속자수", "재방문율", "URL", "추모관", "고인", "PC", "모바일", "앱", "유입", "최근접속", "이상"],
      rows: visitRows.map((r) => [
        PAGE_KIND_LABEL[r.page_kind] || r.page_kind,
        r.visits,
        r.unique_visitors,
        r.revisit_rate ?? "",
        r.path,
        r.room_title || "",
        r.deceased_name || "",
        r.devices?.pc ?? 0,
        r.devices?.mobile ?? 0,
        r.devices?.app ?? 0,
        referrerText(r.top_referrer),
        fmtWhen(r.last_visit_at),
        r.anomaly ? `${r.anomaly.label} ${r.anomaly.note || ""}`.trim() : "",
      ]),
    });
  };

  const summary = pageVisits?.summary || {};

  return (
    <>
      <div className="admin-visit-kinds" role="tablist" aria-label="접속 구분">
        {KIND_OPTS.map((opt) => (
          <button
            key={opt.id || "all"}
            type="button"
            role="tab"
            aria-selected={visitKind === opt.id}
            className={`admin-visit-kinds__btn${visitKind === opt.id ? " is-on" : ""}`}
            onClick={() => onKindChange(opt.id)}
            style={typeof tabStyle === "function" ? tabStyle(visitKind === opt.id) : undefined}
          >
            {opt.label}
          </button>
        ))}
      </div>
      {typeof periodFilter === "function"
        ? periodFilter({
            extraLead: (
              <label className="admin-period-search__kw">
                <span className="admin-period-search__kw-phrase">집계</span>
                <select value={listMode} onChange={(e) => setListMode(e.target.value)}>
                  <option value="url">URL별</option>
                  <option value="room">추모관별 합계</option>
                </select>
              </label>
            ),
            extraTail: (
              <label className="admin-period-search__kw">
                <span className="admin-period-search__kw-phrase">키워드 검색</span>
                <input
                  value={visitUrlQ}
                  onChange={(e) => setVisitUrlQ(e.target.value)}
                  placeholder={listMode === "room" ? "방 이름·고인명" : "경로·방 이름 검색"}
                />
              </label>
            ),
            extraActions: (
              <AdminButton type="button" variant="secondary" onClick={onResetFilter}>
                초기화
              </AdminButton>
            ),
            onSearch: onApplyFilter,
          })
        : periodFilter || null}
      <AdminSection
        count={listMode === "room" ? roomRows.length : visitRows.length}
        action={(
          <>
            <AdminStatChips
              className={[
                "admin-stat-chips--aside",
                `admin-stat-chips--kind-${visitKind || "all"}`,
                loading ? "is-loading" : "",
              ].filter(Boolean).join(" ")}
              items={[
                {
                  id: "revisit",
                  label: [
                    `재방문율 ${fmtRate(summary.revisit_rate)}`,
                    `PC ${fmtNum(summary.pc)}`,
                    `모바일 ${fmtNum(summary.mobile)}`,
                    `앱 ${fmtNum(summary.app)}`,
                    `이상 ${fmtNum(summary.anomaly_count)}건`,
                  ].join(" · "),
                },
              ]}
            />
            <AdminExcelDownload
              onClick={exportCsv}
              disabled={listMode === "room" ? !roomRows.length : !visitRows.length}
            />
          </>
        )}
        title={(
          <span className="admin-section__title-row">
            접속 기록
            <AdminHelpTip label="접속 기록 안내" align="start">
              <p className="admin-help-tip__note" style={{ margin: 0 }}>
                동일 접속자·동일 URL은 1시간 이내 재접속 미집계 · 재방문율은 접속 수÷접속자 수 ·
                URL을 누르면 일별 추이 · 상세보기는 기간별 검색 팝업 · 유입은 이전 페이지 ·
                기기는 PC·모바일·앱 · 공개추모관은 방·고인명으로 합계 · 이상은 일평균 대비 급증·급감
              </p>
            </AdminHelpTip>
          </span>
        )}
      >

        {listMode === "room" ? (
          !pageVisits?.rooms?.length ? (
            <AdminEmptyState title="해당 기간 공개추모관 접속이 없습니다" />
          ) : !roomRows.length ? (
            <AdminEmptyState title="검색 조건에 맞는 추모관이 없습니다" />
          ) : (
            <div style={{ overflowX: "auto" }}>
              <table className="admin-table admin-visit-table">
                <caption className="visually-hidden">공개추모관 접속</caption>
                <thead>
                  <tr>
                    {[
                      { key: "room", label: "추모관" },
                      { key: "visits", label: "접속 수" },
                      { key: "unique_visitors", label: "접속자 수" },
                      { key: "revisit_rate", label: "재방문율" },
                      { key: "path_count", label: "URL 수" },
                      { key: "devices", label: "기기" },
                      { key: "last_visit_at", label: "최근접속" },
                    ].map((col) => (
                      <AdminSortableTh
                        key={col.key}
                        label={col.label}
                        sortKey={col.key}
                        activeKey={roomSortKey}
                        sortDir={roomSortDir}
                        onSort={toggleRoomSort}
                        className={col.key === "visits" || col.key === "unique_visitors" || col.key === "revisit_rate" || col.key === "path_count" ? "is-num" : col.key === "devices" || col.key === "last_visit_at" ? "is-fit" : undefined}
                      />
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {sortedRoomRows.map((row) => (
                    <tr key={row.room_id}>
                      <td>
                        <strong>{roomLabel(row) || `room #${row.room_id}`}</strong>
                      </td>
                      <td className="is-num">{fmtNum(row.visits)}</td>
                      <td className="is-num">{fmtNum(row.unique_visitors)}</td>
                      <td className="is-num">{fmtRate(row.revisit_rate)}</td>
                      <td className="is-num">{fmtNum(row.path_count)}</td>
                      <td className="is-fit admin-visit-devices">{deviceText(row.devices)}</td>
                      <td className="is-fit">{fmtWhen(row.last_visit_at)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        ) : !pageVisits?.items?.length ? (
          <AdminEmptyState title="해당 기간 접속 기록이 없습니다" />
        ) : !visitRows.length ? (
          <AdminEmptyState title="검색 조건에 맞는 기록이 없습니다" />
        ) : (
          <div style={{ overflowX: "auto" }}>
            <table className="admin-table admin-visit-table">
              <caption className="visually-hidden">접속 URL 통계</caption>
              <thead>
                <tr>
                  {[
                    { key: "page_kind", label: "구분", className: "is-kind" },
                    { key: "visits", label: "접속 수", className: "is-num" },
                    { key: "unique_visitors", label: "접속자 수", className: "is-num" },
                    { key: "revisit_rate", label: "재방문율", className: "is-num" },
                    { key: "path", label: "URL", className: "is-url" },
                    { key: "devices", label: "기기", className: "is-fit is-devices" },
                    { key: "referrer", label: "유입", className: "is-fit" },
                    { key: "last_visit_at", label: "최근접속", className: "is-fit is-when" },
                    { key: "anomaly", label: "이상", className: "is-fit is-flag" },
                  ].map((col) => (
                    <AdminSortableTh
                      key={col.key}
                      label={col.label}
                      sortKey={col.key}
                      activeKey={visitSortKey}
                      sortDir={visitSortDir}
                      onSort={toggleVisitSort}
                      className={col.className}
                    />
                  ))}
                </tr>
              </thead>
              <tbody>
                {sortedVisitRows.map((row) => {
                  const key = `${row.page_kind}:${row.path}`;
                  const open = openKey === key;
                  const detail = dailyMap[key];
                  const memorial = roomLabel(row);
                  return (
                    <FragmentRow
                      key={key}
                      row={row}
                      open={open}
                      detail={detail}
                      memorial={memorial}
                      dailyErr={open ? dailyErr : ""}
                      loadingDaily={open && !detail && !dailyErr}
                      onToggle={() => toggleRow(row)}
                      onOpenDetail={() => openVisitDetailPopup({
                        path: row.path,
                        pageKind: row.page_kind,
                        from: applied?.from,
                        to: applied?.to,
                      })}
                    />
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </AdminSection>
    </>
  );
}

function FragmentRow({
  row,
  open,
  detail,
  memorial,
  dailyErr,
  loadingDaily,
  onToggle,
  onOpenDetail,
}) {
  return (
    <>
      <tr className={open ? "is-open" : ""}>
        <td className="is-kind">
          <span className={`admin-visit-kind is-${row.page_kind || "etc"}`}>
            {PAGE_KIND_LABEL[row.page_kind] || row.page_kind}
          </span>
        </td>
        <td className="is-num">{fmtNum(row.visits)}</td>
        <td className="is-num">{fmtNum(row.unique_visitors)}</td>
        <td className="is-num">{fmtRate(row.revisit_rate)}</td>
        <td className="is-url">
          <button type="button" className="admin-visit-path" onClick={onToggle}>
            <code>{row.path}</code>
          </button>
          {memorial ? <span className="admin-visit-room">{memorial}</span> : null}
        </td>
        <td className="is-fit is-devices admin-visit-devices">{deviceText(row.devices)}</td>
        <td className="is-fit">{referrerText(row.top_referrer)}</td>
        <td className="is-fit is-when">{fmtWhen(row.last_visit_at)}</td>
        <td className="is-fit is-flag">
          {row.anomaly ? (
            <span
              className={`admin-visit-anomaly is-${row.anomaly.kind}`}
              title={row.anomaly.note || ""}
            >
              {row.anomaly.label}
            </span>
          ) : (
            "—"
          )}
        </td>
      </tr>
      {open ? (
        <tr className="admin-visit-detail-row">
          <td colSpan={9}>
            <div className="admin-visit-detail">
              <div className="admin-visit-detail__chart">
                {loadingDaily ? (
                  <p className="admin-visit-daily__empty">불러오는 중…</p>
                ) : dailyErr ? (
                  <p className="admin-visit-daily__empty">{dailyErr}</p>
                ) : (
                  <DailyBars daily={detail?.daily || []} />
                )}
              </div>
              <div className="admin-visit-detail__side">
                <button type="button" className="dash-card__more" onClick={onOpenDetail}>
                  상세보기
                </button>
              </div>
            </div>
          </td>
        </tr>
      ) : null}
    </>
  );
}

export function VisitUrlPopupPage() {
  const [sp] = useSearchParams();
  const path = sp.get("path") || "/";
  const pageKind = sp.get("page_kind") || "";
  const qFrom = sp.get("date_from") || "";
  const qTo = sp.get("date_to") || "";
  const seed = /^\d{4}-\d{2}-\d{2}$/.test(qFrom) && /^\d{4}-\d{2}-\d{2}$/.test(qTo)
    ? { from: qFrom, to: qTo }
    : rangeForAdminPreset("30");
  const [preset, setPreset] = useState(qFrom && qTo ? "" : "30");
  const [dateFrom, setDateFrom] = useState(seed.from);
  const [dateTo, setDateTo] = useState(seed.to);
  const [applied, setApplied] = useState(seed);
  const [detail, setDetail] = useState(null);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState("");

  const load = (from, to) => {
    setLoading(true);
    setErr("");
    const q = [
      `path=${encodeURIComponent(path)}`,
      `page_kind=${encodeURIComponent(pageKind)}`,
      `date_from=${encodeURIComponent(from)}`,
      `date_to=${encodeURIComponent(to)}`,
    ].join("&");
    API.get(`/admin/stats/page-visits/daily?${q}`)
      .then((res) => {
        setDetail(res.data || null);
        setApplied({ from, to });
      })
      .catch((e) => {
        const d = e?.response?.data?.detail;
        setErr(typeof d === "string" ? d : e?.message || "접속 상세를 불러오지 못했습니다.");
        setDetail(null);
      })
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load(seed.from, seed.to);
    const prev = document.title;
    document.title = "접속 URL 상세보기";
    return () => { document.title = prev; };
    // 최초 진입만
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [path, pageKind]);

  const handlePreset = (key) => {
    const r = rangeForAdminPreset(key);
    setPreset(key);
    setDateFrom(r.from);
    setDateTo(r.to);
    load(r.from, r.to);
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
    setPreset("");
    load(dateFrom, dateTo);
  };

  const room = detail?.room || {};
  const memorial = roomLabel(room);
  const visits = Number(
    room.visits ?? (detail?.daily?.reduce((s, d) => s + Number(d.visits || 0), 0) || 0)
  );
  const uniq = Number(room.unique_visitors || 0);
  const rate = room.revisit_rate != null ? room.revisit_rate : (uniq ? visits / uniq : null);

  return (
    <div className="admin-visit-popup dash-ops dash-ops--popup">
      <div className="dash-popup-bar">
        <strong>접속 URL 상세보기</strong>
        <button type="button" className="dash-card__more" onClick={() => window.close()}>
          닫기
        </button>
      </div>
      <div className="dash-ops__toolbar">
        <AdminPeriodFilter
          className="dash-ops__filter"
          activePreset={preset}
          onPreset={handlePreset}
          dateFrom={dateFrom}
          dateTo={dateTo}
          onDateFromChange={setDateFrom}
          onDateToChange={setDateTo}
          onSearch={handleSearch}
        />
      </div>
      {err ? <AdminErrorBanner message={err} /> : null}
      <div className="admin-visit-popup__body">
        <p className="admin-visit-popup__path">
          <span className={`admin-visit-kind is-${pageKind || "etc"}`}>
            {PAGE_KIND_LABEL[pageKind] || pageKind || "전체"}
          </span>
          <code>{path}</code>
          {memorial ? <span className="admin-visit-room">{memorial}</span> : null}
        </p>
        <p className="admin-visit-meta">
          적용 기간 <strong>{applied.from} ~ {applied.to}</strong>
          <span aria-hidden="true"> · </span>
          접속 <strong>{fmtNum(visits)}</strong>
          <span aria-hidden="true"> · </span>
          접속자 <strong>{fmtNum(uniq)}</strong>
          <span aria-hidden="true"> · </span>
          재방문율 <strong>{fmtRate(rate)}</strong>
          <span aria-hidden="true"> · </span>
          {deviceText(detail?.devices)}
        </p>
        {loading ? (
          <p className="admin-visit-daily__empty">불러오는 중…</p>
        ) : (
          <>
            <DailyBars daily={detail?.daily || []} className="admin-visit-dchart admin-visit-dchart--popup" />
            <div className="admin-visit-popup__refs">
              <p className="admin-visit-detail__h">유입 경로</p>
              {detail?.referrers?.length ? (
                <ul className="admin-visit-refs">
                  {detail.referrers.map((r) => (
                    <li key={`${r.source}:${r.host}:${r.label}`}>
                      <span>{referrerText(r)}</span>
                      <strong>{fmtNum(r.visits)}</strong>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="admin-visit-daily__empty">유입 기록 없음 (직접 접속)</p>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
