/**
 * PublicMemorialWallScreen — 웹 /memorials/wall 과 동일 네이티브 UX
 * 4·9·16 분할, 검색, 페이지, 칸 탭 → MemorialDetail(공개)
 * 타이포·버튼 가운데 정렬 통일
 */
import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  TextInput,
  ImageBackground,
  Dimensions,
  StatusBar,
  ActivityIndicator,
  Platform,
  ScrollView,
} from "react-native";
import { useFocusEffect } from "@react-navigation/native";
import client, { BASE_URL } from "../api/client";
import { PlatformTabBar } from "../theme/platform";

const { width: SW, height: SH } = Dimensions.get("window");
const GOLD = "#C8A96E";
const CREAM = "#F5F1E8";
const BG = "#070d18";

function topInset() {
  if (Platform.OS === "android") return (StatusBar.currentHeight || 24) + 8;
  const short = Math.min(SW, SH);
  const long = Math.max(SW, SH);
  return long / short > 1.8 ? 52 : 28;
}

function bottomInset() {
  if (Platform.OS === "ios") {
    const short = Math.min(SW, SH);
    const long = Math.max(SW, SH);
    return long / short > 1.8 ? 20 : 8;
  }
  return PlatformTabBar.safeBottomFallback || 8;
}

const SPLIT_MODES = [
  { id: 4, cols: 2, rows: 2, label: "4분할" },
  { id: 9, cols: 3, rows: 3, label: "9분할" },
  { id: 16, cols: 4, rows: 4, label: "16분할" },
];

function roomTitle(room) {
  const name = room?.title || room?.memorial_name || room?.deceased_name || "";
  return name ? `故 ${String(name).replace(/^故\s*/, "")}` : "추모관";
}

function roomThumb(room) {
  const u = room?.bg_image_url || room?.image_url || room?.portrait_url || "";
  if (!u) return null;
  if (u.startsWith("http")) return u;
  return `${BASE_URL}/${String(u).replace(/^\//, "")}`;
}

function roomDates(room) {
  const b = room?.deceased_birth_date || room?.birth_date;
  const d = room?.deceased_death_date || room?.death_date;
  if (!b && !d) return "";
  return [b, d].filter(Boolean).join(" – ");
}

