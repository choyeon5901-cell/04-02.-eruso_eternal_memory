import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import API from "../api";
import { getCurrentUser } from "../auth";
import {
  approveIlchon,
  claimIlchon,
  listMyIlchon,
  listOwnerIlchon,
  patchIlchonNotify,
  registerIlchon,
  rejectIlchon,
  revokeIlchon,
  notifyIlchonJesa,
} from "../api/ilchon";
import { apiErrorMessage } from "../utils/apiError";
import { broadcastNoticesChanged } from "../utils/noticeLive";
import { copyToClipboard } from "../utils/clipboard";
import UserSiteChrome from "../components/UserSiteChrome";
import {
  FieldLabel,
  TitleWithHelp,
  HelpHint,
  CenterButtonStack,
  fullWidthBtnStyle,
} from "../components/UiFormHints";

const NAV = {
  display: "inline-flex", alignItems: "center", gap: 7,
  padding: "6px 14px 6px 10px",
  borderRadius: 2, border: "1.5px solid #e2e8f0",
  background: "#fff", color: "#1f3556",
  fontSize: 13, fontWeight: 500, cursor: "pointer",
  fontFamily: "'Pretendard','Noto Sans KR',sans-serif",
};

const STATUS_LABEL = {
  guest: "게스트(대기)",
  pending: "승인 대기",
  active: "일촌",
  rejected: "거절",
  revoked: "해제",
};

const STATUS_TONE = {
  guest: { bg: "#f1f5f9", color: "#64748b" },
  pending: { bg: "#fef3c7", color: "#92400e" },
  active: { bg: "rgba(22,163,74,0.12)", color: "#15803d" },
  rejected: { bg: "#fee2e2", color: "#b91c1c" },
  revoked: { bg: "#f1f5f9", color: "#94a3b8" },
};

function StatusBadge({ status }) {
  const tone = STATUS_TONE[status] || STATUS_TONE.guest;
  return (
    <span style={{
      fontSize: 11, fontWeight: 700, padding: "4px 10px", borderRadius: 2,
      background: tone.bg, color: tone.color, flexShrink: 0,
    }}>
      {STATUS_LABEL[status] || status}
    </span>
  );
}

/**
 * 일촌 관리 — 등록 → 게스트 → 승인 → 일촌 (SHARE+)
 */
