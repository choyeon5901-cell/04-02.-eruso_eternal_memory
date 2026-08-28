/**
 * HomeScreen — D/E/F 컨셉 UX
 * 홈 = 추모관 입장 화면 → Enter memorial → MemorialDetail
 * (조밀한 슬롯 리스트 폐기)
 */
import React, { useState, useCallback, useEffect, useMemo } from "react";
import {
  View, Text, TouchableOpacity, StyleSheet, Image,
  RefreshControl, Alert, Platform, StatusBar, ScrollView,
  Dimensions, Modal, Pressable,
} from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect } from "@react-navigation/native";
import { useTranslation } from "react-i18next";
import AsyncStorage from "@react-native-async-storage/async-storage";

import { getMyMemorials } from "../api/memorial";
import { getUser } from "../api/auth";
import { BASE_URL } from "../api/client";
import client from "../api/client";
import { onMemorialChange } from "../store/memorialStore";
import SideDrawer from "../components/SideDrawer";
import {
  DEFAULT_HOME_PRESENTATION,
  resolveHomePresentation,
  ALLOWED_HOME_PRESENTATION_IDS,
  HOME_PRESENTATIONS,
} from "../data/homePresentations";
import _Colors from "../theme/colors";

const C = _Colors;
const CHRYS_SOFT = require("../assets/brand/chrysanthemum-soft.png");
const { width: SW, height: SH } = Dimensions.get("window");
const PRES_KEY = "eruso_home_presentation";

const ROOM_LIMITS = {
  FREE: 1,
  PRESERVE: 1,
  SHARE: 5,
  ETERNAL: 10,
};

function resolveImg(item) {
  const u = item?.image_url || item?.portrait_url || item?.bg_image_url;
  if (!u) return null;
  return u.startsWith("http") ? u : `${BASE_URL}/${u.replace(/^\//, "")}`;
}

function formatYear(d) {
  if (!d) return null;
  const s = String(d);
  const m = s.match(/(\d{4})/);
  return m ? m[1] : null;
}

function memorialName(m, t) {
  return (
    m?.title ||
    m?.memorial_name ||
    m?.deceased_name ||
    m?.deceased?.name ||
    t("common.memorial")
  );
}

function memorialYears(m) {
  const b =
    formatYear(m?.birth_date) ||
    formatYear(m?.deceased?.birth_date);
  const d =
    formatYear(m?.death_date) ||
    formatYear(m?.deceased?.death_date);
  if (b && d) return `${b}  —  ${d}`;
  if (d) return d;
  if (b) return b;
  return null;
}

