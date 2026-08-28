/**
 * src/screens/PlanScreen.js
 * 서비스 플랜 안내 화면
 *
 * 4단계: 무료 / 기본(연간) / 프리미엄(연간) / 영구보존권(일회성)
 * + A La Carte 특수 서비스
 */
import React, { useState } from "react";
import {
  View, Text, ScrollView, TouchableOpacity,
  StyleSheet, StatusBar, Dimensions, Linking,
} from "react-native";
import _Colors from "../theme/colors";
const Colors = _Colors; // CommonJS — StyleSheet 초기화 안전
import { Spacing } from "../theme/tokens";

const { width } = Dimensions.get("window");

// ── 플랜 데이터 ───────────────────────────────────────────────
const PLANS = [
  {
    id:       "free",
    badge:    null,
    emoji:    "🌱",
    name:     "기억의 시작",
    sub:      "Freemium",
    price:    "무료",
    priceNote:"추모 공간 생성은 언제나 무료",
    color:    "#4a7a5a",
    features: [
      { ok: true,  text: "추모 공간 1개 생성" },
      { ok: true,  text: "고인 기본 정보 등록" },
      { ok: true,  text: "텍스트 추모 글 작성" },
      { ok: true,  text: "사진 업로드 10장" },
      { ok: true,  text: "방명록 (월 10건)" },
      { ok: false, text: "자동 백업" },
      { ok: false, text: "공동 운영 (가족 협업)" },
      { ok: false, text: "기일 알림" },
    ],
    cta:      "현재 이용 중",
    ctaDisabled: true,
  },
  {
    id:       "basic",
    badge:    "가장 인기",
    emoji:    "🕯️",
    name:     "기억의 보존",
    sub:      "Basic",
    price:    "₩9,900",
    priceNote:"/ 년  (월 825원)",
    color:    "#C7A65B", // Colors.gold600
    features: [
      { ok: true,  text: "추모 공간 3개" },
      { ok: true,  text: "사진/영상 무제한 업로드" },
      { ok: true,  text: "방명록 무제한" },
      { ok: true,  text: "자동 백업" },
      { ok: true,  text: "배경 템플릿 전체 해제" },
      { ok: false, text: "공동 운영 (가족 협업)" },
      { ok: false, text: "기일 알림 + 연간 추모 리포트" },
      { ok: false, text: "디지털 헌화/추모 음악" },
    ],
    cta:      "구독 시작하기",
    ctaDisabled: false,
  },
  {
    id:       "premium",
    badge:    "추천",
    emoji:    "✨",
    name:     "기억의 공유",
    sub:      "Premium",
    price:    "₩29,900",
    priceNote:"/ 년  (가족 3인 분담 시 약 ₩10,000/인)",
    color:    "#8b6ab8",
    features: [
      { ok: true,  text: "추모 공간 무제한" },
      { ok: true,  text: "사진/영상 무제한 업로드" },
      { ok: true,  text: "방명록 무제한" },
      { ok: true,  text: "자동 백업" },
      { ok: true,  text: "공동 운영 — 가족 협업 관리" },
      { ok: true,  text: "기일 알림 + 연간 추모 리포트" },
      { ok: true,  text: "디지털 헌화 / 추모 음악" },
      { ok: true,  text: "가족 초대 시 1개월 무료 연장" },
    ],
    cta:      "프리미엄 시작하기",
    ctaDisabled: false,
  },
  {
    id:       "lifetime",
    badge:    null,
    emoji:    "♾️",
    name:     "기억의 영속",
    sub:      "Lifetime",
    price:    "₩99,000",
    priceNote:"일회성 결제 · 영구 보존",
    color:    "#c0392b",
    features: [
      { ok: true,  text: "프리미엄 모든 기능 포함" },
      { ok: true,  text: "연간 구독료 없음 — 영구 유지" },
      { ok: true,  text: "디지털 유산 상속 정책 적용" },
      { ok: true,  text: "서비스 종료 시 데이터 전체 다운로드 보장" },
      { ok: true,  text: "우선 고객 지원" },
      { ok: true,  text: "신규 기능 최우선 제공" },
    ],
    cta:      "영구 보존권 구매",
    ctaDisabled: false,
  },
];

