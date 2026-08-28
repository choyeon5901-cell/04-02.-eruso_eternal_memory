import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  listMyNotices,
  markAllNoticesRead,
  markNoticeRead,
  markNoticesReadBatch,
} from "../api/notices";
import { getCurrentUser } from "../auth";
import { apiErrorMessage } from "../utils/apiError";
import { broadcastNoticesChanged } from "../utils/noticeLive";
import { openInNewTab } from "../utils/safeWindowOpen";
import UserSiteChrome from "../components/UserSiteChrome";
import {
  TitleWithHelp,
  HelpHint,
  CenterButtonStack,
  fullWidthBtnStyle,
  fullWidthOutlineBtnStyle,
} from "../components/UiFormHints";

const NAV = {
  display: "inline-flex", alignItems: "center", gap: 7,
  padding: "6px 14px 6px 10px",
  borderRadius: 0, border: "1.5px solid #e2e8f0",
  background: "#fff", color: "#1f3556",
  fontSize: 13, fontWeight: 500, cursor: "pointer",
  fontFamily: "'Pretendard','Noto Sans KR',sans-serif",
};

const EVENT_LABEL = {
  death: "기일",
  birth: "생신",
  chuseok: "추석",
  seollal: "설",
  service: "서비스",
  ilchon: "일촌",
  jesa: "제사당",
  jesa_deposit_confirmed: "입금확인",
  payment: "결제",
};

function noticeEventLabel(n) {
  if (n?.event_label && !String(n.event_label).includes("_")) {
    return n.event_label;
  }
  return EVENT_LABEL[n?.event_type] || "알림";
}

function isJesaNotice(n) {
  return (n?.event_type || "") === "jesa" || (n?.category || "") === "jesa";
}

function formatWhen(iso) {
  if (!iso) return "";
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return String(iso).slice(0, 16);
    return d.toLocaleString("ko-KR", {
      year: "numeric", month: "2-digit", day: "2-digit",
      hour: "2-digit", minute: "2-digit",
    });
  } catch {
    return String(iso).slice(0, 16);
  }
}

function previewBody(text, max = 72) {
  const s = String(text || "").replace(/\s+/g, " ").trim();
  if (s.length <= max) return s;
  return `${s.slice(0, max)}…`;
}

const JESA_STANDARD_URL =
  process.env.REACT_APP_JESA_STANDARD_URL || "https://jesa-g.erum2026.co.kr";
const JESA_PREMIUM_URL =
  process.env.REACT_APP_JESA_PREMIUM_URL || "https://jesa-p.erum2026.co.kr";
const JESA_3D_URL =
  process.env.REACT_APP_JESA_3D_URL || "https://jesa-3p.erum2026.co.kr";

function resolveJesaRoomCode(notice) {
  const direct = String(notice?.jesa_room_code || "").trim().toUpperCase();
  if (direct && direct.length >= 4) return direct;
  const body = String(notice?.body || "");
  const m = body.match(/방번호\s*([A-Za-z0-9]{4,12})/i);
  return m ? m[1].toUpperCase() : "";
}

function jesaGuestEntryUrl(notice, nick = "") {
  const svc = String(notice?.jesa_service_type || "premium").toLowerCase();
  const base = (
    svc === "general" || svc === "standard"
      ? JESA_STANDARD_URL
      : svc === "hyangu3d" || svc === "3d" || svc === "jesa-3p"
        ? JESA_3D_URL
        : JESA_PREMIUM_URL
  ).replace(/\/$/, "");
  const code = resolveJesaRoomCode(notice);
  const qs = new URLSearchParams();
  if (code) qs.set("code", code);
  if (nick) qs.set("nick", nick);
  const q = qs.toString();
  return q ? `${base}/approval/request?${q}` : `${base}/approval/request`;
}

function roomCodeLabel(n) {
  const code = resolveJesaRoomCode(n);
  if (code) return `방번호 ${code}`;
  if (n?.room_id) return `추모관 #${n.room_id}`;
  return "";
}

