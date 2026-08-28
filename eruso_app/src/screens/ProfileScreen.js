/**
 * src/screens/ProfileScreen.js — v0.2 (R-2-6 S1)
 *
 * 디자인: 6요소 100%
 *   LG  : navy 3-stop LinearGradient 히어로 헤더
 *   Bokeh: 0.18 오버레이
 *   Glass: glassSheet 카드 (rgba(255,255,255,0.78))
 *   Gold : gold600 액센트 (아바타 테두리, 라벨, 로그아웃)
 *   Cream: cream50 바닥 배경
 *   Typo : Typography.h2/body/label/btn
 *
 * 비즈니스 로직 보존 (변경 금지):
 *   - getProfile() → profile 상태
 *   - useFocusEffect 로드
 *   - SecureStore.deleteItemAsync("access_token" / "refresh_token")
 *   - notifyAuthChange(false)
 *   - handleLogout Alert
 *
 * 토큰 규칙:
 *   - C.xxx alias (StyleSheet 내 HEX 0건)
 *   - wp/hp/fp 반응형 적용
 */

import React, { useState, useCallback } from "react";
import {
  View, Text, StyleSheet, TouchableOpacity,
  Alert, ActivityIndicator, ScrollView, StatusBar,
} from "react-native";

import { LinearGradient } from "expo-linear-gradient";
import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect, useNavigation } from "@react-navigation/native";

import { getProfile, clearTokens } from "../api/auth";
import { notifyAuthChange }        from "../store/authStore";
import _Colors from "../theme/colors";
const C = _Colors;
import { Spacing, Shadows, Typography, Radius } from "../theme/tokens";
import { Monument as M } from "../theme/monument";
import { ICONS } from "../constants/iconMap";
import { PlatformSafe, PlatformPress } from "../theme/platform";
import AppButton from "../components/AppButton";
import { useTranslation } from "react-i18next";
/* ── 정보 행 컴포넌트 ────────────────────────────────────────────── */
function InfoRow({ icon, label, value }) {
  return (
    <View style={S.infoRow}>
      <View style={S.infoIconWrap}>
        <Ionicons name={icon} size={15} color={C.gold600} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={S.infoLabel}>{label}</Text>
        <Text style={S.infoValue} numberOfLines={1}>{value || "-"}</Text>
      </View>
    </View>
  );
}

