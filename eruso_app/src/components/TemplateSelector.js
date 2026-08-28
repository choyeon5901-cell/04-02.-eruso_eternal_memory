/**
 * src/components/TemplateSelector.js
 * 배경 선택 Modal — 기본 템플릿 + 직접 업로드
 *
 * Props:
 *   visible           - 모달 표시 여부
 *   currentId         - 현재 선택된 templateId
 *   currentCustomUri  - 이전에 업로드한 커스텀 배경 URL (재진입 시 복원용)
 *   roomId            - 추모관 ID (업로드 시 필요)
 *   onSelect(id)      - 템플릿 선택 확정 콜백
 *   onClose()         - 닫기 콜백
 *   onCustomUploaded(url) - 커스텀 이미지 업로드 완료 콜백
 */
import React, { useState, useEffect } from "react";
import { useTranslation } from "react-i18next";
import {
  Modal, View, Text, TouchableOpacity, Image,
  ScrollView, StyleSheet, Pressable, Alert, ActivityIndicator,
} from "react-native";
import * as ImagePicker from "expo-image-picker";
import TEMPLATES from "../data/templates";
import { uploadBackground } from "../api/memorial";
import _Colors from "../theme/colors";
const Colors = _Colors; // CommonJS — StyleSheet 초기화 안전
import { Typography, Spacing } from "../theme/tokens";

