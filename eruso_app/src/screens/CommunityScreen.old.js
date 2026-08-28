/**
 * src/screens/CommunityScreen.js
 * 커뮤니티 — 의견 피드 + 의견 쓰기
 *
 * 탭:
 *   📋 의견 목록  — 공개 피드 (공감순 정렬, 카테고리 필터)
 *   ✏️ 의견 쓰기  — 제출 폼
 */
import React, { useState, useCallback } from "react";
import {
  View, Text, ScrollView, TouchableOpacity, TextInput,
  StyleSheet, ActivityIndicator, Alert, RefreshControl,
  KeyboardAvoidingView, Platform, StatusBar,
} from "react-native";
import { useFocusEffect } from "@react-navigation/native";
import {
  getFeedbackList,
  submitFeedback,
  upvoteFeedback,
  getMyFeedback,
} from "../api/community";
import _Colors from "../theme/colors";
const Colors = _Colors; // CommonJS — StyleSheet 초기화 안전
import { Spacing } from "../theme/tokens";

// ── 카테고리 메타 ──────────────────────────────────────────────
const CATEGORIES = [
  { value: "all",             label: "전체",      emoji: "📋" },
  { value: "feature_request", label: "기능 제안", emoji: "💡" },
  { value: "bug_report",      label: "오류 신고", emoji: "🐛" },
  { value: "ui_ux",           label: "UI/UX",    emoji: "🎨" },
  { value: "content",         label: "콘텐츠",   emoji: "📝" },
  { value: "pricing",         label: "요금",      emoji: "💳" },
  { value: "other",           label: "기타",      emoji: "💬" },
];

const STATUS_META = {
  pending:   { label: "접수",    color: "#6b7a99" },
  reviewing: { label: "검토 중", color: "#e6a817" },
  approved:  { label: "승인",    color: "#27ae60" },
  applied:   { label: "반영 완료", color: Colors?.gold ?? Colors.gold600 },
  rejected:  { label: "반려",    color: "#c0392b" },
  deferred:  { label: "보류",    color: "#8e44ad" },
};

const PRIORITY_META = {
  low:    { label: "낮음",  color: Colors.ink400 },
  medium: { label: "보통",  color: "#e6a817" },
  high:   { label: "높음",  color: "#e67e22" },
  urgent: { label: "긴급",  color: "#c0392b" },
};

// ── 카테고리 라벨 ─────────────────────────────────────────────
function catLabel(val) {
  const c = CATEGORIES.find((c) => c.value === val);
  return c ? `${c.emoji} ${c.label}` : val;
}

// ── 날짜 포맷 ──────────────────────────────────────────────────
function fmtDate(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  return `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, "0")}.${String(d.getDate()).padStart(2, "0")}`;
}

