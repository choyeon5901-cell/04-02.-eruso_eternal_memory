import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import API from "../api";
import { getCurrentUser } from "../auth";
import { getBackendAssetUrl } from "../config";
import "../App.css";

function getPublicShareUrl(roomId) {
  return `${window.location.origin}/memorial/${roomId}/view`;
}
function getImageSrc(imageUrl) {
  return getBackendAssetUrl(imageUrl);
}

/* ═══════════════════════════════════════════
   방명록 컴포넌트
═══════════════════════════════════════════ */
const RELATIONS = ["가족", "친구", "동료", "이웃", "지인", "기타"];

function GuestbookSection({ roomId, onCountChange }) {
  const [messages,    setMessages]    = useState([]);
  const [loading,     setLoading]     = useState(true);
  const [submitting,  setSubmitting]  = useState(false);
  const [showForm,    setShowForm]    = useState(false);
  const [success,     setSuccess]     = useState(false);
  const [error,       setError]       = useState("");

  const [guestName,   setGuestName]   = useState("");
  const [relation,    setRelation]    = useState("가족");
  const [msgText,     setMsgText]     = useState("");
  const formRef = useRef(null);

  const loadMessages = useCallback(async () => {
    try {
      setLoading(true);
      const res = await API.get(`/memorial-rooms/${roomId}/guestbook`);
      const msgs = res.data || [];
      setMessages(msgs);
      onCountChange?.(msgs.length);
    } catch {
      /* 조용히 처리 */
    } finally {
      setLoading(false);
    }
  }, [roomId]);

  useEffect(() => { loadMessages(); }, [loadMessages]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    if (!guestName.trim()) { setError("성함을 입력해 주세요."); return; }
    if (!msgText.trim())   { setError("메시지를 입력해 주세요."); return; }

    try {
      setSubmitting(true);
      await API.post(`/memorial-rooms/${roomId}/guestbook`, {
        guest_name:   guestName.trim(),
        message:      msgText.trim(),
        relationship: relation,
      });
      setGuestName(""); setMsgText(""); setRelation("가족");
      setSuccess(true);
      setShowForm(false);
      await loadMessages();
      setTimeout(() => setSuccess(false), 4000);
    } catch (err) {
      setError(err?.response?.data?.detail || "등록 중 오류가 발생했습니다.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section style={{ marginTop: 40 }}>
      {/* 헤더 */}
      <div style={{
        display: "flex", alignItems: "center", justifyContent: "space-between",
        marginBottom: 20,
      }}>
        <h2 style={{ fontFamily: "var(--font-serif)", color: "var(--navy)", margin: 0 }}>
          🕊️ 추모 메시지
          <span style={{
            marginLeft: 10, fontSize: 14, fontWeight: 400,
            color: "var(--text-muted)", background: "var(--bg-card)",
            padding: "2px 10px", borderRadius: 99,
          }}>
            {messages.length}
          </span>
        </h2>
        <button
          type="button"
          onClick={() => { setShowForm((p) => !p); setError(""); }}
          style={{
            padding: "9px 20px",
            background: showForm
              ? "var(--bg-card)"
              : "linear-gradient(135deg, var(--navy), var(--navy-mid))",
            color: showForm ? "var(--navy)" : "#fff",
            border: `1.5px solid ${showForm ? "var(--border)" : "transparent"}`,
            borderRadius: "var(--radius-md)",
            fontWeight: 600, fontSize: 14, cursor: "pointer",
          }}
        >
          {showForm ? "✕ 닫기" : "✏️ 메시지 남기기"}
        </button>
      </div>

      {/* 성공 배너 */}
      {success && (
        <div style={{
          padding: "12px 20px", marginBottom: 16,
          background: "rgba(80,200,120,0.12)",
          border: "1px solid rgba(80,200,120,0.4)",
          borderRadius: "var(--radius-md)", color: "#276749", fontSize: 14,
        }}>
          ✅ 추모 메시지가 등록되었습니다. 고인의 명복을 빕니다.
        </div>
      )}

      {/* 입력 폼 */}
      {showForm && (
        <form
          ref={formRef}
          onSubmit={handleSubmit}
          style={{
            background: "var(--cream)",
            border: "1.5px solid var(--border)",
            borderRadius: "var(--radius-lg)",
            padding: "24px",
            marginBottom: 28,
          }}
        >
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16, marginBottom: 16 }}>
            {/* 성함 */}
            <label>
              <span style={{ fontSize: 13, fontWeight: 600, color: "var(--navy)", display: "block", marginBottom: 6 }}>
                성함 <span style={{ color: "var(--gold)" }}>*</span>
              </span>
              <input
                type="text"
                value={guestName}
                onChange={(e) => setGuestName(e.target.value)}
                placeholder="예: 홍길동"
                maxLength={50}
                style={{
                  width: "100%", padding: "10px 14px", fontSize: 14,
                  border: "1.5px solid var(--border)", borderRadius: "var(--radius-md)",
                  background: "#fff", boxSizing: "border-box",
                }}
              />
            </label>
            {/* 관계 */}
            <label>
              <span style={{ fontSize: 13, fontWeight: 600, color: "var(--navy)", display: "block", marginBottom: 6 }}>
                고인과의 관계
              </span>
              <select
                value={relation}
                onChange={(e) => setRelation(e.target.value)}
                style={{
                  width: "100%", padding: "10px 14px", fontSize: 14,
                  border: "1.5px solid var(--border)", borderRadius: "var(--radius-md)",
                  background: "#fff", boxSizing: "border-box", cursor: "pointer",
                }}
              >
                {RELATIONS.map((r) => <option key={r} value={r}>{r}</option>)}
              </select>
            </label>
          </div>

          {/* 메시지 */}
          <label style={{ display: "block", marginBottom: 16 }}>
            <span style={{ fontSize: 13, fontWeight: 600, color: "var(--navy)", display: "block", marginBottom: 6 }}>
              추모 메시지 <span style={{ color: "var(--gold)" }}>*</span>
            </span>
            <textarea
              value={msgText}
              onChange={(e) => setMsgText(e.target.value)}
              placeholder="고인에 대한 따뜻한 추모의 말씀을 남겨 주세요."
              maxLength={1000}
              rows={4}
              style={{
                width: "100%", padding: "10px 14px", fontSize: 14,
                border: "1.5px solid var(--border)", borderRadius: "var(--radius-md)",
                background: "#fff", resize: "vertical", boxSizing: "border-box",
                lineHeight: 1.7, fontFamily: "inherit",
              }}
            />
            <span style={{ fontSize: 12, color: "var(--text-muted)", float: "right" }}>
              {msgText.length} / 1000
            </span>
          </label>

          {error && (
            <p style={{
              color: "var(--danger, #e53e3e)", fontSize: 13, margin: "0 0 14px",
              padding: "8px 14px", background: "rgba(229,62,62,0.08)",
              borderRadius: "var(--radius-sm)",
            }}>
              ⚠️ {error}
            </p>
          )}

          <div style={{ display: "flex", gap: 10, justifyContent: "flex-end" }}>
            <button
              type="button"
              onClick={() => { setShowForm(false); setError(""); }}
              disabled={submitting}
              style={{
                padding: "10px 20px", background: "transparent",
                border: "1.5px solid var(--border)", borderRadius: "var(--radius-md)",
                fontSize: 14, cursor: "pointer", color: "var(--text-sub)",
              }}
            >
              취소
            </button>
            <button
              type="submit"
              disabled={submitting}
              style={{
                padding: "10px 24px",
                background: submitting
                  ? "var(--text-muted)"
                  : "linear-gradient(135deg, var(--navy), var(--navy-mid))",
                color: "#fff", border: "none",
                borderRadius: "var(--radius-md)",
                fontSize: 14, fontWeight: 600, cursor: submitting ? "not-allowed" : "pointer",
              }}
            >
              {submitting ? "등록 중…" : "메시지 등록"}
            </button>
          </div>
        </form>
      )}

      {/* 메시지 목록 */}
      {loading ? (
        <div style={{ textAlign: "center", padding: 32 }}>
          <div className="spinner" style={{ margin: "0 auto 12px" }} />
          <p style={{ color: "var(--text-muted)", fontSize: 14 }}>불러오는 중…</p>
        </div>
      ) : messages.length === 0 ? (
        <div style={{
          textAlign: "center", padding: "40px 24px",
          color: "var(--text-muted)", fontSize: 14,
          background: "var(--bg-card)", borderRadius: "var(--radius-lg)",
          border: "1.5px dashed var(--border)",
        }}>
          <p style={{ fontSize: 32, marginBottom: 12 }}>🕊️</p>
          아직 추모 메시지가 없습니다.<br />
          첫 번째 메시지를 남겨 주세요.
        </div>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          {messages.map((m) => (
            <article
              key={m.id}
              style={{
                background: "var(--cream)",
                border: "1px solid var(--border)",
                borderRadius: "var(--radius-lg)",
                padding: "18px 20px",
              }}
            >
              <div style={{
                display: "flex", alignItems: "center",
                justifyContent: "space-between", marginBottom: 10,
              }}>
                <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                  <div style={{
                    width: 36, height: 36, borderRadius: "50%",
                    background: "linear-gradient(135deg, var(--navy), var(--navy-mid))",
                    display: "flex", alignItems: "center", justifyContent: "center",
                    color: "#fff", fontWeight: 700, fontSize: 14, flexShrink: 0,
                  }}>
                    {m.guest_name.slice(0, 1)}
                  </div>
                  <div>
                    <span style={{ fontWeight: 700, color: "var(--navy)", fontSize: 15 }}>
                      {m.guest_name}
                    </span>
                    {m.relationship && (
                      <span style={{
                        marginLeft: 8, fontSize: 12, color: "var(--gold)",
                        background: "rgba(201,169,97,0.12)",
                        padding: "2px 8px", borderRadius: 99,
                      }}>
                        {m.relationship}
                      </span>
                    )}
                  </div>
                </div>
                <span style={{ fontSize: 12, color: "var(--text-muted)" }}>
                  {m.created_at}
                </span>
              </div>
              <p style={{
                color: "var(--text-sub)", lineHeight: 1.75, fontSize: 14,
                margin: 0, whiteSpace: "pre-wrap",
              }}>
                {m.message}
              </p>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}

/* ═══════════════════════════════════════════
   입장 게이트
═══════════════════════════════════════════ */
function AccessGate({ room, onPass }) {
  const [inputName,  setInputName]  = useState("");
  const [inputBirth, setInputBirth] = useState("");
  const [error,      setError]      = useState("");
  const [shake,      setShake]      = useState(false);

  const currentUser = getCurrentUser();
  useEffect(() => {
    if (currentUser) onPass();
  }, [currentUser, onPass]);

  const hasDeceasedInfo = room.deceased_name || room.deceased_birth_date;

  const handleSubmit = (e) => {
    e.preventDefault();
    setError("");

    const nameInput  = inputName.trim().replace(/\s+/g, "");
    // 6자리(YYMMDD) → 8자리(YYYYMMDD) 변환, '-'/'.' 제거
    let birthRaw = inputBirth.trim().replace(/[-.\s]/g, "");
    if (birthRaw.length === 6) {
      const yy = parseInt(birthRaw.slice(0, 2), 10);
      const century = yy >= 25 ? "19" : "20";
      birthRaw = century + birthRaw;
    }
    const birthInput = birthRaw;

    const roomNameRaw = (room.deceased_name || room.title || "")
      .replace(/^고\s*|^故\s*/i, "")
      .replace(/\s*추모관.*$/i, "")
      .trim()
      .replace(/\s+/g, "");

    const nameOk = nameInput === roomNameRaw ||
                   nameInput === (room.deceased_name || "").replace(/\s+/g, "");

    const dbBirth = (room.deceased_birth_date || "").replace(/[-.\s]/g, "");
    const birthOk = !room.deceased_birth_date || birthInput === dbBirth;

    if (!nameInput)  { setError("고인의 성함을 입력해 주세요."); triggerShake(); return; }
    if (!nameOk)     { setError("성함이 일치하지 않습니다. 다시 확인해 주세요."); triggerShake(); return; }
    if (room.deceased_birth_date && !birthInput) {
      setError("생년월일을 입력해 주세요."); triggerShake(); return;
    }
    if (!birthOk)    { setError("생년월일이 일치하지 않습니다."); triggerShake(); return; }
    onPass();
  };

  const triggerShake = () => {
    setShake(true);
    setTimeout(() => setShake(false), 500);
  };

  return (
    <main className="page-shell" style={{
      minHeight: "100vh", display: "flex", alignItems: "center",
      justifyContent: "center",
      background: "linear-gradient(160deg, var(--navy-deep) 0%, var(--navy-mid) 100%)",
    }}>
      <div style={{
        background: "var(--cream)", borderRadius: "var(--radius-xl)",
        padding: "48px 40px", maxWidth: 420, width: "100%",
        boxShadow: "0 24px 64px rgba(0,0,0,0.3)", textAlign: "center",
        animation: shake ? "shake 0.4s ease" : "none",
      }}>
        <div style={{ fontSize: 48, marginBottom: 12 }}>🕊️</div>
        <h1 style={{
          fontFamily: "var(--font-serif)", fontSize: "clamp(1.3rem,4vw,1.7rem)",
          color: "var(--navy)", marginBottom: 8,
        }}>
          {room.title}
        </h1>
        <p style={{ color: "var(--text-muted)", fontSize: 14, marginBottom: 32 }}>
          추모관에 입장하시려면 고인의 정보를 확인해 주세요.
        </p>

        <form onSubmit={handleSubmit} style={{ textAlign: "left" }}>
          <label style={{ display: "block", marginBottom: 16 }}>
            <span style={{ fontSize: 13, fontWeight: 600, color: "var(--navy)", display: "block", marginBottom: 6 }}>
              고인의 성함 <span style={{ color: "var(--gold)" }}>*</span>
            </span>
            <input
              type="text" value={inputName}
              onChange={(e) => setInputName(e.target.value)}
              placeholder="예: 김영희"
              style={{
                width: "100%", padding: "12px 16px", borderRadius: "var(--radius-md)",
                border: "1.5px solid var(--border)", fontSize: 15,
                background: "#fff", boxSizing: "border-box",
              }}
            />
          </label>

          {(room.deceased_birth_date || hasDeceasedInfo) && (
            <label style={{ display: "block", marginBottom: 16 }}>
              <span style={{ fontSize: 13, fontWeight: 600, color: "var(--navy)", display: "block", marginBottom: 6 }}>
                생년월일
                {room.deceased_birth_date
                  ? <span style={{ color: "var(--gold)" }}> *</span>
                  : <span style={{ color: "var(--text-muted)", fontWeight: 400 }}> (선택)</span>
                }
              </span>
              <input
                type="text" value={inputBirth}
                onChange={(e) => setInputBirth(e.target.value)}
                placeholder="예: 500315 (6자리) 또는 19500315 (8자리)"
                style={{
                  width: "100%", padding: "12px 16px", borderRadius: "var(--radius-md)",
                  border: "1.5px solid var(--border)", fontSize: 15,
                  background: "#fff", boxSizing: "border-box",
                }}
              />
            </label>
          )}

          {error && (
            <p style={{
              color: "var(--danger, #e53e3e)", fontSize: 13, marginBottom: 16,
              padding: "10px 14px", background: "rgba(229,62,62,0.08)",
              borderRadius: "var(--radius-sm)",
            }}>
              ⚠️ {error}
            </p>
          )}

          <button type="submit" style={{
            width: "100%", padding: "14px",
            background: "linear-gradient(135deg, var(--navy), var(--navy-mid))",
            color: "#fff", border: "none", borderRadius: "var(--radius-md)",
            fontSize: 15, fontWeight: 600, cursor: "pointer", letterSpacing: "0.03em",
          }}>
            추모관 입장
          </button>
        </form>

        <p style={{ marginTop: 20, fontSize: 12, color: "var(--text-muted)", lineHeight: 1.6 }}>
          입력하신 정보는 저장되지 않으며,<br />입장 확인 용도로만 사용됩니다.
        </p>
      </div>

      <style>{`
        @keyframes shake {
          0%,100% { transform: translateX(0); }
          20%      { transform: translateX(-8px); }
          40%      { transform: translateX(8px); }
          60%      { transform: translateX(-6px); }
          80%      { transform: translateX(6px); }
        }
      `}</style>
    </main>
  );
}

/* ═══════════════════════════════════════════
   메인 컴포넌트
═══════════════════════════════════════════ */
function MemorialPublicView() {
  const { id } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  // 게스트 탭에서 이미 검증 후 넘어온 경우 → 게이트 스킵
  // (room 로드 전에는 false, 로드 후 is_public 여부로 재판단)
  const alreadyVerified = location.state?.guestVerified === true || getCurrentUser() !== null;
  const [room,    setRoom]    = useState(null);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState("");
  const [admitted, setAdmitted] = useState(alreadyVerified);  // room 로드 후 is_public이면 true로 재설정
  const [showGuestbook,  setShowGuestbook]  = useState(false);
  const [guestbookCount, setGuestbookCount] = useState(0);
  const [bgmPlaying,     setBgmPlaying]     = useState(false);
  const [bgmMuted,       setBgmMuted]       = useState(false);
  const bgmRef        = useRef(null);   // <audio> fallback
  const bgmAcRef      = useRef(null);   // AudioContext
  const bgmSourceRef  = useRef(null);   // BufferSourceNode
  const bgmGainRef    = useRef(null);   // GainNode (volume/mute)
  const bgmBufferRef  = useRef(null);   // decoded AudioBuffer
  const bgmStartedAt  = useRef(0);      // AudioContext.currentTime when started
  const bgmOffset     = useRef(0);      // 일시정지 위치

  const fetchPublicRoom = useCallback(async () => {
    try {
      setLoading(true);
      setErrorMessage("");
      const res = await API.get(`/memorial-rooms/${id}`);
      setRoom(res.data);
      // 공개 추모관이면 게이트 없이 바로 입장
      if (res.data?.is_public) {
        setAdmitted(true);
      }
    } catch (err) {
      console.error("공개 추모관 조회 오류:", err);
      setErrorMessage("공개 추모관 정보를 불러오지 못했습니다.");
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => { fetchPublicRoom(); }, [fetchPublicRoom]);

  // ── BGM: Web Audio API seamless loop ──────────────────────────────
  // AudioContext + BufferSource로 끊김 없는 루프 구현
  const bgmUrl = room?.bgm_url
    ? (room.bgm_url.startsWith("http")
        ? room.bgm_url
        : `${window.location.protocol}//${window.location.hostname}:8200${room.bgm_url}`)
    : null;

  const bgmVolume = (room?.bgm_volume ?? 40) / 100;

  // AudioContext 초기화 + 버퍼 로드
  const initBgm = async () => {
    if (!bgmUrl) return;
    try {
      if (!bgmAcRef.current) {
        bgmAcRef.current = new (window.AudioContext || window.webkitAudioContext)();
      }
      const ac = bgmAcRef.current;
      if (ac.state === "suspended") await ac.resume();

      if (!bgmBufferRef.current) {
        const res = await fetch(bgmUrl);
        const arrayBuf = await res.arrayBuffer();
        bgmBufferRef.current = await ac.decodeAudioData(arrayBuf);
      }

      // GainNode (볼륨/뮤트)
      if (!bgmGainRef.current) {
        bgmGainRef.current = ac.createGain();
        bgmGainRef.current.connect(ac.destination);
      }
      bgmGainRef.current.gain.value = bgmMuted ? 0 : bgmVolume;

      return true;
    } catch (e) {
      console.warn("BGM Web Audio init failed, fallback to <audio>", e);
      return false;
    }
  };

  const playBgmBuffer = async (offset = 0) => {
    const ok = await initBgm();
    if (!ok) {
      // fallback: <audio> loop
      if (bgmRef.current) {
        bgmRef.current.volume = bgmVolume;
        bgmRef.current.loop = true;
        bgmRef.current.play().then(() => setBgmPlaying(true)).catch(() => {});
      }
      return;
    }
    const ac = bgmAcRef.current;
    // 기존 source 정지
    if (bgmSourceRef.current) {
      try { bgmSourceRef.current.stop(); } catch {}
      bgmSourceRef.current.disconnect();
    }
    const src = ac.createBufferSource();
    src.buffer = bgmBufferRef.current;
    src.loop = true;                         // Web Audio 자체 seamless loop
    src.loopStart = 0;
    src.loopEnd = bgmBufferRef.current.duration;
    src.connect(bgmGainRef.current);
    src.start(0, offset % bgmBufferRef.current.duration);
    bgmSourceRef.current = src;
    bgmStartedAt.current = ac.currentTime - offset;
    bgmOffset.current = 0;
    setBgmPlaying(true);
  };

  const pauseBgm = () => {
    if (bgmSourceRef.current && bgmAcRef.current) {
      bgmOffset.current = bgmAcRef.current.currentTime - bgmStartedAt.current;
      try { bgmSourceRef.current.stop(); } catch {}
      bgmSourceRef.current = null;
      setBgmPlaying(false);
    } else if (bgmRef.current) {
      bgmRef.current.pause();
      setBgmPlaying(false);
    }
  };

  const toggleBgm = () => {
    if (bgmPlaying) pauseBgm();
    else playBgmBuffer(bgmOffset.current);
  };

  const toggleMute = () => {
    const next = !bgmMuted;
    setBgmMuted(next);
    if (bgmGainRef.current) {
      bgmGainRef.current.gain.value = next ? 0 : bgmVolume;
    } else if (bgmRef.current) {
      bgmRef.current.muted = next;
    }
  };

  useEffect(() => {
    if (!admitted || !room?.bgm_url) return;
    if (room.bgm_autoplay === false) return;
    // 브라우저 자동재생 정책: 첫 클릭 이후에만 가능
    const tryAutoPlay = () => {
      playBgmBuffer(0);
      document.removeEventListener("click",      tryAutoPlay);
      document.removeEventListener("touchstart", tryAutoPlay);
    };
    document.addEventListener("click",      tryAutoPlay, { once: true });
    document.addEventListener("touchstart", tryAutoPlay, { once: true });
    return () => {
      document.removeEventListener("click",      tryAutoPlay);
      document.removeEventListener("touchstart", tryAutoPlay);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [admitted, room?.bgm_url]);

  // 언마운트 시 정리
  useEffect(() => {
    return () => {
      if (bgmSourceRef.current) { try { bgmSourceRef.current.stop(); } catch {} }
      if (bgmAcRef.current)     { bgmAcRef.current.close(); }
    };
  }, []);

  const appliedTemplate = useMemo(() => {
    const template = room?.template || "classic";
    const allowed  = ["classic", "modern", "garden", "minimalist"];
    return allowed.includes(template) ? template : "classic";
  }, [room?.template]);

  // 템플릿별 배경색
  const getTemplateBg = (tpl) => ({
    modern:      "#111827",
    garden:      "#eef7ec",
    minimalist:  "#fafafa",
    classic:     "#fffaf0",
  }[tpl] || "#fffaf0");

  const handleCopyShareUrl = async () => {
    const shareUrl = getPublicShareUrl(id);
    try {
      await navigator.clipboard.writeText(shareUrl);
      alert("공개 추모관 주소가 복사되었습니다.");
    } catch {
      window.prompt("공개 추모관 주소를 복사하세요:", shareUrl);
    }
  };

  const handlePass = useCallback(() => setAdmitted(true), []);

  if (loading) {
    return (
      <main className="page-shell" style={{
        display: "flex", alignItems: "center", justifyContent: "center", minHeight: "100vh",
      }}>
        <div style={{ textAlign: "center" }}>
          <div className="spinner" style={{ margin: "0 auto 16px" }} />
          <p style={{ color: "var(--text-muted)" }}>공개 추모관을 불러오는 중입니다…</p>
        </div>
      </main>
    );
  }

  if (errorMessage || !room) {
    return (
      <main className="page-shell">
        <div className="public-view-toolbar">
          <button
            className="btn btn-ghost btn-sm"
            type="button"
            onClick={() => {
              const u = getCurrentUser();
              navigate(u ? '/home' : '/login', { replace: true });
            }}
          >← 목록으로</button>
        </div>
        <p style={{ color: "var(--danger)", padding: "24px 0" }}>
          {errorMessage || "공개 추모관 정보를 찾을 수 없습니다."}
        </p>
      </main>
    );
  }

  if (!admitted) {
    return <AccessGate room={room} onPass={handlePass} />;
  }

  return (
    <main style={{
      width: "100vw",
      height: "100vh",
      overflow: "hidden",
      display: "flex",
      flexDirection: "column",
      background: getTemplateBg(appliedTemplate),
      position: "relative",
    }}>
      {/* ── 툴바 (얇게, 화면 상단 고정) ── */}
      <div style={{
        display: "flex",
        justifyContent: "space-between",
        alignItems: "center",
        padding: "8px 20px",
        background: "rgba(0,0,0,0.35)",
        backdropFilter: "blur(8px)",
        flexShrink: 0,
        zIndex: 10,
      }}>
        <button
          type="button"
          style={{
            color: "rgba(255,255,255,0.85)", fontSize: 13,
            textDecoration: "none", fontWeight: 600,
            background: "none", border: "none", cursor: "pointer", padding: 0,
          }}
          onClick={() => {
            const u = getCurrentUser();
            if (u) {
              navigate('/home');
            } else {
              // 게스트: 로그인 화면으로 (키오스크에서 왔을 경우 키오스크로)
              const from = location.state?.from || 'login';
              navigate(from === 'kiosk' ? '/kiosk' : '/login', { replace: true });
            }
          }}
        >
          ← 추모관 편집으로 가기
        </button>
        <div style={{ display: "flex", gap: 8 }}>
          <button
            style={{
              padding: "5px 14px", fontSize: 12, fontWeight: 600,
              background: "rgba(201,169,97,0.85)", color: "#fff",
              border: "none", borderRadius: 99, cursor: "pointer",
            }}
            type="button" onClick={handleCopyShareUrl}
          >
            🔗 공유
          </button>
          <button
            style={{
              padding: "5px 14px", fontSize: 12, fontWeight: 600,
              background: "rgba(255,255,255,0.18)", color: "#fff",
              border: "1px solid rgba(255,255,255,0.3)",
              borderRadius: 99, cursor: "pointer",
            }}
            type="button"
            onClick={() => setShowGuestbook(g => !g)}
          >
            {showGuestbook ? "🕊️ 추모관" : "✉️ 방명록"}
            {guestbookCount > 0 && (
              <span style={{
                marginLeft: 6, background: "var(--gold)",
                color: "#fff", borderRadius: 99,
                padding: "1px 7px", fontSize: 11, fontWeight: 800,
              }}>{guestbookCount}</span>
            )}
          </button>
        </div>
      </div>

      {/* ── BGM 숨겨진 audio 태그 ── */}
      {room?.bgm_url && (
        <audio
          ref={bgmRef}
          src={room.bgm_url.startsWith("http") ? room.bgm_url : `${window.location.protocol}//${window.location.hostname}:8200${room.bgm_url}`}
          loop
          style={{ display:"none" }}
          onPlay={() => setBgmPlaying(true)}
          onPause={() => setBgmPlaying(false)}
        />
      )}

      {/* ── BGM 플로팅 컨트롤 ── */}
      {room?.bgm_url && (
        <div style={{
          position: "fixed", bottom: 24, right: 24, zIndex: 200,
          background: "rgba(44,62,80,0.85)", backdropFilter: "blur(8px)",
          borderRadius: 99, padding: "7px 16px 7px 12px",
          display: "flex", alignItems: "center", gap: 8,
          boxShadow: "0 4px 20px rgba(0,0,0,0.3)", color: "#fff",
          fontSize: 12, fontWeight: 600, cursor: "pointer",
          transition: "opacity 0.2s",
        }}>
          <button type="button"
            onClick={() => {
              toggleBgm();
            }}
            style={{ background:"none", border:"none", color:"#fff", fontSize:18, cursor:"pointer", lineHeight:1, padding:0 }}
            aria-label={bgmPlaying ? "일시정지" : "재생"}
          >{bgmPlaying ? "⏸" : "▶️"}</button>
          <span style={{ overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap", maxWidth:110, fontSize:11 }}>
            {room.bgm_title || "배경음악"}
          </span>
          <button type="button"
            onClick={toggleMute}
            style={{ background:"none", border:"none", color:"#fff", fontSize:14, cursor:"pointer", padding:0, opacity: bgmMuted ? 0.4 : 1 }}
            aria-label={bgmMuted ? "음소거 해제" : "음소거"}
          >{bgmMuted ? "🔇" : "🔊"}</button>
        </div>
      )}

      {/* ── 본문: 추모관 | 방명록 토글 ── */}
      <div style={{ flex: 1, overflow: "hidden", position: "relative" }}>
        {/* 추모관 뷰 */}
        <div style={{
          position: "absolute", inset: 0,
          opacity: showGuestbook ? 0 : 1,
          pointerEvents: showGuestbook ? "none" : "auto",
          transition: "opacity 0.3s",
          overflow: "hidden",
        }}>
          <PublicTemplateRenderer room={room} template={appliedTemplate} />
        </div>

        {/* 방명록 뷰 */}
        <div style={{
          position: "absolute", inset: 0,
          opacity: showGuestbook ? 1 : 0,
          pointerEvents: showGuestbook ? "auto" : "none",
          transition: "opacity 0.3s",
          overflowY: "auto",
          background: getTemplateBg(appliedTemplate),
          padding: "20px 16px 40px",
        }}>
          <div style={{ maxWidth: 640, margin: "0 auto" }}>
            <GuestbookSection roomId={id} onCountChange={setGuestbookCount} />
          </div>
        </div>
      </div>
    </main>
  );
}

/* ═══════════════════════════════════════════
   템플릿 렌더러
═══════════════════════════════════════════ */
function PublicTemplateRenderer({ room, template }) {
  if (template === "modern")     return <ModernPublicTemplate     room={room} />;
  if (template === "garden")     return <GardenPublicTemplate     room={room} />;
  if (template === "minimalist") return <MinimalistPublicTemplate room={room} />;
  return <ClassicPublicTemplate room={room} />;
}

function ClassicPublicTemplate({ room }) {
  const hasContent = room.deceased_biography || room.description || room.visitor_message;
  return (
    <section style={{
      width: "100%", height: "100%",
      display: "flex", flexDirection: "column",
      background: "linear-gradient(160deg, #1a1a2e 0%, #2c3e50 100%)",
      boxSizing: "border-box",
      overflow: "hidden",
    }}>
      {/* ── 상단: 사진 + 이름 (고정 높이) ── */}
      <div style={{
        display: "flex",
        flexShrink: 0,
        height: hasContent ? "55%" : "100%",
        alignItems: "center",
        justifyContent: "center",
        gap: "clamp(16px,3vw,40px)",
        padding: "16px 24px 8px",
      }}>
        {/* 사진 */}
        <div style={{
          height: "100%",
          maxHeight: "100%",
          aspectRatio: "3/4",
          flexShrink: 0,
          borderRadius: 12,
          overflow: "hidden",
          border: "3px solid var(--gold)",
          boxShadow: "0 0 40px rgba(201,169,97,0.3), 0 12px 40px rgba(0,0,0,0.6)",
        }}>
          <RepresentativeImage room={room} />
        </div>

        {/* 이름·날짜 */}
        <div style={{ color: "#fff", minWidth: 0 }}>
          <p style={{
            fontSize: "clamp(10px,1.2vw,12px)", letterSpacing: "0.22em",
            color: "var(--gold)", marginBottom: 6,
            fontFamily: "var(--font-serif)", textTransform: "uppercase",
          }}>In Loving Memory</p>
          <h1 style={{
            fontFamily: "var(--font-serif)",
            fontSize: "clamp(1.4rem,3.5vw,2.6rem)",
            color: "#fff", margin: "0 0 8px", lineHeight: 1.2,
            textShadow: "0 2px 12px rgba(0,0,0,0.5)",
          }}>{room.title}</h1>
          {room.deceased_birth_date && room.deceased_death_date && (
            <p style={{
              fontSize: "clamp(11px,1.3vw,14px)",
              color: "rgba(255,255,255,0.6)", letterSpacing: "0.04em",
            }}>
              {room.deceased_birth_date} — {room.deceased_death_date}
            </p>
          )}
          <div style={{
            width: 60, height: 1, marginTop: 14,
            background: "linear-gradient(90deg, var(--gold), transparent)",
          }} />
        </div>
      </div>

      {/* ── 하단: 추모 글·전기·메시지 카드들 ── */}
      {hasContent && (
        <div style={{
          flex: 1,
          overflowY: "auto",
          display: "flex",
          gap: "clamp(10px,2vw,20px)",
          padding: "8px 24px 16px",
          alignItems: "flex-start",
        }}>
          {/* 소개글 / 약력 */}
          {(room.deceased_biography || room.description) && (
            <div style={{
              flex: 1, minWidth: 0,
              background: "rgba(255,255,255,0.07)",
              backdropFilter: "blur(8px)",
              borderRadius: 12,
              padding: "16px 20px",
              borderLeft: "3px solid var(--gold)",
            }}>
              <p style={{
                fontSize: 11, fontWeight: 700, letterSpacing: "0.2em",
                color: "var(--gold)", marginBottom: 8, textTransform: "uppercase",
              }}>약력 / 소개</p>
              <p style={{
                fontSize: "clamp(13px,1.4vw,15px)",
                color: "rgba(255,255,255,0.85)",
                lineHeight: 1.8, margin: 0,
                whiteSpace: "pre-wrap",
              }}>
                {room.deceased_biography || room.description}
              </p>
            </div>
          )}

          {/* 추모의 말 */}
          {room.visitor_message && (
            <div style={{
              flex: 1, minWidth: 0,
              background: "rgba(255,255,255,0.07)",
              backdropFilter: "blur(8px)",
              borderRadius: 12,
              padding: "16px 20px",
              borderLeft: "3px solid rgba(255,255,255,0.3)",
            }}>
              <p style={{
                fontSize: 11, fontWeight: 700, letterSpacing: "0.2em",
                color: "rgba(255,255,255,0.5)", marginBottom: 8, textTransform: "uppercase",
              }}>추모의 말</p>
              <p style={{
                fontSize: "clamp(13px,1.4vw,15px)",
                color: "rgba(255,255,255,0.8)",
                lineHeight: 1.9, margin: 0, fontStyle: "italic",
                whiteSpace: "pre-wrap",
              }}>
                "{room.visitor_message}"
              </p>
            </div>
          )}
        </div>
      )}
    </section>
  );
}

function ModernPublicTemplate({ room }) {
  const hasBottom = room.deceased_biography || room.visitor_message;
  return (
    <section style={{
      width: "100%", height: "100%",
      display: "flex", flexDirection: "column",
      background: "#0f172a", boxSizing: "border-box", overflow: "hidden",
    }}>
      {/* 상단: 사진 + 이름 */}
      <div style={{
        display: "flex", alignItems: "center", justifyContent: "center",
        gap: "clamp(20px,4vw,60px)",
        padding: "20px 24px 12px",
        flex: hasBottom ? "0 0 55%" : "1",
        minHeight: 0,
      }}>
        <div style={{
          height: "100%", maxHeight: "100%", aspectRatio: "3/4", flexShrink: 0,
          borderRadius: 12, overflow: "hidden",
          border: "2px solid rgba(255,255,255,0.15)",
          boxShadow: "0 20px 60px rgba(0,0,0,0.6)",
        }}>
          <RepresentativeImage room={room} />
        </div>
        <div style={{ color: "#f8fafc", minWidth: 0 }}>
          <p style={{ color: "#94a3b8", fontSize: 12, letterSpacing: "0.25em",
            textTransform: "uppercase", marginBottom: 12 }}>In Loving Memory</p>
          <h1 style={{ fontFamily: "var(--font-serif)",
            fontSize: "clamp(1.8rem,4vw,2.8rem)", margin: "0 0 12px",
            lineHeight: 1.2, color: "#fff" }}>{room.title}</h1>
          {room.deceased_birth_date && room.deceased_death_date && (
            <p style={{ color: "#94a3b8", fontSize: 14, marginBottom: 12 }}>
              {room.deceased_birth_date} — {room.deceased_death_date}
            </p>
          )}
          {room.description && (
            <p style={{ color: "#cbd5e1", lineHeight: 1.7,
              fontSize: "clamp(13px,1.5vw,15px)", maxWidth: 400 }}>{room.description}</p>
          )}
        </div>
      </div>
      {/* 하단 콘텐츠 */}
      {hasBottom && (
        <div style={{
          flex: 1, overflowY: "auto",
          display: "flex", gap: 16, padding: "8px 24px 20px",
          alignItems: "flex-start",
        }}>
          {room.deceased_biography && (
            <div style={{
              flex: 1, background: "rgba(255,255,255,0.05)", borderRadius: 10,
              padding: "14px 18px", borderLeft: "3px solid #475569",
            }}>
              <p style={{ fontSize: 11, fontWeight: 700, color: "#64748b",
                letterSpacing: "0.2em", textTransform: "uppercase", marginBottom: 8 }}>약력</p>
              <p style={{ color: "#cbd5e1", lineHeight: 1.8, fontSize: 14,
                margin: 0, whiteSpace: "pre-wrap" }}>{room.deceased_biography}</p>
            </div>
          )}
          {room.visitor_message && (
            <div style={{
              flex: 1, background: "rgba(255,255,255,0.05)", borderRadius: 10,
              padding: "14px 18px", borderLeft: "3px solid #64748b",
            }}>
              <p style={{ fontSize: 11, fontWeight: 700, color: "#64748b",
                letterSpacing: "0.2em", textTransform: "uppercase", marginBottom: 8 }}>추모의 말</p>
              <p style={{ color: "#e2e8f0", lineHeight: 1.9, fontSize: 14,
                margin: 0, fontStyle: "italic", whiteSpace: "pre-wrap" }}>"{room.visitor_message}"</p>
            </div>
          )}
        </div>
      )}
    </section>
  );
}

function GardenPublicTemplate({ room }) {
  const hasBottom = room.deceased_biography || room.description || room.visitor_message;
  return (
    <section style={{
      width: "100%", height: "100%",
      display: "flex", flexDirection: "column",
      background: "linear-gradient(160deg, #f0f9ec 0%, #d4edcc 100%)",
      boxSizing: "border-box", overflow: "hidden",
    }}>
      {/* 상단: 사진 + 이름 */}
      <div style={{
        display: "flex", alignItems: "center", justifyContent: "center",
        gap: "clamp(16px,3vw,36px)",
        padding: "16px 24px 10px",
        flex: hasBottom ? "0 0 55%" : "1", minHeight: 0,
      }}>
        <div style={{
          height: "100%", maxHeight: "100%", aspectRatio: "3/4", flexShrink: 0,
          borderRadius: 16, overflow: "hidden",
          boxShadow: "0 12px 40px rgba(0,0,0,0.18)",
          border: "3px solid #a8d5a2",
        }}>
          <RepresentativeImage room={room} />
        </div>
        <div style={{ minWidth: 0 }}>
          <span style={{ display: "inline-block", background: "#27633a", color: "#fff",
            padding: "3px 14px", borderRadius: 99, fontSize: 11, fontWeight: 800,
            letterSpacing: "0.1em", marginBottom: 10 }}>Memory Garden 🌿</span>
          <h1 style={{ fontFamily: "var(--font-serif)", color: "#1f3d2b",
            fontSize: "clamp(1.5rem,3.5vw,2.2rem)", margin: "0 0 8px", lineHeight: 1.2 }}>
            {room.title}
          </h1>
          {room.deceased_birth_date && room.deceased_death_date && (
            <p style={{ color: "#4a7c59", fontSize: 13, margin: 0 }}>
              {room.deceased_birth_date} — {room.deceased_death_date}
            </p>
          )}
        </div>
      </div>
      {/* 하단: 약력·추모의 말 */}
      {hasBottom && (
        <div style={{
          flex: 1, overflowY: "auto",
          display: "flex", gap: 14, padding: "8px 24px 20px",
          alignItems: "flex-start",
        }}>
          {(room.deceased_biography || room.description) && (
            <div style={{
              flex: 1, background: "rgba(255,255,255,0.6)", borderRadius: 12,
              padding: "14px 18px", borderLeft: "3px solid #68b07a",
            }}>
              <p style={{ fontSize: 11, fontWeight: 700, color: "#27633a",
                letterSpacing: "0.18em", textTransform: "uppercase", marginBottom: 8 }}>소개</p>
              <p style={{ color: "#1f3d2b", lineHeight: 1.85, fontSize: 14,
                margin: 0, whiteSpace: "pre-wrap" }}>
                {room.deceased_biography || room.description}
              </p>
            </div>
          )}
          {room.visitor_message && (
            <div style={{
              flex: 1, background: "rgba(255,255,255,0.5)", borderRadius: 12,
              padding: "14px 18px", borderLeft: "3px solid #a8d5a2",
            }}>
              <p style={{ fontSize: 11, fontWeight: 700, color: "#4a7c59",
                letterSpacing: "0.18em", textTransform: "uppercase", marginBottom: 8 }}>추모의 말</p>
              <p style={{ color: "#2d4a35", lineHeight: 1.9, fontSize: 14,
                margin: 0, fontStyle: "italic", whiteSpace: "pre-wrap" }}>
                "{room.visitor_message}"
              </p>
            </div>
          )}
        </div>
      )}
    </section>
  );
}

function MinimalistPublicTemplate({ room }) {
  const hasBottom = room.deceased_biography || room.description || room.visitor_message;
  return (
    <section style={{
      width: "100%", height: "100%",
      display: "flex", flexDirection: "column",
      background: "#fafafa", boxSizing: "border-box", overflow: "hidden",
    }}>
      {/* 상단: 사진 + 이름 */}
      <div style={{
        display: "flex", alignItems: "center", justifyContent: "center",
        gap: "clamp(16px,3vw,40px)",
        padding: "16px 24px 10px",
        flex: hasBottom ? "0 0 55%" : "1", minHeight: 0,
      }}>
        <div style={{
          height: "100%", maxHeight: "100%", aspectRatio: "3/4", flexShrink: 0,
          borderRadius: 8, overflow: "hidden",
          boxShadow: "0 8px 32px rgba(0,0,0,0.1)",
          border: "1px solid #e5e5e5",
        }}>
          <RepresentativeImage room={room} />
        </div>
        <div style={{ minWidth: 0 }}>
          <p style={{ fontSize: 11, letterSpacing: "0.3em", color: "#999",
            textTransform: "uppercase", margin: "0 0 10px" }}>Memorial</p>
          <h1 style={{ fontFamily: "var(--font-serif)", color: "#171717",
            fontSize: "clamp(1.5rem,3vw,2.2rem)", margin: "0 0 8px", lineHeight: 1.2 }}>
            {room.title}
          </h1>
          {room.deceased_birth_date && room.deceased_death_date && (
            <p style={{ color: "#888", fontSize: 13, margin: "0 0 12px" }}>
              {room.deceased_birth_date} — {room.deceased_death_date}
            </p>
          )}
          <div style={{ width: 36, height: 1, background: "#e0e0e0" }} />
        </div>
      </div>
      {/* 하단: 약력·추모의 말 */}
      {hasBottom && (
        <div style={{
          flex: 1, overflowY: "auto",
          display: "flex", gap: 14, padding: "8px 24px 20px",
          alignItems: "flex-start",
          borderTop: "1px solid #ececec",
        }}>
          {(room.deceased_biography || room.description) && (
            <div style={{
              flex: 1, background: "#fff", borderRadius: 8,
              padding: "14px 18px", border: "1px solid #ececec",
            }}>
              <p style={{ fontSize: 11, fontWeight: 700, color: "#aaa",
                letterSpacing: "0.2em", textTransform: "uppercase", marginBottom: 8 }}>소개</p>
              <p style={{ color: "#333", lineHeight: 1.85, fontSize: 14,
                margin: 0, whiteSpace: "pre-wrap" }}>
                {room.deceased_biography || room.description}
              </p>
            </div>
          )}
          {room.visitor_message && (
            <div style={{
              flex: 1, background: "#fff", borderRadius: 8,
              padding: "14px 18px", border: "1px solid #ececec",
            }}>
              <p style={{ fontSize: 11, fontWeight: 700, color: "#aaa",
                letterSpacing: "0.2em", textTransform: "uppercase", marginBottom: 8 }}>추모의 말</p>
              <p style={{ color: "#555", lineHeight: 1.9, fontSize: 14,
                margin: 0, fontStyle: "italic", whiteSpace: "pre-wrap" }}>
                "{room.visitor_message}"
              </p>
            </div>
          )}
        </div>
      )}
    </section>
  );
}

function RepresentativeImage({ room }) {
  if (!room.image_url) {
    return (
      <div style={{
        width: "100%", height: "100%",
        background: "linear-gradient(135deg, var(--navy-deep), var(--navy-mid))",
        display: "flex", alignItems: "center", justifyContent: "center",
        fontSize: 56, opacity: 0.7,
      }}>
        🕊️
      </div>
    );
  }
  return (
    <img
      src={getImageSrc(room.image_url)}
      alt={`${room.title} 대표사진`}
      style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }}
    />
  );
}

function PublicMessage({ room }) {
  if (!room.visitor_message) return null;
  return (
    <article className="public-message-box card" style={{ padding: 24, marginTop: 24 }}>
      <h2 style={{ fontFamily: "var(--font-serif)", color: "var(--navy)", marginTop: 0 }}>
        추모의 말
      </h2>
      <p style={{ color: "var(--text-sub)", lineHeight: 1.8 }}>
        {room.visitor_message}
      </p>
    </article>
  );
}


/* ── 키오스크 이동 플로팅 버튼 ── */
function KioskFab() {
  return (
    <a
      href="/kiosk"
      style={{
        position: 'fixed',
        bottom: 36,
        right: 36,
        zIndex: 9999,
        display: 'flex',
        alignItems: 'center',
        gap: 10,
        padding: '16px 24px',
        background: 'linear-gradient(135deg, #1a237e, #283593)',
        color: '#fff',
        borderRadius: 50,
        fontWeight: 700,
        fontSize: 18,
        textDecoration: 'none',
        boxShadow: '0 4px 20px rgba(26,35,126,0.5)',
        border: '1px solid rgba(255,255,255,0.15)',
        transition: 'transform 0.2s',
      }}
      onMouseEnter={e => e.currentTarget.style.transform = 'scale(1.05)'}
      onMouseLeave={e => e.currentTarget.style.transform = 'scale(1)'}
    >
      🖥️ 키오스크 안내
    </a>
  );
}

export default MemorialPublicView;