/* ── 메인 ────────────────────────────────────────────────────────── */
export default function ProfileScreen() {
  const { t } = useTranslation();
  const navigation = useNavigation();
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);

  // ── 비즈니스 로직 보존 ──────────────────────────────────────────
  const load = useCallback(async () => {
    try { setProfile(await getProfile()); }
    catch {}
    finally { setLoading(false); }
  }, []);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  const handleLogout = () => {
    Alert.alert(t("profile.logout"), t("profile.logoutConfirm"), [
      { text: t("common.cancel"), style: "cancel" },
      {
        text: t("profile.logout"), style: "destructive",
        onPress: async () => {
          await clearTokens();
          notifyAuthChange(false);
        },
      },
    ]);
  };

  const formatDate = (d) => {
    if (!d) return "-";
    return d.replace(/-/g, ". ");
  };
  // ── 비즈니스 로직 끝 ────────────────────────────────────────────

  const initial = (profile?.name || "U")[0].toUpperCase();

  if (loading) {
    return (
      <View style={S.root}>
        <LinearGradient
          colors={M.hero}
          locations={[0, 0.5, 1]}
          style={StyleSheet.absoluteFillObject}
        />
        <View style={S.loadingCenter}>
          <ActivityIndicator size="large" color={C.gold600} />
        </View>
      </View>
    );
  }

  return (
    <View style={S.root}>
      <StatusBar barStyle="light-content" backgroundColor={M.bg} />

      {/* ── Layer 1: HERO — navy LG + 보케 ── */}
      <LinearGradient
        colors={M.hero}
        locations={[0, 0.5, 1]}
        style={S.hero}
      >
        {/* 보케 오버레이 0.18 */}
        <View style={S.bokeh} pointerEvents="none">
          {[...Array(6)].map((_, i) => (
            <View key={i} style={[S.bokehDot, {
              width: [38,57,76,95,115,133][i] || 76,
              height: [38,57,76,95,115,133][i] || 76,
              top: [-19,-2,15,32,50,67][i]||0,
              left: [19, 124, 76, 86, 134, 48][i] || 76,
              opacity: 0.18,
            }]} />
          ))}
        </View>

        {/* 헤더 타이틀 */}
        <Text style={S.heroTitle}>{t("profile.title")}</Text>
        <Text style={S.heroSub}>{t("profile.subtitle")}</Text>

        {/* 아바타 — 글래스 원형 */}
        <View style={S.avatarRing}>
          <View style={S.avatar}>
            <Text style={S.avatarText}>{initial}</Text>
          </View>
        </View>
      </LinearGradient>

      {/* ── Layer 2: GLASS CARD + CREAM BODY ── */}
      <ScrollView
        style={S.body}
        contentContainerStyle={S.bodyContent}
        showsVerticalScrollIndicator={false}
      >
        {/* 이름 + 아이디 */}
        <Text style={S.profileName}>{profile?.name || "-"}</Text>
        <Text style={S.profileId}>@{profile?.login_id || "-"}</Text>

        {/* 정보 글래스 카드 */}
        <View style={S.glassCard}>
          <Text style={S.cardSectionTitle}>{t("profile.accountInfo")}</Text>

          <InfoRow
            icon={ICONS.mail}
            label={t("profile.email")}
            value={profile?.email}
          />
          <InfoRow
            icon="phone-portrait-outline"
            label={t("profile.phone")}
            value={profile?.phone}
          />
          <InfoRow
            icon="calendar-outline"
            label={t("profile.joinDate")}
            value={formatDate(profile?.created_at?.slice(0, 10))}
          />
        </View>

        {/* 알림함 */}
        <TouchableOpacity
          style={S.settingsBtn}
          onPress={() => navigation.navigate("Notices")}
          activeOpacity={PlatformPress.activeOpacity}
          accessibilityRole="button"
          accessibilityLabel={t("notices.title")}
        >
          <Ionicons name="notifications-outline" size={18} color={C.gold600} />
          <Text style={S.settingsBtnText}>{t("notices.title")}</Text>
          <Ionicons name={ICONS.arrowForward} size={16} color={M.textMuted} style={{ marginLeft: "auto" }} />
        </TouchableOpacity>

        {/* 포인트 */}
        <TouchableOpacity
          style={S.settingsBtn}
          onPress={() => navigation.navigate("Points")}
          activeOpacity={PlatformPress.activeOpacity}
          accessibilityRole="button"
          accessibilityLabel={t("settings.points")}
        >
          <Ionicons name="wallet-outline" size={18} color={C.gold600} />
          <Text style={S.settingsBtnText}>{t("settings.points")}</Text>
          <Ionicons name={ICONS.arrowForward} size={16} color={M.textMuted} style={{ marginLeft: "auto" }} />
        </TouchableOpacity>

        {/* 요금제 */}
        <TouchableOpacity
          style={S.settingsBtn}
          onPress={() => navigation.navigate("Pricing")}
          activeOpacity={PlatformPress.activeOpacity}
          accessibilityRole="button"
          accessibilityLabel={t("settings.pricing")}
        >
          <Ionicons name="pricetag-outline" size={18} color={C.gold600} />
          <Text style={S.settingsBtnText}>{t("settings.pricing")}</Text>
          <Ionicons name={ICONS.arrowForward} size={16} color={M.textMuted} style={{ marginLeft: "auto" }} />
        </TouchableOpacity>

        {/* 일촌 */}
        <TouchableOpacity
          style={S.settingsBtn}
          onPress={() => navigation.navigate("Ilchon")}
          activeOpacity={PlatformPress.activeOpacity}
          accessibilityRole="button"
          accessibilityLabel={t("ilchon.title")}
        >
          <Ionicons name="people-outline" size={18} color={C.gold600} />
          <Text style={S.settingsBtnText}>{t("ilchon.title")}</Text>
          <Ionicons name={ICONS.arrowForward} size={16} color={M.textMuted} style={{ marginLeft: "auto" }} />
        </TouchableOpacity>

        {/* 설정 진입 */}
        <TouchableOpacity
          style={S.settingsBtn}
          onPress={() => navigation.navigate("Settings")}
          activeOpacity={PlatformPress.activeOpacity}
          accessibilityRole="button"
          accessibilityLabel={t("profile.settings")}
        >
          <Ionicons name={ICONS.settings} size={18} color={C.gold600} />
          <Text style={S.settingsBtnText}>{t("profile.settings")}</Text>
          <Ionicons name={ICONS.arrowForward} size={16} color={M.textMuted} style={{ marginLeft: "auto" }} />
        </TouchableOpacity>

        {/* 로그아웃 버튼 */}
        <AppButton
          title={t("profile.logout")}
          variant="danger"
          onPress={handleLogout}
          style={S.logoutBtn}
          leftIcon={<Ionicons name="log-out-outline" size={19} color={C.danger} />}
          accessibilityLabel={t("profile.logout")}
        />

        <View style={{ height: PlatformSafe.bottom + 60 }} />
      </ScrollView>
    </View>
  );
}

