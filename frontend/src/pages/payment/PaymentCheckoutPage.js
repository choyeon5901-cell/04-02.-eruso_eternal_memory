/**
 * PaymentCheckoutPage.js
 * 경로:
 *   /payment/subscription  — 유료 요금제 결제
 *   /payment/points        — 포인트 충전 결제
 *
 * 흐름 (PG 미연동 / 연동 공통):
 *   1) 주문 요약 + 결제수단 선택 (UI)
 *   2) 결제하기 → POST subscription|points/charge (pending 주문 + payment_session)
 *   3) mock_mode → confirm API로 즉시 활성화
 *   4) pg_ready → Toss 위젯 호출(연동 시) / 없으면 mock 폴백
 *   5) 성공/실패 페이지로 이동
 *
 * PG 연동 시: loadTossWidget() 내부만 실 SDK로 교체하면 됩니다.
 */
import { useCallback, useEffect, useMemo, useState } from "react";
import { useLocation, useNavigate, useSearchParams } from "react-router-dom";
import API from "../../api";
import { getCurrentUser } from "../../auth";
import AppBackHomeNav from "../../components/AppBackHomeNav";
import "../../theme.css";
import {
  BANK_TRANSFER_ACCOUNT,
  OTHER_METHODS,
  PRIMARY_METHODS,
  isBankMethod,
  isPointsMethod,
  methodLabel,
  normalizePaymentMethod,
} from "./paymentMethods";

const T = {
  cream: "var(--eruso-cream-50)",
  navy900: "var(--eruso-navy-900)",
  navy700: "var(--eruso-navy-700)",
  gold600: "var(--eruso-gold-600)",
  gold700: "var(--eruso-gold-700)",
  ink900: "var(--eruso-ink-900)",
  ink600: "var(--eruso-ink-600)",
  ink500: "var(--eruso-ink-500)",
  ink400: "var(--eruso-ink-400)",
  ink200: "var(--eruso-ink-200)",
  danger: "var(--eruso-danger)",
  font: "var(--eruso-font-sans)",
  rSm: "var(--eruso-r-sm)",
  rMd: "var(--eruso-r-md)",
  rLg: "var(--eruso-r-lg)",
  shadowMd: "var(--eruso-shadow-md)",
};

function sessionFromQuery(params) {
  const orderId = params.get("orderId") || params.get("order_id");
  const amount = Number(params.get("amount") || 0);
  if (!orderId || !amount) return null;
  return {
    client_key: params.get("clientKey") || params.get("client_key") || "",
    order_id: orderId,
    amount,
    order_name: params.get("orderName") || params.get("order_name") || "결제",
    customer_name: params.get("customerName") || "",
    customer_email: params.get("customerEmail") || "",
    success_url: params.get("successUrl") || "",
    fail_url: params.get("failUrl") || "",
    mock_mode: !(params.get("clientKey") || params.get("client_key")),
    pg_ready: false,
  };
}

/**
 * Toss Payments 결제창 호출.
 * pg_ready + client_key 있으면 실결제창, 아니면 mock.
 */
