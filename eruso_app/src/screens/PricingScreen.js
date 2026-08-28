/**
 * src/screens/PricingScreen.js — v1.0
 *
 * 요금제 선택 화면 (모바일)
 *
 * 디자인 6요소:
 *   LG    : navy 3-stop 헤더 그라디언트
 *   Bokeh : 헤더 보케 오버레이 0.18
 *   Glass : 플랜 카드 glassSheet
 *   Gold  : C.gold600 액센트, SHARE 카드 테두리·배지, ETERNAL CTA
 *   Cream : 본문 배경 cream50
 *   Typo  : Typography 위계 100%
 *
 * 결제 정책 (apple-iap-policy.md 참조):
 *   iOS     → IAP 미구현 안내 모달 (웹에서 구매 유도 텍스트만, 링크 버튼 없음)
 *   Android → Toss Payments 웹뷰 (expo-web-browser openAuthSessionAsync)
 *
 * 딥링크: eruso://pricing → AppNavigator linking 등록
 *
 * Hermes inlineRequires 규칙:
 *   - StyleSheet.create() 내 C.xxx 참조 OK (CommonJS import 패턴 사용)
 *   - SafeAreaView 사용 금지 → View + StatusBar.currentHeight
 */

import React, { useState, useEffect, useRef, useCallback, useMemo } from "react";
import {
  View, Text, ScrollView, TouchableOpacity,
  StyleSheet, StatusBar, Platform, Modal,
  ActivityIndicator, Animated,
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
  toPlanCode,
  openCheckout,
  parsePaymentReturnUrl,
  confirmSubscriptionPayment,
  openWebPurchase,
} from "../utils/payment";
import {
  PLAN_ORDER,
  PLAN_FEATURE_KEYS,
  PLAN_META_KEYS,
  DEFAULT_PRICES,
  DEFAULT_CYCLES,
  normalizePlanId,
} from "../data/planCatalog";

// ── 상수 ──────────────────────────────────────────────────────────────────
const CACHE_KEY   = "eruso_pricing_plans_cache";
const CACHE_TTL   = 10 * 60 * 1000; // 10분

// 비교표 항목
const COMPARE_ROW_KEYS = [
  { group: "memorial", labelKey: "space_count",      key: "space_count"     },
  { group: "media",    labelKey: "photo_limit",      key: "photo_limit"     },
  { group: "media",    labelKey: "guestbook_limit",  key: "guestbook_limit" },
  { group: "ops",      labelKey: "auto_backup",      key: "auto_backup"     },
  { group: "ops",      labelKey: "anniversary_noti", key: "anniversary_noti"},
  { group: "ops",      labelKey: "family_collab",    key: "family_collab"   },
  { group: "emotion",  labelKey: "bg_theme",         key: "bg_theme"        },
  { group: "emotion",  labelKey: "ai_content",         key: "ai_content"      },
  { group: "emotion",  labelKey: "ai_video",           key: "ai_video"        },
  { group: "benefits", labelKey: "priority_support", key: "priority_support"},
  { group: "benefits", labelKey: "data_download",      key: "data_download"   },
  { group: "benefits", labelKey: "family_seats",     key: "family_seats"    },
  { group: "benefits", labelKey: "family_extend",    key: "family_extend"   },
];

// 소비성 포인트 상품 (서버 GET /v1/points/products)
const POINT_PRODUCT_IDS = [
  { id: "charge_1000",   type: "charge",    quantity: 1000,  price: 1000  },
  { id: "charge_3000",   type: "charge",    quantity: 3000,  price: 3000  },
  { id: "charge_5000",   type: "charge",    quantity: 5000,  price: 5000  },
  { id: "charge_10000",  type: "charge",    quantity: 10000, price: 10000 },
  { id: "room_1",        type: "memorial",  quantity: 1,     price: 3000  },
  { id: "photo_5",       type: "photo",     quantity: 5,     price: 1000  },
  { id: "photo_10",      type: "photo",     quantity: 10,    price: 1800  },
  { id: "photo_50",      type: "photo",     quantity: 50,    price: 7500  },
  { id: "photo_100",     type: "photo",     quantity: 100,   price: 12000 },
  { id: "guestbook_50",  type: "guestbook", quantity: 50,    price: 1000  },
  { id: "guestbook_100", type: "guestbook", quantity: 100,   price: 1800  },
  { id: "guestbook_1k",  type: "guestbook", quantity: 1000,  price: 5000  },
  { id: "guestbook_10k", type: "guestbook", quantity: 10000, price: 15000 },
];

const COMPARE_BOOL_KEYS = ["auto_backup", "anniversary_noti", "family_collab", "bg_theme", "ai_content", "ai_video", "priority_support", "data_download"];

