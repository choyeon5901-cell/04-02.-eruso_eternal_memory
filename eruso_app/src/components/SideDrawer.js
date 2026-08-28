/**
 * SideDrawer — 좌측 햄버거 메뉴 (하단 탭과 동일 목적지)
 */
import React, { useEffect, useRef } from "react";
import {
  View, Text, TouchableOpacity, StyleSheet, Modal,
  Animated, Dimensions, Pressable, Platform, StatusBar,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useTranslation } from "react-i18next";
import { ICONS } from "../constants/iconMap";
import _Colors from "../theme/colors";

const C = _Colors;
const DRAWER_W = Math.min(Dimensions.get("window").width * 0.78, 300);

const MENU_ITEMS = [
  { id: "Home",       labelKey: "nav.home",       icon: "home" },
  { id: "PublicWall", labelKey: "nav.publicWall", icon: "grid" },
  { id: "Profile",    labelKey: "nav.profile",    icon: "user" },
];

const EXTRA_ITEMS = [
  { id: "Pricing",  labelKey: "nav.pricing",  icon: "calendar", stack: true },
  { id: "Settings", labelKey: "nav.settings", icon: "settings", stack: true },
];

export default function SideDrawer({ visible, onClose, navigation, activeTab = "Home" }) {
  const { t } = useTranslation();
  const slide = useRef(new Animated.Value(-DRAWER_W)).current;
  const dim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (visible) {
      Animated.parallel([
        Animated.timing(slide, { toValue: 0, duration: 260, useNativeDriver: true }),
        Animated.timing(dim, { toValue: 1, duration: 260, useNativeDriver: true }),
      ]).start();
    } else {
      Animated.parallel([
        Animated.timing(slide, { toValue: -DRAWER_W, duration: 220, useNativeDriver: true }),
        Animated.timing(dim, { toValue: 0, duration: 220, useNativeDriver: true }),
      ]).start();
    }
  }, [visible, slide, dim]);

  const goTab = (name) => {
    onClose?.();
    // 하단 탭과 동기화 — 동일 스크린 이름
    navigation.navigate(name);
  };

  const goStack = (name) => {
    onClose?.();
    const parent = navigation.getParent?.();
    if (parent) parent.navigate(name);
    else navigation.navigate(name);
  };

  return (
    <Modal visible={visible} transparent animationType="none" onRequestClose={onClose}>
      <View style={S.root}>
        <Animated.View style={[S.dim, { opacity: dim }]}>
          <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        </Animated.View>

        <Animated.View style={[S.panel, { transform: [{ translateX: slide }] }]}>
          <View style={S.panelHeader}>
          <Text style={S.panelBrand}>이루소</Text>
          <Text style={S.panelSub}>eternal memory</Text>
          </View>

          {MENU_ITEMS.map((item) => {
            const active = activeTab === item.id;
            return (
              <TouchableOpacity
                key={item.id}
                style={[S.item, active && S.itemActive]}
                onPress={() => goTab(item.id)}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
              >
                <Ionicons
                  name={
                    item.id === "PublicWall"
                      ? "grid-outline"
                      : ICONS[item.icon] || "ellipse-outline"
                  }
                  size={24}
                  color={active ? C.gold600 : C.cream100}
                />
                <Text style={[S.itemText, active && S.itemTextActive]}>
                  {t(item.labelKey)}
                </Text>
              </TouchableOpacity>
            );
          })}

          <View style={S.divider} />

          {EXTRA_ITEMS.map((item) => (
            <TouchableOpacity
              key={item.id}
              style={S.item}
              onPress={() => goStack(item.id)}
              accessibilityRole="button"
            >
              <Ionicons
                name={ICONS[item.icon] || "ellipse-outline"}
                size={24}
                color={C.cream100}
              />
              <Text style={S.itemText}>
                {t(item.labelKey, {
                  defaultValue: item.id === "Pricing" ? "요금제" : "설정",
                })}
              </Text>
            </TouchableOpacity>
          ))}
        </Animated.View>
      </View>
    </Modal>
  );
}

const S = StyleSheet.create({
  root: {
    flex: 1,
    flexDirection: "row",
  },
  dim: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(15,26,46,0.55)",
  },
  panel: {
    width: DRAWER_W,
    height: "100%",
    backgroundColor: "#05080f",
    paddingTop: Platform.OS === "android" ? (StatusBar.currentHeight || 24) + 16 : 56,
    paddingHorizontal: 16,
    paddingBottom: 32,
    borderRightWidth: StyleSheet.hairlineWidth,
    borderRightColor: "rgba(199,166,91,0.28)",
  },
  panelHeader: {
    marginBottom: 24,
    paddingBottom: 16,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: "rgba(199,166,91,0.22)",
    alignItems: "center",
  },
  panelBrand: {
    fontSize: 22,
    fontWeight: "800",
    color: C.cream50,
    letterSpacing: 1.2,
    textAlign: "center",
    lineHeight: 28,
  },
  panelSub: {
    marginTop: 6,
    fontSize: 11,
    color: C.gold500,
    letterSpacing: 1.6,
    textTransform: "uppercase",
    textAlign: "center",
    lineHeight: 16,
  },
  item: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "flex-start",
    gap: 14,
    minHeight: 56,
    paddingVertical: 14,
    paddingHorizontal: 12,
    borderRadius: 2,
    marginBottom: 4,
  },
  itemActive: {
    backgroundColor: "rgba(199,166,91,0.14)",
  },
  itemText: {
    fontSize: 16,
    fontWeight: "500",
    color: "rgba(245,241,232,0.88)",
    letterSpacing: -0.2,
    lineHeight: 22,
  },
  itemTextActive: {
    color: C.gold600,
    fontWeight: "700",
  },
  divider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: "rgba(245,241,232,0.16)",
    marginVertical: 14,
  },
});