/* ── StyleSheet ───────────────────────────────────────────────────── */
const _hp24 = 23;
const _hp32 = 31;
const _hp64 = 61;
const _wp36 = 34;
const _wp84 = 80;
const _wp96 = 92;

const S = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: M.bg,
  },
  loadingCenter: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },

  // ── Layer 1: HERO ──────────────────────────────────────────────
  hero: {
    paddingTop: PlatformSafe.top,
    paddingBottom: _hp64,
    alignItems: "center",
    overflow: "hidden",
    position: "relative",
  },
  bokeh: {
    ...StyleSheet.absoluteFillObject,
    overflow: "hidden",
  },
  bokehDot: {
    position: "absolute",
    borderRadius: Radius.full,
    backgroundColor: C.gold600,
  },
  heroTitle: {
    ...Typography.h2,
    color: C.cream100,
    marginBottom: Spacing.xs,
  },
  heroSub: {
    ...Typography.label,
    color: C.gold600,
    letterSpacing: 1.5,
    marginBottom: _hp24,
  },

  // 아바타
  avatarRing: {
    width: _wp96,
    height: _wp96,
    borderRadius: Radius.full,
    borderWidth: 2,
    borderColor: C.gold600,
    backgroundColor: M.panelStrong,
    alignItems: "center",
    justifyContent: "center",
    ...Shadows.gold,
  },
  avatar: {
    width: _wp84,
    height: _wp84,
    borderRadius: Radius.full,
    backgroundColor: "rgba(199,166,91,0.15)",
    alignItems: "center",
    justifyContent: "center",
  },
  avatarText: {
    ...Typography.h1,
    color: C.gold600,
  },

  // ── Layer 2: BODY ───────────────────────────────────────────────
  body: {
    flex: 1,
    backgroundColor: M.bg,
    marginTop: -31,
    borderTopLeftRadius: Radius.xl,
    borderTopRightRadius: Radius.xl,
  },
  bodyContent: {
    paddingTop: _hp24,
    paddingHorizontal: Spacing.xl,
    alignItems: "center",
  },

  profileName: {
    ...Typography.h3,
    color: M.text,
    marginBottom: Spacing.xs,
  },
  profileId: {
    ...Typography.label,
    color: M.textMuted,
    marginBottom: _hp24,
  },

  // 글래스 카드
  glassCard: {
    width: "100%",
    backgroundColor: M.panel,
    borderRadius: Radius.card,
    borderWidth: 1,
    borderColor: M.panelBorder,
    padding: Spacing.xl,
    marginBottom: Spacing.xl,
    
  },
  cardSectionTitle: {
    ...Typography.label,
    color: C.gold600,
    letterSpacing: 0.8,
    marginBottom: Spacing.lg,
  },

  // 정보 행
  infoRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: Spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: M.divider,
  },
  infoIconWrap: {
    width: _wp36,
    height: _wp36,
    borderRadius: Radius.sm,
    backgroundColor: "rgba(199,166,91,0.08)",
    alignItems: "center",
    justifyContent: "center",
    marginRight: Spacing.md,
  },
  infoLabel: {
    ...Typography.caption,
    color: M.textMuted,
    marginBottom: 2,
  },
  infoValue: {
    ...Typography.body,
    color: M.text,
  },

  // 설정 진입
  settingsBtn: {
    width: "100%",
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1,
    borderColor: M.panelBorder,
    borderRadius: Radius.button,
    paddingVertical: Spacing.lg,
    paddingHorizontal: Spacing.xl,
    gap: Spacing.sm,
    backgroundColor: M.panel,
    marginBottom: Spacing.md,
    
  },
  settingsBtnText: {
    ...Typography.btn,
    color: M.text,
  },

  // 로그아웃
  logoutBtn: {
    width: "100%",
  },
});