function buildDefaultCompare(t) {
  const v = (plan, field) => t(`pricing.compareValues.${plan}.${field}`);
  const bools = (vals) => Object.fromEntries(COMPARE_BOOL_KEYS.map((k, i) => [k, vals[i]]));
  return {
    free:     {
      space_count: v("free", "space_count"),
      photo_limit: v("free", "photo_limit"),
      guestbook_limit: v("free", "guestbook_limit"),
      family_seats: v("free", "family_seats"),
      family_extend: v("free", "family_extend"),
      // auto_backup·family_collab(공동 운영)=미지원 / 나머지 체험기간 한정(체크)
      ...bools([false, true, false, true, true, true, true, true]),
    },
    preserve: {
      space_count: v("preserve", "space_count"),
      photo_limit: v("preserve", "photo_limit"),
      guestbook_limit: v("preserve", "guestbook_limit"),
      family_seats: v("preserve", "family_seats"),
      family_extend: v("preserve", "family_extend"),
      ...bools([true, false, false, true, false, false, false, false]),
    },
    share: {
      space_count: v("share", "space_count"),
      photo_limit: v("share", "photo_limit"),
      guestbook_limit: v("share", "guestbook_limit"),
      family_seats: v("share", "family_seats"),
      family_extend: v("share", "family_extend"),
      ...bools([true, true, true, true, true, true, false, false]),
    },
    eternal: {
      space_count: v("eternal", "space_count"),
      photo_limit: v("eternal", "photo_limit"),
      guestbook_limit: v("eternal", "guestbook_limit"),
      family_seats: v("eternal", "family_seats"),
      family_extend: v("eternal", "family_extend"),
      ...bools([true, true, true, true, true, true, true, true]),
    },
  };
}

function buildDefaultFeatures(t) {
  return Object.fromEntries(
    Object.entries(PLAN_FEATURE_KEYS).map(([planId, keys]) => [
      planId,
      keys.map((key) => ({ ok: true, text: t(`pricing.features.${planId}.${key}`) })),
    ])
  );
}

// ── 유틸 ──────────────────────────────────────────────────────────────────
function fmtPrice(p, t) {
  if (!p || p === 0) return t("pricing.priceFree");
  return `₩${Number(p).toLocaleString("ko-KR")}`;
}

// ── PlanCard 컴포넌트 ─────────────────────────────────────────────────────
function PlanCard({ plan, meta, selected, onSelect, onCta }) {
  const { t } = useTranslation();
  const scaleAnim = useRef(new Animated.Value(meta.highlight ? 1.02 : 1)).current;

  const handlePress = () => {
    Animated.sequence([
      Animated.timing(scaleAnim, { toValue: 0.97, duration: 80, useNativeDriver: true }),
      Animated.spring(scaleAnim,  { toValue: meta.highlight ? 1.02 : 1, useNativeDriver: true }),
    ]).start();
    onSelect(plan.id);
  };

  const isSelected = selected === plan.id;
  const priceLabel = plan.price_label || t(`pricing.priceLabels.${plan.id}`);

  const cardStyle = [
    S.planCard,
    meta.highlight && S.planCardHighlight,
    meta.darkCard   && S.planCardDark,
    isSelected      && S.planCardSelected,
  ];

  return (
    <Animated.View style={[{ transform: [{ scale: scaleAnim }] }]}>
      <TouchableOpacity
        activeOpacity={0.88}
        onPress={handlePress}
        accessibilityRole="button"
        accessibilityLabel={t("pricing.planSelectA11y", { name: plan.name })}
        accessibilityState={{ selected: isSelected }}
      >
        <View style={cardStyle}>
          {/* 배지 (무료/유료) */}
          {meta.badge && (
            <View style={[
              S.badgeCenter,
              meta.isFreeBadge ? S.badgeFree : S.badgePaid,
              meta.darkCard && !meta.isFreeBadge && S.badgeDark,
            ]}>
              <Text style={[
                S.badgeText,
                meta.isFreeBadge && S.badgeTextFree,
              ]}>{meta.badge}</Text>
            </View>
          )}

          {/* 플랜명 */}
          <Text style={[S.planName, S.planNameCenter, meta.darkCard && S.textOnDark]}>
            {plan.name}
          </Text>

          {/* 기능 목록 */}
          <View style={S.featureList}>
            {(plan.features || []).map((f, i) => (
              <View key={i} style={S.featureRow}>
                <Ionicons
                  name="checkmark-circle"
                  size={16}
                  color={meta.darkCard ? C.gold600 : C.success}
                  style={{ marginRight: 8 }}
                />
                <Text style={[S.featureText, meta.darkCard && S.textOnDark]}>
                  {f.text}
                </Text>
              </View>
            ))}
          </View>

          {/* 가격 */}
          <Text style={[
            S.priceLabel,
            meta.highlight && S.priceHighlight,
            meta.darkCard && S.textOnDark,
          ]}>
            {priceLabel}
          </Text>

          {/* CTA */}
          <TouchableOpacity
            style={[
              S.ctaBtn,
              meta.highlight  && S.ctaBtnGold,
              meta.darkCard   && S.ctaBtnGoldOnDark,
              plan.cta_disabled && S.ctaBtnDisabled,
            ]}
            onPress={() => !plan.cta_disabled && onCta(plan)}
            disabled={!!plan.cta_disabled}
            accessibilityRole="button"
            accessibilityLabel={plan.cta || t("pricing.selectBtn")}
          >
            <Text style={[
              S.ctaBtnText,
              (meta.highlight || meta.darkCard) && S.ctaBtnTextDark,
              plan.cta_disabled && S.ctaBtnTextDisabled,
            ]}>
              {plan.cta || t("pricing.selectBtn")}
            </Text>
          </TouchableOpacity>
        </View>
      </TouchableOpacity>
    </Animated.View>
  );
}

