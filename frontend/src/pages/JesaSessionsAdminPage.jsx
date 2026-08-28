/**
 * JesaSessionsAdminPage — 제사방 현황 (대기 / 진행중 / 종료 / 소진·원복)
 * 수동 조회만 (자동 새로고침 없음 — 서버 부하 최소화)
 */
import { useCallback, useEffect, useState } from "react";
import { ListBullets } from "@phosphor-icons/react";
import API, { freshGet } from "../api";
import { apiErrorMessage } from "../utils/apiError";
import {
  AdminPage,
  AdminButton,
  AdminSection,
  AdminBadge,
  AdminErrorBanner,
  AdminStatChips,
  AdminFilterBar,
  AdminDashPeriodBar,
  AdminHelpTip,
  AdminExcelDownload,
  AdminSortableTh,
} from "../components/admin";
import useAdminPeriodSearch from "../hooks/useAdminPeriodSearch";
import { useTableSort } from "../hooks/useTableSort";

function fmtDt(iso) {
  if (!iso) return "—";
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    const p = (n) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
  } catch {
    return iso;
  }
}

function fmtDur(sec) {
  if (sec == null || sec < 0) return "—";
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  if (h > 0) return `${h}시간 ${m}분`;
  if (m > 0) return `${m}분`;
  return `${sec}초`;
}

function svcLabel(svc) {
  const s = (svc || "").toLowerCase();
  if (s === "premium") return "프리미엄";
  if (s === "general") return "일반";
  if (s === "trial") return "체험";
  return svc || "—";
}

function statusBadge(row) {
  const st = row.status;
  if (st === "waiting") return <AdminBadge tone="warning">대기</AdminBadge>;
  if (st === "active") return <AdminBadge tone="success">진행중</AdminBadge>;
  if (st === "ended") return <AdminBadge tone="neutral">종료</AdminBadge>;
  if (st === "used") return <AdminBadge tone="danger">소진</AdminBadge>;
  return <AdminBadge>{st}</AdminBadge>;
}

function fmtWon(n) {
  if (n == null) return "—";
  return `${Number(n).toLocaleString()}원`;
}

function emptyDesc(status) {
  if (status === "waiting") {
    return "결제·입금 완료된 미사용 제사당 이용권이 없습니다.";
  }
  if (status === "active") {
    return "진행 중인 제사방이 없습니다. Nest에서 jesa-room-opened 호출 시 등록됩니다.";
  }
  if (status === "used") {
    return "소진된 제사당 이용권이 없습니다.";
  }
  if (status === "ended") {
    return "종료된 세션이 없습니다.";
  }
  return "표시할 제사방·이용권이 없습니다.";
}

function isUsedRow(row) {
  return row?.status === "used" || row?.kind === "used_pass";
}

function rowKey(row, idx) {
  if (row?.id != null) return String(row.id);
  if (row?.pass_order_id) return `oid-${row.pass_order_id}`;
  return `row-${idx}`;
}

const JESA_SORT_COLUMNS = [
  { key: "status" },
  { key: "jesa_service_type", sortValue: (r) => svcLabel(r.jesa_service_type) },
  {
    key: "code",
    sortValue: (r) =>
      isUsedRow(r) ? String(r.pass_order_id || "") : String(r.jesa_room_code || ""),
  },
  {
    key: "host",
    sortValue: (r) => r.owner_name || r.owner_login_id || String(r.owner_user_id || ""),
  },
  {
    key: "meta",
    sortValue: (r) =>
      isUsedRow(r)
        ? Number(r.amount_krw || 0)
        : String(r.memorial_title || r.memorial_room_id || ""),
    sortType: "string",
  },
  {
    key: "time",
    sortType: "date",
    sortValue: (r) =>
      isUsedRow(r)
        ? r.ended_at || r.opened_at || r.activity_at
        : r.opened_at || r.activity_at,
  },
  {
    key: "elapsed",
    sortType: "number",
    sortValue: (r) => (r.status === "waiting" || isUsedRow(r) ? -1 : Number(r.duration_sec || 0)),
  },
  { key: "actions", sortable: false },
];

