/**
 * src/screens/PublicMemorialScreen.js
 * 공개 추모관 목록 — 비로그인도 조회 가능
 */
import React, { useState, useEffect, useCallback } from "react";
import {
  View, Text, TouchableOpacity, FlatList, StyleSheet,
  Image, RefreshControl, TextInput,
} from "react-native";
import axios from "axios";
import { BASE_URL } from "../api/client";

const AMBER = "#d4af37";
const NAVY  = "#14213d";

function MemorialCard({ item, onPress }) {
  const imgUri = item.image_url
    ? (item.image_url.startsWith("http") ? item.image_url : `${BASE_URL}${item.image_url}`)
    : null;
  const name = item.deceased_name || item.title || "추모관";

  return (
    <TouchableOpacity style={S.card} onPress={() => onPress(item)} activeOpacity={0.85}>
      <View style={S.cardImg}>
        {imgUri
          ? <Image source={{ uri: imgUri }} style={S.cardImgInner} resizeMode="cover" />
          : <Text style={{ fontSize: 32 }}>🕊️</Text>
        }
      </View>
      <View style={S.cardBody}>
        <Text style={S.cardName}>{name}</Text>
        {item.title && item.deceased_name && (
          <Text style={S.cardSub}>{item.title}</Text>
        )}
        {item.description ? (
          <Text style={S.cardDesc} numberOfLines={2}>{item.description}</Text>
        ) : null}
        <View style={S.cardFooter}>
          <Text style={S.cardVisit}>🕯️ 추모하기</Text>
        </View>
      </View>
    </TouchableOpacity>
  );
}

export default function PublicMemorialScreen({ navigation }) {
  const [memorials,  setMemorials]  = useState([]);
  const [filtered,   setFiltered]   = useState([]);
  const [refreshing, setRefreshing] = useState(false);
  const [search,     setSearch]     = useState("");
  const [loading,    setLoading]    = useState(true);

  const load = useCallback(async () => {
    try {
      const res = await axios.get(`${BASE_URL}/api/app/public-memorials`);
      const data = Array.isArray(res.data) ? res.data : [];
      setMemorials(data);
      setFiltered(data);
    } catch { setMemorials([]); setFiltered([]); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { load(); }, [load]);

  const onRefresh = async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };

  const onSearch = (text) => {
    setSearch(text);
    if (!text.trim()) { setFiltered(memorials); return; }
    const q = text.toLowerCase();
    setFiltered(memorials.filter(m =>
      (m.deceased_name || "").toLowerCase().includes(q) ||
      (m.title || "").toLowerCase().includes(q)
    ));
  };

  const handlePress = (item) => {
    // 공개 추모관 → 추모공간으로 진입 (memorial 객체 구성)
    const memorial = {
      id: item.id,
      title: item.title,
      image_url: item.image_url,
      description: item.description,
      is_public: true,
      deceased: { name: item.deceased_name },
    };
    navigation.navigate("MemorialDetail", { memorial, readOnly: true });
  };

  return (
    <View style={S.root}>
      {/* 헤더 */}
      <View style={S.header}>
        <Text style={S.headerTitle}>🌐 공개 추모관</Text>
        <Text style={S.headerSub}>누구나 방문할 수 있는 추모 공간입니다</Text>
      </View>

      {/* 검색 */}
      <View style={S.searchWrap}>
        <TextInput
          style={S.searchInput}
          placeholder="이름으로 검색..."
          placeholderTextColor="#94a3b8"
          value={search}
          onChangeText={onSearch}
        />
      </View>

      <FlatList
        data={filtered}
        keyExtractor={(item) => String(item.id)}
        contentContainerStyle={S.list}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={AMBER} />}
        ListEmptyComponent={
          !loading ? (
            <View style={S.empty}>
              <Text style={{ fontSize: 48 }}>🕊️</Text>
              <Text style={S.emptyText}>공개된 추모관이 없습니다</Text>
            </View>
          ) : null
        }
        renderItem={({ item }) => <MemorialCard item={item} onPress={handlePress} />}
      />
    </View>
  );
}

const S = StyleSheet.create({
  root: { flex: 1, backgroundColor: "#0d1829" },

  header: {
    backgroundColor: NAVY, paddingTop: 54, paddingBottom: 20,
    paddingHorizontal: 20,
  },
  headerTitle: { fontSize: 20, fontWeight: "900", color: "#fff" },
  headerSub:   { fontSize: 12, color: "rgba(255,255,255,0.5)", marginTop: 4 },

  searchWrap: {
    backgroundColor: NAVY, paddingHorizontal: 16, paddingBottom: 14,
  },
  searchInput: {
    backgroundColor: "rgba(255,255,255,0.08)",
    borderRadius: 12, paddingHorizontal: 16, paddingVertical: 11,
    fontSize: 14, color: "#fff",
    borderWidth: 1, borderColor: "rgba(200,169,110,0.2)",
  },

  list: { padding: 16, gap: 12, paddingBottom: 40 },

  card: {
    backgroundColor: "#1a2a42", borderRadius: 16,
    flexDirection: "row", overflow: "hidden",
    borderWidth: 1, borderColor: "rgba(200,169,110,0.15)",
  },
  cardImg: {
    width: 90, height: 110,
    backgroundColor: "#0d1829",
    justifyContent: "center", alignItems: "center",
  },
  cardImgInner: { width: 90, height: 110 },
  cardBody:   { flex: 1, padding: 14, justifyContent: "space-between" },
  cardName:   { fontSize: 16, fontWeight: "900", color: "#fff" },
  cardSub:    { fontSize: 12, color: "rgba(255,255,255,0.4)", marginTop: 2 },
  cardDesc:   { fontSize: 13, color: "rgba(255,255,255,0.6)", marginTop: 6, lineHeight: 18 },
  cardFooter: { marginTop: 8 },
  cardVisit:  { fontSize: 12, color: AMBER, fontWeight: "700" },

  empty:     { alignItems: "center", padding: 60 },
  emptyText: { fontSize: 15, fontWeight: "700", color: "rgba(255,255,255,0.4)", marginTop: 12 },
});
