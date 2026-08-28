/**
 * src/screens/PointsScreen.js — v1.0
 *
 * 포인트 지갑 화면 (모바일)
 *
 * 디자인 6요소:
 *   LG    : 잔액 카드 navy 그라디언트
 *   Bokeh : 잔액 카드 보케 오버레이 0.18
 *   Glass : 상품 카드 glassSheet
 *   Gold  : C.gold600 — 잔액 수치, 선택 상태, CTA 바
 *   Cream : 본문 배경 cream50
 *   Typo  : Typography 위계 100%
 *
 * 결제 정책 (apple-iap-policy.md 참조):
 *   iOS     → 결제 불가 모달 (IAP 미구현 안내)
 *   Android → Toss 웹뷰 (expo-web-browser openAuthSessionAsync)
 *
 * 딥링크: eruso://points → AppNavigator linking 등록
 *
 * 오프라인 대응:
 *   잔액 → AsyncStorage 캐시 (마지막 조회값)
 *   충전/사용 → 온라인 필수, NetInfo 체크
 *
 * Hermes inlineRequires 규칙:
 *   - StyleSheet.create() 내 C.xxx OK (CommonJS import 패턴)
 *   - SafeAreaView 금지 → View + StatusBar.currentHeight
 */

import React, { useState, useEffect, useCallback, useRef, useMemo } from "react";
import {
  View, Text, ScrollView, TouchableOpacity,
  StyleSheet, StatusBar, Platform, Modal,
  ActivityIndicator, FlatList,
} from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { Ionicons } from "@expo/vector-icons";
import { useTranslation } from "react-i18next";
import * as WebBrowser from "expo-web-browser";
import AsyncStorage from "@react-native-async-storage/async-storage";
import NetInfo from "@react-native-community/netinfo";

import _Colors from "../theme/colors";
const C = _Colors;
import { Spacing, Typography, Radius, Shadows } from "../theme/tokens";
import client from "../api/client";
import {
  openCheckout,
  parsePaymentReturnUrl,
  confirmPointsPayment,
  openWebPurchase,
} from "../utils/payment";

// ── 상수 ──────────────────────────────────────────────────────────────────
const BALANCE_CACHE_KEY  = "eruso_points_balance_cache";
const PRODUCTS_CACHE_KEY = "eruso_points_products_cache";
const CACHE_TTL          = 5 * 60 * 1000; // 5분

const PAY_METHOD_IDS = ["bank_transfer", "phone", "points"];

const HISTORY_FILTER_IDS = ["all", "charge", "use", "expire"];

// ── 유틸 ──────────────────────────────────────────────────────────────────
function fmtPoints(n) {
  return `${Number(n || 0).toLocaleString("ko-KR")}P`;
}
function fmtPrice(n) {
  return `₩${Number(n || 0).toLocaleString("ko-KR")}`;
}
function fmtDate(s) {
  if (!s) return "";
  const d = new Date(s);
  return `${d.getFullYear()}.${String(d.getMonth()+1).padStart(2,"0")}.${String(d.getDate()).padStart(2,"0")}`;
}

// ── WalletCard 컴포넌트 ────────────────────────────────────────────────────
function WalletCard({ balance, expiringSoon, thisMonth, loading }) {
  const { t } = useTranslation();
  return (
    <LinearGradient
      colors={[C.navy900, C.navy800, C.bgCardAlt]}
      style={[SW.wallet, loading && !thisMonth && SW.walletDim]}
    >
      <View style={SW.bokeh} pointerEvents="none" />

      <View style={SW.walletInner}>
        <Text style={SW.walletLabel}>{t("points.walletLabel")}</Text>
        <Text style={SW.walletBalance}>
          {loading && balance == null ? "—" : fmtPoints(balance)}
        </Text>

        {expiringSoon > 0 && !loading ? (
          <View style={SW.expiryBadge}>
            <Ionicons name="time-outline" size={12} color={C.warning} />
            <Text style={SW.expiryText}>
              {" "}{t("points.expiringSoon", { amount: fmtPoints(expiringSoon) })}
            </Text>
          </View>
        ) : (
          <View style={{ height: 22 }} />
        )}

        <View style={SW.walletDivider} />

        <View style={SW.monthRow}>
          <View style={SW.monthCell}>
            <Text style={SW.monthLabel}>{t("points.monthCharged")}</Text>
            <Text style={SW.monthVal}>
              {loading && !thisMonth ? "—" : fmtPoints(thisMonth?.charged)}
            </Text>
          </View>
          <View style={SW.monthSep} />
          <View style={SW.monthCell}>
            <Text style={SW.monthLabel}>{t("points.monthUsed")}</Text>
            <Text style={SW.monthValUsed}>
              {loading && !thisMonth ? "—" : fmtPoints(thisMonth?.used)}
            </Text>
          </View>
          <View style={SW.monthSep} />
          <View style={SW.monthCell}>
            <Text style={SW.monthLabel}>{t("points.monthExpired")}</Text>
            <Text style={SW.monthValExpired}>
              {loading && !thisMonth ? "—" : fmtPoints(thisMonth?.expired)}
            </Text>
          </View>
        </View>
      </View>
    </LinearGradient>
  );
}

