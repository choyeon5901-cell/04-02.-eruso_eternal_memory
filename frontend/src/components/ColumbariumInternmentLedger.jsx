import { useCallback, useEffect, useState } from "react";
import { Notebook } from "@phosphor-icons/react";
import { freshGet } from "../api";
import {
  AdminBadge,
  AdminButton,
  AdminDataTable,
  AdminDashPeriodBar,
  AdminEmptyState,
  AdminErrorBanner,
  AdminExcelDownload,
  AdminSection,
  AdminStatChips,
} from "./admin";
import InternmentReasonModal from "./InternmentReasonModal";
import useAdminPeriodSearch from "../hooks/useAdminPeriodSearch";
import { roomActionLabel, roomKindLabel } from "../utils/internmentLabels";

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

function actionBadge(row) {
  const a = row.action;
  const label = roomKindLabel(row);
  if (a === "intern") return <AdminBadge tone="success">{label}</AdminBadge>;
  if (a === "transfer") return <AdminBadge tone="info">{label}</AdminBadge>;
  if (a === "other") return <AdminBadge tone="warning">{label}</AdminBadge>;
  if (a === "dispose") return <AdminBadge tone="danger">{label}</AdminBadge>;
  if (a === "move") return <AdminBadge tone="warning">{label}</AdminBadge>;
  if (a === "clear") return <AdminBadge tone="neutral">{label}</AdminBadge>;
  return <AdminBadge>{label}</AdminBadge>;
}

function reasonDetailButton(row, onOpen) {
  return (
    <AdminButton
      type="button"
      variant="secondary"
      className="admin-btn--sm"
      onClick={(e) => { e.stopPropagation(); onOpen(row); }}
    >
      상세보기
    </AdminButton>
  );
}

function actorLabel(row) {
  if (row.actor_name && row.actor_login_id) {
    return `${row.actor_name} (${row.actor_login_id})`;
  }
  return row.actor_name || row.actor_login_id || (row.actor_user_id ? `#${row.actor_user_id}` : "—");
}

/**
 * 봉안당 안치실 변경 이력관리대장
 */
