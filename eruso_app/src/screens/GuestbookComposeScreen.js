/**
 * src/screens/GuestbookComposeScreen.js
 * 방명록 작성 전용 화면 (GuestbookCompose 라우트)
 *
 * 진입 경로:
 *   - MemorialDetailScreen FloatingCTA → navigate("GuestbookCompose", { memorial })
 *   - CyberMemorialScreen → navigate("MemorialDetail") → FloatingCTA
 *
 * 인증 분기:
 *   - 로그인 상태: postGuestbook (userId 포함)
 *   - 비로그인: postGuestbookGuest (guest_name / guest_password 입력)
 */
import React, { useState, useRef } from "react";
import {
  View, Text, TextInput, TouchableOpacity,
  StyleSheet, ScrollView, KeyboardAvoidingView, Platform, Alert,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { useTranslation } from "react-i18next";
import { getUser } from "../api/auth";
import { postGuestbook, postGuestbookGuest } from "../api/memorial";
import { ICONS } from "../constants/iconMap";
import _Colors from "../theme/colors";
const C = _Colors;

/* ─── 글자수 제한 ─── */
const MAX_MSG   = 500;
const MAX_NAME  = 20;
const MAX_PW    = 20;

export default function GuestbookComposeScreen({ navigation, route }) {
  const { t } = useTranslation();
  const { memorial } = route.params || {};
  const memorialId = Number(memorial?.id) || 0;
  const [user,       setUser]       = useState(null);
  const [isLoggedIn, setIsLoggedIn] = useState(false);

  React.useEffect(() => {
    getUser().then((u) => {
      setUser(u);
      setIsLoggedIn(!!u);
    }).catch(() => {});
  }, []);

  const [message,    setMessage]    = useState("");
  const [guestName,  setGuestName]  = useState("");
  const [guestPw,    setGuestPw]    = useState("");
  const [showPw,     setShowPw]     = useState(false);
  const [sending,    setSending]    = useState(false);
  const msgRef = useRef(null);

  if (!memorial || memorialId <= 0) {
    return (
      <View style={S.errWrap}>
        <Text style={S.errText}>{t("guestbookCompose.memorialNotFound")}</Text>
        <TouchableOpacity onPress={() => navigation.goBack()}>
          <Text style={S.errBack}>{t("guestbookCompose.goBack")}</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const deceasedName =
    memorial.title ||
    memorial.deceased_name ||
    memorial.deceased?.name ||
    t("guestbookCompose.defaultMemorialName");

  const handleSend = async () => {
    const msg = message.trim();
    if (!msg) { Alert.alert(t("common.notice"), t("guestbookCompose.messageRequired")); return; }

    if (!isLoggedIn) {
      if (!guestName.trim()) { Alert.alert(t("common.notice"), t("guestbookCompose.nameRequired")); return; }
      if (!guestPw.trim())   { Alert.alert(t("common.notice"), t("guestbookCompose.passwordRequired")); return; }
    }

    setSending(true);
    try {
      if (isLoggedIn) {
        await postGuestbook(memorialId, {
          content:    msg,
          message:    msg,
          author_name: user.name || user.login_id,
        });
      } else {
        await postGuestbookGuest(memorialId, {
          content:       msg,
          message:       msg,
          guest_name:    guestName.trim(),
          guest_password:guestPw.trim(),
        });
      }
      Alert.alert(t("guestbookCompose.successTitle"), t("guestbookCompose.successMessage"), [
        { text: t("common.confirm"), onPress: () => navigation.goBack() },
      ]);
    } catch (e) {
      const raw = e?.response?.data?.detail;
      const detail = Array.isArray(raw)
        ? raw.map((d) => d.msg).join("\n")
        : (typeof raw === "string" ? raw : null);
      Alert.alert(
        t("common.error"),
        detail || e?.message || t("guestbookCompose.sendFailed")
      );
    } finally {
      setSending(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={{ flex: 1 }}
      behavior={Platform.OS === "ios" ? "padding" : "height"}
    >
      <View style={S.root}>
        <View style={S.hero}>
          <LinearGradient
            colors={[C.navy900, C.navy800]}
            start={{ x: 0.1, y: 0 }}
            end={{ x: 0.9, y: 1 }}
            style={StyleSheet.absoluteFill}
          />
          <View style={S.bokeh} />
          <TouchableOpacity
            style={S.backBtn}
            onPress={() => navigation.goBack()}
            accessibilityRole="button"
            accessibilityLabel={t("common.back")}
          >
            <Ionicons name={ICONS.arrowLeft} size={20} color={C.cream100} />
          </TouchableOpacity>
          <View style={S.heroContent}>
            <Text style={S.heroEyebrow}>{t("guestbookCompose.heroEyebrow")}</Text>
            <Text style={S.heroTitle}>
              {t("guestbookCompose.heroTitle", {
                prefix: t("common.deceasedPrefix"),
                name: deceasedName,
              })}
            </Text>
            <Text style={S.heroSub}>{t("guestbookCompose.heroSub")}</Text>
          </View>
        </View>

        <ScrollView
          style={S.scroll}
          contentContainerStyle={S.scrollContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {!isLoggedIn && (
            <View style={S.guestCard}>
              <View style={S.guestRow}>
                <View style={S.guestField}>
                  <Text style={S.fieldLabel}>{t("guestbookCompose.nameLabel")}</Text>
                  <TextInput
                    style={S.textInput}
                    placeholder={t("guestbookCompose.namePlaceholder")}
                    placeholderTextColor={C.ink400}
                    value={guestName}
                    onChangeText={v => setGuestName(v.slice(0, MAX_NAME))}
                    maxLength={MAX_NAME}
                    returnKeyType="next"
                    onSubmitEditing={() => msgRef.current?.focus()}
                  />
                </View>
                <View style={S.guestField}>
                  <Text style={S.fieldLabel}>
                    {t("guestbookCompose.passwordLabel")}{" "}
                    <Text style={S.fieldHint}>{t("guestbookCompose.passwordHint")}</Text>
                  </Text>
                  <View style={S.pwWrap}>
                    <TextInput
                      style={[S.textInput, { flex: 1 }]}
                      placeholder={t("guestbookCompose.passwordPlaceholder")}
                      placeholderTextColor={C.ink400}
                      value={guestPw}
                      onChangeText={v => setGuestPw(v.slice(0, MAX_PW))}
                      secureTextEntry={!showPw}
                      maxLength={MAX_PW}
                      returnKeyType="next"
                      onSubmitEditing={() => msgRef.current?.focus()}
                    />
                    <TouchableOpacity
                      onPress={() => setShowPw(p => !p)}
                      style={S.eyeBtn}
                    >
                      <Ionicons name={showPw ? ICONS.eye : ICONS.eyeOff} size={16} color={C.ink400} />
                    </TouchableOpacity>
                  </View>
                </View>
              </View>
            </View>
          )}

          <View style={S.msgCard}>
            <View style={S.msgHeader}>
              <Text style={S.fieldLabel}>{t("guestbookCompose.messageLabel")}</Text>
              <Text style={S.counter}>{message.length} / {MAX_MSG}</Text>
            </View>
            <TextInput
              ref={msgRef}
              style={S.msgInput}
              placeholder={t("guestbookCompose.messagePlaceholder")}
              placeholderTextColor={C.ink400}
              value={message}
              onChangeText={v => setMessage(v.slice(0, MAX_MSG))}
              multiline
              textAlignVertical="top"
              maxLength={MAX_MSG}
            />
          </View>

          <View style={S.notice}>
            <Ionicons name={ICONS.info} size={13} color={C.gold600} style={{ marginRight: 6, marginTop: 1 }} />
            <Text style={S.noticeText}>
              {isLoggedIn
                ? t("guestbookCompose.noticeLoggedIn", { name: user.name || user.login_id })
                : t("guestbookCompose.noticeGuest")}
            </Text>
          </View>

          <TouchableOpacity
            style={[S.sendBtn, (sending || !message.trim()) && S.sendBtnDisabled]}
            onPress={handleSend}
            disabled={sending || !message.trim()}
            activeOpacity={0.85}
          >
            <LinearGradient
              colors={sending || !message.trim()
                ? [C.ink300, C.ink400]
                : [C.gold600, "#B8923E"]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
              style={S.sendGradient}
            >
              <Ionicons name={ICONS.send} size={18} color={C.white} style={{ marginRight: 8 }} />
              <Text style={S.sendText}>
                {sending ? t("guestbookCompose.sending") : t("guestbookCompose.sendButton")}
              </Text>
            </LinearGradient>
          </TouchableOpacity>

          <View style={{ height: 40 }} />
        </ScrollView>
      </View>
    </KeyboardAvoidingView>
  );
}

/* ─── 스타일 ─── */
const HERO_H  = 160;
const NAV_TOP = 50;

const S = StyleSheet.create({
  root:   { flex: 1, backgroundColor: C.cream50 },

  hero: { height: HERO_H, overflow: "hidden", justifyContent: "flex-end" },
  bokeh: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(250,248,245,0.18)",
  },
  backBtn: {
    position: "absolute", top: NAV_TOP, left: 16,
    width: 36, height: 36, borderRadius: 2,
    backgroundColor: "rgba(255,255,255,0.15)",
    alignItems: "center", justifyContent: "center", zIndex: 2,
  },
  heroContent: { padding: 20, paddingTop: 0, zIndex: 1 },
  heroEyebrow: {
    fontSize: 10, fontWeight: "600", color: C.gold600,
    letterSpacing: 2, marginBottom: 4,
  },
  heroTitle:  { fontSize: 22, fontWeight: "700", color: C.cream50, lineHeight: 28 },
  heroSub:    { fontSize: 12, color: "rgba(250,248,245,0.7)", marginTop: 4 },

  scroll:        { flex: 1 },
  scrollContent: { padding: 16 },

  guestCard: {
    backgroundColor: C.white, borderRadius: 2, padding: 16, marginBottom: 12,
    borderWidth: 1, borderColor: "rgba(31,53,86,0.08)",
    shadowColor: "rgba(31,53,86,1)", shadowOpacity: 0.05,
    shadowRadius: 8, shadowOffset: { width: 0, height: 2 }, elevation: 1,
  },
  guestRow:  { flexDirection: "row", gap: 10 },
  guestField:{ flex: 1 },
  pwWrap:    { flexDirection: "row", alignItems: "center" },
  eyeBtn:    { paddingHorizontal: 10, paddingVertical: 12 },

  msgCard: {
    backgroundColor: C.white, borderRadius: 2, padding: 16, marginBottom: 12,
    borderWidth: 1, borderColor: "rgba(31,53,86,0.08)",
    shadowColor: "rgba(31,53,86,1)", shadowOpacity: 0.05,
    shadowRadius: 8, shadowOffset: { width: 0, height: 2 }, elevation: 1,
  },
  msgHeader:  { flexDirection: "row", justifyContent: "space-between", marginBottom: 8 },
  msgInput: {
    minHeight: 160, fontSize: 14, fontWeight: "400",
    lineHeight: 22, color: C.ink900,
    paddingVertical: 4,
  },

  fieldLabel: {
    fontSize: 11, fontWeight: "700", color: C.ink600,
    marginBottom: 6, letterSpacing: 0.3,
  },
  fieldHint: { fontSize: 10, fontWeight: "400", color: C.ink400 },
  textInput: {
    paddingVertical: 10, paddingHorizontal: 12,
    backgroundColor: C.cream50, borderRadius: 2,
    borderWidth: 1, borderColor: "rgba(31,53,86,0.1)",
    fontSize: 13, color: C.ink900,
  },
  counter: { fontSize: 11, color: C.ink400 },

  notice: {
    flexDirection: "row", alignItems: "flex-start",
    marginBottom: 20, paddingHorizontal: 4,
  },
  noticeText: { flex: 1, fontSize: 12, color: C.ink500, lineHeight: 18 },

  sendBtn:         { borderRadius: 2, overflow: "hidden" },
  sendBtnDisabled: { opacity: 0.5 },
  sendGradient: {
    flexDirection: "row", alignItems: "center", justifyContent: "center",
    paddingVertical: 16,
  },
  sendText: { fontSize: 15, fontWeight: "700", color: C.white },

  errWrap: { flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: C.cream50 },
  errText: { fontSize: 15, color: C.ink500, marginBottom: 12 },
  errBack: { fontSize: 14, color: C.gold600, fontWeight: "600" },
});