export default function HomeScreen({ navigation }) {
  const { t } = useTranslation();
  const [memorials, setMemorials] = useState([]);
  const [planCode, setPlanCode] = useState("FREE");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [featuredIdx, setFeaturedIdx] = useState(0);
  const [presentationId, setPresentationId] = useState(DEFAULT_HOME_PRESENTATION);
  const [stylePickerOpen, setStylePickerOpen] = useState(false);

  const roomLimit = ROOM_LIMITS[planCode] || 1;
  const presentation = resolveHomePresentation(presentationId);

  const load = useCallback(async () => {
    try {
      const [res] = await Promise.all([getMyMemorials(), getUser()]);
      const list = Array.isArray(res) ? res : (res?.memorials ?? []);
      setMemorials(list);
      setLoadError(null);
      setFeaturedIdx((i) => (list.length ? Math.min(i, list.length - 1) : 0));
      try {
        const sub = await client.get("/v1/me/subscription");
        const code = (sub?.data?.plan_code || sub?.data?.plan?.code || "FREE").toUpperCase();
        setPlanCode(code in ROOM_LIMITS ? code : "FREE");
      } catch {
        setPlanCode("FREE");
      }
    } catch (e) {
      setLoadError(
        e?.response?.data?.detail?.message ||
        e?.response?.data?.detail ||
        e?.message ||
        t("home.loadFailed"),
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [t]);

  useFocusEffect(useCallback(() => { load(); }, [load]));
  useEffect(() => {
    const unsub = onMemorialChange(() => load());
    return () => unsub?.();
  }, [load]);

  useEffect(() => {
    (async () => {
      try {
        const saved = await AsyncStorage.getItem(PRES_KEY);
        if (saved && ALLOWED_HOME_PRESENTATION_IDS.includes(saved)) {
          setPresentationId(saved);
        }
      } catch {}
    })();
  }, []);

  const canCreate = memorials.length < roomLimit;
  const featured = memorials[featuredIdx] || null;
  const imgUri = featured ? resolveImg(featured) : null;
  const name = featured ? memorialName(featured, t).replace(/^故\s*/, "") : "";
  const years = featured ? memorialYears(featured) : null;

  const handleCreate = () => {
    if (!canCreate) {
      Alert.alert(
        t("createMemorial.limitTitle", { defaultValue: "요금제 한도" }),
        t("home.roomLimitMessage", {
          defaultValue: `현재 요금제(${planCode})는 추모관 ${roomLimit}개까지 만들 수 있습니다.`,
          plan: planCode,
          limit: roomLimit,
        }),
        [
          { text: t("common.cancel"), style: "cancel" },
          {
            text: t("createMemorial.goPricing", { defaultValue: "요금제 보기" }),
            onPress: () => navigation.getParent()?.navigate("Pricing"),
          },
        ],
      );
      return;
    }
    navigation.navigate("CreateMemorial");
  };

  const enterMemorial = () => {
    if (!featured) return;
    navigation.navigate("MemorialDetail", { memorial: featured });
  };

  const selectPresentation = async (id) => {
    const next = resolveHomePresentation(id).id;
    setPresentationId(next);
    setStylePickerOpen(false);
    try { await AsyncStorage.setItem(PRES_KEY, next); } catch {}
  };

  const navTop = Platform.OS === "android"
    ? (StatusBar.currentHeight ?? 24) + 8
    : 52;

  const bottomPad = Platform.OS === "ios" ? 110 : 100;

  if (loading) {
    return (
      <View style={S.root}>
        <View style={S.loadingWrap}>
          <Text style={S.brandMark}>ERUSO</Text>
        </View>
      </View>
    );
  }

  const header = (
    <View style={[S.header, { paddingTop: navTop }]} pointerEvents="box-none">
      <TouchableOpacity
        style={S.menuBtn}
        onPress={() => setDrawerOpen(true)}
        accessibilityRole="button"
        accessibilityLabel={t("home.openMenuA11y", { defaultValue: "메뉴 열기" })}
        hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
      >
        <Ionicons name="menu" size={28} color="#fff" />
      </TouchableOpacity>
      <Text style={S.headerBrand}>ERUSO</Text>
      <TouchableOpacity
        style={S.menuBtn}
        onPress={() => setStylePickerOpen(true)}
        accessibilityRole="button"
        accessibilityLabel={t("homePresentation.changeA11y", { defaultValue: "홈 스타일" })}
        hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
      >
        <Ionicons name="options-outline" size={26} color="rgba(255,255,255,0.85)" />
      </TouchableOpacity>
    </View>
  );

  const enterCta = (
    <EnterCta
      label={t("homePresentation.enterShort")}
      onPress={enterMemorial}
      accessibilityLabel={t("homePresentation.enterA11y")}
    />
  );

  /* ── Empty ── */
  if (!featured) {
    return (
      <View style={S.root}>
        <StatusBar barStyle="light-content" translucent backgroundColor="transparent" />
        <LinearGradient colors={["#070b12", "#121a28", "#1a2744"]} style={StyleSheet.absoluteFill} />
        <Image source={CHRYS_SOFT} style={S.chrys} resizeMode="contain" />
        {header}
        <View style={[S.emptyBody, { paddingBottom: bottomPad }]}>
          <Text style={S.whisper}>{t("homePresentation.inMemoriam")}</Text>
          <Text style={S.emptyTitle}>{t("homePresentation.emptyTitle")}</Text>
          <Text style={S.emptySub}>{t("homePresentation.emptySub")}</Text>
          <TouchableOpacity style={S.enterBtn} onPress={handleCreate} activeOpacity={0.85}>
            <Text style={S.enterBtnTxt}>{t("home.createMemorial")}</Text>
          </TouchableOpacity>
        </View>
        <SideDrawer
          visible={drawerOpen}
          onClose={() => setDrawerOpen(false)}
          navigation={navigation}
          activeTab="Home"
        />
        <StylePicker
          visible={stylePickerOpen}
          currentId={presentationId}
          onClose={() => setStylePickerOpen(false)}
          onSelect={selectPresentation}
          t={t}
        />
      </View>
    );
  }

  /* ── D Monument ── */
  if (presentation.id === "monument") {
    return (
      <View style={S.root}>
        <StatusBar barStyle="light-content" translucent backgroundColor="transparent" />
        {imgUri ? (
          <Image source={{ uri: imgUri }} style={StyleSheet.absoluteFill} resizeMode="cover" />
        ) : (
          <LinearGradient colors={["#1a2838", "#0a1018", "#05080f"]} style={StyleSheet.absoluteFill} />
        )}
        <LinearGradient
          colors={["rgba(5,8,15,0.35)", "rgba(5,8,15,0.2)", "rgba(5,8,15,0.55)", "rgba(5,8,15,0.96)"]}
          locations={[0, 0.28, 0.62, 1]}
          style={StyleSheet.absoluteFill}
        />
        {header}
        <ScrollView
          contentContainerStyle={[S.monumentBody, { paddingBottom: bottomPad }]}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} tintColor="#fff" />
          }
        >
          <View style={{ flex: 1 }} />
          <View style={S.goldRule} />
          <Text style={S.whisper}>{t("homePresentation.inMemoriam")}</Text>
          <Text style={S.heroName}>{name}</Text>
          {years ? <Text style={S.heroYears}>{years}</Text> : null}
          {enterCta}
          <Pager
            count={memorials.length}
            index={featuredIdx}
            onChange={setFeaturedIdx}
            onCreate={canCreate ? handleCreate : null}
            t={t}
          />
        </ScrollView>
        {loadError ? <ErrorBanner msg={loadError} onRetry={() => { setLoading(true); load(); }} t={t} /> : null}
        <SideDrawer visible={drawerOpen} onClose={() => setDrawerOpen(false)} navigation={navigation} activeTab="Home" />
        <StylePicker visible={stylePickerOpen} currentId={presentationId} onClose={() => setStylePickerOpen(false)} onSelect={selectPresentation} t={t} />
      </View>
    );
  }

  /* ── F Cathedral ── */
  if (presentation.id === "cathedral") {
    return (
      <View style={S.root}>
        <StatusBar barStyle="light-content" translucent backgroundColor="transparent" />
        {imgUri ? (
          <Image source={{ uri: imgUri }} style={StyleSheet.absoluteFill} resizeMode="cover" />
        ) : (
          <LinearGradient colors={["#060910", "#0c1420", "#060910"]} style={StyleSheet.absoluteFill} />
        )}
        <LinearGradient
          colors={["rgba(6,9,16,0.55)", "rgba(6,9,16,0.25)", "rgba(6,9,16,0.75)", "#060910"]}
          style={StyleSheet.absoluteFill}
        />
        <View style={S.sideShade} pointerEvents="none" />
        {header}
        <View style={[S.cathedralCenter, { paddingBottom: bottomPad }]}>
          <View style={S.vertGold} />
          <Text style={S.whisper}>{t("homePresentation.eternal")}</Text>
          <Text style={S.heroNameCenter}>{name}</Text>
          {years ? <Text style={S.heroYears}>{years}</Text> : null}
          {enterCta}
          <Pager count={memorials.length} index={featuredIdx} onChange={setFeaturedIdx} onCreate={canCreate ? handleCreate : null} t={t} />
        </View>
        <SideDrawer visible={drawerOpen} onClose={() => setDrawerOpen(false)} navigation={navigation} activeTab="Home" />
        <StylePicker visible={stylePickerOpen} currentId={presentationId} onClose={() => setStylePickerOpen(false)} onSelect={selectPresentation} t={t} />
      </View>
    );
  }

  /* ── E Gallery (same dark chrome as Monument / Cathedral) ── */
  return (
    <View style={S.root}>
      <StatusBar barStyle="light-content" translucent backgroundColor="transparent" />
      <LinearGradient colors={["#070b12", "#0e1420", "#05080f"]} style={StyleSheet.absoluteFill} />
      {header}
      <ScrollView
        contentContainerStyle={{ paddingBottom: bottomPad, paddingHorizontal: 20 }}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} tintColor="#fff" />
        }
      >
        <Text style={S.galleryTitle}>{t("homePresentation.galleryTitle")}</Text>
        <TouchableOpacity
          style={S.galleryFrame}
          onPress={enterMemorial}
          activeOpacity={0.92}
          accessibilityRole="button"
          accessibilityLabel={t("homePresentation.enterA11y")}
        >
          {imgUri ? (
            <Image source={{ uri: imgUri }} style={S.galleryImg} resizeMode="cover" />
          ) : (
            <View style={[S.galleryImg, S.galleryEmpty]}>
              <Ionicons name="flower-outline" size={40} color={C.gold600} />
            </View>
          )}
          <LinearGradient colors={["transparent", "rgba(0,0,0,0.78)"]} style={S.galleryCap}>
            <Text style={S.galleryName}>{name}</Text>
            {years ? <Text style={S.galleryYears}>{years}</Text> : null}
          </LinearGradient>
        </TouchableOpacity>
        <Text style={S.collectionLabel}>
          {t("homePresentation.collection", { n: featuredIdx + 1 })}
        </Text>
        {enterCta}
        {canCreate ? (
          <TouchableOpacity
            onPress={handleCreate}
            style={S.secondaryLink}
            accessibilityRole="button"
            hitSlop={{ top: 12, bottom: 12, left: 8, right: 8 }}
          >
            <Text style={S.secondaryLinkTxt}>{t("homePresentation.newRoom")}</Text>
          </TouchableOpacity>
        ) : null}
        <Pager count={memorials.length} index={featuredIdx} onChange={setFeaturedIdx} onCreate={null} t={t} />
      </ScrollView>
      <SideDrawer visible={drawerOpen} onClose={() => setDrawerOpen(false)} navigation={navigation} activeTab="Home" />
      <StylePicker visible={stylePickerOpen} currentId={presentationId} onClose={() => setStylePickerOpen(false)} onSelect={selectPresentation} t={t} />
    </View>
  );
}

