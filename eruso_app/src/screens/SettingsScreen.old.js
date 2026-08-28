/**
 * src/screens/SettingsScreen.js
 * 설정 — 플랜 안내 진입 포함
 */
import React, { useState } from "react";
import {
  View, Text, TouchableOpacity, StyleSheet,
  ScrollView, Alert, Platform,
} from "react-native";
import { useNavigation } from "@react-navigation/native";
import * as SecureStore from "expo-secure-store";
import { notifyAuthChange } from "../store/authStore";
import { BASE_URL } from "../api/client";
import _Colors from "../theme/colors";
const Colors = _Colors; // CommonJS — StyleSheet 초기화 안전
import { Spacing, Typography } from "../theme/tokens";
import OrnamentCard from "../components/OrnamentCard";

function SettingRow({ icon, label, value, onPress, last, accent }) {
  return (
    <>
      <TouchableOpacity
        style={S.row}
        onPress={onPress}
        disabled={!onPress}
        activeOpacity={onPress ? 0.7 : 1}
      >
        <Text style={S.rowIcon}>{icon}</Text>
        <Text style={[S.rowLabel, accent && { color: Colors.gold ?? Colors.gold600 }]}>{label}</Text>
        {value
          ? <Text style={S.rowValue}>{value}</Text>
          : onPress ? <Text style={[S.rowArrow, accent && { color: Colors.gold ?? Colors.gold600 }]}>›</Text> : null
        }
      </TouchableOpacity>
      {!last && <View style={S.rowDiv} />}
    </>
  );
}

export default function SettingsScreen() {
  const navigation = useNavigation();
  const [serverOk, setServerOk] = useState(null);

  const handleLogout = () => {
    Alert.alert("로그아웃", "정말 로그아웃할까요?", [
      { text: "취소", style: "cancel" },
      {
        text: "로그아웃", style: "destructive", onPress: async () => {
          await SecureStore.deleteItemAsync("access_token");
          await SecureStore.deleteItemAsync("refresh_token");
          notifyAuthChange(false);
        }
      },
    ]);
  };

  const checkServer = async () => {
    setServerOk(null);
    try {
      const r = await fetch(`${BASE_URL}/api/app/public-memorials`);
      setServerOk(r.ok);
    } catch { setServerOk(false); }
  };

  return (
    <View style={S.root}>
      <View style={S.header}>
        <Text style={S.headerTitle}>설정</Text>
      </View>

      <ScrollView contentContainerStyle={S.content}>

        {/* ── 플랜 / 구독 ── */}
        <OrnamentCard style={S.card}>
          <SettingRow
            icon="✨"
            label="서비스 플랜"
            accent
            onPress={() => navigation.navigate("Plan")}
          />
          <SettingRow
            icon="🌱"
            label="현재 플랜"
            value="무료 체험"
            last
          />
        </OrnamentCard>

        {/* ── 일반 설정 ── */}
        <OrnamentCard style={S.card}>
          <SettingRow icon="🔔" label="알림 설정"     onPress={() => Alert.alert("준비 중", "다음 버전에서 제공됩니다.")} />
          <SettingRow icon="🛡️" label="개인정보 설정" onPress={() => Alert.alert("준비 중", "다음 버전에서 제공됩니다.")} />
          <SettingRow icon="🎨" label="테마 설정"     onPress={() => Alert.alert("준비 중", "다음 버전에서 제공됩니다.")} last />
        </OrnamentCard>

        {/* ── 앱 정보 ── */}
        <OrnamentCard style={S.card}>
          <SettingRow icon="ℹ️" label="앱 정보"   value="v1.0.0" />
          <SettingRow icon="🎧" label="고객센터"   onPress={() => Alert.alert("준비 중", "준비 중입니다.")} />
          <SettingRow icon="📄" label="이용약관"   onPress={() => Alert.alert("준비 중", "홈페이지를 확인해주세요.")} />
          <SettingRow
            icon="📡"
            label="서버 상태"
            value={serverOk === null ? "확인하기" : serverOk ? "✅ 연결됨" : "❌ 오류"}
            onPress={checkServer}
            last
          />
        </OrnamentCard>

        {/* ── 로그아웃 ── */}
        <TouchableOpacity style={S.logoutCard} onPress={handleLogout} activeOpacity={0.8}>
          <View style={S.logoutInner}>
            <Text style={S.logoutIcon}>🚪</Text>
            <Text style={S.logoutText}>로그아웃</Text>
            <Text style={S.logoutArrow}>›</Text>
          </View>
        </TouchableOpacity>

      </ScrollView>
    </View>
  );
}

const S = StyleSheet.create({
  root: { flex: 1, backgroundColor: "#FAF8F5" },

  header: {
    paddingHorizontal: Spacing.xl,
    paddingTop: Platform.OS === "ios" ? 54 : 44,
    paddingBottom: Spacing.lg,
  },
  headerTitle: { ...Typography.h2, color: "#1F2937" },

  content: { padding: Spacing.xl, gap: Spacing.md, paddingBottom: 60 },

  card: { marginBottom: 0 },

  row:      { flexDirection: "row", alignItems: "center", paddingVertical: 16, gap: Spacing.md },
  rowDiv:   { height: 1, backgroundColor: "#E5E7EB" },
  rowIcon:  { fontSize: 18, width: 26, textAlign: "center" },
  rowLabel: { ...Typography.body, color: "#1F2937", flex: 1 },
  rowValue: { ...Typography.label, color: "#9CA3AF" },
  rowArrow: { fontSize: 20, color: "#9CA3AF" },

  logoutCard: {
    borderWidth: 1.5, borderColor: "rgba(244,67,54,0.35)",
    borderRadius: 12, backgroundColor: "#FEECEB",
    overflow: "hidden",
  },
  logoutInner: {
    flexDirection: "row", alignItems: "center",
    padding: Spacing.lg, gap: Spacing.md,
  },
  logoutIcon:  { fontSize: 20 },
  logoutText:  { ...Typography.btn, color: "#F44336", flex: 1 },
  logoutArrow: { fontSize: 20, color: "#F44336" },
});;
