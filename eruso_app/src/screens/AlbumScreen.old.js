/**
 * src/screens/AlbumScreen.js
 * 앨범 — 추모관별 사진첩
 *
 * 흐름:
 *   1) 추모관 선택 화면 (카드 목록)
 *   2) 선택된 추모관의 사진 그리드
 *   3) 탭 → 전체화면 크게보기 → 탭 닫기 → 원위치
 */
import React, { useState, useCallback } from "react";
import {
  View, Text, FlatList, Image, TouchableOpacity,
  StyleSheet, ActivityIndicator, Alert, Dimensions,
  RefreshControl, Modal, StatusBar, ScrollView,
} from "react-native";
import { useFocusEffect } from "@react-navigation/native";
import * as ImagePicker from "expo-image-picker";
import {
  getMyMemorials,
  getMemorialPhotos,
  uploadMemorialPhoto,
  deleteMemorialPhoto,
} from "../api/memorial";
import { BASE_URL } from "../api/client";
import _Colors from "../theme/colors";
const Colors = _Colors; // CommonJS — StyleSheet 초기화 안전
import { Spacing } from "../theme/tokens";

const { width, height } = Dimensions.get("window");
const COL_W = (width - Spacing.lg * 2 - 4) / 2;

// 가변 높이 (id 기반 해시)
function varH(id) {
  const seed = ((id * 2654435761) >>> 0) % 100;
  return 140 + Math.floor(seed * 0.9);
}

// 2열 staggered 컬럼 분배
function buildColumns(photos) {
  const left = [], right = [];
  let lh = 0, rh = 0;
  photos.forEach((p) => {
    const h = varH(p.id);
    if (lh <= rh) { left.push({ ...p, h }); lh += h + 4; }
    else          { right.push({ ...p, h }); rh += h + 4; }
  });
  return { left, right };
}

function resolveUri(url) {
  if (!url) return null;
  if (url.startsWith("http")) return url;
  return `${BASE_URL}/${url.replace(/^\//, "")}`;
}

function resolveMemImg(item) {
  const u = item.image_url;
  if (!u) return null;
  return u.startsWith("http") ? u : `${BASE_URL}/${u.replace(/^\//, "")}`;
}