async function requestPgPayment(session, method, extras, customerKey) {
  if (!session?.pg_ready || !session?.client_key) {
    return {
      mode: "mock",
      note: "테스트 결제(mock)로 진행합니다. 구독·포인트는 서버에서 바로 활성화됩니다.",
    };
  }

  const { loadTossPayments } = await import("@tosspayments/tosspayments-sdk");
  const tossPayments = await loadTossPayments(session.client_key);
  const payment = tossPayments.payment({
    customerKey: String(customerKey || `guest-${Date.now()}`).slice(0, 50),
  });

  const amount = {
    currency: "KRW",
    value: Number(session.amount),
  };
  const base = {
    amount,
    orderId: session.order_id,
    orderName: session.order_name || "결제",
    successUrl: session.success_url,
    failUrl: session.fail_url,
    customerEmail: session.customer_email || undefined,
    customerName: session.customer_name || undefined,
  };

  const installment = Number(extras?.installment || 0);
  const cardOpts = {};
  if (installment >= 2) {
    cardOpts.cardInstallmentPlan = installment;
  }

  const m = String(method || "bank_transfer").toLowerCase();
  if (m === "phone" || m === "mobile" || m === "mobile_phone") {
    await payment.requestPayment({
      method: "MOBILE_PHONE",
      ...base,
    });
  } else if (m === "virtual_account") {
    await payment.requestPayment({
      method: "VIRTUAL_ACCOUNT",
      ...base,
      virtualAccount: {
        cashReceipt: { type: "소득공제" },
      },
    });
  } else if (m === "bank_transfer") {
    await payment.requestPayment({
      method: "TRANSFER",
      ...base,
    });
  } else if (m === "easy_pay") {
    // 간편결제 — 카드 결제창에서 카카오/네이버/토스페이 선택
    await payment.requestPayment({
      method: "CARD",
      ...base,
      card: { flowMode: "DEFAULT", ...cardOpts },
    });
  } else {
    // card (신용카드) 기본
    await payment.requestPayment({
      method: "CARD",
      ...base,
      card: { flowMode: "DEFAULT", ...cardOpts },
    });
  }

  // requestPayment 성공 시 successUrl로 이동하므로 여기 도달하지 않음
  return { mode: "redirect" };
}

