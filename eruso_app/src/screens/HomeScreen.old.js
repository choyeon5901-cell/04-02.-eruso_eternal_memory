/**
 * src/screens/HomeScreen.js
 * 내 추모관 목록 — 카드형
 * 카드 탭 → MemorialDetail (추모공간) 직행
 */
import React, { useState, useCallback, useEffect } from "react";
import {
  View, Text, FlatList, TouchableOpacity, StyleSheet,
  RefreshControl, ActivityIndicator, Alert, Image,
  Dimensions, StatusBar,
} from "react-native";
import { useFocusEffect } from "@react-navigation/native";
import { getMyMemorials } from "../api/memorial";
import { getUser }        from "../api/auth";
import { BASE_URL }       from "../api/client";
import { onMemorialChange } from "../store/memorialStore";
import { Colors, Spacing } from "../theme/tokens";

const { width } = Dimensions.get("window");
const CARD_W = width - Spacing.lg * 2;

function resolveImg(item) {
  const u = item.image_url;
  if (!u) return null;
  return u.startsWith("http") ? u : `${BASE_URL}/${u.replace(/^\//, "")}`;
}

export default function HomeScreen({ navigation }) {
  const [memorials,  setMemorials]  = useState([]);
  const [user,       setUser]       = useState(null);
  const [loading,    setLoading]    = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try {
      const [res, u] = await Promise.all([getMyMemorials(), getUser()]);
      const list = Array.isArray(res) ? res : (res?.memorials ?? []);
      setMemorials(list);
      setUser(u);
    } catch (e) {
      console.error("HomeScreen load:", e?.message, e?.response?.status);
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  // CreateMemorial 완료 신호 → 즉시 재로드
  useEffect(() => {
    const unsub = onMemorialChange(() => load());
    return unsub;
  }, [load]);

  const onRefresh = async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };

  // ── 추모관 카드 탭 → 추모공간 직행 ────────────────────────
  const goToMemorial = (item) => {
    navigation.navigate("MemorialDetail", { memorial: item });
  };

  if (loading) {
    return (
      <View style={S.center}>
        <ActivityIndicator size="large" color={Colors.gold} />
      </View>
    );
  }

  return (
    <View style={S.root}>
      <StatusBar barStyle="light-content" backgroundColor={Colors.bg} />

      {/* 상단 헤더 */}
      <View style={S.header}>
        <View>
          <Text style={S.greeting}>
            {user?.name ? `${user.name} 님` : "안녕하세요"}
          </Text>
          <Text style={S.sub}>추모관을 선택하세요</Text>
        </View>
        <TouchableOpacity
          style={S.addBtn}
          onPress={() => navigation.navigate("CreateMemorial")}
        >
          <Text style={S.addBtnText}>+ 새 추모관</Text>
        </TouchableOpacity>
      </View>

      {memorials.length === 0 ? (
        <View style={S.center}>
          <Text style={{ fontSize: 52, marginBottom: 16 }}>🕊️</Text>
          <Text style={S.emptyTitle}>아직 추모관이 없습니다</Text>
          <Text style={S.emptySub}>위 버튼으로 첫 추모관을 만들어보세요</Text>
          <TouchableOpacity
            style={S.emptyBtn}
            onPress={() => navigation.navigate("CreateMemorial")}
          >
            <Text style={S.emptyBtnText}>+ 추모관 만들기</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <FlatList
          data={memorials}
          keyExtractor={(item) => String(item.id)}
          contentContainerStyle={S.list}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onRefresh}
              tintColor={Colors.gold}
            />
          }
          renderItem={({ item }) => {
            const uri  = resolveImg(item);
            const name = item.deceased?.name || item.title || "추모관";
            const dday = item.d_day;

            return (
              <TouchableOpacity
                style={S.card}
                onPress={() => goToMemorial(item)}
                activeOpacity={0.88}
              >
                {/* 배경 이미지 */}
                <View style={S.cardBg}>
                  {uri ? (
                    <Image source={{ uri }} style={S.cardBgImg} resizeMode="cover" />
                  ) : (
                    <View style={[S.cardBgImg, S.cardBgFallback]}>
                      <Text style={{ fontSize: 44 }}>🕊️</Text>
                    </View>
                  )}
                  {/* 어두운 오버레이 */}
                  <View style={S.cardOverlay} />
                </View>

                {/* 카드 내용 */}
                <View style={S.cardBody}>
                  {/* 코너 장식 */}
                  <View style={[S.corner, S.cornerTL]} />
                  <View style={[S.corner, S.cornerTR]} />
                  <View style={[S.corner, S.cornerBL]} />
                  <View style={[S.corner, S.cornerBR]} />

                  <Text style={S.cardName}>{name}</Text>

                  {item.deceased?.birth_date || item.deceased?.death_date ? (
                    <Text style={S.cardDate}>
                      {item.deceased.birth_date ?? "?"}  —  {item.deceased.death_date ?? "?"}
                    </Text>
                  ) : null}

                  {dday != null ? (
                    <View style={S.ddayBadge}>
                      <Text style={S.ddayText}>기일 D-{dday}</Text>
                    </View>
                  ) : null}

                  <View style={S.cardEnter}>
                    <Text style={S.cardEnterText}>추모공간 입장 →</Text>
                  </View>
                </View>
              </TouchableOpacity>
            );
          }}
        />
      )}
    </View>
  );
}