// ══════════════════════════════════════════════════════════════════
// 의견 카드
// ══════════════════════════════════════════════════════════════════
function FeedbackCard({ item, onUpvote, upvoted }) {
  const st  = STATUS_META[item.status]   ?? { label: item.status,   color: "#6b7a99" };
  const pri = PRIORITY_META[item.ai_priority] ?? null;

  return (
    <View style={C.card}>
      {/* 상단: 카테고리 + 상태 배지 */}
      <View style={C.cardTop}>
        <Text style={C.catText}>{catLabel(item.category)}</Text>
        <View style={[C.badge, { backgroundColor: st.color + "33", borderColor: st.color }]}>
          <Text style={[C.badgeText, { color: st.color }]}>{st.label}</Text>
        </View>
      </View>

      {/* 제목 */}
      <Text style={C.cardTitle}>{item.title}</Text>

      {/* AI 요약 (있으면) */}
      {item.ai_summary ? (
        <View style={C.aiBox}>
          <Text style={C.aiLabel}>🤖 AI 요약</Text>
          <Text style={C.aiText}>{item.ai_summary}</Text>
        </View>
      ) : (
        <Text style={C.cardContent} numberOfLines={3}>{item.content}</Text>
      )}

      {/* AI 태그 */}
      {item.ai_tags && item.ai_tags.length > 0 && (
        <View style={C.tags}>
          {item.ai_tags.map((t, i) => (
            <View key={i} style={C.tag}>
              <Text style={C.tagText}># {t}</Text>
            </View>
          ))}
        </View>
      )}

      {/* 처리 결과 메모 */}
      {(item.reviewer_note || item.applied_note) && (
        <View style={C.noteBox}>
          <Text style={C.noteLabel}>📌 처리 메모</Text>
          <Text style={C.noteText}>{item.applied_note || item.reviewer_note}</Text>
        </View>
      )}

      {/* 하단: 작성자 + 날짜 + 공감 */}
      <View style={C.cardBottom}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          {pri && (
            <View style={[C.badge, { backgroundColor: pri.color + "22", borderColor: pri.color }]}>
              <Text style={[C.badgeText, { color: pri.color }]}>{pri.label}</Text>
            </View>
          )}
          <Text style={C.author}>{item.author_name ?? "익명"}</Text>
          <Text style={C.date}>{fmtDate(item.created_at)}</Text>
        </View>
        <TouchableOpacity
          style={[C.upvoteBtn, upvoted && C.upvoteBtnOn]}
          onPress={onUpvote}
          activeOpacity={0.8}
        >
          <Text style={[C.upvoteText, upvoted && C.upvoteTextOn]}>
            👍 {item.upvotes ?? 0}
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
  const [tab,       setTab]       = useState("feed");   // "feed" | "write"
  const [catFilter, setCatFilter] = useState("all");

  // 피드 상태
  const [feedList,   setFeedList]   = useState([]);
  const [loading,    setLoading]    = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [upvoted,    setUpvoted]    = useState(new Set());  // 내가 공감한 ID

  // 작성 폼 상태
  const [formCat,     setFormCat]     = useState("feature_request");
  const [formTitle,   setFormTitle]   = useState("");
  const [formContent, setFormContent] = useState("");
  const [formName,    setFormName]    = useState("");
  const [submitting,  setSubmitting]  = useState(false);

  // ── 피드 로드 ───────────────────────────────────────────────
  const loadFeed = useCallback(async () => {
    try {
      const params = catFilter !== "all" ? { category: catFilter } : {};
      const data   = await getFeedbackList(params);
      setFeedList(Array.isArray(data) ? data : []);
    } catch (e) {
      console.error("loadFeed:", e?.message);
    } finally {
      setLoading(false);
    }
  }, [catFilter]);

  useFocusEffect(useCallback(() => { loadFeed(); }, [loadFeed]));

  const onRefresh = async () => { setRefreshing(true); await loadFeed(); setRefreshing(false); };

  // ── 공감 ───────────────────────────────────────────────────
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

  // ── 의견 제출 ──────────────────────────────────────────────
  const handleSubmit = async () => {
    if (!formTitle.trim()) { Alert.alert("입력 필요", "제목을 입력해주세요."); return; }
    if (!formContent.trim() || formContent.length < 5) {
      Alert.alert("입력 필요", "내용을 5자 이상 입력해주세요."); return;
    }
    setSubmitting(true);
    try {
      await submitFeedback({
        category:   formCat,
        title:      formTitle.trim(),
        content:    formContent.trim(),
        guest_name: formName.trim() || undefined,
      });
      Alert.alert("접수 완료 🙏", "의견이 접수됐습니다.\nAI 분석 후 검토할게요!", [
        {
          text: "확인",
          onPress: () => {
            setFormTitle(""); setFormContent(""); setFormName("");
            setTab("feed");
            loadFeed();
          },
        },
      ]);
    } catch (e) {
      Alert.alert("제출 실패", e?.response?.data?.detail || e.message);
    } finally {
      setSubmitting(false);
    }
  };

  // ══════════════════════════════════════════════════════════════
  // 렌더
  // ══════════════════════════════════════════════════════════════
  return (
    <View style={C.root}>
      <StatusBar barStyle="light-content" backgroundColor={Colors.bg} />

      {/* 헤더 */}
      <View style={C.header}>
        <View>
          <Text style={C.headerTitle}>💬 커뮤니티</Text>
          <Text style={C.headerSub}>의견을 남겨주세요. 서비스에 반영됩니다.</Text>
        </View>
      </View>

      {/* 탭 전환 */}
      <View style={C.tabBar}>
        <TouchableOpacity
          style={[C.tabBtn, tab === "feed" && C.tabBtnOn]}
          onPress={() => setTab("feed")}
        >
          <Text style={[C.tabBtnText, tab === "feed" && C.tabBtnTextOn]}>📋 의견 목록</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[C.tabBtn, tab === "write" && C.tabBtnOn]}
          onPress={() => setTab("write")}
        >
          <Text style={[C.tabBtnText, tab === "write" && C.tabBtnTextOn]}>✏️ 의견 쓰기</Text>
        </TouchableOpacity>
      </View>

      {/* ── 피드 탭 ── */}
      {tab === "feed" && (
        <>
          {/* 카테고리 필터 */}
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={C.filterBar}
          >
            {CATEGORIES.map((c) => (
              <TouchableOpacity
                key={c.value}
                style={[C.filterChip, catFilter === c.value && C.filterChipOn]}
                onPress={() => { setCatFilter(c.value); }}
              >
                <Text style={[C.filterText, catFilter === c.value && C.filterTextOn]}>
                  {c.emoji} {c.label}
                </Text>
              </TouchableOpacity>
            ))}
          </ScrollView>

          {loading ? (
            <View style={C.center}><ActivityIndicator size="large" color={Colors.gold} /></View>
          ) : (
            <ScrollView
              contentContainerStyle={C.feedList}
              refreshControl={
                <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={Colors.gold} />
              }
            >
              {feedList.length === 0 ? (
                <View style={C.center}>
                  <Text style={{ fontSize: 44, marginBottom: 12 }}>📭</Text>
                  <Text style={C.emptyText}>아직 의견이 없습니다</Text>
                  <Text style={C.emptySub}>첫 번째 의견을 남겨보세요 →</Text>
                  <TouchableOpacity style={C.emptyBtn} onPress={() => setTab("write")}>
                    <Text style={C.emptyBtnText}>✏️ 의견 쓰기</Text>
                  </TouchableOpacity>
                </View>
              ) : (
                feedList.map((item) => (
                  <FeedbackCard
                    key={item.id}
                    item={item}
                    upvoted={upvoted.has(item.id)}
                    onUpvote={() => handleUpvote(item)}
                  />
                ))
              )}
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
          <ScrollView contentContainerStyle={C.form}>

            {/* 카테고리 선택 */}
            <Text style={C.label}>카테고리</Text>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ gap: 8, paddingBottom: 4 }}
            >
              {CATEGORIES.filter((c) => c.value !== "all").map((c) => (
                <TouchableOpacity
                  key={c.value}
                  style={[C.filterChip, formCat === c.value && C.filterChipOn]}
                  onPress={() => setFormCat(c.value)}
                >
                  <Text style={[C.filterText, formCat === c.value && C.filterTextOn]}>
                    {c.emoji} {c.label}
                  </Text>
                </TouchableOpacity>
              ))}
            </ScrollView>

            {/* 제목 */}
            <Text style={C.label}>제목 <Text style={C.required}>*</Text></Text>
            <TextInput
              style={C.input}
              placeholder="한 줄로 요약해주세요"
              placeholderTextColor={Colors.textSecondary}
              value={formTitle}
              onChangeText={setFormTitle}
              maxLength={200}
            />

            {/* 내용 */}
            <Text style={C.label}>내용 <Text style={C.required}>*</Text></Text>
            <TextInput
              style={[C.input, C.textarea]}
              placeholder="자세히 설명해주세요. 구체적일수록 반영 가능성이 높아집니다."
              placeholderTextColor={Colors.textSecondary}
              value={formContent}
              onChangeText={setFormContent}
              multiline
              maxLength={2000}
              textAlignVertical="top"
            />
            <Text style={C.charCount}>{formContent.length} / 2000</Text>

            {/* 이름 (비로그인용) */}
            <Text style={C.label}>이름 <Text style={C.hint}>(비로그인 시 필요)</Text></Text>
            <TextInput
              style={C.input}
              placeholder="이름 또는 닉네임"
              placeholderTextColor={Colors.textSecondary}
              value={formName}
              onChangeText={setFormName}
              maxLength={50}
            />

            {/* AI 안내 */}
            <View style={C.aiNotice}>
              <Text style={C.aiNoticeText}>
                🤖 제출된 의견은 AI가 자동으로 분류·요약하고,{"\n"}
                담당자가 검토 후 서비스에 반영합니다.
              </Text>
            </View>

            {/* 제출 버튼 */}
            <TouchableOpacity
              style={[C.submitBtn, submitting && { opacity: 0.6 }]}
              onPress={handleSubmit}
              disabled={submitting}
            >
              <Text style={C.submitBtnText}>
                {submitting ? "제출 중..." : "의견 제출하기 →"}
              </Text>
            </TouchableOpacity>

          </ScrollView>
        </KeyboardAvoidingView>
      )}
    </View>
  );
}