// ── CompareAccordion 컴포넌트 ─────────────────────────────────────────────
function CompareAccordion({ plans }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const anim = useRef(new Animated.Value(0)).current;

  const compareRows = useMemo(
    () => COMPARE_ROW_KEYS.map((r) => ({
      group: r.group,
      groupLabel: t(`pricing.compareGroups.${r.group}`),
      label: t(`pricing.compareRows.${r.labelKey}`),
      key: r.key,
    })),
    [t]
  );

  const toggle = () => {
    const toVal = open ? 0 : 1;
    Animated.timing(anim, { toValue: toVal, duration: 240, useNativeDriver: false }).start();
    setOpen(!open);
  };

  const groups = [...new Set(compareRows.map(r => r.group))];

  return (
    <View style={S.compareWrap}>
      <TouchableOpacity style={S.compareToggle} onPress={toggle} activeOpacity={0.8}>
        <Text style={S.compareToggleText}>{t("pricing.compareToggle")}</Text>
        <Ionicons name={open ? "chevron-up" : "chevron-down"} size={16} color={C.gold600} />
      </TouchableOpacity>

      {open && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={S.compareScroll}>
          <View>
            {/* 헤더 */}
            <View style={[S.compareRow, S.compareHeader]}>
              <View style={S.compareLabel}><Text style={S.compareLabelText}>{t("pricing.compareFeature")}</Text></View>
              {plans.map(p => (
                <View key={p.id} style={S.compareCell}>
                  <Text style={S.compareHeaderText}>{p.name}</Text>
                </View>
              ))}
            </View>

            {/* 그룹별 행 */}
            {groups.map(group => {
              const rows = compareRows.filter(r => r.group === group);
              const groupLabel = rows[0]?.groupLabel || group;
              return (
                <View key={group}>
                  <View style={S.compareGroupHeader}>
                    <Text style={S.compareGroupText}>{groupLabel}</Text>
                  </View>
                  {rows.map((row, ri) => (
                    <View key={row.key} style={[S.compareRow, ri % 2 === 1 && S.compareRowAlt]}>
                      <View style={S.compareLabel}>
                        <Text style={S.compareLabelText}>{row.label}</Text>
                      </View>
                      {plans.map(p => {
                        const val = p.compare?.[row.key];
                        return (
                          <View key={p.id} style={S.compareCell}>
                            {typeof val === "boolean"
                              ? <Ionicons name={val ? "checkmark" : "close"} size={16}
                                  color={val ? C.success : C.ink300} />
                              : <Text style={S.compareValText}>{val ?? "—"}</Text>
                            }
                          </View>
                        );
                      })}
                    </View>
                  ))}
                </View>
              );
            })}
          </View>
        </ScrollView>
      )}
    </View>
  );
}

