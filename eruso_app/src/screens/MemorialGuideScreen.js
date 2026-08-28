/**
 * src/screens/MemorialGuideScreen.js
 * 기억 안내 — 환각 방지형 추모 대화 (Guide 모드)
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  View, Text, TextInput, TouchableOpacity, StyleSheet,
  ScrollView, KeyboardAvoidingView, Platform, ActivityIndicator,
  Alert, SafeAreaView,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useTranslation } from "react-i18next";
import {
  getAiSettings, patchAiSettings, createFact, rebuildIndex,
  postGuideChat,
} from "../api/memorialAi";
import { ICONS } from "../constants/iconMap";
import _Colors from "../theme/colors";
const C = _Colors;

const SUGGESTION_KEYS = ["s1", "s2", "s3"];

function CitationChips({ citations }) {
  const { t } = useTranslation();
  if (!citations?.length) return null;
  return (
    <View style={S.chipRow}>
      {citations.slice(0, 4).map((c) => (
        <View key={c.chunk_id || `${c.source_type}-${c.snippet}`} style={S.chip}>
          <Text style={S.chipText} numberOfLines={1}>
            {c.source_type === "fact_card" ? t("memorialGuide.citation.fact") :
              c.source_type === "guestbook" ? t("memorialGuide.citation.guestbook") :
              c.source_type === "profile" ? t("memorialGuide.citation.profile") : t("memorialGuide.citation.record")}
            {" · "}
            {(c.snippet || "").slice(0, 28)}
          </Text>
        </View>
      ))}
    </View>
  );
}

export default function MemorialGuideScreen({ navigation, route }) {
  const { t } = useTranslation();
  const { memorial, readOnly } = route.params || {};
  const roomId = Number(memorial?.id) || 0;
  const title =
    memorial?.title ||
    memorial?.deceased_name ||
    memorial?.deceased?.name ||
    t("memorialGuide.defaultMemorialName");

  const suggestions = useMemo(
    () => SUGGESTION_KEYS.map((key) => t(`memorialGuide.suggestions.${key}`)),
    [t]
  );

  const [settings, setSettings] = useState(null);
  const [loading, setLoading] = useState(true);
  const [enabling, setEnabling] = useState(false);
  const [indexing, setIndexing] = useState(false);
  const [messages, setMessages] = useState([]);
  const [sessionId, setSessionId] = useState(null);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [factLabel, setFactLabel] = useState("");
  const [factValue, setFactValue] = useState("");
  const [savingFact, setSavingFact] = useState(false);
  const [errorBanner, setErrorBanner] = useState("");
  const scrollRef = useRef(null);

  const loadSettings = useCallback(async () => {
    if (!roomId) return;
    setLoading(true);
    setErrorBanner("");
    try {
      const s = await getAiSettings(roomId);
      setSettings(s);
    } catch (e) {
      setErrorBanner(e?.message || t("memorialGuide.errorLoadSettings"));
    } finally {
      setLoading(false);
    }
  }, [roomId, t]);

  useEffect(() => {
    loadSettings();
  }, [loadSettings]);

  useEffect(() => {
    if (messages.length) {
      setTimeout(() => scrollRef.current?.scrollToEnd?.({ animated: true }), 80);
    }
  }, [messages]);

  if (!memorial || roomId <= 0) {
    return (
      <View style={S.errWrap}>
        <Text style={S.errText}>{t("memorialGuide.memorialNotFound")}</Text>
        <TouchableOpacity onPress={() => navigation.goBack()}>
          <Text style={S.errBack}>{t("memorialGuide.goBack")}</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const enableChat = async () => {
    if (readOnly) {
      Alert.alert(t("memorialGuide.alertNotice"), t("memorialGuide.alertAdminOnly"));
      return;
    }
    setEnabling(true);
    setErrorBanner("");
    try {
      const s = await patchAiSettings(roomId, {
        chat_enabled: true,
        consent_accepted: true,
      });
      setSettings(s);
      Alert.alert(
        t("memorialGuide.alertEnabledTitle"),
        t("memorialGuide.alertEnabledBody")
      );
    } catch (e) {
      if (e?.code === "PLAN_REQUIRED") {
        Alert.alert(
          t("memorialGuide.alertPlanTitle"),
          e.message || t("memorialGuide.alertPlanDefault"),
          [
            { text: t("common.close"), style: "cancel" },
            { text: t("memorialGuide.alertViewPricing"), onPress: () => navigation.navigate("Pricing") },
          ]
        );
      } else {
        setErrorBanner(e?.message || t("memorialGuide.errorSaveSettings"));
      }
    } finally {
      setEnabling(false);
    }
  };

  const handleRebuild = async () => {
    setIndexing(true);
    setErrorBanner("");
    try {
      const r = await rebuildIndex(roomId);
      setSettings((prev) => ({
        ...prev,
        index_status: r.status,
        chunk_count: r.result?.chunk_count ?? prev?.chunk_count,
      }));
      Alert.alert(
        t("memorialGuide.alertIndexComplete"),
        t("memorialGuide.alertIndexCount", { count: r.result?.chunk_count ?? 0 })
      );
      await loadSettings();
    } catch (e) {
      setErrorBanner(e?.message || t("memorialGuide.errorIndexing"));
    } finally {
      setIndexing(false);
    }
  };

  const handleAddFact = async () => {
    const label = factLabel.trim();
    const value = factValue.trim();
    if (!label || !value) {
      Alert.alert(t("memorialGuide.alertInputRequired"), t("memorialGuide.alertFactRequired"));
      return;
    }
    setSavingFact(true);
    try {
      await createFact(roomId, { label, value });
      setFactLabel("");
      setFactValue("");
      Alert.alert(t("memorialGuide.alertFactSaved"), t("memorialGuide.alertFactSavedBody"));
      await loadSettings();
    } catch (e) {
      setErrorBanner(e?.message || t("memorialGuide.errorFactSave"));
    } finally {
      setSavingFact(false);
    }
  };

  const sendMessage = async (text) => {
    const msg = (text ?? input).trim();
    if (!msg || sending) return;
    if (!settings?.chat_enabled) {
      Alert.alert(t("memorialGuide.alertNotice"), t("memorialGuide.alertEnableFirst"));
      return;
    }

    setSending(true);
    setErrorBanner("");
    setInput("");
    setMessages((prev) => [
      ...prev,
      { id: `u-${Date.now()}`, role: "user", content: msg, refusal: false, citations: [] },
    ]);

    try {
      const res = await postGuideChat(roomId, {
        message: msg,
        session_id: sessionId,
      });
      setSessionId(res.session_id);
      setMessages((prev) => [
        ...prev,
        {
          id: res.message_id,
          role: "assistant",
          content: res.answer,
          refusal: !!res.refusal,
          citations: res.citations || [],
          evidence: res.evidence,
          quota: res.quota,
        },
      ]);
    } catch (e) {
      if (e?.code === "INDEX_EMPTY") {
        setErrorBanner(t("memorialGuide.errorIndexEmpty"));
      } else if (e?.code === "QUOTA_EXCEEDED") {
        setErrorBanner(t("memorialGuide.errorQuotaExceeded"));
      } else if (e?.code === "PLAN_REQUIRED") {
        setErrorBanner(e.message);
      } else {
        setErrorBanner(e?.message || t("memorialGuide.errorFetchAnswer"));
      }
      setMessages((prev) => [
        ...prev,
        {
          id: `e-${Date.now()}`,
          role: "assistant",
          content: e?.message || t("memorialGuide.errorRetryLater"),
          refusal: true,
          citations: [],
          isError: true,
        },
      ]);
    } finally {
      setSending(false);
    }
  };

  const chatReady = !!settings?.chat_enabled && !!settings?.consent_accepted_at;
  const indexCountSuffix = typeof settings?.chunk_count === "number"
    ? t("memorialGuide.indexCount", { count: settings.chunk_count })
    : "";

  return (
    <SafeAreaView style={S.safe}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        keyboardVerticalOffset={Platform.OS === "ios" ? 8 : 0}
      >
        <View style={S.header}>
          <TouchableOpacity onPress={() => navigation.goBack()} style={S.backBtn} hitSlop={12}>
            <Ionicons name={ICONS.arrowLeft || "chevron-back-outline"} size={22} color={C.navy900} />
          </TouchableOpacity>
          <View style={{ flex: 1 }}>
            <Text style={S.headerTitle}>{t("memorialGuide.title")}</Text>
            <Text style={S.headerSub} numberOfLines={1}>{title}</Text>
          </View>
          <TouchableOpacity onPress={handleRebuild} disabled={indexing || !chatReady} style={S.iconBtn}>
            {indexing
              ? <ActivityIndicator size="small" color={C.gold600} />
              : <Ionicons name="refresh-outline" size={20} color={chatReady ? C.navy700 : C.ink400} />}
          </TouchableOpacity>
        </View>

        <Text style={S.trustLine}>{t("memorialGuide.trustLine")}</Text>

        {!!errorBanner && (
          <View style={S.banner}>
            <Text style={S.bannerText}>{errorBanner}</Text>
          </View>
        )}

        {loading ? (
          <View style={S.center}>
            <ActivityIndicator color={C.gold600} />
          </View>
        ) : (
          <ScrollView
            ref={scrollRef}
            style={{ flex: 1 }}
            contentContainerStyle={S.scrollContent}
            keyboardShouldPersistTaps="handled"
          >
            {!chatReady && (
              <View style={S.setupCard}>
                <Text style={S.setupTitle}>{t("memorialGuide.setupTitle")}</Text>
                <Text style={S.setupBody}>{t("memorialGuide.setupBody")}</Text>
                <TouchableOpacity
                  style={[S.primaryBtn, enabling && { opacity: 0.6 }]}
                  onPress={enableChat}
                  disabled={enabling || readOnly}
                >
                  {enabling
                    ? <ActivityIndicator color={C.white} />
                    : <Text style={S.primaryBtnText}>{t("memorialGuide.enableBtn")}</Text>}
                </TouchableOpacity>
                {readOnly && (
                  <Text style={S.hint}>{t("memorialGuide.visitorHint")}</Text>
                )}
              </View>
            )}

            {chatReady && (
              <View style={S.factCard}>
                <Text style={S.factTitle}>{t("memorialGuide.factTitle")}</Text>
                <Text style={S.hint}>{t("memorialGuide.factHint")}</Text>
                <TextInput
                  style={S.input}
                  placeholder={t("memorialGuide.factLabelPlaceholder")}
                  placeholderTextColor={C.ink400}
                  value={factLabel}
                  onChangeText={setFactLabel}
                  maxLength={40}
                />
                <TextInput
                  style={[S.input, { marginTop: 8 }]}
                  placeholder={t("memorialGuide.factValuePlaceholder")}
                  placeholderTextColor={C.ink400}
                  value={factValue}
                  onChangeText={setFactValue}
                  maxLength={500}
                />
                <TouchableOpacity
                  style={[S.secondaryBtn, savingFact && { opacity: 0.6 }]}
                  onPress={handleAddFact}
                  disabled={savingFact || readOnly}
                >
                  <Text style={S.secondaryBtnText}>
                    {savingFact ? t("memorialGuide.factSaving") : t("memorialGuide.factSave")}
                  </Text>
                </TouchableOpacity>
                <Text style={S.meta}>
                  {t("memorialGuide.indexMeta", {
                    status: settings?.index_status || "idle",
                    count: indexCountSuffix,
                  })}
                </Text>
              </View>
            )}

            {chatReady && messages.length === 0 && (
              <View style={S.suggestWrap}>
                <Text style={S.suggestLabel}>{t("memorialGuide.suggestLabel")}</Text>
                {suggestions.map((q) => (
                  <TouchableOpacity key={q} style={S.suggestBtn} onPress={() => sendMessage(q)}>
                    <Text style={S.suggestText}>{q}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            )}

            {messages.map((m) => {
              const mine = m.role === "user";
              return (
                <View
                  key={m.id}
                  style={[S.bubble, mine ? S.bubbleMine : S.bubbleBot, m.refusal && S.bubbleRefuse]}
                >
                  {!mine && (
                    <Text style={S.botLabel}>
                      {m.refusal ? t("memorialGuide.refusalLabel") : t("memorialGuide.botLabel")}
                    </Text>
                  )}
                  <Text style={[S.bubbleText, mine && { color: C.white }]}>{m.content}</Text>
                  {!mine && <CitationChips citations={m.citations} />}
                  {m.quota && (
                    <Text style={S.quotaText}>
                      {t("memorialGuide.quotaToday", { used: m.quota.used, limit: m.quota.limit })}
                    </Text>
                  )}
                </View>
              );
            })}

            {sending && (
              <View style={[S.bubble, S.bubbleBot]}>
                <ActivityIndicator size="small" color={C.gold600} />
              </View>
            )}
          </ScrollView>
        )}

        <View style={S.composer}>
          <TextInput
            style={S.composerInput}
            placeholder={chatReady ? t("memorialGuide.composerReady") : t("memorialGuide.composerNotReady")}
            placeholderTextColor={C.ink400}
            value={input}
            onChangeText={setInput}
            editable={chatReady && !sending}
            multiline
            maxLength={2000}
          />
          <TouchableOpacity
            style={[S.sendBtn, (!chatReady || sending || !input.trim()) && { opacity: 0.4 }]}
            onPress={() => sendMessage()}
            disabled={!chatReady || sending || !input.trim()}
          >
            <Ionicons name={ICONS.send || "send"} size={18} color={C.white} />
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const S = StyleSheet.create({
  safe: { flex: 1, backgroundColor: C.cream50 },
  header: {
    flexDirection: "row", alignItems: "center",
    paddingHorizontal: 12, paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.fog || "#EAECEF",
    backgroundColor: C.paper || "#F7F5F2",
  },
  backBtn: { padding: 6, marginRight: 4 },
  headerTitle: { fontSize: 17, fontWeight: "700", color: C.navy900 },
  headerSub: { fontSize: 12, color: C.ink500, marginTop: 2 },
  iconBtn: { padding: 8 },
  trustLine: {
    textAlign: "center", fontSize: 11, color: C.ink400,
    paddingVertical: 8, paddingHorizontal: 16,
  },
  banner: {
    marginHorizontal: 16, marginBottom: 8,
    backgroundColor: "rgba(180,60,60,0.08)",
    borderRadius: 2, padding: 10,
  },
  bannerText: { color: "#8B3A3A", fontSize: 13, lineHeight: 18 },
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  scrollContent: { padding: 16, paddingBottom: 24 },
  setupCard: {
    backgroundColor: C.white || "#fff", borderRadius: 2, padding: 18,
    marginBottom: 14, borderWidth: 1, borderColor: "rgba(199,166,91,0.25)",
  },
  setupTitle: { fontSize: 18, fontWeight: "700", color: C.navy900, marginBottom: 8 },
  setupBody: { fontSize: 13, lineHeight: 20, color: C.ink500, marginBottom: 16 },
  primaryBtn: {
    backgroundColor: C.navy900, borderRadius: 2, height: 46,
    alignItems: "center", justifyContent: "center",
  },
  primaryBtnText: { color: C.white || "#fff", fontWeight: "700", fontSize: 15 },
  factCard: {
    backgroundColor: C.white || "#fff", borderRadius: 2, padding: 16,
    marginBottom: 14,
  },
  factTitle: { fontSize: 15, fontWeight: "700", color: C.navy900, marginBottom: 4 },
  input: {
    borderWidth: 1, borderColor: C.fog || "#EAECEF", borderRadius: 2,
    paddingHorizontal: 12, paddingVertical: 10, fontSize: 14, color: C.navy900,
    backgroundColor: C.cream50,
  },
  secondaryBtn: {
    marginTop: 10, borderRadius: 2, height: 42,
    alignItems: "center", justifyContent: "center",
    backgroundColor: C.gold600,
  },
  secondaryBtnText: { color: C.white || "#fff", fontWeight: "700", fontSize: 14 },
  hint: { fontSize: 12, color: C.ink400, marginBottom: 8, lineHeight: 17 },
  meta: { marginTop: 8, fontSize: 11, color: C.ink400 },
  suggestWrap: { marginBottom: 12 },
  suggestLabel: { fontSize: 12, color: C.ink500, marginBottom: 8 },
  suggestBtn: {
    backgroundColor: C.white || "#fff", borderRadius: 2, paddingVertical: 12,
    paddingHorizontal: 14, marginBottom: 8,
    borderWidth: 1, borderColor: "rgba(31,53,86,0.08)",
  },
  suggestText: { color: C.navy800 || C.navy900, fontSize: 14 },
  bubble: {
    maxWidth: "88%", borderRadius: 2, padding: 12, marginBottom: 10,
  },
  bubbleMine: {
    alignSelf: "flex-end", backgroundColor: C.navy900, borderBottomRightRadius: 4,
  },
  bubbleBot: {
    alignSelf: "flex-start", backgroundColor: C.white || "#fff",
    borderBottomLeftRadius: 4, borderWidth: 1, borderColor: "rgba(31,53,86,0.06)",
  },
  bubbleRefuse: {
    borderColor: "rgba(199,166,91,0.45)",
    backgroundColor: "rgba(199,166,91,0.08)",
  },
  botLabel: {
    fontSize: 11, fontWeight: "600", color: C.gold700 || C.gold600, marginBottom: 4,
  },
  bubbleText: { fontSize: 14, lineHeight: 21, color: C.navy900 },
  chipRow: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 8 },
  chip: {
    backgroundColor: C.cream100 || C.cream50, borderRadius: 2,
    paddingHorizontal: 8, paddingVertical: 4, maxWidth: "100%",
  },
  chipText: { fontSize: 11, color: C.ink500 },
  quotaText: { marginTop: 6, fontSize: 10, color: C.ink400 },
  composer: {
    flexDirection: "row", alignItems: "flex-end", gap: 8,
    paddingHorizontal: 12, paddingVertical: 10,
    borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.fog || "#EAECEF",
    backgroundColor: C.paper || "#F7F5F2",
  },
  composerInput: {
    flex: 1, maxHeight: 100, minHeight: 42,
    borderRadius: 2, paddingHorizontal: 14, paddingVertical: 10,
    backgroundColor: C.white || "#fff", fontSize: 14, color: C.navy900,
    borderWidth: 1, borderColor: "rgba(31,53,86,0.08)",
  },
  sendBtn: {
    width: 42, height: 42, borderRadius: 2,
    backgroundColor: C.gold600, alignItems: "center", justifyContent: "center",
  },
  errWrap: { flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: C.cream50 },
  errText: { color: C.ink500, marginBottom: 12 },
  errBack: { color: C.gold600, fontWeight: "700" },
});
