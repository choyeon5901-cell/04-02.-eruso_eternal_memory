import { useCallback, useEffect, useMemo, useState } from "react";
import { UsersThree } from "@phosphor-icons/react";
import API from "../api";
import { getCurrentUser } from "../auth";
import {
  AdminPage,
  AdminButton,
  AdminDataTable,
  AdminSection,
  AdminEmptyState,
  AdminErrorBanner,
  AdminDashPeriodBar,
  AdminExcelDownload,
} from "../components/admin";
import useAdminPeriodSearch from "../hooks/useAdminPeriodSearch";

/**
 * 관리자별 사용자 배분
 * - 검색: 상태(전체/배분/미배분) · 키워드
 * - 표 상태: 미배분 ↔ 배분
 */
export default function AdminUserAssignmentPage() {
  const me = getCurrentUser({ context: "admin", allowAdminFallback: true });
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("self");
  const [appliedSearch, setAppliedSearch] = useState("");
  const [appliedStatus, setAppliedStatus] = useState("self");
  const [page, setPage] = useState(1);
  const [data, setData] = useState({ users: [], total: 0, pages: 1, summary: {} });
  const [loading, setLoading] = useState(false);
  const [savingId, setSavingId] = useState(null);
  const [error, setError] = useState("");
  const period = useAdminPeriodSearch({ defaultKey: "" });

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await API.get("/admin/user-assignments", {
        params: {
          scope: appliedStatus || "self",
          search: appliedSearch || undefined,
          date_from: period.applied.from || undefined,
          date_to: period.applied.to || undefined,
          page,
          limit: 30,
        },
      });
      setData(res.data || { users: [], total: 0, pages: 1, summary: {} });
    } catch (e) {
      setError(e.response?.data?.detail || e.message || "목록을 불러오지 못했습니다.");
      setData({ users: [], total: 0, pages: 1, summary: {} });
    } finally {
      setLoading(false);
    }
  }, [appliedStatus, appliedSearch, page, period.applied.from, period.applied.to]);

  useEffect(() => {
    load();
  }, [load]);

  const changeStatus = async (user, next) => {
    const current = user.assigned_admin_id ? "assigned" : "unassigned";
    if (next === current) return;
    if (next === "unassigned" && !window.confirm(`${user.name || user.login_id} 님을 미배분으로 되돌릴까요?`)) {
      return;
    }
    setSavingId(user.id);
    setError("");
    try {
      if (next === "assigned") {
        const res = await API.post("/admin/user-assignments/assign", { user_ids: [user.id] });
        const n = (res.data?.updated_ids || []).length;
        if (!n) throw new Error("배분에 실패했습니다.");
      } else {
        const res = await API.post("/admin/user-assignments/unassign", { user_ids: [user.id] });
        const n = (res.data?.updated_ids || []).length;
        if (!n) throw new Error("담당 해제에 실패했습니다.");
      }
      await load();
    } catch (e) {
      setError(e.response?.data?.detail || e.message || "상태 변경 실패");
    } finally {
      setSavingId(null);
    }
  };

  const columns = useMemo(
    () => [
      {
        key: "id",
        label: "ID",
        sortType: "number",
        align: "center",
        render: (u) => `#${u.id}`,
      },
      {
        key: "login_id",
        label: "회원",
        align: "left",
        exportValue: (u) => `${u.name || u.login_id}${u.login_id ? ` (${u.login_id})` : ""}`,
        render: (u) => (
          <>
            <div style={{ fontWeight: 700 }}>{u.name || u.login_id}</div>
            <div style={{ fontSize: 12, color: "var(--eruso-ink-400)" }}>{u.login_id}</div>
          </>
        ),
      },
      {
        key: "phone",
        label: "연락처",
        align: "center",
        render: (u) => u.phone || "—",
      },
      {
        key: "plan_code",
        label: "요금제",
        align: "center",
        render: (u) => u.plan_code || "FREE",
      },
      {
        key: "assigned_admin_id",
        label: "상태",
        align: "center",
        sortable: false,
        exportValue: (u) => (u.assigned_admin_id ? "배분" : "미배분"),
        render: (u) => (
          <select
            className="admin-status-select"
            value={u.assigned_admin_id ? "assigned" : "unassigned"}
            disabled={savingId === u.id}
            aria-label={`${u.login_id} 배분 상태`}
            onChange={(e) => changeStatus(u, e.target.value)}
          >
            <option value="unassigned">미배분</option>
            <option value="assigned">배분</option>
          </select>
        ),
      },
      {
        key: "created_at",
        label: "가입일",
        align: "center",
        sortType: "date",
        exportValue: (u) => (u.created_at ? String(u.created_at).slice(0, 10) : ""),
        render: (u) => (u.created_at ? String(u.created_at).slice(0, 10) : "—"),
      },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [savingId]
  );

  const meLabel = me?.name || me?.login_id || "관리자";

  return (
    <AdminPage
      variant="navy"
      overline="user assignment"
      title="사용자 배분"
      sub={`${meLabel} · 표에서 상태를 배분·미배분으로 바꿉니다`}
    >
      <AdminDashPeriodBar
        {...period.barProps}
        onSearch={(e) => {
          period.handleSearch(e);
          setPage(1);
          setAppliedSearch(search.trim());
          setAppliedStatus(status);
        }}
        extraLead={
          <label className="admin-period-search__kw">
            <span className="admin-period-search__kw-phrase">상태</span>
            <select value={status} onChange={(e) => setStatus(e.target.value)}>
              <option value="self">전체</option>
              <option value="mine">배분</option>
              <option value="unassigned">미배분</option>
            </select>
          </label>
        }
        extraTail={
          <label className="admin-period-search__kw">
            <span className="admin-period-search__kw-phrase">키워드 검색</span>
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="로그인 ID / 회원번호"
            />
          </label>
        }
        extraActions={
          <AdminButton
            type="button"
            variant="secondary"
            onClick={() => {
              setSearch("");
              setStatus("self");
            }}
          >
            초기화
          </AdminButton>
        }
      />

      {error && <AdminErrorBanner message={error} onClose={() => setError("")} />}

      <AdminSection
        title="회원 목록"
        Icon={UsersThree}
        count={data.total || 0}
        unit="명"
        action={<AdminExcelDownload name="사용자배분" columns={columns} data={data.users} />}
      >
        {loading ? (
          <AdminEmptyState title="불러오는 중…" />
        ) : !(data.users || []).length ? (
          <AdminEmptyState
            title="표시할 회원이 없습니다"
            desc="검색 상태(전체·배분·미배분)에 맞는 회원이 없습니다. 표에서 배분·미배분을 바꿉니다."
          />
        ) : (
          <AdminDataTable caption="회원 목록" columns={columns} data={data.users} defaultSortKey="id" defaultSortDir="desc" />
        )}

        {data.pages > 1 && (
          <div style={{ display: "flex", gap: 8, justifyContent: "center", marginTop: 16 }}>
            <AdminButton
              variant="secondary"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              이전
            </AdminButton>
            <span style={{ alignSelf: "center", fontSize: 13, color: "var(--eruso-ink-500)" }}>
              {page} / {data.pages}
            </span>
            <AdminButton
              variant="secondary"
              disabled={page >= data.pages}
              onClick={() => setPage((p) => p + 1)}
            >
              다음
            </AdminButton>
          </div>
        )}
      </AdminSection>
    </AdminPage>
  );
}