export default function MyIlchonPage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const user = getCurrentUser({ allowAdminFallback: true }) || getCurrentUser();

  const [rooms, setRooms] = useState([]);
  const [roomId, setRoomId] = useState(searchParams.get("room_id") || "");
  const [items, setItems] = useState([]);
  const [mine, setMine] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [msg, setMsg] = useState("");
  const [busyId, setBusyId] = useState(null);
  const [claimCode, setClaimCode] = useState(searchParams.get("code") || "");
  const [jesaRoomCode, setJesaRoomCode] = useState("");

  const [form, setForm] = useState({
    guest_name: "",
    guest_phone: "",
    guest_email: "",
    relation_label: "",
    note: "",
    notify_service: true,
    notify_jesa: true,
  });

  const selectedRoom = useMemo(
    () => rooms.find((r) => String(r.id) === String(roomId)),
    [rooms, roomId]
  );

  const loadRooms = useCallback(async () => {
    const uid = user?.id || user?.user_id;
    const res = await API.get("/memorial-rooms/", {
      params: uid ? { current_user_id: uid } : {},
    });
    const list = Array.isArray(res.data) ? res.data : (res.data?.items || []);
    const owned = list.filter((r) => {
      const oid = r.owner_user_id ?? r.owner_id;
      return uid != null && Number(oid) === Number(uid);
    });
    setRooms(owned.length ? owned : list);
    if (!roomId && owned.length) {
      setRoomId(String(owned[0].id));
    } else if (!roomId && list.length) {
      setRoomId(String(list[0].id));
    }
  }, [user, roomId]);

  const loadLists = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [ownerRes, mineRes] = await Promise.all([
        listOwnerIlchon(roomId || undefined),
        listMyIlchon(),
      ]);
      setItems(Array.isArray(ownerRes.data?.items) ? ownerRes.data.items : []);
      setMine(Array.isArray(mineRes.data?.items) ? mineRes.data.items : []);
    } catch (e) {
      setError(apiErrorMessage(e, "일촌 목록을 불러오지 못했습니다."));
    } finally {
      setLoading(false);
    }
  }, [roomId]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        await loadRooms();
      } catch (e) {
        if (!cancelled) setError(apiErrorMessage(e, "추모관 목록을 불러오지 못했습니다."));
      }
    })();
    return () => { cancelled = true; };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    loadLists();
  }, [loadLists]);

  useEffect(() => {
    const next = new URLSearchParams(searchParams);
    if (roomId) next.set("room_id", String(roomId));
    else next.delete("room_id");
    setSearchParams(next, { replace: true });
  }, [roomId]); // eslint-disable-line react-hooks/exhaustive-deps

  const onRegister = async (e) => {
    e.preventDefault();
    if (!roomId) {
      setError("추모관을 선택해 주세요.");
      return;
    }
    setBusyId("register");
    setMsg("");
    setError("");
    try {
      const res = await registerIlchon({
        room_id: Number(roomId),
        ...form,
        guest_name: form.guest_name.trim(),
      });
      const code = res.data?.ilchon?.invite_code;
      setMsg(code
        ? `게스트가 등록되었습니다. 초대 코드: ${code}`
        : "게스트가 등록되었습니다.");
      setForm((f) => ({ ...f, guest_name: "", guest_phone: "", guest_email: "", relation_label: "", note: "" }));
      await loadLists();
    } catch (err) {
      setError(apiErrorMessage(err, "등록에 실패했습니다. (기억의 공유 이상 요금제 필요)"));
    } finally {
      setBusyId(null);
    }
  };

  const runAction = async (id, fn, okMsg) => {
    setBusyId(id);
    setError("");
    setMsg("");
    try {
      await fn(id);
      setMsg(okMsg);
      await loadLists();
    } catch (err) {
      setError(apiErrorMessage(err, "처리에 실패했습니다."));
    } finally {
      setBusyId(null);
    }
  };

  const onClaim = async (e) => {
    e.preventDefault();
    let code = claimCode.trim();
    // 초대 URL 전체를 붙여넣은 경우 코드만 추출
    const m = code.match(/ilchon\/invite\/([^/?#]+)/i);
    if (m) code = decodeURIComponent(m[1]);
    if (!code) return;
    setBusyId("claim");
    setError("");
    setMsg("");
    try {
      await claimIlchon(code);
      setMsg("일촌 신청이 완료되었습니다. 방 주인 승인을 기다려 주세요.");
      setClaimCode("");
      await loadLists();
    } catch (err) {
      setError(apiErrorMessage(err, "신청에 실패했습니다."));
    } finally {
      setBusyId(null);
    }
  };

  const inviteUrl = (code) =>
    `${window.location.origin}/ilchon/invite/${encodeURIComponent(code)}`;

  const copyInvite = async (code) => {
    const url = inviteUrl(code);
    const r = await copyToClipboard(url);
    if (r.ok) {
      setMsg(
        r.via === "share" || r.via === "native"
          ? "공유 창에서 링크를 보내거나 복사해 주세요."
          : "초대 링크를 복사했습니다."
      );
    } else {
      setMsg(url);
    }
  };

  return (
    <UserSiteChrome activeKey="ilchon">
      <div style={{
        background: "var(--eruso-gradient-navy, linear-gradient(135deg,#1F3556,#2D5390))",
        padding: "36px 24px 40px",
      }}>
        <div style={{ maxWidth: 840, margin: "0 auto" }}>
          <div style={{ fontSize: 11, letterSpacing: "0.16em", color: "#C7A65B", fontWeight: 500, marginBottom: 8 }}>
            ILCHON · SHARE+
          </div>
          <TitleWithHelp
            title="일촌 관리"
            as="h1"
            titleStyle={{ fontSize: 26, color: "#F7F1E6", fontWeight: 700 }}
            helpTone="dark"
            help="등록 → 게스트 신청 → 승인 → 일촌 순으로 진행됩니다. 승인된 일촌에게 기일·제사당 알림을 공유하며, 기억의 공유(SHARE) 이상에서 이용할 수 있습니다."
          />
        </div>
      </div>

      <div style={{ maxWidth: 840, margin: "0 auto", padding: "24px 20px 60px", display: "flex", flexDirection: "column", gap: 20 }}>
        {error && (
          <div style={{ padding: 14, background: "#fff", borderRadius: 2, border: "1px solid #fecaca", color: "#b91c1c", fontSize: 14 }}>
            {error}
          </div>
        )}
        {msg && (
          <div style={{ padding: 14, background: "#fff", borderRadius: 2, border: "1px solid #bbf7d0", color: "#166534", fontSize: 14 }}>
            {msg}
          </div>
        )}

        {/* 초대 코드로 신청 */}
        <section style={cardStyle}>
          <TitleWithHelp
            title="초대 코드로 신청"
            titleStyle={h2Style}
            help="받은 초대 코드 또는 링크를 입력하면 일촌 신청이 됩니다. 방 주인 승인 후 알림을 함께 받습니다."
          />
          <form onSubmit={onClaim} style={{ marginTop: 14 }}>
            <FieldLabel required>초대 코드</FieldLabel>
            <input
              value={claimCode}
              onChange={(e) => setClaimCode(e.target.value)}
              placeholder="초대 코드 또는 링크"
              required
              style={inputStyle}
            />
            <CenterButtonStack>
              <button type="submit" disabled={busyId === "claim"} style={{ ...fullWidthBtnStyle, opacity: busyId === "claim" ? 0.7 : 1 }}>
                {busyId === "claim" ? "신청 중…" : "신청하기"}
              </button>
            </CenterButtonStack>
          </form>
        </section>

        {/* 등록 폼 */}
        <section style={cardStyle}>
          <TitleWithHelp
            title="1촌(게스트) 등록"
            titleStyle={h2Style}
            help={`추모관 소유자만 등록할 수 있습니다.${selectedRoom ? ` 현재 선택: ${selectedRoom.title || selectedRoom.memorial_name || `#${selectedRoom.id}`}` : ""}`}
          />
          <div style={{ marginTop: 14, marginBottom: 14 }}>
            <FieldLabel required>추모관</FieldLabel>
            <select
              value={roomId}
              onChange={(e) => setRoomId(e.target.value)}
              style={{ ...inputStyle, width: "100%" }}
            >
              <option value="">선택</option>
              {rooms.map((r) => (
                <option key={r.id} value={r.id}>
                  #{r.id} {r.title || r.memorial_name || "추모관"}
                </option>
              ))}
            </select>
          </div>
          {roomId && (
            <div style={{ marginBottom: 14 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 8 }}>
                <span style={{ fontSize: 13, fontWeight: 700, color: "#1F3556" }}>제사당 알림</span>
                <HelpHint>
                  제사당에서 향불을 켜면 일촌(제사당 알림 ON)에게 자동으로 알림이 갑니다. 재발송은 자동 발송이 안 됐거나 방번호를 다시 알려야 할 때만 사용하세요.
                </HelpHint>
              </div>
              <details>
                <summary style={{ cursor: "pointer", fontSize: 13, color: "#64748b", marginBottom: 8 }}>
                  재발송이 필요할 때만 (선택)
                </summary>
                <FieldLabel>제사당 방번호</FieldLabel>
                <input
                  value={jesaRoomCode}
                  onChange={(e) => setJesaRoomCode(e.target.value.toUpperCase())}
                  placeholder="예: H8MLM6"
                  maxLength={8}
                  style={{ ...inputStyle, width: "100%", letterSpacing: "0.12em", fontWeight: 700 }}
                />
                <CenterButtonStack>
                  <button
                    type="button"
                    style={{ ...fullWidthBtnStyle, opacity: busyId === "jesa" ? 0.7 : 1 }}
                    disabled={busyId === "jesa"}
                    onClick={async () => {
                      setBusyId("jesa");
                      setError("");
                      setMsg("");
                      try {
                        const res = await notifyIlchonJesa(roomId, {
                          jesaRoomCode: jesaRoomCode.trim() || undefined,
                          jesaServiceType: "premium",
                        });
                        const n = res.data?.notified ?? 0;
                        const updated = res.data?.updated ?? 0;
                        const code = res.data?.jesa_room_code;
                        const skipped = res.data?.skipped;
                        setMsg(
                          n > 0
                            ? `일촌 ${n}명에게 제사당 알림을 보냈습니다.${code ? ` (방번호 ${code})` : ""}`
                            : updated > 0
                              ? `기존 알림 ${updated}건에 방번호 ${code || ""}를 반영했습니다.`
                              : skipped === "deduped"
                                ? "잠시 전 이미 알림을 보냈습니다. 방번호를 넣었다면 기존 알림에 반영됩니다."
                                : skipped === "no_recipients"
                                  ? "알림 받을 활성 일촌이 없습니다. (승인 + 제사당 알림 ON 필요)"
                                  : "알림 대상이 없습니다."
                        );
                        if (n > 0 || updated > 0) broadcastNoticesChanged();
                      } catch (err) {
                        setError(apiErrorMessage(err, "제사 알림 발송에 실패했습니다."));
                      } finally {
                        setBusyId(null);
                      }
                    }}
                  >
                    {busyId === "jesa" ? "발송 중…" : "제사당 알림 다시 보내기"}
                  </button>
                </CenterButtonStack>
              </details>
            </div>
          )}
          <form onSubmit={onRegister} style={{ display: "grid", gap: 12 }}>
            <div>
              <FieldLabel required>이름</FieldLabel>
              <input required value={form.guest_name} onChange={(e) => setForm({ ...form, guest_name: e.target.value })} style={inputStyle} />
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
              <div>
                <FieldLabel>관계</FieldLabel>
                <input value={form.relation_label} onChange={(e) => setForm({ ...form, relation_label: e.target.value })} placeholder="아들, 며느리…" style={inputStyle} />
              </div>
              <div>
                <FieldLabel>연락처</FieldLabel>
                <input value={form.guest_phone} onChange={(e) => setForm({ ...form, guest_phone: e.target.value })} style={inputStyle} />
              </div>
            </div>
            <div>
              <FieldLabel>이메일</FieldLabel>
              <input value={form.guest_email} onChange={(e) => setForm({ ...form, guest_email: e.target.value })} style={inputStyle} />
            </div>
            <div>
              <FieldLabel>메모</FieldLabel>
              <input value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} style={inputStyle} />
            </div>

            <div style={{ display: "flex", flexDirection: "column", alignItems: "stretch", gap: 12, marginTop: 4 }}>
              <div style={{ display: "flex", gap: 16, flexWrap: "wrap", fontSize: 13, color: "#334155", justifyContent: "center" }}>
                <label style={{ display: "inline-flex", gap: 6, alignItems: "center", whiteSpace: "nowrap" }}>
                  <input type="checkbox" checked={form.notify_service} onChange={(e) => setForm({ ...form, notify_service: e.target.checked })} />
                  기일·서비스 알림 공유
                </label>
                <label style={{ display: "inline-flex", gap: 6, alignItems: "center", whiteSpace: "nowrap" }}>
                  <input type="checkbox" checked={form.notify_jesa} onChange={(e) => setForm({ ...form, notify_jesa: e.target.checked })} />
                  제사당 알림 공유
                </label>
              </div>

              <CenterButtonStack style={{ marginTop: 0 }}>
                <button type="submit" disabled={busyId === "register"} style={{ ...fullWidthBtnStyle, opacity: busyId === "register" ? 0.7 : 1 }}>
                  {busyId === "register" ? "등록 중…" : "게스트 등록"}
                </button>
              </CenterButtonStack>
            </div>
          </form>
        </section>

        {/* 내 추모관 일촌 목록 */}
        <section style={cardStyle}>
          <h2 style={h2Style}>등록·승인 목록 {roomId ? `(방 #${roomId})` : ""}</h2>
          {loading && <p style={{ color: "#94a3b8" }}>불러오는 중…</p>}
          {!loading && items.length === 0 && (
            <p style={{ color: "#64748b", fontSize: 14 }}>등록된 일촌이 없습니다.</p>
          )}
          <div style={{ display: "flex", flexDirection: "column", gap: 12, marginTop: 8 }}>
            {items.map((n) => (
              <article key={n.id} style={itemStyle}>
                <div style={{ display: "flex", justifyContent: "space-between", gap: 12 }}>
                  <div>
                    <div style={{ fontSize: 16, fontWeight: 700, color: "#1F3556" }}>
                      {n.member_name || n.guest_name || "게스트"}
                      {n.relation_label ? ` · ${n.relation_label}` : ""}
                    </div>
                    <div style={{ fontSize: 12, color: "#64748b", marginTop: 4 }}>
                      코드 {n.invite_code}
                      {n.member_user_id ? ` · 회원 #${n.member_user_id}` : " · 미신청"}
                    </div>
                    <div style={{ fontSize: 12, color: "#94a3b8", marginTop: 4 }}>
                      알림: 서비스 {n.notify_service ? "ON" : "OFF"} · 제사당 {n.notify_jesa ? "ON" : "OFF"}
                    </div>
                  </div>
                  <StatusBadge status={n.status} />
                </div>
                <div style={{ display: "flex", flexDirection: "column", gap: 8, marginTop: 12 }}>
                  <button type="button" style={{ ...fullWidthBtnStyle, maxWidth: "100%", background: "#fff", color: "#1F3556", border: "1.5px solid #e2e8f0" }} onClick={() => copyInvite(n.invite_code)}>초대 링크 복사</button>
                  {n.status === "pending" && (
                    <>
                      <button type="button" style={{ ...fullWidthBtnStyle, maxWidth: "100%" }} disabled={busyId === n.id}
                        onClick={() => runAction(n.id, approveIlchon, "승인되었습니다.")}>승인</button>
                      <button type="button" style={{ ...fullWidthBtnStyle, maxWidth: "100%", background: "#fff", color: "#b91c1c", border: "1.5px solid #fecaca" }} disabled={busyId === n.id}
                        onClick={() => runAction(n.id, rejectIlchon, "거절되었습니다.")}>거절</button>
                    </>
                  )}
                  {n.status === "active" && (
                    <>
                      <button type="button" style={{ ...fullWidthBtnStyle, maxWidth: "100%", background: "#fff", color: "#1F3556", border: "1.5px solid #e2e8f0" }} disabled={busyId === n.id}
                        onClick={() => runAction(n.id, (id) => patchIlchonNotify(id, { notify_service: !n.notify_service }), "알림 설정 변경")}
                      >서비스 알림 {n.notify_service ? "끄기" : "켜기"}</button>
                      <button type="button" style={{ ...fullWidthBtnStyle, maxWidth: "100%", background: "#fff", color: "#1F3556", border: "1.5px solid #e2e8f0" }} disabled={busyId === n.id}
                        onClick={() => runAction(n.id, (id) => patchIlchonNotify(id, { notify_jesa: !n.notify_jesa }), "알림 설정 변경")}
                      >제사당 알림 {n.notify_jesa ? "끄기" : "켜기"}</button>
                      <button type="button" style={{ ...fullWidthBtnStyle, maxWidth: "100%", background: "#fff", color: "#b91c1c", border: "1.5px solid #fecaca" }} disabled={busyId === n.id}
                        onClick={() => runAction(n.id, revokeIlchon, "일촌 관계가 해제되었습니다.")}>관계 해제</button>
                    </>
                  )}
                </div>
              </article>
            ))}
          </div>
        </section>

        {/* 내가 속한 일촌 */}
        <section style={cardStyle}>
          <h2 style={h2Style}>내가 속한 일촌</h2>
          {!loading && mine.length === 0 && (
            <p style={{ color: "#64748b", fontSize: 14 }}>신청·승인된 일촌이 없습니다.</p>
          )}
          <div style={{ display: "flex", flexDirection: "column", gap: 10, marginTop: 8 }}>
            {mine.map((n) => (
              <div key={n.id} style={itemStyle}>
                <div style={{ display: "flex", justifyContent: "space-between", gap: 12 }}>
                  <div>
                    <div style={{ fontWeight: 700, color: "#1F3556" }}>추모관 #{n.room_id}</div>
                    <div style={{ fontSize: 12, color: "#64748b", marginTop: 4 }}>
                      {n.relation_label || "관계 미입력"} · 주인 #{n.owner_user_id}
                    </div>
                  </div>
                  <StatusBadge status={n.status} />
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>
    </UserSiteChrome>
  );
}

const cardStyle = {
  background: "#fff",
  borderRadius: 0,
  borderTop: "1px solid rgba(31,53,86,0.1)",
  borderBottom: "1px solid rgba(31,53,86,0.1)",
  padding: "20px 4px 18px",
};
const itemStyle = {
  background: "transparent",
  borderRadius: 0,
  borderTop: "1px solid rgba(31,53,86,0.08)",
  borderBottom: "1px solid rgba(31,53,86,0.08)",
  padding: "14px 0 12px",
};
const h2Style = { margin: 0, fontSize: 17, fontWeight: 700, color: "#1F3556" };
const inputStyle = {
  width: "100%", boxSizing: "border-box",
  padding: "10px 8px", borderRadius: 0, border: "none",
  borderBottom: "1px solid #e2e8f0",
  fontSize: 14, fontFamily: "inherit", outline: "none", background: "#fff",
};
