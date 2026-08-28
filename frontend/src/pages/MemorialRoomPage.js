import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Buildings, Eye, FloppyDisk, GridFour, Key, Lock, Notebook, SquaresFour, X } from "@phosphor-icons/react";
import API from "../api";
import { getCurrentUser, getDefaultMemorialRoomId, isAdmin, logoutUser, setDefaultMemorialRoomId } from "../auth";
import {
  AdminPage,
  AdminButton,
  AdminSplitPane,
  AdminDataTable,
  AdminSortableTh,
  AdminEmptyState,
  AdminErrorBanner,
  AdminIconLabel,
  AdminDashPeriodBar,
  AdminSection,
  AdminStatChips,
  AdminExcelDownload,
  AdminDetailModalShell,
} from "../components/admin";
import useAdminPeriodSearch from "../hooks/useAdminPeriodSearch";
import ColumbariumAdminPanel from "../components/ColumbariumAdminPanel";
import ColumbariumInternmentLedger from "../components/ColumbariumInternmentLedger";
import ColumbariumSlotLedger from "../components/ColumbariumSlotLedger";
import MemorialTabIcon from "../components/MemorialTabIcon";
import {
  countEnabledPremium,
  normalizePermissionsPayload,
  permissionsToSavePayload,
  SHARE_MAX_PREMIUM_GRANTS,
} from "../constants/memorialPermissions";
import { getBackendAssetUrl } from "../config";
import { clearPermissionCache } from "../hooks/useContentPermissions";
import { useTableSort } from "../hooks/useTableSort";
import { openInNewTab } from "../utils/safeWindowOpen";
import {
  HERO_DESCRIPTION_MAX_LEN,
  applyHeroDescriptionInput,
  assertHeroDescriptionOk,
} from "../utils/heroDescription";
import "../App.css";

function internmentLabel(room) {
  if (room?.columbarium_slot_label) return room.columbarium_slot_label;
  if (
    room?.columbarium_name &&
    room?.columbarium_zone &&
    room?.columbarium_floor &&
    room?.columbarium_row != null &&
    room?.columbarium_col != null
  ) {
    return `${room.columbarium_name} ${room.columbarium_zone}${room.columbarium_floor}-${String(room.columbarium_row).padStart(2, "0")}${String(room.columbarium_col).padStart(2, "0")}`;
  }
  return "미안치";
}

const MEMORIAL_ROOM_SORT_COLUMNS = [
  { key: "id", sortType: "number" },
  { key: "title" },
  { key: "deceased_name", sortValue: (r) => r.deceased_name || r.description || "" },
  { key: "owner", sortValue: (r) => r.owner_name || r.owner_login_id || String(r.owner_user_id || "") },
  { key: "image_url", sortType: "boolean", sortValue: (r) => !!r.image_url },
  { key: "internment", sortValue: internmentLabel },
];

/** 좌측 목록 — 우측 패널 높이에 맞춘 페이지 크기 */
const LIST_PAGE_SIZE = 10;

const MEMORIAL_ADMIN_TABS = [
  { id: "list", label: "추모관 목록", Icon: Buildings },
  { id: "columbarium", label: "봉안당 배치", Icon: GridFour },
  { id: "roomLedger", label: "추모관 이력대장", Icon: Notebook },
  { id: "slotLedger", label: "안치실 이력대장", Icon: SquaresFour },
];

/* ── 유틸 ── */
function normalizeUser(user) {
  if (!user) return null;
  return {
    ...user,
    id:       user.id       ?? user.user_id  ?? user.userId  ?? "",
    login_id: user.login_id ?? user.username ?? user.name    ?? "",
    username: user.username ?? user.login_id ?? user.name    ?? "",
    role:     user.role     ?? "user",
  };
}
function isAdminUser(u) {
  return isAdmin(u) || u?.role === "staff" || u?.user_type === "staff" || u?.userType === "staff";
}
function getRoomImageSrc(path) {
  if (!path) return "";
  return path.startsWith("http://") || path.startsWith("https://")
    ? path : getBackendAssetUrl(path);
}