// ── 메인 컴포넌트 ─────────────────────────────────────────────────────────
export default function PricingScreen({ navigation, route }) {
  const { t } = useTranslation();
  const preferPointsPay = Boolean(route?.params?.preferPointsPay);

  const planMeta = useMemo(() => {
    const meta = {};
    Object.entries(PLAN_META_KEYS).forEach(([id, keys]) => {
      meta[id] = {
        badge: keys.badgeKey ? t(`pricing.${keys.badgeKey}`) : null,
        isFreeBadge: keys.badgeKey === "badgeFree",
        highlight: keys.highlight,
        darkCard: keys.darkCard,
      };
    });
    return meta;
  }, [t]);

  const planNames = useMemo(() => ({
    free:     t("pricing.planNames.free"),
    preserve: t("pricing.planNames.preserve"),
    share:    t("pricing.planNames.share"),
    eternal:  t("pricing.planNames.eternal"),
  }), [t]);

  const defaultFeatures = useMemo(() => buildDefaultFeatures(t), [t]);
  const defaultCompare = useMemo(() => buildDefaultCompare(t), [t]);

  const pointProducts = useMemo(
    () => POINT_PRODUCT_IDS.map((p) => ({
      ...p,
      name: t(`pricing.pointProducts.${p.id}`),
    })),
    [t]
  );

  const [plans,        setPlans]        = useState([]);
  const [loading,      setLoading]      = useState(true);
  const [error,        setError]        = useState(null);
  const [selected,     setSelected]     = useState(null);
  const [iosModal,     setIosModal]     = useState(false);
  const [iosModalPlan, setIosModalPlan] = useState(null);
  const [isOnline,     setIsOnline]     = useState(true);

  const stickyOpacity = useRef(new Animated.Value(0)).current;
  const scrollY       = useRef(new Animated.Value(0)).current;
  const scrollRef     = useRef(null);

  // 네트워크 상태 감시
  useEffect(() => {
    const unsub = NetInfo.addEventListener(s => setIsOnline(s.isConnected ?? true));
    return unsub;
  }, []);

  const buildPlans = useCallback((raw) => {
    return PLAN_ORDER.map(id => {
      const p = raw.find(x => normalizePlanId(x) === id) || {};
      return {
        id,
        plan_id:      id,
        name:         p.name          || planNames[id],
        price_krw:    p.price_krw     ?? DEFAULT_PRICES[id],
        price_label:  t(`pricing.priceLabels.${id}`),
        billing_cycle:p.billing_cycle || DEFAULT_CYCLES[id],
        features:     defaultFeatures[id],
        compare:      defaultCompare[id],
        cta:          id === "free" ? t("pricing.currentPlanBtn") : t("pricing.selectBtn"),
        cta_disabled: id === "free",
      };
    });
  }, [planNames, defaultFeatures, defaultCompare, t]);

  // 플랜 로드 (캐시 → API)
  const loadPlans = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      // 캐시 확인
      const raw = await AsyncStorage.getItem(CACHE_KEY);
      if (raw) {
        const { data, ts } = JSON.parse(raw);
        if (Date.now() - ts < CACHE_TTL) {
          setPlans(buildPlans(data));
          setLoading(false);
          if (!isOnline) return; // 오프라인이면 캐시로 완료
        }
      }
      // API 호출
      const res = await client.get("/v1/plans");
      const data = res.data?.plans || res.data || [];
      await AsyncStorage.setItem(CACHE_KEY, JSON.stringify({ data, ts: Date.now() }));
      setPlans(buildPlans(data));
    } catch (e) {
      // 캐시 폴백
      const raw = await AsyncStorage.getItem(CACHE_KEY).catch(() => null);
      if (raw) {
        const { data } = JSON.parse(raw);
        setPlans(buildPlans(data));
      } else {
        setError(t("pricing.errorLoadFailed"));
      }
    } finally {
      setLoading(false);
    }
  }, [isOnline, buildPlans, t]);

  useEffect(() => { loadPlans(); }, [loadPlans]);

  // CTA 핸들러
  async function handleCta(plan) {
    if (plan.cta_disabled) return;

    if (Platform.OS === "ios") {
      setIosModalPlan(plan);
      setIosModal(true);
      return;
    }

    // Android: Toss 웹 체크아웃 (payment_session)
    if (!isOnline) {
      alert(t("pricing.alertOnlineRequired"));
      return;
    }
    try {
      const planCode = toPlanCode(plan.id);
      const paymentMethod = preferPointsPay ? "points" : "bank_transfer";
      const res = await client.post("/v1/me/subscription", {
        plan_code: planCode,
        payment_method: paymentMethod,
      });
      // 포인트 결제 / FREE → 즉시 활성화
      if (res.data?.result === "activated" || (preferPointsPay && res.data?.subscription)) {
        alert(t("pricing.alertPlanApplied"));
        navigation.goBack();
        return;
      }
      const session = res.data?.payment_session;
      const orderId = res.data?.order_id || session?.order_id;
      if (!session) {
        if (res.data?.result === "activated" || res.data?.subscription) {
          alert(t("pricing.alertPlanApplied"));
          navigation.goBack();
          return;
        }
        alert(t("pricing.alertSessionFailed"));
        return;
      }
      const result = await openCheckout("subscription", session, { order_id: orderId });
      if (result.type === "success" && result.url) {
        const parsed = parsePaymentReturnUrl(result.url);
        if (parsed?.fail) {
          alert(t("pricing.alertPaymentCancelled"));
          return;
        }
        if (parsed?.paymentKey) {
          await confirmSubscriptionPayment(parsed);
          alert(t("pricing.alertPaymentComplete"));
          navigation.goBack();
        }
      }
    } catch (e) {
      const detail = e.response?.data?.detail;
      if (e.response?.status === 422 && detail?.code === "POINTS_INSUFFICIENT") {
        alert(
          detail.message
          || t("pricing.alertInsufficientPoints", {
            defaultValue: `포인트가 부족합니다. 필요 ${Number(detail.required || 0).toLocaleString()}P / 잔액 ${Number(detail.balance || 0).toLocaleString()}P`,
          })
        );
        navigation.navigate("Points");
        return;
      }
      const msg = Array.isArray(detail)
        ? detail.map((d) => d.msg || d).join("\n")
        : (typeof detail === "string" ? detail : (detail?.message || null));
      alert(msg || e.message || t("pricing.alertPaymentFailed"));
    }
  }

  // 스크롤 → sticky 헤더 opacity
  const onScroll = Animated.event(
    [{ nativeEvent: { contentOffset: { y: scrollY } } }],
    { useNativeDriver: true }
  );
  const stickyHeaderOpacity = scrollY.interpolate({
    inputRange: [0, 160],
    outputRange: [0, 1],
    extrapolate: "clamp",
  });

  const STATUS_H = StatusBar.currentHeight || 0;

  return (
    <View style={[S.root, { paddingTop: Platform.OS === "android" ? STATUS_H : 0 }]}>
      <StatusBar barStyle="light-content" backgroundColor={C.navy900} />

      {/* Sticky 헤더 (스크롤 시 페이드인) */}
      <Animated.View style={[S.stickyHeader, { opacity: stickyHeaderOpacity }]}>
        <Text style={S.stickyTitle}>{t("pricing.stickyTitle")}</Text>
      </Animated.View>

      {/* 뒤로 버튼 */}
      <TouchableOpacity
        style={S.backBtn}
        onPress={() => navigation.goBack()}
        hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
        accessibilityRole="button"
        accessibilityLabel={t("pricing.backA11y")}
      >
        <Ionicons name="chevron-back" size={24} color={C.cream50} />
      </TouchableOpacity>

      <Animated.ScrollView
        ref={scrollRef}
        style={S.scroll}
        showsVerticalScrollIndicator={false}
        onScroll={onScroll}
        scrollEventThrottle={16}
      >
        {/* 히어로 */}
        <LinearGradient
          colors={[C.navy900, C.navy800, "#243F6680"]}
          style={S.hero}
        >
          {/* 보케 오버레이 */}
          <View style={S.bokeh} pointerEvents="none" />

          <View style={S.heroInner}>
            <Text style={S.heroOverline}>{t("pricing.heroOverline")}</Text>
            <Text style={S.heroTitle}>{t("pricing.heroTitle")}</Text>
            <View style={S.goldDivider} />
            <Text style={S.heroSub}>{t("pricing.heroSub")}</Text>
            {preferPointsPay ? (
              <Text style={[S.heroSub, { color: C.gold400, marginTop: 10 }]}>
                {t("pricing.pointsPayBanner", {
                  defaultValue: "포인트 결제 — 요금제 선택 시 보유 포인트로 결제됩니다 (FREE→유료 포함)",
                })}
              </Text>
            ) : null}
          </View>
        </LinearGradient>

        {/* 오프라인 배너 */}
        {!isOnline && (
          <View style={S.offlineBanner}>
            <Ionicons name="wifi-outline" size={14} color={C.warning} />
            <Text style={S.offlineText}>{t("pricing.offlineBanner")}</Text>
          </View>
        )}

        {/* 에러 */}
        {error && !loading && (
          <View style={S.errorBox}>
            <Text style={S.errorText}>{error}</Text>
            <TouchableOpacity style={S.retryBtn} onPress={loadPlans}>
              <Text style={S.retryText}>{t("pricing.retry")}</Text>
            </TouchableOpacity>
          </View>
        )}

        {/* 로딩 스켈레톤 */}
        {loading && (
          <View style={S.loadingWrap}>
            <ActivityIndicator size="large" color={C.gold600} />
            <Text style={S.loadingText}>{t("pricing.loading")}</Text>
          </View>
        )}

        {/* 플랜 카드 목록 */}
        {!loading && !error && (
          <View style={S.planList}>
            {plans.map(plan => {
              const meta = planMeta[plan.id] || planMeta.free;
              return (
                <PlanCard
                  key={plan.id}
                  plan={plan}
                  meta={meta}
                  selected={selected}
                  onSelect={setSelected}
                  onCta={handleCta}
                />
              );
            })}
            <TouchableOpacity
              style={S.pricingLinkBtn}
              onPress={() => WebBrowser.openBrowserAsync("https://erum2026.co.kr/pricing")}
              accessibilityRole="link"
            >
              <Text style={S.pricingLinkText}>{t("pricing.pricingDetailLink")}</Text>
              <Ionicons name="open-outline" size={14} color={C.gold600} />
            </TouchableOpacity>
          </View>
        )}

        {/* 비교표 아코디언 */}
        {!loading && !error && plans.length > 0 && (
          <CompareAccordion plans={plans} />
        )}

        {/* 포인트 개별 구매 안내 */}
        <View style={S.pointSection}>
          <Text style={S.sectionTitle}>{t("pricing.pointSectionTitle")}</Text>
          <Text style={S.sectionSub}>{t("pricing.pointSectionSub")}</Text>
          <View style={S.pointGrid}>
            {pointProducts.map(pp => (
              <View key={pp.id} style={S.pointCard}>
                <Text style={S.pointType}>
                  {pp.type === "charge"
                    ? t("pricing.pointTypeCharge", { defaultValue: "충전" })
                    : pp.type === "memorial"
                      ? t("pricing.pointTypeMemorial", { defaultValue: "추모관" })
                      : pp.type === "photo"
                        ? t("pricing.pointTypePhoto")
                        : t("pricing.pointTypeGuestbook")}
                </Text>
                <Text style={S.pointName}>{pp.name}</Text>
                <Text style={S.pointPrice}>{fmtPrice(pp.price, t)}</Text>
              </View>
            ))}
          </View>
          <TouchableOpacity
            style={S.pointMoreBtn}
            onPress={() => navigation.navigate("Points")}
            accessibilityRole="button"
          >
            <Text style={S.pointMoreText}>{t("pricing.pointChargeBtn")}</Text>
            <Ionicons name="arrow-forward" size={14} color={C.gold600} />
          </TouchableOpacity>
        </View>

        {/* 법률 안내 */}
        <View style={S.legalBox}>
          <Text style={S.legalText}>{t("pricing.legal")}</Text>
        </View>

        <View style={{ height: 40 }} />
      </Animated.ScrollView>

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
              <Ionicons name="card-outline" size={26} color={C.gold600} />
            </View>
            <Text style={S.modalTitle}>{t("pricing.modalTitle")}</Text>
            <Text style={S.modalBody}>{t("pricing.modalBody")}</Text>
            <View style={S.modalHint}>
              <Ionicons name="shield-checkmark-outline" size={16} color={C.navy700} />
              <Text style={S.modalHintText}>{t("pricing.modalHint")}</Text>
            </View>
            <TouchableOpacity
              style={S.modalBtn}
              onPress={async () => {
                setIosModal(false);
                try { await openWebPurchase("subscription"); } catch {}
              }}
              accessibilityRole="button"
              accessibilityLabel={t("pricing.modalOpenSafari")}
            >
              <Text style={S.modalBtnText}>{t("pricing.modalOpenSafari")}</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={S.modalBtnGhost}
              onPress={() => setIosModal(false)}
              accessibilityRole="button"
              accessibilityLabel={t("pricing.modalClose")}
            >
              <Text style={S.modalBtnGhostText}>{t("pricing.modalClose")}</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>
  );
}