/**
 * 사용자 — 기일·서비스·제사당 공지 알림함
 * 클릭 → 팝업으로 내용 확인
 *  - 기일/서비스: 확인만 (해당 시점에 서비스 이용)
 *  - 제사당: 제사당 이동 버튼으로 언제든 입장
 */
export default function MyNoticesPage() {
  const navigate = useNavigate();
  const [items, setItems] = useState([]);
  const [unread, setUnread] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [selected, setSelected] = useState(null);
  const [selectMode, setSelectMode] = useState(false);
  const [checked, setChecked] = useState(() => new Set());
  const [busy, setBusy] = useState(false);

  const unreadIds = useMemo(
    () => items.filter((n) => !n.is_read).map((n) => n.id),
    [items]
  );
  const checkedCount = checked.size;
  const allUnreadSelected =
    unreadIds.length > 0 && unreadIds.every((id) => checked.has(id));

  const load = useCallback(async (opts = {}) => {
    const soft = !!opts.soft;
    if (!soft) setLoading(true);
    setError("");
    try {
      const res = await listMyNotices(50);
      const next = Array.isArray(res.data?.notices) ? res.data.notices : [];
      setItems(next);
      setUnread(Number(res.data?.unread_count || 0));
      // 소프트 갱신 시 선택 유지(존재하는 ID만)
      setChecked((prev) => {
        if (!prev.size) return prev;
        const alive = new Set(next.map((n) => n.id));
        const kept = new Set([...prev].filter((id) => alive.has(id)));
        return kept.size === prev.size ? prev : kept;
      });
    } catch (e) {
      setError(apiErrorMessage(e, "알림을 불러오지 못했습니다."));
    } finally {
      if (!soft) setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  // 화면을 보고 있는 동안 주기적으로 갱신 — 새로고침 없이 신규 알림 표시
  useEffect(() => {
    const POLL_MS = 8000;
    let bc = null;

    const softRefresh = () => {
      if (typeof document !== "undefined" && document.visibilityState === "hidden") return;
      if (busy) return;
      load({ soft: true });
    };

    const timer = window.setInterval(softRefresh, POLL_MS);

    const onVis = () => {
      if (document.visibilityState === "visible") softRefresh();
    };
    const onFocus = () => softRefresh();
    const onLocal = () => softRefresh();

    document.addEventListener("visibilitychange", onVis);
    window.addEventListener("focus", onFocus);
    window.addEventListener("eruso:notices-changed", onLocal);

    try {
      bc = new BroadcastChannel("eruso-notices");
      bc.onmessage = () => softRefresh();
    } catch {
      bc = null;
    }

    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVis);
      window.removeEventListener("focus", onFocus);
      window.removeEventListener("eruso:notices-changed", onLocal);
      try { bc?.close(); } catch { /* */ }
    };
  }, [load, busy]);

  useEffect(() => {
    if (!selected) return undefined;
    const onKey = (e) => {
      if (e.key === "Escape") setSelected(null);
    };
    window.addEventListener("keydown", onKey);
    // 스크롤바 사라짐으로 레이아웃이 깜빡이지 않게 폭 보정
    const sb = window.innerWidth - document.documentElement.clientWidth;
    const prevOverflow = document.body.style.overflow;
    const prevPad = document.body.style.paddingRight;
    document.body.style.overflow = "hidden";
    if (sb > 0) document.body.style.paddingRight = `${sb}px`;
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prevOverflow;
      document.body.style.paddingRight = prevPad;
    };
  }, [selected]);

  const exitSelectMode = () => {
    setSelectMode(false);
    setChecked(new Set());
  };

  const toggleCheck = (id) => {
    setChecked((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleSelectAllUnread = () => {
    if (allUnreadSelected) {
      setChecked(new Set());
      return;
    }
    setChecked(new Set(unreadIds));
  };

  const applyReadLocally = (ids) => {
    const idSet = new Set(ids);
    setItems((prev) =>
      prev.map((x) => (idSet.has(x.id) ? { ...x, is_read: true } : x))
    );
    setChecked((prev) => {
      const next = new Set([...prev].filter((id) => !idSet.has(id)));
      return next;
    });
  };

  const handleMarkAllRead = async () => {
    if (busy || unread <= 0) return;
    if (!window.confirm(`읽지 않은 알림 ${unread}건을 모두 읽음 처리할까요?`)) return;
    setBusy(true);
    setError("");
    const unreadItems = items.filter((n) => !n.is_read);
    const ids = unreadItems.map((n) => n.id);
    try {
      let done = false;
      // 1) 전용 API
      try {
        await markAllNoticesRead();
        done = true;
      } catch {
        /* fall through */
      }
      // 2) batch API
      if (!done && ids.length) {
        try {
          await markNoticesReadBatch(ids);
          done = true;
        } catch {
          /* fall through */
        }
      }
      // 3) 개별 읽음 (구버전 백엔드 호환 — /{id}/read)
      if (!done) {
        if (!ids.length) throw new Error("읽을 알림이 없습니다.");
        const results = await Promise.allSettled(ids.map((id) => markNoticeRead(id)));
        const ok = results.some((r) => r.status === "fulfilled");
        if (!ok) {
          const firstReject = results.find((r) => r.status === "rejected");
          throw firstReject?.reason || new Error("모두 읽기에 실패했습니다.");
        }
      }
      setItems((prev) => prev.map((x) => ({ ...x, is_read: true })));
      setUnread(0);
      exitSelectMode();
      broadcastNoticesChanged();
    } catch (e) {
      setError(apiErrorMessage(e, "모두 읽기에 실패했습니다."));
    } finally {
      setBusy(false);
    }
  };

  const handleMarkSelectedRead = async () => {
    if (busy || checkedCount <= 0) return;
    const ids = [...checked];
    setBusy(true);
    try {
      const res = await markNoticesReadBatch(ids);
      applyReadLocally(ids);
      setUnread(Number(res.data?.unread_count ?? Math.max(0, unread - ids.length)));
      broadcastNoticesChanged();
      if (checkedCount === unreadIds.length) exitSelectMode();
    } catch (e) {
      setError(apiErrorMessage(e, "선택 읽음 처리에 실패했습니다."));
    } finally {
      setBusy(false);
    }
  };

  const markRead = async (n) => {
    if (!n || n.is_read) return;
    try {
      await markNoticeRead(n.id);
      // 모달이 열린 동안 목록 스타일이 바뀌며 번쩍이지 않도록,
      // 읽음 반영은 닫을 때 일괄 적용
      setSelected((cur) => (cur && cur.id === n.id ? { ...cur, is_read: true, _pendingRead: true } : cur));
    } catch {
      /* ignore */
    }
  };

  const onOpen = async (n) => {
    if (selectMode) {
      if (!n.is_read) toggleCheck(n.id);
      return;
    }
    setSelected({ ...n });
    await markRead(n);
  };

  const closeModal = () => {
    setSelected((cur) => {
      if (cur?._pendingRead) {
        setItems((prev) =>
          prev.map((x) => (x.id === cur.id ? { ...x, is_read: true } : x))
        );
        setUnread((u) => Math.max(0, u - 1));
        broadcastNoticesChanged();
      }
      return null;
    });
  };

  const goJesa = () => {
    const notice = selected;
    closeModal();
    const code = resolveJesaRoomCode(notice);
    const u = getCurrentUser({ context: "user" }) || getCurrentUser();
    const nick = String(u?.name || u?.login_id || "").trim();
    if (code) {
      try { sessionStorage.setItem("eruso_guest_room_code", code); } catch { /* ignore */ }
    }
    if (nick) {
      try { sessionStorage.setItem("eruso_guest_nick", nick); } catch { /* ignore */ }
    }
    const url = jesaGuestEntryUrl(notice, nick);
    if (!openInNewTab(url)) {
      alert("새 창이 차단되었습니다. 브라우저에서 팝업을 허용해 주세요.");
    }
  };

  return (
    <UserSiteChrome activeKey="notices">
      <div style={{
        background: "var(--eruso-gradient-navy, linear-gradient(135deg,#1F3556,#2D5390))",
        padding: "36px 24px 40px",
      }}>
        <div style={{ maxWidth: 720, margin: "0 auto" }}>
          <div style={{ fontSize: 11, letterSpacing: "0.16em", color: "#C7A65B", fontWeight: 500, marginBottom: 8 }}>
            MY NOTICES
          </div>
          <TitleWithHelp
            title="알림"
            as="h1"
            titleStyle={{ fontSize: 26, color: "#F7F1E6", fontWeight: 700 }}
            helpTone="dark"
            help={`알림을 눌러 전체 내용을 확인합니다. 제사당 알림은 언제든 입장할 수 있습니다.${unread > 0 ? ` 읽지 않음 ${unread}건.` : ""}`}
          />
          <CenterButtonStack style={{ marginTop: 18, alignItems: "stretch" }}>
            <button
              type="button"
              disabled={busy || unread <= 0}
              onClick={handleMarkAllRead}
              style={{
                ...fullWidthBtnStyle,
                maxWidth: "100%",
                opacity: busy || unread <= 0 ? 0.45 : 1,
                cursor: busy || unread <= 0 ? "not-allowed" : "pointer",
              }}
            >
              모두 읽기
            </button>
            {!selectMode ? (
              <button
                type="button"
                disabled={busy || unread <= 0}
                onClick={() => setSelectMode(true)}
                style={{
                  ...fullWidthOutlineBtnStyle,
                  maxWidth: "100%",
                  background: "rgba(255,255,255,0.12)",
                  color: "#F7F1E6",
                  borderColor: "rgba(247,241,230,0.35)",
                  opacity: busy || unread <= 0 ? 0.45 : 1,
                  cursor: busy || unread <= 0 ? "not-allowed" : "pointer",
                }}
              >
                선택해서 읽음 처리
              </button>
            ) : (
              <>
                <button
                  type="button"
                  disabled={busy || checkedCount <= 0}
                  onClick={handleMarkSelectedRead}
                  style={{
                    ...fullWidthBtnStyle,
                    maxWidth: "100%",
                    opacity: busy || checkedCount <= 0 ? 0.45 : 1,
                    cursor: busy || checkedCount <= 0 ? "not-allowed" : "pointer",
                  }}
                >
                  선택 읽음{checkedCount > 0 ? ` (${checkedCount})` : ""}
                </button>
                <button
                  type="button"
                  disabled={busy || unreadIds.length === 0}
                  onClick={toggleSelectAllUnread}
                  style={{
                    ...fullWidthOutlineBtnStyle,
                    maxWidth: "100%",
                    background: "rgba(255,255,255,0.12)",
                    color: "#F7F1E6",
                    borderColor: "rgba(247,241,230,0.35)",
                    opacity: busy || unreadIds.length === 0 ? 0.45 : 1,
                    cursor: busy || unreadIds.length === 0 ? "not-allowed" : "pointer",
                  }}
                >
                  {allUnreadSelected ? "선택 해제" : "안 읽은 것 전체 선택"}
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={exitSelectMode}
                  style={{
                    ...fullWidthOutlineBtnStyle,
                    maxWidth: "100%",
                    background: "rgba(255,255,255,0.12)",
                    color: "#F7F1E6",
                    borderColor: "rgba(247,241,230,0.35)",
                  }}
                >
                  취소
                </button>
              </>
            )}
          </CenterButtonStack>
        </div>
      </div>

      <div style={{ maxWidth: 720, margin: "0 auto", padding: "24px 20px 60px" }}>
        {loading && <p style={{ textAlign: "center", color: "#94a3b8" }}>불러오는 중…</p>}
        {error && (
          <div style={{ padding: 16, background: "#fff", borderRadius: 2, border: "1px solid #fecaca", color: "#b91c1c" }}>
            {typeof error === "string" ? error : apiErrorMessage({ response: { data: { detail: error } } }, "알림을 불러오지 못했습니다.")}
          </div>
        )}
        {!loading && !error && items.length === 0 && (
          <div style={{
            textAlign: "center", padding: "48px 20px", background: "#fff",
            borderRadius: 2, border: "1px solid rgba(31,53,86,0.08)",
          }}>
            <p style={{ margin: "0 0 8px", fontSize: 16, fontWeight: 700, color: "#1F3556" }}>알림이 없습니다</p>
            <p style={{ margin: 0, fontSize: 13, color: "#64748b" }}>
              기일·제사당 알림이 발송되면 이 화면에 표시됩니다.
            </p>
          </div>
        )}

        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          {items.map((n) => {
            const label = noticeEventLabel(n);
            const unreadItem = !n.is_read;
            const isChecked = checked.has(n.id);
            return (
              <article
                key={n.id}
                role="button"
                tabIndex={0}
                onClick={() => onOpen(n)}
                onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") onOpen(n); }}
                style={{
                  background: unreadItem ? "rgba(199,166,91,0.08)" : "#fff",
                  borderRadius: 0,
                  borderTop: selectMode && isChecked
                    ? "1.5px solid #1F3556"
                    : unreadItem
                      ? "1px solid rgba(199,166,91,0.45)"
                      : "1px solid rgba(31,53,86,0.1)",
                  borderBottom: selectMode && isChecked
                    ? "1.5px solid #1F3556"
                    : unreadItem
                      ? "1px solid rgba(199,166,91,0.45)"
                      : "1px solid rgba(31,53,86,0.1)",
                  padding: "18px 4px 14px",
                  cursor: "pointer",
                  display: "flex",
                  gap: 12,
                  alignItems: "flex-start",
                }}
              >
                {selectMode && (
                  <input
                    type="checkbox"
                    checked={isChecked}
                    disabled={!unreadItem}
                    aria-label={`${n.title || "알림"} 선택`}
                    onClick={(e) => e.stopPropagation()}
                    onChange={() => {
                      if (unreadItem) toggleCheck(n.id);
                    }}
                    style={{
                      width: 18,
                      height: 18,
                      marginTop: 3,
                      flexShrink: 0,
                      accentColor: "#1F3556",
                      cursor: unreadItem ? "pointer" : "not-allowed",
                    }}
                  />
                )}
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", gap: 12, alignItems: "flex-start" }}>
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <div style={{ fontSize: 16, fontWeight: 700, color: "#1F3556", wordBreak: "keep-all" }}>
                        {n.title || "알림"}
                      </div>
                      <div style={{
                        fontSize: 13, color: "#64748b", marginTop: 8, lineHeight: 1.55,
                        display: "flex", alignItems: "flex-start", gap: 8,
                      }}>
                        <span style={{ flex: 1, minWidth: 0, wordBreak: "keep-all" }}>{previewBody(n.body, 64)}</span>
                        {String(n.body || "").trim().length > 64 ? (
                          <span onClick={(e) => e.stopPropagation()}>
                            <HelpHint>{n.body}</HelpHint>
                          </span>
                        ) : null}
                      </div>
                    </div>
                    <span style={{
                      fontSize: 11, fontWeight: 700, padding: "4px 10px", borderRadius: 0,
                      background: unreadItem ? "rgba(199,166,91,0.2)" : "#f1f5f9",
                      color: unreadItem ? "#8a6d2b" : "#64748b",
                      flexShrink: 0,
                    }}>
                      {unreadItem ? "새 알림" : label}
                    </span>
                  </div>
                  <div style={{
                    marginTop: 12, display: "flex", justifyContent: "space-between",
                    fontSize: 12, color: "#94a3b8", gap: 8, flexWrap: "wrap",
                  }}>
                    <span>
                      {label}
                      {roomCodeLabel(n) ? ` · ${roomCodeLabel(n)}` : ""}
                      {n.jesa_room_code && n.room_id ? ` · 추모관 #${n.room_id}` : ""}
                    </span>
                    <span>{formatWhen(n.created_at)}</span>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </div>

      {selected && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="notice-modal-title"
          onClick={closeModal}
          style={{
            position: "fixed", inset: 0, zIndex: 200,
            background: "rgba(15, 23, 42, 0.45)",
            display: "flex", alignItems: "center", justifyContent: "center",
            padding: 20,
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              width: "100%", maxWidth: 440,
              background: "#fff", borderRadius: 2,
              border: "1px solid rgba(31,53,86,0.1)",
              boxShadow: "0 20px 50px rgba(0,0,0,0.18)",
              padding: "22px 22px 18px",
            }}
          >
            <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: "0.08em", color: "#C7A65B", marginBottom: 8 }}>
              {noticeEventLabel(selected).toUpperCase()}
            </div>
            <h2 id="notice-modal-title" style={{ margin: 0, fontSize: 18, fontWeight: 700, color: "#1F3556", lineHeight: 1.4 }}>
              {selected.title || "알림"}
            </h2>
            <p style={{ margin: "14px 0 0", fontSize: 14, color: "#334155", lineHeight: 1.65, whiteSpace: "pre-wrap" }}>
              {selected.body}
            </p>
            {isJesaNotice(selected) && (
              <div style={{
                marginTop: 14, padding: "12px 14px", borderRadius: 2,
                background: "rgba(31,53,86,0.06)", border: "1px solid rgba(31,53,86,0.1)",
              }}>
                <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: "0.06em", color: "#64748b", marginBottom: 4 }}>
                  제사당 방번호
                </div>
                <div style={{
                  fontSize: 22, fontWeight: 800, letterSpacing: "0.12em",
                  color: "#1F3556", fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
                }}>
                  {resolveJesaRoomCode(selected) || "준비 중"}
                </div>
                {selected.room_id ? (
                  <div style={{ marginTop: 6, fontSize: 12, color: "#94a3b8" }}>
                    추모관 #{selected.room_id}
                  </div>
                ) : null}
              </div>
            )}
            <p style={{ margin: "12px 0 0", fontSize: 12, color: "#94a3b8" }}>
              {formatWhen(selected.created_at)}
              {!isJesaNotice(selected) && selected.room_id ? ` · 추모관 #${selected.room_id}` : ""}
            </p>

            {isJesaNotice(selected) ? (
              <div style={{
                marginTop: 16, padding: 12, borderRadius: 2,
                background: "rgba(199,166,91,0.1)", fontSize: 13, color: "#64748b", lineHeight: 1.5,
              }}>
                게스트 입장 화면으로 이동합니다. 방번호가 보이면 자동으로 입력됩니다.
              </div>
            ) : (
              <div style={{
                marginTop: 16, padding: 12, borderRadius: 2,
                background: "#f8fafc", fontSize: 13, color: "#64748b", lineHeight: 1.5,
              }}>
                기일·서비스 안내는 해당 시점이 되면 서비스를 이용하시면 됩니다.
              </div>
            )}

            <CenterButtonStack>
              {isJesaNotice(selected) && (
                <button type="button" onClick={goJesa} style={{ ...fullWidthBtnStyle, maxWidth: "100%" }}>
                  제사당(게스트)으로 이동
                </button>
              )}
              <button type="button" onClick={closeModal} style={{ ...fullWidthOutlineBtnStyle, maxWidth: "100%" }}>
                확인
              </button>
            </CenterButtonStack>
          </div>
        </div>
      )}
    </UserSiteChrome>
  );
}