export default function ColumbariumInternmentLedger() {
  const period = useAdminPeriodSearch();
  const [q, setQ] = useState("");
  const [appliedQ, setAppliedQ] = useState("");
  const [action, setAction] = useState("");
  const [rows, setRows] = useState([]);
  const [counts, setCounts] = useState({ intern: 0, transfer: 0, other: 0, dispose: 0, move: 0, clear: 0, change: 0 });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [detail, setDetail] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const params = {
        date_from: period.applied.from || undefined,
        date_to: period.applied.to || undefined,
        q: appliedQ || undefined,
        action: action || undefined,
      };
      const { data } = await freshGet("/memorial-rooms/columbarium-slot/logs", { params });
      setRows(Array.isArray(data?.items) ? data.items : []);
      setCounts(data?.counts || { intern: 0, move: 0, clear: 0, change: 0 });
    } catch (err) {
      setError(err.response?.data?.detail || err.message || "이력을 불러오지 못했습니다.");
      setRows([]);
    } finally {
      setLoading(false);
    }
  }, [period.applied.from, period.applied.to, period.reloadAt, appliedQ, action]);

  useEffect(() => {
    load();
  }, [load]);

  const total = rows.length;

  return (
    <>
      {error ? <AdminErrorBanner message={error} /> : null}
      <AdminDashPeriodBar
        {...period.barProps}
        extraLead={
          <label className="admin-period-search__kw admin-period-search__kw--wide">
            <span className="admin-period-search__kw-phrase">검색</span>
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="추모관·고인·칸·안치실번호·담당자"
            />
          </label>
        }
        onSearch={(e) => {
          e?.preventDefault?.();
          setAppliedQ(q.trim());
          period.handleSearch(e);
        }}
      />
      <AdminStatChips
        value={action || "all"}
        onChange={(id) => setAction(id === "all" ? "" : id)}
        items={[
          { id: "all", label: "전체", count: (counts.intern || 0) + (counts.transfer || 0) + (counts.other || 0) + (counts.dispose || 0) + (counts.move || 0) + (counts.clear || 0) + (counts.change || 0) },
          { id: "intern", label: roomActionLabel("intern"), count: counts.intern || 0 },
          { id: "transfer", label: roomActionLabel("transfer"), count: counts.transfer || 0 },
          { id: "other", label: roomActionLabel("other"), count: counts.other || 0 },
          { id: "dispose", label: roomActionLabel("dispose"), count: counts.dispose || 0 },
          { id: "move", label: roomActionLabel("move"), count: counts.move || 0 },
          { id: "clear", label: roomActionLabel("clear"), count: counts.clear || 0 },
        ]}
      />
      <AdminSection
        title="추모관 안치 이력관리대장"
        Icon={Notebook}
        count={total}
        className="admin-list-section"
        desc="추모관이 어느 안치실로 옮겼는지 남습니다. 안치실 칸별 이력은 ‘안치실 이력대장’에서 봅니다."
        action={(
          <AdminExcelDownload
              name="추모관안치이력관리대장"
              columns={[
                { key: "id", label: "순번", exportValue: (r) => r.id },
                { key: "room_title", label: "추모관" },
                { key: "memorial_room_id", label: "추모관ID" },
                { key: "changed_at", label: "일시", exportValue: (r) => fmtDt(r.changed_at) },
                { key: "kind_code", label: "구분코드", exportValue: roomKindLabel },
                { key: "action_label", label: "구분", exportValue: roomKindLabel },
                { key: "columbarium_slot_id", label: "안치실번호", exportValue: (r) => r.columbarium_slot_id || "" },
                { key: "slot_cell_code", label: "안치실칸" },
                { key: "deceased_name", label: "고인" },
                { key: "previous_value", label: "변경 전" },
                { key: "new_value", label: "변경 후" },
                { key: "change_reason", label: "변경사유" },
                { key: "actor", label: "담당자", exportValue: actorLabel },
              ]}
              data={rows}
            />
        )}
      >
        {loading && rows.length === 0 ? (
          <AdminEmptyState title="불러오는 중..." />
        ) : rows.length === 0 ? (
          <AdminEmptyState title="안치 변경 이력이 없습니다." />
        ) : (
          <AdminDataTable
            caption="추모관 안치 이력관리대장"
            defaultSortKey="changed_at"
            defaultSortDir="desc"
            columns={[
              { key: "id", label: "순번", align: "center", sortType: "number" },
              { key: "room_title", label: "추모관", align: "left", render: (r) => r.room_title || "—" },
              { key: "memorial_room_id", label: "추모관ID", align: "center" },
              { key: "changed_at", label: "일시", align: "center", sortType: "date", render: (r) => fmtDt(r.changed_at) },
              { key: "kind_code", label: "구분코드", align: "center", render: (r) => roomKindLabel(r) },
              { key: "action_label", label: "구분", align: "center", render: actionBadge },
              { key: "columbarium_slot_id", label: "안치실번호", align: "center", sortType: "number", render: (r) => r.columbarium_slot_id || "—" },
              { key: "slot_cell_code", label: "안치실칸", align: "center", render: (r) => r.slot_cell_code || "—" },
              { key: "deceased_name", label: "고인", align: "center" },
              { key: "previous_value", label: "변경 전", align: "left", render: (r) => r.previous_value || "—" },
              { key: "new_value", label: "변경 후", align: "left", render: (r) => r.new_value || "—" },
              { key: "change_reason", label: "변경사유", align: "center", render: (r) => reasonDetailButton(r, setDetail) },
              { key: "actor", label: "담당자", align: "left", sortValue: actorLabel, render: actorLabel },
            ]}
            data={rows}
          />
        )}
      </AdminSection>
      {detail ? (
        <InternmentReasonModal
          title={`변경사유 상세 · ${detail.deceased_name || detail.room_title || `#${detail.memorial_room_id}`}`}
          hint={`${fmtDt(detail.changed_at)} · ${roomKindLabel(detail)} · ${detail.previous_value || "—"} → ${detail.new_value || "—"}`}
          value={detail.change_reason || "—"}
          readOnly
          onClose={() => setDetail(null)}
        />
      ) : null}
    </>
  );
}