/* ── 메인 컴포넌트 ── */
function MemorialRoomPage() {
  const navigate = useNavigate();
  const [rooms, setRooms] = useState([]);
  const [errorMessage, setErrorMessage] = useState("");
  const [visibilityFilter, setVisibilityFilter] = useState("all"); // all | public | private
  const [currentUser, setCurrentUser] = useState(() =>
    normalizeUser(getCurrentUser({ context: "admin", allowAdminFallback: true }) || getCurrentUser())
  );
  const [listLoading, setListLoading] = useState(false);
  const [showCreateModal, setShowCreateModal]   = useState(false);
  const [showPermModal,   setShowPermModal]     = useState(false);
  const [permData,        setPermData]          = useState([]);
  const [permMeta,        setPermMeta]          = useState(null);
  const [permLoading,     setPermLoading]       = useState(false);
  const [permWorking,     setPermWorking]       = useState(false);
  const [createTitle, setCreateTitle] = useState("");
  const [createDeceasedName, setCreateDeceasedName] = useState("");
  const [createBirthDate, setCreateBirthDate] = useState("");
  const [createDeathDate, setCreateDeathDate] = useState("");
  const [createDescription, setCreateDescription] = useState("");
  const [createWorking, setCreateWorking] = useState(false);
  const [searchRoomName, setSearchRoomName] = useState("");
  const [searchDeceased, setSearchDeceased] = useState("");
  const [searchOwner, setSearchOwner] = useState("");
  const [searchRoomId, setSearchRoomId] = useState("");
  const [appliedSearch, setAppliedSearch] = useState({
    memorial_name: "",
    deceased_name: "",
    owner_name: "",
    room_id: "",
  });
  const period = useAdminPeriodSearch({ defaultKey: "" });
  const [selectedRoom, setSelectedRoom] = useState(null);
  const [listPage, setListPage] = useState(1);
  const [adminView, setAdminView] = useState("list");

  const currentUserId   = currentUser?.id   || "";
  // 이 페이지는 /admin/home 전용 — 항상 전체 추모관 목록 (role 누락 시 소유분만 보이던 문제 방지)
  const currentUserRole = "admin";

  /* 반짝이 파티클 */
useEffect(() => {
    const sync = () => setCurrentUser(normalizeUser(
      getCurrentUser({ context: "admin", allowAdminFallback: true }) || getCurrentUser()
    ));
    window.addEventListener("pageshow", sync);
    window.addEventListener("focus",    sync);
    window.addEventListener("storage",  sync);
    return () => {
      window.removeEventListener("pageshow", sync);
      window.removeEventListener("focus",    sync);
      window.removeEventListener("storage",  sync);
    };
  }, []);

  const [defaultRoomId, setDefaultRoomId] = useState(() =>
    currentUserId ? getDefaultMemorialRoomId(currentUserId) : null
  );

  const handleSetDefaultRoom = async (roomId) => {
    try {
      await API.post("/auth/set-default-room", null, {
        params: { user_id: currentUserId, room_id: roomId },
      });
      setDefaultMemorialRoomId(currentUserId, roomId);
      setDefaultRoomId(String(roomId));
      alert("기본 추모관이 지정되었습니다. 다음 로그인 시 이 추모관으로 바로 이동합니다.");
    } catch (err) {
      alert(err.response?.data?.detail || "기본 추모관 지정에 실패했습니다.");
    }
  };

  const fetchRooms = useCallback(async () => {
    if (!currentUserId) {
      setRooms([]);
      setErrorMessage("로그인 후 추모관 목록을 확인할 수 있습니다.");
      return;
    }
    try {
      setListLoading(true);
      const params = {
        current_user_id: currentUserId,
        current_user_role: currentUserRole,
      };
      if (appliedSearch.memorial_name) params.memorial_name = appliedSearch.memorial_name;
      if (appliedSearch.deceased_name) params.deceased_name = appliedSearch.deceased_name;
      if (appliedSearch.owner_name) params.owner_name = appliedSearch.owner_name;
      if (appliedSearch.room_id) params.room_id = appliedSearch.room_id;
      if (period.applied.from) params.date_from = period.applied.from;
      if (period.applied.to) params.date_to = period.applied.to;

      const res = await API.get("/memorial-rooms/", { params });
      setRooms(Array.isArray(res.data) ? res.data : []);
      setErrorMessage("");
    } catch (err) {
      console.error("추모관 목록 오류:", err);
      setRooms([]);
      setErrorMessage(err.response?.data?.detail || "목록을 불러오지 못했습니다.");
    } finally {
      setListLoading(false);
    }
  }, [currentUserId, currentUserRole, appliedSearch, period.applied.from, period.applied.to]);

  useEffect(() => { fetchRooms(); }, [fetchRooms]);

  const handleSearchSubmit = (e) => {
    e?.preventDefault?.();
    setSelectedRoom(null);
    setAppliedSearch({
      memorial_name: searchRoomName.trim(),
      deceased_name: searchDeceased.trim(),
      owner_name: searchOwner.trim(),
      room_id: searchRoomId.trim(),
    });
  };

  const handleSearchReset = () => {
    setSearchRoomName("");
    setSearchDeceased("");
    setSearchOwner("");
    setSearchRoomId("");
  };

  const hasActiveSearch = !!(
    appliedSearch.memorial_name ||
    appliedSearch.deceased_name ||
    appliedSearch.owner_name ||
    appliedSearch.room_id
  );

  const publicCount = rooms.filter((r) => r.is_public).length;
  const privateCount = rooms.length - publicCount;
  const visibleRooms = rooms.filter((r) => {
    if (visibilityFilter === "public") return !!r.is_public;
    if (visibilityFilter === "private") return !r.is_public;
    return true;
  });

  const { sortKey, sortDir, toggleSort: toggleSortRaw, sortedRows: sortedVisibleRooms } = useTableSort(
    visibleRooms,
    MEMORIAL_ROOM_SORT_COLUMNS,
    { defaultKey: "id", defaultDir: "desc" }
  );
  const toggleSort = useCallback((key) => {
    toggleSortRaw(key);
    setListPage(1);
  }, [toggleSortRaw]);

  // 필터·검색 변경 시 1페이지로
  useEffect(() => {
    setListPage(1);
  }, [visibilityFilter, appliedSearch]);

  const listTotalPages = Math.max(1, Math.ceil(sortedVisibleRooms.length / LIST_PAGE_SIZE));
  const safeListPage = Math.min(listPage, listTotalPages);
  const pageRooms = useMemo(() => {
    const start = (safeListPage - 1) * LIST_PAGE_SIZE;
    return sortedVisibleRooms.slice(start, start + LIST_PAGE_SIZE);
  }, [sortedVisibleRooms, safeListPage]);

  const listPageNumbers = useMemo(() => {
    const total = listTotalPages;
    const cur = safeListPage;
    if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);
    const pages = new Set([1, total, cur, cur - 1, cur + 1, cur - 2, cur + 2]);
    return [...pages].filter((p) => p >= 1 && p <= total).sort((a, b) => a - b);
  }, [listTotalPages, safeListPage]);

  // 추모관 수에 따른 자동 처리 — 관리자 콘솔(/admin/*)에서는 절대 자동 이동하지 않음
  useEffect(() => {
    if (listLoading) return;
    const path = typeof window !== "undefined" ? window.location.pathname : "";
    if (path.startsWith("/admin")) return;
    if (isAdmin(getCurrentUser({ context: "admin" }))) return;
    if (isAdmin(getCurrentUser({ context: "user" }))) return;

    const defaultId = currentUserId ? getDefaultMemorialRoomId(currentUserId) : null;
    if (defaultId && rooms.some(r => String(r.id) === String(defaultId))) {
      navigate(`/memorial/${defaultId}?tab=home`, { replace: true });
      return;
    }
    if (rooms.length === 1) {
      navigate(`/memorial/${rooms[0].id}?tab=home`, { replace: true });
    }
  }, [rooms, listLoading, currentUserId, navigate]);


  const handleLogout = () => {
    const _isAdmin = isAdmin(getCurrentUser());
    logoutUser();
    setCurrentUser(null);
    setRooms([]);
    navigate(_isAdmin ? "/admin-login" : "/login", { replace: true });
  };

  const handleOpenCreateModal = () => {
    if (!currentUserId) { alert("로그인 후 추모관을 만들 수 있습니다."); navigate("/login"); return; }
    setShowCreateModal(true);
  };
  // 콘텐츠 권한 설정 모달 열기
  const openPermModal = async (room) => {
    setShowPermModal(true);
    setPermLoading(true);
    try {
      const res = await API.get(`/memorial-rooms/${room.id}/permissions`);
      const normalized = normalizePermissionsPayload(res.data);
      setPermMeta({
        planCode: normalized.planCode,
        planLabel: normalized.planLabel,
        permissionSummary: normalized.permissionSummary,
        maxPremiumGrants: normalized.maxPremiumGrants,
      });
      setPermData(normalized.permissions);
    } catch {
      setPermData([]);
      setPermMeta(null);
    }
    finally { setPermLoading(false); }
  };

  const togglePermItem = (idx, checked) => {
    const item = permData[idx];
    if (!item || item.tier_locked) return;

    if (checked && item.is_premium && permMeta?.maxPremiumGrants > 0) {
      const currentPremium = countEnabledPremium(
        Object.fromEntries(permData.map((p) => [p.tab_id, p]))
      );
      if (currentPremium >= permMeta.maxPremiumGrants) {
        alert(`${permMeta.planLabel} 플랜은 프리미엄 기능을 최대 ${permMeta.maxPremiumGrants}개까지 부여할 수 있습니다.`);
        return;
      }
    }

    const next = [...permData];
    next[idx] = { ...next[idx], is_enabled: checked };
    setPermData(next);
  };

  const savePermissions = async (roomId) => {
    setPermWorking(true);
    try {
      // Authorization 헤더는 api.js 인터셉터가 자동 첨부
      await API.put(`/memorial-rooms/${roomId}/permissions`,
        { permissions: permissionsToSavePayload(permData) }
      );
      clearPermissionCache(roomId);
      alert("권한이 저장되었습니다. 추모관을 다시 열면 메뉴에 반영됩니다.");
      setShowPermModal(false);
    } catch (e) { alert(e.response?.data?.detail || '저장 실패'); }
    finally { setPermWorking(false); }
  };

  const handleCloseCreateModal = () => {
    if (createWorking) return;
    setShowCreateModal(false);
    setCreateTitle("");
    setCreateDeceasedName("");
    setCreateBirthDate("");
    setCreateDeathDate("");
    setCreateDescription("");
  };

  const handleCreateRoom = async () => {
    const deceasedName = createDeceasedName.trim();
    const title = (createTitle.trim() || (deceasedName ? `故 ${deceasedName} 추모관` : "")).trim();
    const description = createDescription.trim();
    if (!deceasedName) { alert("고인 성함을 입력해주세요."); return; }
    if (!title)       { alert("추모관 이름을 입력해주세요."); return; }
    if (!assertHeroDescriptionOk(createDescription)) return;
    if (!currentUserId) { alert("로그인이 필요합니다."); navigate("/login"); return; }

    try {
      setCreateWorking(true);
      await API.post(
        "/memorial-rooms/",
        {
          title,
          description: description || undefined,
          owner_user_id: currentUserId,
          deceased_name: deceasedName,
          deceased_birth_date: createBirthDate.trim() || undefined,
          deceased_death_date: createDeathDate.trim() || undefined,
          memorial_name: `故 ${deceasedName}`,
        },
        { params: { current_user_id: currentUserId, current_user_role: currentUserRole } }
      );
      handleCloseCreateModal();
      await fetchRooms();
      alert("새 추모관이 만들어졌습니다.");
    } catch (err) {
      console.error("추모관 생성 오류:", err);
      const detail = err.response?.data?.detail;
      const msg =
        (typeof detail === "object" && detail?.message)
          ? detail.message
          : (typeof detail === "string" ? detail : null);
      alert(msg || "추모관 생성에 실패했습니다.");
      if (detail?.code === "USAGE_LIMIT_EXCEEDED") {
        // 요금제 안내 — 관리자/사용자 공통
        if (window.confirm("요금제 페이지로 이동할까요?")) {
          navigate("/pricing");
        }
      }
    } finally {
      setCreateWorking(false);
    }
  };

  const goToRoom = (id) => {
    if (!id) return;
    navigate(`/memorial/${id}?tab=home&from=admin`);
  };
  const goToPublicRoom = (id) => {
    if (!id) return;
    const path = `/memorial/${id}/view?from=admin`;
    if (!openInNewTab(`${window.location.origin}${path}`)) {
      alert("새 창이 차단되었습니다. 브라우저에서 팝업을 허용해 주세요. 현재 창은 유지됩니다.");
    }
  };

  /* ── 렌더 ── */

  const roomList = (
    <div
      className="admin-room-list"
      style={{
        ["--admin-list-page-size"]: LIST_PAGE_SIZE,
      }}
    >
      <AdminDataTable caption="추모관 목록">
        <thead>
          <tr>
            {[
              { key: "id", label: "#" },
              { key: "title", label: "추모관 이름", className: "admin-cell-left" },
              { key: "deceased_name", label: "고인", className: "admin-cell-left" },
              { key: "owner", label: "사용자", className: "admin-cell-left" },
              { key: "internment", label: "봉안당", className: "admin-cell-left" },
              { key: "image_url", label: "사진" },
            ].map((col) => (
              <AdminSortableTh
                key={col.key}
                label={col.label}
                sortKey={col.key}
                activeKey={sortKey}
                sortDir={sortDir}
                onSort={toggleSort}
                className={col.className}
              />
            ))}
          </tr>
        </thead>
        <tbody>
          {pageRooms.map((room) => {
            const isSelected = selectedRoom?.id === room.id;
            const deceasedLabel = room.deceased_name || room.description || "";
            const ownerLabel = room.owner_name || room.owner_login_id
              ? `${room.owner_name || room.owner_login_id}${room.owner_login_id && room.owner_name ? ` (${room.owner_login_id})` : ""}`
              : (room.owner_user_id ? `#${room.owner_user_id}` : "");
            return (
              <tr
                key={room.id}
                onClick={() => setSelectedRoom(isSelected ? null : room)}
                style={{
                  cursor: "pointer",
                  background: isSelected ? "var(--eruso-navy-50)" : undefined,
                  borderLeft: isSelected ? "3px solid var(--eruso-navy-500)" : "3px solid transparent",
                }}
              >
                <td className="admin-cell-center">{room.id}</td>
                <td className="admin-cell-left admin-cell-ellipsis" title={room.title || undefined}>
                  <strong>{room.title}</strong>
                  {String(room.id) === String(defaultRoomId) && (
                    <span style={{
                      marginLeft: 6, flexShrink: 0, fontSize: 10,
                      background: "var(--eruso-navy-900)", color: "var(--eruso-cream-50)",
                      borderRadius: 2, padding: "2px 6px", fontWeight: 700,
                    }}>
                      기본
                    </span>
                  )}
                </td>
                <td className="admin-cell-left admin-cell-ellipsis" title={deceasedLabel || undefined}>
                  {deceasedLabel || <span style={{ color: "var(--eruso-ink-300)" }}>-</span>}
                </td>
                <td className="admin-cell-left admin-cell-ellipsis" title={ownerLabel || undefined}>
                  {ownerLabel || <span style={{ color: "var(--eruso-ink-300)" }}>-</span>}
                </td>
                <td className="admin-cell-left admin-cell-ellipsis" title={internmentLabel(room)}>
                  {internmentLabel(room) === "미안치" ? (
                    <span style={{ color: "var(--eruso-ink-300)" }}>미안치</span>
                  ) : (
                    internmentLabel(room)
                  )}
                </td>
                <td className="admin-cell-center">
                  {room.image_url
                    ? <span style={{ color: "var(--eruso-success)", fontWeight: 700 }}>✓</span>
                    : <span style={{ color: "var(--eruso-ink-300)" }}>-</span>}
                </td>
              </tr>
            );
          })}
        </tbody>
      </AdminDataTable>

      <div className="admin-list-pagination" role="navigation" aria-label="추모관 목록 페이지">
        <span className="admin-list-pagination__meta">
          {sortedVisibleRooms.length}건 · {safeListPage}/{listTotalPages}페이지
        </span>
        <div className="admin-list-pagination__pages">
          <button
            type="button"
            className="admin-list-pagination__btn"
            disabled={safeListPage <= 1}
            onClick={() => setListPage((p) => Math.max(1, p - 1))}
            aria-label="이전 페이지"
          >
            ‹
          </button>
          {listPageNumbers.map((n, idx) => {
            const prev = listPageNumbers[idx - 1];
            const showGap = prev != null && n - prev > 1;
            return (
              <span key={n} style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
                {showGap ? <span className="admin-list-pagination__gap">…</span> : null}
                <button
                  type="button"
                  className={`admin-list-pagination__btn${n === safeListPage ? " is-active" : ""}`}
                  onClick={() => setListPage(n)}
                  aria-current={n === safeListPage ? "page" : undefined}
                >
                  {n}
                </button>
              </span>
            );
          })}
          <button
            type="button"
            className="admin-list-pagination__btn"
            disabled={safeListPage >= listTotalPages}
            onClick={() => setListPage((p) => Math.min(listTotalPages, p + 1))}
            aria-label="다음 페이지"
          >
            ›
          </button>
        </div>
        <span className="admin-list-pagination__spacer" aria-hidden="true" />
      </div>
    </div>
  );

  const roomPanel = selectedRoom ? (
    <div className="admin-room-panel">
      <div className="admin-room-panel__body admin-room-detail">
        <div className="admin-room-detail__header">
          <h3 className="admin-room-detail__title">{selectedRoom.title}</h3>
          <AdminButton variant="ghost" onClick={() => setSelectedRoom(null)} aria-label="닫기">
            <X size={18} weight="regular" aria-hidden />
          </AdminButton>
        </div>

        <div className={`admin-room-detail__hero${selectedRoom.image_url ? "" : " is-empty"}`}>
          {selectedRoom.image_url ? (
            <img
              src={getBackendAssetUrl(selectedRoom.image_url)}
              alt={selectedRoom.title || "고인"}
            />
          ) : (
            <span>대표 사진 없음</span>
          )}
        </div>

        <div className="admin-room-detail__main">
          <dl className="admin-room-detail__info">
            <div>
              <dt>ID</dt>
              <dd>#{selectedRoom.id}</dd>
            </div>
            <div>
              <dt>이름</dt>
              <dd className="is-strong">{selectedRoom.title}</dd>
            </div>
            <div>
              <dt>설명</dt>
              <dd className="is-clamp">{selectedRoom.description || "-"}</dd>
            </div>
            <div>
              <dt>템플릿</dt>
              <dd>{selectedRoom.template || "classic"}</dd>
            </div>
            <div>
              <dt>추모 행위</dt>
              <dd>
                촛불 {Number(selectedRoom.tribute_candle_count || 0).toLocaleString()} ·
                향 {Number(selectedRoom.tribute_incense_count || 0).toLocaleString()} ·
                꽃 {Number(selectedRoom.tribute_flower_count || 0).toLocaleString()}
              </dd>
            </div>
          </dl>

          <div className="admin-room-detail__actions">
            <AdminButton variant="primary" onClick={() => goToRoom(selectedRoom.id)}>
              추모관 편집
            </AdminButton>
            <AdminButton
              variant="gold"
              onClick={() => handleSetDefaultRoom(selectedRoom.id)}
              disabled={String(selectedRoom.id) === String(defaultRoomId)}
            >
              {String(selectedRoom.id) === String(defaultRoomId) ? "기본 추모관" : "기본으로 설정"}
            </AdminButton>
            <AdminButton variant="secondary" onClick={() => goToPublicRoom(selectedRoom.id)}>
              공개 추모관 보기
            </AdminButton>
            <AdminButton
              variant="secondary"
              onClick={async () => {
                const next = !selectedRoom.is_public;
                try {
                  const { getCurrentUser } = await import("../auth");
                  const u = getCurrentUser();
                  await API.patch(
                    `/memorial-rooms/${selectedRoom.id}/visibility`,
                    null,
                    { params: { is_public: next, current_user_role: u?.role || "admin" } }
                  );
                  setSelectedRoom((prev) => ({ ...prev, is_public: next }));
                  setRooms((prev) => prev.map((r) => (r.id === selectedRoom.id ? { ...r, is_public: next } : r)));
                } catch (e) {
                  alert(e.response?.data?.detail || "변경 실패");
                }
              }}
            >
              {selectedRoom.is_public ? "공개 → 비공개" : "비공개 → 공개"}
            </AdminButton>
            <AdminButton
              variant="secondary"
              onClick={() => {
                if (!openInNewTab(`${window.location.origin}/memorials/wall?split=16`)) {
                  alert("새 창이 차단되었습니다. 브라우저에서 팝업을 허용해 주세요.");
                }
              }}
            >
              분할 보기
            </AdminButton>
            <AdminButton variant="secondary" onClick={() => openPermModal(selectedRoom)}>
              콘텐츠 권한 설정
            </AdminButton>
          </div>
        </div>
      </div>
    </div>
  ) : (
    <div className="admin-room-panel">
      <div className="admin-room-panel__body" style={{ display: "flex", flexDirection: "column", justifyContent: "flex-start", gap: 16 }}>
        <div>
          <div style={{
            fontSize: 11, fontWeight: 600, letterSpacing: "0.12em",
            textTransform: "uppercase", color: "var(--eruso-gold-600)", marginBottom: 4,
          }}>
            overview
          </div>
          <h3 style={{ margin: 0, fontSize: 15, fontWeight: 800, color: "var(--eruso-ink-900)" }}>
            추모관 한눈에 보기
          </h3>
        </div>

        {(() => {
          const withPhoto = rooms.filter((r) => r.image_url).length;
          const stats = [
            { label: "전체", value: rooms.length },
            { label: "공개", value: publicCount },
            { label: "비공개", value: privateCount },
            { label: "사진", value: withPhoto },
          ];
          return (
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
              {stats.map((s) => (
                <div key={s.label} style={{
                  borderBottom: "1px solid var(--eruso-nav-border)",
                  padding: "10px 0",
                }}>
                  <div style={{ fontSize: 11, fontWeight: 600, color: "var(--eruso-ink-500)", marginBottom: 2 }}>
                    {s.label}
                  </div>
                  <div style={{ fontSize: 22, fontWeight: 800, color: "var(--eruso-ink-900)", lineHeight: 1.1 }}>
                    {s.value}
                  </div>
                </div>
              ))}
            </div>
          );
        })()}

        <div>
          <div style={{ fontSize: 13, fontWeight: 800, color: "var(--eruso-ink-900)", marginBottom: 8 }}>
            왼쪽 목록에서 선택하세요
          </div>
          <ul style={{
            margin: 0, padding: "0 0 0 16px", fontSize: 12.5,
            color: "var(--eruso-ink-500)", lineHeight: 1.7,
          }}>
            <li>행을 클릭하면 오른쪽에 상세가 표시됩니다</li>
            <li>다시 클릭하면 이 개요 화면으로 돌아옵니다</li>
            <li>편집은 현재 창, 공개보기는 새 창으로 엽니다</li>
            <li>목록이 많으면 하단 페이지 번호로 이동합니다</li>
          </ul>
        </div>
      </div>
      <div className="admin-room-panel__footer">
        <AdminButton variant="primary" onClick={handleOpenCreateModal}>
          새 추모관 만들기
        </AdminButton>
      </div>
    </div>
  );

  return (
    <AdminPage
      className="admin-page--fill-split"
      variant="navy"
      overline="memorial admin"
      title="추모관 관리"
      sub={
        !listLoading
          ? `전체 ${rooms.length} · 공개 ${publicCount} · 비공개 ${privateCount}`
          : undefined
      }
      action={
        adminView === "list" ? (
          <AdminButton variant="gold" onClick={handleOpenCreateModal}>
            새 추모관
          </AdminButton>
        ) : undefined
      }
    >
      <div className="admin-subtabs" role="tablist" aria-label="추모관 관리">
        {MEMORIAL_ADMIN_TABS.map((view) => (
          <button
            key={view.id}
            type="button"
            role="tab"
            aria-selected={adminView === view.id}
            className={`admin-subtabs__btn${adminView === view.id ? " is-on" : ""}`}
            onClick={() => setAdminView(view.id)}
          >
            <AdminIconLabel Icon={view.Icon}>{view.label}</AdminIconLabel>
          </button>
        ))}
      </div>
      {adminView === "columbarium" ? (
        <ColumbariumAdminPanel
          rooms={rooms}
          onRoomsNeedRefresh={fetchRooms}
        />
      ) : adminView === "roomLedger" ? (
        <ColumbariumInternmentLedger />
      ) : adminView === "slotLedger" ? (
        <ColumbariumSlotLedger />
      ) : (
      <>
      <div className="admin-room-toolbar">
      {errorMessage ? <AdminErrorBanner message={errorMessage} /> : null}

      <AdminDashPeriodBar
        {...period.barProps}
        onSearch={(e) => {
          period.handleSearch(e);
          handleSearchSubmit(e);
        }}
        extraLead={
          <label className="admin-period-search__kw admin-period-search__kw--wide">
            <span className="admin-period-search__kw-phrase">추모관 이름</span>
            <input
              value={searchRoomName}
              onChange={(e) => setSearchRoomName(e.target.value)}
              placeholder="제목·부제"
            />
          </label>
        }
        extra={
          <>
            <label>
              고인 이름
              <input
                value={searchDeceased}
                onChange={(e) => setSearchDeceased(e.target.value)}
                placeholder="고인 성함"
              />
            </label>
            <label>
              사용자 이름
              <input
                value={searchOwner}
                onChange={(e) => setSearchOwner(e.target.value)}
                placeholder="이름·로그인ID"
              />
            </label>
          </>
        }
        extraTail={
          <label className="admin-period-search__kw">
            <span className="admin-period-search__kw-phrase">ID</span>
            <input
              value={searchRoomId}
              onChange={(e) => setSearchRoomId(e.target.value)}
              placeholder="추모관 ID"
            />
          </label>
        }
        extraActions={
          <AdminButton type="button" variant="secondary" onClick={handleSearchReset}>
            초기화
          </AdminButton>
        }
      />

      <AdminStatChips
        value={visibilityFilter}
        onChange={setVisibilityFilter}
        items={[
          { id: "all", label: "전체", count: rooms.length },
          { id: "public", label: "공개", count: publicCount },
          { id: "private", label: "비공개", count: privateCount },
        ]}
      />
      </div>

      <AdminSection
        title="추모관 목록"
        Icon={Buildings}
        count={visibleRooms.length}
        className="admin-list-section"
        action={(
          <AdminExcelDownload
            name="추모관"
            columns={[
              { key: "id", label: "#" },
              { key: "title", label: "추모관 이름" },
              {
                key: "deceased_name",
                label: "고인",
                exportValue: (r) => r.deceased_name || r.description || "",
              },
              {
                key: "owner",
                label: "사용자",
                exportValue: (r) =>
                  r.owner_name || r.owner_login_id
                    ? `${r.owner_name || r.owner_login_id}${r.owner_login_id && r.owner_name ? ` (${r.owner_login_id})` : ""}`
                    : (r.owner_user_id ? `#${r.owner_user_id}` : ""),
              },
              {
                key: "internment",
                label: "봉안당",
                exportValue: internmentLabel,
              },
              {
                key: "image_url",
                label: "사진",
                exportValue: (r) => (r.image_url ? "Y" : "N"),
              },
            ]}
            data={visibleRooms}
          />
        )}
      >
      {listLoading ? (
        <AdminEmptyState title="불러오는 중..." />
      ) : visibleRooms.length === 0 ? (
        <AdminEmptyState
          title={
            hasActiveSearch || visibilityFilter !== "all"
              ? "조건에 맞는 추모관이 없습니다."
              : "등록된 추모관이 없습니다."
          }
          action={
            !hasActiveSearch && visibilityFilter === "all" ? (
              <AdminButton variant="primary" onClick={handleOpenCreateModal}>
                첫 추모관 만들기
              </AdminButton>
            ) : undefined
          }
        />
      ) : (
        <AdminSplitPane list={roomList} panel={roomPanel} />
      )}
      </AdminSection>
      </>
      )}

      {/* 콘텐츠 권한 설정 모달 */}
      {showPermModal && selectedRoom && (
        <AdminDetailModalShell
          onClose={() => setShowPermModal(false)}
          maxWidth={480}
          zIndex={2000}
          ariaLabelledBy="perm-modal-title"
          footer={(
            <div style={{ display:"flex", gap:10 }}>
              <button onClick={() => setShowPermModal(false)}
                style={{ flex:1, padding:"11px", borderRadius:2, border:"1.5px solid #e2e8f0",
                  background:"var(--eruso-cream-50)", color:"var(--eruso-ink-600)", fontSize:14, fontWeight:600, cursor:"pointer" }}>
                취소
              </button>
              <button onClick={() => savePermissions(selectedRoom.id)} disabled={permWorking}
                style={{ flex:2, padding:"11px", borderRadius:2, border:"none",
                  background: permWorking ? "var(--eruso-gold-400)" : "var(--eruso-gold-600)",
                  color:"var(--eruso-cream-50)", fontSize:14, fontWeight:700, cursor:"pointer" }}>
                {permWorking ? "저장 중..." : <AdminIconLabel Icon={FloppyDisk}>권한 저장</AdminIconLabel>}
              </button>
            </div>
          )}
        >
            <h3 id="perm-modal-title" className="admin-detail-modal__title">
              <AdminIconLabel Icon={Key} gap={8}>콘텐츠 권한 설정</AdminIconLabel>
            </h3>
            <p style={{ margin:"0 0 12px", fontSize:13, color:"var(--eruso-ink-500)" }}>
              <strong>{selectedRoom.title}</strong> 추모관에서 사용자에게 노출할 기능을 선택하세요.
            </p>
            {permMeta && (
              <div style={{
                marginBottom: 16, padding: "12px 14px", borderRadius: 2,
                background: "rgba(31,53,86,0.05)", border: "1px solid rgba(31,53,86,0.08)",
              }}>
                <p style={{ margin: "0 0 4px", fontSize: 12, fontWeight: 700, color: "var(--eruso-navy-900)" }}>
                  소유자 요금제: {permMeta.planLabel}
                </p>
                <p style={{ margin: 0, fontSize: 12, color: "var(--eruso-ink-500)", lineHeight: 1.5 }}>
                  {permMeta.permissionSummary}
                </p>
                {permMeta.maxPremiumGrants > 0 && (
                  <p style={{ margin: "8px 0 0", fontSize: 11, color: "var(--eruso-ink-400)" }}>
                    프리미엄 기능 {countEnabledPremium(Object.fromEntries(permData.map((p) => [p.tab_id, p])))}
                    /{permMeta.maxPremiumGrants}개 선택됨
                    {permMeta.planCode === "SHARE" ? ` (최대 ${SHARE_MAX_PREMIUM_GRANTS}개)` : ""}
                  </p>
                )}
              </div>
            )}

            {permLoading ? (
              <div style={{ textAlign:"center", padding:"30px 0", color:"var(--eruso-ink-400)" }}>불러오는 중...</div>
            ) : (
              <div style={{ display:"flex", flexDirection:"column", gap:10 }}>
                {permData.map((perm, idx) => {
                  const isFullUnlock = permMeta?.planCode === "FREE" || permMeta?.planCode === "ETERNAL";
                  const locked = isFullUnlock ? false : !!perm.tier_locked;
                  const on = isFullUnlock ? true : (!locked && !!perm.is_enabled);
                  return (
                  <label key={perm.tab_id}
                    style={{ display:"flex", alignItems:"center", gap:14, padding:"12px 14px",
                      borderRadius:2, border:"1.5px solid",
                      borderColor: locked
                        ? "var(--eruso-ink-200)"
                        : (on ? "var(--eruso-gold-600)" : "var(--eruso-ink-200)"),
                      background: locked
                        ? "var(--eruso-cream-100)"
                        : (on ? "rgba(59,130,246,0.04)" : "var(--eruso-cream-50)"),
                      cursor: locked ? "not-allowed" : "pointer",
                      opacity: locked ? 0.72 : 1,
                      transition:"all 0.15s" }}>
                    <input type="checkbox"
                      checked={on}
                      disabled={locked}
                      onChange={e => togglePermItem(idx, e.target.checked)}
                      style={{ width:18, height:18, cursor: locked ? "not-allowed" : "pointer", accentColor:"var(--eruso-gold-600)" }}
                    />
                    <span style={{ display: "flex", alignItems: "center", justifyContent: "center", width: 28, height: 28 }}>
                      <MemorialTabIcon tabId={perm.tab_id} size={22} muted={locked} />
                    </span>
                    <div>
                      <p style={{ margin:0, fontSize:14, fontWeight:700,
                        color: locked ? "var(--eruso-ink-400)" : (on ? "var(--eruso-ink-900)" : "var(--eruso-ink-400)") }}>
                        {perm.label}
                        {perm.is_premium ? (
                          <span style={{ marginLeft: 6, fontSize: 10, fontWeight: 600, color: "var(--eruso-gold-600)" }}>프리미엄</span>
                        ) : null}
                      </p>
                      <p style={{ margin:0, fontSize:11, color:"var(--eruso-ink-400)" }}>
                        {locked ? (
                          <AdminIconLabel Icon={Lock} gap={4}>요금제에서 사용 불가</AdminIconLabel>
                        ) : on ? (
                          <AdminIconLabel Icon={Eye} gap={4}>사용자에게 노출됨</AdminIconLabel>
                        ) : (
                          <AdminIconLabel Icon={Lock} gap={4}>사용자에게 숨겨짐</AdminIconLabel>
                        )}
                      </p>
                    </div>
                  </label>
                  );
                })}
              </div>
            )}
        </AdminDetailModalShell>
      )}
{showCreateModal && (
        <AdminDetailModalShell
          onClose={handleCloseCreateModal}
          maxWidth={440}
          ariaLabelledBy="create-memorial-title"
          footer={(
            <div style={{ display:"flex", gap:10 }}>
              <button type="button" onClick={handleCloseCreateModal} disabled={createWorking}
                style={{ flex:1, padding:"11px", borderRadius:2, border:"1.5px solid #e2e8f0",
                  background:"var(--eruso-cream-50)", color:"var(--eruso-ink-600)", fontSize:14, fontWeight:600, cursor:"pointer" }}>
                취소
              </button>
              <button type="button" onClick={handleCreateRoom} disabled={createWorking}
                style={{ flex:2, padding:"11px", borderRadius:2, border:"none",
                  background: createWorking ? "rgba(28,42,68,0.4)" : "var(--eruso-navy-900)",
                  color:"var(--eruso-cream-50)", fontSize:14, fontWeight:700,
                  cursor: createWorking ? "not-allowed" : "pointer" }}>
                {createWorking ? "생성 중..." : "✨ 추모관 만들기"}
              </button>
            </div>
          )}
        >
            <h3 id="create-memorial-title" className="admin-detail-modal__title">
              새 추모관 만들기
            </h3>
            <label style={{ display:"block", fontSize:13, fontWeight:600, color:"var(--eruso-ink-600)", marginBottom:6 }}>
              고인 성함 <span style={{ color:"#dc2626" }}>*</span>
            </label>
            <input type="text" value={createDeceasedName}
              onChange={e => {
                const name = e.target.value;
                setCreateDeceasedName(name);
                if (!createTitle.trim() && name.trim()) {
                  setCreateTitle(`故 ${name.trim()} 추모관`);
                }
              }}
              placeholder="예: 홍길동"
              style={{ width:"100%", padding:"10px 14px", borderRadius:2, boxSizing:"border-box",
                border:"1.5px solid #e2e8f0", fontSize:14, marginBottom:14, outline:"none" }} />
            <label style={{ display:"block", fontSize:13, fontWeight:600, color:"var(--eruso-ink-600)", marginBottom:6 }}>
              추모관 이름
            </label>
            <input type="text" value={createTitle} onChange={e => setCreateTitle(e.target.value)}
              placeholder="예: 故 홍길동 추모관"
              style={{ width:"100%", padding:"10px 14px", borderRadius:2, boxSizing:"border-box",
                border:"1.5px solid #e2e8f0", fontSize:14, marginBottom:14, outline:"none" }} />
            <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:10, marginBottom:14 }}>
              <div>
                <label style={{ display:"block", fontSize:13, fontWeight:600, color:"var(--eruso-ink-600)", marginBottom:6 }}>
                  생년월일
                </label>
                <input type="text" value={createBirthDate} onChange={e => setCreateBirthDate(e.target.value)}
                  placeholder="예: 1940-03-15"
                  style={{ width:"100%", padding:"10px 14px", borderRadius:2, boxSizing:"border-box",
                    border:"1.5px solid #e2e8f0", fontSize:14, outline:"none" }} />
              </div>
              <div>
                <label style={{ display:"block", fontSize:13, fontWeight:600, color:"var(--eruso-ink-600)", marginBottom:6 }}>
                  기일
                </label>
                <input type="text" value={createDeathDate} onChange={e => setCreateDeathDate(e.target.value)}
                  placeholder="예: 2024-11-02"
                  style={{ width:"100%", padding:"10px 14px", borderRadius:2, boxSizing:"border-box",
                    border:"1.5px solid #e2e8f0", fontSize:14, outline:"none" }} />
              </div>
            </div>
            <label style={{ display:"block", fontSize:13, fontWeight:600, color:"var(--eruso-ink-600)", marginBottom:6 }}>
              고인 소개 또는 메모 (최대 200자)
            </label>
            <textarea
              value={createDescription}
              onChange={(e) =>
                setCreateDescription(applyHeroDescriptionInput(e.target.value, createDescription))
              }
              placeholder="고인에 대한 간단한 소개를 입력하세요..."
              style={{ width:"100%", padding:"10px 14px", borderRadius:2, boxSizing:"border-box",
                border:"1.5px solid #e2e8f0", fontSize:14, minHeight:80, resize:"vertical",
                fontFamily:"inherit", outline:"none", marginBottom:6 }}
            />
            <div style={{ fontSize:12, color:"var(--eruso-ink-400)", textAlign:"right", marginBottom:0 }}>
              {createDescription.length}/{HERO_DESCRIPTION_MAX_LEN}자
            </div>
        </AdminDetailModalShell>
      )}

    </AdminPage>
  );
}

export default MemorialRoomPage;

