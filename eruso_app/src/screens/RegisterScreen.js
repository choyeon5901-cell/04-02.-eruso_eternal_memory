/**
 * src/screens/RegisterScreen.js
 * 회원가입 — v0.2 navy hero + cream/glass 폼
 */
import React, { useState } from "react";
import {
  View, Text, TextInput, TouchableOpacity,
  StyleSheet, Alert, ScrollView, KeyboardAvoidingView, Platform,
} from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { Ionicons } from "@expo/vector-icons";
import { appRegister } from "../api/auth";
import _Colors from "../theme/colors";
const C = _Colors;
import { Spacing, Radius, Typography, Preset, Shadows } from "../theme/tokens";
import { ICONS } from "../constants/iconMap";
import AppButton from "../components/AppButton";
import TermsAgreement, { validateRequiredTerms, termsPayloadFromAgreed } from "../components/TermsAgreement";
import { PlatformSafe } from "../theme/platform";
import { useTranslation } from "react-i18next";

export default function RegisterScreen({ navigation }) {
  const { t } = useTranslation();
  const [step,    setStep]    = useState(0);
  const [loading, setLoading] = useState(false);

  const [loginId,  setLoginId]  = useState("");
  const [password, setPassword] = useState("");
  const [name,     setName]     = useState("");
  const [email,    setEmail]    = useState("");
  const [phone,    setPhone]    = useState("");

  const [deceasedName,     setDeceasedName]     = useState("");
  const [deceasedBirth,    setDeceasedBirth]    = useState("");
  const [deceasedDeath,    setDeceasedDeath]    = useState("");
  const [deceasedRelation, setDeceasedRelation] = useState("");
  const [roomDesc,         setRoomDesc]         = useState("");
  const [agreed, setAgreed] = useState({
    all: false,
    service: false,
    privacyPolicy: false,
    privacy: false,
    marketing: false,
  });

  const STEPS = [
    t("register.stepTerms"),
    t("register.stepAccount"),
    t("register.stepDeceased"),
  ];

  const validate0 = () => {
    const termsError = validateRequiredTerms(agreed);
    if (termsError) { Alert.alert(t("common.notice"), t("register.termsRequired")); return false; }
    return true;
  };

  const validate1 = () => {
    if (!loginId.trim())    { Alert.alert(t("common.notice"), t("register.loginIdRequired")); return false; }
    if (loginId.length < 4) { Alert.alert(t("common.notice"), t("register.loginIdMinLength")); return false; }
    if (!password)          { Alert.alert(t("common.notice"), t("register.passwordRequired")); return false; }
    if (password.length < 6){ Alert.alert(t("common.notice"), t("register.passwordMinLength")); return false; }
    if (!name.trim())       { Alert.alert(t("common.notice"), t("register.nameRequired")); return false; }
    if (!email.trim())      { Alert.alert(t("common.notice"), t("register.emailRequired")); return false; }
    return true;
  };

  const handleRegister = async () => {
    if (!deceasedName.trim()) { Alert.alert(t("common.notice"), t("register.deceasedNameRequired")); return; }
    setLoading(true);
    try {
      await appRegister({
        login_id:            loginId.trim(),
        password,
        name:                name.trim(),
        email:               email.trim(),
        phone:               phone.trim() || undefined,
        deceased_name:       deceasedName.trim(),
        deceased_birth_date: deceasedBirth.trim() || undefined,
        deceased_death_date: deceasedDeath.trim() || undefined,
        deceased_relation:   deceasedRelation.trim() || undefined,
        room_description:    roomDesc.trim() || undefined,
        ...termsPayloadFromAgreed(agreed),
      });
      Alert.alert(
        t("register.successTitle"),
        t("register.successMessage", { deceasedName, name }),
        [{ text: t("register.goLogin"), onPress: () => navigation.reset({ index:0, routes:[{name:"Login"}] }) }]
      );
    } catch (e) {
      const msg = e.response?.data?.detail || t("register.failedDefault");
      Alert.alert(t("register.failedTitle"), typeof msg==="string"?msg:JSON.stringify(msg));
    } finally { setLoading(false); }
  };

  const FIELDS_0 = [
    { label: t("register.loginIdLabel"),    value: loginId,  set: setLoginId,  placeholder: t("register.loginIdPlaceholder"), auto: "none" },
    { label: t("register.passwordLabel"),  value: password, set: setPassword, placeholder: t("register.passwordPlaceholder"), secure: true },
    { label: t("register.nameLabel"),      value: name,     set: setName,     placeholder: t("register.namePlaceholder") },
    { label: t("register.emailLabel"),     value: email,    set: setEmail,    placeholder: "example@email.com", keyboard: "email-address", auto: "none" },
    { label: t("register.phoneLabel"),     value: phone,    set: setPhone,    placeholder: t("register.phonePlaceholder"), keyboard: "phone-pad" },
  ];
  const FIELDS_1 = [
    { label: t("register.deceasedNameLabel"), value: deceasedName,     set: setDeceasedName,     placeholder: t("register.deceasedNamePlaceholder") },
    { label: t("register.birthDateLabel"),    value: deceasedBirth,    set: setDeceasedBirth,    placeholder: t("register.birthDatePlaceholder") },
    { label: t("register.deathDateLabel"),    value: deceasedDeath,    set: setDeceasedDeath,    placeholder: t("register.deathDatePlaceholder") },
    { label: t("register.relationLabel"),     value: deceasedRelation, set: setDeceasedRelation, placeholder: t("register.relationPlaceholder") },
    { label: t("register.roomLabel"),         value: roomDesc,         set: setRoomDesc,         placeholder: t("register.roomPlaceholder") },
  ];

  return (
    <KeyboardAvoidingView style={S.root} behavior={Platform.OS==="ios"?"padding":undefined}>
      <LinearGradient
        colors={[C.navy900, C.navy800, C.navy700]}
        locations={[0, 0.5, 1]}
        style={S.hero}
      >
        <TouchableOpacity
          style={S.backBtn}
          onPress={() => step === 0 ? navigation.goBack() : setStep(step - 1)}
          accessibilityRole="button"
          accessibilityLabel={t("register.back")}
        >
          <Ionicons name={ICONS.arrowBack} size={20} color={C.cream100} />
        </TouchableOpacity>
        <Text style={S.heroTitle}>{t("register.title")}</Text>
        <Text style={S.heroSub}>{t("register.stepProgress", { current: step + 1, total: STEPS.length, name: STEPS[step] })}</Text>
      </LinearGradient>

      <ScrollView contentContainerStyle={S.inner} keyboardShouldPersistTaps="handled">
        <View style={S.stepRow}>
          {STEPS.map((s, i) => (
            <View key={s} style={[S.stepDot, i <= step && S.stepDotActive]}>
              <Text style={[S.stepDotText, i <= step && S.stepDotTextActive]}>{i + 1}</Text>
            </View>
          ))}
        </View>

        <View style={S.card}>
          {step === 0 ? (
            <>
              <Text style={S.hint}>{t("register.termsHint")}</Text>
              <TermsAgreement agreed={agreed} onChange={setAgreed} />
              <AppButton
                title={t("register.next")}
                onPress={() => { if (validate0()) setStep(1); }}
                style={S.primaryBtn}
              />
            </>
          ) : step === 1 ? (
            <>
              {FIELDS_0.map((f) => (
                <View key={f.label} style={{ marginBottom: Spacing.md }}>
                  <Text style={S.label}>{f.label}</Text>
                  <TextInput
                    style={S.input}
                    placeholder={f.placeholder}
                    placeholderTextColor={C.ink400}
                    value={f.value}
                    onChangeText={f.set}
                    secureTextEntry={!!f.secure}
                    autoCapitalize={f.auto || "words"}
                    keyboardType={f.keyboard || "default"}
                  />
                </View>
              ))}
              <AppButton
                title={t("register.next")}
                onPress={() => { if (validate1()) setStep(2); }}
                style={S.primaryBtn}
              />
            </>
          ) : (
            <>
              <Text style={S.hint}>{t("register.deceasedHint")}</Text>
              {FIELDS_1.map((f) => (
                <View key={f.label} style={{ marginBottom: Spacing.md }}>
                  <Text style={S.label}>{f.label}</Text>
                  <TextInput
                    style={S.input}
                    placeholder={f.placeholder}
                    placeholderTextColor={C.ink400}
                    value={f.value}
                    onChangeText={f.set}
                    autoCapitalize="none"
                  />
                </View>
              ))}
              <AppButton
                title={loading ? t("register.creating") : t("register.createMemorial")}
                onPress={handleRegister}
                loading={loading}
                disabled={loading}
                style={S.primaryBtn}
              />
            </>
          )}
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const S = StyleSheet.create({
  root:  { flex: 1, backgroundColor: C.cream50 },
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

  inner: { flexGrow: 1, padding: Spacing.xl, paddingBottom: 60 },

  stepRow: { flexDirection: "row", gap: 12, justifyContent: "center", marginBottom: Spacing.lg },
  stepDot: {
    width: 30, height: 30, borderRadius: 2,
    backgroundColor: C.gold50, justifyContent: "center", alignItems: "center",
    borderWidth: 1, borderColor: C.glassBorder,
  },
  stepDotActive: { backgroundColor: C.gold600, borderColor: C.gold600 },
  stepDotText: { ...Typography.caption, color: C.ink400, fontWeight: "700" },
  stepDotTextActive: { color: C.navy900 },

  card: {
    backgroundColor: C.glassSheet,
    borderRadius: Radius.card,
    borderWidth: 1,
    borderColor: C.glassBorder,
    padding: Spacing.xl,
    ...Shadows.glass,
  },
  hint:  { ...Typography.caption, color: C.ink500, marginBottom: Spacing.lg, lineHeight: 20 },
  label: { ...Typography.label, color: C.gold700, marginBottom: Spacing.sm },
  input: { ...Preset.input },

  primaryBtn: { marginTop: Spacing.lg },
});
