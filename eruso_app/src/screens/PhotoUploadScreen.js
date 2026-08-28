/**
 * src/screens/PhotoUploadScreen.js
 * 사진 업로드 — v0.2 navy hero + cream + gold CTA (Login/Home 핸드오프 정렬)
 */
import React, { useState } from "react";
import {
  View, Text, TouchableOpacity, Image, StyleSheet,
  Alert, ActivityIndicator, ScrollView,
} from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import * as ImagePicker from "expo-image-picker";
import { Ionicons } from "@expo/vector-icons";
import { useTranslation } from "react-i18next";
import { uploadPhotoWithPointConfirm } from "../api/memorial";
import { getUsageLimitMessage } from "../utils/usageLimit";
import _Colors from "../theme/colors";
const C = _Colors;
import { Spacing, Typography, Radius, Shadows } from "../theme/tokens";
import { ICONS } from "../constants/iconMap";
import { PlatformSafe } from "../theme/platform";
import AppButton from "../components/AppButton";

export default function PhotoUploadScreen({ route, navigation }) {
  const { t } = useTranslation();
  const { memorial } = route.params;
  const [images,  setImages]  = useState([]);
  const [loading, setLoading] = useState(false);

  const pickImage = async () => {
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== "granted") {
      Alert.alert(t("photoUpload.permissionTitle"), t("photoUpload.permissionMessage"));
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsMultipleSelection: true,
      quality: 0.8,
    });
    if (!result.canceled) {
      setImages((prev) => [...prev, ...result.assets]);
    }
  };

  const handleUpload = async () => {
    if (images.length === 0) {
      Alert.alert(t("common.notice"), t("photoUpload.selectPhotos"));
      return;
    }
    setLoading(true);
    let success = 0;
    const errors = [];
    const askConfirm = (message) =>
      new Promise((resolve) => {
        Alert.alert(
          t("common.notice"),
          message,
          [
            { text: t("common.cancel"), style: "cancel", onPress: () => resolve(false) },
            { text: t("common.confirm"), onPress: () => resolve(true) },
          ],
          { cancelable: true, onDismiss: () => resolve(false) },
        );
      });
    for (const img of images) {
      try {
        await uploadPhotoWithPointConfirm(memorial.id, img.uri, askConfirm);
        success++;
      } catch (e) {
        if (e?.code === "POINT_CONFIRM_CANCELLED") {
          errors.push(t("photoUpload.uploadFailed"));
          continue;
        }
        errors.push(getUsageLimitMessage(e, e?.message || t("photoUpload.uploadFailed")));
      }
    }
    setLoading(false);
    if (errors.length) {
      Alert.alert(
        t("photoUpload.partialFail"),
        t("photoUpload.partialFailMessage", {
          success,
          total: images.length,
          error: errors[0],
        })
      );
    } else {
      Alert.alert(
        t("photoUpload.complete"),
        t("photoUpload.completeMessage", { success, total: images.length })
      );
    }
    if (success > 0) setImages([]);
  };

  const removeImage = (index) => {
    setImages((prev) => prev.filter((_, i) => i !== index));
  };

  const name = memorial.deceased?.name || memorial.title || t("common.defaultDeceasedName");

  return (
    <View style={S.root}>
      <LinearGradient
        colors={[C.navy900, C.navy800, C.navy700]}
        locations={[0, 0.5, 1]}
        style={S.hero}
      >
        <TouchableOpacity
          style={S.backBtn}
          onPress={() => navigation.goBack()}
          accessibilityRole="button"
          accessibilityLabel={t("photoUpload.backA11y")}
        >
          <Ionicons name={ICONS.arrowBack} size={20} color={C.cream100} />
        </TouchableOpacity>
        <Text style={S.heroTitle}>{t("photoUpload.title")}</Text>
        <Text style={S.heroSub}>{t("photoUpload.heroSub", { name })}</Text>
      </LinearGradient>

      <ScrollView style={S.body} contentContainerStyle={S.inner} keyboardShouldPersistTaps="handled">
        <TouchableOpacity style={S.pickBtn} onPress={pickImage} accessibilityRole="button">
          <Ionicons name={ICONS.add} size={20} color={C.gold600} />
          <Text style={S.pickText}>{t("photoUpload.pickFromGallery")}</Text>
        </TouchableOpacity>

        <View style={S.grid}>
          {images.map((img, i) => (
            <TouchableOpacity key={`${img.uri}-${i}`} onLongPress={() => removeImage(i)} activeOpacity={0.85}>
              <Image source={{ uri: img.uri }} style={S.thumb} />
            </TouchableOpacity>
          ))}
        </View>
        {images.length > 0 && (
          <Text style={S.hint}>{t("photoUpload.hint")}</Text>
        )}

        {images.length > 0 && (
          <AppButton
            title={loading ? t("photoUpload.uploading") : t("photoUpload.uploadCount", { count: images.length })}
            onPress={handleUpload}
            loading={loading}
            disabled={loading}
            style={S.uploadBtn}
          />
        )}
      </ScrollView>
    </View>
  );
}

const S = StyleSheet.create({
  root:  { flex: 1, backgroundColor: C.cream50 },
  hero: {
    paddingHorizontal: Spacing.xl,
    paddingTop: PlatformSafe.top,
    paddingBottom: Spacing.xl,
  },
  backBtn: {
    width: 44, height: 44, borderRadius: 2,
    alignItems: "center", justifyContent: "center",
    backgroundColor: "rgba(255,255,255,0.12)",
    marginBottom: Spacing.sm,
  },
  heroTitle: { ...Typography.h2, color: C.cream100, marginBottom: 4 },
  heroSub:   { ...Typography.caption, color: C.gold500, letterSpacing: 0.4 },
  body:  { flex: 1 },
  inner: { padding: Spacing.xl, paddingBottom: 60 },
  pickBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: Spacing.sm,
    backgroundColor: C.glassSheet,
    borderRadius: Radius.card,
    padding: Spacing.lg,
    borderWidth: 1.5,
    borderColor: C.gold600,
    borderStyle: "dashed",
    marginBottom: Spacing.xl,
  },
  pickText: { ...Typography.btn, color: C.gold700, fontWeight: "700" },
  grid:  { flexDirection: "row", flexWrap: "wrap", gap: 8, marginBottom: Spacing.sm },
  thumb: {
    width: 100,
    height: 100,
    borderRadius: Radius.md,
    backgroundColor: C.ink100,
  },
  hint: { ...Typography.caption, color: C.ink400, marginBottom: Spacing.lg },
  uploadBtn: { ...Shadows.gold, marginTop: Spacing.md },
});