// ── 스타일 ────────────────────────────────────────────────────────────────
const S = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: C.cream50,
  },
  scroll: {
    flex: 1,
  },

  // sticky 헤더
  stickyHeader: {
    position: "absolute",
    top: 0, left: 0, right: 0,
    zIndex: 100,
    backgroundColor: C.navy900,
    alignItems: "center",
    paddingTop: Platform.OS === "android" ? (StatusBar.currentHeight || 0) + 8 : 8,
    paddingBottom: 12,
  },
  stickyTitle: {
    ...Typography.h4,
    color: C.cream50,
  },

  // 뒤로 버튼
  backBtn: {
    position: "absolute",
    top: (Platform.OS === "android" ? (StatusBar.currentHeight || 0) : 0) + 12,
    left: 16,
    zIndex: 200,
    width: 36,
    height: 36,
    justifyContent: "center",
    alignItems: "center",
  },

  // 히어로
  hero: {
    paddingTop: 60,
    paddingBottom: 40,
    paddingHorizontal: Spacing.xl,
  },
  bokeh: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(199,166,91,0.18)",
    borderRadius: 0,
  },
  heroInner: {
    alignItems: "center",
  },
  heroOverline: {
    ...Typography.overline,
    color: C.gold400,
    letterSpacing: 2,
    marginBottom: Spacing.sm,
  },
  heroTitle: {
    ...Typography.h2,
    color: C.cream50,
    textAlign: "center",
    marginBottom: Spacing.md,
  },
  goldDivider: {
    width: 48,
    height: 2,
    backgroundColor: C.gold600,
    borderRadius: 1,
    marginBottom: Spacing.md,
  },
  heroSub: {
    ...Typography.body,
    color: C.navy200,
    textAlign: "center",
    lineHeight: 24,
  },

  // 오프라인 배너
  offlineBanner: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "rgba(251,188,4,0.12)",
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.sm,
    gap: Spacing.xs,
  },
  offlineText: {
    ...Typography.caption,
    color: C.warning,
    marginLeft: 4,
  },

  // 에러
  errorBox: {
    margin: Spacing.xl,
    padding: Spacing.xl,
    backgroundColor: C.dangerBg,
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: C.dangerBorder,
    alignItems: "center",
  },
  errorText: {
    ...Typography.body,
    color: C.danger,
    textAlign: "center",
    marginBottom: Spacing.md,
  },
  retryBtn: {
    paddingHorizontal: Spacing.xl,
    paddingVertical: Spacing.sm,
    backgroundColor: C.gold600,
    borderRadius: Radius.sm,
  },
  retryText: {
    ...Typography.btn,
    color: C.navy900,
  },

  // 로딩
  loadingWrap: {
    paddingVertical: 60,
    alignItems: "center",
    gap: Spacing.md,
  },
  loadingText: {
    ...Typography.bodySm,
    color: C.ink500,
    marginTop: 8,
  },

  // 플랜 목록
  planList: {
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.xl,
    gap: Spacing.md,
  },
  pricingLinkBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: Spacing.xs,
    paddingVertical: Spacing.md,
    marginTop: Spacing.sm,
  },
  pricingLinkText: {
    ...Typography.bodySm,
    color: C.gold600,
    fontWeight: "600",
  },

  // 플랜 카드
  planCard: {
    backgroundColor: C.glassSheet,
    borderRadius: Radius.xl,
    borderWidth: 1,
    borderColor: "rgba(31,53,86,0.10)",
    padding: Spacing.xl,
    ...Shadows.glass,
  },
  planCardHighlight: {
    borderWidth: 2,
    borderColor: C.gold600,
    ...Shadows.gold,
  },
  planCardDark: {
    backgroundColor: C.navy900,
    borderColor: C.glassBorder,
  },
  planCardSelected: {
    borderColor: C.gold600,
    borderWidth: 2,
  },

  // 배지
  badgeCenter: {
    alignSelf: "center",
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: Radius.sm,
    marginBottom: Spacing.sm,
  },
  badgeFree: {
    backgroundColor: C.cream100,
    borderWidth: 1,
    borderColor: C.navy200,
  },
  badgePaid: {
    backgroundColor: C.gold600,
  },
  badge: {
    position: "absolute",
    top: -1,
    right: 16,
    backgroundColor: C.gold600,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderBottomLeftRadius: Radius.sm,
    borderBottomRightRadius: Radius.sm,
  },
  badgeDark: {
    backgroundColor: C.gold600,
  },
  badgeText: {
    ...Typography.overline,
    color: C.navy900,
    fontWeight: "700",
  },
  badgeTextFree: {
    color: C.navy700,
  },

  // 플랜명
  planName: {
    ...Typography.h3,
    color: C.ink900,
    marginBottom: Spacing.md,
  },
  planNameCenter: {
    textAlign: "center",
    alignSelf: "center",
  },
  planSub: {
    ...Typography.overline,
    color: C.ink500,
    marginBottom: Spacing.md,
  },
  textOnDark: {
    color: C.cream50,
  },
  subOnDark: {
    color: C.navy300,
  },

  // 가격
  priceRow: {
    flexDirection: "row",
    alignItems: "baseline",
  },
  priceMain: {
    ...Typography.h2,
    color: C.ink900,
  },
  priceHighlight: {
    color: C.gold600,
  },
  priceLabel: {
    ...Typography.h4,
    color: C.ink900,
    textAlign: "center",
    marginTop: Spacing.md,
    marginBottom: Spacing.lg,
    fontWeight: "700",
  },
  pricePeriod: {
    ...Typography.body,
    color: C.ink500,
  },
  priceNote: {
    ...Typography.caption,
    color: C.ink500,
    marginTop: 2,
    marginBottom: Spacing.lg,
  },

  // 기능 목록
  featureList: {
    gap: Spacing.sm,
    marginBottom: Spacing.lg,
  },
  featureRow: {
    flexDirection: "row",
    alignItems: "center",
  },
  featureText: {
    ...Typography.bodySm,
    color: C.ink700,
    flex: 1,
  },
  featureDisabled: {
    color: C.ink400,
  },
  featureDisabledDark: {
    color: "rgba(255,255,255,0.3)",
  },

  // CTA 버튼
  ctaBtn: {
    height: 52,
    borderRadius: Radius.button,
    borderWidth: 1,
    borderColor: C.navy700,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: "transparent",
  },
  ctaBtnGold: {
    backgroundColor: C.gold600,
    borderColor: C.gold600,
  },
  ctaBtnGoldOnDark: {
    backgroundColor: C.gold600,
    borderColor: C.gold600,
  },
  ctaBtnDisabled: {
    backgroundColor: "rgba(199,166,91,0.12)",
    borderColor: "rgba(199,166,91,0.25)",
  },
  ctaBtnText: {
    ...Typography.btn,
    color: C.navy900,
    fontWeight: "600",
  },
  ctaBtnTextDark: {
    color: C.navy900,
  },
  ctaBtnTextDisabled: {
    color: C.ink400,
  },

  // 비교표
  compareWrap: {
    marginTop: Spacing.xl,
    marginHorizontal: Spacing.lg,
    backgroundColor: C.glassSheet,
    borderRadius: Radius.xl,
    borderWidth: 1,
    borderColor: "rgba(31,53,86,0.10)",
    overflow: "hidden",
    ...Shadows.sm,
  },
  compareToggle: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: Spacing.xl,
    paddingVertical: Spacing.lg,
  },
  compareToggleText: {
    ...Typography.h4,
    color: C.ink900,
  },
  compareScroll: {
    maxHeight: 480,
  },
  compareRow: {
    flexDirection: "row",
    borderTopWidth: 1,
    borderColor: "rgba(31,53,86,0.06)",
  },
  compareRowAlt: {
    backgroundColor: C.cream100,
  },
  compareHeader: {
    backgroundColor: C.navy900,
  },
  compareGroupHeader: {
    backgroundColor: C.navy100,
    paddingHorizontal: Spacing.md,
    paddingVertical: 4,
  },
  compareGroupText: {
    ...Typography.overline,
    color: C.navy800,
    fontWeight: "700",
  },
  compareLabel: {
    width: 120,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    justifyContent: "center",
  },
  compareCell: {
    width: 72,
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: Spacing.sm,
    borderLeftWidth: 1,
    borderColor: "rgba(31,53,86,0.06)",
  },
  compareLabelText: {
    ...Typography.caption,
    color: C.ink700,
  },
  compareHeaderText: {
    ...Typography.overline,
    color: C.gold400,
    fontWeight: "700",
  },
  compareValText: {
    ...Typography.caption,
    color: C.ink700,
    textAlign: "center",
  },

  // 포인트 섹션
  pointSection: {
    marginTop: Spacing.xxl,
    marginHorizontal: Spacing.lg,
  },
  sectionTitle: {
    ...Typography.h3,
    color: C.ink900,
    marginBottom: Spacing.xs,
  },
  sectionSub: {
    ...Typography.bodySm,
    color: C.ink500,
    marginBottom: Spacing.lg,
  },
  pointGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: Spacing.sm,
  },
  pointCard: {
    width: "48%",
    backgroundColor: C.glassSheet,
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: "rgba(31,53,86,0.10)",
    padding: Spacing.md,
    ...Shadows.xs,
  },
  pointType: {
    ...Typography.overline,
    color: C.gold600,
    marginBottom: 2,
  },
  pointName: {
    ...Typography.bodySm,
    color: C.ink900,
    fontWeight: "600",
    marginBottom: Spacing.xs,
  },
  pointPrice: {
    ...Typography.h4,
    color: C.gold600,
  },
  pointMoreBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: Spacing.xs,
    marginTop: Spacing.lg,
    paddingVertical: Spacing.md,
    borderWidth: 1,
    borderColor: C.gold600,
    borderRadius: Radius.sm,
  },
  pointMoreText: {
    ...Typography.btn,
    color: C.gold600,
  },

  // 법률 안내
  legalBox: {
    margin: Spacing.xl,
    padding: Spacing.lg,
    backgroundColor: C.cream100,
    borderRadius: Radius.lg,
    borderLeftWidth: 3,
    borderLeftColor: C.gold600,
  },
  legalText: {
    ...Typography.caption,
    color: C.ink600,
    lineHeight: 20,
  },

  // iOS 모달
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
