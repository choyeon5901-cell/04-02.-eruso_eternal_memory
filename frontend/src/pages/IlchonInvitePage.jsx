import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { getAccessToken, getCurrentUser } from "../auth";
import { claimIlchon, getIlchonInvite } from "../api/ilchon";
import { apiErrorMessage } from "../utils/apiError";

const NAV = {
  display: "inline-flex", alignItems: "center", gap: 7,
  padding: "6px 14px 6px 10px",
  borderRadius: 2, border: "1.5px solid #e2e8f0",
  background: "#fff", color: "#1f3556",
  fontSize: 13, fontWeight: 500, cursor: "pointer",
  fontFamily: "'Pretendard','Noto Sans KR',sans-serif",
};

/**
 * 일촌 초대 링크 랜딩 — 로그인 후 신청
 */
export default function IlchonInvitePage() {
  const { code } = useParams();
  const navigate = useNavigate();
  const user = getCurrentUser({ allowAdminFallback: true }) || getCurrentUser();
  const loggedIn = !!(getAccessToken() && user);

  const [invite, setInvite] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      setError("");
      try {
        const res = await getIlchonInvite(code);
        if (!cancelled) setInvite(res.data?.invite || null);
      } catch (e) {
        if (!cancelled) setError(apiErrorMessage(e, "초대를 찾을 수 없습니다."));
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [code]);

  const onClaim = async () => {
    if (!loggedIn) {
      navigate("/login", { state: { returnTo: `/ilchon/invite/${code}` } });
      return;
    }
    setBusy(true);
    setError("");
    setMsg("");
    try {
      await claimIlchon(code);
      setMsg("일촌 신청이 완료되었습니다. 방 주인 승인을 기다려 주세요.");
      setInvite((prev) => prev ? { ...prev, status: "pending" } : prev);
    } catch (e) {
      setError(apiErrorMessage(e, "신청에 실패했습니다."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <main style={{
      minHeight: "100vh",
      background: "var(--eruso-cream-50, #f7f4ef)",
      fontFamily: "'Pretendard','Noto Sans KR',sans-serif",
    }}>
      <div style={{
        position: "sticky", top: 0, zIndex: 50,
        display: "flex", alignItems: "center", justifyContent: "space-between",
        padding: "0 20px", height: 52,
        background: "rgba(250,248,245,0.96)",
        borderBottom: "1px solid rgba(31,53,86,0.07)",
      }}>
        <span style={{ fontSize: 14, fontWeight: 700, color: "#1f3556" }}>일촌 초대</span>
        <div style={{ display: "flex", gap: 6 }}>
          <button type="button" onClick={() => navigate("/home")} style={NAV}>⌂ 홈</button>
          <Link to="/my/ilchon" style={{ ...NAV, textDecoration: "none" }}>일촌 관리</Link>
        </div>
      </div>

      <div style={{
        background: "var(--eruso-gradient-navy, linear-gradient(135deg,#1F3556,#2D5390))",
        padding: "36px 24px 40px",
      }}>
        <div style={{ maxWidth: 560, margin: "0 auto" }}>
          <div style={{ fontSize: 11, letterSpacing: "0.16em", color: "#C7A65B", marginBottom: 8 }}>ILCHON INVITE</div>
          <h1 style={{ margin: 0, fontSize: 26, color: "#F7F1E6", fontWeight: 700 }}>일촌 초대</h1>
          <p style={{ margin: "10px 0 0", fontSize: 14, color: "rgba(247,241,230,0.75)" }}>
            초대를 수락하면 방 주인 승인 후 기일·서비스 알림을 함께 받을 수 있습니다.
          </p>
        </div>
      </div>

      <div style={{ maxWidth: 560, margin: "0 auto", padding: "24px 20px 60px" }}>
        {loading && <p style={{ textAlign: "center", color: "#94a3b8" }}>불러오는 중…</p>}
        {error && (
          <div style={{ padding: 16, background: "#fff", borderRadius: 2, border: "1px solid #fecaca", color: "#b91c1c" }}>
            {error}
          </div>
        )}
        {msg && (
          <div style={{ padding: 16, background: "#fff", borderRadius: 2, border: "1px solid #bbf7d0", color: "#166534", marginBottom: 12 }}>
            {msg}
          </div>
        )}
        {!loading && invite && (
          <article style={{
            background: "#fff", borderRadius: 2, border: "1px solid rgba(31,53,86,0.1)",
            padding: 20, boxShadow: "0 2px 10px rgba(0,0,0,0.04)",
          }}>
            <div style={{ fontSize: 18, fontWeight: 700, color: "#1F3556" }}>
              {invite.room_title || `추모관 #${invite.room_id}`}
            </div>
            <div style={{ marginTop: 10, fontSize: 14, color: "#475569", lineHeight: 1.6 }}>
              <div>게스트명: {invite.guest_name || "—"}</div>
              <div>관계: {invite.relation_label || "—"}</div>
              <div>상태: {invite.status}</div>
              <div>코드: {invite.invite_code}</div>
            </div>
            {["guest", "pending"].includes(invite.status) && (
              <button
                type="button"
                onClick={onClaim}
                disabled={busy || invite.status === "pending"}
                style={{
                  marginTop: 18, padding: "12px 18px", borderRadius: 2, border: "none",
                  background: "#1F3556", color: "#fff", fontWeight: 700, cursor: "pointer",
                  opacity: invite.status === "pending" ? 0.6 : 1,
                }}
              >
                {!loggedIn
                  ? "로그인 후 신청"
                  : invite.status === "pending"
                    ? "승인 대기 중"
                    : busy ? "신청 중…" : "일촌 신청하기"}
              </button>
            )}
            {invite.status === "active" && (
              <p style={{ marginTop: 16, color: "#15803d", fontWeight: 600 }}>이미 승인된 일촌입니다.</p>
            )}
          </article>
        )}
      </div>
    </main>
  );
}
