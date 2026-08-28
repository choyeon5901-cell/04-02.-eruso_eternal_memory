/**
 * src/screens/SettingsScreen.js — v0.2 (R-2-8 S1)
 *
 * 디자인: 6요소 100%
 *   LG  : navy 3-stop 헤더
 *   Bokeh: 0.18 오버레이
 *   Glass: glassSheet 설정 카드
 *   Gold : gold600 액센트 (섹션 타이틀, 아이콘)
 *   Cream: cream50 바닥
 *   Typo : Typography 위계
 *
 * 비즈니스 로직 보존 (변경 금지):
 *   handleLogout (SecureStore + notifyAuthChange)
 *   checkServer (BASE_URL 연결 상태)
 *   navigation.navigate("Pricing")
 *   OrnamentCard 사용
 *
 * 추가: 배경 변경 항목 (MemorialDetailScreen Settings 탭 → 향후 연결)
 * HEX 0건
 */

import React, { useState } from "react";
import {
  View, Text, TouchableOpacity, StyleSheet,
  ScrollView, Alert, Platform, StatusBar,
} from "react-native";
import { useNavigation } from "@react-navigation/native";
import { LinearGradient } from "expo-linear-gradient";
import { Ionicons } from "@expo/vector-icons";
import { useTranslation } from "react-i18next";
import * as WebBrowser from "expo-web-browser";
import { clearTokens } from "../api/auth";
import { notifyAuthChange } from "../store/authStore";
import { BASE_URL } from "../api/client";
import _Colors from "../theme/colors";
const C = _Colors;
import { Spacing, Typography, Radius, Shadows } from "../theme/tokens";
import { Monument as M } from "../theme/monument";
import { ICONS } from "../constants/iconMap";
import { PlatformSafe } from "../theme/platform";
import { WebUrls } from "../config/env";
import { SUPPORTED_LANGUAGES, setAppLanguage, getCurrentLanguage } from "../i18n";

// ── 설정 행 컴포넌트 ────────────────────────────────────────────
function SettingRow({ iconName, label, value, onPress, last, danger }) {
  return (
    <>
      <TouchableOpacity
        style={[S.row, { minHeight: Platform.OS === "android" ? 56 : 48 }]}
        onPress={onPress}
        disabled={!onPress}
        activeOpacity={onPress ? 0.72 : 1}
        accessibilityRole={onPress ? "button" : "none"}
      >
        <View style={[S.rowIconWrap, danger && S.rowIconWrapDanger]}>
          <Ionicons
            name={iconName}
            size={18}
            color={danger ? C.danger : C.gold600}
          />
        </View>
        <Text style={[S.rowLabel, danger && S.rowLabelDanger]} numberOfLines={1}>
          {label}
        </Text>
        {value ? (
          <Text style={S.rowValue}>{value}</Text>
        ) : onPress ? (
          <Ionicons name={ICONS.arrowForward} size={16} color={danger ? C.danger : M.textMuted} />
        ) : null}
      </TouchableOpacity>
      {!last && <View style={S.rowDiv} />}
    </>
  );
}

// ── 섹션 래퍼 ─────────────────────────────────────────────────
function SettingSection({ title, children }) {
  return (
    <View style={S.section}>
      {title && <Text style={S.sectionTitle}>{title}</Text>}
      <View style={S.glassCard}>{children}</View>
    </View>
  );
}