// ── ProductCard 컴포넌트 ───────────────────────────────────────────────────
function ProductCard({ product, selected, onSelect }) {
  const { t } = useTranslation();
  // API 필드 정규화: {code, label, price_krw, unit, quantity, points}
  const pid    = product.code || product.id;
  const pname  = product.label || product.name || product.code;
  const pprice = product.price_krw != null ? product.price_krw : (product.price || 0);
  const ptype  = product.unit || product.product_type || "";
  const isSelected = (selected?.code || selected?.id) === pid;

  return (
    <TouchableOpacity
      style={[SP.productCard, isSelected && SP.productCardSelected]}
      onPress={() => onSelect(isSelected ? null : product)}
      activeOpacity={0.85}
      accessibilityRole="radio"
      accessibilityState={{ selected: isSelected }}
      accessibilityLabel={`${pname} ${fmtPrice(pprice)}`}
    >
      {isSelected && (
        <View style={SP.checkMark}>
          <Ionicons name="checkmark" size={12} color={C.navy900} />
        </View>
      )}
      <Text style={SP.productType}>
        {ptype === "charge"
          ? t("points.typeCharge", { defaultValue: "충전" })
          : ptype === "memorial"
            ? t("points.typeMemorial", { defaultValue: "추모관" })
            : ptype === "family"
              ? t("points.typeFamily", { defaultValue: "가족" })
              : ptype === "photo"
                ? t("points.typePhoto")
                : t("points.typeGuestbook")}
      </Text>
      <Text style={[SP.productName, isSelected && SP.productNameSelected]}>
        {pname}
      </Text>
      <Text style={[SP.productPrice, isSelected && SP.productPriceSelected]}>
        {fmtPrice(pprice)}
      </Text>
    </TouchableOpacity>
  );
}
function HistoryItem({ item }) {
  const { t } = useTranslation();
  const typeMap = {
    charge: { label: t("points.txTypes.charge"), color: C.success, sign: "+" },
    use:    { label: t("points.txTypes.use"), color: C.danger,  sign: "-" },
    expire: { label: t("points.txTypes.expire"), color: C.ink400,  sign: "-" },
  };
  const tx = typeMap[item.tx_type] || { label: item.tx_type, color: C.ink500, sign: "" };

  return (
    <View style={SH.histItem}>
      <View style={[SH.histDot, { backgroundColor: tx.color }]} />
      <View style={SH.histInfo}>
        <Text style={SH.histDesc}>{item.description || tx.label}</Text>
        <Text style={SH.histDate}>{fmtDate(item.created_at)}</Text>
      </View>
      <View style={SH.histAmtWrap}>
        <Text style={[SH.histAmt, { color: tx.color }]}>
          {tx.sign}{fmtPoints(Math.abs(item.amount))}
        </Text>
        <Text style={SH.histBalance}>{t("points.balanceAfter", { amount: fmtPoints(item.balance_after) })}</Text>
      </View>
    </View>
  );
}

