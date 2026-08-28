import { useCallback, useEffect, useState } from "react";
import { SquaresFour } from "@phosphor-icons/react";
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
import { slotKindLabel } from "../utils/internmentLabels";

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

function kindBadge(row) {
  const k = row.kind_code || "";
  const label = slotKindLabel(k, row.kind_label);
  if (k === "안치") return <AdminBadge tone="success">{label}</AdminBadge>;
  if (k === "동이전출발") return <AdminBadge tone="info">{label}</AdminBadge>;
  if (k === "동이전도착") return <AdminBadge tone="warning">{label}</AdminBadge>;
  if (k === "타이전") return <AdminBadge tone="warning">{label}</AdminBadge>;
  if (k === "폐기") return <AdminBadge tone="danger">{label}</AdminBadge>;
  if (k === "해제") return <AdminBadge tone="neutral">{label}</AdminBadge>;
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
 * 봉안당 안치실 기준 이력관리대장 — 칸마다 입실·퇴실
 */
export default function ColumbariumSlotLedger() {
  const period = useAdminPeriodSearch();
  const [q, setQ] = useState("");
  const [appliedQ, setAppliedQ] = useState("");
  const [kind, setKind] = useState("");
  const [rows, setRows] = useState([]);
  const [counts, setCounts] = useState({});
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
        kind: kind || undefined,
      };
      const { data } = await freshGet("/memorial-rooms/columbarium-slot/slot-logs", { params });
      setRows(Array.isArray(data?.items) ? data.items : []);
      setCounts(data?.counts || {});
    } catch (err) {
      const status = err.response?.status;
      const detail = err.response?.data?.detail;
      const detailText = typeof detail === "string" ? detail : "";
      if (status === 404) {
        setError("안치실 이력 API가 아직 반영되지 않았습니다. 백엔드를 재시작한 뒤 다시 조회해 주세요.");
      } else {
        setError(detailText || err.message || "이력을 불러오지 못했습니다.");
      }
      setRows([]);
    } finally {
      setLoading(false);
    }
  }, [period.applied.from, period.applied.to, period.reloadAt, appliedQ, kind]);

  useEffect(() => {
    load();
  }, [load]);

  const total = rows.length;
  const kindCount = (id) => counts[id] || 0;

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
              placeholder="안치실번호·칸코드·추모관·담당자"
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
        value={kind || "all"}
        onChange={(id) => setKind(id === "all" ? "" : id)}
        items={[
          { id: "all", label: "전체", count: (counts.occupy || 0) + (counts.vacate || 0) },
          { id: "안치", label: slotKindLabel("안치"), count: kindCount("안치") },
          { id: "동이전출발", label: slotKindLabel("동이전출발"), count: kindCount("동이전출발") },
          { id: "동이전도착", label: slotKindLabel("동이전도착"), count: kindCount("동이전도착") },
          { id: "타이전", label: slotKindLabel("타이전"), count: kindCount("타이전") },
          { id: "폐기", label: slotKindLabel("폐기"), count: kindCount("폐기") },
          { id: "해제", label: slotKindLabel("해제"), count: kindCount("해제") },
        ]}
      />
      <AdminSection
        title="안치실 이력관리대장"
        Icon={SquaresFour}
        count={total}
        className="admin-list-section"
        desc="안치실(칸) 기준으로 누가 들어오고 나갔는지 남습니다. 예: B1-0209 퇴실, A3-0207 입실."
        action={(
          <AdminExcelDownload
            name="안치실이력관리대장"
            columns={[
              { key: "id", label: "순번" },
              { key: "columbarium_slot_id", label: "안치실번호" },
              { key: "slot_cell_code", label: "안치실칸" },
              { key: "facility_name", label: "봉안당" },
              { key: "changed_at", label: "일시", exportValue: (r) => fmtDt(r.changed_at) },
              { key: "kind_code", label: "구분코드", exportValue: (r) => slotKindLabel(r.kind_code, r.kind_label) },
              { key: "action_label", label: "입퇴실" },
              { key: "previous_label", label: "변경 전 추모관" },
              { key: "new_label", label: "변경 후 추모관" },
              { key: "memorial_room_id", label: "추모관ID" },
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
          <AdminEmptyState title="안치실 이력이 없습니다. 이후 안치·이전부터 칸별로 남습니다." />
        ) : (
          <AdminDataTable
            caption="안치실 이력관리대장"
            defaultSortKey="changed_at"
            defaultSortDir="desc"
            columns={[
              { key: "id", label: "순번", align: "center", sortType: "number" },
              { key: "columbarium_slot_id", label: "안치실번호", align: "center", sortType: "number" },
              { key: "slot_cell_code", label: "안치실칸", align: "center", render: (r) => r.slot_cell_code || "—" },
              { key: "facility_name", label: "봉안당", align: "left", render: (r) => r.facility_name || "—" },
              { key: "changed_at", label: "일시", align: "center", sortType: "date", render: (r) => fmtDt(r.changed_at) },
              { key: "kind_code", label: "구분코드", align: "center", render: kindBadge },
              { key: "action_label", label: "입퇴실", align: "center" },
              { key: "previous_label", label: "변경 전 추모관", align: "left" },
              { key: "new_label", label: "변경 후 추모관", align: "left" },
              { key: "memorial_room_id", label: "추모관ID", align: "center", render: (r) => r.memorial_room_id || "—" },
              { key: "change_reason", label: "변경사유", align: "center", render: (r) => reasonDetailButton(r, setDetail) },
              { key: "actor", label: "담당자", align: "left", sortValue: actorLabel, render: actorLabel },
            ]}
            data={rows}
          />
        )}
      </AdminSection>
      {detail ? (
        <InternmentReasonModal
          title={`변경사유 상세 · ${detail.slot_cell_code || `안치실 #${detail.columbarium_slot_id}`}`}
          hint={`${fmtDt(detail.changed_at)} · ${slotKindLabel(detail.kind_code, detail.kind_label)} · ${detail.previous_label || "—"} → ${detail.new_label || "—"}`}
          value={detail.change_reason || "—"}
          readOnly
          onClose={() => setDetail(null)}
        />
      ) : null}
    </>
  );
}
