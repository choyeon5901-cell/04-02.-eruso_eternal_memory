/**
 * PointsPage.js — 포인트 지갑 & 충전 & 내역 화면
 * 경로: /points
 *
 * 섹션:
 *   1. 상단 요약 카드 (잔액 + 이번달 3분할 + 30일내 만료)
 *   2. 우측 현재 요금제 + upsell 배너 (grid 레이아웃)
 *   3. 탭: 충전 / 사용 내역
 *   4. 충전 탭: 상품 선택 + sticky 결제 카드 + 결제 수단
 *   5. 내역 탭: 필터 + 커서 페이지네이션 + CSV 다운로드
 */
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { useNavigate, Navigate } from "react-router-dom";
import API from "../api";
import { getCurrentUser } from "../auth";
import { formatSubscriptionUsagePeriod } from "../data/planCatalog";
import UserSiteChrome from "../components/UserSiteChrome";
import useFixedDockAboveFooter from "../hooks/useFixedDockAboveFooter";
import { ALL_METHODS, isPointsMethod } from "./payment/paymentMethods";
import "../theme.css";

const T = {
  cream:    "var(--eruso-cream-50)",
  navy900:  "var(--eruso-navy-900)",
  navy700:  "var(--eruso-navy-700)",
  navy100:  "var(--eruso-navy-100)",
  gold600:  "var(--eruso-gold-600)",
  gold700:  "var(--eruso-gold-700)",
  gold400:  "var(--eruso-gold-400)",
  gold100:  "var(--eruso-gold-100)",
  ink900:   "var(--eruso-ink-900)",
  ink700:   "var(--eruso-ink-700)",
  ink600:   "var(--eruso-ink-600)",
  ink500:   "var(--eruso-ink-500)",
  ink400:   "var(--eruso-ink-400)",
  ink200:   "var(--eruso-ink-200)",
  ink100:   "var(--eruso-ink-100)",
  danger:   "var(--eruso-danger)",
  success:  "var(--eruso-success)",
  font:     "var(--eruso-font-sans)",
  rSm:      "var(--eruso-r-sm)",
  rMd:      "var(--eruso-r-md)",
  rLg:      "var(--eruso-r-lg)",
  rXl:      "var(--eruso-r-xl)",
  rFull:    "var(--eruso-r-full)",
  shadowSm: "var(--eruso-shadow-sm)",
  shadowMd: "var(--eruso-shadow-md)",
  shadowLg: "var(--eruso-shadow-lg)",
  shadowGold: "var(--eruso-shadow-gold)",
};

/* 상품 정의 — PRD 2026-08-07 / pricing.py 동기화 (최소 충전 1,000원) */
const CHARGE_PRODUCTS = [
  { code: "CHARGE_1000",  unit: "charge", quantity: 1000,  price: 1000,  label: "1,000P 충전" },
  { code: "CHARGE_3000",  unit: "charge", quantity: 3000,  price: 3000,  label: "3,000P 충전" },
  { code: "CHARGE_5000",  unit: "charge", quantity: 5000,  price: 5000,  label: "5,000P 충전" },
  { code: "CHARGE_10000", unit: "charge", quantity: 10000, price: 10000, label: "10,000P 충전" },
];
const PHOTO_PRODUCTS = [
  { code: "PHOTO_5",   unit: "photo",  quantity: 5,   price: 1000,  label: "사진 5장" },
  { code: "PHOTO_10",  unit: "photo",  quantity: 10,  price: 1800,  label: "사진 10장" },
  { code: "PHOTO_50",  unit: "photo",  quantity: 50,  price: 7500,  label: "사진 50장" },
  { code: "PHOTO_100", unit: "photo",  quantity: 100, price: 12000, label: "사진 100장" },
];
const GUEST_PRODUCTS = [
  { code: "GUEST_50",    unit: "guestbook", quantity: 50,    price: 1000,  label: "방명록 50건" },
  { code: "GUEST_100",   unit: "guestbook", quantity: 100,   price: 1800,  label: "방명록 100건" },
  { code: "GUEST_1000",  unit: "guestbook", quantity: 1000,  price: 5000,  label: "방명록 1,000건" },
  { code: "GUEST_10000", unit: "guestbook", quantity: 10000, price: 15000, label: "방명록 10,000건" },
];
const FAMILY_PRODUCTS = [
  { code: "FAMILY_1", unit: "family", quantity: 1, price: 10000, label: "가족 좌석 1명 (요금제별)" },
];
const ROOM_PRODUCTS = [
  { code: "ROOM_1", unit: "memorial", quantity: 1, price: 2000, label: "추모관 1개 (요금제별)" },
];
/** 결제수단 — paymentMethods.js / backend PG_PROVIDERS 동기 */
const PG_METHODS = ALL_METHODS;
const TX_TYPE_LABELS = { charge: "충전", use: "사용", expire: "만료", refund: "환불", admin_grant: "관리자 지급", admin_deduct: "관리자 차감" };
const TX_TYPE_COLORS = { charge: T.success, use: T.danger, expire: T.ink400, refund: T.gold700, admin_grant: T.success, admin_deduct: T.danger };

function Skeleton({ w = "100%", h = 20, r = "var(--eruso-r-sm)", className = "" }) {
  return <div aria-hidden="true" className={`eruso-skeleton ${className}`.trim()} style={{ width: w, height: h, borderRadius: r }} />;
}

const WALLET_CARD_MIN_HEIGHT = 200;