export default function PaymentCheckoutPage({ kind: kindProp }) {
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const user = getCurrentUser();

  const kind =
    kindProp ||
    (location.pathname.includes("/points") ? "points" : "subscription");

  const state = location.state || {};
  const plan = state.plan || null;
  const product = state.product || null;
  const buyQty = Math.max(1, Math.min(99, Number(state.quantity) || 1));
  const preexistingSession = state.session || sessionFromQuery(searchParams);

  const [method, setMethod] = useState(() =>
    normalizePaymentMethod(
      state.paymentMethod || preexistingSession?.payment_method,
      "bank_transfer"
    )
  );
  const [showOthers, setShowOthers] = useState(
    isPointsMethod(
      normalizePaymentMethod(
        state.paymentMethod || preexistingSession?.payment_method,
        "bank_transfer"
      )
    )
  );
  const [agree, setAgree] = useState(false);
  const [paying, setPaying] = useState(false);
  const [error, setError] = useState("");
  const [hint, setHint] = useState("");
  const [pointsBalance, setPointsBalance] = useState(null);

  const otherMethods = useMemo(() => {
    // 순수 포인트 충전(CHARGE)에는 '포인트 결제' 비노출
    // 사진/방명록 팩·제사당 이용권은 보유 포인트로 구매 가능
    if (kind === "points") {
      const unit = product?.unit || product?.product_type;
      if (unit === "photo" || unit === "guestbook" || unit === "jesa") {
        return OTHER_METHODS;
      }
      return OTHER_METHODS.filter((m) => !isPointsMethod(m.code));
    }
    return OTHER_METHODS;
  }, [kind, product]);

  const isJesaProduct =
    (product?.unit || product?.product_type) === "jesa"
    || String(product?.code || "").startsWith("SEONGSIM_");

  const backPath =
    state.returnTo
    || (isJesaProduct ? "/service-select" : kind === "points" ? "/points" : "/pricing");

  useEffect(() => {
    if (!isPointsMethod(method) || !user) {
      return;
    }
    if (kind !== "subscription" && kind !== "points") {
      return;
    }
    let cancelled = false;
    API.get("/v1/me/points")
      .then((res) => {
        if (!cancelled) setPointsBalance(res.data?.balance ?? 0);
      })
      .catch(() => {
        if (!cancelled) setPointsBalance(null);
      });
    return () => { cancelled = true; };
  }, [method, kind, user]);

  // CHARGE 상품에서 points 수단이 넘어오면 계좌이체로 되돌림
  useEffect(() => {
    const unit = product?.unit || product?.product_type;
    if (
      kind === "points"
      && isPointsMethod(method)
      && unit !== "photo"
      && unit !== "guestbook"
      && unit !== "jesa"
    ) {
      setMethod("bank_transfer");
      setShowOthers(false);
    }
  }, [kind, method, product]);

  // 허용되지 않은 수단(카드/카카오 등)이 들어오면 계좌이체로 정규화
  useEffect(() => {
    const next = normalizePaymentMethod(method, "bank_transfer");
    if (next !== method) setMethod(next);
  }, [method]);

  const orderSummary = useMemo(() => {
    if (preexistingSession) {
      return {
        title: preexistingSession.order_name || "결제",
        amount: preexistingSession.amount || 0,
        subtitle:
          kind === "points"
            ? product?.label || "포인트 충전"
            : plan?.name || preexistingSession.plan_name || "유료 요금제",
      };
    }
    if (kind === "subscription" && plan) {
      return {
        title: `${plan.name} 구독`,
        amount: plan.price_krw || 0,
        subtitle: plan.price_sub || "",
      };
    }
    if (kind === "points" && product) {
      const unitPrice = product.price || product.price_krw || 0;
      const amount = unitPrice * buyQty;
      if (isJesaProduct) {
        return {
          title: product.label || "제사당 1회 이용권",
          amount,
          subtitle: buyQty > 1
            ? `1회 이용권 ×${buyQty} · 결제 후 상차림으로 이동`
            : "1회 이용권 · 결제 후 상차림으로 이동",
        };
      }
      return {
        title: buyQty > 1
          ? `${product.label || "포인트 충전"} ×${buyQty}`
          : (product.label || "포인트 충전"),
        amount,
        subtitle: "1P = 1원",
      };
    }
    return null;
  }, [preexistingSession, kind, plan, product, isJesaProduct, buyQty]);

  useEffect(() => {
    if (isBankMethod(method)) setShowOthers(true);
  }, [method]);

  useEffect(() => {
    if (!user) {
      navigate("/login", {
        replace: true,
        state: { from: location.pathname + location.search },
      });
    }
  }, [user, navigate, location.pathname, location.search]);

  useEffect(() => {
    if (!orderSummary && !preexistingSession) {
      navigate(
        isJesaProduct ? "/service-select" : kind === "points" ? "/points" : "/pricing",
        { replace: true }
      );
    }
  }, [orderSummary, preexistingSession, navigate, kind, isJesaProduct]);

  const createSession = useCallback(async () => {
    if (preexistingSession?.order_id && preexistingSession?.amount) {
      return {
        order_id: preexistingSession.order_id,
        payment_session: {
          ...preexistingSession,
          payment_method: method,
        },
      };
    }

    if (kind === "subscription") {
      const res = await API.post("/v1/me/subscription", {
        plan_code: plan.code,
        payment_method: method,
        customer_name: user?.name || "",
        customer_email: user?.email || "",
      });
      return res.data;
    }

    const res = await API.post("/v1/me/points/charge", {
      product_code: product.code,
      payment_method: method,
      quantity: buyQty,
      customer_name: user?.name || "",
      customer_email: user?.email || "",
    });
    return res.data;
  }, [preexistingSession, kind, plan, product, method, user, buyQty]);

  const handlePay = useCallback(async () => {
    if (!agree) {
      setError("결제 진행에 동의해 주세요.");
      return;
    }
    if (!method) {
      setError("결제수단을 선택해 주세요.");
      return;
    }

    try {
      setPaying(true);
      setError("");
      setHint("");

      const data = await createSession();

      // 포인트 결제: 구독 활성화 또는 사진/방명록 팩 즉시 구매
      if (isPointsMethod(method) && (data?.result === "activated" || data?.result === "purchased")) {
        const q = new URLSearchParams({
          order_id: data.order_id || "",
          amount: String(orderSummary.amount || data.points_charged || 0),
          kind,
          points: "1",
        });
        navigate(`/payment/success?${q.toString()}`, {
          replace: true,
          state: {
            kind,
            orderName: orderSummary.title,
            amount: orderSummary.amount || data.points_charged,
            method: "points",
            plan,
            product,
            pointsCharged: data.points_charged,
            balance: data.balance,
          },
        });
        return;
      }

      const session = data?.payment_session;
      if (!session?.order_id || !session?.amount) {
        throw new Error("결제 세션을 만들지 못했습니다.");
      }

      // 계좌이체·무통장: 입금 대기 (즉시 confirm/활성화 없음)
      if (isBankMethod(method)) {
        const bank = session.bank_account || {
          bank_name: BANK_TRANSFER_ACCOUNT.bankName,
          account_number: BANK_TRANSFER_ACCOUNT.accountNumber,
          account_holder: BANK_TRANSFER_ACCOUNT.accountHolder,
          display: BANK_TRANSFER_ACCOUNT.display,
        };
        const q = new URLSearchParams({
          order_id: session.order_id,
          amount: String(session.amount),
          kind,
          pending_deposit: "1",
        });
        navigate(`/payment/success?${q.toString()}`, {
          replace: true,
          state: {
            kind,
            pendingDeposit: true,
            orderId: session.order_id,
            orderName: session.order_name,
            amount: session.amount,
            method,
            bankAccount: bank,
            plan,
            product,
          },
        });
        return;
      }

      // 시범운영: PG 미연동 수단(휴대폰 등)은 mock 무료 활성화 금지
      if (!session?.pg_ready || !session?.client_key) {
        throw new Error(
          "현재 시범운영에서는 계좌이체(또는 보유 포인트)로만 결제할 수 있습니다. 휴대폰 결제는 준비 중입니다."
        );
      }

      const pg = await requestPgPayment(session, method, {});

      if (pg.mode === "mock" || session.mock_mode || !session.pg_ready) {
        throw new Error(
          "결제망이 연결되지 않았습니다. 계좌이체로 입금해 주세요."
        );
      }

      // PG 위젯이 successUrl로 리다이렉트하면 PaymentSuccessPage가 confirm
      navigate(session.success_url.replace(/^https?:\/\/[^/]+/, "") || "/payment/success");
    } catch (err) {
      const raw = err?.response?.data?.detail;
      const detail =
        (typeof raw === "object" && raw?.message) ||
        (typeof raw === "string" ? raw : null) ||
        err?.message ||
        "결제 처리 중 오류가 발생했습니다.";
      setError(detail);
      const failQ = new URLSearchParams({
        kind,
        message: detail,
      });
      // 치명적 실패만 fail 페이지 — 입력 오류는 현재 화면 유지
      if (err?.response?.status >= 500) {
        navigate(`/payment/fail?${failQ.toString()}`);
      }
    } finally {
      setPaying(false);
    }
  }, [
    agree,
    method,
    createSession,
    kind,
    navigate,
    plan,
    product,
    orderSummary,
  ]);

  if (!user || !orderSummary) {
    return (
      <main style={{ minHeight: "100vh", background: T.cream, fontFamily: T.font }} />
    );
  }

  return (
    <main
      className="payment-checkout-page"
      style={{
        minHeight: "100vh",
        background: T.cream,
        fontFamily: T.font,
        paddingBottom: 120,
      }}
    >
      <style>{`
        .payment-checkout-page input[type="checkbox"],
        .payment-checkout-page input[type="radio"] {
          width: 16px !important;
          max-width: 16px !important;
          min-width: 16px !important;
          height: 16px !important;
          padding: 0 !important;
          margin: 0 !important;
          border: none !important;
          border-radius: 0 !important;
          background: transparent !important;
          box-shadow: none !important;
          flex: 0 0 16px !important;
        }
        .payment-checkout-page input[type="radio"] {
          width: 18px !important;
          max-width: 18px !important;
          min-width: 18px !important;
          height: 18px !important;
          flex: 0 0 18px !important;
          border-radius: 50%;
        }
      `}</style>
      <AppBackHomeNav
        title="결제"
        homePath={user ? "/home" : "/login"}
        onBack={() => navigate(backPath)}
      />

      <div style={{ maxWidth: 560, margin: "0 auto", padding: "24px 16px" }}>
        {/* 주문 요약 */}
        <section
          aria-label="주문 요약"
          style={{
            background: "var(--eruso-bg-elev)",
            borderRadius: T.rLg,
            border: `1px solid ${T.ink200}`,
            boxShadow: T.shadowMd,
            padding: "20px 22px",
            marginBottom: 20,
          }}
        >
          <div style={{ fontSize: 12, color: T.gold700, letterSpacing: "0.12em", textTransform: "uppercase", fontWeight: 600 }}>
            {isJesaProduct
              ? "제사당 1회 이용권"
              : kind === "points"
              ? "포인트 충전"
              : "요금제 구독"}
          </div>
          <h1 style={{ margin: "8px 0 4px", fontSize: 22, color: T.navy900, letterSpacing: "-0.02em" }}>
            {orderSummary.title}
          </h1>
          {orderSummary.subtitle && (
            <p style={{ margin: 0, fontSize: 13, color: T.ink500 }}>{orderSummary.subtitle}</p>
          )}
          <div style={{ marginTop: 16, fontSize: 28, fontWeight: 700, color: T.navy700 }}>
            {Number(orderSummary.amount).toLocaleString()}원
          </div>
        </section>

        {/* 결제수단 */}
        <section
          aria-label="결제수단 선택"
          style={{
            background: "var(--eruso-bg-elev)",
            borderRadius: T.rLg,
            border: `1px solid ${T.ink200}`,
            boxShadow: T.shadowMd,
            overflow: "hidden",
          }}
        >
          <div style={{ padding: "16px 20px", borderBottom: `1px solid ${T.ink200}` }}>
            <h2 style={{ margin: 0, fontSize: 16, color: T.navy900 }}>결제수단</h2>
          </div>

          {PRIMARY_METHODS.map((m) => {
            const selected = method === m.code;
            const bankSelected = selected && isBankMethod(m.code);
            return (
              <div key={m.code} style={{ borderBottom: `1px solid ${T.ink200}` }}>
                <label
                  style={{
                    display: "flex",
                    alignItems: "flex-start",
                    gap: 12,
                    padding: "16px 20px",
                    cursor: "pointer",
                    background: selected ? "rgba(48,77,115,0.05)" : "transparent",
                  }}
                >
                  <input
                    type="radio"
                    name="pay-method"
                    checked={selected}
                    onChange={() => setMethod(m.code)}
                    style={{ ...radioInputStyle, marginTop: 2 }}
                  />
                  <span style={{ display: "flex", flexDirection: "column", gap: 4, flex: "1 1 auto", minWidth: 0 }}>
                    <span style={{ fontSize: 15, fontWeight: 600, color: T.ink900, wordBreak: "keep-all" }}>{m.label}</span>
                    {m.subtitle && (
                      <span style={{ fontSize: 13, color: T.navy700, fontWeight: 600, wordBreak: "keep-all" }}>
                        {m.subtitle}
                      </span>
                    )}
                  </span>
                </label>
                {bankSelected && (
                  <div style={{ padding: "0 20px 16px 50px" }}>
                    <BankAccountPanel amount={orderSummary.amount} />
                  </div>
                )}
              </div>
            );
          })}

          {/* 포인트 결제 (충전 전용 상품에서는 숨김) */}
          {otherMethods.length > 0 && (
          <button
            type="button"
            onClick={() => setShowOthers((v) => !v)}
            aria-expanded={showOthers}
            style={{
              width: "100%",
              padding: "16px 20px",
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              background: "none",
              border: "none",
              borderBottom: showOthers ? `1px solid ${T.ink200}` : "none",
              cursor: "pointer",
              fontFamily: T.font,
              fontSize: 15,
              fontWeight: 600,
              color: T.navy900,
            }}
          >
            다른 결제 수단
            <span aria-hidden="true" style={{ color: T.ink400 }}>{showOthers ? "▴" : "▾"}</span>
          </button>
          )}

          {showOthers &&
            otherMethods.map((m) => {
              const selected = method === m.code;
              const bankSelected = selected && isBankMethod(m.code);
              const pointsSelected = selected && isPointsMethod(m.code);
              return (
                <div key={m.code} style={{ borderBottom: `1px solid ${T.ink200}` }}>
                  <label
                    style={{
                      display: "flex",
                      alignItems: "flex-start",
                      gap: 12,
                      padding: "14px 20px",
                      cursor: "pointer",
                      background: selected ? "rgba(48,77,115,0.05)" : "transparent",
                    }}
                  >
                    <input
                      type="radio"
                      name="pay-method"
                      checked={selected}
                      onChange={() => setMethod(m.code)}
                      style={{ ...radioInputStyle, marginTop: 2 }}
                    />
                    <span style={{ display: "flex", flexDirection: "column", gap: 4, flex: "1 1 auto", minWidth: 0 }}>
                      <span style={{ fontSize: 14, fontWeight: 600, color: T.ink900, wordBreak: "keep-all" }}>{m.label}</span>
                      {m.subtitle && (
                        <span style={{ fontSize: 13, color: T.navy700, fontWeight: 600, wordBreak: "keep-all" }}>
                          {m.subtitle}
                        </span>
                      )}
                    </span>
                  </label>
                  {bankSelected && (
                    <div style={{ padding: "0 20px 16px 50px" }}>
                      <BankAccountPanel amount={orderSummary.amount} />
                    </div>
                  )}
                  {pointsSelected && (
                    <div style={{ padding: "0 20px 16px 50px", fontSize: 13, color: T.ink600, lineHeight: 1.6 }}>
                      결제 금액 {Number(orderSummary.amount || 0).toLocaleString()}P
                      {pointsBalance != null && (
                        <>
                          <br />
                          보유 포인트 {Number(pointsBalance).toLocaleString()}P
                          {pointsBalance < (orderSummary.amount || 0) && (
                            <span style={{ color: T.danger, display: "block", marginTop: 4 }}>
                              잔액이 부족합니다. 포인트를 충전한 뒤 다시 시도해 주세요.
                            </span>
                          )}
                        </>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
        </section>

        <label
          style={{
            display: "flex",
            alignItems: "flex-start",
            justifyContent: "center", /* 변경: 좌측 정렬(flex-start)에서 중앙 정렬로 변경 */
            gap: 8,                   /* 변경: 체크박스와 텍스트 사이 간격을 8px로 고정 */
            marginTop: 18,
            marginBottom: 8,
            width: "100%",
            maxWidth: "100%",
            boxSizing: "border-box",
            fontSize: 13,
            color: T.ink600,
            lineHeight: 1.6,
            cursor: "pointer",
          }}
        >
          <input
            type="checkbox"
            checked={agree}
            onChange={(e) => setAgree(e.target.checked)}
            style={{
              ...checkInputStyle,
              accentColor: "var(--eruso-navy-700)",
              marginTop: 4,           /* 텍스트 첫 줄과 시각적 높이를 맞추기 위한 여백 */
              marginRight: 0,
            }}
          />
          <span
            style={{
              wordBreak: "keep-all",
              overflowWrap: "break-word",
              whiteSpace: "normal",
              /* 삭제: 간격을 벌리던 flex: "1 1 auto" 및 minWidth 등 삭제 */
            }}
          >
            주문 내용과 결제 금액({Number(orderSummary.amount).toLocaleString()}원),
            {" "}결제수단({methodLabel(method)})에 동의하고 결제를 진행합니다.
          </span>
        </label>

        {hint && (
          <p role="status" style={{ marginTop: 12, fontSize: 13, color: T.gold700 }}>
            {hint}
          </p>
        )}
        {error && (
          <p role="alert" style={{ marginTop: 12, fontSize: 13, color: T.danger }}>
            {error}
          </p>
        )}
      </div>

      {/* sticky CTA */}
      <div
        style={{
          position: "fixed",
          left: 0,
          right: 0,
          bottom: 0,
          padding: "14px 16px calc(14px + env(safe-area-inset-bottom))",
          background: "rgba(250,248,245,0.96)",
          borderTop: `1px solid ${T.ink200}`,
          backdropFilter: "blur(10px)",
        }}
      >
        <div style={{ maxWidth: 560, margin: "0 auto" }}>
          <button
            type="button"
            disabled={paying || !agree}
            onClick={handlePay}
            aria-label={`${Number(orderSummary.amount).toLocaleString()}원 결제하기`}
            style={{
              width: "100%",
              minHeight: 52,
              border: "none",
              borderRadius: T.rSm,
              background: paying || !agree ? T.ink200 : T.navy700,
              color: paying || !agree ? T.ink400 : "#fff",
              fontSize: 16,
              fontWeight: 700,
              cursor: paying || !agree ? "not-allowed" : "pointer",
              fontFamily: T.font,
              boxShadow: paying || !agree ? "none" : T.shadowMd,
            }}
          >
            {paying
              ? "결제 처리 중…"
              : isBankMethod(method)
              ? `${Number(orderSummary.amount).toLocaleString()}원 · 입금 안내받기`
              : `${Number(orderSummary.amount).toLocaleString()}원 결제하기`}
          </button>
          <p style={{ margin: "8px 0 0", textAlign: "center", fontSize: 12, color: T.ink500, lineHeight: 1.55 }}>
            {isBankMethod(method)
              ? "입금 후 관리자 확인이 완료되면 요금제·포인트가 활성화됩니다."
              : isPointsMethod(method)
              ? "보유 포인트로 즉시 결제됩니다."
              : method === "phone"
              ? "휴대폰 소액결제로 진행합니다."
              : method === "easy_pay"
              ? "카카오페이·네이버페이·토스페이 등 간편결제로 진행합니다."
              : method === "card"
              ? "신용카드·체크카드로 결제합니다."
              : "선택한 결제수단으로 진행합니다."}
          </p>
        </div>
      </div>
    </main>
  );
}

const checkInputStyle = {
  width: 16,
  height: 16,
  minWidth: 16,
  maxWidth: 16,
  margin: 0,
  padding: 0,
  border: "none",
  borderRadius: 0,
  background: "transparent",
  boxShadow: "none",
  appearance: "auto",
  WebkitAppearance: "checkbox",
  flex: "0 0 16px",
  flexShrink: 0,
  alignSelf: "flex-start",
  accentColor: "var(--eruso-navy-700)",
};

const radioInputStyle = {
  width: 18,
  height: 18,
  minWidth: 18,
  maxWidth: 18,
  margin: 0,
  padding: 0,
  border: "none",
  borderRadius: "50%",
  background: "transparent",
  boxShadow: "none",
  appearance: "auto",
  WebkitAppearance: "radio",
  flex: "0 0 18px",
  flexShrink: 0,
  accentColor: "var(--eruso-navy-700)",
};

function BankAccountPanel({ amount }) {
  const [copied, setCopied] = useState(false);
  const copyAccount = async () => {
    try {
      await navigator.clipboard.writeText(BANK_TRANSFER_ACCOUNT.accountNumber);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      /* ignore */
    }
  };
  return (
    <div
      style={{
        padding: 14,
        borderRadius: 2,
        background: "rgba(48,77,115,0.06)",
        border: "1px solid var(--eruso-ink-200)",
      }}
    >
      <div style={{ fontSize: 12, color: "var(--eruso-gold-700)", fontWeight: 700, marginBottom: 8 }}>
        입금 계좌
      </div>
      <div style={{ fontSize: 16, fontWeight: 700, color: "var(--eruso-navy-900)", letterSpacing: "-0.01em" }}>
        {BANK_TRANSFER_ACCOUNT.display}
      </div>
      <div style={{ marginTop: 4, fontSize: 13, color: "var(--eruso-ink-600)" }}>
        예금주 {BANK_TRANSFER_ACCOUNT.accountHolder}
        {amount != null && (
          <> · 입금액 <strong>{Number(amount).toLocaleString()}원</strong></>
        )}
      </div>
      <button
        type="button"
        onClick={copyAccount}
        style={{
          marginTop: 10,
          padding: "8px 12px",
          borderRadius: 2,
          border: "1px solid var(--eruso-ink-200)",
          background: "#fff",
          fontSize: 13,
          fontWeight: 600,
          color: "var(--eruso-navy-700)",
          cursor: "pointer",
          fontFamily: "var(--eruso-font-sans)",
        }}
      >
        {copied ? "계좌번호 복사됨" : "계좌번호 복사"}
      </button>
      <p style={{ margin: "10px 0 0", fontSize: 12, color: "var(--eruso-ink-400)", lineHeight: 1.5 }}>
        입금 확인 후 요금제·포인트가 활성화됩니다. 입금자명은 회원명과 동일하게 입력해 주세요.
      </p>
    </div>
  );
}