export default function TemplateSelector({
  visible,
  currentId,
  currentCustomUri,   // ← 부모에서 저장된 커스텀 URL 전달
  roomId,
  onSelect,
  onClose,
  onCustomUploaded,
}) {
  const { t } = useTranslation();
  const [selected,  setSelected]  = useState(currentId || TEMPLATES[0].id);
  const [uploading, setUploading] = useState(false);
  // 커스텀 이미지 URI — 부모에서 받은 값으로 초기화
  const [customUri, setCustomUri] = useState(currentCustomUri || null);

  // 모달 열릴 때마다 현재 상태로 동기화
  useEffect(() => {
    if (visible) {
      setSelected(currentId || TEMPLATES[0].id);
      setCustomUri(currentCustomUri || null);
    }
  }, [visible, currentId, currentCustomUri]);

  const handleApply = () => {
    onSelect(selected);
    onClose();
  };

  const handlePickImage = async () => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (perm.status !== "granted") {
      Alert.alert(t("common.permissionRequired"), t("templateSelector.permissionMessage"));
      return;
    }

    let result;
    try {
      result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ["images"],
        allowsEditing: false,   // Android 에디터 완료 버튼 누락 버그 방지
        quality: 0.85,
      });
    } catch {
      result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions?.Images ?? "Images",
        allowsEditing: false,
        quality: 0.85,
      });
    }

    if (!result || result.canceled) return;

    const uri = result.assets[0].uri;
    setCustomUri(uri);      // 로컬 미리보기 즉시 표시
    setSelected("__custom__");

    if (roomId) {
      // 서버 업로드
      setUploading(true);
      try {
        const res = await uploadBackground(roomId, uri);
        const uploadedUrl = res.image_url || res.url || uri;
        if (onCustomUploaded) onCustomUploaded(uploadedUrl);
        Alert.alert(t("common.complete"), t("templateSelector.uploadSuccess"));
      } catch (e) {
        Alert.alert(t("common.error"), t("templateSelector.uploadFailed"));
        // 업로드 실패 시 선택 취소
        setSelected(currentId || TEMPLATES[0].id);
        setCustomUri(currentCustomUri || null);
      } finally {
        setUploading(false);
      }
    } else {
      // roomId 없음 — 로컬 미리보기만
      if (onCustomUploaded) onCustomUploaded(uri);
    }
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <Pressable style={S.overlay} onPress={onClose} />

      <View style={S.sheet}>
        <View style={S.handle} />
        <Text style={S.title}>{t("templateSelector.title")}</Text>
        <Text style={S.subtitle}>{t("templateSelector.subtitle")}</Text>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={S.row}
        >
          {/* ── 직접 업로드 카드 ── */}
          <View style={[S.card, selected === "__custom__" && S.cardActive]}>
            {/* 미리보기 영역 — 탭하면 갤러리 열기 */}
            <TouchableOpacity
              style={[S.thumbWrap, S.customThumb]}
              onPress={handlePickImage}
              activeOpacity={0.8}
              disabled={uploading}
            >
              {uploading ? (
                <ActivityIndicator color={Colors.gold} size="small" />
              ) : customUri ? (
                <>
                  <Image source={{ uri: customUri }} style={S.thumb} resizeMode="cover" />
                  {selected === "__custom__" && (
                    <View style={S.checkOverlay}>
                      <Text style={S.checkIcon}>✓</Text>
                    </View>
                  )}
                </>
              ) : (
                <View style={S.addIconWrap}>
                  <Text style={S.addIcon}>＋</Text>
                  <Text style={S.addLabel}>{t("templateSelector.customUpload")}</Text>
                </View>
              )}
            </TouchableOpacity>

            <Text style={[S.cardName, selected === "__custom__" && S.cardNameActive]}>
              {t("templateSelector.customName")}
            </Text>
            <Text style={S.cardDesc}>{t("templateSelector.customDesc")}</Text>

            {/* 이미 이미지 있을 때 → "다시 선택" 버튼 항상 표시 */}
            {customUri && !uploading && (
              <TouchableOpacity
                style={S.reSelectBtn}
                onPress={handlePickImage}
                activeOpacity={0.8}
              >
                <Text style={S.reSelectText}>{t("templateSelector.reselect")}</Text>
              </TouchableOpacity>
            )}
          </View>

          {/* ── 기본 템플릿들 ── */}
          {TEMPLATES.map((tmpl) => {
            const isActive = selected === tmpl.id;
            return (
              <TouchableOpacity
                key={tmpl.id}
                style={[S.card, isActive && S.cardActive]}
                onPress={() => setSelected(tmpl.id)}
                activeOpacity={0.85}
              >
                <View style={S.thumbWrap}>
                  <Image source={tmpl.image} style={S.thumb} resizeMode="cover" />
                  {isActive && (
                    <View style={S.checkOverlay}>
                      <Text style={S.checkIcon}>✓</Text>
                    </View>
                  )}
                </View>
                <Text style={[S.cardName, isActive && S.cardNameActive]} numberOfLines={1}>
                  {tmpl.name}
                </Text>
                <Text style={S.cardDesc} numberOfLines={1}>{tmpl.desc}</Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        {/* 적용 버튼 */}
        <TouchableOpacity
          style={[S.applyBtn, uploading && { opacity: 0.6 }]}
          onPress={handleApply}
          disabled={uploading}
          activeOpacity={0.85}
        >
          <Text style={S.applyText}>
            {uploading ? t("common.uploading") : t("templateSelector.apply")}
          </Text>
        </TouchableOpacity>

        <TouchableOpacity style={S.cancelBtn} onPress={onClose}>
          <Text style={S.cancelText}>{t("common.cancel")}</Text>
        </TouchableOpacity>
      </View>
    </Modal>
  );
}

const S = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: "rgba(0,0,0,0.55)" },
  sheet: {
    backgroundColor: "#F7F5F2",
    borderTopLeftRadius: 24, borderTopRightRadius: 24,
    paddingTop: 12, paddingBottom: 36,
    borderTopWidth: 1, borderTopColor: "rgba(200,160,96,0.25)",
  },
  handle:   { width: 40, height: 4, borderRadius: 2, backgroundColor: "rgba(200,160,96,0.4)", alignSelf: "center", marginBottom: 16 },
  title:    { ...Typography.h3, color: "#C7A65B", textAlign: "center", marginBottom: 4 },
  subtitle: { ...Typography.label, color: "#9CA3AF", textAlign: "center", marginBottom: 20 },

  row: { paddingHorizontal: Spacing.xl, gap: 12, paddingBottom: 8 },

  card: {
    width: 120, borderRadius: 2, borderWidth: 1.5,
    borderColor: "rgba(140,112,64,0.3)",
    backgroundColor: "#EDE9E3",
    overflow: "hidden",
  },
  cardActive: {
    borderColor: "#C7A65B",
    shadowColor: "#C7A65B", shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.4, shadowRadius: 8, elevation: 6,
  },

  thumbWrap:   { width: 120, height: 160, position: "relative" },
  customThumb: { backgroundColor: "rgba(140,112,64,0.08)", justifyContent: "center", alignItems: "center" },
  thumb:       { width: "100%", height: "100%" },

  addIconWrap: { alignItems: "center" },
  addIcon:     { fontSize: 40, color: "rgba(199,166,91,0.18)", lineHeight: 50 },
  addLabel:    { fontSize: 11, color: "#9CA3AF", textAlign: "center", lineHeight: 16 },

  checkOverlay: { ...StyleSheet.absoluteFillObject, backgroundColor: "rgba(200,160,96,0.3)", justifyContent: "center", alignItems: "center" },
  checkIcon:    { fontSize: 36, color: "#C7A65B", fontWeight: "700" },

  cardName:       { ...Typography.label, color: "#9CA3AF", paddingHorizontal: 8, paddingTop: 8, paddingBottom: 2 },
  cardNameActive: { color: "#C7A65B" },
  cardDesc:       { ...Typography.bodySm, color: "#9CA3AF", paddingHorizontal: 8, paddingBottom: 6 },

  reSelectBtn: {
    marginHorizontal: 8, marginBottom: 8, paddingVertical: 5,
    borderRadius: 2, backgroundColor: "rgba(200,160,96,0.12)",
    borderWidth: 1, borderColor: "rgba(200,160,96,0.3)",
    alignItems: "center",
  },
  reSelectText: { fontSize: 11, color: "#C7A65B", fontWeight: "700" },

  applyBtn: {
    marginHorizontal: Spacing.xl, marginTop: 20,
    height: 52, borderRadius: 2,
    backgroundColor: "#C7A65B",
    justifyContent: "center", alignItems: "center",
  },
  applyText:  { ...Typography.btn, color: "#1F2937" },
  cancelBtn:  { marginTop: 12, alignItems: "center", paddingVertical: 10 },
  cancelText: { ...Typography.label, color: "#9CA3AF" },
});;
