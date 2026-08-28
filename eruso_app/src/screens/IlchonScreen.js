/**
 * IlchonScreen — 일촌 등록·신청·승인
 */
import React, { useCallback, useEffect, useState } from "react";
import {
  View, Text, StyleSheet, ScrollView, TextInput, TouchableOpacity,
  ActivityIndicator, StatusBar, Alert, RefreshControl, Share,
} from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect, useNavigation } from "@react-navigation/native";
import { useTranslation } from "react-i18next";

import { getMyMemorials } from "../api/memorial";
import {
  approveIlchon, claimIlchon, listMyIlchon, listOwnerIlchon,
  registerIlchon, rejectIlchon, revokeIlchon,
} from "../api/ilchon";
import _Colors from "../theme/colors";
const C = _Colors;
import { Spacing, Typography, Radius } from "../theme/tokens";
import { Monument as M } from "../theme/monument";
import { PlatformSafe, PlatformPress } from "../theme/platform";

const STATUS = {
  guest: "게스트",
  pending: "승인대기",
  active: "일촌",
  rejected: "거절",
  revoked: "해제",
};

export default function IlchonScreen() {
  const { t } = useTranslation();
  const navigation = useNavigation();
  const [rooms, setRooms] = useState([]);
  const [roomId, setRoomId] = useState(null);
  const [items, setItems] = useState([]);
  const [mine, setMine] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [guestName, setGuestName] = useState("");
  const [relation, setRelation] = useState("");
  const [claimCode, setClaimCode] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    try {
      const mem = await getMyMemorials().catch(() => []);
      const roomList = Array.isArray(mem) ? mem : (mem?.items || mem?.memorials || []);
      setRooms(roomList);
      const rid = roomId || roomList[0]?.id || null;
      if (!roomId && rid) setRoomId(rid);
      const [owner, my] = await Promise.all([
        listOwnerIlchon(rid || undefined),
        listMyIlchon(),
      ]);
      setItems(Array.isArray(owner?.items) ? owner.items : []);
      setMine(Array.isArray(my?.items) ? my.items : []);
    } catch (e) {
      Alert.alert(t("common.notice"), e.response?.data?.detail || t("ilchon.loadError"));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [roomId, t]);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  useEffect(() => {
    if (roomId) load(true);
  }, [roomId]); // eslint-disable-line react-hooks/exhaustive-deps

  const onRegister = async () => {
    if (!roomId) {
      Alert.alert(t("common.notice"), t("ilchon.selectRoom"));
      return;
    }
    if (!guestName.trim()) {
      Alert.alert(t("common.notice"), t("ilchon.nameRequired"));
      return;
    }
    setBusy(true);
    try {
      const res = await registerIlchon({
        room_id: Number(roomId),
        guest_name: guestName.trim(),
        relation_label: relation.trim() || undefined,
        notify_service: true,
        notify_jesa: true,
      });
      const code = res?.ilchon?.invite_code;
      setGuestName("");
      setRelation("");
      await load(true);
      if (code) {
        Alert.alert(t("ilchon.registered"), `${t("ilchon.inviteCode")}: ${code}`, [
          { text: t("ilchon.copy"), onPress: () => Share.share({ message: code }) },
          { text: t("common.confirm") },
        ]);
      }
    } catch (e) {
      Alert.alert(t("common.notice"), e.response?.data?.detail || t("ilchon.registerFail"));
    } finally {
      setBusy(false);
    }
  };

  const onClaim = async () => {
    if (!claimCode.trim()) return;
    setBusy(true);
    try {
      await claimIlchon(claimCode.trim());
      setClaimCode("");
      await load(true);
      Alert.alert(t("common.notice"), t("ilchon.claimOk"));
    } catch (e) {
      Alert.alert(t("common.notice"), e.response?.data?.detail || t("ilchon.claimFail"));
    } finally {
      setBusy(false);
    }
  };

  const act = async (fn, id, okMsg) => {
    setBusy(true);
    try {
      await fn(id);
      await load(true);
      if (okMsg) Alert.alert(t("common.notice"), okMsg);
    } catch (e) {
      Alert.alert(t("common.notice"), e.response?.data?.detail || t("ilchon.actionFail"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={S.root}>
      <StatusBar barStyle="light-content" backgroundColor={M.bg} />
      <LinearGradient colors={M.hero} locations={[0, 0.5, 1]} style={S.hero}>
        <View style={S.heroBar}>
          <TouchableOpacity onPress={() => navigation.goBack()} hitSlop={12}>
            <Ionicons name="chevron-back" size={24} color={C.cream100} />
          </TouchableOpacity>
          <Text style={S.heroTitle}>{t("ilchon.title")}</Text>
          <View style={{ width: 24 }} />
        </View>
        <Text style={S.heroSub}>{t("ilchon.subtitle")}</Text>
      </LinearGradient>

      {loading ? (
        <View style={S.center}><ActivityIndicator size="large" color={C.gold600} /></View>
      ) : (
        <ScrollView
          contentContainerStyle={S.body}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => load(true)} tintColor={C.gold600} />}
        >
          <View style={S.card}>
            <Text style={S.cardTitle}>{t("ilchon.claimTitle")}</Text>
            <TextInput
              style={S.input}
              value={claimCode}
              onChangeText={setClaimCode}
              placeholder={t("ilchon.inviteCode")}
              placeholderTextColor="#94a3b8"
              autoCapitalize="none"
            />
            <TouchableOpacity style={S.btn} onPress={onClaim} disabled={busy} activeOpacity={PlatformPress.activeOpacity}>
              <Text style={S.btnText}>{t("ilchon.claim")}</Text>
            </TouchableOpacity>
          </View>

          <View style={S.card}>
            <Text style={S.cardTitle}>{t("ilchon.registerTitle")}</Text>
            <Text style={S.hint}>{t("ilchon.shareOnly")}</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginVertical: 8 }}>
              {rooms.map((r) => (
                <TouchableOpacity
                  key={r.id}
                  style={[S.chip, roomId === r.id && S.chipOn]}
                  onPress={() => setRoomId(r.id)}
                >
                  <Text style={[S.chipText, roomId === r.id && S.chipTextOn]}>
                    #{r.id} {r.title || r.memorial_name || ""}
                  </Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
            <TextInput style={S.input} value={guestName} onChangeText={setGuestName}
              placeholder={t("ilchon.nameRequired")} placeholderTextColor="#94a3b8" />
            <TextInput style={S.input} value={relation} onChangeText={setRelation}
              placeholder={t("ilchon.relation")} placeholderTextColor="#94a3b8" />
            <TouchableOpacity style={S.btn} onPress={onRegister} disabled={busy} activeOpacity={PlatformPress.activeOpacity}>
              <Text style={S.btnText}>{t("ilchon.register")}</Text>
            </TouchableOpacity>
          </View>

          <Text style={S.section}>{t("ilchon.listTitle")}</Text>
          {items.length === 0 && <Text style={S.empty}>{t("ilchon.empty")}</Text>}
          {items.map((n) => (
            <View key={n.id} style={S.item}>
              <View style={S.itemTop}>
                <Text style={S.itemName}>{n.guest_name || n.member_name || "-"}</Text>
                <Text style={S.badge}>{STATUS[n.status] || n.status}</Text>
              </View>
              <Text style={S.meta}>{t("ilchon.inviteCode")}: {n.invite_code}</Text>
              <View style={S.row}>
                {n.status === "pending" && (
                  <>
                    <TouchableOpacity style={S.smallBtn} onPress={() => act(approveIlchon, n.id, t("ilchon.approved"))}>
                      <Text style={S.smallBtnText}>{t("ilchon.approve")}</Text>
                    </TouchableOpacity>
                    <TouchableOpacity style={S.smallBtnGhost} onPress={() => act(rejectIlchon, n.id, t("ilchon.rejected"))}>
                      <Text style={S.smallBtnGhostText}>{t("ilchon.reject")}</Text>
                    </TouchableOpacity>
                  </>
                )}
                {n.status === "active" && (
                  <TouchableOpacity style={S.smallBtnGhost} onPress={() => act(revokeIlchon, n.id, t("ilchon.revoked"))}>
                    <Text style={S.smallBtnGhostText}>{t("ilchon.revoke")}</Text>
                  </TouchableOpacity>
                )}
                <TouchableOpacity style={S.smallBtnGhost} onPress={() => Share.share({ message: n.invite_code })}>
                  <Text style={S.smallBtnGhostText}>{t("ilchon.copy")}</Text>
                </TouchableOpacity>
              </View>
            </View>
          ))}

          <Text style={S.section}>{t("ilchon.mineTitle")}</Text>
          {mine.length === 0 && <Text style={S.empty}>{t("ilchon.mineEmpty")}</Text>}
          {mine.map((n) => (
            <View key={`m-${n.id}`} style={S.item}>
              <View style={S.itemTop}>
                <Text style={S.itemName}>#{n.room_id}</Text>
                <Text style={S.badge}>{STATUS[n.status] || n.status}</Text>
              </View>
            </View>
          ))}
          <View style={{ height: PlatformSafe.bottom + 40 }} />
        </ScrollView>
      )}
    </View>
  );
}

const S = StyleSheet.create({
  root: { flex: 1, backgroundColor: C.cream50 },
  hero: { paddingTop: PlatformSafe.top, paddingHorizontal: Spacing.lg, paddingBottom: Spacing.lg },
  heroBar: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: Spacing.sm },
  heroTitle: { ...Typography.h2, color: C.cream100 },
  heroSub: { ...Typography.label, color: C.gold600 },
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  body: { padding: Spacing.lg },
  card: {
    backgroundColor: "#fff", borderRadius: Radius.lg || 14, padding: Spacing.md,
    marginBottom: Spacing.md, borderWidth: 1, borderColor: "rgba(31,53,86,0.1)",
  },
  cardTitle: { fontSize: 16, fontWeight: "700", color: C.navy900 || "#1F3556", marginBottom: 6 },
  hint: { fontSize: 12, color: "#64748b", marginBottom: 6 },
  input: {
    borderWidth: 1, borderColor: "#e2e8f0", borderRadius: 2, paddingHorizontal: 12, paddingVertical: 10,
    marginTop: 8, fontSize: 14, color: "#1F3556", backgroundColor: "#fff",
  },
  btn: { marginTop: 12, backgroundColor: "#1F3556", borderRadius: 2, paddingVertical: 12, alignItems: "center" },
  btnText: { color: "#fff", fontWeight: "700", fontSize: 14 },
  chip: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 2, backgroundColor: "#f1f5f9", marginRight: 8 },
  chipOn: { backgroundColor: "rgba(199,166,91,0.25)" },
  chipText: { fontSize: 12, color: "#64748b" },
  chipTextOn: { color: "#1F3556", fontWeight: "700" },
  section: { marginTop: 8, marginBottom: 8, fontSize: 15, fontWeight: "700", color: "#1F3556" },
  empty: { color: "#94a3b8", fontSize: 13, marginBottom: 12 },
  item: {
    backgroundColor: "#fff", borderRadius: 2, padding: 14, marginBottom: 10,
    borderWidth: 1, borderColor: "rgba(31,53,86,0.08)",
  },
  itemTop: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  itemName: { fontSize: 15, fontWeight: "700", color: "#1F3556" },
  badge: { fontSize: 11, fontWeight: "700", color: "#8a6d2b", backgroundColor: "rgba(199,166,91,0.2)", paddingHorizontal: 8, paddingVertical: 3, borderRadius: 2, overflow: "hidden" },
  meta: { marginTop: 6, fontSize: 12, color: "#64748b" },
  row: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 10 },
  smallBtn: { backgroundColor: "#1F3556", borderRadius: 2, paddingHorizontal: 12, paddingVertical: 8 },
  smallBtnText: { color: "#fff", fontSize: 12, fontWeight: "700" },
  smallBtnGhost: { borderWidth: 1, borderColor: "#e2e8f0", borderRadius: 2, paddingHorizontal: 12, paddingVertical: 8 },
  smallBtnGhostText: { color: "#1F3556", fontSize: 12, fontWeight: "600" },
});
