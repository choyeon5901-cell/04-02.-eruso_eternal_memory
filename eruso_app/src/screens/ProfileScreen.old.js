/**
 * src/screens/ProfileScreen.js
 * 내 정보 — 목업 디자인 적용
 * NOTE: StyleSheet에서 Colors.xxx 직접 참조 제거 (Hermes 모듈 평가 순서 문제 방지)
 */
import React, { useState, useCallback } from "react";
import {
  View, Text, StyleSheet, TouchableOpacity,
  Alert, ActivityIndicator, ScrollView, Platform,
} from "react-native";
import { useFocusEffect } from "@react-navigation/native";
import { getProfile } from "../api/auth";
import * as SecureStore from "expo-secure-store";
import { notifyAuthChange } from "../store/authStore";
import _Colors from "../theme/colors";
const Colors = _Colors; // CommonJS — StyleSheet 초기화 안전
import { Spacing, Typography } from "../theme/tokens";
import OrnamentCard from "../components/OrnamentCard";

function InfoRow({ label, value }) {
  return (
    <View style={S.infoRow}>
      <Text style={S.infoLabel}>{label}</Text>
      <Text style={S.infoValue}>{value || "-"}</Text>
      <View style={S.infoDiv}/>
    </View>
  );
}

export default function ProfileScreen() {
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    try { setProfile(await getProfile()); }
    catch {}
    finally { setLoading(false); }
  }, []);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  const handleLogout = () => {
    Alert.alert("로그아웃", "정말 로그아웃할까요?", [
      { text: "취소", style:"cancel" },
      { text: "로그아웃", style:"destructive", onPress: async () => {
        await SecureStore.deleteItemAsync("access_token");
        await SecureStore.deleteItemAsync("refresh_token");
        notifyAuthChange(false);
      }},
    ]);
  };

  const formatDate = (d) => {
    if (!d) return "-";
    return d.replace(/-/g, ". ");
  };

  if (loading) return (
    <View style={[S.root,{justifyContent:"center",alignItems:"center"}]}>
      <ActivityIndicator size="large" color="#C7A65B"/>
    </View>
  );

  return (
    <View style={S.root}>
      <View style={S.header}>
        <Text style={S.headerTitle}>내 정보</Text>
      </View>

      <ScrollView contentContainerStyle={S.content}>
        <OrnamentCard style={S.card}>
          {/* 아바타 */}
          <View style={S.avatarWrap}>
            <View style={S.avatar}>
              <Text style={S.avatarText}>
                {(profile?.name || "U")[0].toUpperCase()}
              </Text>
            </View>
          </View>

          <Text style={S.name}>{profile?.name || "-"}</Text>
          <Text style={S.loginId}>@{profile?.login_id || "-"}</Text>

          <View style={S.topDivider}/>

          <InfoRow label="이메일"  value={profile?.email} />
          <InfoRow label="휴대폰"  value={profile?.phone} />
          <InfoRow label="가입일"  value={formatDate(profile?.created_at?.slice(0,10))} />
        </OrnamentCard>

        {/* 로그아웃 버튼 */}
        <TouchableOpacity style={S.logoutBtn} onPress={handleLogout} activeOpacity={0.8}>
          <Text style={S.logoutIcon}>🚪</Text>
          <Text style={S.logoutText}>LOGOUT</Text>
        </TouchableOpacity>
      </ScrollView>
    </View>
  );
}

// ── StyleSheet: Colors.xxx → 직접 값 (Hermes 호환) ──
const S = StyleSheet.create({
  root: { flex:1, backgroundColor:"#1F3556" },          // bg = navy900

  header: {
    paddingHorizontal: 24,
    paddingTop: Platform.OS==="ios" ? 54 : 44,
    paddingBottom: 16,
    flexDirection:"row", alignItems:"center",
  },
  headerTitle: { ...Typography.h2, color:"#FAF8F5", textAlign:"center", flex:1 },  // textPrimary→cream50

  content: { padding:24, paddingBottom:60 },

  card: { marginBottom:24 },

  avatarWrap: { alignItems:"center", marginBottom:16 },
  avatar: {
    width:80, height:80, borderRadius:40,
    backgroundColor:"rgba(199,166,91,0.15)",
    borderWidth:2, borderColor:"#C7A65B",                // gold
    justifyContent:"center", alignItems:"center",
  },
  avatarText: { fontSize:32, fontWeight:"700", color:"#C7A65B" },  // gold

  name:    { ...Typography.h2, color:"#FAF8F5", textAlign:"center", marginBottom:4 },       // textPrimary
  loginId: { ...Typography.label, color:"#9CA3AF", textAlign:"center", marginBottom:16 },   // textSecondary

  topDivider: { height:1, backgroundColor:"rgba(199,166,91,0.20)", marginBottom:16 },       // divider

  infoRow:   { marginBottom:12 },
  infoLabel: { ...Typography.label, color:"#C7A65B", marginBottom:4 },                      // gold
  infoValue: { ...Typography.body, color:"#FAF8F5", marginBottom:12 },                      // textPrimary
  infoDiv:   { height:1, backgroundColor:"rgba(199,166,91,0.20)" },                         // divider

  logoutBtn: {
    flexDirection:"row", alignItems:"center", justifyContent:"center",
    borderWidth:1.5, borderColor:"rgba(194,84,80,0.6)",                                     // dangerBorder
    borderRadius:12, padding:16, gap:10,
    backgroundColor:"rgba(194,84,80,0.08)",                                                  // dangerBg
  },
  logoutIcon: { fontSize:20 },
  logoutText: { ...Typography.btn, color:"#C25450" },                                       // danger
});
