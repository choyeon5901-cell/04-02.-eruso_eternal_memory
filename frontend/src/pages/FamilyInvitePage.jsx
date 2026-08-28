import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { loginUserWithToken, getCurrentUser, logoutUser } from "../auth";
import {
  claimFamilyInvite,
  getFamilyInvite,
  sendFamilyInviteOtp,
} from "../api/family";
import { apiErrorMessage } from "../utils/apiError";
import { isErusoNativeApp } from "../config/appInstall";
import { openOrInstallApp, shouldPromptAppInstall } from "../utils/openOrInstallApp";
import AppBackHomeNav from "../components/AppBackHomeNav";
import { familyRoleLabel } from "../utils/memorialRoleLabel";

/**
 * 가족 초대 — 가입 없이 초대코드(+휴대폰 SMS)로 자동 로그인
 */
export default function FamilyInvitePage() {
  const { code: codeParam } = useParams();
  const navigate = useNavigate();
  const [manualCode, setManualCode] = useState("");
  const code = (codeParam || manualCode || "").trim();

  const [invite, setInvite] = useState(null);
  const [loading, setLoading] = useState(!!codeParam);
  const [error, setError] = useState("");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const [otp, setOtp] = useState("");
  const [otpHint, setOtpHint] = useState("");
  const [otpSent, setOtpSent] = useState(false);
  const existingUser = getCurrentUser({ context: "user" });
  const existingLabel =
    existingUser?.name || existingUser?.login_id || existingUser?.loginId || "";

  useEffect(() => {
    if (!codeParam) return undefined;
    let cancelled = false;
    (async () => {
      setLoading(true);
      setError("");
      try {
        const res = await getFamilyInvite(codeParam);
        if (!cancelled) setInvite(res.data?.invite || null);
      } catch (e) {
        if (!cancelled) setError(apiErrorMessage(e, "초대를 찾을 수 없습니다."));
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [codeParam]);

  const memorialTitle = familyRoleLabel(
    invite?.title || invite?.memorial_name || invite?.deceased_name || ""
  );

  const loadByCode = async (e) => {
    e?.preventDefault?.();
    const c = manualCode.trim();
    if (!c) {
      setError("초대 코드를 입력해 주세요.");
      return;
    }
    navigate(`/family/invite/${encodeURIComponent(c)}`);
  };

  const onSendOtp = async () => {
    setBusy(true);
    setError("");
    setMsg("");
    try {
      const res = await sendFamilyInviteOtp(code);
      setOtpSent(true);
      if (res.data?.debug_otp) {
        setOtpHint(`인증번호 ${res.data.debug_otp}`);
        setOtp(String(res.data.debug_otp));
      } else {
        setOtpHint("인증번호를 보냈습니다.");
      }
    } catch (err) {
      setError(apiErrorMessage(err, "인증번호 발송에 실패했습니다."));
    } finally {
      setBusy(false);
    }
  };

  const onClaim = async () => {
    if (!code) {
      setError("초대 코드가 필요합니다.");
      return;
    }
    if (invite?.requires_sms && !otpSent && !otp) {
      setError("먼저 인증번호를 받아 주세요.");
      return;
    }
    setBusy(true);
    setError("");
    setMsg("");
    try {
      const res = await claimFamilyInvite(code, invite?.requires_sms ? otp : undefined);
      const user = res.data?.user;
      const access = res.data?.access_token || user?.access_token;
      const refresh = res.data?.refresh_token || user?.refresh_token;
      if (!user || !access) {
        throw new Error("로그인 토큰을 받지 못했습니다.");
      }
      try {
        logoutUser({ context: "user" });
      } catch {
        /* ignore */
      }
      loginUserWithToken(user, access, refresh, { context: "user" });
      try {
        window.dispatchEvent(new Event("eruso-auth-changed"));
      } catch {
        /* ignore */
      }
      const redirectId =
        res.data?.redirect_room_id ||
        res.data?.default_room_id ||
        user?.default_room_id ||
        res.data?.rooms?.[0]?.id;
      setMsg("입장 완료");
      setTimeout(() => {
        if (redirectId) {
          navigate(`/memorial/${redirectId}/view`, {
            replace: true,
            state: { familyTools: true },
          });
        } else {
          navigate("/home", { replace: true });
        }
      }, 400);
    } catch (err) {
      setError(apiErrorMessage(err, "입장에 실패했습니다."));
    } finally {
      setBusy(false);
    }
  };

  const btnPrimary = {
    width: "100%",
    maxWidth: 280,
    height: 46,
    border: "none",
    borderRadius: 2,
    background: "#1F3556",
    color: "#fff",
    fontWeight: 700,
    fontSize: 15,
    cursor: busy ? "default" : "pointer",
  };
  const btnGhost = {
    height: 40,
    padding: "0 16px",
    border: "1.5px solid #C7A65B",
    borderRadius: 2,
    background: "#fff",
    color: "#92400e",
    fontWeight: 700,
    fontSize: 13,
    cursor: busy ? "default" : "pointer",
  };

  return (
    <main
      style={{
        minHeight: "100vh",
        background: "var(--eruso-cream-50, #f7f4ef)",
        fontFamily: "'Pretendard','Noto Sans KR',sans-serif",
        overflowX: "clip",
      }}
    >
      <AppBackHomeNav
        title={invite ? memorialTitle : "가족 초대"}
        homePath="/login"
        extraActions={(
          <Link
            to="/login"
            style={{
              height: 36,
              padding: "0 14px",
              borderRadius: 2,
              border: "1px solid rgba(31,53,86,0.18)",
              background: "#fff",
              color: "#1f3556",
              fontSize: 13,
              fontWeight: 700,
              display: "inline-flex",
              alignItems: "center",
              textDecoration: "none",
            }}
          >
            로그인
          </Link>
        )}
      />

      <div
        style={{
          maxWidth: 440,
          margin: "0 auto",
          padding: "24px 16px 72px",
          textAlign: "center",
          boxSizing: "border-box",
          width: "100%",
        }}
      >
        <h1
          style={{
            margin: "0 0 8px",
            fontSize: "clamp(20px, 5.5vw, 24px)",
            fontWeight: 800,
            color: "#1F3556",
            lineHeight: 1.35,
            overflowWrap: "anywhere",
          }}
        >
          {invite ? memorialTitle : "가족으로 입장"}
        </h1>
        <p style={{ margin: "0 0 18px", fontSize: 13, color: "#64748b", lineHeight: 1.5 }}>
          {invite?.requires_sms ? "휴대폰 인증 후 입장" : "초대 코드로 입장"}
        </p>

        {existingLabel ? (
          <div
            style={{
              background: "rgba(31,53,86,0.05)",
              border: "1px solid rgba(31,53,86,0.1)",
              borderRadius: 2,
              padding: "10px 12px",
              marginBottom: 14,
              fontSize: 13,
              color: "#334155",
              lineHeight: 1.45,
            }}
          >
            {existingLabel} → 가족 계정으로 전환
          </div>
        ) : null}

        {shouldPromptAppInstall() && !isErusoNativeApp() && (
          <div style={{ display: "flex", justifyContent: "center", gap: 8, flexWrap: "wrap", marginBottom: 16 }}>
            <button
              type="button"
              onClick={() =>
                openOrInstallApp(codeParam ? `/family/invite/${codeParam}` : "/family/invite")
              }
              style={{ ...btnGhost, background: "#1F3556", color: "#fff", border: "none" }}
            >
              앱에서 열기
            </button>
            <button
              type="button"
              onClick={() =>
                openOrInstallApp(
                  codeParam ? `/family/invite/${codeParam}` : "/family/invite",
                  { forceInstall: true }
                )
              }
              style={btnGhost}
            >
              앱 설치
            </button>
          </div>
        )}

        {!codeParam && (
          <form
            onSubmit={loadByCode}
            style={{
              background: "#fff",
              border: "1px solid #e2e8f0",
              borderRadius: 2,
              padding: 16,
              marginBottom: 14,
              textAlign: "center",
            }}
          >
            <input
              value={manualCode}
              onChange={(e) => setManualCode(e.target.value)}
              placeholder="초대 코드"
              style={{
                width: "100%",
                boxSizing: "border-box",
                padding: "12px 14px",
                borderRadius: 2,
                border: "1px solid #e2e8f0",
                fontSize: 15,
                marginBottom: 12,
                textAlign: "center",
              }}
            />
            <div style={{ display: "flex", justifyContent: "center" }}>
              <button type="submit" style={btnPrimary}>코드 확인</button>
            </div>
          </form>
        )}

        {loading && (
          <div style={{ padding: 24, color: "#94a3b8" }}>불러오는 중…</div>
        )}

        {msg && (
          <div style={noticeOk}>{msg}</div>
        )}
        {error && (
          <div style={noticeErr}>{error}</div>
        )}

        {invite && !loading && (
          <div
            style={{
              background: "#fff",
              border: "1px solid #e2e8f0",
              borderRadius: 2,
              padding: 18,
              textAlign: "center",
            }}
          >
            <p style={{ margin: "0 0 4px", fontSize: 12, color: "#64748b" }}>초대한 분</p>
            <p style={{ margin: "0 0 14px", fontSize: 17, fontWeight: 800, color: "#1F3556" }}>
              {invite.owner_name}
            </p>
            <p style={{ margin: "0 0 16px", fontSize: 13, color: "#475569", lineHeight: 1.5 }}>
              {invite.member_name}
              {invite.relation_label ? ` · ${invite.relation_label}` : ""}
              {invite.requires_sms ? ` · ${invite.phone_masked || "휴대폰"} 인증` : ""}
            </p>

            {invite.requires_sms && (
              <div style={{ marginBottom: 14 }}>
                <div style={{ display: "flex", justifyContent: "center", marginBottom: 10 }}>
                  <button type="button" disabled={busy} onClick={onSendOtp} style={btnGhost}>
                    인증번호 받기
                  </button>
                </div>
                {otpHint && (
                  <p style={{ margin: "0 0 8px", fontSize: 12, color: "#64748b" }}>{otpHint}</p>
                )}
                <input
                  value={otp}
                  onChange={(e) => setOtp(e.target.value)}
                  placeholder="인증번호 6자리"
                  inputMode="numeric"
                  maxLength={8}
                  style={{
                    width: "100%",
                    boxSizing: "border-box",
                    padding: "12px 14px",
                    borderRadius: 2,
                    border: "1px solid #e2e8f0",
                    fontSize: 16,
                    letterSpacing: "0.12em",
                    textAlign: "center",
                  }}
                />
              </div>
            )}

            <div style={{ display: "flex", justifyContent: "center" }}>
              <button type="button" disabled={busy} onClick={onClaim} style={btnPrimary}>
                {busy ? "입장 중…" : invite.already_linked ? "다시 입장" : "입장"}
              </button>
            </div>
          </div>
        )}
      </div>
    </main>
  );
}

const noticeOk = {
  background: "#ecfdf5",
  border: "1px solid #a7f3d0",
  color: "#065f46",
  padding: "10px 12px",
  borderRadius: 2,
  marginBottom: 12,
  fontSize: 13,
};
const noticeErr = {
  background: "#fef2f2",
  border: "1px solid #fecaca",
  color: "#b91c1c",
  padding: "10px 12px",
  borderRadius: 2,
  marginBottom: 12,
  fontSize: 13,
};
