/**
 * src/screens/CreateMemorialScreen.js
 * 새 추모관 만들기 — v0.2 navy hero + glass 폼
 */
import React, { useState } from "react";
import {
  View, Text, TextInput, TouchableOpacity, StyleSheet,
  ScrollView, Alert, KeyboardAvoidingView, Platform,
} from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { Ionicons } from "@expo/vector-icons";
import { useTranslation } from "react-i18next";
import { createMemorial } from "../api/memorial";
import { notifyMemorialChange } from "../store/memorialStore";
import { getUsageLimitMessage, isUsageLimitError } from "../utils/usageLimit";
import _Colors from "../theme/colors";
const C = _Colors;
import { Spacing, Typography, Preset, Radius, Shadows } from "../theme/tokens";
import { ICONS } from "../constants/iconMap";
import { PlatformSafe } from "../theme/platform";
import AppButton from "../components/AppButton";

const RELATION_KEYS = ["father", "mother", "spouse", "grandfather", "grandmother", "child", "sibling", "other"];

export default function CreateMemorialScreen({ navigation }) {
  const { t } = useTranslation();
  const [step,    setStep]    = useState(0);
  const [loading, setLoading] = useState(false);

  const [deceasedName,  setDeceasedName]  = useState("");
  const [relation,      setRelation]      = useState("");
  const [birthDate,     setBirthDate]     = useState("");
  const [deathDate,     setDeathDate]     = useState("");
  const [roomDesc,      setRoomDesc]      = useState("");
  const [biography,     setBiography]     = useState("");

  const stepName = step === 0
    ? t("createMemorial.stepDeceasedInfo")
    : t("createMemorial.stepExtraInfo");

  const validate0 = () => {
    if (!deceasedName.trim()) {
      Alert.alert(t("common.notice"), t("createMemorial.nameRequired"));
      return false;
    }
    return true;
  };

  const handleCreate = async () => {
    setLoading(true);
    try {
      await createMemorial({
        deceased_name:       deceasedName.trim(),
        deceased_birth_date: birthDate.trim()  || undefined,
        deceased_death_date: deathDate.trim()  || undefined,
        deceased_relation:   relation          || undefined,
        room_description:    roomDesc.trim()   || undefined,
      });
      Alert.alert(
        t("createMemorial.successTitle"),
        t("createMemorial.successMessage", { deceasedName }),
        [{
          text: t("createMemorial.goToMemorial"),
          onPress: () => {
            notifyMemorialChange();
            navigation.navigate("MainTabs", { screen: "Home" });
          },
        }]
      );
    } catch (e) {
      const status = e.response?.status;
      const detail = e.response?.data?.detail;
      let msg = null;
      if (isUsageLimitError(e)) {
        msg = getUsageLimitMessage(e);
      } else if (Array.isArray(detail)) {
        msg = detail.map((d) => d.msg).join("\n");
      } else if (typeof detail === "string") {
        msg = detail;
      } else if (detail?.message) {
        msg = detail.message;
      }
      const netErr = !e.response ? t("createMemorial.serverUnreachable") : null;
      Alert.alert(
        isUsageLimitError(e)
          ? t("createMemorial.limitTitle", { defaultValue: "요금제 한도" })
          : t("createMemorial.failedTitle"),
        netErr || msg || t("createMemorial.errorWithStatus", {
          status: status || "",
          message: e.message || t("common.unknownError"),
        }),
        isUsageLimitError(e)
          ? [
              { text: t("common.cancel"), style: "cancel" },
              {
                text: t("createMemorial.goPricing", { defaultValue: "요금제 보기" }),
                onPress: () => navigation.navigate("Pricing"),
              },
            ]
          : undefined,
      );
      console.error("createMemorial error:", e.message, status, detail);
    } finally { setLoading(false); }
  };

  return (
    <KeyboardAvoidingView style={S.root} behavior={Platform.OS==="ios"?"padding":undefined}>
      <LinearGradient
        colors={[C.navy900, C.navy800, C.navy700]}
        locations={[0, 0.5, 1]}
        style={S.hero}
      >
        <TouchableOpacity
          style={S.backBtn}
          onPress={() => step === 0 ? navigation.goBack() : setStep(0)}
          accessibilityRole="button"
          accessibilityLabel={step === 0 ? t("common.cancel") : t("common.previous")}
        >
          <Ionicons name={ICONS.arrowBack} size={20} color={C.cream100} />
        </TouchableOpacity>
        <Text style={S.heroTitle}>{t("createMemorial.title")}</Text>
        <Text style={S.heroSub}>
          {t("createMemorial.stepProgress", { current: step + 1, total: 2, stepName })}
        </Text>
      </LinearGradient>

      <ScrollView contentContainerStyle={S.content} keyboardShouldPersistTaps="handled">
        <View style={S.stepBar}>
          {[0, 1].map((i) => (
            <View key={i} style={[S.stepSegment, i <= step && S.stepSegmentActive]} />
          ))}
        </View>

        {step === 0 ? (
          <View style={S.card}>
            <Text style={S.cardTitle}>{t("createMemorial.deceasedInfoTitle")}</Text>
            <Text style={S.cardSub}>{t("createMemorial.deceasedInfoSub")}</Text>

            <Text style={S.label}>{t("createMemorial.nameLabel")}</Text>
            <TextInput
              style={S.input}
              value={deceasedName}
              onChangeText={setDeceasedName}
              placeholder={t("createMemorial.namePlaceholder")}
              placeholderTextColor={C.ink400}
            />

            <Text style={S.label}>{t("createMemorial.relationLabel")}</Text>
            <View style={S.chipRow}>
              {RELATION_KEYS.map((key) => {
                const label = t(`createMemorial.relations.${key}`);
                return (
                  <TouchableOpacity
                    key={key}
                    style={[S.chip, relation === label && S.chipActive]}
                    onPress={() => setRelation(relation === label ? "" : label)}
                  >
                    <Text style={[S.chipText, relation === label && S.chipTextActive]}>{label}</Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <Text style={S.label}>{t("createMemorial.birthDateLabel")}</Text>
            <TextInput
              style={S.input}
              value={birthDate}
              onChangeText={setBirthDate}
              placeholder={t("createMemorial.birthDatePlaceholder")}
              placeholderTextColor={C.ink400}
              keyboardType="numeric"
            />

            <Text style={S.label}>{t("createMemorial.deathDateLabel")}</Text>
            <TextInput
              style={S.input}
              value={deathDate}
              onChangeText={setDeathDate}
              placeholder={t("createMemorial.deathDatePlaceholder")}
              placeholderTextColor={C.ink400}
              keyboardType="numeric"
            />

            <AppButton
              title={t("createMemorial.next")}
              onPress={() => { if (validate0()) setStep(1); }}
              style={S.nextBtn}
            />
          </View>
        ) : (
          <View style={S.card}>
            <Text style={S.cardTitle}>{t("createMemorial.memorialInfoTitle")}</Text>
            <Text style={S.cardSub}>{t("createMemorial.memorialInfoSub")}</Text>

            <Text style={S.label}>{t("createMemorial.roomLabel")}</Text>
            <TextInput
              style={S.input}
              value={roomDesc}
              onChangeText={setRoomDesc}
              placeholder={t("createMemorial.roomPlaceholder")}
              placeholderTextColor={C.ink400}
            />

            <Text style={S.label}>{t("createMemorial.biographyLabel")}</Text>
            <TextInput
              style={[S.input, S.textarea]}
              value={biography}
              onChangeText={setBiography}
              placeholder={t("createMemorial.biographyPlaceholder")}
              placeholderTextColor={C.ink400}
              multiline
              numberOfLines={4}
              textAlignVertical="top"
            />

            <View style={S.infoBox}>
              <Text style={S.infoBoxText}>{t("createMemorial.infoBox")}</Text>
            </View>

            <AppButton
              title={loading ? t("createMemorial.creating") : t("createMemorial.createButton")}
              onPress={handleCreate}
              loading={loading}
              disabled={loading}
              style={S.createBtn}
            />
          </View>
        )}

        <View style={{ height: 60 }} />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const S = StyleSheet.create({
  root: { flex: 1, backgroundColor: C.cream50 },
  hero: {
    paddingHorizontal: Spacing.xl,
    paddingTop: PlatformSafe.top,
    paddingBottom: Spacing.xl,
  },
  backBtn: {
    width: 44, height: 44, borderRadius: 2,
    alignItems: "center", justifyContent: "center",
    backgroundColor: "rgba(255,255,255,0.12)",
    marginBottom: Spacing.sm,
  },
  heroTitle: { ...Typography.h2, color: C.cream100, marginBottom: 4 },
  heroSub:   { ...Typography.caption, color: C.gold500, letterSpacing: 0.6 },

  stepBar: { flexDirection: "row", gap: 6, marginBottom: Spacing.xl },
  stepSegment: {
    flex: 1, height: 3, borderRadius: 2,
    backgroundColor: C.gold50,
  },
  stepSegmentActive: { backgroundColor: C.gold600 },

  content: { padding: Spacing.xl },
  card: {
    backgroundColor: C.glassSheet,
    borderRadius: Radius.card,
    borderWidth: 1,
    borderColor: C.glassBorder,
    padding: Spacing.xl,
    ...Shadows.glass,
  },

  cardTitle: { ...Typography.h3, color: C.navy900, marginBottom: 6 },
  cardSub:   { ...Typography.label, color: C.ink500, marginBottom: Spacing.xl, lineHeight: 20 },

  label: { ...Typography.label, color: C.gold700, marginBottom: Spacing.sm, marginTop: Spacing.lg },
  input: { ...Preset.input },
  textarea: { height: 100, paddingTop: 12 },

  chipRow: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginBottom: 4 },
  chip: {
    paddingHorizontal: 14, paddingVertical: 7,
    borderRadius: Radius.pill, borderWidth: 1, borderColor: C.glassBorder,
    backgroundColor: C.gold50,
  },
  chipActive:     { backgroundColor: C.gold600, borderColor: C.gold600 },
  chipText:       { ...Typography.label, color: C.ink500 },
  chipTextActive: { color: C.navy900, fontWeight: "700" },

  nextBtn: { marginTop: Spacing.xl },
  createBtn: { marginTop: Spacing.xl, ...Shadows.gold },

  infoBox: {
    backgroundColor: C.gold50,
    borderRadius: Radius.sm,
    borderWidth: 1,
    borderColor: C.ink200,
    padding: Spacing.md,
    marginTop: Spacing.lg,
  },
  infoBoxText: { ...Typography.label, color: C.ink500, lineHeight: 20 },
});
