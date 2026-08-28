import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import API from "../../api";
import AdminPeriodFilter from "./AdminPeriodFilter";
import AdminErrorBanner from "./AdminErrorBanner";
import VBars from "./AdminVBars";
import { ADMIN_PERIOD_DEFAULT_KEY, rangeForAdminPreset } from "./periodPresets";
import { safeWindowOpen } from "../../utils/safeWindowOpen";

const CARD_TITLES = {
  tribute: "헌화",
  visits: "방문",
  rooms: "추모관",
  jesa: "제사당",
  revenue: "매출",
  funeral: "부고장",
  columbarium: "봉안당",
  urls: "접속 URL 통계",
  notify: "알림발송",
};

const PAGE_KIND_LABEL = {
  homepage: "추모_홈페이지",
  user: "추모서비스_사용자",
  memorial: "추모서비스_공개추모관",
};

function openDashPopup(cardId, from, to, extra = {}) {
  const q = new URLSearchParams({ date_from: from, date_to: to });
  Object.entries(extra).forEach(([k, v]) => {
    if (v) q.set(k, v);
  });
  const url = `/admin/dashboard/popup/${encodeURIComponent(cardId)}?${q}`;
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
  const win = safeWindowOpen(url, `eruso-dash-${cardId}`, features);
  if (!win) {
    window.alert("팝업이 차단되었습니다. 브라우저에서 이 사이트의 팝업을 허용해 주세요.");
    return false;
  }
  try { win.focus(); } catch { /* ignore */ }
  return true;
}

function fmtNum(n) {
  return Number(n || 0).toLocaleString("ko-KR");
}

function fmtWon(n) {
  const v = Number(n || 0);
  if (v >= 1000000) return `₩${(v / 1000000).toFixed(1)}M`;
  if (v >= 10000) return `₩${Math.round(v / 10000)}만`;
  return `₩${v.toLocaleString("ko-KR")}`;
}

const TRIBUTE_SERIES = [
  { key: "flower", label: "꽃", color: "#A68B00" },
  { key: "candle", label: "촛불", color: "#7A1F1F" },
  { key: "incense", label: "향", color: "#7A5C12" },
];

const JESA_SERIES = [
  { key: "general", label: "일반", color: "#2D5390" },
  { key: "premium", label: "프리미엄", color: "#9CA3AF" },
  { key: "3d", label: "3D 프리미엄", color: "#2F5D50" },
];

const REVENUE_SERIES = [
  { key: "plan", label: "구독", color: "#1F3556" },
  { key: "jesa", label: "제사당", color: "#2D5390" },
  { key: "point", label: "포인트", color: "#9CA3AF" },
];

function eachYmd(from, to) {
  if (!from || !to) return [];
  const [ys, ms, ds] = String(from).split("-").map(Number);
  const [ye, me, de] = String(to).split("-").map(Number);
  if (!ys || !ye) return [];
  const out = [];
  const cur = new Date(ys, (ms || 1) - 1, ds || 1);
  const last = new Date(ye, (me || 1) - 1, de || 1);
  if (Number.isNaN(cur.getTime()) || Number.isNaN(last.getTime()) || cur > last) {
    return [];
  }
  while (cur <= last) {
    const y = cur.getFullYear();
    const m = String(cur.getMonth() + 1).padStart(2, "0");
    const d = String(cur.getDate()).padStart(2, "0");
    out.push(`${y}-${m}-${d}`);
    cur.setDate(cur.getDate() + 1);
  }
  return out;
}

function mergeDaily(from, to, rows = [], keys = []) {
  const map = Object.fromEntries((rows || []).map((r) => [r.date, r]));
  const days = eachYmd(from, to);
  if (!days.length) return rows || [];
  return days.map((date) => {
    const src = map[date] || {};
    const item = { ...src, date };
    if (keys.length) {
      item.count = 0;
      keys.forEach((k) => {
        item[k] = Number(src[k] || 0);
        item.count += item[k];
      });
    } else if (item.count == null) {
      item.count = 0;
    }
    return item;
  });
}

