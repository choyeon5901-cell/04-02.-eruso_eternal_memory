/**
 * PaymentSuccessPage.js
 * /payment/success | /payment/points/success
 *
 * 계좌이체 pending_deposit → 주문/이용권 폴링 → 승인 시 「입금 확인 완료」+ 입장 CTA
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate, useSearchParams } from "react-router-dom";
import API, { freshGet } from "../../api";
import { getCurrentUser } from "../../auth";
import "../../theme.css";
import { methodLabel, BANK_TRANSFER_ACCOUNT } from "./paymentMethods";
import { launchPaidJesa } from "../../utils/jesaLaunch";
import { openInNewTab } from "../../utils/safeWindowOpen";

const T = {
  cream: "var(--eruso-cream-50)",
  navy900: "var(--eruso-navy-900)",
  navy700: "var(--eruso-navy-700)",
  gold600: "var(--eruso-gold-600)",
  ink600: "var(--eruso-ink-600)",
  ink400: "var(--eruso-ink-400)",
  danger: "var(--eruso-danger)",
  font: "var(--eruso-font-sans)",
  rSm: "var(--eruso-r-sm)",
  rLg: "var(--eruso-r-lg)",
  shadowMd: "var(--eruso-shadow-md)",
};

const JESA_URLS = {
  general: process.env.REACT_APP_JESA_STANDARD_URL || "https://jesa-g.erum2026.co.kr",
  premium: process.env.REACT_APP_JESA_PREMIUM_URL || "https://jesa-p.erum2026.co.kr",
};

const PENDING_CACHE_KEY = "eruso_pending_deposit";

function isJesaProduct(product) {
  if (!product) return false;
  return (
    product.unit === "jesa"
    || String(product.code || "").startsWith("SEONGSIM_")
  );
}

function jesaMetaFromCode(productCode, fallbackProduct) {
  const code = String(productCode || fallbackProduct?.code || "").toUpperCase();
  const premium = code.includes("PREMIUM");
  return {
    code: code || fallbackProduct?.code,
    unit: "jesa",
    jesaUrl: premium ? JESA_URLS.premium : JESA_URLS.general,
    jesaSvc: premium ? "premium" : "general",
    jesaTitle: premium ? "성심 프리미엄 제사당" : "성심 일반 제사당",
    label: premium ? "성심 프리미엄 제사당 1회 이용권" : "성심 일반 제사당 1회 이용권",
  };
}

function readPendingCache(orderId) {
  if (!orderId || typeof sessionStorage === "undefined") return null;
  try {
    const raw = sessionStorage.getItem(PENDING_CACHE_KEY);
    if (!raw) return null;
    const data = JSON.parse(raw);
    if (data?.orderId && data.orderId !== orderId) return null;
    return data;
  } catch {
    return null;
  }
}

function writePendingCache(payload) {
  if (typeof sessionStorage === "undefined") return;
  try {
    sessionStorage.setItem(PENDING_CACHE_KEY, JSON.stringify(payload));
  } catch { /* ignore */ }
}

function clearPendingCache() {
  if (typeof sessionStorage === "undefined") return;
  try {
    sessionStorage.removeItem(PENDING_CACHE_KEY);
  } catch { /* ignore */ }
}