function EnterCta({ label, onPress, accessibilityLabel }) {
  return (
    <TouchableOpacity
      style={S.enterCta}
      onPress={onPress}
      activeOpacity={0.85}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel || label}
    >
      <Text style={S.enterCtaTxt}>{label}</Text>
    </TouchableOpacity>
  );
}

function Pager({ count, index, onChange, onCreate, t }) {
  if (count <= 1 && !onCreate) return null;
  return (
    <View style={S.pager}>
      {Array.from({ length: count }).map((_, i) => (
        <TouchableOpacity
          key={i}
          onPress={() => onChange(i)}
          style={S.dotHit}
          hitSlop={{ top: 12, bottom: 12, left: 8, right: 8 }}
          accessibilityRole="button"
          accessibilityState={{ selected: i === index }}
        >
          <View style={[S.dot, i === index && S.dotOn]} />
        </TouchableOpacity>
      ))}
      {onCreate ? (
        <TouchableOpacity
          onPress={onCreate}
          style={S.pagerAdd}
          hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
          accessibilityRole="button"
        >
          <Text style={S.pagerAddTxt}>{t("homePresentation.addShort")}</Text>
        </TouchableOpacity>
      ) : null}
    </View>
  );
}

function StylePicker({ visible, currentId, onClose, onSelect, t }) {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={S.dim} onPress={onClose}>
        <View style={S.sheet}>
          <Text style={S.sheetTitle}>{t("homePresentation.pickerTitle")}</Text>
          {HOME_PRESENTATIONS.filter((p) => p.available !== false).map((p) => {
            const on = p.id === currentId;
            return (
              <TouchableOpacity
                key={p.id}
                style={[S.sheetRow, on && S.sheetRowOn]}
                onPress={() => onSelect(p.id)}
                accessibilityRole="button"
                accessibilityState={{ selected: on }}
              >
                <View style={{ flex: 1 }}>
                  <Text style={[S.sheetName, on && { color: C.gold600 }]}>{t(p.nameKey)}</Text>
                  <Text style={S.sheetDesc}>{t(p.descKey)}</Text>
                </View>
                {on ? <Ionicons name="checkmark" size={22} color={C.gold600} /> : null}
              </TouchableOpacity>
            );
          })}
          <TouchableOpacity style={S.sheetCancel} onPress={onClose} accessibilityRole="button">
            <Text style={S.sheetCancelTxt}>{t("common.cancel")}</Text>
          </TouchableOpacity>
        </View>
      </Pressable>
    </Modal>
  );
}