// ── A La Carte 특수 서비스 ────────────────────────────────────
const ALACARTE = [
  {
    emoji: "📖",
    name:  "디지털 아카이빙 북",
    desc:  "추모 글·사진을 실제 포토북으로 제작 대행",
    price: "₩39,000~",
    color: "#2980b9",
  },
  {
    emoji: "🎬",
    name:  "기일 추모 영상",
    desc:  "AI가 사진을 영상으로 편집 (1~3분)",
    price: "₩19,900",
    color: "#8b6ab8",
  },
  {
    emoji: "💐",
    name:  "기일 꽃 배달 연계",
    desc:  "앱 알림에서 파트너 꽃집 바로 연결",
    price: "주문금액 기준",
    color: "#27ae60",
  },
];

// ── 플랜 카드 ─────────────────────────────────────────────────
function PlanCard({ plan, selected, onSelect }) {
  const isSelected = selected === plan.id;
  return (
    <TouchableOpacity
      style={[S.card, { borderColor: isSelected ? plan.color : "rgba(255,255,255,0.08)" },
        isSelected && { backgroundColor: plan.color + "15" }]}
      onPress={() => onSelect(plan.id)}
      activeOpacity={0.88}
    >
      {/* 배지 */}
      {plan.badge && (
        <View style={[S.planBadge, { backgroundColor: plan.color }]}>
          <Text style={S.planBadgeText}>{plan.badge}</Text>
        </View>
      )}

      {/* 헤더 */}
      <View style={S.cardHead}>
        <Text style={{ fontSize: 32 }}>{plan.emoji}</Text>
        <View style={{ flex: 1 }}>
          <Text style={[S.planName, { color: plan.color }]}>{plan.name}</Text>
          <Text style={S.planSub}>{plan.sub}</Text>
        </View>
        <View style={[S.selectCircle, isSelected && { backgroundColor: plan.color, borderColor: plan.color }]}>
          {isSelected && <Text style={{ color: "#fff", fontSize: 11, fontWeight: "800" }}>✓</Text>}
        </View>
      </View>

      {/* 가격 */}
      <View style={S.priceRow}>
        <Text style={[S.price, { color: plan.color }]}>{plan.price}</Text>
        <Text style={S.priceNote}>{plan.priceNote}</Text>
      </View>

      {/* 기능 목록 */}
      <View style={S.featureList}>
        {plan.features.map((f, i) => (
          <View key={i} style={S.featureRow}>
            <Text style={[S.featureIcon, { color: f.ok ? plan.color : "#3a4a6a" }]}>
              {f.ok ? "✓" : "✕"}
            </Text>
            <Text style={[S.featureText, !f.ok && S.featureTextOff]}>{f.text}</Text>
          </View>
        ))}
      </View>
    </TouchableOpacity>
  );
}

