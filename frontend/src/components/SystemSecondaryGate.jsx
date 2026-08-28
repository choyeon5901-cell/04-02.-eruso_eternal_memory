import { useEffect, useState } from "react";
import API from "../api";

const SECONDARY_KEY = "eruso_admin_secondary_token";

export function getSecondaryToken() {
  try {
    return sessionStorage.getItem(SECONDARY_KEY) || "";
  } catch {
    return "";
  }
}

export function setSecondaryToken(token) {
  try {
    if (token) sessionStorage.setItem(SECONDARY_KEY, token);
    else sessionStorage.removeItem(SECONDARY_KEY);
  } catch {
    /* ignore */
  }
}

export function clearSecondaryToken() {
  setSecondaryToken("");
}

/**
 * 시스템 관리(/admin) 진입 게이트 — 2차 암호 확인/최초 설정
 */
export default function SystemSecondaryGate({ children }) {
  const [phase, setPhase] = useState("checking"); // checking | setup | unlock | ready
  const [password, setPassword] = useState("");
  const [password2, setPassword2] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const st = await API.get("/admin/secondary-auth/status");
        const configured = !!st.data?.configured;
        const token = getSecondaryToken();
        if (token) {
          try {
            const chk = await API.post("/admin/secondary-auth/check", {
              secondary_token: token,
            });
            if (!cancelled && chk.data?.valid) {
              setPhase("ready");
              return;
            }
          } catch {
            clearSecondaryToken();
          }
        }
        if (!cancelled) setPhase(configured ? "unlock" : "setup");
      } catch (e) {
        if (!cancelled) {
          setError(e.response?.data?.detail || e.message || "상태 확인 실패");
          setPhase("unlock");
        }
      }
    })();
    return () => { cancelled = true; };
  }, []);

  const submitSetup = async (e) => {
    e.preventDefault();
    setError("");
    if (password.length < 4) {
      setError("2차 암호는 4자 이상이어야 합니다.");
      return;
    }
    if (password !== password2) {
      setError("비밀번호 확인이 일치하지 않습니다.");
      return;
    }
    setBusy(true);
    try {
      const res = await API.post("/admin/secondary-auth/setup", {
        password,
        password_confirm: password2,
      });
      setSecondaryToken(res.data.secondary_token);
      setPhase("ready");
      setPassword("");
      setPassword2("");
    } catch (err) {
      setError(err.response?.data?.detail || err.message || "설정 실패");
    } finally {
      setBusy(false);
    }
  };

  const submitUnlock = async (e) => {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      const res = await API.post("/admin/secondary-auth/verify", { password });
      setSecondaryToken(res.data.secondary_token);
      setPhase("ready");
      setPassword("");
    } catch (err) {
      setError(err.response?.data?.detail || err.message || "인증 실패");
    } finally {
      setBusy(false);
    }
  };

  if (phase === "ready") return children;

  if (phase === "checking") {
    return (
      <div style={box}>
        <p style={{ color: "#64748b", fontSize: 14 }}>2차 인증 확인 중…</p>
      </div>
    );
  }

  const isSetup = phase === "setup";

  return (
    <div style={box}>
      <div style={card}>
        <div style={{ fontSize: 11, fontWeight: 600, letterSpacing: "0.14em", color: "#C7A65B", marginBottom: 8 }}>
          SYSTEM SECURITY
        </div>
        <h2 style={{ margin: "0 0 8px", fontSize: 20, fontWeight: 800, color: "#1F3556" }}>
          {isSetup ? "시스템 관리 2차 암호 설정" : "시스템 관리 2차 인증"}
        </h2>
        <p style={{ margin: "0 0 20px", fontSize: 13, color: "#64748b", lineHeight: 1.55 }}>
          {isSetup
            ? "PII 복호화·회원 권한·요금 정산 화면에 처음 진입합니다. 2차 암호를 설정해 주세요."
            : "민감 설정 보호를 위해 2차 암호를 입력해 주세요."}
        </p>

        <form onSubmit={isSetup ? submitSetup : submitUnlock}>
          <label style={label}>
            2차 암호
            <input
              type="password"
              autoFocus
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              style={input}
              placeholder={isSetup ? "4자 이상" : "2차 암호 입력"}
              autoComplete="off"
            />
          </label>
          {isSetup && (
            <label style={{ ...label, marginTop: 12 }}>
              2차 암호 확인
              <input
                type="password"
                value={password2}
                onChange={(e) => setPassword2(e.target.value)}
                style={input}
                placeholder="다시 입력"
                autoComplete="off"
              />
            </label>
          )}
          {error && (
            <div style={{ marginTop: 12, padding: "10px 12px", borderRadius: 2, background: "#fef2f2", color: "#b91c1c", fontSize: 13 }}>
              {error}
            </div>
          )}
          <button type="submit" disabled={busy} style={btn}>
            {busy ? "처리 중…" : isSetup ? "설정 후 입장" : "인증 후 입장"}
          </button>
        </form>
      </div>
    </div>
  );
}

const box = {
  flex: 1,
  minHeight: 280,
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  padding: "24px 16px",
};

const card = {
  width: "min(420px, 100%)",
  background: "rgba(255,255,255,0.92)",
  borderRadius: 2,
  padding: "28px 26px",
  border: "1px solid rgba(31,53,86,0.10)",
  boxShadow: "0 12px 40px rgba(31,53,86,0.12)",
};

const label = {
  display: "grid",
  gap: 6,
  fontSize: 12,
  fontWeight: 700,
  color: "#475569",
};

const input = {
  padding: "11px 14px",
  borderRadius: 2,
  border: "1.5px solid #e2e8f0",
  fontSize: 14,
  outline: "none",
  fontFamily: "inherit",
};

const btn = {
  marginTop: 18,
  width: "100%",
  padding: "12px 16px",
  borderRadius: 2,
  border: "none",
  background: "#1F3556",
  color: "#fff",
  fontSize: 14,
  fontWeight: 700,
  cursor: "pointer",
};