export default function AlbumScreen() {
  const [memorials,  setMemorials]  = useState([]);
  const [selected,   setSelected]   = useState(null);   // 선택된 추모관
  const [photos,     setPhotos]     = useState([]);
  const [loading,    setLoading]    = useState(true);
  const [photoLoading, setPhotoLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [uploading,  setUploading]  = useState(false);
  const [viewer,     setViewer]     = useState(null);    // 크게보기 photo item
  const [selectMode,  setSelectMode]  = useState(false);
  const [selectedIds, setSelectedIds] = useState(new Set());

  // ── 추모관 목록 로드 ───────────────────────────────────────
  const loadMemorials = useCallback(async () => {
    try {
      const res  = await getMyMemorials();
      const list = Array.isArray(res) ? res : (res?.memorials ?? []);
      setMemorials(list);
    } catch (e) {
      console.error("AlbumScreen loadMemorials:", e?.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(useCallback(() => {
    setSelected(null);
    setPhotos([]);
    setSelectMode(false);
    setSelectedIds(new Set());
    loadMemorials();
  }, [loadMemorials]));

  // ── 추모관 선택 → 사진 로드 ───────────────────────────────
  const selectMemorial = async (memorial) => {
    setSelected(memorial);
    setPhotoLoading(true);
    setPhotos([]);
    try {
      const ps = await getMemorialPhotos(memorial.id);
      setPhotos(Array.isArray(ps) ? ps : []);
    } catch (e) {
      Alert.alert("오류", "사진을 불러오지 못했습니다.");
    } finally {
      setPhotoLoading(false);
    }
  };

  const onRefreshPhotos = async () => {
    if (!selected) return;
    setRefreshing(true);
    try {
      const ps = await getMemorialPhotos(selected.id);
      setPhotos(Array.isArray(ps) ? ps : []);
    } catch {}
    setRefreshing(false);
  };

  // ── 업로드 ────────────────────────────────────────────────
  const handleUpload = async () => {
    if (!selected) return;
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (perm.status !== "granted") {
      Alert.alert("권한 필요", "갤러리 접근을 허용해주세요."); return;
    }
    let result;
    try {
      result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ["images"], allowsMultipleSelection: true,
        quality: 0.85, selectionLimit: 10,
      });
    } catch {
      result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions?.Images ?? "Images",
        allowsMultipleSelection: true, quality: 0.85,
      });
    }
    if (!result || result.canceled) return;
    setUploading(true);
    try {
      const assets = result.assets ?? (result.uri ? [result] : []);
      await Promise.all(assets.map((a) => uploadMemorialPhoto(selected.id, a.uri)));
      const ps = await getMemorialPhotos(selected.id);
      setPhotos(Array.isArray(ps) ? ps : []);
      Alert.alert("완료", `${assets.length}장 업로드됐습니다.`);
    } catch (e) {
      Alert.alert("업로드 실패", e?.response?.data?.detail || e.message);
    } finally { setUploading(false); }
  };

  // ── 선택 삭제 ─────────────────────────────────────────────
  const handleDelete = () => {
    if (selectedIds.size === 0) return;
    Alert.alert("사진 삭제", `선택한 ${selectedIds.size}장을 삭제할까요?`, [
      { text: "취소", style: "cancel" },
      {
        text: "삭제", style: "destructive",
        onPress: async () => {
          try {
            const targets = photos.filter((p) => selectedIds.has(p.id));
            await Promise.all(targets.map((p) => deleteMemorialPhoto(selected.id, p.id)));
            const ps = await getMemorialPhotos(selected.id);
            setPhotos(Array.isArray(ps) ? ps : []);
            setSelectMode(false); setSelectedIds(new Set());
          } catch (e) { Alert.alert("삭제 실패", e?.message); }
        },
      },
    ]);
  };

  const toggleSelect = (id) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  };

  // ═══════════════════════════════════════════════════════════
  // 렌더: 로딩
  // ═══════════════════════════════════════════════════════════
  if (loading) {
    return <View style={S.center}><ActivityIndicator size="large" color={Colors.gold} /></View>;
  }

  // ═══════════════════════════════════════════════════════════
  // 화면 A — 추모관 선택
  // ═══════════════════════════════════════════════════════════
  if (!selected) {
    return (
      <View style={S.root}>
        <StatusBar barStyle="light-content" backgroundColor={Colors.bg} />
        <View style={S.header}>
          <Text style={S.headerTitle}>📷 앨범</Text>
          <Text style={S.headerSub}>추모관을 선택하세요</Text>
        </View>

        {memorials.length === 0 ? (
          <View style={S.center}>
            <Text style={{ fontSize: 48, marginBottom: 12 }}>🕊️</Text>
            <Text style={S.emptyText}>추모관이 없습니다</Text>
          </View>
        ) : (
          <FlatList
            data={memorials}
            keyExtractor={(item) => String(item.id)}
            contentContainerStyle={S.memList}
            renderItem={({ item }) => {
              const uri  = resolveMemImg(item);
              const name = item.deceased?.name || item.title || "추모관";
              return (
                <TouchableOpacity style={S.memCard} onPress={() => selectMemorial(item)} activeOpacity={0.85}>
                  {/* 배경 이미지 */}
                  {uri
                    ? <Image source={{ uri }} style={S.memCardBg} resizeMode="cover" />
                    : <View style={[S.memCardBg, S.memCardBgFallback]}><Text style={{ fontSize: 36 }}>🕊️</Text></View>
                  }
                  <View style={S.memCardOverlay} />
                  {/* 코너 장식 */}
                  <View style={[S.corner, S.cTL]} /><View style={[S.corner, S.cTR]} />
                  <View style={[S.corner, S.cBL]} /><View style={[S.corner, S.cBR]} />
                  {/* 텍스트 */}
                  <View style={S.memCardBody}>
                    <Text style={S.memCardName}>{name}</Text>
                    {item.deceased?.birth_date || item.deceased?.death_date ? (
                      <Text style={S.memCardDate}>
                        {item.deceased.birth_date ?? "?"}  —  {item.deceased.death_date ?? "?"}
                      </Text>
                    ) : null}
                    <View style={S.memCardArrow}>
                      <Text style={S.memCardArrowText}>사진첩 열기 →</Text>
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

  // ═══════════════════════════════════════════════════════════
  // 화면 B — 선택된 추모관 사진 그리드
  // ═══════════════════════════════════════════════════════════
  const memName = selected.deceased?.name || selected.title || "추모관";
  const { left, right } = buildColumns(photos);

  const renderThumb = (item) => {
    const uri      = resolveUri(item.photo_url);
    const sel      = selectedIds.has(item.id);
    return (
      <TouchableOpacity
        key={String(item.id)}
        style={[S.thumb, { height: item.h }, sel && S.thumbSel]}
        onPress={() => selectMode ? toggleSelect(item.id) : setViewer(item)}
        onLongPress={() => { setSelectMode(true); toggleSelect(item.id); }}
        activeOpacity={0.88}
      >
        {uri
          ? <Image source={{ uri }} style={S.thumbImg} resizeMode="cover" />
          : <View style={[S.thumbImg, S.noImg]}><Text style={{ fontSize: 28 }}>🖼️</Text></View>
        }
        {selectMode && (
          <View style={[S.check, sel && S.checkOn]}>
            {sel && <Text style={{ color: "#fff", fontSize: 10, fontWeight: "800" }}>✓</Text>}
          </View>
        )}
      </TouchableOpacity>
    );
  };

  return (
    <View style={S.root}>
      <StatusBar barStyle="light-content" backgroundColor={Colors.bg} />

      {/* 헤더 */}
      <View style={S.header}>
        <View style={S.headerLeft}>
          <TouchableOpacity onPress={() => { setSelected(null); setSelectMode(false); setSelectedIds(new Set()); }} style={S.backBtn}>
            <Text style={S.backBtnText}>← 목록</Text>
          </TouchableOpacity>
          <View>
            <Text style={S.headerTitle}>{memName}</Text>
            <Text style={S.headerSub}>{photos.length}장</Text>
          </View>
        </View>
        <View style={S.headerBtns}>
          {selectMode ? (
            <>
              <TouchableOpacity style={S.btnDanger} onPress={handleDelete}>
                <Text style={S.btnText}>🗑 {selectedIds.size}장 삭제</Text>
              </TouchableOpacity>
              <TouchableOpacity style={S.btnGhost}
                onPress={() => { setSelectMode(false); setSelectedIds(new Set()); }}>
                <Text style={S.btnGhostText}>취소</Text>
              </TouchableOpacity>
            </>
          ) : (
            <>
              <TouchableOpacity style={S.btnGold} onPress={handleUpload} disabled={uploading}>
                <Text style={S.btnText}>{uploading ? "⏳" : "📤 추가"}</Text>
              </TouchableOpacity>
              {photos.length > 0 && (
                <TouchableOpacity style={S.btnGhost} onPress={() => setSelectMode(true)}>
                  <Text style={S.btnGhostText}>선택</Text>
                </TouchableOpacity>
              )}
            </>
          )}
        </View>
      </View>

      {/* 사진 로딩 */}
      {photoLoading ? (
        <View style={S.center}><ActivityIndicator size="large" color={Colors.gold} /></View>
      ) : photos.length === 0 ? (
        <View style={S.center}>
          <Text style={{ fontSize: 48, marginBottom: 12 }}>📷</Text>
          <Text style={S.emptyText}>사진이 없습니다</Text>
          <Text style={S.emptySub}>📤 추가 버튼으로 사진을 올려보세요</Text>
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={S.grid}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={onRefreshPhotos} tintColor={Colors.gold} />
          }
        >
          <View style={S.col}>{left.map(renderThumb)}</View>
          <View style={S.col}>{right.map(renderThumb)}</View>
        </ScrollView>
      )}

      {/* ── 크게보기 모달 ── */}
      <Modal visible={!!viewer} transparent animationType="fade" onRequestClose={() => setViewer(null)}>
        <TouchableOpacity style={S.viewerBg} activeOpacity={1} onPress={() => setViewer(null)}>
          {viewer && (
            <>
              <Image
                source={{ uri: resolveUri(viewer.photo_url) }}
                style={S.viewerImg}
                resizeMode="contain"
              />
              {viewer.caption
                ? <Text style={S.viewerCaption}>{viewer.caption}</Text>
                : null}
              <View style={S.viewerClose}>
                <Text style={S.viewerCloseText}>✕ 탭하여 닫기</Text>
              </View>
            </>
          )}
        </TouchableOpacity>
      </Modal>
    </View>
  );
}

const S = StyleSheet.create({
  root:   { flex: 1, backgroundColor: "#FAF8F5" },
  center: { flex: 1, justifyContent: "center", alignItems: "center", backgroundColor: "#FAF8F5" },

  // 공통 헤더
  header: {
    flexDirection: "row", alignItems: "center", justifyContent: "space-between",
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.xl + 8, paddingBottom: Spacing.md,
    borderBottomWidth: 1, borderBottomColor: "rgba(200,160,96,0.15)",
  },
  headerLeft:  { flexDirection: "row", alignItems: "center", gap: 10 },
  headerTitle: { color: "#C7A65B", fontSize: 18, fontWeight: "700" },
  headerSub:   { color: "#9CA3AF", fontSize: 11, marginTop: 1 },
  headerBtns:  { flexDirection: "row", gap: 8 },
  backBtn:     { paddingVertical: 4, paddingRight: 6 },
  backBtnText: { color: "#C7A65B", fontSize: 13, fontWeight: "600" },

  // 버튼
  btnGold:  { backgroundColor: "#C7A65B", paddingHorizontal: 14, paddingVertical: 8, borderRadius: 8 },
  btnDanger:{ backgroundColor: "#c0392b",   paddingHorizontal: 14, paddingVertical: 8, borderRadius: 8 },
  btnGhost: { borderWidth: 1, borderColor: "rgba(200,160,96,0.4)", paddingHorizontal: 14, paddingVertical: 8, borderRadius: 8 },
  btnText:      { color: "#FAF8F5", fontSize: 13, fontWeight: "700" },
  btnGhostText: { color: "#C7A65B", fontSize: 13, fontWeight: "600" },

  // 추모관 선택 카드
  memList: { padding: Spacing.lg, gap: Spacing.md },
  memCard: {
    height: 140, borderRadius: 14, overflow: "hidden",
    borderWidth: 1, borderColor: "rgba(200,160,96,0.3)",
  },
  memCardBg:        { ...StyleSheet.absoluteFillObject },
  memCardBgFallback:{ backgroundColor: "#F7F5F2", justifyContent: "center", alignItems: "center" },
  memCardOverlay:   { ...StyleSheet.absoluteFillObject, backgroundColor: "rgba(10,16,30,0.65)" },
  memCardBody: { flex: 1, padding: 16, justifyContent: "flex-end" },
  memCardName: {
    color: "#fff", fontSize: 20, fontWeight: "800",
    textShadowColor: "rgba(0,0,0,0.7)", textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 4,
    marginBottom: 3,
  },
  memCardDate:  { color: "rgba(255,255,255,0.6)", fontSize: 11, marginBottom: 8 },
  memCardArrow: {
    alignSelf: "flex-end",
    borderWidth: 1, borderColor: "rgba(200,160,96,0.6)",
    paddingHorizontal: 10, paddingVertical: 4, borderRadius: 6,
  },
  memCardArrowText: { color: "#C7A65B", fontSize: 11, fontWeight: "600" },

  // Celtic Gold Corner
  corner: { position: "absolute", width: 12, height: 12, borderColor: "rgba(200,160,96,0.7)" },
  cTL: { top: 7, left: 7,    borderTopWidth: 2, borderLeftWidth: 2 },
  cTR: { top: 7, right: 7,   borderTopWidth: 2, borderRightWidth: 2 },
  cBL: { bottom: 7, left: 7,  borderBottomWidth: 2, borderLeftWidth: 2 },
  cBR: { bottom: 7, right: 7, borderBottomWidth: 2, borderRightWidth: 2 },

  // 사진 그리드
  grid: { flexDirection: "row", padding: Spacing.lg, gap: 4, alignItems: "flex-start" },
  col:  { flex: 1, gap: 4 },

  thumb:    { borderRadius: 8, overflow: "hidden", backgroundColor: "#F7F5F2" },
  thumbSel: { borderWidth: 2, borderColor: "#C7A65B", opacity: 0.7 },
  thumbImg: { width: "100%", height: "100%" },
  noImg:    { justifyContent: "center", alignItems: "center" },

  check: {
    position: "absolute", top: 5, right: 5,
    width: 20, height: 20, borderRadius: 10,
    borderWidth: 2, borderColor: "#fff",
    backgroundColor: "rgba(0,0,0,0.3)",
    justifyContent: "center", alignItems: "center",
  },
  checkOn: { backgroundColor: "#C7A65B", borderColor: "#C7A65B" },

  emptyText: { color: "#1F2937", fontSize: 16, fontWeight: "600", marginBottom: 6 },
  emptySub:  { color: "#9CA3AF", fontSize: 13 },

  // 크게보기
  viewerBg: {
    flex: 1, backgroundColor: "rgba(0,0,0,0.95)",
    justifyContent: "center", alignItems: "center",
  },
  viewerImg:     { width, height: height * 0.75 },
  viewerCaption: { color: "#ccc", fontSize: 13, marginTop: 12 },
  viewerClose: {
    position: "absolute", top: 52, right: 20,
    backgroundColor: "rgba(255,255,255,0.15)",
    paddingHorizontal: 14, paddingVertical: 7, borderRadius: 20,
  },
  viewerCloseText: { color: "#fff", fontSize: 13, fontWeight: "600" },
});;