// ══════════════════════════════════════════════════════════════════
// 메인 화면
// ══════════════════════════════════════════════════════════════════
export default function PlanScreen({ navigation }) {
  const [selected, setSelected] = useState("basic");

  const currentPlan = PLANS.find((p) => p.id === selected);

  const handleCta = () => {
    if (currentPlan?.ctaDisabled) return;
    // TODO: 인앱결제 연동 (Google Play Billing)
    alert(`${currentPlan.name} — 결제 연동 준비 중입니다.\n곧 이용 가능합니다! 🙏`);
  };

  return (
    <View style={S.root}>
      <StatusBar barStyle="light-content" backgroundColor="#0d1b2a" />

      <ScrollView contentContainerStyle={S.scroll} showsVerticalScrollIndicator={false}>

        {/* 상단 헤더 */}
        <View style={S.header}>
          {navigation && (
            <TouchableOpacity style={S.backBtn} onPress={() => navigation.goBack()}>
              <Text style={S.backText}>← 뒤로</Text>
            </TouchableOpacity>
          )}
          <Text style={S.headerTitle}>서비스 플랜</Text>
          <Text style={S.headerSub}>
            고인의 기억을 소중히 보존하세요{"\n"}
            <Text style={{ color: Colors.gold600, fontWeight: "700" }}>추모 공간 생성은 언제나 무료</Text>입니다
          </Text>
        </View>

        {/* 플랜 카드 목록 */}
        <View style={S.planList}>
          {PLANS.map((plan) => (
            <PlanCard
              key={plan.id}
              plan={plan}
              selected={selected}
              onSelect={setSelected}
            />
          ))}
        </View>

        {/* 선택된 플랜 CTA */}
        {currentPlan && (
          <TouchableOpacity
            style={[
              S.ctaBtn,
              { backgroundColor: currentPlan.ctaDisabled ? "#2a3a5a" : currentPlan.color },
            ]}
            onPress={handleCta}
            disabled={currentPlan.ctaDisabled}
          >
            <Text style={[S.ctaText, currentPlan.ctaDisabled && { color: "#6b7a99" }]}>
              {currentPlan.emoji}  {currentPlan.cta}
            </Text>
          </TouchableOpacity>
        )}

        {/* 구분선 */}
        <View style={S.divider}>
          <View style={S.dividerLine} />
          <Text style={S.dividerText}>특별 서비스</Text>
          <View style={S.dividerLine} />
        </View>

        {/* A La Carte */}
        <View style={S.aLaSection}>
          <Text style={S.aLaTitle}>🛍️ A La Carte — 일회성 서비스</Text>
          <Text style={S.aLaSub}>구독과 별개로, 특별한 순간에만 이용하세요</Text>
          {ALACARTE.map((item, i) => (
            <View key={i} style={[S.aLaCard, { borderLeftColor: item.color }]}>
              <View style={S.aLaLeft}>
                <Text style={{ fontSize: 28 }}>{item.emoji}</Text>
                <View style={{ flex: 1 }}>
                  <Text style={S.aLaName}>{item.name}</Text>
                  <Text style={S.aLaDesc}>{item.desc}</Text>
                </View>
              </View>
              <View style={[S.aLaPrice, { backgroundColor: item.color + "22" }]}>
                <Text style={[S.aLaPriceText, { color: item.color }]}>{item.price}</Text>
              </View>
            </View>
          ))}
        </View>

        {/* 법률/윤리 안내 */}
        <View style={S.legalBox}>
          <Text style={S.legalTitle}>📋 서비스 약속</Text>
          {[
            "서비스 종료 시 모든 데이터를 다운로드 파일로 제공합니다",
            "기본 추모 공간과 이미 업로드된 사진은 삭제하지 않습니다",
            "고인의 정보는 유족(상속인)만 접근·수정할 수 있습니다",
            "디지털 유산 상속 정책을 지원합니다 (영구 보존권)",
          ].map((t, i) => (
            <View key={i} style={S.legalRow}>
              <Text style={S.legalIcon}>✓</Text>
              <Text style={S.legalText}>{t}</Text>
            </View>
          ))}
        </View>

        <View style={{ height: 40 }} />
      </ScrollView>
    </View>
  );
}

// ── 스타일 ────────────────────────────────────────────────────────
const bg   = "#0d1b2a";
const card = "#1a2740";
const gold = Colors.gold600;
const sub  = "#6b7a99";

