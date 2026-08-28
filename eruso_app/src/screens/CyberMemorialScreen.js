/**
 * src/screens/CyberMemorialScreen.js
 * 사이버추모관 — 공개 추모관 목록 + 상세 연결
 *
 * 데이터: GET /api/app/public-memorials (비로그인 가능)
 * 상세:  navigation.navigate("MemorialDetail", { memorial })
 */
import React, { useState, useCallback } from "react";
import {
  View, Text, TouchableOpacity, StyleSheet,
  FlatList, Image, RefreshControl, TextInput,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { useFocusEffect } from "@react-navigation/native";
import { useTranslation } from "react-i18next";
import { getPublicMemorials, getPublicMemorial } from "../api/memorial";
import { BASE_URL } from "../api/client";
import { ICONS } from "../constants/iconMap";
import _Colors from "../theme/colors";
const C = _Colors;
import { Spacing, Shadows, Radius } from "../theme/tokens";

/* ─── 이미지 URL 해석 ─── */
function resolveImg(u) {
  if (!u) return null;
  return u.startsWith("http") ? u : `${BASE_URL}/${u.replace(/^\//, "")}`;
}

/* ─── 추모관 카드 ─── */
function MemCard({ item, onPress, t }) {
  const img = resolveImg(item.image_url);
  const name = item.title || item.deceased_name || t("common.memorial");
  return (
    <TouchableOpacity style={S.card} onPress={onPress} activeOpacity={0.85}>
      <View style={S.cardThumb}>
        {img
          ? <Image source={{ uri: img }} style={StyleSheet.absoluteFill} resizeMode="cover" />
          : <LinearGradient
              colors={[C.navy900, C.navy800]}
              style={StyleSheet.absoluteFill}
            />
        }
        <LinearGradient
          colors={["transparent", "rgba(15,20,40,0.7)"]}
          style={S.cardOverlay}
        />
        <View style={S.cardBadge}>
          <Text style={S.cardBadgeText}>{t("cyberMemorial.publicBadge")}</Text>
        </View>
      </View>
      <View style={S.cardBody}>
        <Text style={S.cardName} numberOfLines={1}>
          {t("cyberMemorial.deceasedName", { name })}
        </Text>
        {item.title && item.deceased_name && (
          <Text style={S.cardSub} numberOfLines={1}>{item.title}</Text>
        )}
      </View>
      <Ionicons name={ICONS.chevronRight} size={16} color={C.ink400} style={{ marginRight: 4 }} />
    </TouchableOpacity>
  );
}

export default function CyberMemorialScreen({ navigation }) {
  const { t } = useTranslation();
  const [items,      setItems]      = useState([]);
  const [loading,    setLoading]    = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [query,      setQuery]      = useState("");
  const [page,       setPage]       = useState(1);
  const [hasMore,    setHasMore]    = useState(true);

  const load = useCallback(async (reset = false) => {
    const p = reset ? 1 : page;
    try {
      const data = await getPublicMemorials(p, 20);
      if (reset) {
        setItems(data);
        setPage(2);
      } else {
        setItems((prev) => [...prev, ...data]);
        setPage((prev) => prev + 1);
      }
      setHasMore(data.length === 20);
    } catch {
      setItems((prev) => (reset ? [] : prev));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [page]);

  useFocusEffect(useCallback(() => { load(true); }, []));

  const onRefresh = () => { setRefreshing(true); load(true); };
  const onEndReached = () => { if (hasMore && !loading) load(false); };

  // 검색 필터 (로컬)
  const filtered = query.trim()
    ? items.filter((it) =>
        (it.title || "").includes(query) ||
        (it.deceased_name || "").includes(query) ||
        (it.memorial_name || "").includes(query)
      )
    : items;

  const handlePress = async (item) => {
    try {
      // 상세 데이터 로드 후 MemorialDetail로 이동
      const detail = await getPublicMemorial(item.id);
      navigation.navigate("MemorialDetail", {
        memorial: { ...item, ...detail, id: item.id },
        readOnly: true,
      });
    } catch {
      // 목록 데이터만으로 이동 (비공개 전환 등 예외 처리)
      navigation.navigate("MemorialDetail", {
        memorial: item,
        readOnly: true,
      });
    }
  };

  return (
    <View style={S.root}>
      {/* HERO */}
      <View style={S.hero}>
        <LinearGradient
          colors={[C.navy900, C.navy800, C.navy700]}
          start={{ x: 0.1, y: 0 }}
          end={{ x: 0.9, y: 1 }}
          style={StyleSheet.absoluteFill}
        />
        <TouchableOpacity
          style={S.backBtn}
          onPress={() => navigation.goBack()}
          accessibilityRole="button"
          accessibilityLabel={t("common.back")}
        >
          <Ionicons name={ICONS.arrowLeft} size={20} color={C.cream100} />
        </TouchableOpacity>
        <View style={S.heroContent}>
          <Text style={S.heroEyebrow}>{t("cyberMemorial.eyebrow")}</Text>
          <Text style={S.heroTitle}>{t("cyberMemorial.title")}</Text>
          <Text style={S.heroSub}>{t("cyberMemorial.subtitle")}</Text>
        </View>
      </View>

      {/* 검색바 */}
      <View style={S.searchWrap}>
        <Ionicons name={ICONS.search} size={16} color={C.ink400} style={{ marginRight: 8 }} />
        <TextInput
          style={S.searchInput}
          placeholder={t("cyberMemorial.searchPlaceholder")}
          placeholderTextColor={C.ink400}
          value={query}
          onChangeText={setQuery}
          returnKeyType="search"
        />
        {query.length > 0 && (
          <TouchableOpacity onPress={() => setQuery("")}>
            <Ionicons name={ICONS.close} size={16} color={C.ink400} />
          </TouchableOpacity>
        )}
      </View>

      {/* 목록 */}
      <FlatList
        data={filtered}
        keyExtractor={(it) => String(it.id)}
        renderItem={({ item }) => (
          <MemCard item={item} onPress={() => handlePress(item)} t={t} />
        )}
        contentContainerStyle={S.list}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={C.gold600}
            colors={[C.gold600]}
          />
        }
        onEndReached={onEndReached}
        onEndReachedThreshold={0.4}
        ListEmptyComponent={
          <View style={S.emptyWrap}>
            {loading
              ? <Text style={S.emptyText}>{t("common.loading")}</Text>
              : <>
                  <Ionicons name={ICONS.flower} size={48} color={C.gold400} />
                  <Text style={S.emptyTitle}>{t("cyberMemorial.emptyTitle")}</Text>
                  <Text style={S.emptyText}>{t("cyberMemorial.emptySub")}</Text>
                </>
            }
          </View>
        }
        showsVerticalScrollIndicator={false}
      />
    </View>
  );
}

/* ─── 스타일 ─── */
const CARD_THUMB_H = 80;
const HERO_H = 160;
const NAV_TOP = 50;

const S = StyleSheet.create({
  root: { flex: 1, backgroundColor: C.cream50 },

  hero: {
    height: HERO_H,
    overflow: "hidden",
    justifyContent: "flex-end",
  },
  backBtn: {
    position: "absolute",
    top: NAV_TOP,
    left: 16,
    width: 36,
    height: 36,
    borderRadius: 2,
    backgroundColor: "rgba(255,255,255,0.15)",
    alignItems: "center",
    justifyContent: "center",
    zIndex: 2,
  },
  heroContent: {
    padding: 20,
    paddingTop: 0,
    position: "relative",
    zIndex: 1,
  },
  heroEyebrow: {
    fontSize: 10,
    fontWeight: "600",
    color: C.gold600,
    letterSpacing: 2,
    marginBottom: 4,
  },
  heroTitle: {
    fontSize: 22,
    fontWeight: "700",
    color: C.cream50,
    lineHeight: 28,
  },
  heroSub: {
    fontSize: 12,
    color: "rgba(250,248,245,0.7)",
    marginTop: 4,
  },

  searchWrap: {
    flexDirection: "row",
    alignItems: "center",
    margin: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
    backgroundColor: C.white,
    borderRadius: 2,
    borderWidth: 1,
    borderColor: "rgba(31,53,86,0.1)",
  },
  searchInput: {
    flex: 1,
    fontSize: 13,
    color: C.ink900,
    paddingVertical: 0,
  },

  list: { paddingHorizontal: 12, paddingBottom: 40 },

  card: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: C.white,
    borderRadius: 2,
    marginBottom: 10,
    overflow: "hidden",
    shadowColor: "rgba(31,53,86,1)",
    shadowOpacity: 0.06,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 3 },
    elevation: 2,
  },
  cardThumb: {
    width: CARD_THUMB_H,
    height: CARD_THUMB_H,
    backgroundColor: C.navy900,
    flexShrink: 0,
    position: "relative",
  },
  cardOverlay: {
    ...StyleSheet.absoluteFillObject,
  },
  cardBadge: {
    position: "absolute",
    bottom: 4,
    left: 4,
    backgroundColor: "rgba(199,166,91,0.85)",
    borderRadius: 2,
    paddingHorizontal: 5,
    paddingVertical: 2,
  },
  cardBadgeText: {
    fontSize: 9,
    fontWeight: "700",
    color: C.white,
  },
  cardBody: {
    flex: 1,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  cardName: {
    fontSize: 14,
    fontWeight: "700",
    color: C.ink900,
    lineHeight: 20,
  },
  cardSub: {
    fontSize: 11,
    fontWeight: "400",
    color: C.ink500,
    marginTop: 2,
  },

  emptyWrap: {
    alignItems: "center",
    paddingTop: 60,
    paddingBottom: 40,
    gap: 10,
  },
  emptyTitle: {
    fontSize: 15,
    fontWeight: "700",
    color: C.ink500,
  },
  emptyText: {
    fontSize: 13,
    color: C.ink400,
  },
});