export default function PaymentSuccessPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const [params, setSearchParams] = useSearchParams();
  const user = getCurrentUser();

  // location.state 는 새로고침 시 사라짐 → query + sessionStorage 로 복구
  const navState = location.state || null;
  const orderId = useMemo(
    () =>
      params.get("orderId")
      || params.get("order_id")
      || navState?.orderId
      || "",
    [params, navState]
  );

  const cached = useMemo(() => readPendingCache(orderId), [orderId]);

  const [product, setProduct] = useState(
    () => navState?.product || cached?.product || null
  );

  const kind =
    params.get("kind")
    || navState?.kind
    || cached?.kind
    || (location.pathname.includes("points") ? "points" : "subscription");

  const urlSaysConfirmed =
    params.get("deposit_ok") === "1"
    || cached?.depositConfirmed === true;

  const isPendingDepositFlag =
    !urlSaysConfirmed
    && (
      params.get("pending_deposit") === "1"
      || navState?.pendingDeposit === true
      || cached?.pendingDeposit === true
    );

  const jesa = isJesaProduct(product)
    || String(params.get("product") || "").startsWith("SEONGSIM_")
    || cached?.isJesa === true;

  const [status, setStatus] = useState(() =>
    (urlSaysConfirmed ? "done" : "idle")
  );
  const [depositConfirmed, setDepositConfirmed] = useState(() => urlSaysConfirmed);
  const [justConfirmed, setJustConfirmed] = useState(false);
  const [message, setMessage] = useState(() =>
    (urlSaysConfirmed
      ? (jesa || isJesaProduct(navState?.product || cached?.product)
        ? "1회 이용권이 준비되었습니다. 아래 버튼으로 입장해 주세요."
        : "입금이 확인되었습니다.")
      : "")
  );
  const [amount, setAmount] = useState(
    () =>
      navState?.amount
      || Number(params.get("amount") || 0)
      || cached?.amount
      || 0
  );
  const [copied, setCopied] = useState(false);
  const [launching, setLaunching] = useState(false);
  const [jesaLaunch, setJesaLaunch] = useState(null);
  const [pollHint, setPollHint] = useState("");
  const [checking, setChecking] = useState(false);
  const [lastError, setLastError] = useState("");
  const [helpOpen, setHelpOpen] = useState(false);
  const activatedRef = useRef(urlSaysConfirmed);
  const pollBusyRef = useRef(false);
  const supportsOrderCheckRef = useRef(null); // null=unknown, true/false
  const enterBtnRef = useRef(null);

  const bank = navState?.bankAccount || cached?.bankAccount || {
    bank_name: BANK_TRANSFER_ACCOUNT.bankName,
    account_number: BANK_TRANSFER_ACCOUNT.accountNumber,
    account_holder: BANK_TRANSFER_ACCOUNT.accountHolder,
    display: BANK_TRANSFER_ACCOUNT.display,
  };

  // 입금 대기 중일 때만 캐시 (승인 후에는 다시 pending 으로 덮지 않음)
  useEffect(() => {
    if (!isPendingDepositFlag || !orderId) return;
    if (activatedRef.current || depositConfirmed) return;
    writePendingCache({
      orderId,
      pendingDeposit: true,
      depositConfirmed: false,
      kind,
      amount,
      product,
      isJesa: isJesaProduct(product) || jesa,
      bankAccount: bank,
      orderName: navState?.orderName || cached?.orderName || "",
      method: navState?.method || cached?.method || "bank_transfer",
    });
  }, [
    isPendingDepositFlag,
    depositConfirmed,
    orderId,
    kind,
    amount,
    product,
    jesa,
    bank,
    navState?.orderName,
    navState?.method,
    cached?.orderName,
    cached?.method,
  ]);

  const doneMessage = useCallback((isJesaDone) => {
    if (isJesaDone) {
      return "1회 이용권이 준비되었습니다. 아래 버튼으로 바로 입장해 주세요.";
    }
    if (kind === "points") {
      if (navState?.method === "points" || params.get("points") === "1") {
        return "포인트 결제가 완료되었습니다.";
      }
      return "포인트 충전이 완료되었습니다.";
    }
    return "유료 요금제 구독이 활성화되었습니다.";
  }, [kind, navState?.method, params]);

  const markActivated = useCallback((order) => {
    if (activatedRef.current) return;
    activatedRef.current = true;
    const looksJesa = !!(
      order?.is_jesa
      || String(order?.product_code || "").startsWith("SEONGSIM_")
      || isJesaProduct(product)
      || jesa
    );
    if (looksJesa) {
      const meta = jesaMetaFromCode(order?.product_code, product);
      setProduct((prev) => ({ ...(prev || {}), ...meta }));
    }

    const fromPending = status === "pending_deposit" || isPendingDepositFlag;
    setDepositConfirmed(true);
    if (fromPending) setJustConfirmed(true);
    setStatus("done");
    setMessage(doneMessage(looksJesa));
    setPollHint("");
    setLastError("");
    setChecking(false);

    writePendingCache({
      orderId,
      pendingDeposit: false,
      depositConfirmed: true,
      kind,
      amount,
      product: looksJesa
        ? { ...(product || {}), ...jesaMetaFromCode(order?.product_code, product) }
        : product,
      isJesa: looksJesa,
      bankAccount: bank,
      orderName: navState?.orderName || cached?.orderName || "",
      method: navState?.method || cached?.method || "bank_transfer",
    });

    // URL 의 pending_deposit=1 을 제거해 초기화 effect 가 대기로 되돌리지 않게 함
    try {
      const next = new URLSearchParams(params);
      next.delete("pending_deposit");
      next.set("deposit_ok", "1");
      if (orderId) next.set("orderId", orderId);
      if (looksJesa && (order?.product_code || product?.code)) {
        next.set("product", String(order?.product_code || product?.code));
      }
      setSearchParams(next, { replace: true });
    } catch { /* ignore */ }
  }, [
    status,
    isPendingDepositFlag,
    doneMessage,
    product,
    jesa,
    orderId,
    kind,
    amount,
    bank,
    navState?.orderName,
    navState?.method,
    cached?.orderName,
    cached?.method,
    params,
    setSearchParams,
  ]);

  // 승인 직후 입장 버튼으로 시선 유도
  useEffect(() => {
    if (status !== "done" || !justConfirmed) return undefined;
    const t = window.setTimeout(() => {
      try { enterBtnRef.current?.focus?.(); } catch { /* ignore */ }
    }, 120);
    return () => window.clearTimeout(t);
  }, [status, justConfirmed]);

  const withTimeout = useCallback((promise, ms = 8000) => {
    let timer;
    return Promise.race([
      promise.finally(() => clearTimeout(timer)),
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(Object.assign(new Error("timeout"), { code: "TIMEOUT" })), ms);
      }),
    ]);
  }, []);

  /**
   * @param {{ manual?: boolean }} opts  manual=true 일 때만 버튼에 「확인 중…」표시
   */
  const checkOrderStatus = useCallback(async (opts = {}) => {
    const manual = !!opts.manual;
    if (activatedRef.current) return null;
    if (pollBusyRef.current) {
      if (manual) setPollHint("확인 중입니다. 잠시만 기다려 주세요.");
      return null;
    }
    if (!orderId && !jesa) return null;

    pollBusyRef.current = true;
    if (manual) setChecking(true);
    if (manual) setLastError("");

    const stamp = () =>
      new Date().toLocaleTimeString("ko-KR", {
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
      });

    try {
      // A) /v1/me/points?check_order_id=… (배포된 서버만 check_order 반환)
      if (orderId && supportsOrderCheckRef.current !== false) {
        try {
          const res = await withTimeout(
            freshGet("/v1/me/points", {
              params: { check_order_id: orderId },
              skipAuthRedirect: true,
            })
          );
          const co = res.data?.check_order;
          if (co) {
            supportsOrderCheckRef.current = true;
            // 이 주문만 기준으로 활성화 — 다른 미사용 이용권(jesa_access)으로 완료 처리 금지
            if (co.found && (co.status === "paid" || co.status === "used")) {
              markActivated({
                is_jesa: !!co.is_jesa,
                product_code: co.product_code,
                status: co.status,
              });
              return co;
            }
            if (co.found === false && manual) {
              setLastError("주문을 찾을 수 없습니다.");
            }
          } else {
            supportsOrderCheckRef.current = false;
          }
        } catch (err) {
          if (err?.code === "TIMEOUT") {
            if (manual) setPollHint(`응답이 늦습니다. 다시 시도해 주세요 · ${stamp()}`);
          } else if (err?.response?.status === 401) {
            setLastError("로그인이 만료되었습니다. 다시 로그인해 주세요.");
            return null;
          }
        }
      }

      // B) 전용 주문 API (있을 때만)
      if (orderId && supportsOrderCheckRef.current !== false) {
        try {
          const res = await withTimeout(
            freshGet(`/v1/me/points/orders/${encodeURIComponent(orderId)}`, {
              skipAuthRedirect: true,
            })
          );
          supportsOrderCheckRef.current = true;
          const order = res.data;
          if (order?.status === "paid" || order?.status === "used") {
            markActivated(order);
            return order;
          }
        } catch (err) {
          const st = err?.response?.status;
          if (st === 404) {
            /* 미배포 — notices 로 이어감 */
          } else if (err?.code === "TIMEOUT" && manual) {
            setPollHint(`응답이 늦습니다. 다시 시도해 주세요 · ${stamp()}`);
          } else if (st && st !== 404 && manual) {
            setLastError(`주문 확인 오류 (${st})`);
          }
        }
      }

      // C) 알림함 — 반드시 이 orderId 가 본문에 있을 때만 (느슨한 최근알림 매칭 금지)
      if (orderId) {
        try {
          const res = await withTimeout(
            freshGet("/app/notices", {
              params: { limit: 30 },
              skipAuthRedirect: true,
            })
          );
          const notices = res.data?.notices || res.data || [];
          const list = Array.isArray(notices) ? notices : [];
          const hit = list.find((n) => {
            const et = String(n?.event_type || "");
            const title = String(n?.title || "");
            const body = String(n?.body || "");
            const isDeposit =
              et === "jesa_deposit_confirmed"
              || title.includes("이용권 활성화")
              || (String(n?.category || "") === "payment" && title.includes("입금"));
            if (!isDeposit) return false;
            return body.includes(orderId) || title.includes(orderId);
          });
          if (hit) {
            markActivated({
              is_jesa: true,
              product_code: product?.code,
              status: "paid",
            });
            return { status: "paid", via: "notice" };
          }
        } catch (err) {
          if (err?.response?.status === 401) {
            setLastError("로그인이 만료되었습니다. 다시 로그인해 주세요.");
            return null;
          }
        }
      }

      // ※ 다른 미사용 이용권(jesa-access)만으로는 이 주문 입금완료로 처리하지 않음

      setPollHint(
        manual
          ? `아직 입금 확인 전입니다 · ${stamp()}`
          : `입금 확인 대기 중 · ${stamp()}`
      );
      return null;
    } finally {
      pollBusyRef.current = false;
      if (manual) setChecking(false);
    }
  }, [orderId, jesa, markActivated, product, withTimeout]);

  // 초기 상태 분기 (deps에 location.state 객체 넣지 않음 — 매 렌더 {} 재생성 버그 방지)
  useEffect(() => {
    if (!user) {
      navigate("/login", { replace: true, state: { from: location.pathname } });
      return;
    }

    const paymentKey =
      params.get("paymentKey") || params.get("payment_key") || "";
    const amountNum = Number(params.get("amount") || navState?.amount || cached?.amount || 0);
    const isMock = params.get("mock") === "1" || navState?.mock === true;

    if (activatedRef.current || depositConfirmed || params.get("deposit_ok") === "1") {
      setStatus("done");
      setDepositConfirmed(true);
      setAmount(amountNum || amount || 0);
      if (!message) setMessage(doneMessage(jesa));
      // 캐시/URL 이 완료로 남아 있어도, 해당 주문이 아직 pending 이면 입금대기로 되돌림
      if (orderId) {
        (async () => {
          try {
            const res = await freshGet(
              `/v1/me/points/orders/${encodeURIComponent(orderId)}`,
              { skipAuthRedirect: true }
            );
            if (res.data?.status === "pending") {
              activatedRef.current = false;
              setDepositConfirmed(false);
              setJustConfirmed(false);
              setStatus("pending_deposit");
              setMessage("");
              writePendingCache({
                orderId,
                pendingDeposit: true,
                depositConfirmed: false,
                kind,
                amount: amountNum || amount || 0,
                product,
                isJesa: jesa || isJesaProduct(product),
                bankAccount: bank,
                orderName: navState?.orderName || cached?.orderName || "",
                method: navState?.method || cached?.method || "bank_transfer",
              });
              try {
                const next = new URLSearchParams(params);
                next.delete("deposit_ok");
                next.set("pending_deposit", "1");
                if (orderId) next.set("orderId", orderId);
                setSearchParams(next, { replace: true });
              } catch { /* ignore */ }
            }
          } catch {
            /* 주문 API 없으면 done 유지 */
          }
        })();
      }
      return;
    }

    if (isPendingDepositFlag) {
      setStatus("pending_deposit");
      setAmount(amountNum || 0);
      setMessage("");
      return;
    }

    // mock 무료 완료는 명시적 mock=1 만 허용 (계좌이체 orderName 만으로 done 금지)
    if (isMock) {
      setStatus("error");
      setMessage("테스트(mock) 결제는 사용할 수 없습니다. 계좌이체 또는 포인트로 결제해 주세요.");
      return;
    }

    // 포인트 즉시결제: 서버에서 이미 차감·paid 된 뒤 success 로 진입
    const paidWithPoints =
      params.get("points") === "1"
      || navState?.method === "points"
      || cached?.method === "points";
    if (!paymentKey && orderId && paidWithPoints) {
      setStatus("done");
      setAmount(amountNum || 0);
      setMessage(doneMessage(jesa));
      return;
    }

    if (paymentKey && orderId && amountNum > 0) {
      (async () => {
        try {
          setStatus("confirming");
          const endpoint =
            kind === "points"
              ? "/v1/me/points/charge/confirm"
              : "/v1/me/subscription/confirm";
          await API.post(endpoint, {
            order_id: orderId,
            payment_key: paymentKey,
            amount: amountNum,
          });
          setAmount(amountNum);
          setStatus("done");
          setMessage(doneMessage(jesa));
        } catch (err) {
          setStatus("error");
          setMessage(
            err?.response?.data?.detail ||
              "결제 승인에 실패했습니다. 고객센터로 문의해 주세요."
          );
        }
      })();
      return;
    }

    setStatus("error");
    setMessage("결제 정보가 부족합니다. 다시 시도해 주세요.");
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    user,
    navigate,
    location.pathname,
    params,
    orderId,
    kind,
    jesa,
    isPendingDepositFlag,
    depositConfirmed,
  ]);

  // 입금 대기 폴링 (2초) — 자동 폴링은 버튼을 「확인 중」으로 잠그지 않음
  useEffect(() => {
    if (status !== "pending_deposit") return undefined;
    let cancelled = false;

    const tick = async () => {
      if (cancelled || activatedRef.current) return;
      await checkOrderStatus({ manual: false });
    };

    tick();
    const timer = window.setInterval(tick, 2000);
    const onVis = () => {
      if (document.visibilityState === "visible") tick();
    };
    const onFocus = () => tick();
    document.addEventListener("visibilitychange", onVis);
    window.addEventListener("focus", onFocus);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVis);
      window.removeEventListener("focus", onFocus);
    };
  }, [status, checkOrderStatus]);

  const handleEnterSangcharim = useCallback(async () => {
    const meta = isJesaProduct(product)
      ? { ...jesaMetaFromCode(product.code, product), ...product }
      : jesaMetaFromCode(product?.code, product);
    if (!meta?.jesaUrl) {
      navigate("/service-select");
      return;
    }
    setLaunching(true);
    try {
      const result = await launchPaidJesa({
        url: meta.jesaUrl,
        serviceType: meta.jesaSvc || "general",
        title: meta.jesaTitle || meta.label || "제사당 상차림",
      });
      if (result.ok) return;
      if (result.needLogin) {
        navigate("/login", {
          state: { from: "/service-select", reason: "login_required" },
        });
        return;
      }
      if (result.launchUrl) {
        setJesaLaunch({ url: result.launchUrl, title: result.title });
        return;
      }
      window.alert(
        result.message
        || "상차림 입장을 준비하지 못했습니다. 홈 → 예약하기에서 다시 시도해 주세요."
      );
    } finally {
      setLaunching(false);
    }
  }, [product, navigate]);

  const showJesaEnter = jesa || isJesaProduct(product);

  return (
    <main
      style={{
        minHeight: "100vh",
        background: T.cream,
        fontFamily: T.font,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: 24,
      }}
    >
      {jesaLaunch && (
        <div
          role="dialog"
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 200,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: 24,
            background: "rgba(26,22,19,0.45)",
          }}
        >
          <div
            style={{
              width: "100%",
              maxWidth: 420,
              background: "#FFFCF7",
              borderRadius: 2,
              padding: "28px 24px",
              boxShadow: "0 16px 48px rgba(26,22,19,0.2)",
            }}
          >
            <h2 style={{ margin: "0 0 10px", fontSize: 18, color: T.navy900 }}>
              상차림 입장 준비 완료
            </h2>
            <p style={{ margin: "0 0 20px", fontSize: 14, color: T.ink600, lineHeight: 1.7 }}>
              브라우저가 자동으로 새 창을 열지 못했습니다. 아래 버튼으로{" "}
              <strong>{jesaLaunch.title}</strong>에 입장해 주세요.
            </p>
            <div style={{ display: "flex", gap: 10, justifyContent: "flex-end" }}>
              <button type="button" onClick={() => setJesaLaunch(null)} style={ghostBtn}>
                닫기
              </button>
              <button
                type="button"
                onClick={() => {
                  openInNewTab(jesaLaunch.url);
                  setJesaLaunch(null);
                }}
                style={primaryBtn}
              >
                상차림 열기 →
              </button>
            </div>
          </div>
        </div>
      )}

      <div
        style={{
          width: "100%",
          maxWidth: 420,
          background: "var(--eruso-bg-elev)",
          borderRadius: T.rLg,
          border: "1px solid var(--eruso-ink-200)",
          boxShadow: T.shadowMd,
          padding: "36px 28px",
          textAlign: "center",
        }}
      >
        {status === "confirming" || status === "idle" ? (
          <>
            <div style={{ fontSize: 14, color: T.ink400, marginBottom: 12 }}>결제 확인 중</div>
            <p style={{ margin: 0, color: T.ink600 }}>잠시만 기다려 주세요…</p>
          </>
        ) : status === "pending_deposit" ? (
          <>
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                gap: 8,
                marginBottom: 6,
              }}
            >
              <div
                style={{
                  fontSize: 12,
                  color: T.gold600,
                  fontWeight: 700,
                  letterSpacing: "0.12em",
                }}
              >
                입금 대기
              </div>
              <button
                type="button"
                onClick={() => setHelpOpen(true)}
                aria-label="입금 안내 보기"
                title="안내"
                style={{
                  width: 22,
                  height: 22,
                  padding: 0,
                  borderRadius: "50%",
                  border: "1px solid var(--eruso-ink-200)",
                  background: "#fff",
                  color: T.ink400,
                  fontSize: 13,
                  fontWeight: 700,
                  lineHeight: 1,
                  cursor: "pointer",
                  fontFamily: T.font,
                  letterSpacing: 0,
                }}
              >
                ?
              </button>
            </div>
            <h1
              style={{
                margin: "0 0 8px",
                fontSize: 22,
                fontWeight: 700,
                color: T.navy900,
                letterSpacing: "-0.02em",
                lineHeight: 1.3,
              }}
            >
              계좌이체 안내
            </h1>
            <p
              style={{
                margin: "0 0 14px",
                fontSize: 13,
                color: T.ink600,
                letterSpacing: "0.01em",
                lineHeight: 1.55,
              }}
            >
              승인되면 이 화면이 바로 「입금 확인 완료」로 바뀝니다.
            </p>
            {orderId && (
              <p
                style={{
                  margin: "0 0 14px",
                  fontSize: 11,
                  color: T.ink400,
                  letterSpacing: "0.01em",
                  lineHeight: 1.5,
                  wordBreak: "break-all",
                }}
              >
                주문번호 {orderId}
              </p>
            )}
            <div
              style={{
                textAlign: "left",
                padding: "18px 16px",
                borderRadius: 2,
                background: "rgba(48,77,115,0.06)",
                border: "1px solid var(--eruso-ink-200)",
                marginBottom: 14,
              }}
            >
              <div
                style={{
                  fontSize: 12,
                  color: T.gold600,
                  fontWeight: 700,
                  letterSpacing: "0.06em",
                  marginBottom: 8,
                  lineHeight: 1.4,
                }}
              >
                입금 계좌
              </div>
              <div
                style={{
                  fontSize: 18,
                  fontWeight: 700,
                  color: T.navy900,
                  letterSpacing: "-0.01em",
                  lineHeight: 1.35,
                }}
              >
                {bank.display || `${bank.bank_name} ${bank.account_number}`}
              </div>
              <div
                style={{
                  marginTop: 8,
                  fontSize: 13,
                  color: T.ink600,
                  letterSpacing: "0.01em",
                  lineHeight: 1.5,
                }}
              >
                예금주 {bank.account_holder || bank.accountHolder || "이루소"}
              </div>
              {amount > 0 && (
                <div
                  style={{
                    marginTop: 12,
                    fontSize: 16,
                    fontWeight: 700,
                    color: T.navy700,
                    letterSpacing: "-0.01em",
                    lineHeight: 1.3,
                  }}
                >
                  {Number(amount).toLocaleString()}원
                </div>
              )}
              <button
                type="button"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(
                      bank.account_number || bank.accountNumber || BANK_TRANSFER_ACCOUNT.accountNumber
                    );
                    setCopied(true);
                    setTimeout(() => setCopied(false), 1600);
                  } catch { /* ignore */ }
                }}
                style={{
                  marginTop: 14,
                  padding: "8px 12px",
                  borderRadius: T.rSm,
                  border: "1px solid var(--eruso-ink-200)",
                  background: "#fff",
                  fontSize: 13,
                  fontWeight: 600,
                  color: T.navy700,
                  cursor: "pointer",
                  fontFamily: T.font,
                  letterSpacing: "0.01em",
                }}
              >
                {copied ? "계좌번호 복사됨" : "계좌번호 복사"}
              </button>
            </div>
            {pollHint && (
              <p
                style={{
                  margin: "0 0 16px",
                  fontSize: 12,
                  color: T.navy700,
                  fontWeight: 600,
                  letterSpacing: "0.02em",
                  lineHeight: 1.5,
                }}
              >
                {pollHint}
              </p>
            )}
            {lastError?.includes("로그인") && (
              <p
                style={{
                  margin: "0 0 12px",
                  fontSize: 12,
                  color: T.danger,
                  letterSpacing: "0.01em",
                  lineHeight: 1.55,
                }}
              >
                {lastError}
              </p>
            )}
            {!pollHint && !lastError?.includes("로그인") && (
              <div style={{ height: 4, marginBottom: 12 }} />
            )}
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              <button
                type="button"
                disabled={checking}
                onClick={() => checkOrderStatus({ manual: true })}
                style={primaryBtn}
              >
                {checking ? "확인 중…" : "입금 확인 여부 새로고침"}
              </button>
              <button
                type="button"
                onClick={() => navigate("/service-select")}
                style={ghostBtn}
              >
                제사당 예약 화면으로 →
              </button>
              <button type="button" onClick={() => navigate("/home")} style={ghostBtn}>
                홈으로
              </button>
            </div>

            {helpOpen && (
              <div
                role="dialog"
                aria-modal="true"
                aria-labelledby="deposit-help-title"
                onClick={() => setHelpOpen(false)}
                style={{
                  position: "fixed",
                  inset: 0,
                  zIndex: 1200,
                  background: "rgba(11, 30, 61, 0.45)",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  padding: 24,
                }}
              >
                <div
                  onClick={(e) => e.stopPropagation()}
                  style={{
                    width: "100%",
                    maxWidth: 320,
                    background: "var(--eruso-bg-elev, #fff)",
                    borderRadius: 2,
                    border: "1px solid var(--eruso-ink-200)",
                    boxShadow: T.shadowMd,
                    padding: "28px 24px 22px",
                    textAlign: "left",
                  }}
                >
                  <h2
                    id="deposit-help-title"
                    style={{
                      margin: "0 0 16px",
                      fontSize: 17,
                      fontWeight: 700,
                      color: T.navy900,
                      letterSpacing: "-0.02em",
                      lineHeight: 1.35,
                    }}
                  >
                    입금 안내
                  </h2>
                  <div
                    style={{
                      margin: 0,
                      fontSize: 14,
                      color: T.ink600,
                      letterSpacing: "0.02em",
                      lineHeight: 1.75,
                      whiteSpace: "pre-line",
                    }}
                  >
                    {`입금자명은 회원명과
동일하게 입력해 주세요.

관리자가 입금을 확인하면
이 화면이 「입금 확인 완료」로
바뀝니다.

화면을 열어 두면
자동으로 반영됩니다.`}
                  </div>
                  <button
                    type="button"
                    onClick={() => setHelpOpen(false)}
                    style={{
                      ...primaryBtn,
                      marginTop: 22,
                      minHeight: 44,
                    }}
                  >
                    확인
                  </button>
                </div>
              </div>
            )}
          </>
        ) : status === "done" ? (
          <>
            {justConfirmed && (
              <div
                style={{
                  margin: "0 0 16px",
                  padding: "12px 14px",
                  borderRadius: 2,
                  background: "rgba(34, 120, 80, 0.1)",
                  border: "1px solid rgba(34, 120, 80, 0.28)",
                  color: "#1B5E3B",
                  fontSize: 14,
                  fontWeight: 700,
                  letterSpacing: "0.01em",
                  lineHeight: 1.45,
                }}
              >
                입금이 확인되었습니다
              </div>
            )}
            <div
              style={{
                width: 64,
                height: 64,
                margin: "0 auto 16px",
                borderRadius: "50%",
                background: justConfirmed
                  ? "rgba(34, 120, 80, 0.14)"
                  : "rgba(48,77,115,0.1)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                color: justConfirmed ? "#1B5E3B" : T.navy700,
                fontSize: 30,
                fontWeight: 700,
              }}
              aria-hidden="true"
            >
              ✓
            </div>
            <div
              style={{
                fontSize: 12,
                color: T.gold600,
                fontWeight: 700,
                letterSpacing: "0.12em",
                marginBottom: 8,
              }}
            >
              {depositConfirmed || justConfirmed ? "이용권 준비됨" : "결제 완료"}
            </div>
            <h1
              style={{
                margin: "0 0 10px",
                fontSize: 24,
                fontWeight: 700,
                color: T.navy900,
                letterSpacing: "-0.02em",
                lineHeight: 1.3,
              }}
            >
              {depositConfirmed || justConfirmed ? "입금 확인 완료" : "결제 완료"}
            </h1>
            <p
              style={{
                margin: "0 0 12px",
                color: T.ink600,
                fontSize: 15,
                letterSpacing: "0.01em",
                lineHeight: 1.65,
              }}
            >
              {message}
            </p>
            {amount > 0 && (
              <p
                style={{
                  margin: "0 0 8px",
                  fontSize: 20,
                  fontWeight: 700,
                  color: T.navy700,
                  letterSpacing: "-0.01em",
                }}
              >
                {Number(amount).toLocaleString()}
                {navState?.method === "points" || params.get("points") === "1" ? "P" : "원"}
              </p>
            )}
            {(navState?.method || cached?.method) && (
              <p style={{ margin: "0 0 22px", fontSize: 13, color: T.ink400 }}>
                {methodLabel(navState?.method || cached?.method)}
                {(navState?.orderName || cached?.orderName)
                  ? ` · ${navState?.orderName || cached?.orderName}`
                  : ""}
              </p>
            )}
            {!((navState?.method || cached?.method)) && <div style={{ height: 10 }} />}
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              {showJesaEnter ? (
                <>
                  <button
                    ref={enterBtnRef}
                    type="button"
                    disabled={launching}
                    onClick={handleEnterSangcharim}
                    style={{
                      ...primaryBtn,
                      minHeight: 56,
                      fontSize: 16,
                      background: justConfirmed ? "#1B5E3B" : "var(--eruso-navy-700)",
                      boxShadow: justConfirmed
                        ? "0 8px 24px rgba(27, 94, 59, 0.28)"
                        : undefined,
                    }}
                  >
                    {launching ? "입장 준비 중…" : "지금 상차림으로 입장 →"}
                  </button>
                  <p
                    style={{
                      margin: "2px 0 4px",
                      fontSize: 12,
                      color: T.ink400,
                      letterSpacing: "0.01em",
                      lineHeight: 1.5,
                    }}
                  >
                    제사 종료 시 1회 이용권 1장이 사용됩니다
                  </p>
                  <button type="button" onClick={() => navigate("/service-select")} style={ghostBtn}>
                    제사당 예약 화면
                  </button>
                  <button type="button" onClick={() => navigate("/home")} style={ghostBtn}>
                    홈으로
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => navigate(kind === "points" ? "/points" : "/mypage")}
                    style={primaryBtn}
                  >
                    {kind === "points" ? "포인트 확인" : "내 요금제 확인"}
                  </button>
                  <button type="button" onClick={() => navigate("/home")} style={ghostBtn}>
                    홈으로
                  </button>
                </>
              )}
            </div>
          </>
        ) : (
          <>
            <h1 style={{ margin: "0 0 8px", fontSize: 22, color: T.danger }}>결제 확인 실패</h1>
            <p style={{ margin: "0 0 24px", color: T.ink600, lineHeight: 1.6 }}>{message}</p>
            <button
              type="button"
              onClick={() => navigate(showJesaEnter ? "/service-select" : kind === "points" ? "/points" : "/pricing")}
              style={primaryBtn}
            >
              다시 시도
            </button>
          </>
        )}
      </div>
    </main>
  );
}

const primaryBtn = {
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
};

const ghostBtn = {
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
};
