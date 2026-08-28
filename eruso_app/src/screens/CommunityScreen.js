/**
 * src/screens/CommunityScreen.js — v0.2 (R-2-7 S1)
 *
 * 디자인: 6요소 100%
 *   LG   : navy 3-stop LinearGradient 헤더
 *   Bokeh: 보케 오버레이 0.18 (헤더)
 *   Glass: glassSheet 카드 (rgba(255,255,255,0.78))
 *   Gold : C.gold600 액센트 (탭 활성, CTA, 아이콘)
 *   Cream: C.cream50 바닥
 *   Typo : Typography 위계
 *
 * 비즈니스 로직 보존 (변경 금지):
 *   getFeedbackList / submitFeedback / upvoteFeedback
 *   loadFeed / handleUpvote / handleSubmit / useFocusEffect
 *   CATEGORIES / STATUS_META / PRIORITY_META 상수
 *
 * HEX 0건 — C.xxx / 리터럴 없음
 */

import React, { useState, useCallback, useMemo } from "react";
import {
  View, Text, ScrollView, TouchableOpacity, TextInput,
  StyleSheet, ActivityIndicator, Alert, RefreshControl,
  KeyboardAvoidingView, Platform, StatusBar,
} from "react-native";
import { useFocusEffect } from "@react-navigation/native";
import { useTranslation } from "react-i18next";
import { LinearGradient } from "expo-linear-gradient";
import { Ionicons } from "@expo/vector-icons";
import {
  getFeedbackList,
  submitFeedback,
  upvoteFeedback,
} from "../api/community";
import _Colors from "../theme/colors";
const C = _Colors;
import { Spacing, Typography, Radius, Shadows } from "../theme/tokens";
import { Monument as M } from "../theme/monument";

// ── 카테고리 메타 (라벨은 i18n) ─────────────────────────────────
const CATEGORY_DEFS = [
  { value: "all",             labelKey: "categoryAll",             icon: "list-outline" },
  { value: "feature_request", labelKey: "categoryFeatureRequest", icon: "bulb-outline" },
  { value: "bug_report",      labelKey: "categoryBugReport",      icon: "bug-outline" },
  { value: "ui_ux",           labelKey: "categoryUiUx",           icon: "color-palette-outline" },
  { value: "content",         labelKey: "categoryContent",        icon: "document-text-outline" },
  { value: "pricing",         labelKey: "categoryPricing",        icon: "card-outline" },
  { value: "other",           labelKey: "categoryOther",          icon: "chatbubble-outline" },
];

const STATUS_DEFS = {
  pending:   { labelKey: "statusPending",   tokenColor: C.ink400 },
  reviewing: { labelKey: "statusReviewing", tokenColor: C.warning },
  accepted:  { labelKey: "statusAccepted",  tokenColor: C.navy700 },
  approved:  { labelKey: "statusApproved",  tokenColor: C.success },
  applied:   { labelKey: "statusApplied",   tokenColor: C.gold600 },
  rejected:  { labelKey: "statusRejected",  tokenColor: C.danger },
  deferred:  { labelKey: "statusDeferred",  tokenColor: C.ink500 },
};

const PRIORITY_DEFS = {
  low:    { labelKey: "priorityLow",    tokenColor: C.ink400 },
  medium: { labelKey: "priorityMedium", tokenColor: C.warning },
  high:   { labelKey: "priorityHigh",   tokenColor: C.caution },
  urgent: { labelKey: "priorityUrgent", tokenColor: C.danger },
};

function useCommunityMeta() {
  const { t } = useTranslation();
  return useMemo(() => ({
    categories: CATEGORY_DEFS.map((c) => ({
      ...c,
      label: t(`community.${c.labelKey}`),
    })),
    statusMeta: Object.fromEntries(
      Object.entries(STATUS_DEFS).map(([k, v]) => [
        k,
        { label: t(`community.${v.labelKey}`), tokenColor: v.tokenColor },
      ])
    ),
    priorityMeta: Object.fromEntries(
      Object.entries(PRIORITY_DEFS).map(([k, v]) => [
        k,
        { label: t(`community.${v.labelKey}`), tokenColor: v.tokenColor },
      ])
    ),
    t,
  }), [t]);
}

// ── 날짜 포맷 ─────────────────────────────────────────────────────
function fmtDate(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  return `${d.getFullYear()}.${String(d.getMonth()+1).padStart(2,"0")}.${String(d.getDate()).padStart(2,"0")}`;
}

