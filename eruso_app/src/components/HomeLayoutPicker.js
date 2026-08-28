/**
 * HomeLayoutPicker — 추모관 홈 스타일 선택 (확장 가능 카탈로그)
 */
import React, { useEffect, useState } from "react";
import {
  Modal, View, Text, TouchableOpacity, StyleSheet,
  Pressable, ScrollView,
} from "react-native";
import { useTranslation } from "react-i18next";
import { Ionicons } from "@expo/vector-icons";
import {
  listSelectableHomeLayouts,
  listUpcomingHomeLayouts,
  resolveHomeLayout,
  DEFAULT_HOME_LAYOUT,
} from "../data/homeLayouts";
import _Colors from "../theme/colors";

const C = _Colors;

export default function HomeLayoutPicker({
  visible,
  currentId,
  onSelect,
  onClose,
}) {
  const { t } = useTranslation();
  const [selected, setSelected] = useState(currentId || DEFAULT_HOME_LAYOUT);
  const available = listSelectableHomeLayouts();
  const upcoming = listUpcomingHomeLayouts();

  useEffect(() => {
    if (visible) setSelected(resolveHomeLayout(currentId).id);
  }, [visible, currentId]);

  const apply = () => {
    onSelect?.(selected);
    onClose?.();
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={S.dim} onPress={onClose} />
      <View style={S.sheet}>
        <View style={S.handle} />
        <Text style={S.title}>{t("homeLayout.pickerTitle")}</Text>
        <Text style={S.sub}>{t("homeLayout.pickerSubMonument")}</Text>

        <ScrollView style={S.list} showsVerticalScrollIndicator={false}>
          {available.map((item) => {
            const on = selected === item.id;
            return (
              <TouchableOpacity
                key={item.id}
                style={[S.card, on && S.cardOn]}
                onPress={() => setSelected(item.id)}
                activeOpacity={0.85}
              >
                <View style={S.cardText}>
                  <Text style={[S.cardName, on && S.cardNameOn]}>
                    {t(item.nameKey)}
                  </Text>
                  <Text style={S.cardDesc}>{t(item.descKey)}</Text>
                </View>
                <View style={[S.check, on && S.checkOn]}>
                  {on ? <Ionicons name="checkmark" size={14} color="#111" /> : null}
                </View>
              </TouchableOpacity>
            );
          })}

          {upcoming.length > 0 ? (
            <>
              <Text style={S.soonLabel}>{t("homeLayout.comingSoon")}</Text>
              {upcoming.map((item) => (
                <View key={item.id} style={[S.card, S.cardSoon]}>
                  <View style={S.cardText}>
                    <Text style={S.cardNameSoon}>{t(item.nameKey)}</Text>
                    <Text style={S.cardDesc}>{t(item.descKey)}</Text>
                  </View>
                  <Text style={S.soonBadge}>+</Text>
                </View>
              ))}
            </>
          ) : null}
        </ScrollView>

        <Text style={S.note}>{t("homeLayout.pickerNote")}</Text>
        <TouchableOpacity style={S.cta} onPress={apply} activeOpacity={0.88}>
          <Text style={S.ctaText}>{t("homeLayout.apply")}</Text>
        </TouchableOpacity>
      </View>
    </Modal>
  );
}

const S = StyleSheet.create({
  dim: { flex: 1, backgroundColor: "rgba(0,0,0,0.55)" },
  sheet: {
    backgroundColor: "#0a0a0a",
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    paddingHorizontal: 18,
    paddingBottom: 28,
    maxHeight: "78%",
  },
  handle: {
    alignSelf: "center",
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: "rgba(255,255,255,0.2)",
    marginTop: 10,
    marginBottom: 14,
  },
  title: {
    fontSize: 20,
    fontWeight: "700",
    color: "#f3eee3",
    marginBottom: 6,
  },
  sub: {
    fontSize: 12,
    color: "rgba(243,238,227,0.55)",
    lineHeight: 18,
    marginBottom: 14,
  },
  list: { maxHeight: 360 },
  card: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 14,
    paddingHorizontal: 12,
    marginBottom: 8,
    backgroundColor: "#141414",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.08)",
  },
  cardOn: {
    borderColor: C.gold600,
    backgroundColor: "#16140f",
  },
  cardSoon: { opacity: 0.5 },
  cardText: { flex: 1, paddingRight: 10 },
  cardName: { fontSize: 16, fontWeight: "700", color: "#f3eee3", marginBottom: 3 },
  cardNameOn: { color: C.gold600 },
  cardNameSoon: { fontSize: 15, fontWeight: "600", color: "rgba(243,238,227,0.55)" },
  cardDesc: { fontSize: 12, color: "rgba(243,238,227,0.5)", lineHeight: 17 },
  check: {
    width: 22,
    height: 22,
    borderRadius: 2,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.25)",
    alignItems: "center",
    justifyContent: "center",
  },
  checkOn: {
    backgroundColor: C.gold600,
    borderColor: C.gold600,
  },
  soonLabel: {
    marginTop: 10,
    marginBottom: 8,
    fontSize: 11,
    letterSpacing: 1,
    color: C.gold600,
  },
  soonBadge: { fontSize: 18, color: "rgba(255,255,255,0.35)" },
  note: {
    textAlign: "center",
    fontSize: 11,
    color: "rgba(243,238,227,0.4)",
    marginTop: 8,
    marginBottom: 12,
  },
  cta: {
    height: 48,
    backgroundColor: C.gold600,
    alignItems: "center",
    justifyContent: "center",
  },
  ctaText: { color: "#111", fontWeight: "800", fontSize: 14, letterSpacing: 0.5 },
});