function HBars({ items = [], unit = "건" }) {
  const max = Math.max(...items.map((x) => Number(x.value || 0)), 1);
  return (
    <ul className="dash-hbars">
      <li className="dash-hbars__head">
        <span>항목</span>
        <span />
        <span>{unit}</span>
        <span>비율</span>
      </li>
      {items.map((x) => {
        const v = Number(x.value || 0);
        const pct = x.pct != null ? x.pct : Math.round((v / max) * 100);
        return (
          <li key={x.label}>
            <span className="dash-hbars__label">{x.label}</span>
            <div className="dash-hbars__track">
              <div
                className="dash-hbars__fill"
                style={{ width: `${Math.max(pct, v ? 4 : 0)}%`, background: x.color }}
              />
            </div>
            <span className="dash-hbars__val">{x.display ?? fmtNum(v)}</span>
            <span className="dash-hbars__pct">{pct}%</span>
          </li>
        );
      })}
    </ul>
  );
}

function Donut({ used = 0, unused = 0, label = "사용", compact = false }) {
  const total = used + unused;
  const pct = total ? Math.round((used / total) * 100) : 0;
  const r = 36;
  const c = 2 * Math.PI * r;
  const dash = (pct / 100) * c;
  return (
    <div className={["dash-donut", compact ? "dash-donut--compact" : ""].filter(Boolean).join(" ")}>
      <svg viewBox="0 0 96 96" aria-label={label}>
        <circle cx="48" cy="48" r={r} fill="none" stroke="rgba(31,53,86,0.12)" strokeWidth="10" />
        <circle
          cx="48"
          cy="48"
          r={r}
          fill="none"
          stroke="var(--eruso-navy-600,#2D5390)"
          strokeWidth="10"
          strokeDasharray={`${dash} ${c - dash}`}
          strokeLinecap="round"
          transform="rotate(-90 48 48)"
        />
        <text x="48" y="46" textAnchor="middle" fontSize="14" fontWeight="800" fill="#1F3556">{pct}%</text>
        <text x="48" y="60" textAnchor="middle" fontSize="8" fill="#9CA3AF">{label}</text>
      </svg>
      {compact ? null : (
        <div className="dash-donut__legend">
          <span><i className="is-used" />사용<strong>{fmtNum(used)}</strong></span>
          <span><i className="is-free" />빈 칸<strong>{fmtNum(unused)}</strong></span>
        </div>
      )}
    </div>
  );
}

const SIDO_OPTIONS = [
  "서울특별시", "부산광역시", "대구광역시", "인천광역시", "광주광역시",
  "대전광역시", "울산광역시", "세종특별자치시", "경기도", "강원특별자치도",
  "충청북도", "충청남도", "전북특별자치도", "전라남도", "경상북도",
  "경상남도", "제주특별자치도",
];

function DashCard({ title, cardId, tone, children, onView, hideView, className = "" }) {
  const cls = ["dash-card", tone ? `dash-card--${tone}` : "", className].filter(Boolean).join(" ");
  return (
    <section className={cls}>
      <div className="dash-card__body">{children}</div>
      <footer className="dash-card__foot">
        <h3>{title}</h3>
        {!hideView && cardId && onView ? (
          <button type="button" className="dash-card__more" onClick={() => onView(cardId)}>
            보기
          </button>
        ) : null}
      </footer>
    </section>
  );
}

function CardKpis({ items = [] }) {
  return (
    <div className="dash-card__kpis">
      {items.map((x) => (
        <div key={x.label} className="dash-card__kpi" title={x.hint || undefined}>
          <span>{x.label}</span>
          <strong>{x.value}</strong>
        </div>
      ))}
    </div>
  );
}

export function DashboardPopupPage() {
  const { card } = useParams();
  const [sp] = useSearchParams();
  const from = sp.get("date_from") || "";
  const to = sp.get("date_to") || "";
  return (
    <DashboardTab
      popupCard={CARD_TITLES[card] ? card : "tribute"}
      initialFrom={/^\d{4}-\d{2}-\d{2}$/.test(from) ? from : undefined}
      initialTo={/^\d{4}-\d{2}-\d{2}$/.test(to) ? to : undefined}
      initialColName={sp.get("name") || ""}
      initialColSido={sp.get("sido") || ""}
    />
  );
}

