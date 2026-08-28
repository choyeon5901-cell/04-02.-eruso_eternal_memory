/**
 * PaymentFailPage.js
 * /payment/fail | /payment/points/fail
 */
import { useNavigate, useSearchParams, useLocation } from "react-router-dom";
import "../../theme.css";

export default function PaymentFailPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const [params] = useSearchParams();

  const kind =
    params.get("kind") ||
    (location.pathname.includes("points") ? "points" : "subscription");
  const message =
    params.get("message") ||
    params.get("code") ||
    "결제가 취소되었거나 실패했습니다.";

  return (
    <main
      style={{
        minHeight: "100vh",
        background: "var(--eruso-cream-50)",
        fontFamily: "var(--eruso-font-sans)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: 24,
      }}
    >
      <div
        style={{
          width: "100%",
          maxWidth: 420,
          background: "var(--eruso-bg-elev)",
          borderRadius: "var(--eruso-r-lg)",
          border: "1px solid var(--eruso-ink-200)",
          boxShadow: "var(--eruso-shadow-md)",
          padding: "36px 28px",
          textAlign: "center",
        }}
      >
        <h1 style={{ margin: "0 0 10px", fontSize: 22, color: "var(--eruso-navy-900)" }}>
          결제 실패
        </h1>
        <p style={{ margin: "0 0 28px", color: "var(--eruso-ink-600)", lineHeight: 1.65 }}>
          {message}
        </p>
        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          <button
            type="button"
            onClick={() => navigate(kind === "points" ? "/points" : "/pricing")}
            style={{
              width: "100%",
              minHeight: 48,
              border: "none",
              borderRadius: "var(--eruso-r-sm)",
              background: "var(--eruso-navy-700)",
              color: "#fff",
              fontWeight: 700,
              fontSize: 15,
              cursor: "pointer",
              fontFamily: "var(--eruso-font-sans)",
            }}
          >
            다시 결제하기
          </button>
          <button
            type="button"
            onClick={() => navigate("/home")}
            style={{
              width: "100%",
              minHeight: 44,
              border: "1px solid var(--eruso-ink-200)",
              borderRadius: "var(--eruso-r-sm)",
              background: "transparent",
              color: "var(--eruso-navy-700)",
              fontWeight: 600,
              fontSize: 14,
              cursor: "pointer",
              fontFamily: "var(--eruso-font-sans)",
            }}
          >
            홈으로
          </button>
        </div>
      </div>
    </main>
  );
}
