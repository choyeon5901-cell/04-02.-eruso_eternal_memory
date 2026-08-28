import { useCallback, useEffect, useMemo, useState } from "react";
import { CheckCircle, ListDashes, Scroll, XCircle } from "@phosphor-icons/react";
import API from "../api";
import {
  createFuneralNotice,
  getFuneralNotice,
  listAdminFuneralNotices,
  parseFuneralNoticeText,
  saveFuneralNotice,
} from "../api/funeralNotice";
import { getCurrentUser, isAdmin } from "../auth";
import {
  AdminPage,
  AdminButton,
  AdminFormActions,
  AdminDataTable,
  AdminSection,
  AdminBadge,
  AdminEmptyState,
  AdminErrorBanner,
  AdminDashPeriodBar,
  AdminExcelDownload,
} from "../components/admin";
import useAdminPeriodSearch from "../hooks/useAdminPeriodSearch";
import { buildBugoShareText } from "../utils/bugoShare";
import { openInNewTab } from "../utils/safeWindowOpen";

const inputStyle = {
  width: "100%",
  boxSizing: "border-box",
  padding: "10px 12px",
  borderRadius: 2,
  border: "1px solid var(--eruso-ink-200)",
  fontSize: 14,
  color: "var(--eruso-ink-900)",
  background: "var(--eruso-cream-50)",
};

const EMPTY_FORM = {
  deceased_name: "",
  birth_date: "",
  age_text: "",
  death_date: "",
  death_place: "",
  funeral_hall_name: "",
  funeral_hall_address: "",
  funeral_hall_phone: "",
  parlor_info: "",
  funeral_datetime: "",
  burial_info: "",
  notice_message: "일일이 한분한분 연락드리지 못함에 널리 혜량해 주시길 바랍니다.",
  contact_name: "",
  contact_phone: "",
  is_published: false,
};