// ── 스타일 ────────────────────────────────────────────────────────
const bg   = Colors.cream50;
const card = Colors.paper;
const gold = Colors.gold600;
const sub  = Colors.ink400;

const C = StyleSheet.create({
  root:   { flex: 1, backgroundColor: bg },
  center: { flex: 1, justifyContent: "center", alignItems: "center", paddingVertical: 40 },

  header: {
    paddingHorizontal: 20, paddingTop: 52, paddingBottom: 12,
    borderBottomWidth: 1, borderBottomColor: "rgba(200,160,96,0.15)",
  },
  headerTitle: { color: gold,  fontSize: 20, fontWeight: "700" },
  headerSub:   { color: "#6b7a99", fontSize: 12, marginTop: 2 },

  // 탭 바
  tabBar: {
    flexDirection: "row",
    borderBottomWidth: 1, borderBottomColor: "rgba(200,160,96,0.15)",
  },
  tabBtn:     { flex: 1, paddingVertical: 13, alignItems: "center" },
  tabBtnOn:   { borderBottomWidth: 2, borderBottomColor: gold },
  tabBtnText: { color: sub,  fontSize: 13, fontWeight: "600" },
  tabBtnTextOn:{ color: gold, fontSize: 13, fontWeight: "700" },

  // 필터
  filterBar: { paddingHorizontal: 16, paddingVertical: 10, gap: 8 },
  filterChip: {
    paddingHorizontal: 12, paddingVertical: 6,
    borderRadius: 20, borderWidth: 1, borderColor: "rgba(200,160,96,0.25)",
    backgroundColor: card,
  },
  filterChipOn: { borderColor: gold, backgroundColor: gold + "22" },
  filterText:   { color: "#6b7a99", fontSize: 12 },
  filterTextOn: { color: gold, fontWeight: "700" },

  // 피드
  feedList: { padding: 16, gap: 12, paddingBottom: 40 },

  // 카드
  card: {
    backgroundColor: card,
    borderRadius: 12, padding: 16,
    borderWidth: 1, borderColor: "rgba(200,160,96,0.15)",
  },
  cardTop:     { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 8 },
  catText:     { color: gold, fontSize: 12, fontWeight: "600" },
  badge:       { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 10, borderWidth: 1 },
  badgeText:   { fontSize: 11, fontWeight: "700" },
  cardTitle:   { color: "#fff", fontSize: 15, fontWeight: "700", marginBottom: 8 },
  cardContent: { color: "#a0aec0", fontSize: 13, lineHeight: 19, marginBottom: 10 },

  aiBox:  { backgroundColor: "rgba(200,160,96,0.08)", borderRadius: 8, padding: 10, marginBottom: 10 },
  aiLabel:{ color: gold, fontSize: 11, fontWeight: "700", marginBottom: 4 },
  aiText: { color: "#c0cce0", fontSize: 12, lineHeight: 18 },

  tags:    { flexDirection: "row", flexWrap: "wrap", gap: 6, marginBottom: 10 },
  tag:     { backgroundColor: "rgba(200,160,96,0.12)", paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8 },
  tagText: { color: gold, fontSize: 11 },

  noteBox:  { backgroundColor: "rgba(39,174,96,0.08)", borderRadius: 8, padding: 10, marginBottom: 10, borderLeftWidth: 3, borderLeftColor: "#27ae60" },
  noteLabel:{ color: "#27ae60", fontSize: 11, fontWeight: "700", marginBottom: 4 },
  noteText: { color: "#a0bfa0", fontSize: 12 },

  cardBottom: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginTop: 4 },
  author:     { color: "#6b7a99", fontSize: 11 },
  date:       { color: "#9CA3AF", fontSize: 11 },

  upvoteBtn:    { flexDirection: "row", alignItems: "center", paddingHorizontal: 12, paddingVertical: 6, borderRadius: 16, borderWidth: 1, borderColor: "rgba(200,160,96,0.3)" },
  upvoteBtnOn:  { backgroundColor: gold + "22", borderColor: gold },
  upvoteText:   { color: "#6b7a99", fontSize: 12, fontWeight: "600" },
  upvoteTextOn: { color: gold },

  // 빈 상태
  emptyText:    { color: "#c0cce0", fontSize: 16, fontWeight: "600", marginBottom: 6 },
  emptySub:     { color: "#6b7a99", fontSize: 13, marginBottom: 20 },
  emptyBtn:     { backgroundColor: gold, paddingHorizontal: 24, paddingVertical: 10, borderRadius: 8 },
  emptyBtnText: { color: "#FAF8F5", fontSize: 14, fontWeight: "700" },

  // 폼
  form: { padding: 20, gap: 4, paddingBottom: 60 },
  label:    { color: gold, fontSize: 13, fontWeight: "600", marginTop: 16, marginBottom: 6 },
  required: { color: "#c0392b" },
  hint:     { color: "#6b7a99", fontWeight: "400" },
  input: {
    backgroundColor: card,
    borderWidth: 1, borderColor: "rgba(200,160,96,0.25)",
    borderRadius: 10, padding: 13,
    color: "#fff", fontSize: 14,
  },
  textarea:  { height: 140, paddingTop: 13 },
  charCount: { color: "#9CA3AF", fontSize: 11, textAlign: "right", marginTop: 4 },

  aiNotice: {
    backgroundColor: "rgba(200,160,96,0.07)",
    borderRadius: 10, padding: 14, marginTop: 20,
    borderWidth: 1, borderColor: "rgba(200,160,96,0.2)",
  },
  aiNoticeText: { color: "#8a9ab8", fontSize: 12, lineHeight: 18, textAlign: "center" },

  submitBtn: {
    backgroundColor: gold,
    borderRadius: 12, padding: 15,
    alignItems: "center", marginTop: 20,
  },
  submitBtnText: { color: "#FAF8F5", fontSize: 15, fontWeight: "800" },
});;
