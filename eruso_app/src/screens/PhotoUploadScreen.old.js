/**
 * src/screens/PhotoUploadScreen.js
 * 사진 업로드
 */
import React, { useState } from "react";
import { View, Text, TouchableOpacity, Image, StyleSheet, Alert, ActivityIndicator, ScrollView } from "react-native";
import * as ImagePicker from "expo-image-picker";
import { uploadPhoto } from "../api/memorial";

export default function PhotoUploadScreen({ route }) {
  const { memorial } = route.params;
  const [images,  setImages]  = useState([]);
  const [loading, setLoading] = useState(false);

  const pickImage = async () => {
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== "granted") {
      Alert.alert("권한 필요", "갤러리 접근 권한이 필요합니다.");
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsMultipleSelection: true,
      quality: 0.8,
    });
    if (!result.canceled) {
      setImages(prev => [...prev, ...result.assets]);
    }
  };

  const handleUpload = async () => {
    if (images.length === 0) { Alert.alert("알림", "사진을 선택해주세요."); return; }
    setLoading(true);
    let success = 0;
    for (const img of images) {
      try {
        await uploadPhoto(memorial.id, img.uri);
        success++;
      } catch {}
    }
    setLoading(false);
    Alert.alert("완료", `${success}/${images.length}장 업로드 완료`);
    setImages([]);
  };

  return (
    <ScrollView style={S.root} contentContainerStyle={S.inner}>
      <Text style={S.title}>📷 사진 업로드</Text>
      <Text style={S.sub}>{memorial.deceased?.name || memorial.title} 님의 사진</Text>

      <TouchableOpacity style={S.pickBtn} onPress={pickImage}>
        <Text style={S.pickText}>+ 갤러리에서 선택</Text>
      </TouchableOpacity>

      <View style={S.grid}>
        {images.map((img, i) => (
          <Image key={i} source={{ uri: img.uri }} style={S.thumb} />
        ))}
      </View>

      {images.length > 0 && (
        <TouchableOpacity style={[S.uploadBtn, loading && S.dim]} onPress={handleUpload} disabled={loading}>
          {loading
            ? <ActivityIndicator color="#1c2a44" />
            : <Text style={S.uploadText}>☁️ {images.length}장 업로드</Text>}
        </TouchableOpacity>
      )}
    </ScrollView>
  );
}

const S = StyleSheet.create({
  root:  { flex: 1, backgroundColor: "#f4f6f9" },
  inner: { padding: 20, paddingBottom: 60 },
  title: { fontSize: 22, fontWeight: "900", color: "#1c2a44", marginBottom: 4 },
  sub:   { fontSize: 14, color: "#64748b", marginBottom: 24 },
  pickBtn: { backgroundColor: "#fff", borderRadius: 12, padding: 18, alignItems: "center", borderWidth: 2, borderColor: "#c8a96e", borderStyle: "dashed", marginBottom: 20 },
  pickText: { fontSize: 15, fontWeight: "700", color: "#c8a96e" },
  grid:  { flexDirection: "row", flexWrap: "wrap", gap: 8, marginBottom: 20 },
  thumb: { width: "31%", aspectRatio: 1, borderRadius: 10 },
  uploadBtn: { backgroundColor: "#c8a96e", borderRadius: 12, padding: 16, alignItems: "center" },
  dim:   { opacity: 0.6 },
  uploadText: { fontSize: 16, fontWeight: "800", color: "#1c2a44" },
});