export default function JesaSessionsAdminPage() {
  const [status, setStatus] = useState("all");
  const [serviceType, setServiceType] = useState("");
  const [q, setQ] = useState("");
  const [summary, setSummary] = useState(null);
  const [sessions, setSessions] = useState([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [restoringId, setRestoringId] = useState("");
  const [emLoginId, setEmLoginId] = useState("");
  const [emOrderId, setEmOrderId] = useState("");
  const [emSvc, setEmSvc] = useState("general");
  const [emReason, setEmReason] = useState("고객 요청 긴급 재사용");
  const [emBusy, setEmBusy] = useState(false);
  const [emResult, setEmResult] = useState("");
  const [panelTab, setPanelTab] = useState("monitor"); // monitor | emergency
  const period = useAdminPeriodSearch({ defaultKey: "" });

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const params = {
        status,
        limit: 100,
        offset: 0,
      };
      if (serviceType) params.service_type = serviceType;
      if (q.trim()) params.q = q.trim();
      if (period.applied.from) params.date_from = period.applied.from;
      if (period.applied.to) params.date_to = period.applied.to;
      const res = await freshGet("/admin/jesa-sessions/", { params });
      const rows = Array.isArray(res.data?.sessions)
        ? res.data.sessions
        : Array.isArray(res.data?.items)
          ? res.data.items
          : [];
      setSummary(res.data?.summary || null);
      setSessions(rows);
      setTotal(Number(res.data?.total ?? rows.length) || 0);
    } catch (e) {
      const statusCode = e?.response?.status;
      if (statusCode === 404) {
        setError(
          "제사방 API가 아직 반영되지 않았습니다. backend 재시작과 마이그레이션 039를 적용해 주세요."
        );
      } else {
        setError(apiErrorMessage(e, "목록을 불러오지 못했습니다."));
      }
      setSessions([]);
      setTotal(0);
    } finally {
      setLoading(false);
    }
  }, [status, serviceType, q, period.applied.from, period.applied.to, period.reloadAt]);

  useEffect(() => {
    load();
  }, [load]);

  const endSession = async (row) => {
    if (row.kind === "pass" || row.kind === "used_pass" || typeof row.id !== "number") {
      alert("대기·소진 이용권은 강제 종료 대상이 아닙니다.");
      return;
    }
    if (!window.confirm(`제사방 ${row.jesa_room_code} 를 종료 처리할까요?`)) return;
    try {
      await API.post(`/admin/jesa-sessions/${row.id}/end`, { reason: "admin" });
      await load();
    } catch (e) {
      alert(apiErrorMessage(e, "종료 실패"));
    }
  };

  const restorePass = async (row) => {
    const orderId = row.pass_order_id;
    if (!orderId) {
      alert("주문 ID가 없습니다.");
      return;
    }
    const host = row.owner_name || row.owner_login_id || `#${row.owner_user_id}`;
    const reason = window.prompt(
      `${svcLabel(row.jesa_service_type)} 이용권을 재사용 가능(미사용)으로 원복합니다.\n` +
        `호스트: ${host}\n주문: ${orderId}\n\n원복 사유를 입력하세요.`,
      "고객 요청 원복"
    );
    if (reason == null) return;
    const trimmed = String(reason).trim();
    if (trimmed.length < 2) {
      alert("원복 사유를 2자 이상 입력해 주세요.");
      return;
    }
    if (
      !window.confirm(
        `이용권을 미사용으로 되돌릴까요?\n원복 후 고객이 다시 제사당에 입장할 수 있습니다.`
      )
    ) {
      return;
    }
    setRestoringId(orderId);
    try {
      await API.post(
        `/admin/jesa-sessions/passes/${encodeURIComponent(orderId)}/restore`,
        { reason: trimmed }
      );
      alert("이용권이 미사용(재사용 가능)으로 원복되었습니다. 대기 목록에서 확인하세요.");
      setStatus("waiting");
    } catch (e) {
      alert(apiErrorMessage(e, "원복 실패"));
    } finally {
      setRestoringId("");
    }
  };

  const runEmergency = async (e) => {
    e?.preventDefault?.();
    const loginId = emLoginId.trim();
    const orderId = emOrderId.trim();
    const reason = emReason.trim();
    if (!loginId && !orderId) {
      alert("login_id 또는 주문ID를 입력해 주세요.");
      return;
    }
    if (reason.length < 2) {
      alert("사유를 2자 이상 입력해 주세요.");
      return;
    }
    const svcName = emSvc === "premium" ? "프리미엄" : "일반";
    if (
      !window.confirm(
        `긴급 조치: ${svcName} 이용권을 즉시 사용 가능하게 할까요?\n` +
          (loginId ? `login_id: ${loginId}\n` : "") +
          (orderId ? `주문: ${orderId}\n` : "") +
          `소진건이 없으면 신규 발급됩니다.`
      )
    ) {
      return;
    }
    setEmBusy(true);
    setEmResult("");
    try {
      const res = await API.post("/admin/jesa-sessions/passes/emergency-enable", {
        login_id: loginId || undefined,
        order_id: orderId || undefined,
        service_type: emSvc,
        reason,
      });
      const label = res.data?.action_label || res.data?.action || "완료";
      const passId = res.data?.pass?.pass_order_id || "";
      setEmResult(`${label}${passId ? ` · ${passId}` : ""}`);
      alert(`${label}\n고객이 바로 제사당에 입장할 수 있습니다.`);
      setPanelTab("monitor");
      setStatus("waiting");
    } catch (err) {
      const msg = apiErrorMessage(err, "긴급 조치 실패");
      setEmResult(msg);
      alert(msg);
    } finally {
      setEmBusy(false);
    }
  };

  const timeColLabel =
    status === "waiting"
      ? "결제·입금"
      : status === "used"
        ? "소진시각"
        : status === "all"
          ? "시각"
          : "시작";

  const metaColLabel =
    status === "used" ? "금액" : status === "all" ? "추모관·금액" : "추모관";

  const { sortKey, sortDir, toggleSort, sortedRows } = useTableSort(
    sessions,
    JESA_SORT_COLUMNS,
    { defaultKey: "time", defaultDir: "desc" }
  );

  const usedInList = sessions.filter(isUsedRow).length;

  return (
    <AdminPage
      variant="navy"
      overline="jesa monitor"
      title="제사방 현황"
      className="jesa-admin-page"
      desc="긴급 재사용 · 대기 · 진행중 · 종료 · 소진(원복)"
    >
      {error ? <AdminErrorBanner message={error} /> : null}

      {panelTab === "monitor" ? (
        <AdminDashPeriodBar
          {...period.barProps}
          onSearch={(e) => {
            period.handleSearch(e);
            load();
          }}
          extraLead={
            <label className="admin-period-search__kw">
              <span className="admin-period-search__kw-phrase">유형</span>
              <select
                value={serviceType}
                onChange={(e) => setServiceType(e.target.value)}
              >
                <option value="">유형 전체</option>
                <option value="general">일반</option>
                <option value="premium">프리미엄</option>
              </select>
            </label>
          }
          extraTail={
            <label className="admin-period-search__kw">
              <span className="admin-period-search__kw-phrase">키워드 검색</span>
              <input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="코드·아이디·이름 검색"
              />
            </label>
          }
          extraActions={
            <AdminButton
              type="button"
              variant="secondary"
              onClick={() => {
                setStatus("all");
                setServiceType("");
                setQ("");
              }}
            >
              초기화
            </AdminButton>
          }
        />
      ) : null}

      <div className="jesa-admin-tabs" role="tablist" aria-label="제사방 현황 메뉴">
        <span className="jesa-admin-tab-wrap">
          <button
            type="button"
            role="tab"
            id="jesa-tab-monitor"
            aria-selected={panelTab === "monitor"}
            aria-controls="jesa-panel-monitor"
            className={
              panelTab === "monitor"
                ? "jesa-admin-tab is-active"
                : "jesa-admin-tab"
            }
            onClick={() => setPanelTab("monitor")}
          >
            제사방 현황 조회 구분
          </button>
          <AdminHelpTip label="제사방 현황 조회 구분 안내" align="start">
            <p className="admin-help-tip__note">
              대기·진행중·종료·소진 이용권을 기간으로 조회합니다. 전체 조회 시 소진 이용권이 목록 상단에 옵니다.
            </p>
            <p className="admin-help-tip__note" style={{ margin: 0 }}>
              재사용 원복 시 미사용(paid)으로 되돌려 고객이 다시 입장할 수 있습니다.
            </p>
          </AdminHelpTip>
        </span>
        <span className="jesa-admin-tab-wrap">
          <button
            type="button"
            role="tab"
            id="jesa-tab-emergency"
            aria-selected={panelTab === "emergency"}
            aria-controls="jesa-panel-emergency"
            className={
              panelTab === "emergency"
                ? "jesa-admin-tab is-active"
                : "jesa-admin-tab"
            }
            onClick={() => setPanelTab("emergency")}
          >
            긴급 조치 — 즉시 재사용
          </button>
          <AdminHelpTip label="긴급 조치 안내" align="start">
            <p className="admin-help-tip__note" style={{ margin: 0 }}>
              소진 목록에 없어도 login_id만으로 즉시 미사용 이용권을 만듭니다. 소진건이 있으면 원복, 없으면 신규 발급합니다.
            </p>
          </AdminHelpTip>
        </span>
      </div>

      {panelTab === "emergency" ? (
        <section
          id="jesa-panel-emergency"
          role="tabpanel"
          aria-labelledby="jesa-tab-emergency"
          className="jesa-admin-block jesa-admin-block--emergency"
        >
          <AdminFilterBar
            className="jesa-admin-form jesa-admin-form--center"
            onSubmit={runEmergency}
          >
            <label className="jesa-admin-field">
              login_id
              <input
                value={emLoginId}
                onChange={(e) => setEmLoginId(e.target.value)}
                placeholder="고객 로그인 ID"
                autoComplete="off"
              />
            </label>
            <label className="jesa-admin-field jesa-admin-field--wide">
              주문ID (선택)
              <input
                value={emOrderId}
                onChange={(e) => setEmOrderId(e.target.value)}
                placeholder="있으면 해당 주문 우선"
                autoComplete="off"
              />
            </label>
            <label className="jesa-admin-field jesa-admin-field--sm">
              유형
              <select value={emSvc} onChange={(e) => setEmSvc(e.target.value)}>
                <option value="general">일반</option>
                <option value="premium">프리미엄</option>
              </select>
            </label>
            <label className="jesa-admin-field jesa-admin-field--wide">
              사유
              <input
                value={emReason}
                onChange={(e) => setEmReason(e.target.value)}
                placeholder="긴급 조치 사유"
              />
            </label>
            <AdminButton type="submit" variant="gold" disabled={emBusy}>
              {emBusy ? "처리 중…" : "긴급 재사용 부여"}
            </AdminButton>
          </AdminFilterBar>
          {emResult ? (
            <p className="jesa-admin-result">결과: {emResult}</p>
          ) : null}
        </section>
      ) : (
        <div
          id="jesa-panel-monitor"
          role="tabpanel"
          aria-labelledby="jesa-tab-monitor"
        >
          <AdminStatChips
            value={status}
            onChange={setStatus}
            items={[
              {
                id: "all",
                label: "전체",
                count:
                  (Number(summary?.waiting) || 0)
                  + (Number(summary?.active) || 0)
                  + (Number(summary?.ended) || 0)
                  + (Number(summary?.used) || 0),
              },
              { id: "waiting", label: "대기", count: summary?.waiting ?? 0 },
              { id: "active", label: "진행중", count: summary?.active ?? 0 },
              { id: "ended", label: "종료", count: summary?.ended ?? 0 },
              { id: "used", label: "소진", count: summary?.used ?? 0 },
            ]}
          />

          <AdminSection
            title="조회 결과 목록"
            Icon={ListBullets}
            count={total}
            className="jesa-admin-block jesa-admin-block--list"
            action={(
              <AdminExcelDownload
                name="제사방"
                columns={[
                  {
                    key: "status",
                    label: "상태",
                    exportValue: (r) => ({
                      waiting: "대기",
                      active: "진행중",
                      ended: "종료",
                      used: "소진",
                    }[r.status] || r.status || ""),
                  },
                  {
                    key: "jesa_service_type",
                    label: "유형",
                    exportValue: (r) => svcLabel(r.jesa_service_type),
                  },
                  {
                    key: "code",
                    label: "입장코드 / 주문",
                    exportValue: (r) =>
                      isUsedRow(r) ? (r.pass_order_id || "") : (r.jesa_room_code || "미발번"),
                  },
                  {
                    key: "host",
                    label: "호스트",
                    exportValue: (r) =>
                      [r.owner_name || r.owner_login_id || (r.owner_user_id ? `#${r.owner_user_id}` : ""), r.owner_login_id]
                        .filter(Boolean)
                        .join(" · "),
                  },
                  {
                    key: "meta",
                    label: metaColLabel,
                    exportValue: (r) =>
                      isUsedRow(r)
                        ? fmtWon(r.amount_krw)
                        : r.memorial_room_id
                          ? `${r.memorial_title || "추모관"} (#${r.memorial_room_id})`
                          : "",
                  },
                  {
                    key: "time",
                    label: timeColLabel,
                    exportValue: (r) =>
                      isUsedRow(r)
                        ? fmtDt(r.ended_at || r.opened_at || r.activity_at)
                        : fmtDt(r.opened_at || r.activity_at),
                  },
                  {
                    key: "elapsed",
                    label: "경과",
                    exportValue: (r) =>
                      r.status === "waiting" || isUsedRow(r) ? "" : fmtDur(r.duration_sec),
                  },
                ]}
                data={sessions}
              />
            )}
          >
            <div
              className={[
                "admin-table-scroll",
                "jesa-admin-table-wrap",
                loading ? "is-loading" : "",
              ]
                .filter(Boolean)
                .join(" ")}
              aria-busy={loading ? "true" : "false"}
            >
              <table className="admin-data-table jesa-admin-table">
                <caption className="visually-hidden">조회 결과 목록</caption>
                <thead>
                  <tr>
                    {[
                      { key: "status", label: "상태" },
                      { key: "jesa_service_type", label: "유형" },
                      { key: "code", label: "입장코드 / 주문" },
                      { key: "host", label: "호스트" },
                      { key: "meta", label: metaColLabel },
                      { key: "time", label: timeColLabel },
                      { key: "elapsed", label: "경과" },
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
                      />
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {sortedRows.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="jesa-admin-table-empty">
                        {loading
                          ? "불러오는 중…"
                          : summary?.used > 0 &&
                              (status === "all" || status === "used")
                            ? `요약에 소진 ${summary.used}건이 있습니다. 「소진(이용권)」으로 조회하거나 backend 재기동 후 다시 시도해 주세요.`
                            : emptyDesc(status)}
                      </td>
                    </tr>
                  ) : (
                    sortedRows.map((row, idx) => {
                      const used = isUsedRow(row);
                      return (
                        <tr key={rowKey(row, idx)}>
                          <td className="admin-cell-center">{statusBadge(row)}</td>
                          <td className="admin-cell-center">{svcLabel(row.jesa_service_type)}</td>
                          <td className="admin-cell-center admin-cell-wrap">
                            {used ? (
                              <span style={{ fontSize: 12, wordBreak: "break-all" }}>
                                {row.pass_order_id || "—"}
                              </span>
                            ) : row.jesa_room_code ? (
                              <b style={{ letterSpacing: "0.08em" }}>
                                {row.jesa_room_code}
                              </b>
                            ) : (
                              <span style={{ color: "var(--eruso-ink-400)" }}>
                                미발번
                              </span>
                            )}
                          </td>
                          <td className="admin-cell-left">
                            {row.owner_name ||
                              row.owner_login_id ||
                              `#${row.owner_user_id}`}
                            {row.owner_login_id ? (
                              <span
                                style={{
                                  color: "var(--eruso-ink-400)",
                                  fontSize: 12,
                                }}
                              >
                                {" "}
                                · {row.owner_login_id}
                              </span>
                            ) : null}
                          </td>
                          <td className={used ? "admin-cell-right" : "admin-cell-left"}>
                            {used
                              ? fmtWon(row.amount_krw)
                              : row.memorial_room_id
                                ? `${row.memorial_title || "추모관"} (#${row.memorial_room_id})`
                                : "—"}
                          </td>
                          <td className="admin-cell-center">
                            {used
                              ? fmtDt(
                                  row.ended_at ||
                                    row.opened_at ||
                                    row.activity_at
                                )
                              : fmtDt(row.opened_at || row.activity_at)}
                          </td>
                          <td className="admin-cell-center">
                            {row.status === "waiting" || used
                              ? "—"
                              : fmtDur(row.duration_sec)}
                          </td>
                          <td className="admin-cell-center">
                            {row.status === "active" ? (
                              <AdminButton
                                variant="ghost"
                                onClick={() => endSession(row)}
                              >
                                종료
                              </AdminButton>
                            ) : used ? (
                              <AdminButton
                                variant="primary"
                                disabled={restoringId === row.pass_order_id}
                                onClick={() => restorePass(row)}
                              >
                                {restoringId === row.pass_order_id
                                  ? "원복 중…"
                                  : "재사용 원복"}
                              </AdminButton>
                            ) : row.status === "ended" ? (
                              <span
                                style={{
                                  fontSize: 12,
                                  color: "var(--eruso-ink-400)",
                                }}
                              >
                                {row.end_reason || "ended"}
                              </span>
                            ) : (
                              <span
                                style={{
                                  fontSize: 12,
                                  color: "var(--eruso-ink-400)",
                                }}
                              >
                                이용권
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
            {status === "all" && sessions.length > 0 ? (
              <p
                className="jesa-admin-result"
                style={{ textAlign: "left", marginTop: 10 }}
              >
                이 페이지 소진 표시: {usedInList}건 / 전체 소진(요약):{" "}
                {summary?.used ?? "—"}건
              </p>
            ) : null}
          </AdminSection>
        </div>
      )}
    </AdminPage>
  );
}