const S = StyleSheet.create({
  root:   { flex: 1, backgroundColor: bg },
  scroll: { padding: 20, paddingTop: 0 },

  // 헤더
  header: {
    paddingTop: 52, paddingBottom: 24,
    alignItems: "center",
  },
  backBtn:    { alignSelf: "flex-start", marginBottom: 12 },
  backText:   { color: gold, fontSize: 14, fontWeight: "600" },
  headerTitle:{ color: "#fff", fontSize: 26, fontWeight: "800", letterSpacing: 0.5, marginBottom: 10 },
  headerSub:  { color: sub, fontSize: 14, lineHeight: 22, textAlign: "center" },

  // 플랜 목록
  planList: { gap: 14, marginBottom: 20 },

  // 플랜 카드
  card: {
    backgroundColor: card,
    borderRadius: 16, padding: 20,
    borderWidth: 1.5, borderColor: "rgba(255,255,255,0.08)",
    position: "relative",
    overflow: "hidden",
  },
  planBadge: {
    position: "absolute", top: 14, right: 14,
    paddingHorizontal: 10, paddingVertical: 4,
    borderRadius: 20,
  },
  planBadgeText: { color: "#fff", fontSize: 11, fontWeight: "800" },

  cardHead: {
    flexDirection: "row", alignItems: "center", gap: 12, marginBottom: 14,
  },
  planName: { fontSize: 17, fontWeight: "800", marginBottom: 2 },
  planSub:  { color: sub, fontSize: 12 },

  selectCircle: {
    width: 22, height: 22, borderRadius: 11,
    borderWidth: 2, borderColor: "rgba(255,255,255,0.2)",
    justifyContent: "center", alignItems: "center",
  },

  priceRow:  { flexDirection: "row", alignItems: "baseline", gap: 6, marginBottom: 16 },
  price:     { fontSize: 28, fontWeight: "800" },
  priceNote: { color: sub, fontSize: 12 },

  featureList: { gap: 8 },
  featureRow:  { flexDirection: "row", alignItems: "center", gap: 10 },
  featureIcon: { fontSize: 13, fontWeight: "800", width: 16, textAlign: "center" },
  featureText: { color: "#c0cce0", fontSize: 13, flex: 1 },
  featureTextOff: { color: "#3a4a6a" },

  // CTA
  ctaBtn: {
    borderRadius: 14, padding: 16,
    alignItems: "center", marginBottom: 32,
  },
  ctaText: { color: "#fff", fontSize: 16, fontWeight: "800", letterSpacing: 0.3 },

  // 구분선
  divider: { flexDirection: "row", alignItems: "center", gap: 10, marginBottom: 20 },
  dividerLine: { flex: 1, height: 1, backgroundColor: "rgba(255,255,255,0.08)" },
  dividerText: { color: sub, fontSize: 12 },

  // A La Carte
  aLaSection: { gap: 10, marginBottom: 28 },
  aLaTitle:   { color: "#fff", fontSize: 16, fontWeight: "700", marginBottom: 4 },
  aLaSub:     { color: sub, fontSize: 12, marginBottom: 8 },
  aLaCard: {
    backgroundColor: card, borderRadius: 12, padding: 14,
    borderLeftWidth: 3, flexDirection: "row",
    alignItems: "center", justifyContent: "space-between",
  },
  aLaLeft:      { flexDirection: "row", alignItems: "center", gap: 12, flex: 1 },
  aLaName:      { color: "#fff", fontSize: 14, fontWeight: "700", marginBottom: 3 },
  aLaDesc:      { color: sub, fontSize: 12 },
  aLaPrice:     { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 8 },
  aLaPriceText: { fontSize: 13, fontWeight: "700" },

  // 법률 안내
  legalBox: {
    backgroundColor: "rgba(200,160,96,0.07)",
    borderRadius: 14, padding: 18,
    borderWidth: 1, borderColor: "rgba(200,160,96,0.2)",
  },
  legalTitle: { color: gold, fontSize: 14, fontWeight: "700", marginBottom: 12 },
  legalRow:   { flexDirection: "row", gap: 10, marginBottom: 8, alignItems: "flex-start" },
  legalIcon:  { color: "#27ae60", fontSize: 13, fontWeight: "800", marginTop: 1 },
  legalText:  { color: "#8a9ab8", fontSize: 12, lineHeight: 18, flex: 1 },
});
