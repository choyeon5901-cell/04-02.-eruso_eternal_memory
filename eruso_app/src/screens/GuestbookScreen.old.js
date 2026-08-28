/**
 * src/screens/GuestbookScreen.js
 * 방명록 — 비로그인 게스트도 작성 가능
 * 공유 링크 → 브라우저 웹뷰 연결
 */
import React, { useState, useEffect, useCallback } from "react";
import {
  View, Text, TextInput, TouchableOpacity,
  FlatList, StyleSheet, Alert, KeyboardAvoidingView,
  Platform, Share, Linking,
} from "react-native";
import { getGuestbook, postGuestbookGuest } from "../api/memorial";
import { getUser } from "../api/auth";
import { BASE_URL } from "../api/client";

const REL_OPTIONS = [
  { key: "family",      label: "가족" },
  { key: "friend",      label: "친구" },
  { key: "colleague",   label: "동료" },
  { key: "acquaintance",label: "지인" },
  { key: "other",       label: "기타" },
];

export default function GuestbookScreen({ route }) {
  const { memorial } = route.params;

  const [entries,   setEntries]   = useState([]);
  const [loading,   setLoading]   = useState(true);
  const [posting,   setPosting]   = useState(false);

  // 작성 폼
  const [guestName, setGuestName] = useState("");
  const [message,   setMessage]   = useState("");
  const [relation,  setRelation]  = useState("");

  // 로그인 여부 (비로그인도 작성 가능)
  const [isLoggedIn, setIsLoggedIn] = useState(false);

  const load = useCallback(async () => {
    try {
      const data = await getGuestbook(memorial.id);
      setEntries(Array.isArray(data) ? data : []);
    } catch { setEntries([]); }
    finally { setLoading(false); }
  }, [memorial.id]);

  useEffect(() => {
    load();
    getUser().then(u => setIsLoggedIn(!!u));
  }, [load]);

  /* 공유 링크 — 공개 추모관 URL */
  const shareUrl = `${BASE_URL}/api/app/memorial/${memorial.id}/public`;

  const handleShare = async () => {
    const name = memorial.deceased?.name || memorial.title;
    try {
      await Share.share({
        title: `${name} 추모관`,
        message: `${name}님의 추모관을 방문해 방명록을 남겨주세요.\n\n${shareUrl}`,
      });
    } catch {}
  };

  /* 브라우저로 열기 */
  const handleOpenBrowser = async () => {
    try {
      await Linking.openURL(shareUrl);
    } catch {
      Alert.alert("오류", "브라우저를 열 수 없습니다.");
    }
  };

  /* 방명록 등록 (비로그인 가능) */
  const handlePost = async () => {
    if (!guestName.trim()) {
      Alert.alert("알림", "이름을 입력해주세요."); return;
    }
    if (!message.trim()) {
      Alert.alert("알림", "메시지를 입력해주세요."); return;
    }
    setPosting(true);
    try {
      await postGuestbookGuest(memorial.id, {
        guest_name:   guestName.trim(),
        message:      message.trim(),
        relationship: relation || undefined,
      });
      setGuestName(""); setMessage(""); setRelation("");
      await load();
      Alert.alert("완료", "방명록에 글을 남겼습니다. 🕊️");
    } catch (e) {
      const detail = e.response?.data?.detail;
      const msg = Array.isArray(detail)
        ? detail.map(d => d.msg).join("\n")
        : (detail || "작성에 실패했습니다.");
      Alert.alert("오류", msg);
    } finally { setPosting(false); }
  };

  const name = memorial.deceased?.name || memorial.title;

  return (
    <KeyboardAvoidingView
      style={S.root}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
      keyboardVerticalOffset={80}
    >
      <FlatList
        data={entries}
        keyExtractor={(item) => String(item.id)}
        contentContainerStyle={S.list}
        ListHeaderComponent={
          <View>
            {/* 공유 배너 */}
            {memorial.is_public && (
              <View style={S.shareBanner}>
                <Text style={S.shareTitle}>🔗 이 추모관을 공유하세요</Text>
                <Text style={S.shareDesc}>
                  링크를 공유하면 앱 없이 브라우저에서도{"\n"}방명록을 볼 수 있습니다.
                </Text>
                <View style={S.shareRow}>
                  <TouchableOpacity style={S.shareBtn} onPress={handleShare}>
                    <Text style={S.shareBtnText}>링크 공유</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={[S.shareBtn, S.browserBtn]} onPress={handleOpenBrowser}>
                    <Text style={[S.shareBtnText, { color: "#14213d" }]}>브라우저로 열기</Text>
                  </TouchableOpacity>
                </View>
              </View>
            )}

            {/* 작성 폼 */}
            <View style={S.form}>
              <Text style={S.formTitle}>✍️ 추모 글 남기기</Text>
              {!isLoggedIn && (
                <View style={S.guestNote}>
                  <Text style={S.guestNoteText}>
                    📌 로그인 없이도 방명록을 남길 수 있습니다.
                  </Text>
                </View>
              )}

              <Text style={S.label}>이름 *</Text>
              <TextInput
                style={S.input}
                placeholder="홍길동"
                placeholderTextColor="#94a3b8"
                value={guestName}
                onChangeText={setGuestName}
              />

              <Text style={S.label}>관계</Text>
              {/* 관계 태그 선택 */}
              <View style={S.relRow}>
                {REL_OPTIONS.map(r => (
                  <TouchableOpacity
                    key={r.key}
                    style={[S.relChip, relation === r.key && S.relChipActive]}
                    onPress={() => setRelation(prev => prev === r.key ? "" : r.key)}
                  >
                    <Text style={[S.relChipText, relation === r.key && S.relChipTextActive]}>
                      {r.label}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              <Text style={S.label}>메시지 *</Text>
              <TextInput
                style={[S.input, S.textarea]}
                placeholder={`${name}님께 추모의 말씀을 남겨주세요...`}
                placeholderTextColor="#94a3b8"
                value={message}
                onChangeText={setMessage}
                multiline
                numberOfLines={4}
                textAlignVertical="top"
              />

              <TouchableOpacity
                style={[S.btn, posting && S.dim]}
                onPress={handlePost}
                disabled={posting}
              >
                <Text style={S.btnText}>{posting ? "등록 중..." : "🕊️ 방명록 남기기"}</Text>
              </TouchableOpacity>
            </View>

            <View style={S.sectionHeader}>
              <Text style={S.sectionTitle}>방명록</Text>
              {entries.length > 0 && (
                <Text style={S.sectionCount}>{entries.length}개</Text>
              )}
            </View>
          </View>
        }
        ListEmptyComponent={
          !loading ? (
            <View style={S.empty}>
              <Text style={S.emptyEmoji}>📭</Text>
              <Text style={S.emptyText}>아직 방명록이 없습니다.</Text>
              <Text style={S.emptySub}>첫 번째 추모 글을 남겨보세요.</Text>
            </View>
          ) : null
        }
        renderItem={({ item }) => (
          <View style={S.entry}>
            <View style={S.entryHeader}>
              <View style={S.entryAvatar}>
                <Text style={S.entryAvatarText}>{(item.guest_name || "?")[0]}</Text>
              </View>
              <View style={{ flex: 1 }}>
                <View style={S.entryNameRow}>
                  <Text style={S.entryName}>{item.guest_name}</Text>
                  {item.relationship && (
                    <View style={S.relBadge}>
                      <Text style={S.relBadgeText}>
                        {REL_OPTIONS.find(r => r.key === item.relationship)?.label || item.relationship}
                      </Text>
                    </View>
                  )}
                </View>
                <Text style={S.entryDate}>{item.created_at}</Text>
              </View>
            </View>
            <Text style={S.entryMsg}>{item.message}</Text>
          </View>
        )}
      />
    </KeyboardAvoidingView>
  );
}

const AMBER = "#d4af37";
const NAVY  = "#14213d";

const S = StyleSheet.create({
  root: { flex: 1, backgroundColor: "#0d1b2a" },
  list: { padding: 16, paddingBottom: 60 },

  /* 공유 배너 */
  shareBanner: {
    backgroundColor: NAVY, borderRadius: 16, padding: 18, marginBottom: 16,
  },
  shareTitle: { fontSize: 14, fontWeight: "800", color: "#fff", marginBottom: 4 },
  shareDesc:  { fontSize: 12, color: "rgba(255,255,255,0.6)", lineHeight: 18, marginBottom: 14 },
  shareRow:   { flexDirection: "row", gap: 10 },
  shareBtn: {
    flex: 1, backgroundColor: AMBER, borderRadius: 10,
    paddingVertical: 10, alignItems: "center",
  },
  browserBtn: { backgroundColor: "rgba(255,255,255,0.9)" },
  shareBtnText: { fontSize: 13, fontWeight: "800", color: NAVY },

  /* 작성 폼 */
  form: {
    backgroundColor: "#fff", borderRadius: 16, padding: 18, marginBottom: 20,
    shadowColor: "#000", shadowOpacity: 0.05, shadowRadius: 8, elevation: 2,
  },
  formTitle: { fontSize: 16, fontWeight: "800", color: NAVY, marginBottom: 12 },
  guestNote: {
    backgroundColor: "rgba(200,169,110,0.1)", borderRadius: 8,
    padding: 10, marginBottom: 12,
    borderLeftWidth: 3, borderLeftColor: AMBER,
  },
  guestNoteText: { fontSize: 12, color: "#a07840", fontWeight: "600" },
  label: { fontSize: 13, fontWeight: "700", color: "#475569", marginBottom: 6, marginTop: 12 },
  input: {
    backgroundColor: "#f8fafc", borderRadius: 10, padding: 13,
    fontSize: 14, color: "#1e293b",
    borderWidth: 1, borderColor: "#e2e8f0",
  },
  textarea: { height: 100, textAlignVertical: "top" },

  /* 관계 칩 */
  relRow: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginBottom: 4 },
  relChip: {
    paddingHorizontal: 14, paddingVertical: 7,
    borderRadius: 20, borderWidth: 1.5, borderColor: "#e2e8f0",
    backgroundColor: "#f8fafc",
  },
  relChipActive:     { borderColor: AMBER, backgroundColor: "rgba(200,169,110,0.1)" },
  relChipText:       { fontSize: 13, color: "#64748b", fontWeight: "600" },
  relChipTextActive: { color: "#a07840", fontWeight: "800" },

  btn: {
    marginTop: 18, backgroundColor: NAVY, borderRadius: 12,
    padding: 15, alignItems: "center",
  },
  dim:     { opacity: 0.6 },
  btnText: { fontSize: 15, fontWeight: "800", color: AMBER },

  /* 목록 헤더 */
  sectionHeader: { flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 12 },
  sectionTitle:  { fontSize: 14, fontWeight: "800", color: "#475569" },
  sectionCount:  {
    backgroundColor: NAVY, borderRadius: 10,
    paddingHorizontal: 8, paddingVertical: 2,
  },

  /* 빈 상태 */
  empty:     { alignItems: "center", paddingVertical: 40 },
  emptyEmoji:{ fontSize: 40, marginBottom: 10 },
  emptyText: { fontSize: 15, fontWeight: "700", color: "#475569" },
  emptySub:  { fontSize: 13, color: "#94a3b8", marginTop: 4 },

  /* 방명록 항목 */
  entry: {
    backgroundColor: "#fff", borderRadius: 14, padding: 16, marginBottom: 10,
    shadowColor: "#000", shadowOpacity: 0.04, shadowRadius: 6, elevation: 1,
  },
  entryHeader:  { flexDirection: "row", alignItems: "center", gap: 10, marginBottom: 10 },
  entryAvatar:  {
    width: 40, height: 40, borderRadius: 20,
    backgroundColor: NAVY, justifyContent: "center", alignItems: "center",
  },
  entryAvatarText: { color: AMBER, fontSize: 17, fontWeight: "900" },
  entryNameRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  entryName:    { fontSize: 14, fontWeight: "800", color: NAVY },
  relBadge:     {
    backgroundColor: "rgba(200,169,110,0.12)", borderRadius: 6,
    paddingHorizontal: 7, paddingVertical: 2,
  },
  relBadgeText: { fontSize: 11, color: "#a07840", fontWeight: "700" },
  entryDate:    { fontSize: 11, color: "#94a3b8", marginTop: 3 },
  entryMsg:     { fontSize: 14, color: "#374151", lineHeight: 22 },
});