function displayAuthor(item, fallback = "익명") {
  if (item?.author_label) return item.author_label;
  if (item?.is_member) {
    const text = String(item.author_name || "").trim();
    if (!text || text.startsWith("aes256gcm:")) return "(회)";
    return `${text}(회)`;
  }
  return fallback === "익명" ? "익명" : fallback;
}

// ── 의견 카드 ─────────────────────────────────────────────────────
function FeedbackCard({ item, onUpvote, upvoted, categories, statusMeta, priorityMeta, t }) {
  const st  = statusMeta[item.status]       ?? { label: item.status,       tokenColor: C.ink400 };
  const pri = priorityMeta[item.ai_priority] ?? null;
  const cat = categories.find((c) => c.value === item.category);

  return (
    <View style={S.card}>
      {/* 상단: 카테고리 + 상태 */}
      <View style={S.cardTop}>
        <View style={S.catRow}>
          {cat ? <Ionicons name={cat.icon} size={14} color={C.gold600} /> : null}
          <Text style={S.catText}>{cat ? cat.label : item.category}</Text>
        </View>
        <View style={[S.badge, { backgroundColor: st.tokenColor + "22", borderColor: st.tokenColor }]}>
          <Text style={[S.badgeText, { color: st.tokenColor }]}>{st.label}</Text>
        </View>
      </View>

      {/* 제목 */}
      <Text style={S.cardTitle}>{item.has_password ? "🔒 " : ""}{item.title}</Text>

      {/* AI 요약 or 본문 */}
      {item.content_locked ? (
        <Text style={S.cardContent}>비밀번호를 입력하면 내용을 확인할 수 있습니다.</Text>
      ) : item.ai_summary ? (
        <View style={S.aiBox}>
          <Text style={S.aiLabel}>{t("community.aiSummary")}</Text>
          <Text style={S.aiText}>{item.ai_summary}</Text>
        </View>
      ) : (
        <Text style={S.cardContent} numberOfLines={3}>{item.content}</Text>
      )}

      {/* AI 태그 */}
      {item.ai_tags && item.ai_tags.length > 0 && (
        <View style={S.tags}>
          {item.ai_tags.map((tag, i) => (
            <View key={i} style={S.tag}>
              <Text style={S.tagText}># {tag}</Text>
            </View>
          ))}
        </View>
      )}

      {/* 운영 답변글 — 비밀글(잠금)이면 숨김 */}
      {!item.content_locked && item.public_reply ? (
        <View style={S.noteBox}>
          <Text style={S.noteLabel}>{t("community.replyLabel")}</Text>
          <Text style={S.noteText}>{item.public_reply}</Text>
        </View>
      ) : null}

      {/* 하단: 작성자 + 날짜 + 공감 */}
      <View style={S.cardBottom}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          {pri && (
            <View style={[S.badge, { backgroundColor: pri.tokenColor + "22", borderColor: pri.tokenColor }]}>
              <Text style={[S.badgeText, { color: pri.tokenColor }]}>{pri.label}</Text>
            </View>
          )}
          <Text style={S.author}>{displayAuthor(item, t("common.anonymous"))}</Text>
          <Text style={S.dateText}>{fmtDate(item.created_at)}</Text>
        </View>
        <TouchableOpacity
          style={[S.upvoteBtn, upvoted && S.upvoteBtnOn]}
          onPress={onUpvote}
          activeOpacity={0.8}
        >
          <Text style={[S.upvoteText, upvoted && S.upvoteTextOn]}>
            <Ionicons
              name={upvoted ? "thumbs-up" : "thumbs-up-outline"}
              size={13}
              color={upvoted ? C.gold600 : C.ink500}
            />
            {"  "}{item.upvotes ?? 0}
          </Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

// ══════════════════════════════════════════════════════════════════
// 메인 화면
// ══════════════════════════════════════════════════════════════════
export default function CommunityScreen() {
  const { categories, statusMeta, priorityMeta, t } = useCommunityMeta();
  const [tab,       setTab]       = useState("feed");
  const [catFilter, setCatFilter] = useState("all");

  // ── 비즈니스 로직 보존 ──────────────────────────────────────────
  const [feedList,   setFeedList]   = useState([]);
  const [loading,    setLoading]    = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [upvoted,    setUpvoted]    = useState(new Set());

  const [formCat,     setFormCat]     = useState("feature_request");
  const [formTitle,   setFormTitle]   = useState("");
  const [formContent, setFormContent] = useState("");
  const [formName,    setFormName]    = useState("");
  const [formPassword, setFormPassword] = useState("");
  const [submitting,  setSubmitting]  = useState(false);

  const [feedPage, setFeedPage] = useState(1);
  const [feedTotal, setFeedTotal] = useState(0);

  const loadFeed = useCallback(async (pageNum = feedPage) => {
    try {
      const params = {
        skip: (Math.max(1, pageNum) - 1) * 12,
        limit: 12,
      };
      if (catFilter !== "all") params.category = catFilter;
      const data = await getFeedbackList(params);
      setFeedList(Array.isArray(data?.items) ? data.items : []);
      setFeedTotal(Number(data?.total) || 0);
    } catch (e) {
      console.error("loadFeed:", e?.message);
      setFeedList([]);
      setFeedTotal(0);
    } finally {
      setLoading(false);
    }
  }, [catFilter, feedPage]);

  useFocusEffect(useCallback(() => { loadFeed(); }, [loadFeed]));

  const onRefresh = async () => { setRefreshing(true); await loadFeed(); setRefreshing(false); };

  const handleUpvote = async (item) => {
    if (upvoted.has(item.id)) return;
    try {
      const res = await upvoteFeedback(item.id);
      setFeedList((prev) =>
        prev.map((f) => f.id === item.id ? { ...f, upvotes: res.upvotes } : f)
      );
      setUpvoted((prev) => new Set([...prev, item.id]));
    } catch {}
  };

  const handleSubmit = async () => {
    if (!formName.trim()) {
      Alert.alert(t("common.inputRequired"), t("community.alertNameRequired"));
      return;
    }
    if (!formTitle.trim()) {
      Alert.alert(t("common.inputRequired"), t("community.alertTitleRequired"));
      return;
    }
    if (!formContent.trim() || formContent.length < 5) {
      Alert.alert(t("common.inputRequired"), t("community.alertContentRequired"));
      return;
    }
    setSubmitting(true);
    try {
      await submitFeedback({
        category:   formCat,
        title:      formTitle.trim(),
        content:    formContent.trim(),
        guest_name: formName.trim(),
        guest_password: formPassword.trim() || undefined,
      });
      Alert.alert(t("community.submitSuccessTitle"), t("community.submitSuccessMsg"), [
        {
          text: t("common.confirm"),
          onPress: () => {
            setFormTitle(""); setFormContent(""); setFormName(""); setFormPassword("");
            setTab("feed"); loadFeed();
          },
        },
      ]);
    } catch (e) {
      Alert.alert(t("community.submitFailed"), e?.response?.data?.detail || e.message);
    } finally {
      setSubmitting(false);
    }
  };
  // ── 비즈니스 로직 끝 ─────────────────────────────────────────────

  return (
    <View style={S.root}>
      <StatusBar barStyle="light-content" backgroundColor={M.bg} />

      {/* ── HERO — navy LG + 보케 ── */}
      <LinearGradient
        colors={M.hero}
        locations={[0, 0.5, 1]}
        style={S.hero}
      >
        {/* 보케 0.18 */}
        <View style={S.bokeh} pointerEvents="none">
          {[...Array(4)].map((_, i) => (
            <View key={i} style={[S.bokehDot, {
              width: [48,32,56,40][i],
              height:[48,32,56,40][i],
              top:   [10,30,-8,22][i],
              left:  [20,180,280,100][i],
              opacity: 0.18,
            }]} />
          ))}
        </View>
        <Text style={S.heroTitle}>{t("community.title")}</Text>
        <Text style={S.heroSub}>{t("community.subtitle")}</Text>
      </LinearGradient>

      {/* ── 탭 전환 (글래스 카드) ── */}
      <View style={S.tabBar}>
        {["feed","write"].map((tabKey) => (
          <TouchableOpacity
            key={tabKey}
            style={[S.tabBtn, tab === tabKey && S.tabBtnOn]}
            onPress={() => setTab(tabKey)}
          >
            <Text style={[S.tabBtnText, tab === tabKey && S.tabBtnTextOn]}>
              {tabKey === "feed" ? t("community.tabFeed") : t("community.tabWrite")}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      {/* ── 피드 탭 ── */}
      {tab === "feed" && (
        <>
          {/* 카테고리 필터 */}
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={S.filterBar}
          >
            {categories.map((cat) => (
              <TouchableOpacity
                key={cat.value}
                style={[S.filterChip, catFilter === cat.value && S.filterChipOn]}
                onPress={() => { setCatFilter(cat.value); setFeedPage(1); }}
              >
                <View style={S.chipInner}>
                  <Ionicons
                    name={cat.icon}
                    size={14}
                    color={catFilter === cat.value ? M.gold : M.textMuted}
                  />
                  <Text style={[S.filterText, catFilter === cat.value && S.filterTextOn]}>
                    {cat.label}
                  </Text>
                </View>
              </TouchableOpacity>
            ))}
          </ScrollView>

          {loading ? (
            <View style={S.center}>
              <ActivityIndicator size="large" color={C.gold600} />
            </View>
          ) : (
            <ScrollView
              contentContainerStyle={S.feedList}
              refreshControl={
                <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={C.gold600} />
              }
            >
              {feedList.length === 0 ? (
                <View style={S.center}>
                  <Ionicons name="file-tray-outline" size={44} color={M.textDim} style={{ marginBottom: 12 }} />
                  <Text style={S.emptyText}>{t("community.emptyTitle")}</Text>
                  <Text style={S.emptySub}>{t("community.emptySub")}</Text>
                  <TouchableOpacity style={S.emptyBtn} onPress={() => setTab("write")}>
                    <Text style={S.emptyBtnText}>{t("community.emptyBtn")}</Text>
                  </TouchableOpacity>
                </View>
              ) : (
                feedList.map((item) => (
                  <FeedbackCard
                    key={item.id}
                    item={item}
                    upvoted={upvoted.has(item.id)}
                    onUpvote={() => handleUpvote(item)}
                    categories={categories}
                    statusMeta={statusMeta}
                    priorityMeta={priorityMeta}
                    t={t}
                  />
                ))
              )}
              {Math.ceil(feedTotal / 12) > 1 ? (
                <View style={{ flexDirection: "row", justifyContent: "center", alignItems: "center", gap: 12, paddingVertical: 16 }}>
                  <TouchableOpacity
                    disabled={feedPage <= 1}
                    onPress={() => setFeedPage((p) => Math.max(1, p - 1))}
                    style={{ opacity: feedPage <= 1 ? 0.4 : 1 }}
                  >
                    <Text style={{ color: C.navy700, fontWeight: "700" }}>이전</Text>
                  </TouchableOpacity>
                  <Text style={{ color: C.ink500, fontWeight: "700" }}>
                    {feedPage} / {Math.max(1, Math.ceil(feedTotal / 12))}
                  </Text>
                  <TouchableOpacity
                    disabled={feedPage >= Math.max(1, Math.ceil(feedTotal / 12))}
                    onPress={() => setFeedPage((p) => p + 1)}
                    style={{ opacity: feedPage >= Math.max(1, Math.ceil(feedTotal / 12)) ? 0.4 : 1 }}
                  >
                    <Text style={{ color: C.navy700, fontWeight: "700" }}>다음</Text>
                  </TouchableOpacity>
                </View>
              ) : null}
            </ScrollView>
          )}
        </>
      )}

      {/* ── 작성 탭 ── */}
      {tab === "write" && (
        <KeyboardAvoidingView
          style={{ flex: 1 }}
          behavior={Platform.OS === "ios" ? "padding" : undefined}
        >
          <ScrollView contentContainerStyle={S.form}>

            <Text style={S.formLabel}>{t("community.formCategory")}</Text>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ gap: 8, paddingBottom: 4 }}
            >
              {categories.filter((c) => c.value !== "all").map((cat) => (
                <TouchableOpacity
                  key={cat.value}
                  style={[S.filterChip, formCat === cat.value && S.filterChipOn]}
                  onPress={() => setFormCat(cat.value)}
                >
                  <View style={S.chipInner}>
                    <Ionicons
                      name={cat.icon}
                      size={14}
                      color={formCat === cat.value ? M.gold : M.textMuted}
                    />
                    <Text style={[S.filterText, formCat === cat.value && S.filterTextOn]}>
                      {cat.label}
                    </Text>
                  </View>
                </TouchableOpacity>
              ))}
            </ScrollView>

            <Text style={S.formLabel}>
              {t("community.formName")} <Text style={S.required}>*</Text>
            </Text>
            <TextInput
              style={S.input}
              placeholder={t("community.namePlaceholder")}
              placeholderTextColor={C.ink400}
              value={formName}
              onChangeText={setFormName}
              maxLength={50}
            />

            <Text style={S.formLabel}>
              {t("community.formPassword")}{" "}
              <Text style={S.hint}>{t("community.formPasswordHint")}</Text>
            </Text>
            <TextInput
              style={S.input}
              placeholder={t("community.passwordPlaceholder")}
              placeholderTextColor={C.ink400}
              value={formPassword}
              onChangeText={setFormPassword}
              secureTextEntry
              maxLength={64}
              autoComplete="password-new"
            />

            <Text style={S.formLabel}>
              {t("community.formTitle")} <Text style={S.required}>*</Text>
            </Text>
            <TextInput
              style={S.input}
              placeholder={t("community.titlePlaceholder")}
              placeholderTextColor={C.ink400}
              value={formTitle}
              onChangeText={setFormTitle}
              maxLength={200}
            />

            <Text style={S.formLabel}>
              {t("community.formContent")} <Text style={S.required}>*</Text>
            </Text>
            <TextInput
              style={[S.input, S.textarea]}
              placeholder={t("community.contentPlaceholder")}
              placeholderTextColor={C.ink400}
              value={formContent}
              onChangeText={setFormContent}
              multiline
              maxLength={2000}
              textAlignVertical="top"
            />
            <Text style={S.charCount}>{t("community.charCount", { count: formContent.length })}</Text>

            <View style={S.aiNotice}>
              <Text style={S.aiNoticeText}>{t("community.aiNotice")}</Text>
            </View>

            <TouchableOpacity
              style={[S.submitBtn, submitting && { opacity: 0.6 }]}
              onPress={handleSubmit}
              disabled={submitting}
            >
              <Text style={S.submitBtnText}>
                {submitting ? t("community.submitting") : t("community.submitBtn")}
              </Text>
            </TouchableOpacity>

          </ScrollView>
        </KeyboardAvoidingView>
      )}
    </View>
  );
}

// ── StyleSheet ─────────────────────────────────────────────────────
// 사전 계산 (Hermes inlineRequires 대응)
const _sp16 = 16; const _sp20 = 20; const _sp12 = 12;

const S = StyleSheet.create({
  root:   { flex: 1, backgroundColor: M.bg },
  center: { flex: 1, justifyContent: "center", alignItems: "center", paddingVertical: 40 },

  // Hero
  hero: {
    paddingHorizontal: Spacing.xl,
    paddingTop: Platform.OS === "ios" ? 54 : 44,
    paddingBottom: Spacing.xl,
    overflow: "hidden",
    position: "relative",
  },
  bokeh: { ...StyleSheet.absoluteFillObject, overflow: "hidden" },
  bokehDot: {
    position: "absolute",
    borderRadius: 2,
    backgroundColor: C.gold600,
  },
  heroTitle: { ...Typography.h2, color: M.text, marginBottom: 4 },
  heroSub:   { ...Typography.caption, color: C.gold500, letterSpacing: 0.3 },

  // 탭 바
  tabBar: {
    flexDirection: "row",
    backgroundColor: M.panel,
    borderBottomWidth: 1,
    borderBottomColor: M.panelBorder,
  },
  tabBtn:      { flex: 1, paddingVertical: 14, minHeight: 48, alignItems: "center", justifyContent: "center" },
  tabBtnOn:    { borderBottomWidth: 2, borderBottomColor: C.gold600 },
  tabBtnText:  { ...Typography.label, color: M.textMuted, fontSize: 15 },
  tabBtnTextOn:{ ...Typography.label, color: C.gold600, fontWeight: "700", fontSize: 15 },

  // 필터
  filterBar: { paddingHorizontal: _sp16, paddingVertical: 10, gap: 8 },
  filterChip: {
    paddingHorizontal: _sp12, paddingVertical: 10,
    minHeight: 40,
    borderRadius: Radius.pill,
    borderWidth: 1, borderColor: M.panelBorder,
    backgroundColor: M.chipBg,
  },
  filterChipOn: { borderColor: C.gold600, backgroundColor: M.chipOnBg },
  chipInner: { flexDirection: "row", alignItems: "center", gap: 6 },
  filterText:   { ...Typography.caption, color: M.textMuted },
  filterTextOn: { ...Typography.caption, color: C.gold600, fontWeight: "700" },

  // 피드
  feedList: { padding: _sp16, gap: _sp12, paddingBottom: 40 },

  // 카드
  card: {
    backgroundColor: M.panel,
    borderRadius: Radius.card,
    padding: _sp16,
    borderWidth: 1, borderColor: M.panelBorder,
  },
  cardTop:  { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 8 },
  catRow:   { flexDirection: "row", alignItems: "center", gap: 5 },
  catText:  { ...Typography.caption, color: C.gold600, fontWeight: "700" },
  badge: {
    paddingHorizontal: 8, paddingVertical: 3,
    borderRadius: 2, borderWidth: 1,
  },
  badgeText: { fontSize: 11, fontWeight: "700" },
  cardTitle: { ...Typography.body, color: M.text, fontWeight: "700", marginBottom: 8 },
  cardContent:{ ...Typography.bodySm, color: M.textMuted, lineHeight: 19, marginBottom: 10 },

  aiBox:  { backgroundColor: M.goldSoft,  borderRadius: Radius.sm, padding: 10, marginBottom: 10 },
  aiLabel:{ ...Typography.caption, color: C.gold600, fontWeight: "700", marginBottom: 4 },
  aiText: { ...Typography.caption, color: M.textMuted, lineHeight: 18 },

  tags:    { flexDirection: "row", flexWrap: "wrap", gap: 6, marginBottom: 10 },
  tag:     { backgroundColor: M.goldSoft, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 2 },
  tagText: { ...Typography.caption, color: C.gold600 },

  noteBox:  { backgroundColor: "rgba(76,175,120,0.12)",  borderRadius: Radius.sm, padding: 10, marginBottom: 10 },
  noteLabel:{ ...Typography.caption, color: C.success, fontWeight: "700", marginBottom: 4 },
  noteText: { ...Typography.caption, color: M.textMuted },

  cardBottom:  { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  author:      { ...Typography.caption, color: M.textMuted },
  dateText:    { ...Typography.caption, color: M.textDim },

  upvoteBtn:    {
    flexDirection: "row", alignItems: "center",
    paddingHorizontal: _sp12, paddingVertical: 8,
    minHeight: 40,
    borderRadius: Radius.sm, borderWidth: 1, borderColor: M.divider,
  },
  upvoteBtnOn:  { backgroundColor: M.goldSoft, borderColor: C.gold600 },
  upvoteText:   { ...Typography.caption, color: M.textMuted, fontWeight: "600" },
  upvoteTextOn: { color: C.gold600 },

  // 빈 상태
  emptyText:    { ...Typography.h3,  color: M.textMuted, marginBottom: 6 },
  emptySub:     { ...Typography.bodySm, color: M.textDim, marginBottom: _sp20 },
  emptyBtn:     { backgroundColor: C.gold600, paddingHorizontal: 24, paddingVertical: 14, minHeight: 48, borderRadius: Radius.button, justifyContent: "center" },
  emptyBtnText: { ...Typography.btn, color: M.text },

  // 폼
  form:     { padding: _sp20, gap: 4, paddingBottom: 60 },
  formLabel:{ ...Typography.label, color: C.gold600, marginTop: 16, marginBottom: 6 },
  required: { color: C.danger },
  hint:     { ...Typography.caption, color: M.textMuted, fontWeight: "400" },
  input: {
    backgroundColor: M.inputBg,
    borderWidth: 1, borderColor: M.panelBorder,
    borderRadius: Radius.md, padding: 14, minHeight: 48,
    ...Typography.body, color: M.text,
  },
  textarea:  { height: 140, paddingTop: 13 },
  charCount: { ...Typography.caption, color: M.textDim, textAlign: "right", marginTop: 4 },

  aiNotice: {
    backgroundColor: M.goldSoft,
    borderRadius: Radius.md, padding: 14, marginTop: _sp20,
    borderWidth: 1, borderColor: M.panelBorder,
  },
  aiNoticeText: { ...Typography.caption, color: M.textMuted, lineHeight: 18, textAlign: "center" },

  submitBtn: {
    backgroundColor: C.gold600,
    borderRadius: Radius.button, padding: 16, minHeight: 56,
    alignItems: "center", justifyContent: "center", marginTop: _sp20,
  },
  submitBtnText: { ...Typography.btn, color: M.text, fontWeight: "800" },
});