export default function DashboardTab({
  popupCard,
  initialFrom,
  initialTo,
  initialColName,
  initialColSido,
} = {}) {
  const initial = rangeForAdminPreset(ADMIN_PERIOD_DEFAULT_KEY);
  const [preset, setPreset] = useState(initialFrom && initialTo ? "" : "14");
  const [dateFrom, setDateFrom] = useState(initialFrom || initial.from);
  const [dateTo, setDateTo] = useState(initialTo || initial.to);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [colName, setColName] = useState(initialColName || "");
  const [colNameQ, setColNameQ] = useState(initialColName || "");
  const [colSido, setColSido] = useState(initialColSido || "");
  const [colZone, setColZone] = useState("");
  const [colFloor, setColFloor] = useState("");
  const [colQ, setColQ] = useState("");
  const [colDetail, setColDetail] = useState(null);
  const [colLoading, setColLoading] = useState(false);
  const [colErr, setColErr] = useState("");
  const [colFloorsOverflow, setColFloorsOverflow] = useState(false);
  const colFloorsWrapRef = useRef(null);

  const loadColumbarium = useCallback((opts = {}) => {
    const name = (opts.name ?? "").trim();
    const sido = (opts.sido ?? "").trim();
    const zone = (opts.zone ?? "").trim();
    const floor = (opts.floor ?? "").trim();
    const q = (opts.q ?? "").trim();
    setColLoading(true);
    setColErr("");
    const params = new URLSearchParams();
    if (name && name !== "(미지정)") params.set("name", name);
    if (sido) params.set("sido", sido);
    if (zone) params.set("zone", zone);
    if (floor) params.set("floor", floor);
    if (q) params.set("q", q);
    API.get(`/admin/stats/columbarium-detail?${params.toString()}`)
      .then((res) => {
        setColDetail(res.data);
        if (res.data?.name && res.data.name !== "(미지정)") {
          setColName(res.data.name);
        }
      })
      .catch((e) => {
        const d = e?.response?.data?.detail;
        setColErr(typeof d === "string" ? d : e?.message || "봉안당 상세를 불러오지 못했습니다.");
        setColDetail(null);
      })
      .finally(() => setColLoading(false));
  }, []);

  const searchFacility = (e) => {
    e?.preventDefault?.();
    setColZone("");
    setColFloor("");
    setColQ("");
    loadColumbarium({ name: colNameQ, sido: colSido });
  };

  const resetFacility = () => {
    setColSido("");
    setColNameQ("");
    setColName("");
    setColZone("");
    setColFloor("");
    setColQ("");
    loadColumbarium({});
  };

  const searchRooms = (e) => {
    e?.preventDefault?.();
    loadColumbarium({
      name: colName || colNameQ,
      sido: colSido,
      zone: colZone,
      floor: colFloor,
      q: colQ,
    });
  };

  const load = useCallback((from, to) => {
    setLoading(true);
    setError("");
    const q = new URLSearchParams({ date_from: from, date_to: to });
    API.get(`/admin/stats/dashboard?${q.toString()}`)
      .then((res) => setData(res.data))
      .catch((e) => {
        const d = e?.response?.data?.detail;
        setError(typeof d === "string" ? d : e?.message || "대시보드를 불러오지 못했습니다.");
        setData(null);
      })
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    load(dateFrom, dateTo);
  }, [load, dateFrom, dateTo]);

  useEffect(() => {
    if (!popupCard) return undefined;
    const prev = document.title;
    document.title = `${CARD_TITLES[popupCard] || "대시보드"} 크게 보기`;
    return () => { document.title = prev; };
  }, [popupCard]);

  const handleView = (cardId) => openDashPopup(cardId, dateFrom, dateTo, {
    name: cardId === "columbarium" ? colName : "",
    sido: cardId === "columbarium" ? colSido : "",
  });
  const showCard = (id) => !popupCard || popupCard === id;

  const handlePreset = (key) => {
    const r = rangeForAdminPreset(key);
    setPreset(key);
    setDateFrom(r.from);
    setDateTo(r.to);
  };

  const handleSearch = (e) => {
    e?.preventDefault?.();
    setPreset("");
    load(dateFrom, dateTo);
  };

  const tribute = data?.tribute || {};
  const visits = data?.visits || {};
  const rooms = data?.rooms || {};
  const jesa = data?.jesa || {};
  const funeral = data?.funeral || {};
  const revenue = data?.revenue || {};
  const pageVisits = data?.page_visits || {};
  const notify = data?.notify || {};
  const columbarium = data?.columbarium || [];
  const notifyRows = notify.types || [];
  const notifyChannelRows = notify.channels || [];
  const urlTop = pageVisits.top || [];
  const urlKindItems = [
    { label: "추모_홈페이지", value: pageVisits.homepage || 0, color: "#0369a1" },
    { label: "추모서비스_사용자", value: pageVisits.user || 0, color: "#9CA3AF" },
    { label: "추모서비스_공개추모관", value: pageVisits.memorial || 0, color: "#2D5390" },
  ];
  const urlKindTotal = urlKindItems.reduce((s, x) => s + x.value, 0) || 1;

  const offeringPeriod = tribute.period?.offering ?? 0;
  const offeringAll = tribute.all?.offering ?? 0;
  const tributeItems = useMemo(() => {
    const period = tribute.period || {};
    const total = period.offering || 1;
    return [
      { label: "꽃", value: period.flower || 0, color: "#A68B00", pct: Math.round(((period.flower || 0) / total) * 100) },
      { label: "촛불", value: period.candle || 0, color: "#7A1F1F", pct: Math.round(((period.candle || 0) / total) * 100) },
      { label: "향", value: period.incense || 0, color: "#7A5C12", pct: Math.round(((period.incense || 0) / total) * 100) },
    ];
  }, [tribute]);

  const jesaBySvc = jesa.by_service || {};
  const jesaSvcRows = [
    { key: "general", label: "일반" },
    { key: "premium", label: "프리미엄" },
    { key: "3d", label: "3D 프리미엄" },
  ].map((row) => ({
    ...row,
    ...(jesaBySvc[row.key] || {}),
  }));

  const funeralTotal = funeral.total || 0;
  const funeralItems = [
    {
      label: "공개",
      value: funeral.published || 0,
      color: "#2D5390",
      pct: funeralTotal ? Math.round(((funeral.published || 0) / funeralTotal) * 100) : 0,
    },
    {
      label: "비공개",
      value: funeral.draft || 0,
      color: "#9CA3AF",
      pct: funeralTotal ? Math.round(((funeral.draft || 0) / funeralTotal) * 100) : 0,
    },
  ];

  const gross = revenue.gross_revenue || 0;
  const revenueItems = [
    {
      label: "구독",
      value: revenue.plan_revenue || 0,
      display: fmtWon(revenue.plan_revenue),
      color: "#1F3556",
      pct: gross ? Math.round(((revenue.plan_revenue || 0) / gross) * 100) : 0,
    },
    {
      label: "제사당",
      value: revenue.jesa_revenue || 0,
      display: fmtWon(revenue.jesa_revenue),
      color: "#2D5390",
      pct: gross ? Math.round(((revenue.jesa_revenue || 0) / gross) * 100) : 0,
    },
    {
      label: "포인트",
      value: revenue.point_revenue || 0,
      display: fmtWon(revenue.point_revenue),
      color: "#9CA3AF",
      pct: gross ? Math.round(((revenue.point_revenue || 0) / gross) * 100) : 0,
    },
  ];

  const colUsed = colDetail?.used ?? 0;
  const colUnused = colDetail?.unused ?? 0;
  const colCap = colDetail?.capacity;
  const colFloors = colDetail?.floors || [];
  const colFloorTotal = colFloors.reduce(
    (acc, f) => {
      acc.used += Number(f.used || 0);
      acc.public += Number(f.public || 0);
      acc.private += Number(f.private || 0);
      acc.unused += Number(f.unused || 0);
      acc.capacity += Number(f.capacity || 0);
      return acc;
    },
    { used: 0, public: 0, private: 0, unused: 0, capacity: 0 }
  );
  colFloorTotal.rate = colFloorTotal.capacity
    ? Math.round((colFloorTotal.used / colFloorTotal.capacity) * 100)
    : 0;
  const sidoList = colDetail?.sido_list?.length ? colDetail.sido_list : SIDO_OPTIONS;
  const noSidoFilter = !colSido && !colNameQ;

  useEffect(() => {
    if (colDetail || colLoading) return undefined;
    if (initialColName || initialColSido) {
      loadColumbarium({ name: initialColName, sido: initialColSido });
      return undefined;
    }
    const first = columbarium.find((c) => c.name && c.name !== "(미지정)");
    if (!first) return undefined;
    setColName(first.name);
    loadColumbarium({ name: first.name });
    return undefined;
  }, [columbarium, colDetail, colLoading, loadColumbarium, initialColName, initialColSido]);

  useEffect(() => {
    const el = colFloorsWrapRef.current;
    if (!el || popupCard) {
      setColFloorsOverflow(false);
      return undefined;
    }
    const check = () => setColFloorsOverflow(el.scrollHeight > el.clientHeight + 2);
    check();
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(check) : null;
    ro?.observe(el);
    return () => ro?.disconnect();
  }, [colFloors, popupCard, colDetail]);

  return (
    <div className={["dash-ops", popupCard ? "dash-ops--popup" : ""].filter(Boolean).join(" ")}>
      {popupCard ? (
        <div className="dash-popup-bar">
          <strong>{CARD_TITLES[popupCard]} 크게 보기</strong>
          <button type="button" className="dash-card__more" onClick={() => window.close()}>
            닫기
          </button>
        </div>
      ) : null}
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

      {error ? <AdminErrorBanner message={error} /> : null}

      <div className="dash-grid">
        {showCard("rooms") ? (
        <DashCard title="추모관" cardId="rooms" onView={handleView} hideView={!!popupCard}>
          <CardKpis
            items={[
              { label: "기간 개설", value: fmtNum(rooms.opened_period), hint: "선택한 기간에 새로 만든 추모관" },
              { label: "전체", value: fmtNum(rooms.total), hint: "운영 중인 추모관 전체" },
            ]}
          />
          <p className="dash-card__caption">개설현황</p>
          <HBars
            items={[
              {
                label: "공개",
                value: rooms.public || 0,
                color: "#2D5390",
                pct: rooms.total ? Math.round(((rooms.public || 0) / rooms.total) * 100) : 0,
              },
              {
                label: "비공개",
                value: rooms.private || 0,
                color: "#9CA3AF",
                pct: rooms.total ? Math.round(((rooms.private || 0) / rooms.total) * 100) : 0,
              },
            ]}
          />
          <VBars
            data={rooms.daily}
            color="#1F3556"
            emptyText={
              rooms.total
                ? `이 기간 개설 0건 · 전체 ${fmtNum(rooms.total)}관`
                : "기간 데이터 없음"
            }
          />
        </DashCard>
        ) : null}

        {showCard("columbarium") ? (
        <DashCard title="봉안당" cardId="columbarium" className="dash-card--columb" onView={handleView} hideView={!!popupCard}>
          <form className="dash-columb-bar" onSubmit={searchFacility}>
            <button
              type="button"
              className={["dash-columb-bar__all", noSidoFilter ? "is-on" : ""].filter(Boolean).join(" ")}
              onClick={resetFacility}
            >
              전체
            </button>
            <select
              value={colSido}
              onChange={(e) => setColSido(e.target.value)}
              aria-label="시도선택"
            >
              <option value="">시도선택</option>
              {sidoList.map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
            <input
              type="search"
              value={colNameQ}
              onChange={(e) => setColNameQ(e.target.value)}
              placeholder="시설명 입력"
              aria-label="시설명 입력"
            />
            <button type="submit" className="admin-btn admin-btn--primary admin-btn--md">검색</button>
            <button type="button" className="admin-btn admin-btn--ghost admin-btn--md" onClick={resetFacility}>
              초기화
            </button>
          </form>

          {colErr ? <AdminErrorBanner message={colErr} /> : null}

          <div className="dash-columb-body">
            <div className="dash-columb-fac">
              <span className="dash-columb-fac__name">
                {colDetail?.name && colDetail.name !== "(미지정)" ? colDetail.name : (colLoading ? "불러오는 중…" : "\u00a0")}
              </span>
              <div className="dash-hbars__track">
                <div
                  className="dash-hbars__fill"
                  style={{
                    width: `${Math.max(
                      colCap ? Math.round((colUsed / colCap) * 100) : 0,
                      colUsed ? 4 : 0
                    )}%`,
                    background: "#2D5390",
                  }}
                />
              </div>
              <strong>
                {`${fmtNum(colUsed)}/${fmtNum(colCap ?? 0)}`}
              </strong>
            </div>
            <div className="dash-columb-split">
              <Donut used={colUsed} unused={colUnused} label="사용" compact />
              <div className="dash-columb-floors-panel">
                <div className="dash-columb-floors-wrap" ref={colFloorsWrapRef}>
                  <table className="dash-columb-floors">
                    <caption className="visually-hidden">봉안당 층별 사용</caption>
                    <thead>
                      <tr>
                        <th rowSpan={2} className="is-zone">구분</th>
                        <th rowSpan={2} className="is-rate">사용률</th>
                        <th colSpan={3} className="dash-columb-floors__grp-h is-use-grp">사용건수</th>
                        <th rowSpan={2}>분양가능</th>
                      </tr>
                      <tr>
                        <th className="dash-columb-floors__grp-h is-use-grp">전체</th>
                        <th className="dash-columb-floors__grp-h is-use-grp">공개</th>
                        <th className="dash-columb-floors__grp-h is-use-grp">비공개</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr className="dash-columb-floors__total">
                        <td className="is-zone">전체</td>
                        <td className="is-rate">{colFloors.length ? `${colFloorTotal.rate}%` : ""}</td>
                        <td className="is-use-grp">{colFloors.length ? fmtNum(colFloorTotal.used) : ""}</td>
                        <td className="is-use-grp">{colFloors.length ? fmtNum(colFloorTotal.public) : ""}</td>
                        <td className="is-use-grp">{colFloors.length ? fmtNum(colFloorTotal.private) : ""}</td>
                        <td>{colFloors.length ? fmtNum(colFloorTotal.unused) : ""}</td>
                      </tr>
                      {colFloors.length === 0
                        ? Array.from({ length: 6 }, (_, i) => (
                          <tr key={`empty-${i}`} className="is-empty">
                            <th scope="row" className="is-zone">{"\u00a0"}</th>
                            <td className="is-rate" />
                            <td className="is-use-grp" />
                            <td className="is-use-grp" />
                            <td className="is-use-grp" />
                            <td />
                          </tr>
                        ))
                        : colFloors.map((f) => {
                          const cap = Number(f.capacity || 0);
                          const used = Number(f.used || 0);
                          const rate = cap ? Math.round((used / cap) * 100) : 0;
                          return (
                            <tr key={`${f.zone}-${f.floor}`}>
                              <th scope="row" className="is-zone">{f.zone}동 {f.floor}층</th>
                              <td className="is-rate">{rate}%</td>
                              <td className="is-use-grp">{fmtNum(used)}</td>
                              <td className="is-use-grp">{fmtNum(f.public)}</td>
                              <td className="is-use-grp">{fmtNum(f.private)}</td>
                              <td>{fmtNum(f.unused)}</td>
                            </tr>
                          );
                        })}
                    </tbody>
                  </table>
                </div>
                {!popupCard && colFloorsOverflow ? (
                  <div className="dash-columb-ellipsis" aria-hidden="true">···</div>
                ) : null}
              </div>
            </div>
          </div>
        </DashCard>
        ) : null}

        {showCard("visits") ? (
        <DashCard title="방문" cardId="visits" onView={handleView} hideView={!!popupCard}>
          <CardKpis
            items={[
              { label: "기간", value: fmtNum(visits.period), hint: "선택한 기간에 추모관이 열린 횟수" },
              {
                label: "방문자",
                value: fmtNum(visits.unique_period),
                hint: "선택한 기간에 추모관을 연 서로 다른 기기 수. 같은 브라우저는 1명으로 칩니다.",
              },
              { label: "누적", value: fmtNum(visits.all), hint: "추모관 방문 횟수 전체 합계" },
            ]}
          />
          <p className="dash-card__caption">방문자: 같은 기기 = 기간 안 1명</p>
          <VBars data={visits.daily} color="#2D5390" />
        </DashCard>
        ) : null}

        {showCard("tribute") ? (
        <DashCard title="헌화" cardId="tribute" className="dash-card--tribute" onView={handleView} hideView={!!popupCard}>
          <CardKpis
            items={[
              { label: "기간", value: fmtNum(offeringPeriod), hint: "선택한 기간에 기록된 헌화" },
              { label: "누적", value: fmtNum(offeringAll), hint: "추모관에 쌓인 헌화 전체" },
            ]}
          />
          <HBars items={tributeItems} />
          <VBars
            data={tribute.daily}
            series={TRIBUTE_SERIES}
            hideLegend
            emptyText={
              offeringAll
                ? `이 기간 0건 · 누적 ${fmtNum(offeringAll)}건은 추모관 전체 합계`
                : "기간 데이터 없음"
            }
          />
        </DashCard>
        ) : null}

        {showCard("funeral") ? (
        <DashCard title="부고장" cardId="funeral" onView={handleView} hideView={!!popupCard}>
          <CardKpis
            items={[
              { label: "전체", value: fmtNum(funeral.total) },
              { label: "기간 신규", value: fmtNum(funeral.issued_period) },
            ]}
          />
          <HBars items={funeralItems} />
          <VBars data={funeral.daily} color="#1F3556" />
        </DashCard>
        ) : null}

        {showCard("jesa") ? (
        <DashCard title="제사당" cardId="jesa" onView={handleView} hideView={!!popupCard}>
          <CardKpis
            items={[
              { label: "기간 개설", value: fmtNum(jesa.opened_period) },
              { label: "종료", value: fmtNum(jesa.ended) },
            ]}
          />
          <p className="dash-card__caption">유형별</p>
          <table className="dash-jesa-svc">
            <caption className="visually-hidden">제사 유형별</caption>
            <thead>
              <tr>
                <th>구분</th>
                <th>진행</th>
                <th>대기</th>
                <th>소진</th>
                <th>기간</th>
              </tr>
            </thead>
            <tbody>
              {jesaSvcRows.map((row) => (
                <tr key={row.key}>
                  <th scope="row">{row.label}</th>
                  <td>{fmtNum(row.active)}</td>
                  <td>{fmtNum(row.waiting)}</td>
                  <td>{fmtNum(row.used)}</td>
                  <td>{fmtNum(row.opened_period)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <VBars
            data={mergeDaily(
              dateFrom,
              dateTo,
              jesa.daily,
              JESA_SERIES.map((s) => s.key)
            )}
            series={JESA_SERIES}
            emptyText="기간 데이터 없음"
          />
        </DashCard>
        ) : null}

        {showCard("urls") ? (
        <DashCard title="접속 URL 통계" cardId="urls" onView={handleView} hideView={!!popupCard}>
          <CardKpis
            items={[
              { label: "기간 접속", value: fmtNum(pageVisits.total), hint: "선택한 기간 외부 접속 횟수" },
              { label: "홈페이지", value: fmtNum(pageVisits.homepage) },
              { label: "사용자", value: fmtNum(pageVisits.user) },
              { label: "공개추모관", value: fmtNum(pageVisits.memorial) },
            ]}
          />
          <p className="dash-card__caption">종류별</p>
          <HBars
            items={urlKindItems.map((x) => ({
              ...x,
              pct: Math.round((x.value / urlKindTotal) * 100),
            }))}
          />
          {popupCard ? (
            <>
              <p className="dash-card__caption">상위 URL</p>
              <ul className="dash-rank">
                {(urlTop.length ? urlTop : [{ path: "—", page_kind: "", visits: 0 }]).map((row) => (
                  <li key={`${row.page_kind}-${row.path}`}>
                    <span className="dash-rank__name" title={row.path}>
                      {PAGE_KIND_LABEL[row.page_kind] ? `${PAGE_KIND_LABEL[row.page_kind]} · ` : ""}
                      {row.path}
                    </span>
                    <strong className="dash-rank__val">{row.visits ? fmtNum(row.visits) : "—"}</strong>
                  </li>
                ))}
              </ul>
            </>
          ) : null}
        </DashCard>
        ) : null}

        {showCard("notify") ? (
        <DashCard title="알림발송" cardId="notify" onView={handleView} hideView={!!popupCard}>
          <CardKpis
            items={[
              { label: "성공", value: fmtNum(notify.sent), hint: "선택한 기간 발송 성공" },
              { label: "실패", value: fmtNum(notify.failed), hint: "선택한 기간 발송 실패" },
              { label: "시도", value: fmtNum(notify.period), hint: "성공+실패 합계" },
            ]}
          />
          <p className="dash-card__caption">종류별 성공 · 실패</p>
          <table className="dash-jesa-svc dash-notify-svc">
            <caption className="visually-hidden">알림 종류별 성공 · 실패</caption>
            <thead>
              <tr>
                <th>종류</th>
                <th>성공</th>
                <th>실패</th>
                <th>합계</th>
              </tr>
            </thead>
            <tbody>
              {(notifyRows.length
                ? notifyRows
                : [
                    { key: "anniversary", label: "기일알림" },
                    { key: "jesa", label: "제사당알림" },
                    { key: "ilchon", label: "일촌알림" },
                    { key: "other", label: "기타" },
                  ]
              ).map((row) => (
                <tr key={row.key}>
                  <th scope="row">{row.label}</th>
                  <td>{fmtNum(row.sent)}</td>
                  <td>{fmtNum(row.failed)}</td>
                  <td>{fmtNum(row.period || (Number(row.sent || 0) + Number(row.failed || 0)))}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {popupCard ? (
            <>
              <p className="dash-card__caption">채널별 성공 · 실패</p>
              <table className="dash-jesa-svc dash-notify-svc">
                <caption className="visually-hidden">알림 채널별 성공 · 실패</caption>
                <thead>
                  <tr>
                    <th>채널</th>
                    <th>여부</th>
                    <th>성공</th>
                    <th>실패</th>
                  </tr>
                </thead>
                <tbody>
                  {(notifyChannelRows.length
                    ? notifyChannelRows
                    : [
                        { key: "notice", label: "인앱" },
                        { key: "email", label: "이메일" },
                        { key: "sms", label: "SMS" },
                        { key: "kakao", label: "카카오" },
                      ]
                  ).map((row) => (
                    <tr key={row.key}>
                      <th scope="row">{row.label}</th>
                      <td>
                        <span className={row.configured ? "dash-on" : "dash-off"}>
                          {row.configured ? "가능" : "미연동"}
                        </span>
                      </td>
                      <td>{fmtNum(row.sent)}</td>
                      <td>{fmtNum(row.failed)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </>
          ) : null}
        </DashCard>
        ) : null}

        {showCard("revenue") ? (
        <DashCard title="매출" cardId="revenue" onView={handleView} hideView={!!popupCard}>
          <CardKpis
            items={[
              { label: `${revenue.month || ""} 총매출`, value: fmtWon(revenue.gross_revenue) },
              { label: "입금 대기", value: `${fmtNum(revenue.pending_deposits)}건` },
            ]}
          />
          <HBars items={revenueItems} unit="원" />
          <VBars
            data={mergeDaily(
              dateFrom,
              dateTo,
              revenue.daily,
              REVENUE_SERIES.map((s) => s.key)
            )}
            series={REVENUE_SERIES}
            yLabel="원"
            formatY={fmtWon}
            hideLegend
            emptyText="기간 매출 없음"
          />
        </DashCard>
        ) : null}
      </div>

      {popupCard === "columbarium" ? (
      <section className="dash-columb-search">
        <header className="dash-card__head">
          <h3>상세 검색</h3>
        </header>
        <form className="dash-columb-search__form" onSubmit={searchRooms}>
          <label>
            동
            <select value={colZone} onChange={(e) => setColZone(e.target.value)}>
              <option value="">전체</option>
              <option value="A">A동</option>
              <option value="B">B동</option>
              <option value="C">C동</option>
            </select>
          </label>
          <label>
            층
            <select value={colFloor} onChange={(e) => setColFloor(e.target.value)}>
              <option value="">전체</option>
              <option value="1">1층</option>
              <option value="2">2층</option>
              <option value="3">3층</option>
            </select>
          </label>
          <label className="dash-columb-search__q">
            고인·추모관
            <input
              type="search"
              value={colQ}
              onChange={(e) => setColQ(e.target.value)}
              placeholder="이름 검색"
            />
          </label>
          <button type="submit" className="admin-btn admin-btn--primary admin-btn--md">
            조회
          </button>
        </form>

        {colErr ? <AdminErrorBanner message={colErr} /> : null}

        {colDetail ? (
          <div className="dash-columb-search__table-wrap">
            <table className="dash-columb-search__table">
              <caption className="visually-hidden">봉안당 검색 결과</caption>
              <thead>
                <tr>
                  <th>고인</th>
                  <th>추모관</th>
                  <th>동</th>
                  <th>층</th>
                  <th>공개</th>
                </tr>
              </thead>
              <tbody>
                {(colDetail.rooms || []).length === 0 ? (
                  <tr>
                    <td colSpan={5} className="dash-empty">검색 결과 없음</td>
                  </tr>
                ) : (
                  colDetail.rooms.map((r) => (
                    <tr key={r.id}>
                      <td>{r.deceased_name || r.title || "—"}</td>
                      <td>
                        <Link to={`/admin/home`}>{r.title || `#${r.id}`}</Link>
                      </td>
                      <td>{r.zone || "—"}</td>
                      <td>{r.floor || "—"}</td>
                      <td>{r.is_public ? "공개" : "비공개"}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="dash-card__caption">
            {colLoading ? "불러오는 중…" : "동·층·고인을 조회하면 목록이 나옵니다."}
          </p>
        )}
      </section>
      ) : null}
    </div>
  );
}