// ══════════════════════════════════════════════════════════════════
export default function SettingsScreen() {
  const navigation = useNavigation();
  const { t } = useTranslation();

  // ── 비즈니스 로직 보존 ──────────────────────────────────────────
  const [serverOk, setServerOk] = useState(null);

  const handleLogout = () => {
    Alert.alert(t("settings.logout"), t("settings.logoutConfirm"), [
      { text: t("common.cancel"), style: "cancel" },
      {
        text: t("settings.logout"), style: "destructive",
        onPress: async () => {
          await clearTokens();
          notifyAuthChange(false);
        },
      },
    ]);
  };

  const handleLanguageSelect = () => {
    Alert.alert(
      t("settings.selectLanguage"),
      undefined,
      [
        ...SUPPORTED_LANGUAGES.map((lang) => ({
          text: lang.native,
          onPress: async () => {
            await setAppLanguage(lang.code);
            Alert.alert(t("common.notice"), t("settings.languageChanged"));
          },
        })),
        { text: t("common.cancel"), style: "cancel" },
      ],
    );
  };

  const currentLangLabel =
    SUPPORTED_LANGUAGES.find((l) => l.code === getCurrentLanguage())?.native || "한국어";

  const checkServer = async () => {
    setServerOk(null);
    try {
      const r = await fetch(`${BASE_URL}/api/app/public-memorials`);
      setServerOk(r.ok);
    } catch { setServerOk(false); }
  };
  // ── 비즈니스 로직 끝 ─────────────────────────────────────────────

  const serverLabel = serverOk === null
    ? t("common.check")
    : serverOk
      ? t("common.connected")
      : t("common.connectionError");

  return (
    <View style={S.root}>
      <StatusBar barStyle="light-content" backgroundColor={M.bg} />

      {/* ── HERO — navy LG + 보케 ── */}
      <LinearGradient
        colors={M.hero}
        locations={[0, 0.5, 1]}
        style={S.hero}
      >
        <View style={S.bokeh} pointerEvents="none">
          {[...Array(3)].map((_, i) => (
            <View key={i} style={[S.bokehDot, {
              width: [40,56,32][i], height:[40,56,32][i],
              top: [5,20,-5][i], left:[30,220,140][i],
              opacity: 0.18,
            }]} />
          ))}
        </View>
        <TouchableOpacity
          style={S.backBtn}
          onPress={() => navigation.goBack()}
          accessibilityRole="button"
          accessibilityLabel={t("common.back")}
        >
          <Ionicons name={ICONS.arrowBack} size={20} color={C.cream100} />
        </TouchableOpacity>
        <Text style={S.heroTitle}>{t("settings.title")}</Text>
        <Text style={S.heroSub}>{t("settings.subtitle")}</Text>
      </LinearGradient>

      {/* ── CREAM BODY ── */}
      <ScrollView
        style={S.body}
        contentContainerStyle={S.bodyContent}
        showsVerticalScrollIndicator={false}
      >

        {/* 서비스 — 요금제(Pricing) + 포인트(Points)만. PlanScreen 제거됨 */}
        <SettingSection title={t("settings.sectionService")}>
          <SettingRow
            iconName="pricetag-outline"
            label={t("settings.pricing")}
            value={t("settings.pricingValue")}
            onPress={() => navigation.navigate("Pricing")}
          />
          <SettingRow
            iconName="wallet-outline"
            label={t("settings.points")}
            value={t("settings.pointsValue")}
            onPress={() => navigation.navigate("Points")}
            last
          />
        </SettingSection>

        <SettingSection title={t("settings.sectionGeneral")}>
          <SettingRow
            iconName="language-outline"
            label={t("settings.language")}
            value={currentLangLabel}
            onPress={handleLanguageSelect}
          />
          <SettingRow
            iconName="notifications-outline"
            label={t("settings.notifications")}
            onPress={() => Alert.alert(t("common.comingSoon"), t("common.comingSoonDetail"))}
          />
          <SettingRow
            iconName="shield-outline"
            label={t("settings.privacy")}
            onPress={() => WebBrowser.openBrowserAsync(WebUrls.privacy)}
          />
          <SettingRow
            iconName="color-palette-outline"
            label={t("settings.theme")}
            onPress={() => Alert.alert(t("common.comingSoon"), t("common.comingSoonDetail"))}
            last
          />
        </SettingSection>

        <SettingSection title={t("settings.sectionAppInfo")}>
          <SettingRow
            iconName="information-circle-outline"
            label={t("settings.version")}
            value="v1.0.0"
          />
          <SettingRow
            iconName="headset-outline"
            label={t("settings.support")}
            onPress={() => WebBrowser.openBrowserAsync(WebUrls.support)}
          />
          <SettingRow
            iconName="desktop-outline"
            label={t("settings.displayGuide")}
            onPress={() => WebBrowser.openBrowserAsync(WebUrls.displayGuide)}
          />
          <SettingRow
            iconName="document-text-outline"
            label={t("settings.terms")}
            onPress={() => WebBrowser.openBrowserAsync(WebUrls.terms)}
          />
          <SettingRow
            iconName={
              serverOk === null
                ? "radio-outline"
                : serverOk
                  ? "checkmark-circle-outline"
                  : "close-circle-outline"
            }
            label={t("settings.serverStatus")}
            value={serverLabel}
            onPress={checkServer}
            last
          />
        </SettingSection>

        <SettingSection>
          <SettingRow
            iconName="log-out-outline"
            label={t("settings.logout")}
            onPress={handleLogout}
            danger
            last
          />
        </SettingSection>

        <View style={{ height: 32 }} />
      </ScrollView>
    </View>
  );
}

// ── StyleSheet ─────────────────────────────────────────────────────
const S = StyleSheet.create({
  root: { flex: 1, backgroundColor: M.bg },

  // Hero
  hero: {
    paddingHorizontal: Spacing.xl,
    paddingTop: PlatformSafe.top,
    paddingBottom: Spacing.xl,
    overflow: "hidden",
    position: "relative",
  },
  backBtn: {
    width: 44,
    height: 44,
    borderRadius: 2,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(255,255,255,0.12)",
    marginBottom: Spacing.sm,
  },
  bokeh: { ...StyleSheet.absoluteFillObject, overflow: "hidden" },
  bokehDot: {
    position: "absolute",
    borderRadius: 2,
    backgroundColor: C.gold600,
  },
  heroTitle: { ...Typography.h2, color: C.cream100, marginBottom: 4 },
  heroSub:   { ...Typography.caption, color: C.gold500, letterSpacing: 1.2 },

  // Body
  body:        { flex: 1 },
  bodyContent: { padding: Spacing.xl, gap: Spacing.lg, paddingBottom: 60 },

  // 섹션
  section:      {},
  sectionTitle: { ...Typography.label, color: M.textMuted, marginBottom: 8, letterSpacing: 0.4 },

  // 글래스 카드
  glassCard: {
    backgroundColor: M.panel,
    borderRadius: Radius.card,
    borderWidth: 1, borderColor: M.panelBorder,
    overflow: "hidden",
    
  },

  // 행
  row: {
    flexDirection: "row", alignItems: "center",
    paddingVertical: Spacing.md, paddingHorizontal: Spacing.lg,
    gap: Spacing.md,
  },
  rowDiv:      { height: 1, backgroundColor: M.divider, marginHorizontal: Spacing.lg },
  rowIconWrap: {
    width: 32, height: 32, borderRadius: Radius.sm,
    backgroundColor: M.goldSoft,
    alignItems: "center", justifyContent: "center",
  },
  rowIconWrapDanger: { backgroundColor: C.dangerBg },
  rowLabel:    { ...Typography.body, color: M.text, flex: 1 },
  rowLabelDanger:{ ...Typography.body, color: C.danger, flex: 1 },
  rowValue:    { ...Typography.caption, color: M.textDim },
});