// ── 메인 컴포넌트 ─────────────────────────────────────────────────────────
export default function PointsScreen({ navigation }) {
  const { t } = useTranslation();

  const payMethods = useMemo(
    () => PAY_METHOD_IDS.map((id) => ({ id, label: t(`points.payMethods.${id}`) })),
    [t]
  );

  const historyFilters = useMemo(
    () => HISTORY_FILTER_IDS.map((id) => ({ id, label: t(`points.historyFilters.${id}`) })),
    [t]
  );

  // 잔액/구독
  const [walletData,   setWalletData]   = useState(null);
  const [subscription, setSubscription] = useState(null);
  const [walletLoading,setWalletLoading]= useState(true);

  // 상품 목록
  const [products,     setProducts]     = useState([]);
  const [prodLoading,  setProdLoading]  = useState(true);

  // 내역
  const [history,      setHistory]      = useState([]);
  const [histLoading,  setHistLoading]  = useState(false);
  const [histFilter,   setHistFilter]   = useState("all");
  const [histCursor,   setHistCursor]   = useState(null);
  const [histHasMore,  setHistHasMore]  = useState(true);

  // 충전 UI
  const [selectedProduct, setSelectedProduct] = useState(null);
  const [buyQty, setBuyQty] = useState(1);
  const [selectedMethod,  setSelectedMethod]  = useState("bank_transfer");
  const [activeTab,       setActiveTab]       = useState("charge"); // "charge" | "history"

  const selectProduct = useCallback((p) => {
    setSelectedProduct(p);
    setBuyQty(1);
  }, []);

  const unitPrice = selectedProduct
    ? (selectedProduct.price_krw != null ? selectedProduct.price_krw : selectedProduct.price) || 0
    : 0;
  const totalPrice = unitPrice * buyQty;

  // 결제 중
  const [paying,       setPaying]       = useState(false);
  const [iosModal,     setIosModal]     = useState(false);

  // 네트워크
  const [isOnline,     setIsOnline]     = useState(true);

  // 네트워크 감시
  useEffect(() => {
    const unsub = NetInfo.addEventListener(s => setIsOnline(s.isConnected ?? true));
    return unsub;
  }, []);

  // 잔액 로드
  const loadWallet = useCallback(async () => {
    try {
      // 캐시 확인 — 있으면 먼저 표시하고 로딩 스피너/스왑 없이 갱신
      const raw = await AsyncStorage.getItem(BALANCE_CACHE_KEY);
      let hadCache = false;
      if (raw) {
        const { data, ts } = JSON.parse(raw);
        if (Date.now() - ts < CACHE_TTL) {
          setWalletData(data);
          hadCache = true;
          setWalletLoading(false);
          if (!isOnline) return;
        }
      }
      if (!hadCache) setWalletLoading(true);

      const [walRes, subRes] = await Promise.allSettled([
        client.get("/v1/me/points"),
        client.get("/v1/me/subscription"),
      ]);

      if (walRes.status === "fulfilled") {
        const d = walRes.value.data;
        setWalletData(d);
        await AsyncStorage.setItem(BALANCE_CACHE_KEY, JSON.stringify({ data: d, ts: Date.now() }));
      }
      if (subRes.status === "fulfilled") {
        setSubscription(subRes.value.data);
      }
    } catch (e) {
      const raw = await AsyncStorage.getItem(BALANCE_CACHE_KEY).catch(() => null);
      if (raw) setWalletData(JSON.parse(raw).data);
    } finally {
      setWalletLoading(false);
    }
  }, [isOnline]);

  // 상품 로드
  const loadProducts = useCallback(async () => {
    setProdLoading(true);
    try {
      const raw = await AsyncStorage.getItem(PRODUCTS_CACHE_KEY);
      if (raw) {
        const { data, ts } = JSON.parse(raw);
        if (Date.now() - ts < CACHE_TTL) {
          setProducts(data);
          setProdLoading(false);
          if (!isOnline) return;
        }
      }
      const res = await client.get("/v1/points/products");
      const data = res.data?.products || res.data || [];
      setProducts(data);
      await AsyncStorage.setItem(PRODUCTS_CACHE_KEY, JSON.stringify({ data, ts: Date.now() }));
    } catch {
      const raw = await AsyncStorage.getItem(PRODUCTS_CACHE_KEY).catch(() => null);
      if (raw) setProducts(JSON.parse(raw).data || []);
    } finally {
      setProdLoading(false);
    }
  }, [isOnline]);

  // 내역 로드 (커서 페이지네이션)
  const loadHistory = useCallback(async (reset = false) => {
    if (histLoading) return;
    setHistLoading(true);
    try {
      const cursor = reset ? null : histCursor;
      const params = { limit: 20, tx_type: histFilter === "all" ? undefined : histFilter };
      if (cursor) params.cursor = cursor;

      const res = await client.get("/v1/me/points/history", { params });
      const items = res.data?.items || [];
      const nextCursor = res.data?.next_cursor || null;

      setHistory(prev => reset ? items : [...prev, ...items]);
      setHistCursor(nextCursor);
      setHistHasMore(!!nextCursor);
    } catch {
      // 에러 무시 (빈 목록 유지)
    } finally {
      setHistLoading(false);
    }
  }, [histLoading, histCursor, histFilter]);

  useEffect(() => { loadWallet(); }, []);
  useEffect(() => { loadProducts(); }, []);

  // 필터 변경 시 내역 재로드
  useEffect(() => {
    if (activeTab === "history") {
      setHistory([]);
      setHistCursor(null);
      setHistHasMore(true);
      loadHistory(true);
    }
  }, [histFilter, activeTab]);

  // 충전/구매 CTA
  async function handleCharge() {
    if (!selectedProduct) {
      alert(t("points.alertSelectProduct"));
      return;
    }
    if (!isOnline) {
      alert(t("points.alertOnlineRequired"));
      return;
    }

    if (Platform.OS === "ios") {
      setIosModal(true);
      return;
    }

    const unit = selectedProduct.unit || selectedProduct.product_type || "";
    // 포인트 결제: 사진/방명록만 즉시 구매 (CHARGE 불가)
    if (selectedMethod === "points") {
      if (unit === "charge") {
        alert(
          t("points.alertPointsCannotCharge", {
            defaultValue:
              "포인트로는 포인트를 충전할 수 없습니다. 카드·계좌이체 등으로 충전해 주세요.",
          })
        );
        return;
      }
      setPaying(true);
      try {
        const productCode = selectedProduct.code || selectedProduct.id;
        const res = await client.post("/v1/me/points/charge", {
          product_code: String(productCode).toUpperCase(),
          payment_method: "points",
          quantity: buyQty,
        });
        if (res.data?.result === "purchased") {
          await loadWallet();
          setSelectedProduct(null);
          setBuyQty(1);
          alert(
            t("points.alertPurchaseComplete", {
              defaultValue: "구매가 완료되었습니다.",
            })
          );
          return;
        }
        alert(t("points.alertSessionFailed"));
      } catch (e) {
        const detail = e.response?.data?.detail;
        if (e.response?.status === 422 && detail?.code === "POINTS_INSUFFICIENT") {
          alert(detail.message || t("points.alertInsufficientPoints"));
        } else {
          const msg = Array.isArray(detail)
            ? detail.map((d) => d.msg || d).join("\n")
            : (typeof detail === "string" ? detail : detail?.message);
          alert(msg || e.message || t("points.alertPaymentFailed"));
        }
      } finally {
        setPaying(false);
      }
      return;
    }

    setPaying(true);
    try {
      const productCode = selectedProduct.code || selectedProduct.id;
      const res = await client.post("/v1/me/points/charge", {
        product_code:    String(productCode).toUpperCase(),
        payment_method:  selectedMethod || "bank_transfer",
        quantity:        buyQty,
      });
      const session = res.data?.payment_session;
      const orderId = res.data?.order_id || session?.order_id;
      if (!session) {
        alert(t("points.alertSessionFailed"));
        return;
      }
      const result = await openCheckout("points", session, { order_id: orderId });
      if (result.type === "success" && result.url) {
        const parsed = parsePaymentReturnUrl(result.url);
        if (parsed?.fail) {
          alert(t("points.alertPaymentCancelled"));
          return;
        }
        if (parsed?.paymentKey) {
          await confirmPointsPayment(parsed);
          await loadWallet();
          setSelectedProduct(null);
          alert(t("points.alertChargeComplete"));
        }
      }
    } catch (e) {
      const detail = e.response?.data?.detail;
      if (e.response?.status === 422 && detail?.code === "POINTS_INSUFFICIENT") {
        alert(t("points.alertInsufficientPoints"));
      } else {
        const msg = Array.isArray(detail)
          ? detail.map((d) => d.msg || d).join("\n")
          : (typeof detail === "string" ? detail : null);
        alert(msg || e.message || t("points.alertPaymentFailed"));
      }
    } finally {
      setPaying(false);
    }
  }

  // CSV 내보내기 (웹뷰 열기)
  async function handleExportCsv() {
    if (!isOnline) { alert(t("points.alertOnlineOnly")); return; }
    try {
      const res = await client.get("/v1/me/points/history/export", { responseType: "blob" });
      // 파일 저장은 Share API로 처리 (단순 안내)
      alert(t("points.alertCsvEmail"));
    } catch {
      alert(t("points.alertCsvPreparing"));
    }
  }

  const STATUS_H = StatusBar.currentHeight || 0;

  // 사진 / 방명록 상품 분리
  const chargeProducts    = products.filter(p => (p.unit || p.product_type) === "charge");
  const memorialProducts  = products.filter(p => (p.unit || p.product_type) === "memorial");
  const photoProducts     = products.filter(p => (p.unit || p.product_type) === "photo");
  const guestbookProducts = products.filter(p => (p.unit || p.product_type) === "guestbook");
  const familyProducts    = products.filter(p => (p.unit || p.product_type) === "family");

  return (
    <View style={[S.root, { paddingTop: Platform.OS === "android" ? STATUS_H : 0 }]}>
      <StatusBar barStyle="light-content" backgroundColor={C.navy900} />

      {/* 고정 헤더 */}
      <View style={S.header}>
        <TouchableOpacity
          style={S.backBtn}
          onPress={() => navigation.goBack()}
          hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
          accessibilityRole="button"
          accessibilityLabel={t("points.backA11y")}
        >
          <Ionicons name="chevron-back" size={24} color={C.cream50} />
        </TouchableOpacity>
        <Text style={S.headerTitle}>{t("points.title")}</Text>
        <TouchableOpacity
          style={S.refreshBtn}
          onPress={loadWallet}
          hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
          accessibilityRole="button"
          accessibilityLabel={t("points.refreshA11y")}
        >
          <Ionicons name="refresh-outline" size={20} color={C.gold400} />
        </TouchableOpacity>
      </View>

      {/* 오프라인 배너 */}
      {!isOnline && (
        <View style={S.offlineBanner}>
          <Ionicons name="wifi-outline" size={13} color={C.warning} />
          <Text style={S.offlineText}> {t("points.offlineBanner")}</Text>
        </View>
      )}

      <ScrollView style={S.scroll} showsVerticalScrollIndicator={false}>
        {/* 잔액 카드 */}
        <View style={S.walletSection}>
          <WalletCard
            balance={walletData?.balance}
            expiringSoon={walletData?.expiring_soon}
            thisMonth={walletData?.this_month}
            loading={walletLoading}
          />
        </View>

        {/* 요금제 배너 */}
        {subscription && (
          <TouchableOpacity
            style={S.subBanner}
            onPress={() => navigation.navigate("Pricing")}
            activeOpacity={0.88}
            accessibilityRole="button"
            accessibilityLabel={t("points.managePlanA11y")}
          >
            <View>
              <Text style={S.subBannerLabel}>{t("points.currentPlan")}</Text>
              <Text style={S.subBannerName}>{subscription.plan_name || "FREE"}</Text>
            </View>
            <View style={S.subBannerRight}>
              <Text style={S.subBannerCta}>{t("points.upgrade")}</Text>
              <Ionicons name="chevron-forward" size={16} color={C.gold600} />
            </View>
          </TouchableOpacity>
        )}

        {/* 탭 */}
        <View style={S.tabRow}>
          {["charge", "history"].map(tab => (
            <TouchableOpacity
              key={tab}
              style={[S.tabBtn, activeTab === tab && S.tabBtnActive]}
              onPress={() => setActiveTab(tab)}
              accessibilityRole="tab"
              accessibilityState={{ selected: activeTab === tab }}
            >
              <Text style={[S.tabBtnText, activeTab === tab && S.tabBtnTextActive]}>
                {tab === "charge" ? t("points.tabCharge") : t("points.tabHistory")}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        {/* ── 충전 탭 ── */}
        {activeTab === "charge" && (
          <View style={S.tabContent}>
            {prodLoading ? (
              <ActivityIndicator color={C.gold600} style={{ marginTop: 32 }} />
            ) : (
              <>
                {/* 포인트 충전 */}
                {chargeProducts.length > 0 && (
                  <>
                    <Text style={S.prodGroupTitle}>
                      {t("points.chargeSlots", { defaultValue: "포인트 충전" })}
                    </Text>
                    <View style={S.productGrid}>
                      {chargeProducts.map(p => (
                        <ProductCard
                          key={p.code || p.id}
                          product={p}
                          selected={selectedProduct}
                          onSelect={selectProduct}
                        />
                      ))}
                    </View>
                  </>
                )}

                {memorialProducts.length > 0 && (
                  <>
                    <Text style={[S.prodGroupTitle, { marginTop: Spacing.lg }]}>
                      {t("points.memorialSlots", { defaultValue: "추모관 추가" })}
                    </Text>
                    <Text style={{ fontSize: 12, color: C.ink400, marginBottom: 8 }}>
                      {t("points.memorialSlotsHint", {
                        defaultValue: "무료·보존 1 · 공유 5 · 영속 10 · 초과 시 1개당 3,000원",
                      })}
                    </Text>
                    <View style={S.productGrid}>
                      {memorialProducts.map(p => (
                        <ProductCard
                          key={p.code || p.id}
                          product={p}
                          selected={selectedProduct}
                          onSelect={selectProduct}
                        />
                      ))}
                    </View>
                  </>
                )}

                {/* 사진 상품 */}
                <Text style={[S.prodGroupTitle, (chargeProducts.length > 0 || memorialProducts.length > 0) && { marginTop: Spacing.lg }]}>
                  {t("points.photoSlots")}
                </Text>
                <View style={S.productGrid}>
                  {photoProducts.map(p => (
                    <ProductCard
                      key={p.code || p.id}
                      product={p}
                      selected={selectedProduct}
                      onSelect={selectProduct}
                    />
                  ))}
                </View>

                {/* 방명록 상품 */}
                <Text style={[S.prodGroupTitle, { marginTop: Spacing.lg }]}>{t("points.guestbookSlots")}</Text>
                <View style={S.productGrid}>
                  {guestbookProducts.map(p => (
                    <ProductCard
                      key={p.code || p.id}
                      product={p}
                      selected={selectedProduct}
                      onSelect={selectProduct}
                    />
                  ))}
                </View>

                {/* 결제 수단 */}
                {selectedProduct && (
                  <View style={S.methodSection}>
                    <Text style={S.methodTitle}>{t("points.paymentMethod")}</Text>
                    {payMethods.map(m => (
                      <TouchableOpacity
                        key={m.id}
                        style={[S.methodRow, selectedMethod === m.id && S.methodRowSelected]}
                        onPress={() => setSelectedMethod(m.id)}
                        accessibilityRole="radio"
                        accessibilityState={{ selected: selectedMethod === m.id }}
                      >
                        <View style={[S.methodRadio, selectedMethod === m.id && S.methodRadioSelected]}>
                          {selectedMethod === m.id && <View style={S.methodRadioDot} />}
                        </View>
                        <Text style={[S.methodLabel, selectedMethod === m.id && S.methodLabelSelected]}>
                          {m.label}
                        </Text>
                      </TouchableOpacity>
                    ))}
                    {selectedMethod === "points" && (
                      <Text style={{ marginTop: 8, fontSize: 12, color: C.ink500, lineHeight: 18 }}>
                        {t("points.pointsPayHint")}
                      </Text>
                    )}
                  </View>
                )}

                {/* 하단 여백 (sticky CTA 바 공간) */}
                <View style={{ height: selectedProduct ? 100 : 32 }} />
              </>
            )}
          </View>
        )}

        {/* ── 내역 탭 ── */}
        {activeTab === "history" && (
          <View style={S.tabContent}>
            {/* 필터 + CSV */}
            <View style={S.histHeader}>
              <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                <View style={S.filterRow}>
                  {historyFilters.map(f => (
                    <TouchableOpacity
                      key={f.id}
                      style={[S.filterBtn, histFilter === f.id && S.filterBtnActive]}
                      onPress={() => setHistFilter(f.id)}
                    >
                      <Text style={[S.filterText, histFilter === f.id && S.filterTextActive]}>
                        {f.label}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </ScrollView>
              <TouchableOpacity style={S.csvBtn} onPress={handleExportCsv}>
                <Ionicons name="download-outline" size={16} color={C.ink500} />
              </TouchableOpacity>
            </View>

            {/* 내역 목록 */}
            {histLoading && history.length === 0 ? (
              <ActivityIndicator color={C.gold600} style={{ marginTop: 32 }} />
            ) : history.length === 0 ? (
              <View style={S.emptyBox}>
                <Text style={S.emptyText}>{t("points.emptyHistory")}</Text>
              </View>
            ) : (
              <>
                {history.map((item, i) => (
                  <HistoryItem key={item.id || i} item={item} />
                ))}
                {histHasMore && (
                  <TouchableOpacity
                    style={S.loadMoreBtn}
                    onPress={() => loadHistory(false)}
                    disabled={histLoading}
                  >
                    {histLoading
                      ? <ActivityIndicator size="small" color={C.gold600} />
                      : <Text style={S.loadMoreText}>{t("points.loadMore")}</Text>}
                  </TouchableOpacity>
                )}
              </>
            )}
            <View style={{ height: 32 }} />
          </View>
        )}
      </ScrollView>

      {/* 하단 sticky 결제 CTA 바 (충전 탭 + 상품 선택 시) */}
      {activeTab === "charge" && selectedProduct && (
        <View style={S.ctaBar}>
          <View style={S.qtyRow}>
            <TouchableOpacity
              style={[S.qtyBtn, buyQty <= 1 && S.qtyBtnDisabled]}
              onPress={() => setBuyQty((q) => Math.max(1, q - 1))}
              disabled={buyQty <= 1}
              accessibilityRole="button"
              accessibilityLabel="수량 감소"
            >
              <Text style={S.qtyBtnText}>−</Text>
            </TouchableOpacity>
            <Text style={S.qtyValue}>{buyQty}</Text>
            <TouchableOpacity
              style={[S.qtyBtn, buyQty >= 99 && S.qtyBtnDisabled]}
              onPress={() => setBuyQty((q) => Math.min(99, q + 1))}
              disabled={buyQty >= 99}
              accessibilityRole="button"
              accessibilityLabel="수량 증가"
            >
              <Text style={S.qtyBtnText}>＋</Text>
            </TouchableOpacity>
          </View>
          <View style={S.ctaSummary}>
            <Text style={S.ctaSummaryName} numberOfLines={1}>
              {selectedProduct.label || selectedProduct.name}
              {buyQty > 1 ? ` ×${buyQty}` : ""}
            </Text>
            <Text style={S.ctaSummaryPrice}>
              {selectedMethod === "points"
                ? fmtPoints(totalPrice)
                : fmtPrice(totalPrice)}
            </Text>
          </View>
          <TouchableOpacity
            style={[S.ctaBtn, paying && S.ctaBtnDisabled]}
            onPress={handleCharge}
            disabled={paying}
            accessibilityRole="button"
            accessibilityLabel={t("points.payA11y", { name: selectedProduct.label || selectedProduct.name })}
          >
            {paying
              ? <ActivityIndicator size="small" color={C.navy900} />
              : (
                <Text style={S.ctaBtnText}>
                  {selectedMethod === "points"
                    ? t("points.payWithPointsBtn", { defaultValue: "포인트로 구매" })
                    : t("points.payBtn")}
                </Text>
              )
            }
          </TouchableOpacity>
        </View>
      )}

      {/* iOS IAP 안내 모달 — URL 노출 없이 사용자 친화 안내 */}
      <Modal
        visible={iosModal}
        transparent
        animationType="fade"
        onRequestClose={() => setIosModal(false)}
      >
        <View style={S.modalOverlay}>
          <View style={S.modalCard}>
            <View style={S.modalAccent} />
            <View style={S.modalIconWrap}>
              <Ionicons name="wallet-outline" size={26} color={C.gold600} />
            </View>
            <Text style={S.modalTitle}>{t("points.modalTitle")}</Text>
            <Text style={S.modalBody}>{t("points.modalBody")}</Text>
            <View style={S.modalHint}>
              <Ionicons name="shield-checkmark-outline" size={16} color={C.navy700} />
              <Text style={S.modalHintText}>{t("points.modalHint")}</Text>
            </View>
            <TouchableOpacity
              style={S.modalBtn}
              onPress={async () => {
                setIosModal(false);
                try { await openWebPurchase("points"); } catch {}
              }}
              accessibilityRole="button"
              accessibilityLabel={t("points.modalOpenSafari")}
            >
              <Text style={S.modalBtnText}>{t("points.modalOpenSafari")}</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={S.modalBtnGhost}
              onPress={() => setIosModal(false)}
              accessibilityRole="button"
              accessibilityLabel={t("points.modalClose")}
            >
              <Text style={S.modalBtnGhostText}>{t("points.modalClose")}</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>
  );
}

// ── WalletCard 스타일 ─────────────────────────────────────────────────────
const SW = StyleSheet.create({
  wallet: {
    borderRadius: Radius.xl,
    overflow: "hidden",
    ...Shadows.glass,
  },
  walletDim: {
    opacity: 0.72,
  },
  walletSkeleton: {
    borderRadius: Radius.xl,
    backgroundColor: C.navy800,
    height: 160,
    justifyContent: "center",
    alignItems: "center",
  },
  bokeh: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(199,166,91,0.18)",
  },
  walletInner: {
    padding: Spacing.xl,
  },
  walletLabel: {
    ...Typography.overline,
    color: C.navy300,
    marginBottom: Spacing.xs,
  },
  walletBalance: {
    ...Typography.h1,
    color: C.gold400,
    marginBottom: Spacing.sm,
  },
  expiryBadge: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "rgba(251,188,4,0.15)",
    alignSelf: "flex-start",
    paddingHorizontal: Spacing.sm,
    paddingVertical: 2,
    borderRadius: Radius.sm,
    marginBottom: Spacing.sm,
  },
  expiryText: {
    ...Typography.caption,
    color: C.warning,
  },
  walletDivider: {
    height: 1,
    backgroundColor: "rgba(199,166,91,0.20)",
    marginVertical: Spacing.md,
  },
  monthRow: {
    flexDirection: "row",
    justifyContent: "space-around",
  },
  monthCell: {
    flex: 1,
    alignItems: "center",
  },
  monthSep: {
    width: 1,
    backgroundColor: "rgba(199,166,91,0.20)",
  },
  monthLabel: {
    ...Typography.caption,
    color: C.navy300,
    marginBottom: 2,
  },
  monthVal: {
    ...Typography.h4,
    color: C.cream50,
  },
  monthValUsed: {
    ...Typography.h4,
    color: C.danger,
  },
  monthValExpired: {
    ...Typography.h4,
    color: C.ink400,
  },
});

// ── ProductCard 스타일 ────────────────────────────────────────────────────
const SP = StyleSheet.create({
  productCard: {
    width: "48%",
    backgroundColor: C.glassSheet,
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: "rgba(31,53,86,0.10)",
    padding: Spacing.md,
    ...Shadows.xs,
  },
  productCardSelected: {
    borderWidth: 2,
    borderColor: C.gold600,
    backgroundColor: "rgba(199,166,91,0.08)",
    ...Shadows.gold,
  },
  checkMark: {
    position: "absolute",
    top: 8,
    right: 8,
    width: 20,
    height: 20,
    borderRadius: 2,
    backgroundColor: C.gold600,
    justifyContent: "center",
    alignItems: "center",
  },
  productType: {
    ...Typography.overline,
    color: C.gold600,
    marginBottom: 2,
  },
  productName: {
    ...Typography.bodySm,
    color: C.ink900,
    fontWeight: "600",
    marginBottom: Spacing.xs,
  },
  productNameSelected: {
    color: C.gold700,
  },
  productPrice: {
    ...Typography.h4,
    color: C.ink700,
  },
  productPriceSelected: {
    color: C.gold600,
  },
});

// ── HistoryItem 스타일 ────────────────────────────────────────────────────
const SH = StyleSheet.create({
  histItem: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: Spacing.md,
    paddingHorizontal: Spacing.lg,
    borderBottomWidth: 1,
    borderColor: "rgba(31,53,86,0.06)",
  },
  histDot: {
    width: 8,
    height: 8,
    borderRadius: 2,
    marginRight: Spacing.md,
  },
  histInfo: {
    flex: 1,
  },
  histDesc: {
    ...Typography.bodySm,
    color: C.ink900,
    fontWeight: "500",
  },
  histDate: {
    ...Typography.caption,
    color: C.ink400,
    marginTop: 2,
  },
  histAmtWrap: {
    alignItems: "flex-end",
  },
  histAmt: {
    ...Typography.h4,
  },
  histBalance: {
    ...Typography.caption,
    color: C.ink400,
    marginTop: 2,
  },
});

// ── 메인 스타일 ───────────────────────────────────────────────────────────
const S = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: C.cream50,
  },

  // 헤더
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: C.navy900,
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md,
  },
  headerTitle: {
    ...Typography.h4,
    color: C.cream50,
  },
  backBtn: {
    width: 36,
    height: 36,
    justifyContent: "center",
    alignItems: "center",
  },
  refreshBtn: {
    width: 36,
    height: 36,
    justifyContent: "center",
    alignItems: "center",
  },

  // 오프라인 배너
  offlineBanner: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "rgba(251,188,4,0.12)",
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.sm,
  },
  offlineText: {
    ...Typography.caption,
    color: C.warning,
  },

  scroll: {
    flex: 1,
  },

  // 잔액 카드
  walletSection: {
    padding: Spacing.lg,
  },

  // 요금제 배너
  subBanner: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginHorizontal: Spacing.lg,
    marginBottom: Spacing.md,
    backgroundColor: C.glassSheet,
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: "rgba(31,53,86,0.10)",
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md,
    ...Shadows.xs,
  },
  subBannerLabel: {
    ...Typography.caption,
    color: C.ink500,
  },
  subBannerName: {
    ...Typography.h4,
    color: C.ink900,
  },
  subBannerRight: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  subBannerCta: {
    ...Typography.btn,
    color: C.gold600,
  },

  // 탭 바
  tabRow: {
    flexDirection: "row",
    marginHorizontal: Spacing.lg,
    marginBottom: Spacing.lg,
    backgroundColor: C.cream100,
    borderRadius: Radius.lg,
    padding: 4,
  },
  tabBtn: {
    flex: 1,
    paddingVertical: Spacing.md,
    borderRadius: Radius.md,
    alignItems: "center",
  },
  tabBtnActive: {
    backgroundColor: C.navy900,
    ...Shadows.sm,
  },
  tabBtnText: {
    ...Typography.btn,
    color: C.ink500,
  },
  tabBtnTextActive: {
    color: C.cream50,
  },

  // 탭 컨텐츠
  tabContent: {
    paddingHorizontal: Spacing.lg,
  },

  // 상품 그룹
  prodGroupTitle: {
    ...Typography.h4,
    color: C.ink900,
    marginBottom: Spacing.sm,
  },
  productGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: Spacing.sm,
  },

  // 결제 수단
  methodSection: {
    marginTop: Spacing.xl,
    backgroundColor: C.glassSheet,
    borderRadius: Radius.xl,
    borderWidth: 1,
    borderColor: "rgba(31,53,86,0.10)",
    padding: Spacing.lg,
    ...Shadows.xs,
  },
  methodTitle: {
    ...Typography.h4,
    color: C.ink900,
    marginBottom: Spacing.md,
  },
  methodRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: Spacing.sm,
    borderBottomWidth: 1,
    borderColor: "rgba(31,53,86,0.06)",
  },
  methodRowSelected: {
    borderColor: "rgba(199,166,91,0.20)",
  },
  methodRadio: {
    width: 18,
    height: 18,
    borderRadius: 2,
    borderWidth: 2,
    borderColor: C.ink300,
    marginRight: Spacing.md,
    justifyContent: "center",
    alignItems: "center",
  },
  methodRadioSelected: {
    borderColor: C.gold600,
  },
  methodRadioDot: {
    width: 8,
    height: 8,
    borderRadius: 2,
    backgroundColor: C.gold600,
  },
  methodLabel: {
    ...Typography.body,
    color: C.ink700,
  },
  methodLabelSelected: {
    color: C.gold700,
    fontWeight: "600",
  },

  // 내역 헤더
  histHeader: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: Spacing.md,
    gap: Spacing.sm,
  },
  filterRow: {
    flexDirection: "row",
    gap: Spacing.sm,
  },
  filterBtn: {
    paddingHorizontal: Spacing.md,
    paddingVertical: 6,
    borderRadius: Radius.sm,
    backgroundColor: C.cream100,
    borderWidth: 1,
    borderColor: "rgba(31,53,86,0.10)",
  },
  filterBtnActive: {
    backgroundColor: C.navy900,
    borderColor: C.navy900,
  },
  filterText: {
    ...Typography.bodySm,
    color: C.ink600,
  },
  filterTextActive: {
    color: C.cream50,
    fontWeight: "600",
  },
  csvBtn: {
    width: 36,
    height: 36,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: C.cream100,
    borderRadius: Radius.sm,
    borderWidth: 1,
    borderColor: "rgba(31,53,86,0.10)",
  },

  // 빈 내역
  emptyBox: {
    paddingVertical: 48,
    alignItems: "center",
  },
  emptyText: {
    ...Typography.body,
    color: C.ink400,
  },

  // 더 보기
  loadMoreBtn: {
    height: 44,
    justifyContent: "center",
    alignItems: "center",
    marginTop: Spacing.md,
    borderWidth: 1,
    borderColor: "rgba(31,53,86,0.10)",
    borderRadius: Radius.lg,
  },
  loadMoreText: {
    ...Typography.btn,
    color: C.ink600,
  },

  // sticky CTA 바
  ctaBar: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md,
    paddingBottom: Platform.OS === "android"
      ? Spacing.lg
      : Spacing.xl,  // iOS 홈 인디케이터 여백
    backgroundColor: C.navy900,
    borderTopWidth: 1,
    borderColor: C.glassBorder,
    gap: Spacing.sm,
  },
  qtyRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  qtyBtn: {
    width: 36,
    height: 36,
    borderRadius: Radius.md,
    backgroundColor: "rgba(255,255,255,0.12)",
    alignItems: "center",
    justifyContent: "center",
  },
  qtyBtnDisabled: {
    opacity: 0.35,
  },
  qtyBtnText: {
    color: C.gold400,
    fontSize: 20,
    fontWeight: "700",
    lineHeight: 22,
  },
  qtyValue: {
    minWidth: 28,
    textAlign: "center",
    color: "#fff",
    fontSize: 16,
    fontWeight: "700",
  },
  ctaSummary: {
    flex: 1,
  },
  ctaSummaryName: {
    ...Typography.caption,
    color: C.navy300,
  },
  ctaSummaryPrice: {
    ...Typography.h4,
    color: C.gold400,
  },
  ctaBtn: {
    paddingHorizontal: Spacing.xxl,
    height: 52,
    backgroundColor: C.gold600,
    borderRadius: Radius.button,
    justifyContent: "center",
    alignItems: "center",
    ...Shadows.gold,
  },
  ctaBtnDisabled: {
    backgroundColor: C.gold300,
  },
  ctaBtnText: {
    ...Typography.btn,
    color: C.navy900,
    fontWeight: "700",
  },

  // 모달
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(11,30,61,0.58)",
    justifyContent: "center",
    alignItems: "center",
    padding: Spacing.xl,
  },
  modalCard: {
    width: "100%",
    maxWidth: 360,
    backgroundColor: C.cream50,
    borderRadius: Radius.xl,
    paddingTop: Spacing.xl,
    paddingHorizontal: Spacing.xl,
    paddingBottom: Spacing.lg,
    overflow: "hidden",
    ...Shadows.xl,
  },
  modalAccent: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    height: 4,
    backgroundColor: C.gold600,
  },
  modalIconWrap: {
    width: 56,
    height: 56,
    borderRadius: 2,
    backgroundColor: "rgba(199,166,91,0.14)",
    borderWidth: 1,
    borderColor: "rgba(199,166,91,0.35)",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: Spacing.md,
  },
  modalTitle: {
    ...Typography.h3,
    color: C.navy900,
    marginBottom: Spacing.sm,
  },
  modalBody: {
    ...Typography.body,
    color: C.ink700,
    lineHeight: 24,
    marginBottom: Spacing.md,
  },
  modalHint: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "rgba(31,53,86,0.06)",
    borderRadius: Radius.md,
    paddingVertical: 10,
    paddingHorizontal: 12,
    marginBottom: Spacing.xl,
  },
  modalHintText: {
    ...Typography.caption,
    color: C.navy700,
    flex: 1,
    marginLeft: 8,
    lineHeight: 18,
  },
  modalBtn: {
    height: 50,
    backgroundColor: C.gold600,
    borderRadius: Radius.lg,
    justifyContent: "center",
    alignItems: "center",
  },
  modalBtnText: {
    ...Typography.btn,
    color: C.navy900,
    fontWeight: "700",
  },
  modalBtnGhost: {
    height: 44,
    marginTop: 4,
    justifyContent: "center",
    alignItems: "center",
  },
  modalBtnGhostText: {
    ...Typography.btn,
    color: C.ink500,
    fontWeight: "600",
  },
});
