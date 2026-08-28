import { useCallback, useEffect, useMemo, useState } from "react";
import { FilmStrip } from "@phosphor-icons/react";
import API from "../api";
import { getCurrentUser } from "../auth";
import { getBackendAssetUrl } from "../config";
import {
  AdminPage,
  AdminButton,
  AdminDataTable,
  AdminSection,
  AdminBadge,
  AdminEmptyState,
  AdminErrorBanner,
  AdminDashPeriodBar,
  AdminExcelDownload,
} from "../components/admin";
import useAdminPeriodSearch from "../hooks/useAdminPeriodSearch";

/**
 * 관리자 — 고인 영상·음성 승인/반려
 */
export default function DeceasedMediaAdminPage() {
  const user = getCurrentUser({ context: "admin" }) || getCurrentUser();
  const [status, setStatus] = useState("all");
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState(null);
  const [rejectDraft, setRejectDraft] = useState({});
  const period = useAdminPeriodSearch({ defaultKey: "" });

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await API.get("/admin/deceased-media", {
        params: {
          status,
          date_from: period.applied.from || undefined,
          date_to: period.applied.to || undefined,
          ...(user?.id ? { actorUserId: user.id } : {}),
        },
      });
      setItems(Array.isArray(res.data?.items) ? res.data.items : []);
    } catch (e) {
      const d = e.response?.data?.detail;
      setError(typeof d === "string" ? d : "목록을 불러오지 못했습니다.");
    } finally {
      setLoading(false);
    }
  }, [status, user?.id, period.applied.from, period.applied.to]);

  useEffect(() => { load(); }, [load]);

  const review = async (id, nextStatus) => {
    setBusyId(id);
    setError("");
    try {
      await API.post(`/admin/deceased-media/${id}/review`, {
        status: nextStatus,
        reject_reason: nextStatus === "rejected" ? (rejectDraft[id] || "").trim() || "정책 위반" : null,
        actorUserId: user?.id,
      });
      await load();
    } catch (e) {
      const d = e.response?.data?.detail;
      setError(typeof d === "string" ? d : "처리에 실패했습니다.");
    } finally {
      setBusyId(null);
    }
  };

  const columns = useMemo(() => [
    { key: "id", label: "ID", sortType: "number", align: "center" },
    {
      key: "room",
      label: "추모관",
      align: "left",
      sortValue: (row) => row.room_title || row.memorial_name || `#${row.room_id}`,
      exportValue: (row) => row.room_title || row.memorial_name || `#${row.room_id}`,
      render: (row) => (
        <div>
          <div style={{ fontWeight: 700 }}>{row.room_title || row.memorial_name || `#${row.room_id}`}</div>
          <div style={{ fontSize: 12, color: "var(--eruso-ink-500)" }}>room {row.room_id}</div>
        </div>
      ),
    },
    {
      key: "media",
      label: "미디어",
      align: "left",
      sortValue: (row) => row.title || "",
      exportValue: (row) => {
        const kind = row.media_type === "video" ? "영상" : "음성";
        return [row.title, kind, row.review_source].filter(Boolean).join(" · ");
      },
      render: (row) => (
        <div>
          <div style={{ fontWeight: 600 }}>{row.title}</div>
          <div style={{ fontSize: 12, color: "var(--eruso-ink-500)" }}>
            {row.media_type === "video" ? "영상" : "음성"}
            {row.size_bytes ? ` · ${(row.size_bytes / (1024 * 1024)).toFixed(1)}MB` : ""}
            {row.review_source ? ` · ${row.review_source}` : ""}
          </div>
          {row.ai_review_note && (
            <div style={{ fontSize: 12, color: "var(--eruso-ink-500)", marginTop: 4 }}>
              {row.ai_review_note}
            </div>
          )}
          {row.file_url && (
            <a
              href={getBackendAssetUrl(row.file_url)}
              target="_blank"
              rel="noreferrer"
              style={{ fontSize: 12, color: "var(--eruso-navy-700)" }}
            >
              미리보기
            </a>
          )}
        </div>
      ),
    },
    {
      key: "status",
      label: "상태",
      align: "center",
      exportValue: (row) => (row.status === "approved" ? "승인" : row.status === "rejected" ? "반려" : "대기"),
      render: (row) => {
        const tone = row.status === "approved" ? "success" : row.status === "rejected" ? "danger" : "warning";
        const label = row.status === "approved" ? "승인" : row.status === "rejected" ? "반려" : "대기";
        return <AdminBadge tone={tone}>{label}</AdminBadge>;
      },
    },
    {
      key: "actions",
      label: "처리",
      sortable: false,
      align: "center",
      render: (row) => {
        if (row.status !== "pending") {
          return (
            <span style={{ fontSize: 12, color: "var(--eruso-ink-500)" }}>
              {row.reviewed_at ? String(row.reviewed_at).slice(0, 16).replace("T", " ") : "—"}
            </span>
          );
        }
        return (
          <div style={{ display: "flex", flexDirection: "column", gap: 8, minWidth: 200 }}>
            <input
              placeholder="반려 사유 (선택)"
              value={rejectDraft[row.id] || ""}
              onChange={(e) => setRejectDraft((prev) => ({ ...prev, [row.id]: e.target.value }))}
              style={{
                padding: "8px 10px", borderRadius: 2, border: "1px solid var(--eruso-ink-200)",
                fontSize: 13, width: "100%", boxSizing: "border-box",
              }}
            />
            <div style={{ display: "flex", gap: 8, justifyContent: "center" }}>
              <AdminButton disabled={busyId === row.id} onClick={() => review(row.id, "approved")}>
                승인
              </AdminButton>
              <AdminButton
                variant="secondary"
                disabled={busyId === row.id}
                onClick={() => review(row.id, "rejected")}
              >
                반려
              </AdminButton>
            </div>
          </div>
        );
      },
    },
  ], [busyId, rejectDraft, user?.id]);

  return (
    <AdminPage
      variant="navy"
      overline="deceased media"
      title="고인 미디어"
      sub={!loading ? `${items.length}건` : undefined}
      desc="기본은 AI·요금제·사용자 확인 후 자동 승인입니다. 이 화면은 모니터링·예외 수동 재심사에 사용합니다. 추모관당 활성 파일은 1개이며, 교체 시 기존 파일은 로컬 백업됩니다."
    >
      {error && <AdminErrorBanner message={error} />}

      <AdminDashPeriodBar
        {...period.barProps}
        onRefresh={load}
        extraLead={
          <label className="admin-period-search__kw">
            <span className="admin-period-search__kw-phrase">상태</span>
            <select value={status} onChange={(e) => setStatus(e.target.value)}>
              <option value="all">전체</option>
              <option value="approved">자동/수동 승인</option>
              <option value="rejected">반려·교체</option>
              <option value="pending">대기(레거시)</option>
            </select>
          </label>
        }
      />

      <AdminSection
        title="접수 목록"
        Icon={FilmStrip}
        count={items.length}
        action={<AdminExcelDownload name="고인미디어" columns={columns} data={items} />}
      >
        {loading ? (
          <p style={{ color: "var(--eruso-ink-500)", padding: 16 }}>불러오는 중…</p>
        ) : items.length === 0 ? (
          <AdminEmptyState title="항목 없음" desc="선택한 상태에 해당하는 접수가 없습니다." />
        ) : (
          <AdminDataTable caption="접수 목록" columns={columns} data={items} defaultSortKey="id" defaultSortDir="desc" />
        )}
      </AdminSection>
    </AdminPage>
  );
}