const CARD_H = 200;

const S = StyleSheet.create({
  root:   { flex: 1, backgroundColor: Colors.bg },
  center: { flex: 1, justifyContent: "center", alignItems: "center", backgroundColor: Colors.bg },

  // 헤더
  header: {
    flexDirection: "row", alignItems: "center", justifyContent: "space-between",
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.xl + 8,
    paddingBottom: Spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: "rgba(200,160,96,0.15)",
  },
  greeting: { color: Colors.gold,  fontSize: 18, fontWeight: "700" },
  sub:      { color: Colors.textSecondary, fontSize: 12, marginTop: 2 },
  addBtn: {
    borderWidth: 1, borderColor: Colors.gold,
    paddingHorizontal: 14, paddingVertical: 8,
    borderRadius: 8,
  },
  addBtnText: { color: Colors.gold, fontSize: 13, fontWeight: "700" },

  // 빈 상태
  emptyTitle: { color: Colors.text, fontSize: 18, fontWeight: "700", marginBottom: 8 },
  emptySub:   { color: Colors.textSecondary, fontSize: 13, marginBottom: 24 },
  emptyBtn: {
    backgroundColor: Colors.gold,
    paddingHorizontal: 28, paddingVertical: 12,
    borderRadius: 10,
  },
  emptyBtnText: { color: Colors.cream50, fontSize: 15, fontWeight: "700" },

  // 목록
  list: { padding: Spacing.lg, gap: Spacing.md },

  // 카드
  card: {
    width: CARD_W,
    height: CARD_H,
    borderRadius: 14,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: "rgba(200,160,96,0.3)",
  },
  cardBg:        { ...StyleSheet.absoluteFillObject },
  cardBgImg:     { width: "100%", height: "100%" },
  cardBgFallback:{ backgroundColor: Colors.paper, justifyContent: "center", alignItems: "center" },
  cardOverlay:   { ...StyleSheet.absoluteFillObject, backgroundColor: "rgba(10,16,30,0.62)" },

  // 카드 텍스트 레이어
  cardBody: {
    flex: 1,
    padding: 18,
    justifyContent: "flex-end",
  },
  cardName: {
    color: "#fff",
    fontSize: 22,
    fontWeight: "800",
    letterSpacing: 1,
    textShadowColor: "rgba(0,0,0,0.7)",
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 4,
    marginBottom: 4,
  },
  cardDate: {
    color: "rgba(255,255,255,0.65)",
    fontSize: 12,
    marginBottom: 8,
  },
  ddayBadge: {
    alignSelf: "flex-start",
    backgroundColor: "rgba(200,160,96,0.85)",
    paddingHorizontal: 10, paddingVertical: 3,
    borderRadius: 10, marginBottom: 10,
  },
  ddayText: { color: Colors.cream50, fontSize: 11, fontWeight: "700" },

  cardEnter: {
    alignSelf: "flex-end",
    borderWidth: 1, borderColor: "rgba(200,160,96,0.6)",
    paddingHorizontal: 12, paddingVertical: 5,
    borderRadius: 6,
  },
  cardEnterText: { color: Colors.gold, fontSize: 12, fontWeight: "600" },

  // 코너 장식 (Celtic Gold Corner)
  corner: {
    position: "absolute",
    width: 14, height: 14,
    borderColor: "rgba(200,160,96,0.7)",
  },
  cornerTL: { top: 8, left: 8,   borderTopWidth: 2, borderLeftWidth: 2 },
  cornerTR: { top: 8, right: 8,  borderTopWidth: 2, borderRightWidth: 2 },
  cornerBL: { bottom: 8, left: 8,  borderBottomWidth: 2, borderLeftWidth: 2 },
  cornerBR: { bottom: 8, right: 8, borderBottomWidth: 2, borderRightWidth: 2 },
});