export default function PublicMemorialWallScreen({ navigation }) {
  const insetsTop = topInset();
  const insetsBottom = bottomInset();
  const [splitId, setSplitId] = useState(16);
  const mode = SPLIT_MODES.find((m) => m.id === splitId) || SPLIT_MODES[2];
  const [rooms, setRooms] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(0);

  const perPage = mode.id;
  const gap = 6;
  const pad = 12;
  const gridW = SW - pad * 2;
  const cellW = (gridW - gap * (mode.cols - 1)) / mode.cols;
  const cellH = Math.max(88, cellW * 1.15);

  const load = useCallback(async (q = "") => {
    setLoading(true);
    setError("");
    try {
      const qs = q.trim() ? { q: q.trim() } : undefined;
      let list = [];
      try {
        const res = await client.get("/memorial-rooms/public", { params: qs, timeout: 12000 });
        const data = res.data;
        list = Array.isArray(data) ? data : data?.items || [];
      } catch {
        const res = await client.get("/app/public-memorials", {
          params: { page: 1, limit: 200, ...(qs || {}) },
          timeout: 12000,
        });
        list = Array.isArray(res.data) ? res.data : [];
      }
      setRooms(list);
      if (q.trim()) setPage(0);
    } catch {
      setError("공개 추모관 목록을 불러오지 못했습니다.");
      setRooms([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  useEffect(() => {
    setPage(0);
  }, [splitId]);

  const totalPages = Math.max(1, Math.ceil(rooms.length / perPage) || 1);
  const safePage = Math.min(page, totalPages - 1);
  const pageRooms = useMemo(
    () => rooms.slice(safePage * perPage, safePage * perPage + perPage),
    [rooms, safePage, perPage]
  );
  const cells = useMemo(() => {
    const out = [...pageRooms];
    while (out.length < perPage) out.push(null);
    return out;
  }, [pageRooms, perPage]);

  const openRoom = (room) => {
    if (!room?.id) return;
    navigation.getParent()?.navigate("MemorialDetail", {
      memorial: room,
      publicView: true,
      from: "wall",
    });
  };

  const onSearch = () => load(query);

  return (
    <View style={[S.root, { paddingTop: insetsTop, paddingBottom: Math.max(insetsBottom, 8) }]}>
      <StatusBar barStyle="light-content" backgroundColor={BG} />

      <View style={S.header}>
        <Text style={S.eyebrow}>PUBLIC MEMORIAL</Text>
        <Text style={S.title}>{"공개 추모관\n분할 보기"}</Text>
      </View>

      <View style={S.splitRow}>
        {SPLIT_MODES.map((m) => {
          const active = mode.id === m.id;
          return (
            <TouchableOpacity
              key={m.id}
              style={[S.splitBtn, active && S.splitBtnActive]}
              onPress={() => setSplitId(m.id)}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
            >
              <Text style={[S.splitBtnText, active && S.splitBtnTextActive]}>{m.label}</Text>
            </TouchableOpacity>
          );
        })}
      </View>

      <View style={S.searchRow}>
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder="고인 성함 검색"
          placeholderTextColor="rgba(245,241,232,0.35)"
          style={S.searchInput}
          returnKeyType="search"
          onSubmitEditing={onSearch}
        />
        <TouchableOpacity style={S.searchBtn} onPress={onSearch} accessibilityRole="button">
          <Text style={S.searchBtnText}>검색</Text>
        </TouchableOpacity>
      </View>

      <View style={S.metaRow}>
        <Text style={S.meta}>
          {loading ? "불러오는 중…" : `${rooms.length}개 · ${mode.label}`}
        </Text>
        {totalPages > 1 ? (
          <View style={S.pager}>
            <TouchableOpacity
              style={[S.pageBtn, safePage <= 0 && S.pageBtnDisabled]}
              disabled={safePage <= 0}
              onPress={() => setPage((p) => Math.max(0, p - 1))}
            >
              <Text style={S.pageBtnText}>이전</Text>
            </TouchableOpacity>
            <Text style={S.meta}>{safePage + 1} / {totalPages}</Text>
            <TouchableOpacity
              style={[S.pageBtn, safePage >= totalPages - 1 && S.pageBtnDisabled]}
              disabled={safePage >= totalPages - 1}
              onPress={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
            >
              <Text style={S.pageBtnText}>다음</Text>
            </TouchableOpacity>
          </View>
        ) : null}
      </View>

      {error ? <Text style={S.error}>{error}</Text> : null}

      {loading && rooms.length === 0 ? (
        <View style={S.centerFill}>
          <ActivityIndicator color={GOLD} size="large" />
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={S.gridScroll}
          showsVerticalScrollIndicator={false}
        >
          <View style={[S.grid, { width: gridW, gap }]}>
            {cells.map((room, idx) => {
              if (!room) {
                return (
                  <View
                    key={`empty-${idx}`}
                    style={[S.emptyCell, { width: cellW, height: cellH }]}
                  />
                );
              }
              const thumb = roomThumb(room);
              const title = roomTitle(room);
              const dates = roomDates(room);
              const body = (
                <>
                  <View style={S.cellShade} />
                  <View style={S.cellBody}>
                    <Text style={S.cellHint} numberOfLines={1}>탭 · 크게보기</Text>
                    <Text style={S.cellTitle} numberOfLines={2}>{title}</Text>
                    {dates ? (
                      <Text style={S.cellDates} numberOfLines={1}>{dates}</Text>
                    ) : null}
                  </View>
                </>
              );
              return (
                <TouchableOpacity
                  key={room.id || idx}
                  activeOpacity={0.88}
                  onPress={() => openRoom(room)}
                  style={[S.cell, { width: cellW, height: cellH }]}
                >
                  {thumb ? (
                    <ImageBackground
                      source={{ uri: thumb }}
                      style={S.cellBg}
                      imageStyle={S.cellImg}
                    >
                      {body}
                    </ImageBackground>
                  ) : (
                    <View style={[S.cellBg, S.cellFallback]}>
                      {body}
                    </View>
                  )}
                </TouchableOpacity>
              );
            })}
          </View>

          {!loading && rooms.length === 0 && !error ? (
            <Text style={S.emptyMsg}>{"표시할\n공개 추모관이 없습니다."}</Text>
          ) : null}
        </ScrollView>
      )}
    </View>
  );
}

const S = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: BG,
    paddingHorizontal: 12,
  },
  header: {
    alignItems: "center",
    marginBottom: 12,
    paddingTop: 4,
  },
  eyebrow: {
    fontSize: 11,
    fontWeight: "600",
    letterSpacing: 2.4,
    color: "rgba(200,169,110,0.85)",
    textAlign: "center",
    lineHeight: 16,
    marginBottom: 6,
  },
  title: {
    fontSize: 22,
    fontWeight: "700",
    letterSpacing: -0.4,
    color: CREAM,
    textAlign: "center",
    lineHeight: 30,
    ...Platform.select({ android: { includeFontPadding: false }, default: {} }),
  },
  splitRow: {
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    gap: 6,
    backgroundColor: "rgba(255,255,255,0.04)",
    borderWidth: 1,
    borderColor: "rgba(200,169,110,0.22)",
    borderRadius: 2,
    padding: 4,
    marginBottom: 10,
    alignSelf: "center",
  },
  splitBtn: {
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 2,
    minWidth: 72,
    alignItems: "center",
    justifyContent: "center",
  },
  splitBtnActive: {
    backgroundColor: GOLD,
  },
  splitBtnText: {
    fontSize: 14,
    fontWeight: "600",
    color: "rgba(245,241,232,0.72)",
    letterSpacing: -0.1,
    textAlign: "center",
    lineHeight: 18,
  },
  splitBtnTextActive: {
    color: "#0a1628",
    fontWeight: "700",
  },
  searchRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginBottom: 10,
  },
  searchInput: {
    flex: 1,
    borderRadius: 2,
    borderWidth: 1,
    borderColor: "rgba(200,169,110,0.28)",
    backgroundColor: "rgba(255,255,255,0.06)",
    color: CREAM,
    paddingHorizontal: 12,
    paddingVertical: Platform.OS === "ios" ? 12 : 10,
    fontSize: 15,
    lineHeight: 20,
    letterSpacing: -0.1,
    textAlign: "center",
  },
  searchBtn: {
    borderRadius: 2,
    backgroundColor: GOLD,
    paddingHorizontal: 16,
    paddingVertical: 12,
    alignItems: "center",
    justifyContent: "center",
    minWidth: 64,
  },
  searchBtnText: {
    fontSize: 14,
    fontWeight: "700",
    color: "#0a1628",
    letterSpacing: 0.2,
    textAlign: "center",
    lineHeight: 18,
  },
  metaRow: {
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    gap: 12,
    marginBottom: 8,
    flexWrap: "wrap",
  },
  meta: {
    fontSize: 13,
    color: "rgba(245,241,232,0.55)",
    letterSpacing: -0.1,
    lineHeight: 18,
    textAlign: "center",
  },
  pager: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  pageBtn: {
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.16)",
    borderRadius: 2,
    backgroundColor: "rgba(255,255,255,0.06)",
    paddingHorizontal: 12,
    paddingVertical: 8,
    alignItems: "center",
    justifyContent: "center",
    minWidth: 56,
  },
  pageBtnDisabled: {
    opacity: 0.35,
  },
  pageBtnText: {
    fontSize: 13,
    fontWeight: "600",
    color: CREAM,
    textAlign: "center",
    lineHeight: 16,
  },
  error: {
    color: "#f0a0a0",
    fontSize: 14,
    textAlign: "center",
    lineHeight: 20,
    marginBottom: 8,
  },
  centerFill: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  gridScroll: {
    alignItems: "center",
    paddingBottom: 24,
  },
  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
  },
  cell: {
    borderRadius: 2,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: "rgba(200,169,110,0.22)",
    backgroundColor: "#101a2e",
    marginBottom: 6,
  },
  emptyCell: {
    borderRadius: 2,
    borderWidth: 1,
    borderStyle: "dashed",
    borderColor: "rgba(255,255,255,0.08)",
    backgroundColor: "rgba(255,255,255,0.02)",
    marginBottom: 6,
  },
  cellBg: {
    flex: 1,
    justifyContent: "flex-end",
  },
  cellFallback: {
    backgroundColor: "#1a2744",
  },
  cellImg: {
    resizeMode: "cover",
  },
  cellShade: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(8,14,28,0.45)",
  },
  cellBody: {
    paddingHorizontal: 10,
    paddingVertical: 10,
    alignItems: "center",
  },
  cellHint: {
    fontSize: 10,
    color: "rgba(245,241,232,0.55)",
    letterSpacing: 0.6,
    textAlign: "center",
    lineHeight: 14,
    marginBottom: 4,
  },
  cellTitle: {
    fontSize: 13,
    fontWeight: "700",
    color: CREAM,
    letterSpacing: -0.2,
    textAlign: "center",
    lineHeight: 18,
  },
  cellDates: {
    marginTop: 4,
    fontSize: 11,
    color: "rgba(200,169,110,0.9)",
    textAlign: "center",
    lineHeight: 15,
  },
  emptyMsg: {
    marginTop: 28,
    fontSize: 14,
    color: "rgba(245,241,232,0.45)",
    textAlign: "center",
    lineHeight: 22,
    letterSpacing: -0.1,
  },
});
