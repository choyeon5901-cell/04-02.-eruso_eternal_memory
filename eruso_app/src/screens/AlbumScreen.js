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
import { LinearGradient }   from "expo-linear-gradient";
import { Ionicons }         from "@expo/vector-icons";
import * as ImagePicker from "expo-image-picker";
import {
  getMyMemorials,
  getMemorialPhotos,
  uploadMemorialPhoto,
  deleteMemorialPhoto,
} from "../api/memorial";
import { BASE_URL } from "../api/client";
import PhotoRestoreSheet from "../components/PhotoRestoreSheet";
import _Colors from "../theme/colors";
import { useTranslation } from "react-i18next";

const Colors = _Colors; // CommonJS — StyleSheet 초기화 안전
const C = _Colors;       // R-2 표준 alias
import { Spacing, Typography, Shadows, Radius } from "../theme/tokens";

const CHRYS_SOFT = require("../assets/brand/chrysanthemum-soft.png");

function AlbumBackdrop() {
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <LinearGradient
        colors={["#05080f", "#0e1420", "#162033", "#1a2740"]}
        locations={[0, 0.35, 0.72, 1]}
        style={StyleSheet.absoluteFill}
      />
      <Image source={CHRYS_SOFT} style={S.chrysWatermark} resizeMode="contain" />
      <LinearGradient
        colors={["rgba(11,21,40,0.25)", "rgba(11,21,40,0.55)", "rgba(11,21,40,0.78)"]}
        style={StyleSheet.absoluteFill}
      />
    </View>
  );
}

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
  const { t } = useTranslation();
  const [memorials,  setMemorials]  = useState([]);
  const [selected,   setSelected]   = useState(null);   // 선택된 추모관
  const [photos,     setPhotos]     = useState([]);
  const [loading,    setLoading]    = useState(true);
  const [photoLoading, setPhotoLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [uploading,  setUploading]  = useState(false);
  const [viewer,     setViewer]     = useState(null);    // 크게보기 photo item
  const [restorePhoto, setRestorePhoto] = useState(null); // AI 복원 대상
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
      Alert.alert(t("common.error"), t("album.loadFailed"));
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
      Alert.alert(t("album.permissionTitle"), t("album.permissionMessage")); return;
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
      Alert.alert(t("album.uploadComplete"), t("album.uploadCount", { count: assets.length }));
    } catch (e) {
      Alert.alert(t("album.uploadFailed"), e?.response?.data?.detail || e.message);
    } finally { setUploading(false); }
  };

  // ── 선택 삭제 ─────────────────────────────────────────────
  const handleDelete = () => {
    if (selectedIds.size === 0) return;
    Alert.alert(t("album.deleteTitle"), t("album.deleteConfirm", { count: selectedIds.size }), [
      { text: t("common.cancel"), style: "cancel" },
      {
        text: t("album.delete"), style: "destructive",
        onPress: async () => {
          try {
            const targets = photos.filter((p) => selectedIds.has(p.id));
            await Promise.all(targets.map((p) => deleteMemorialPhoto(selected.id, p.id)));
            const ps = await getMemorialPhotos(selected.id);
            setPhotos(Array.isArray(ps) ? ps : []);
            setSelectMode(false); setSelectedIds(new Set());
          } catch (e) { Alert.alert(t("album.deleteFailed"), e?.message); }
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
        <AlbumBackdrop />
        <StatusBar barStyle="light-content" />
        {/* ★ glass 헤더 */}
        <View style={S.header}>
          <Text style={S.headerBrand}>ERUSO</Text>
          <Text style={S.headerTitle}>{t("album.title")}</Text>
          <Text style={S.headerSub}>{t("album.selectMemorial")}</Text>
        </View>

        {memorials.length === 0 ? (
          <View style={S.center}>
            <Ionicons name="flower-outline" size={48} color={C.gold600} style={{ marginBottom: 12 }} />
            <Text style={S.emptyText}>{t("album.noMemorials")}</Text>
          </View>
        ) : (
          <FlatList
            data={memorials}
            keyExtractor={(item) => String(item.id)}
            contentContainerStyle={S.memList}
            renderItem={({ item }) => {
              const uri  = resolveMemImg(item);
              const name = item.deceased?.name || item.title || t("album.defaultMemorialName");
              return (
                <TouchableOpacity style={S.memCard} onPress={() => selectMemorial(item)} activeOpacity={0.85}>
                  {/* 배경 이미지 */}
                  {uri
                    ? <Image source={{ uri }} style={S.memCardBg} resizeMode="cover" />
                    : (
                      <View style={[S.memCardBg, S.memCardBgFallback]}>
                        <Ionicons name="flower-outline" size={36} color={C.gold600} />
                      </View>
                    )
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
                      <Text style={S.memCardArrowText}>{t("album.openAlbum")}</Text>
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
  const memName = selected.deceased?.name || selected.title || t("album.defaultMemorialName");
  const { left, right } = buildColumns(photos);

  const renderThumb = (item) => {
    const uri      = resolveUri(item.restored_url || item.photo_url);
    const sel      = selectedIds.has(item.id);
    const restored = !!item.restored_url;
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
          : (
            <View style={[S.thumbImg, S.noImg]}>
              <Ionicons name="image-outline" size={28} color={C.gold600} />
            </View>
          )
        }
        {restored && !selectMode && (
          <View style={S.restoredBadge}>
            <Text style={S.restoredBadgeText}>{t("album.restored")}</Text>
          </View>
        )}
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
        <Text style={S.headerBrand}>ERUSO</Text>
        <View style={S.headerRow}>
        <View style={S.headerLeft}>
          <TouchableOpacity onPress={() => { setSelected(null); setSelectMode(false); setSelectedIds(new Set()); }} style={S.backBtn}>
            <Text style={S.backBtnText}>{t("album.backToList")}</Text>
          </TouchableOpacity>
          <View>
            <Text style={S.headerTitle}>{memName}</Text>
            <Text style={S.headerSub}>{t("album.photoCount", { count: photos.length })}</Text>
          </View>
        </View>
        <View style={S.headerBtns}>
          {selectMode ? (
            <>
              <TouchableOpacity style={S.btnDanger} onPress={handleDelete}>
                <Text style={S.btnText}>{t("album.deleteSelected", { count: selectedIds.size })}</Text>
              </TouchableOpacity>
              <TouchableOpacity style={S.btnGhost}
                onPress={() => { setSelectMode(false); setSelectedIds(new Set()); }}>
                <Text style={S.btnGhostText}>{t("common.cancel")}</Text>
              </TouchableOpacity>
            </>
          ) : (
            <>
              <TouchableOpacity style={S.btnGold} onPress={handleUpload} disabled={uploading}>
                {uploading ? (
                  <ActivityIndicator size="small" color="#fff" />
                ) : (
                  <Text style={S.btnText}>{t("album.add")}</Text>
                )}
              </TouchableOpacity>
              {photos.length > 0 && (
                <TouchableOpacity style={S.btnGhost} onPress={() => setSelectMode(true)}>
                  <Text style={S.btnGhostText}>{t("album.select")}</Text>
                </TouchableOpacity>
              )}
            </>
          )}
        </View>
        </View>
      </View>

      {/* 사진 로딩 */}
      {photoLoading ? (
        <View style={S.center}><ActivityIndicator size="large" color={Colors.gold} /></View>
      ) : photos.length === 0 ? (
        <View style={S.center}>
          <Ionicons name="camera-outline" size={48} color={C.gold600} style={{ marginBottom: 12 }} />
          <Text style={S.emptyText}>{t("album.noPhotos")}</Text>
          <Text style={S.emptySub}>{t("album.noPhotosHint")}</Text>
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
        <View style={S.viewerBg}>
          {viewer && (
            <>
              <TouchableOpacity style={StyleSheet.absoluteFill} activeOpacity={1} onPress={() => setViewer(null)} />
              <Image
                source={{ uri: resolveUri(viewer.restored_url || viewer.photo_url) }}
                style={S.viewerImg}
                resizeMode="contain"
              />
              {viewer.caption
                ? <Text style={S.viewerCaption}>{viewer.caption}</Text>
                : null}
              <View style={S.viewerActions}>
                <TouchableOpacity
                  style={S.restoreBtn}
                  onPress={() => {
                    setRestorePhoto(viewer);
                    setViewer(null);
                  }}
                >
                  <Text style={S.restoreBtnText}>{t("album.aiRestore")}</Text>
                </TouchableOpacity>
                <TouchableOpacity style={S.viewerClose} onPress={() => setViewer(null)}>
                  <Text style={S.viewerCloseText}>{t("album.close")}</Text>
                </TouchableOpacity>
              </View>
            </>
          )}
        </View>
      </Modal>

      <PhotoRestoreSheet
        visible={!!restorePhoto}
        photo={restorePhoto}
        onClose={() => setRestorePhoto(null)}
        onDone={async () => {
          if (!selected) return;
          try {
            const ps = await getMemorialPhotos(selected.id);
            setPhotos(Array.isArray(ps) ? ps : []);
          } catch {}
        }}
      />
    </View>
  );
}

const _fp20 = 19;
const _hp140 = 134;
const _wp10 = 10;
const _wp12 = 11;
const _wp14 = 13;
const _wp16 = 15;
const _wp20 = 19;

const S = StyleSheet.create({
  root:   { flex: 1, backgroundColor: "#05080f" },
  chrysWatermark: {
    position: "absolute",
    left: -40,
    top: 80,
    width: 280,
    height: 280,
    opacity: 0.28,
  },
  center: { flex: 1, justifyContent: "center", alignItems: "center", backgroundColor: "#05080f" },

  // 공통 헤더
  header: {
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.xl + 8, paddingBottom: Spacing.md,
    backgroundColor: "rgba(5,8,15,0.92)",
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: "rgba(199,166,91,0.22)",
  },
  headerBrand: {
    color: C.gold600,
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 4,
    marginBottom: 6,
  },
  headerRow: {
    flexDirection: "row", alignItems: "center", justifyContent: "space-between",
  },
  headerLeft:  { flexDirection: "row", alignItems: "center", gap: 10, flex: 1 },
  headerTitle: { color: C.gold600, fontSize: 18, fontWeight: "700", ...Typography.h2 },
  headerSub:   { color: "rgba(245,240,230,0.55)", fontSize: 11, marginTop: 4 },
  headerBtns:  { flexDirection: "row", gap: 8 },
  backBtn:     { paddingVertical: 4, paddingRight: 6 },
  backBtnText: { color: C.gold600, fontSize: 13, fontWeight: "600" },

  // 버튼 — One UI / iOS 라운드 통일
  btnGold:  { backgroundColor: C.gold600, paddingHorizontal: 16, paddingVertical: 10, borderRadius: Radius.buttonSm, minHeight: 40, justifyContent: "center" },
  btnDanger:{ backgroundColor: C.danger,   paddingHorizontal: 16, paddingVertical: 10, borderRadius: Radius.buttonSm, minHeight: 40, justifyContent: "center" },
  btnGhost: { borderWidth: 1, borderColor: "rgba(200,160,96,0.4)", paddingHorizontal: 16, paddingVertical: 10, borderRadius: Radius.buttonSm, minHeight: 40, justifyContent: "center" },
  btnText:      { color: C.cream50, fontSize: 13, fontWeight: "700" },
  btnGhostText: { color: C.gold600, fontSize: 13, fontWeight: "600" },

  // 추모관 선택 카드
  memList: { padding: Spacing.lg, gap: Spacing.md },
  memCard: {
    height: _hp140, borderRadius: _wp14, overflow: "hidden",
    borderWidth: 1, borderColor: "rgba(200,160,96,0.3)",
  },
  memCardBg:        { ...StyleSheet.absoluteFillObject },
  memCardBgFallback:{ backgroundColor: "#0c121c", justifyContent: "center", alignItems: "center" },
  memCardOverlay:   { ...StyleSheet.absoluteFillObject, backgroundColor: "rgba(10,16,30,0.65)" },
  memCardBody: { flex: 1, padding: _wp16, justifyContent: "flex-end" },
  memCardName: {
    color: "#fff", fontSize: _fp20, fontWeight: "800",
    textShadowColor: "rgba(0,0,0,0.7)", textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 4,
    marginBottom: 3,
  },
  memCardDate:  { color: "rgba(255,255,255,0.6)", fontSize: 11, marginBottom: 8 },
  memCardArrow: {
    alignSelf: "flex-end",
    borderWidth: 1, borderColor: "rgba(200,160,96,0.6)",
    paddingHorizontal: 10, paddingVertical: 4, borderRadius: 2,
  },
  memCardArrowText: { color: C.gold600, fontSize: 11, fontWeight: "600" },

  // Celtic Gold Corner
  corner: { position: "absolute", width: _wp12, height: _wp12, borderColor: "rgba(200,160,96,0.7)" },
  cTL: { top: 7, left: 7,    borderTopWidth: 2, borderLeftWidth: 2 },
  cTR: { top: 7, right: 7,   borderTopWidth: 2, borderRightWidth: 2 },
  cBL: { bottom: 7, left: 7,  borderBottomWidth: 2, borderLeftWidth: 2 },
  cBR: { bottom: 7, right: 7, borderBottomWidth: 2, borderRightWidth: 2 },

  // 사진 그리드
  grid: { flexDirection: "row", padding: Spacing.lg, gap: 4, alignItems: "flex-start" },
  col:  { flex: 1, gap: 4 },

  thumb:    { borderRadius: 2, overflow: "hidden", backgroundColor: "#0c121c" },
  thumbSel: { borderWidth: 2, borderColor: C.gold600, opacity: 0.7 },
  thumbImg: { width: "100%", height: "100%" },
  noImg:    { justifyContent: "center", alignItems: "center" },

  check: {
    position: "absolute", top: 5, right: 5,
    width: _wp20, height: _wp20, borderRadius: _wp10,
    borderWidth: 2, borderColor: "#fff",
    backgroundColor: "rgba(0,0,0,0.3)",
    justifyContent: "center", alignItems: "center",
  },
  checkOn: { backgroundColor: C.gold600, borderColor: C.gold600 },

  restoredBadge: {
    position: "absolute", bottom: 6, left: 6,
    backgroundColor: "rgba(31,53,86,0.85)",
    paddingHorizontal: 7, paddingVertical: 3, borderRadius: 2,
  },
  restoredBadgeText: { color: C.gold400, fontSize: 10, fontWeight: "700" },

  emptyText: { color: C.ink900, fontSize: 16, fontWeight: "600", marginBottom: 6 },
  emptySub:  { color: C.ink400, fontSize: 13 },

  // 크게보기
  viewerBg: {
    flex: 1, backgroundColor: "rgba(0,0,0,0.95)",
    justifyContent: "center", alignItems: "center",
  },
  viewerImg:     { width, height: height * 0.72 },
  viewerCaption: { color: "#ccc", fontSize: 13, marginTop: 12 },
  viewerActions: {
    position: "absolute", top: 52, left: 16, right: 16,
    flexDirection: "row", justifyContent: "space-between", alignItems: "center",
  },
  restoreBtn: {
    backgroundColor: C.gold600,
    paddingHorizontal: 16, paddingVertical: 10, borderRadius: 2,
  },
  restoreBtnText: { color: "#fff", fontSize: 13, fontWeight: "700" },
  viewerClose: {
    backgroundColor: "rgba(255,255,255,0.15)",
    paddingHorizontal: 14, paddingVertical: 7, borderRadius: 2,
  },
  viewerCloseText: { color: "#fff", fontSize: 13, fontWeight: "600" },
});