function ErrorBanner({ msg, onRetry, t }) {
  return (
    <View style={S.errorBanner}>
      <Text style={S.errorBannerText}>{String(msg)}</Text>
      <TouchableOpacity onPress={onRetry}>
        <Text style={S.errorRetry}>{t("common.retry")}</Text>
      </TouchableOpacity>
    </View>
  );
}

const S = StyleSheet.create({
  root: { flex: 1, backgroundColor: "#05080f" },
  loadingWrap: { flex: 1, alignItems: "center", justifyContent: "center" },
  brandMark: { color: "#C7A65B", letterSpacing: 6, fontSize: 14, fontWeight: "600" },
  chrys: {
    position: "absolute", left: -40, top: 100, width: 260, height: 260, opacity: 0.22,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 10,
    paddingBottom: 8,
    zIndex: 5,
  },
  menuBtn: {
    width: 48,
    height: 48,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 2,
    backgroundColor: "rgba(0,0,0,0.28)",
  },
  headerBrand: {
    color: "rgba(255,255,255,0.92)",
    fontSize: 13,
    letterSpacing: 4,
    fontWeight: "700",
  },
  monumentBody: {
    flexGrow: 1,
    paddingHorizontal: 24,
    justifyContent: "flex-end",
    minHeight: SH * 0.72,
  },
  goldRule: {
    width: 48, height: 1, backgroundColor: C.gold600, marginBottom: 18, opacity: 0.85,
  },
  whisper: {
    fontSize: 11,
    letterSpacing: 3,
    color: "rgba(212,192,154,0.9)",
    textTransform: "uppercase",
    marginBottom: 12,
    fontWeight: "500",
  },
  heroName: {
    fontSize: 40,
    color: "#f3eee3",
    fontWeight: "400",
    letterSpacing: -0.5,
    marginBottom: 10,
  },
  heroNameCenter: {
    fontSize: 40,
    color: "#f3eee3",
    fontWeight: "400",
    textAlign: "center",
    marginBottom: 12,
  },
  heroYears: {
    fontSize: 14,
    letterSpacing: 2,
    color: "rgba(232,226,214,0.6)",
    marginBottom: 22,
    fontWeight: "300",
  },
  enterCta: {
    alignSelf: "stretch",
    width: "100%",
    minHeight: 72,
    paddingVertical: 22,
    paddingHorizontal: 24,
    marginTop: 20,
    marginBottom: 24,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1.5,
    borderColor: "rgba(199,166,91,0.7)",
    backgroundColor: "rgba(199,166,91,0.1)",
  },
  enterCtaTxt: {
    color: "#f3eee3",
    fontSize: 20,
    letterSpacing: 4,
    fontWeight: "600",
  },
  enterBtn: {
    marginTop: 20,
    alignSelf: "stretch",
    width: "100%",
    minHeight: 72,
    paddingVertical: 22,
    paddingHorizontal: 28,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1.5,
    borderColor: "rgba(184,151,79,0.7)",
    backgroundColor: "rgba(184,151,79,0.1)",
  },
  enterBtnTxt: {
    color: "#f3eee3",
    letterSpacing: 2,
    fontSize: 17,
    fontWeight: "600",
  },
  emptyBody: {
    flex: 1, alignItems: "center", justifyContent: "center", paddingHorizontal: 32,
  },
  emptyTitle: {
    fontSize: 26, color: "#f3eee3", textAlign: "center", marginBottom: 10, fontWeight: "400",
  },
  emptySub: {
    fontSize: 15, color: "rgba(243,238,227,0.55)", textAlign: "center", lineHeight: 22,
  },

  cathedralCenter: {
    flex: 1, alignItems: "center", justifyContent: "center", paddingHorizontal: 24,
  },
  vertGold: {
    width: 1, height: 48,
    backgroundColor: C.gold600, marginBottom: 24, opacity: 0.7,
  },
  sideShade: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "transparent",
    borderLeftWidth: 28,
    borderRightWidth: 28,
    borderColor: "rgba(0,0,0,0.35)",
  },

  galleryTitle: {
    fontSize: 32,
    color: "#f3eee3",
    fontWeight: "400",
    lineHeight: 40,
    marginBottom: 18,
    marginTop: 8,
  },
  galleryFrame: {
    height: SH * 0.42,
    backgroundColor: "#0c1018",
    overflow: "hidden",
    borderWidth: 1,
    borderColor: "rgba(199,166,91,0.28)",
  },
  galleryImg: { width: "100%", height: "100%" },
  galleryEmpty: { alignItems: "center", justifyContent: "center" },
  galleryCap: {
    position: "absolute", left: 0, right: 0, bottom: 0,
    paddingHorizontal: 18, paddingBottom: 16, paddingTop: 40,
  },
  galleryName: { color: "#fff", fontSize: 26, fontWeight: "400", marginBottom: 4 },
  galleryYears: { color: "rgba(212,192,154,0.9)", fontSize: 13, letterSpacing: 1 },
  collectionLabel: {
    fontSize: 13, letterSpacing: 1.5, color: "rgba(243,238,227,0.5)",
    textTransform: "uppercase", marginTop: 16, marginBottom: 14,
  },
  secondaryLink: {
    alignSelf: "center",
    paddingVertical: 14,
    marginBottom: 4,
  },
  secondaryLinkTxt: {
    fontSize: 15, color: "rgba(243,238,227,0.75)",
    textDecorationLine: "underline",
    fontWeight: "600",
  },

  pager: {
    flexDirection: "row", alignItems: "center", justifyContent: "center",
    gap: 4, marginTop: 12,
  },
  dotHit: {
    width: 36, height: 36, alignItems: "center", justifyContent: "center",
  },
  dot: {
    width: 10, height: 10, borderRadius: 2, backgroundColor: "rgba(255,255,255,0.28)",
  },
  dotOn: { backgroundColor: C.gold600, width: 22, borderRadius: 2 },
  pagerAdd: {
    marginLeft: 6,
    minHeight: 40,
    paddingHorizontal: 12,
    justifyContent: "center",
  },
  pagerAddTxt: { color: C.gold600, fontSize: 15, letterSpacing: 0.5, fontWeight: "700" },

  dim: { flex: 1, backgroundColor: "rgba(0,0,0,0.6)", justifyContent: "flex-end" },
  sheet: {
    backgroundColor: "#05080f",
    borderTopWidth: 1,
    borderTopColor: "rgba(199,166,91,0.28)",
    paddingHorizontal: 18, paddingTop: 20, paddingBottom: Platform.OS === "ios" ? 36 : 22,
  },
  sheetTitle: { color: "#f3eee3", fontSize: 18, fontWeight: "700", marginBottom: 8 },
  sheetRow: {
    flexDirection: "row", alignItems: "center",
    minHeight: 64,
    paddingVertical: 14, borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: "rgba(255,255,255,0.08)",
  },
  sheetRowOn: { backgroundColor: "rgba(199,166,91,0.08)", marginHorizontal: -8, paddingHorizontal: 8 },
  sheetName: { color: "#f3eee3", fontSize: 17, fontWeight: "600", marginBottom: 2 },
  sheetDesc: { color: "rgba(243,238,227,0.5)", fontSize: 13 },
  sheetCancel: { paddingVertical: 18, alignItems: "center", minHeight: 52 },
  sheetCancelTxt: { color: "rgba(243,238,227,0.5)", fontSize: 16 },

  errorBanner: {
    position: "absolute", left: 16, right: 16, top: 100,
    padding: 12, backgroundColor: "rgba(194,84,80,0.9)",
    flexDirection: "row", alignItems: "center", gap: 10, zIndex: 20,
  },
  errorBannerText: { flex: 1, color: "#fff", fontSize: 13 },
  errorRetry: { color: "#fff", fontWeight: "700", fontSize: 14 },
});