/* ─── 상단 요약 카드 (로딩 시에도 동일 구조 — 형광/깜빡임 방지) ─── */
function WalletSummaryCard({ data, loading }) {
  const cardStyle = {
    background: `linear-gradient(160deg, var(--eruso-navy-900) 0%, var(--eruso-navy-700) 100%)`,
    borderRadius: T.rXl,
    padding: "24px 18px",
    boxShadow: T.shadowLg,
    minHeight: WALLET_CARD_MIN_HEIGHT,
    boxSizing: "border-box",
    color: "rgba(245,241,232,0.92)",
    transition: "opacity 0.2s ease",
    opacity: loading && !data ? 0.72 : 1,
    width: "100%",
    maxWidth: "100%",
    overflow: "hidden",
    textAlign: "center",
  };

  const { balance = 0, expiring_soon = 0, this_month = {} } = data || {};
  const charged = this_month.charged || 0;
  const used = this_month.used || 0;
  const expired = this_month.expired || 0;

  return (
    <div role="region" aria-label="포인트 잔액 요약" aria-busy={loading || undefined} style={cardStyle}>
      <div style={{ fontSize: 11, fontWeight: 600, letterSpacing: "0.12em", color: T.gold400, marginBottom: 8 }}>
        보유 포인트
      </div>
      <div style={{ fontSize: "clamp(36px, 10vw, 52px)", fontWeight: 700, letterSpacing: "-0.026em", lineHeight: 1, color: "rgba(245,241,232,0.96)" }}>
        {loading && !data ? "—" : balance.toLocaleString()}
        <span style={{ fontSize: "0.42em", fontWeight: 500, marginLeft: 6, color: T.gold400 }}>P</span>
      </div>

      {expiring_soon > 0 && !loading ? (
        <div style={{ marginTop: 10, fontSize: 12, color: "rgba(245,241,232,0.65)" }}>
          30일 내 만료 {expiring_soon.toLocaleString()}P
        </div>
      ) : (
        <div style={{ marginTop: 10, height: 16 }} aria-hidden />
      )}

      <div
        className="wallet-stats"
        style={{
          marginTop: 20,
          display: "grid",
          gridTemplateColumns: "repeat(3, minmax(0, 1fr))",
          gap: 8,
          width: "100%",
        }}
      >
        {[
          ["충전", charged, T.gold400],
          ["사용", used, "rgba(245,241,232,0.70)"],
          ["만료", expired, "rgba(245,241,232,0.45)"],
        ].map(([label, val, color]) => (
          <div
            key={label}
            style={{
              minWidth: 0,
              textAlign: "center",
              padding: "12px 6px",
              background: "rgba(255,255,255,0.07)",
              borderRadius: T.rMd,
              border: "1px solid rgba(255,255,255,0.10)",
              boxSizing: "border-box",
            }}
          >
            <div
              style={{
                fontSize: "clamp(14px, 4.2vw, 18px)",
                fontWeight: 700,
                color,
                letterSpacing: "-0.018em",
                whiteSpace: "nowrap",
                overflow: "hidden",
                textOverflow: "ellipsis",
              }}
            >
              {loading && !data ? "—" : `${Number(val).toLocaleString()}P`}
            </div>
            <div
              style={{
                fontSize: 11,
                color: "rgba(245,241,232,0.50)",
                marginTop: 4,
                whiteSpace: "nowrap",
              }}
            >
              {label}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

/* ─── 요금제 배너 ─── */
function SubscriptionBanner({ sub, loading, onUpgrade }) {
  const planName = sub?.plan_name || "무료";
  const isExpiring = sub?.is_expiring_soon;
  const usagePeriod = formatSubscriptionUsagePeriod(sub);
  const isFree = String(sub?.plan_code || "").toUpperCase() === "FREE";
  return (
    <div
      aria-busy={loading || undefined}
      style={{
        width: "100%",
        boxSizing: "border-box",
        borderRadius: T.rLg,
        background: "var(--eruso-bg-elev)",
        border: `1px solid ${T.ink200}`,
        boxShadow: T.shadowMd,
        overflow: "hidden",
        minHeight: 168,
        opacity: loading && !sub ? 0.75 : 1,
        transition: "opacity 0.2s ease",
      }}
    >
      <div style={{ padding: "20px 22px", borderBottom: `1px solid ${T.ink200}`, textAlign: "center" }}>
        <div style={{ fontSize: 11, fontWeight: 600, letterSpacing: "0.08em", color: T.gold700, marginBottom: 6 }}>현재 요금제</div>
        <div style={{ fontSize: 18, fontWeight: 700, color: T.navy900, letterSpacing: "-0.012em" }}>
          {loading && !sub ? "—" : planName}
        </div>
        {usagePeriod ? (
          <div style={{ marginTop: 8 }}>
            <div style={{ fontSize: 11, fontWeight: 600, color: T.ink500, marginBottom: 2 }}>
              {isFree ? "무료체험 · 사용기한" : usagePeriod.label}
            </div>
            <div style={{ fontSize: 14, fontWeight: 700, color: isExpiring && !isFree ? T.danger : T.navy700 }}>
              {usagePeriod.priceLabel} · {usagePeriod.untilLabel}
              {isExpiring && !isFree && " · 곧 만료"}
            </div>
            {usagePeriod.note && (
              <div style={{ marginTop: 6, fontSize: 12, color: T.ink500, lineHeight: 1.55 }}>
                {usagePeriod.note}
              </div>
            )}
          </div>
        ) : sub?.expires_at && !isFree ? (
          <div style={{ fontSize: 13, color: isExpiring ? T.danger : T.ink500, marginTop: 4 }}>
            {sub.expires_at.slice(0, 10)}까지
            {isExpiring && " · 곧 만료"}
          </div>
        ) : null}
      </div>
      <div style={{ padding: "18px 22px", textAlign: "center" }}>
        <p style={{ margin: "0 0 14px", fontSize: 13, color: T.ink600, lineHeight: 1.65 }}>
          상위 요금제로 공간을 늘려 보세요.
        </p>
        <div style={{ display: "flex", justifyContent: "center" }}>
          <button
            type="button"
            aria-label="요금제 업그레이드 페이지로 이동"
            onClick={onUpgrade}
            style={{
              width: "100%",
              maxWidth: "none",
              height: 42,
              padding: 0,
              background: T.navy700,
              color: "#fff",
              border: "none",
              borderRadius: T.rSm,
              fontSize: 14,
              fontWeight: 600,
              cursor: "pointer",
              fontFamily: T.font,
            }}
          >
            요금제 비교
          </button>
        </div>
      </div>
    </div>
  );
}

/* ─── 상품 선택 카드 ─── */
function ProductCard({ product, selected, onSelect }) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      aria-label={`${product.label} — ${product.price.toLocaleString()}원`}
      onClick={() => onSelect(product)}
      style={{
        width: "100%",
        textAlign: "center",
        padding: "14px 12px",
        borderRadius: T.rMd,
        border: selected ? `2px solid var(--eruso-navy-700)` : `1px solid ${T.ink200}`,
        background: selected ? "rgba(48,77,115,0.06)" : "var(--eruso-bg-elev)",
        cursor: "pointer",
        fontFamily: T.font,
        boxSizing: "border-box",
        minWidth: 0,
      }}
    >
      <div style={{ fontSize: 14, fontWeight: 700, color: T.navy900, marginBottom: 4 }}>{product.label}</div>
      <div style={{ fontSize: 13, color: T.ink500 }}>{product.price.toLocaleString()}원</div>
    </button>
  );
}

/* ─── 거래 내역 행 ─── */
function TxRow({ tx }) {
  const typeLabel = TX_TYPE_LABELS[tx.type] || tx.type;
  const color = TX_TYPE_COLORS[tx.type] || T.ink600;
  const sign = tx.amount > 0 ? "+" : "";
  return (
    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "14px 0", borderBottom: `1px solid ${T.ink200}` }}>
      <div style={{ display: "flex", alignItems: "center", gap: 12, flex: 1, minWidth: 0 }}>
        <div style={{ width: 36, height: 36, borderRadius: "50%", background: tx.amount > 0 ? "rgba(107,155,122,0.12)" : "rgba(194,84,80,0.10)", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
          <svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16" fill="none">
            {tx.amount > 0
              ? <path d="M8 12V4M4 8l4-4 4 4" stroke={T.success} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
              : <path d="M8 4v8M4 8l4 4 4-4" stroke={T.danger} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
            }
          </svg>
        </div>
        <div>
          <div style={{ fontSize: 14, fontWeight: 500, color: T.ink900, fontFamily: T.font }}>{tx.memo || typeLabel}</div>
          <div style={{ fontSize: 12, color: T.ink400, marginTop: 2, fontFamily: T.font }}>{tx.created_at?.slice(0, 16).replace("T", " ")} · 잔액 {tx.balance_after.toLocaleString()}P</div>
        </div>
      </div>
      <div style={{ fontSize: 16, fontWeight: 700, color, flexShrink: 0, fontFamily: T.font }}>
        {sign}{tx.amount.toLocaleString()}P
      </div>
    </div>
  );
}

/* ─── CSV 내보내기 ─── */
function exportCSV(transactions) {
  const header = "날짜,유형,금액(P),잔액(P),메모";
  const rows = transactions.map(tx =>
    [tx.created_at?.slice(0, 19), TX_TYPE_LABELS[tx.type] || tx.type, tx.amount, tx.balance_after, `"${(tx.memo || "").replace(/"/g, "'")}"` ].join(",")
  );
  const csv = [header, ...rows].join("\n");
  const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = `eruso_points_${new Date().toISOString().slice(0,10)}.csv`;
  a.click(); URL.revokeObjectURL(url);
}

/* ─── 메인 페이지 ─── */
export default function PointsPage() {
  const navigate = useNavigate();
  const user = getCurrentUser();

  const [walletData, setWalletData] = useState(null);
  const [walletLoading, setWalletLoading] = useState(true);
  const [sub, setSub] = useState(null);
  const [activeTab, setActiveTab] = useState("charge");
  const [selectedProduct, setSelectedProduct] = useState(null);
  const [buyQty, setBuyQty] = useState(1);
  const [selectedPG, setSelectedPG] = useState("bank_transfer");
  const [charging, setCharging] = useState(false);
  const [chargeError, setChargeError] = useState("");
  const [txFilter, setTxFilter] = useState("all");
  const [transactions, setTransactions] = useState([]);
  const [txLoading, setTxLoading] = useState(false);
  const [nextCursor, setNextCursor] = useState(null);
  const [txError, setTxError] = useState("");
  const walletLoadedRef = useRef(false);
  const sidebarRef = useRef(null);
  const [dockBox, setDockBox] = useState({ left: null, width: 320 });
  const [dockBaseBottom, setDockBaseBottom] = useState(24);
  const dockBottom = useFixedDockAboveFooter({
    enabled: activeTab === "charge",
    baseBottom: dockBaseBottom,
    gapPx: 20,
  });

  useLayoutEffect(() => {
    if (typeof window !== "undefined") {
      window.scrollTo({ top: 0, left: 0, behavior: "auto" });
    }
  }, []);

  useLayoutEffect(() => {
    if (typeof window === "undefined") return undefined;
    const mq = window.matchMedia("(max-width: 768px)");
    const syncBase = () => setDockBaseBottom(mq.matches ? 0 : 24);
    syncBase();
    mq.addEventListener?.("change", syncBase);
    return () => mq.removeEventListener?.("change", syncBase);
  }, []);

  useLayoutEffect(() => {
    if (activeTab !== "charge") return undefined;
    const el = sidebarRef.current;
    if (!el || typeof window === "undefined") return undefined;

    const sync = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0) {
        setDockBox({ left: Math.round(rect.left), width: Math.round(rect.width) });
      }
    };
    sync();
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(sync) : null;
    ro?.observe(el);
    window.addEventListener("resize", sync);
    window.addEventListener("scroll", sync, { passive: true });
    return () => {
      ro?.disconnect();
      window.removeEventListener("resize", sync);
      window.removeEventListener("scroll", sync);
    };
  }, [activeTab, walletLoading]);

  const fetchWallet = useCallback(async () => {
    if (!user) return;
    try {
      if (!walletLoadedRef.current) setWalletLoading(true);
      const [walletRes, subRes] = await Promise.all([
        API.get("/v1/me/points"),
        API.get("/v1/me/subscription"),
      ]);
      setWalletData(walletRes.data);
      setSub(subRes.data);
      walletLoadedRef.current = true;
    } catch { /* 묵음 처리 */ } finally {
      setWalletLoading(false);
    }
  }, [user]);

  useEffect(() => {
    if (!user) return;
    fetchWallet();
  }, [user, fetchWallet]);

  const fetchTransactions = useCallback(async (cursor = null, reset = false) => {
    try {
      setTxLoading(true);
      setTxError("");
      const params = { limit: 20 };
      if (txFilter !== "all") params.tx_type = txFilter;
      if (cursor) params.cursor = cursor;
      const res = await API.get("/v1/me/points/history", { params });
      const items = res.data.items || [];
      setTransactions(prev => reset ? items : [...prev, ...items]);
      setNextCursor(res.data.next_cursor || null);
    } catch {
      setTxError("내역을 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.");
    } finally {
      setTxLoading(false);
    }
  }, [txFilter]);

  useEffect(() => {
    if (activeTab === "history") { fetchTransactions(null, true); }
  }, [activeTab, txFilter, fetchTransactions]);

  const selectProduct = useCallback((p) => {
    setSelectedProduct(p);
    setBuyQty(1);
    setChargeError("");
    // 포인트 충전(CHARGE)에는 포인트 결제 불가 → 계좌이체로 되돌림
    if (p?.unit === "charge") {
      setSelectedPG((prev) => (prev === "points" ? "bank_transfer" : prev));
    }
  }, []);

  const totalPrice = selectedProduct ? selectedProduct.price * buyQty : 0;

  /* ── 충전/구매 처리 ── */
  const handleCharge = useCallback(async () => {
    if (!selectedProduct) {
      setChargeError("상품을 선택해 주세요.");
      return;
    }
    setChargeError("");

    // 포인트 결제: 사진/방명록 팩만 즉시 구매 (CHARGE 충전은 불가)
    if (selectedPG === "points") {
      if (selectedProduct.unit === "charge") {
        setChargeError("포인트로는 포인트를 충전할 수 없습니다. 카드·계좌이체 등으로 충전해 주세요.");
        return;
      }
      try {
        setCharging(true);
        const res = await API.post("/v1/me/points/charge", {
          product_code: selectedProduct.code,
          payment_method: "points",
          quantity: buyQty,
        });
        const data = res.data || {};
        if (data.result === "purchased") {
          await fetchWallet();
          setSelectedProduct(null);
          setBuyQty(1);
          alert(
            `${selectedProduct.label}${buyQty > 1 ? ` ×${buyQty}` : ""} 구매가 완료되었습니다.` +
            (data.balance != null ? `\n잔액 ${Number(data.balance).toLocaleString()}P` : "")
          );
          return;
        }
        setChargeError("결제를 완료하지 못했습니다. 잠시 후 다시 시도해 주세요.");
      } catch (e) {
        const detail = e.response?.data?.detail;
        if (e.response?.status === 422 && detail?.code === "POINTS_INSUFFICIENT") {
          setChargeError(
            detail.message
            || `포인트가 부족합니다. 필요 ${Number(detail.required || 0).toLocaleString()}P / 잔액 ${Number(detail.balance || 0).toLocaleString()}P`
          );
        } else {
          const msg = Array.isArray(detail)
            ? detail.map((d) => d.msg || d).join("\n")
            : (typeof detail === "string" ? detail : detail?.message);
          setChargeError(msg || "결제에 실패했습니다.");
        }
      } finally {
        setCharging(false);
      }
      return;
    }

    navigate("/payment/points", {
      state: {
        kind: "points",
        product: selectedProduct,
        quantity: buyQty,
        paymentMethod: selectedPG || "bank_transfer",
      },
    });
  }, [selectedProduct, selectedPG, buyQty, navigate, fetchWallet]);

  /* ── 탭 버튼 스타일 ── */
  const tabStyle = (active) => ({
    flex: 1,
    maxWidth: 160,
    height: 44,
    padding: 0,
    border: "none",
    borderBottom: active ? `2px solid ${T.navy700}` : "2px solid transparent",
    background: "none",
    cursor: "pointer",
    fontFamily: T.font,
    fontSize: 15,
    fontWeight: active ? 700 : 500,
    color: active ? T.navy700 : T.ink500,
  });

  const renderCheckoutCard = () => (
    <div
      className="points-checkout-card"
      aria-live="polite"
      style={{
        width: "100%",
        boxSizing: "border-box",
        borderRadius: T.rLg,
        background: "var(--eruso-bg-elev)",
        border: `1px solid ${T.ink200}`,
        boxShadow: T.shadowLg,
        overflow: "hidden",
      }}
    >
      <div style={{ padding: "16px 18px", background: T.navy900, color: "rgba(245,241,232,0.90)", textAlign: "center" }}>
        <div style={{ fontSize: 11, fontWeight: 600, letterSpacing: "0.08em", color: T.gold400, marginBottom: 6 }}>결제 요약</div>
        {selectedProduct ? (
          <>
            <div style={{ fontSize: 14, fontWeight: 600, marginBottom: 4 }}>
              {selectedProduct.label}{buyQty > 1 ? ` ×${buyQty}` : ""}
            </div>
            <div style={{ fontSize: 24, fontWeight: 700, letterSpacing: "-0.020em", color: T.gold400 }}>
              {totalPrice.toLocaleString()}
              <span style={{ fontSize: 13, fontWeight: 500, marginLeft: 4, opacity: 0.85 }}>
                {selectedProduct.unit === "charge" || selectedPG !== "points" ? "원" : "P"}
              </span>
            </div>
          </>
        ) : (
          <div style={{ fontSize: 13, color: "rgba(245,241,232,0.50)", paddingTop: 2 }}>상품을 선택해 주세요</div>
        )}
      </div>
      <div style={{ padding: "14px 18px", textAlign: "center" }}>
        <div style={{ fontSize: 13, color: T.ink600, marginBottom: 4 }}>
          결제 수단 <strong style={{ color: T.navy700 }}>{PG_METHODS.find((m) => m.code === selectedPG)?.label}</strong>
        </div>
        {selectedProduct && selectedProduct.unit !== "charge" && (
          <div style={{ fontSize: 12, color: T.ink500, marginBottom: 8 }}>
            지급 {selectedProduct.unit === "photo" ? `사진 ${selectedProduct.quantity * buyQty}장` : selectedProduct.label}
          </div>
        )}
        {chargeError && (
          <div role="alert" style={{ padding: "8px 12px", background: "rgba(194,84,80,0.08)", border: "1px solid rgba(194,84,80,0.25)", borderRadius: T.rSm, fontSize: 12, color: T.danger, marginBottom: 10, lineHeight: 1.45 }}>
            {chargeError}
          </div>
        )}
        <button
          type="button"
          className="points-primary-btn"
          disabled={!selectedProduct || charging}
          aria-label={
            selectedProduct
              ? selectedPG === "points"
                ? `${selectedProduct.label} ×${buyQty} 포인트로 구매`
                : `${selectedProduct.label} ×${buyQty} ${totalPrice.toLocaleString()}원 결제하기`
              : "상품을 선택해 주세요"
          }
          onClick={handleCharge}
          style={{
            width: "100%",
            maxWidth: "none",
            height: 48,
            background: selectedProduct ? T.navy700 : T.ink400,
            color: "#fff",
            cursor: (selectedProduct && !charging) ? "pointer" : "not-allowed",
            boxShadow: selectedProduct ? T.shadowMd : "none",
            border: "none",
            borderRadius: 2,
            fontSize: 15,
            fontWeight: 700,
            fontFamily: T.font,
          }}
        >
          {charging
            ? "처리 중…"
            : !selectedProduct
              ? "상품 선택"
              : selectedPG === "points"
                ? selectedProduct.unit === "charge"
                  ? "충전은 다른 결제 선택"
                  : `${totalPrice.toLocaleString()}P 구매`
                : `${totalPrice.toLocaleString()}원 결제`}
        </button>
        <p style={{ margin: "10px 0 0", fontSize: 11, color: T.ink400, lineHeight: 1.5 }}>
          즉시 지급 · 유효 1년
        </p>
      </div>
    </div>
  );

  if (!user) {
    return <Navigate to="/login" state={{ from: "/points" }} replace />;
  }

  return (
    <UserSiteChrome
      activeKey="points"
      className="points-page"
      heroEyebrow="POINTS"
      heroTitle="포인트 관리"
      heroSubtitle={
        <>
          충전·사용 내역·요금제 연동
          {/* p 태그의 기본 여백을 제거하고 위쪽 간격만 8px로 지정 */}
          <p style={{ margin: 0, marginTop: '0px', fontSize: '10px' }}>
            ※ 포인트 충전 소진 기한은 결제한 시점부터 1년 이내이며, 미사용한 포인트는 소멸됩니다.
          </p>
        </>
      }
    >
    <div style={{ fontFamily: T.font, background: T.cream, minHeight: "calc(100vh - 56px)" }}>
      <style>{`
        .points-page {
          overflow-x: clip;
          scroll-behavior: auto;
          box-sizing: border-box;
        }
        .points-page *, .points-page *::before, .points-page *::after { box-sizing: border-box; }
        .points-page .eruso-skeleton {
          animation: none !important;
          background: var(--eruso-ink-100) !important;
        }
        .points-shell {
          max-width: 1100px;
          margin: 0 auto;
          padding: 28px 16px 48px;
          width: 100%;
        }
        .points-header {
          margin-bottom: 24px;
          text-align: center;
        }
        .points-tabs {
          display: flex;
          justify-content: center;
          align-items: stretch;
          gap: 0;
          border-bottom: 1px solid var(--eruso-ink-200, #e2e8f0);
          width: 100%;
        }
        .points-section-title {
          margin: 0 0 6px;
          font-size: 16px;
          font-weight: 700;
          color: var(--eruso-navy-900);
          text-align: center;
        }
        .points-section-desc {
          margin: 0 0 14px;
          font-size: 13px;
          color: var(--eruso-ink-500, #64748b);
          line-height: 1.5;
          text-align: center;
        }
        .points-btn-row {
          display: flex;
          justify-content: center;
          align-items: center;
          width: 100%;
        }
        .points-primary-btn {
          width: 100%;
          max-width: 320px;
          height: 48px;
          border: none;
          border-radius: 2px;
          font-size: 15px;
          font-weight: 700;
          font-family: inherit;
        }
        .points-pg-row {
          display: flex;
          flex-wrap: wrap;
          gap: 8px;
          justify-content: center;
        }
        .points-pg-row button {
          flex: 1 1 calc(50% - 8px);
          max-width: calc(50% - 4px);
          text-align: center;
        }
        @media (min-width: 640px) {
          .points-pg-row button {
            flex: 0 1 auto;
            max-width: none;
          }
        }
        .points-sidebar {
          width: 100%;
          max-width: 320px;
          margin-left: auto;
          margin-right: auto;
          display: flex;
          flex-direction: column;
          align-items: stretch;
          gap: 16px;
          box-sizing: border-box;
        }
        .points-checkout-card {
          width: 100%;
          box-sizing: border-box;
        }
        .points-checkout-dock {
          position: fixed;
          z-index: 45;
          box-sizing: border-box;
          transition: bottom 0.15s ease-out;
        }
        @media (max-width: 768px) {
          .points-layout { grid-template-columns: 1fr !important; }
          .product-grid  { grid-template-columns: 1fr 1fr !important; }
          .points-shell.points-shell--charge { padding-bottom: 220px; }
          .points-dock-hint,
          .points-charge-error-inline { display: none; }
          .points-sidebar-checkout { display: none !important; }
          .points-checkout-dock {
            left: 0 !important;
            right: 0 !important;
            bottom: 0;
            width: 100% !important;
            padding: 12px 16px calc(12px + env(safe-area-inset-bottom, 0px));
            background: linear-gradient(180deg, rgba(247,241,230,0.92) 0%, rgba(255,255,255,0.98) 40%);
            border-top: 1px solid var(--eruso-ink-200, #e2e8f0);
            box-shadow: 0 -8px 28px rgba(31,53,86,0.14);
            display: flex;
            justify-content: center;
            align-items: stretch;
          }
          .points-checkout-dock .points-checkout-card {
            width: 100%;
            max-width: 320px;
            margin: 0 auto;
          }
        }
        @media (min-width: 769px) {
          .points-shell { padding: 40px 32px 64px; }
          .points-shell.points-shell--charge { padding-bottom: 48px; }
          .points-sidebar {
            position: sticky;
            top: 80px;
            align-self: start;
          }
          .points-sidebar-checkout { display: none !important; }
          .points-checkout-dock {
            /* bottom 은 useFixedDockAboveFooter 인라인으로 제어 (기본 24) */
            display: block;
          }
        }
      `}</style>

      <div className={`points-shell${activeTab === "charge" ? " points-shell--charge" : ""}`} style={{ paddingTop: 8 }}>
        <div className="points-layout" style={{ display: "grid", gridTemplateColumns: "1fr 320px", gap: 28, alignItems: "start" }}>
          <div style={{ display: "flex", flexDirection: "column", gap: 24, minWidth: 0 }}>
            <div style={{ display: "flex", justifyContent: "flex-end" }}>
              <button
                type="button"
                aria-label="요금제 페이지로 이동"
                onClick={() => navigate("/pricing")}
                style={{
                  height: 36,
                  padding: "0 14px",
                  background: "#fff",
                  border: `1px solid ${T.ink200}`,
                  borderRadius: T.rSm,
                  fontSize: 13,
                  color: T.navy700,
                  cursor: "pointer",
                  fontFamily: T.font,
                  fontWeight: 700,
                }}
              >
                요금제
              </button>
            </div>
            <WalletSummaryCard data={walletData} loading={walletLoading} />

            <div>
              <div className="points-tabs" role="tablist" aria-label="포인트 탭">
                <button type="button" role="tab" aria-selected={activeTab === "charge"} onClick={() => setActiveTab("charge")} style={tabStyle(activeTab === "charge")}>충전</button>
                <button type="button" role="tab" aria-selected={activeTab === "history"} onClick={() => setActiveTab("history")} style={tabStyle(activeTab === "history")}>사용 내역</button>
              </div>

              {activeTab === "charge" && (
                <div role="tabpanel" aria-label="충전 탭" style={{ paddingTop: 24 }}>
                  <div style={{ marginBottom: 28 }}>
                    <h3 className="points-section-title">포인트 충전</h3>
                    <p className="points-section-desc">1P = 1원 · 전 요금제 이용</p>
                    <div role="radiogroup" aria-label="포인트 충전 상품" className="product-grid" style={{ display: "grid", gridTemplateColumns: "repeat(2, 1fr)", gap: 10 }}>
                      {CHARGE_PRODUCTS.map(p => (
                        <ProductCard key={p.code} product={p} selected={selectedProduct?.code === p.code} onSelect={selectProduct} />
                      ))}
                    </div>
                  </div>

                  <div style={{ marginBottom: 28 }}>
                    <h3 className="points-section-title">추모관 추가</h3>
                    <p className="points-section-desc">무료·보존 1 · 공유 3 · 영속 5 · 초과 시 보존 4,000원 · 공유 2,000원 · 영속 500원</p>
                    <div role="radiogroup" aria-label="추모관 추가 상품" className="product-grid" style={{ display: "grid", gridTemplateColumns: "repeat(2, 1fr)", gap: 10 }}>
                      {ROOM_PRODUCTS.map(p => (
                        <ProductCard key={p.code} product={p} selected={selectedProduct?.code === p.code} onSelect={selectProduct} />
                      ))}
                    </div>
                  </div>

                  <div style={{ marginBottom: 28 }}>
                    <h3 className="points-section-title">사진 추가</h3>
                    <div role="radiogroup" aria-label="사진 상품 선택" className="product-grid" style={{ display: "grid", gridTemplateColumns: "repeat(2, 1fr)", gap: 10 }}>
                      {PHOTO_PRODUCTS.map(p => (
                        <ProductCard key={p.code} product={p} selected={selectedProduct?.code === p.code} onSelect={selectProduct} />
                      ))}
                    </div>
                  </div>

                  <div style={{ marginBottom: 28 }}>
                    <h3 className="points-section-title">방명록 확장</h3>
                    <div role="radiogroup" aria-label="방명록 상품 선택" className="product-grid" style={{ display: "grid", gridTemplateColumns: "repeat(2, 1fr)", gap: 10 }}>
                      {GUEST_PRODUCTS.map(p => (
                        <ProductCard key={p.code} product={p} selected={selectedProduct?.code === p.code} onSelect={selectProduct} />
                      ))}
                    </div>
                  </div>

                  <div style={{ marginBottom: 28 }}>
                    <h3 className="points-section-title">가족 좌석</h3>
                    <p className="points-section-desc">보존 15,000원 · 공유·영속 10,000원 /명 (무료 체험은 유료 추가 없음)</p>
                    <div role="radiogroup" aria-label="가족 좌석 상품" className="product-grid" style={{ display: "grid", gridTemplateColumns: "repeat(2, 1fr)", gap: 10 }}>
                      {FAMILY_PRODUCTS.map(p => (
                        <ProductCard key={p.code} product={p} selected={selectedProduct?.code === p.code} onSelect={selectProduct} />
                      ))}
                    </div>
                  </div>

                  {selectedProduct && (
                    <div style={{ marginBottom: 28, textAlign: "center" }}>
                      <h3 className="points-section-title">수량</h3>
                      <p className="points-section-desc">− / ＋ 로 증감 · 최대 99</p>
                      <div
                        role="group"
                        aria-label="구매 수량"
                        style={{
                          display: "inline-flex",
                          alignItems: "center",
                          justifyContent: "center",
                          gap: 0,
                          border: `1px solid ${T.ink200}`,
                          borderRadius: T.rMd,
                          overflow: "hidden",
                          background: "var(--eruso-bg-elev)",
                        }}
                      >
                        <button
                          type="button"
                          aria-label="수량 감소"
                          disabled={buyQty <= 1}
                          onClick={() => setBuyQty((q) => Math.max(1, q - 1))}
                          style={{
                            width: 48,
                            height: 44,
                            border: "none",
                            borderRight: `1px solid ${T.ink200}`,
                            background: buyQty <= 1 ? "rgba(0,0,0,0.03)" : "transparent",
                            color: buyQty <= 1 ? T.ink400 : T.navy700,
                            fontSize: 22,
                            fontWeight: 700,
                            cursor: buyQty <= 1 ? "not-allowed" : "pointer",
                            fontFamily: T.font,
                          }}
                        >
                          −
                        </button>
                        <div
                          aria-live="polite"
                          style={{
                            minWidth: 72,
                            height: 44,
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center",
                            fontSize: 18,
                            fontWeight: 700,
                            color: T.navy900,
                            fontFamily: T.font,
                          }}
                        >
                          {buyQty}
                        </div>
                        <button
                          type="button"
                          aria-label="수량 증가"
                          disabled={buyQty >= 99}
                          onClick={() => setBuyQty((q) => Math.min(99, q + 1))}
                          style={{
                            width: 48,
                            height: 44,
                            border: "none",
                            borderLeft: `1px solid ${T.ink200}`,
                            background: buyQty >= 99 ? "rgba(0,0,0,0.03)" : "transparent",
                            color: buyQty >= 99 ? T.ink400 : T.navy700,
                            fontSize: 22,
                            fontWeight: 700,
                            cursor: buyQty >= 99 ? "not-allowed" : "pointer",
                            fontFamily: T.font,
                          }}
                        >
                          ＋
                        </button>
                      </div>
                      <p style={{ margin: "12px 0 0", fontSize: 14, fontWeight: 600, color: T.navy900 }}>
                        합계 {totalPrice.toLocaleString()}
                        {selectedProduct.unit === "charge" || selectedPG !== "points" ? "원" : "P"}
                        {buyQty > 1 ? ` · ${selectedProduct.label} ×${buyQty}` : ""}
                      </p>
                    </div>
                  )}

                  <div style={{ marginBottom: 24 }}>
                    <h3 className="points-section-title">결제 수단</h3>
                    <div role="radiogroup" aria-label="결제 수단 선택" className="points-pg-row">
                      {(
                        selectedProduct?.unit === "charge"
                          ? PG_METHODS.filter((m) => !isPointsMethod(m.code))
                          : selectedProduct?.unit === "photo"
                            || selectedProduct?.unit === "guestbook"
                            || selectedProduct?.unit === "jesa"
                            || selectedProduct?.unit === "family"
                            || selectedProduct?.unit === "memorial"
                          ? PG_METHODS
                          : PG_METHODS.filter((m) => !isPointsMethod(m.code))
                      ).map((m) => (
                        <button
                          key={m.code}
                          type="button"
                          role="radio"
                          aria-checked={selectedPG === m.code}
                          onClick={() => setSelectedPG(m.code)}
                          style={{
                            minHeight: 40,
                            padding: "8px 14px",
                            border: selectedPG === m.code ? `2px solid ${T.navy700}` : `1px solid ${T.ink200}`,
                            borderRadius: T.rSm,
                            background: selectedPG === m.code ? "rgba(48,77,115,0.06)" : "var(--eruso-bg-elev)",
                            color: selectedPG === m.code ? T.navy700 : T.ink600,
                            fontFamily: T.font,
                            fontSize: 13,
                            fontWeight: selectedPG === m.code ? 700 : 500,
                            cursor: "pointer",
                            lineHeight: 1.3,
                            wordBreak: "keep-all",
                          }}
                        >
                          {m.label}
                        </button>
                      ))}
                    </div>
                    {selectedPG === "points" && (
                      <p className="points-section-desc" style={{ marginTop: 10 }}>
                        사진·방명록·가족·추모관 팩은 포인트로 구매 · 충전은 카드/이체 등
                      </p>
                    )}
                    {(selectedPG === "bank_transfer" || selectedPG === "virtual_account") && (
                      <p className="points-section-desc" style={{ marginTop: 10 }}>
                        입금 확인 후 활성화됩니다.
                      </p>
                    )}
                  </div>

                  {chargeError && (
                    <div role="alert" className="points-charge-error-inline" style={{ padding: "10px 16px", background: "rgba(194,84,80,0.08)", border: `1px solid rgba(194,84,80,0.25)`, borderRadius: T.rSm, fontSize: 13, color: T.danger, marginBottom: 16, textAlign: "center" }}>
                      {chargeError}
                    </div>
                  )}

                  <p className="points-dock-hint" style={{ marginTop: 0, fontSize: 12, color: T.ink400, textAlign: "center", lineHeight: 1.6 }}>
                    선택·수량·결제 수단은 위에서 설정하고, 우측 하단에서 결제하실 수 있습니다. 
                  </p>
                </div>
              )}

              {activeTab === "history" && (
                <div role="tabpanel" aria-label="사용 내역 탭" style={{ paddingTop: 24 }}>
                  <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 12, marginBottom: 20 }}>
                    <div role="group" aria-label="내역 유형 필터" style={{ display: "flex", gap: 8, flexWrap: "wrap", justifyContent: "center" }}>
                      {[["all", "전체"], ["charge", "충전"], ["use", "사용"], ["expire", "만료"]].map(([code, label]) => (
                        <button
                          key={code}
                          type="button"
                          aria-pressed={txFilter === code}
                          onClick={() => setTxFilter(code)}
                          style={{ height: 34, padding: "0 14px", border: txFilter === code ? `1px solid ${T.navy700}` : `1px solid ${T.ink200}`, borderRadius: T.rFull, background: txFilter === code ? "rgba(48,77,115,0.08)" : "none", color: txFilter === code ? T.navy700 : T.ink500, fontSize: 13, fontWeight: txFilter === code ? 700 : 500, cursor: "pointer", fontFamily: T.font }}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                    <button
                      type="button"
                      aria-label="내역을 CSV 파일로 다운로드"
                      onClick={() => exportCSV(transactions)}
                      disabled={transactions.length === 0}
                      style={{ height: 36, padding: "0 16px", border: `1px solid ${T.ink200}`, borderRadius: T.rSm, background: "none", fontSize: 13, color: T.ink600, cursor: "pointer", fontFamily: T.font, display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 6 }}
                    >
                      CSV
                    </button>
                  </div>

                  {txLoading && transactions.length === 0 ? (
                    <div style={{ display: "flex", flexDirection: "column", gap: 16, paddingTop: 8 }}>
                      {[0,1,2,3].map(i => <Skeleton key={i} h={56} />)}
                    </div>
                  ) : txError ? (
                    <div role="alert" style={{ padding: 24, textAlign: "center", color: T.danger, fontSize: 14 }}>{txError}</div>
                  ) : transactions.length === 0 ? (
                    <div style={{ padding: "48px 24px", textAlign: "center", color: T.ink400, fontSize: 14, background: T.cream, borderRadius: T.rLg, border: `1px dashed ${T.ink200}` }}>
                      내역 없음
                    </div>
                  ) : (
                    <>
                      <div>
                        {transactions.map(tx => <TxRow key={tx.id} tx={tx} />)}
                      </div>
                      {nextCursor && (
                        <div className="points-btn-row" style={{ marginTop: 24 }}>
                          <button
                            type="button"
                            disabled={txLoading}
                            onClick={() => fetchTransactions(nextCursor)}
                            style={{ height: 40, padding: "0 28px", border: `1px solid ${T.ink200}`, borderRadius: T.rFull, background: "none", fontSize: 14, color: T.navy700, cursor: "pointer", fontFamily: T.font, fontWeight: 600 }}
                          >
                            {txLoading ? "불러오는 중..." : "더 보기"}
                          </button>
                        </div>
                      )}
                    </>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* 우측 사이드바 — 요금제 (결제 요약은 하단 fixed 도크) */}
          <aside ref={sidebarRef} className="points-sidebar" aria-label="요금제">
            <SubscriptionBanner sub={sub} loading={walletLoading} onUpgrade={() => navigate("/pricing")} />
          </aside>
        </div>
      </div>

      {/* 결제 요약 — 화면 하단 고정 (데스크톱: 우측열 정렬 / 모바일: 전체폭) */}
      {activeTab === "charge" && (
        <aside
          className="points-checkout-dock"
          aria-label="결제 요약 및 결제"
          style={
            dockBox.left != null
              ? { left: dockBox.left, width: dockBox.width, bottom: dockBottom }
              : { left: "auto", right: 32, width: 320, bottom: dockBottom }
          }
        >
          {renderCheckoutCard()}
        </aside>
      )}
    </div>
    </UserSiteChrome>
  );
}