function emptyMourner(relation = "") {
  return {
    id: null,
    name: "",
    relation,
    bank_name: "",
    account_number: "",
    account_holder: "",
    _key: `n-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
  };
}

function calcHyangnyeon(birth, death) {
  if (!birth || !death) return "";
  const by = Number(String(birth).slice(0, 4));
  const dy = Number(String(death).slice(0, 4));
  if (!by || !dy || dy < by) return "";
  const age = dy - by + 1;
  return age >= 1 && age <= 150 ? `향년 ${age}세` : "";
}

function Field({ label, children, full }) {
  return (
    <div style={full ? { gridColumn: "1 / -1" } : undefined}>
      <label style={{
        display: "block", fontSize: 12, fontWeight: 700,
        color: "var(--eruso-ink-500)", marginBottom: 6,
      }}>
        {label}
      </label>
      {children}
    </div>
  );
}

/**
 * 관리자 부고장 등록·관리
 * - 신규: 부고 정보만 입력 → 추모관 자동 생성 (검색 불필요)
 * - 선택: 기존 추모관 연결
 * - 수정: 목록에서 선택
 */
export default function FuneralNoticeAdminPage() {
  const [mode, setMode] = useState("list"); // list | edit
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [q, setQ] = useState("");
  const [appliedQ, setAppliedQ] = useState("");
  const [published, setPublished] = useState("all");
  const period = useAdminPeriodSearch({ defaultKey: "" });

  // editor
  const [roomId, setRoomId] = useState(null);
  const [roomTitle, setRoomTitle] = useState("");
  const [isNewNotice, setIsNewNotice] = useState(false);
  const [linkExisting, setLinkExisting] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [mourners, setMourners] = useState([emptyMourner("장남"), emptyMourner("차남")]);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState("");
  const [msgTone, setMsgTone] = useState("info");

  const setFeedback = (text, tone = "info") => {
    setMsg(text);
    setMsgTone(tone);
  };
  const [editorLoading, setEditorLoading] = useState(false);

  // optional room picker
  const [roomQ, setRoomQ] = useState("");
  const [roomResults, setRoomResults] = useState([]);
  const [roomSearching, setRoomSearching] = useState(false);
  const [hallQ, setHallQ] = useState("");
  const [hallItems, setHallItems] = useState([]);
  const [hallLoading, setHallLoading] = useState(false);

  // 소유 사용자 (나의 부고 노출)
  const [ownerUserId, setOwnerUserId] = useState(null);
  const [ownerLabel, setOwnerLabel] = useState("");
  const [ownerQ, setOwnerQ] = useState("");
  const [ownerResults, setOwnerResults] = useState([]);
  const [ownerSearching, setOwnerSearching] = useState(false);

  // 카톡·문자 붙여넣기 분석
  const [pasteText, setPasteText] = useState("");
  const [parsing, setParsing] = useState(false);

  const adminUser = getCurrentUser({ context: "admin", allowAdminFallback: true });
  const adminId = adminUser?.id || adminUser?.user_id;

  const fetchList = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await listAdminFuneralNotices({
        q: appliedQ,
        published,
        date_from: period.applied.from || undefined,
        date_to: period.applied.to || undefined,
      });
      setItems(Array.isArray(res.data) ? res.data : []);
    } catch (e) {
      setItems([]);
      setError(e.response?.data?.detail || e.message || "목록을 불러오지 못했습니다.");
    } finally {
      setLoading(false);
    }
  }, [appliedQ, published, period.applied.from, period.applied.to]);

  useEffect(() => {
    if (mode === "list") fetchList();
  }, [fetchList, mode]);

  const noticeUrl = useMemo(() => {
    if (!roomId || typeof window === "undefined") return "";
    return `${window.location.origin}/memorial/${roomId}/notice`;
  }, [roomId]);

  const setField = (key, value) => {
    setForm((prev) => {
      const next = { ...prev, [key]: value };
      if (key === "birth_date" || key === "death_date") {
        const age = calcHyangnyeon(
          key === "birth_date" ? value : next.birth_date,
          key === "death_date" ? value : next.death_date
        );
        if (age) next.age_text = age;
      }
      return next;
    });
  };

  const openNew = () => {
    setMode("edit");
    setIsNewNotice(true);
    setLinkExisting(false);
    setRoomId(null);
    setRoomTitle("");
    setForm(EMPTY_FORM);
    setMourners([emptyMourner("장남"), emptyMourner("차남")]);
    setFeedback("");
    setRoomQ("");
    setRoomResults([]);
    setHallQ("");
    setHallItems([]);
    setOwnerUserId(null);
    setOwnerLabel("");
    setOwnerQ("");
    setOwnerResults([]);
    setPasteText("");
    setEditorLoading(false);
  };

  const applyOwnerFromNotice = (data) => {
    if (data?.owner_user_id) {
      setOwnerUserId(data.owner_user_id);
      setOwnerLabel(
        [data.owner_name, data.owner_login_id ? `(${data.owner_login_id})` : null]
          .filter(Boolean)
          .join(" ") || `사용자 #${data.owner_user_id}`
      );
    } else {
      setOwnerUserId(null);
      setOwnerLabel("");
    }
  };

  const loadNoticeForRoom = async (id, title) => {
    setEditorLoading(true);
    setFeedback("");
    setIsNewNotice(false);
    setLinkExisting(false);
    setRoomId(id);
    setRoomTitle(title || `추모관 #${id}`);
    setPasteText("");
    try {
      const res = await getFuneralNotice(id);
      const data = res.data || {};
      setForm({
        ...EMPTY_FORM,
        ...Object.fromEntries(Object.keys(EMPTY_FORM).map((k) => [k, data[k] ?? EMPTY_FORM[k]])),
        is_published: !!data.is_published,
      });
      applyOwnerFromNotice(data);
      const rows = Array.isArray(data.mourners) ? data.mourners : [];
      if (rows.length) {
        setMourners(rows.map((m) => ({
          id: m.id,
          name: m.name || "",
          relation: m.relation || "",
          bank_name: m.bank_name || "",
          account_number: m.account_number || "",
          account_holder: m.account_holder || "",
          _key: `m-${m.id}`,
        })));
      } else {
        setMourners([emptyMourner("장남"), emptyMourner("차남")]);
      }
      setMode("edit");
    } catch (e) {
      setFeedback((e.response?.data?.detail || e.message || "불러오기 실패"), "error");
    } finally {
      setEditorLoading(false);
    }
  };

  const searchOwners = async (e) => {
    e?.preventDefault?.();
    const q = ownerQ.trim();
    setOwnerSearching(true);
    try {
      // 1순위: 내 담당(+미배분) 회원 · 검색어 있으면 필터
      const res = await API.get("/admin/user-assignments", {
        params: {
          scope: "all",
          search: q || undefined,
          page: 1,
          limit: 30,
        },
      });
      let list = res.data?.users || [];
      // 부고 소유자는 담당/미배분만 — 다른 관리자 담당은 제외(슈퍼는 all에서 올 수 있음)
      if (!res.data?.is_super_admin) {
        list = list.filter(
          (u) => !u.assigned_admin_id || u.assigned_admin_id === res.data?.me_id
        );
      }
      if (!q && !list.length) {
        // 폴백: 기존 전체 회원 검색
        const res2 = await API.get("/admin/stats/users", {
          params: { search: q || "", limit: 20, page: 1, include_admin: 0 },
        });
        list = res2.data?.users || [];
      }
      setOwnerResults(Array.isArray(list) ? list : []);
      if (!Array.isArray(list) || !list.length) setFeedback("검색 결과가 없습니다. 사용자 배분 메뉴에서 먼저 소유 등록하세요.", "info");
    } catch (err) {
      try {
        const res2 = await API.get("/admin/stats/users", {
          params: { search: q || "", limit: 20, page: 1, include_admin: 0 },
        });
        const list = res2.data?.users || [];
        setOwnerResults(Array.isArray(list) ? list : []);
      } catch (e2) {
        setOwnerResults([]);
        setFeedback(err.response?.data?.detail || "사용자 검색 실패", "error");
      }
    } finally {
      setOwnerSearching(false);
    }
  };

  const applyParsedFields = (fields) => {
    if (!fields) return;
    setForm((prev) => ({
      ...prev,
      deceased_name: fields.deceased_name || prev.deceased_name,
      birth_date: fields.birth_date || prev.birth_date,
      age_text: fields.age_text || prev.age_text,
      death_date: fields.death_date || prev.death_date,
      death_place: fields.death_place || prev.death_place,
      funeral_hall_name: fields.funeral_hall_name || prev.funeral_hall_name,
      funeral_hall_address: fields.funeral_hall_address || prev.funeral_hall_address,
      funeral_hall_phone: fields.funeral_hall_phone || prev.funeral_hall_phone,
      parlor_info: fields.parlor_info || prev.parlor_info,
      funeral_datetime: fields.funeral_datetime || prev.funeral_datetime,
      burial_info: fields.burial_info || prev.burial_info,
      notice_message: fields.notice_message || prev.notice_message,
      contact_name: fields.contact_name || prev.contact_name,
      contact_phone: fields.contact_phone || prev.contact_phone,
    }));
    const rows = Array.isArray(fields.mourners) ? fields.mourners.filter((m) => m?.name) : [];
    if (rows.length) {
      setMourners(rows.map((m, i) => ({
        id: null,
        name: m.name || "",
        relation: m.relation || "",
        bank_name: m.bank_name || "",
        account_number: m.account_number || "",
        account_holder: m.account_holder || "",
        _key: `p-${i}-${Date.now()}`,
      })));
    }
  };

  const handleParsePaste = async ({ saveAsDraft = false } = {}) => {
    if (!pasteText.trim() || pasteText.trim().length < 5) {
      setFeedback("카톡·문자로 받은 부고 문구를 붙여넣으세요.", "error");
      return;
    }
    setParsing(true);
    setFeedback("");
    try {
      const res = await parseFuneralNoticeText({
        text: pasteText,
        saveAsDraft,
        isPublished: false,
        ownerUserId: ownerUserId || undefined,
      });
      const parsed = res.data?.parsed;
      const saved = res.data?.saved;
      applyParsedFields(parsed?.fields);

      if (saved?.room_id) {
        setIsNewNotice(false);
        setRoomId(saved.room_id);
        setRoomTitle(saved.room_title || `방 #${saved.room_id}`);
        applyOwnerFromNotice(saved);
        setForm((prev) => ({
          ...prev,
          ...Object.fromEntries(Object.keys(EMPTY_FORM).map((k) => [k, saved[k] ?? prev[k]])),
          is_published: !!saved.is_published,
        }));
        if (Array.isArray(saved.mourners) && saved.mourners.length) {
          setMourners(saved.mourners.map((m) => ({
            id: m.id,
            name: m.name || "",
            relation: m.relation || "",
            bank_name: m.bank_name || "",
            account_number: m.account_number || "",
            account_holder: m.account_holder || "",
            _key: `m-${m.id}`,
          })));
        }
        setFeedback(
          `분석 완료·초안 저장됨 (신뢰도 ${parsed?.confidence || "?"} · 방 #${saved.room_id}). 확인 후 공개 저장하세요.`,
          "success"
        );
      } else {
        const warn = (parsed?.warnings || []).join(" ");
        setFeedback(
          `분석 완료 (신뢰도 ${parsed?.confidence || "?"}, 필드 ${parsed?.filled_count || 0}개). ${warn}폼을 확인 후 저장하세요.`,
          parsed?.confidence === "low" ? "error" : "success"
        );
      }
    } catch (e) {
      setFeedback(e.response?.data?.detail || e.message || "분석 실패", "error");
    } finally {
      setParsing(false);
    }
  };

  const searchRooms = async (e) => {
    e?.preventDefault?.();
    if (!adminId) {
      setFeedback("관리자 로그인이 필요합니다.", "error");
      return;
    }
    setRoomSearching(true);
    try {
      const params = {
        current_user_id: adminId,
        current_user_role: isAdmin(adminUser) ? "admin" : "admin",
      };
      const keyword = roomQ.trim();
      if (keyword) {
        if (/^\d+$/.test(keyword)) params.room_id = keyword;
        else params.memorial_name = keyword;
      }
      const res = await API.get("/memorial-rooms/", { params });
      let list = Array.isArray(res.data) ? res.data : [];
      if (!list.length && keyword && !/^\d+$/.test(keyword)) {
        const res2 = await API.get("/memorial-rooms/", {
          params: { ...params, memorial_name: undefined, deceased_name: keyword },
        });
        list = Array.isArray(res2.data) ? res2.data : [];
      }
      setRoomResults(list.slice(0, 30));
    } catch (err) {
      setRoomResults([]);
      setFeedback("추모관 검색 실패: " + (err.response?.data?.detail || err.message), "error");
    } finally {
      setRoomSearching(false);
    }
  };

  const searchHall = async (e) => {
    e?.preventDefault?.();
    const keyword = hallQ.trim();
    if (!keyword) return;
    setHallLoading(true);
    try {
      const res = await API.get("/funeral-facilities/search", {
        params: { q: keyword, page: 1, size: 10 },
      });
      setHallItems(res.data?.items || []);
    } catch {
      setHallItems([]);
    } finally {
      setHallLoading(false);
    }
  };

  const updateMourner = (key, patch) => {
    setMourners((prev) =>
      prev.map((m) => (String(m.id || m._key) === String(key) ? { ...m, ...patch } : m))
    );
  };

  const handleSave = async (publish) => {
    if (!(form.deceased_name || "").trim()) {
      setFeedback("고인 성함을 입력하세요.", "error");
      return;
    }
    if (isNewNotice && linkExisting && !roomId) {
      setFeedback("연결할 추모관을 검색·선택하거나, 「신규 작성」으로 전환하세요.", "error");
      return;
    }
    const mournerPayload = mourners
      .filter((m) => (m.name || "").trim())
      .map((m, i) => ({
        id: m.id || undefined,
        name: m.name.trim(),
        relation: (m.relation || "").trim() || null,
        bank_name: (m.bank_name || "").trim() || null,
        account_number: (m.account_number || "").trim() || null,
        account_holder: (m.account_holder || "").trim() || null,
        sort_order: i,
      }));

    if (!mournerPayload.length) {
      setFeedback("상주를 한 명 이상 등록하세요. (장남·차남 성함)", "error");
      return;
    }
    const noAccount = mournerPayload.filter((m) => !m.account_number);
    if (noAccount.length) {
      const ok = window.confirm(
        "계좌가 없는 상주가 있습니다. 부의금에 계좌가 안 보입니다.\n그래도 저장할까요?"
      );
      if (!ok) return;
    }

    setSaving(true);
    setFeedback("");
    try {
      const basePayload = {
        ...form,
        age_text: calcHyangnyeon(form.birth_date, form.death_date) || form.age_text || null,
        mourners: mournerPayload,
        chief_mourners: mournerPayload
          .map((m) => [m.relation, m.name].filter(Boolean).join(" "))
          .join("\n"),
        is_published: typeof publish === "boolean" ? publish : !!form.is_published,
        ownerUserId: ownerUserId || undefined,
      };

      let data;
      if (isNewNotice && !roomId) {
        const res = await createFuneralNotice({
          ...basePayload,
          room_title: `故 ${form.deceased_name.trim()} 부고`,
        });
        data = res.data || {};
        setIsNewNotice(false);
        setRoomId(data.room_id);
        setRoomTitle(data.room_title || `방 #${data.room_id}`);
      } else if (isNewNotice && linkExisting && roomId) {
        const res = await createFuneralNotice({
          ...basePayload,
          linkRoomId: roomId,
        });
        data = res.data || {};
        setIsNewNotice(false);
        setRoomTitle(data.room_title || roomTitle);
      } else {
        const res = await saveFuneralNotice(roomId, basePayload);
        data = res.data || {};
      }

      setForm((prev) => ({
        ...prev,
        ...Object.fromEntries(
          Object.keys(EMPTY_FORM).map((k) => [k, data[k] ?? prev[k]])
        ),
        is_published: !!data.is_published,
      }));
      applyOwnerFromNotice(data);
      if (Array.isArray(data.mourners) && data.mourners.length) {
        setMourners(data.mourners.map((m) => ({
          id: m.id,
          name: m.name || "",
          relation: m.relation || "",
          bank_name: m.bank_name || "",
          account_number: m.account_number || "",
          account_holder: m.account_holder || "",
          _key: `m-${m.id}`,
        })));
      }
      setFeedback(
        data.is_published
          ? `공개 저장 완료${data.created_room ? " (추모관 자동 생성)" : ""}${
              data.owner_user_id ? ` · 소유자 #${data.owner_user_id} 나의부고 반영` : ""
            }. 아래 링크로 부고를 확인·전달하세요.`
          : `초안 저장 완료${data.created_room ? " (추모관 자동 생성)" : ""}${
              data.owner_user_id ? ` · 소유자 #${data.owner_user_id} 나의부고 반영` : ""
            }. 「공개 저장」하면 부의금이 노출됩니다.`,
        "success"
      );
    } catch (e) {
      setFeedback((e.response?.data?.detail || e.message || "저장 실패"), "error");
    } finally {
      setSaving(false);
    }
  };

  const copyShare = async () => {
    if (!noticeUrl) return;
    const text = buildBugoShareText(form, noticeUrl);
    try {
      await navigator.clipboard.writeText(text);
      setFeedback("부고 문구를 복사했습니다. 카톡·문자에 붙여넣기 하세요.", "success");
    } catch {
      window.prompt("복사하세요", text);
    }
  };

  // ── LIST ──────────────────────────────────────────────
  if (mode === "list") {
    const publishedCount = items.filter((n) => n.is_published).length;
    const listColumns = [
      {
        key: "room_id",
        label: "방",
        sortType: "number",
        align: "center",
        render: (n) => `#${n.room_id}`,
      },
      {
        key: "deceased_name",
        label: "고인",
        align: "left",
        exportValue: (n) => [n.deceased_name, n.room_title].filter(Boolean).join(" · "),
        render: (n) => (
          <>
            <div style={{ fontWeight: 700 }}>{n.deceased_name || "—"}</div>
            <div style={{ fontSize: 12, color: "var(--eruso-ink-400)" }}>{n.room_title || ""}</div>
          </>
        ),
      },
      {
        key: "funeral_hall_name",
        label: "장례식장",
        align: "left",
        render: (n) => n.funeral_hall_name || "—",
      },
      {
        key: "owner_user_id",
        label: "소유자(나의부고)",
        align: "left",
        exportValue: (n) =>
          n.owner_user_id
            ? `${n.owner_name || n.owner_login_id || `#${n.owner_user_id}`}`
            : "미지정",
        render: (n) =>
          n.owner_user_id
            ? `${n.owner_name || n.owner_login_id || `#${n.owner_user_id}`}`
            : "미지정",
      },
      {
        key: "mourners",
        label: "상주/계좌",
        sortType: "number",
        sortValue: (n) => (n.mourners || []).length,
        align: "center",
        exportValue: (n) => {
          const mc = (n.mourners || []).length;
          const ac = (n.mourners || []).filter((m) => m.account_number).length;
          return mc === 0 ? "미등록" : `상주 ${mc} · 계좌 ${ac}`;
        },
        render: (n) => {
          const mc = (n.mourners || []).length;
          const ac = (n.mourners || []).filter((m) => m.account_number).length;
          return mc === 0 ? "미등록" : `상주 ${mc} · 계좌 ${ac}`;
        },
      },
      {
        key: "is_published",
        label: "상태",
        sortType: "boolean",
        align: "center",
        exportValue: (n) => (n.is_published ? "공개" : "초안"),
        render: (n) => (
          <AdminBadge tone={n.is_published ? "success" : "neutral"}>
            {n.is_published ? "공개" : "초안"}
          </AdminBadge>
        ),
      },
      {
        key: "actions",
        label: "",
        sortable: false,
        align: "center",
        render: (n) => (
          <div style={{ display: "flex", gap: 6, justifyContent: "center", flexWrap: "wrap" }}>
            <AdminButton
              variant="secondary"
              onClick={() => loadNoticeForRoom(n.room_id, n.room_title)}
            >
              수정
            </AdminButton>
            {n.is_published ? (
              <AdminButton
                variant="ghost"
                onClick={() => openInNewTab(`/memorial/${n.room_id}/notice`)}
              >
                보기
              </AdminButton>
            ) : null}
          </div>
        ),
      },
    ];

    return (
      <AdminPage
        variant="navy"
        overline="funeral notice admin"
        title="부고장 관리"
        sub={`${items.length}건 · 공개 ${publishedCount}`}
        action={
          <AdminButton variant="gold" onClick={openNew}>
            새 부고장
          </AdminButton>
        }
      >
        <AdminDashPeriodBar
          {...period.barProps}
          onSearch={(e) => {
            period.handleSearch(e);
            setAppliedQ(q.trim());
          }}
          extraLead={
            <label className="admin-period-search__kw">
              <span className="admin-period-search__kw-phrase">공개 여부</span>
              <select value={published} onChange={(e) => setPublished(e.target.value)}>
                <option value="all">전체</option>
                <option value="yes">공개만</option>
                <option value="no">초안만</option>
              </select>
            </label>
          }
          extraTail={
            <label className="admin-period-search__kw">
              <span className="admin-period-search__kw-phrase">키워드 검색</span>
              <input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="고인·장례식장 검색"
              />
            </label>
          }
          extraActions={
            <AdminButton type="button" variant="secondary" onClick={() => { setQ(""); setPublished("all"); }}>
              초기화
            </AdminButton>
          }
        />

        {error ? <AdminErrorBanner message={error} /> : null}

        <AdminSection
          title="부고장 목록"
          Icon={Scroll}
          count={items.length}
          className="admin-list-section"
          action={<AdminExcelDownload name="부고장" columns={listColumns} data={items} />}
        >
          <div className="admin-room-list-card" style={{ flex: 1, minHeight: 280 }}>
            {loading ? (
              <AdminEmptyState title="불러오는 중…" />
            ) : items.length === 0 ? (
              <AdminEmptyState
                title="등록된 부고장이 없습니다"
                desc="「새 부고장」으로 추모관을 선택해 작성하세요."
                action={
                  <AdminButton variant="primary" onClick={openNew}>
                    새 부고장 등록
                  </AdminButton>
                }
              />
            ) : (
              <AdminDataTable caption="부고장 목록" columns={listColumns} data={items} defaultSortKey="room_id" defaultSortDir="desc" />
            )}
          </div>
        </AdminSection>
      </AdminPage>
    );
  }

  // ── EDIT / NEW ────────────────────────────────────────
  return (
    <AdminPage
      variant="navy"
      overline="funeral notice admin"
      title={isNewNotice ? "새 부고장 등록" : "부고장 수정"}
      sub={
        roomId
          ? (roomTitle || `방 #${roomId}`)
          : "추모관 자동 생성 · 정보만 입력"
      }
      action={
        <AdminButton
          variant="secondary"
          onClick={() => { setMode("list"); fetchList(); }}
        >
          <ListDashes size={16} weight="bold" />
          목록으로
        </AdminButton>
      }
    >
      <div style={{ maxWidth: 820, margin: "0 auto", display: "flex", flexDirection: "column", gap: 0 }}>

        {isNewNotice && (
          <AdminSection title="등록 방식">
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 10 }}>
              <AdminButton
                variant={!linkExisting ? "primary" : "secondary"}
                onClick={() => { setLinkExisting(false); setRoomId(null); setRoomTitle(""); setRoomResults([]); }}
              >
                신규 작성 (추천)
              </AdminButton>
              <AdminButton
                variant={linkExisting ? "primary" : "secondary"}
                onClick={() => setLinkExisting(true)}
              >
                기존 추모관에 연결
              </AdminButton>
            </div>
            {!linkExisting ? (
              <p style={{ margin: 0, fontSize: 13, color: "var(--eruso-ink-500)", lineHeight: 1.55 }}>
                전화·팩스 등으로 받은 부고 정보만 입력하면 됩니다.
                저장 시 「故 고인명 부고」 추모관이 자동으로 만들어지고 공개 링크가 생성됩니다.
              </p>
            ) : (
              <>
                <p style={{ margin: "0 0 10px", fontSize: 13, color: "var(--eruso-ink-500)" }}>
                  이미 있는 추모관에 부고를 붙일 때만 검색하세요.
                </p>
                {roomId ? (
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
                    <div>
                      <div style={{ fontWeight: 700, color: "var(--eruso-ink-900)" }}>{roomTitle}</div>
                      <div style={{ fontSize: 13, color: "var(--eruso-ink-500)" }}>방 ID #{roomId}</div>
                    </div>
                    <AdminButton
                      variant="secondary"
                      onClick={() => { setRoomId(null); setRoomTitle(""); }}
                    >
                      다시 검색
                    </AdminButton>
                  </div>
                ) : (
                  <>
                    <form onSubmit={searchRooms} style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                      <input
                        style={{ ...inputStyle, flex: 1, minWidth: 200 }}
                        value={roomQ}
                        onChange={(e) => setRoomQ(e.target.value)}
                        placeholder="추모관 이름 / 고인 이름 / 방 ID"
                      />
                      <AdminButton type="submit" variant="primary" disabled={roomSearching} loading={roomSearching}>
                        검색
                      </AdminButton>
                    </form>
                    {roomResults.length > 0 && (
                      <ul style={{ listStyle: "none", margin: "12px 0 0", padding: 0, maxHeight: 220, overflow: "auto" }}>
                        {roomResults.map((r) => (
                          <li key={r.id}>
                            <button
                              type="button"
                              onClick={() => {
                                setRoomId(r.id);
                                setRoomTitle(r.title || r.memorial_name || `방 #${r.id}`);
                                setRoomResults([]);
                              }}
                              style={{
                                width: "100%", textAlign: "left", padding: "12px",
                                border: "none", borderBottom: "1px solid var(--eruso-nav-border)",
                                background: "transparent", cursor: "pointer", fontFamily: "inherit",
                              }}
                            >
                              <div style={{ fontWeight: 700, color: "var(--eruso-ink-900)" }}>
                                #{r.id} · {r.title || r.memorial_name || "추모관"}
                              </div>
                              <div style={{ fontSize: 12, color: "var(--eruso-ink-500)", marginTop: 2 }}>
                                {[r.deceased_name, r.owner_name || r.owner_login_id].filter(Boolean).join(" · ")}
                              </div>
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}
                  </>
                )}
              </>
            )}
          </AdminSection>
        )}

        {!isNewNotice && roomId && (
          <AdminSection title="추모관">
            <div style={{ fontWeight: 700, color: "var(--eruso-ink-900)" }}>{roomTitle}</div>
            <div style={{ fontSize: 13, color: "var(--eruso-ink-500)" }}>방 ID #{roomId}</div>
          </AdminSection>
        )}

        {(isNewNotice || roomId) && (
          <AdminSection title="카톡·문자 부고 붙여넣기">
            <p style={{ margin: "0 0 10px", fontSize: 13, color: "var(--eruso-ink-500)", lineHeight: 1.55 }}>
              카카오톡·문자로 받은 부고 문구를 붙여넣으면 고인·빈소·발인·상주 등을 자동 분석합니다.
              「분석 후 초안 저장」하면 관리자 목록에 바로 등록됩니다.
            </p>
            <textarea
              style={{ ...inputStyle, minHeight: 140, resize: "vertical", fontFamily: "inherit", lineHeight: 1.5 }}
              value={pasteText}
              onChange={(e) => setPasteText(e.target.value)}
              placeholder={"例)\n故 김OO님께서 별세하심에 아래와 같이 부고를 보내드립니다.\n■ 故 김OO님 부고 ■\n빈소: OO장례식장 특실\n발인: 3월 7일 오전 11시\n상주\n장남 김XX"}
            />
            <div style={{ display: "flex", gap: 8, marginTop: 10, flexWrap: "wrap" }}>
              <AdminButton
                variant="primary"
                disabled={parsing}
                loading={parsing}
                onClick={() => handleParsePaste({ saveAsDraft: false })}
              >
                분석하여 폼 채우기
              </AdminButton>
              <AdminButton
                variant="gold"
                disabled={parsing}
                loading={parsing}
                onClick={() => handleParsePaste({ saveAsDraft: true })}
              >
                분석 후 초안 저장
              </AdminButton>
            </div>
          </AdminSection>
        )}

        {(isNewNotice || roomId) && (
          <AdminSection title="소유 사용자 (나의 부고)">
            <p style={{ margin: "0 0 10px", fontSize: 13, color: "var(--eruso-ink-500)", lineHeight: 1.55 }}>
              저장 시 이 사용자 소유 추모관으로 연결됩니다. 해당 사용자는 「나의 부고」에서 확인·편집할 수 있습니다.
            </p>
            {ownerUserId ? (
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
                <div>
                  <div style={{ fontWeight: 700, color: "var(--eruso-ink-900)" }}>{ownerLabel || `사용자 #${ownerUserId}`}</div>
                  <div style={{ fontSize: 13, color: "var(--eruso-ink-500)" }}>user id #{ownerUserId}</div>
                </div>
                <AdminButton
                  variant="secondary"
                  onClick={() => { setOwnerUserId(null); setOwnerLabel(""); setOwnerResults([]); }}
                >
                  해제
                </AdminButton>
              </div>
            ) : (
              <>
                <form onSubmit={searchOwners} style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                  <input
                    style={{ ...inputStyle, flex: 1, minWidth: 200 }}
                    value={ownerQ}
                    onChange={(e) => setOwnerQ(e.target.value)}
                    placeholder="로그인 ID / 이름 검색"
                  />
                  <AdminButton type="submit" variant="primary" disabled={ownerSearching} loading={ownerSearching}>
                    검색
                  </AdminButton>
                </form>
                {ownerResults.length > 0 && (
                  <ul style={{ listStyle: "none", margin: "12px 0 0", padding: 0, maxHeight: 220, overflow: "auto" }}>
                    {ownerResults.map((u) => (
                      <li key={u.id}>
                        <button
                          type="button"
                          onClick={() => {
                            setOwnerUserId(u.id);
                            setOwnerLabel(`${u.name || u.login_id || `사용자`} (${u.login_id || u.id})`);
                            setOwnerResults([]);
                          }}
                          style={{
                            width: "100%", textAlign: "left", padding: "12px",
                            border: "none", borderBottom: "1px solid var(--eruso-nav-border)",
                            background: "transparent", cursor: "pointer", fontFamily: "inherit",
                          }}
                        >
                          <div style={{ fontWeight: 700, color: "var(--eruso-ink-900)" }}>
                            {u.name || u.login_id || `사용자 #${u.id}`}
                          </div>
                          <div style={{ fontSize: 12, color: "var(--eruso-ink-500)", marginTop: 2 }}>
                            {[u.login_id, u.phone, `#${u.id}`].filter(Boolean).join(" · ")}
                          </div>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
                <p style={{ margin: "10px 0 0", fontSize: 12, color: "var(--eruso-ink-400)" }}>
                  미지정 시 관리자 계정 소유로 저장됩니다 (일반 사용자 나의 부고에는 안 보입니다).
                </p>
              </>
            )}
          </AdminSection>
        )}

        {editorLoading && (
          <AdminEmptyState title="부고장 불러오는 중…" />
        )}

        {!editorLoading && (isNewNotice || roomId) && (
          <>
            <AdminSection title="고인 · 일정">
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
                <Field label="고인 성함 *">
                  <input style={inputStyle} value={form.deceased_name} onChange={(e) => setField("deceased_name", e.target.value)} placeholder="김회찬" />
                </Field>
                <Field label="향년">
                  <input style={inputStyle} value={form.age_text} onChange={(e) => setField("age_text", e.target.value)} placeholder="향년 75세" />
                </Field>
                <Field label="생년월일">
                  <input
                    style={inputStyle}
                    value={form.birth_date || ""}
                    placeholder="1950.03.15 또는 19500315"
                    onChange={(e) => {
                      const raw = e.target.value;
                      const digits = raw.replace(/\D/g, "");
                      if (digits.length === 8) {
                        const y = digits.slice(0, 4);
                        const m = digits.slice(4, 6);
                        const d = digits.slice(6, 8);
                        setField("birth_date", `${y}-${m}-${d}`);
                      } else {
                        setField("birth_date", raw);
                      }
                    }}
                    onBlur={(e) => {
                      const t = e.target.value.trim();
                      if (!t) { setField("birth_date", ""); return; }
                      const dotted = t.match(/^(\d{4})[./-](\d{1,2})[./-](\d{1,2})$/);
                      if (dotted) {
                        setField("birth_date", `${dotted[1]}-${String(dotted[2]).padStart(2, "0")}-${String(dotted[3]).padStart(2, "0")}`);
                      }
                    }}
                  />
                </Field>
                <Field label="별세일">
                  <input
                    style={inputStyle}
                    value={form.death_date || ""}
                    placeholder="2026.02.06 또는 20260206"
                    onChange={(e) => {
                      const raw = e.target.value;
                      const digits = raw.replace(/\D/g, "");
                      if (digits.length === 8) {
                        const y = digits.slice(0, 4);
                        const m = digits.slice(4, 6);
                        const d = digits.slice(6, 8);
                        setField("death_date", `${y}-${m}-${d}`);
                      } else {
                        setField("death_date", raw);
                      }
                    }}
                    onBlur={(e) => {
                      const t = e.target.value.trim();
                      if (!t) { setField("death_date", ""); return; }
                      const dotted = t.match(/^(\d{4})[./-](\d{1,2})[./-](\d{1,2})$/);
                      if (dotted) {
                        setField("death_date", `${dotted[1]}-${String(dotted[2]).padStart(2, "0")}-${String(dotted[3]).padStart(2, "0")}`);
                      }
                    }}
                  />
                </Field>
                <Field label="빈소 (호실)">
                  <input style={inputStyle} value={form.parlor_info} onChange={(e) => setField("parlor_info", e.target.value)} placeholder="특실 / 3호실" />
                </Field>
                <Field label="발인 일시">
                  <input style={inputStyle} value={form.funeral_datetime} onChange={(e) => setField("funeral_datetime", e.target.value)} placeholder="2026년 2월 7일 오전 11시" />
                </Field>
                <Field label="장지" full>
                  <input style={inputStyle} value={form.burial_info} onChange={(e) => setField("burial_info", e.target.value)} placeholder="명복공원" />
                </Field>
                <Field label="안내 문구" full>
                  <textarea
                    style={{ ...inputStyle, minHeight: 72, resize: "vertical", fontFamily: "inherit" }}
                    value={form.notice_message}
                    onChange={(e) => setField("notice_message", e.target.value)}
                  />
                </Field>
              </div>
            </AdminSection>

            <AdminSection title="장례식장">
              <form onSubmit={searchHall} style={{ display: "flex", gap: 8, marginBottom: 12, flexWrap: "wrap" }}>
                <input
                  style={{ ...inputStyle, flex: 1, minWidth: 180 }}
                  value={hallQ}
                  onChange={(e) => setHallQ(e.target.value)}
                  placeholder="장례식장 명칭 검색"
                />
                <AdminButton type="submit" variant="secondary" disabled={hallLoading} loading={hallLoading}>
                  검색
                </AdminButton>
              </form>
              {hallItems.length > 0 && (
                <ul style={{
                  listStyle: "none", margin: "0 0 12px", padding: 0, maxHeight: 160, overflow: "auto",
                  border: "1px solid var(--eruso-nav-border)",
                }}>
                  {hallItems.map((item, idx) => (
                    <li key={idx}>
                      <button
                        type="button"
                        onClick={() => {
                          setField("funeral_hall_name", item.fcltNm || "");
                          setField("funeral_hall_address", item.addr || [item.ctpv, item.sigungu].filter(Boolean).join(" "));
                          setField("funeral_hall_phone", item.telno || "");
                          setHallItems([]);
                        }}
                        style={{
                          width: "100%", textAlign: "left", padding: "10px 12px",
                          border: "none", borderBottom: "1px solid var(--eruso-nav-border)",
                          background: "transparent", cursor: "pointer", fontFamily: "inherit",
                        }}
                      >
                        <div style={{ fontWeight: 700, fontSize: 13 }}>{item.fcltNm}</div>
                        <div style={{ fontSize: 12, color: "var(--eruso-ink-500)" }}>{item.addr || item.telno}</div>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
                <Field label="시설명" full>
                  <input style={inputStyle} value={form.funeral_hall_name} onChange={(e) => setField("funeral_hall_name", e.target.value)} />
                </Field>
                <Field label="주소" full>
                  <input style={inputStyle} value={form.funeral_hall_address} onChange={(e) => setField("funeral_hall_address", e.target.value)} />
                </Field>
                <Field label="전화">
                  <input style={inputStyle} value={form.funeral_hall_phone} onChange={(e) => setField("funeral_hall_phone", e.target.value)} />
                </Field>
                <Field label="연락 담당">
                  <input style={inputStyle} value={form.contact_name} onChange={(e) => setField("contact_name", e.target.value)} placeholder="상주 성함" />
                </Field>
                <Field label="연락처">
                  <input style={inputStyle} value={form.contact_phone} onChange={(e) => setField("contact_phone", e.target.value)} placeholder="010-0000-0000" />
                </Field>
              </div>
            </AdminSection>

            <AdminSection
              title="상주 · 부의금 계좌"
              desc="공개 부고장의 「부의금」에 아래 계좌가 모두 표시됩니다. 방문자가 원하는 상주를 골라 복사합니다."
            >
              <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 12 }}>
                <AdminButton variant="secondary" onClick={() => setMourners((p) => [...p, emptyMourner("장남")])}>+ 장남</AdminButton>
                <AdminButton variant="secondary" onClick={() => setMourners((p) => [...p, emptyMourner("차남")])}>+ 차남</AdminButton>
                <AdminButton variant="secondary" onClick={() => setMourners((p) => [...p, emptyMourner()])}>+ 추가</AdminButton>
              </div>
              <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                {mourners.map((m, idx) => {
                  const key = m.id || m._key;
                  const ok = !!(m.bank_name && m.account_number && m.name);
                  return (
                    <div key={key} style={{
                      border: ok
                        ? "1px solid rgba(22,163,74,0.35)"
                        : "1px solid var(--eruso-warning, #fde68a)",
                      borderRadius: 0,
                      padding: 14,
                      background: ok ? "rgba(22,163,74,0.04)" : "rgba(180,83,9,0.04)",
                    }}>
                      <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 8 }}>
                        <span style={{
                          fontSize: 12, fontWeight: 700,
                          color: ok ? "var(--eruso-success)" : "var(--eruso-warning)",
                        }}>
                          상주 {idx + 1} {ok ? "· 완료" : "· 성함·계좌 입력"}
                        </span>
                        <AdminButton
                          variant="ghost"
                          onClick={() => setMourners((p) => (p.length <= 1 ? p : p.filter((x) => String(x.id || x._key) !== String(key))))}
                        >
                          삭제
                        </AdminButton>
                      </div>
                      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
                        <Field label="호칭"><input style={inputStyle} value={m.relation} placeholder="장남" onChange={(e) => updateMourner(key, { relation: e.target.value })} /></Field>
                        <Field label="성함 *"><input style={inputStyle} value={m.name} placeholder="김우석" onChange={(e) => updateMourner(key, { name: e.target.value })} /></Field>
                        <Field label="은행 *"><input style={inputStyle} value={m.bank_name} placeholder="국민은행" onChange={(e) => updateMourner(key, { bank_name: e.target.value })} /></Field>
                        <Field label="예금주"><input style={inputStyle} value={m.account_holder} placeholder="김우석" onChange={(e) => updateMourner(key, { account_holder: e.target.value })} /></Field>
                        <Field label="계좌번호 *" full>
                          <input style={inputStyle} value={m.account_number} placeholder="000-0000-0000" onChange={(e) => updateMourner(key, { account_number: e.target.value })} />
                        </Field>
                      </div>
                    </div>
                  );
                })}
              </div>
            </AdminSection>

            {msg && (
              <p style={{
                margin: "12px 0 0", fontSize: 14, lineHeight: 1.5,
                display: "flex", alignItems: "flex-start", gap: 6,
                color: msgTone === "success"
                  ? "var(--eruso-success)"
                  : msgTone === "error"
                    ? "var(--eruso-danger)"
                    : "var(--eruso-ink-500)",
              }}>
                {msgTone === "success" ? (
                  <CheckCircle size={18} weight="regular" style={{ flexShrink: 0, marginTop: 1 }} aria-hidden />
                ) : msgTone === "error" ? (
                  <XCircle size={18} weight="regular" style={{ flexShrink: 0, marginTop: 1 }} aria-hidden />
                ) : null}
                <span>{msg}</span>
              </p>
            )}

            {form.is_published && noticeUrl && (
              <AdminSection title="공개 링크">
                <a href={noticeUrl} target="_blank" rel="noreferrer" style={{
                  color: "var(--eruso-ink-900)", fontWeight: 600, wordBreak: "break-all", fontSize: 13,
                }}>
                  {noticeUrl}
                </a>
                <div style={{ display: "flex", gap: 8, marginTop: 12, flexWrap: "wrap" }}>
                  <AdminButton variant="primary" onClick={copyShare}>부고보내기 문구 복사</AdminButton>
                  <AdminButton
                    variant="secondary"
                    onClick={() => openInNewTab(noticeUrl)}
                  >
                    공개 페이지 열기
                  </AdminButton>
                </div>
              </AdminSection>
            )}

            <AdminFormActions>
              <AdminButton
                variant="secondary"
                size="lg"
                disabled={saving}
                loading={saving}
                onClick={() => handleSave(false)}
              >
                초안 저장
              </AdminButton>
              <AdminButton
                variant="gold"
                size="lg"
                disabled={saving}
                loading={saving}
                onClick={() => handleSave(true)}
              >
                공개 저장
              </AdminButton>
            </AdminFormActions>
          </>
        )}
      </div>
    </AdminPage>
  );
}
