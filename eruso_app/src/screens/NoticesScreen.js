/**
 * NoticesScreen — 기일·서비스·제사당 공지 알림함
 * 클릭 → 모달로 내용 확인
 *  - 기일/서비스: 확인만
 *  - 제사당: 게스트 입장 화면(방번호 포함)
 */
import React, { useCallback, useState } from "react";
import {
  View, Text, StyleSheet, FlatList, TouchableOpacity,
  ActivityIndicator, StatusBar, RefreshControl, Modal, Linking, Pressable,
} from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect, useNavigation } from "@react-navigation/native";
import { useTranslation } from "react-i18next";

import { listMyNotices, markNoticeRead } from "../api/notices";
import _Colors from "../theme/colors";
const C = _Colors;
import { Spacing, Typography, Radius } from "../theme/tokens";
import { Monument as M } from "../theme/monument";
import { PlatformSafe, PlatformPress } from "../theme/platform";

const JESA_STANDARD_URL = "https://jesa-g.erum2026.co.kr";
const JESA_PREMIUM_URL = "https://jesa-p.erum2026.co.kr";
const JESA_3D_URL = "https://jesa-3p.erum2026.co.kr";

function resolveJesaRoomCode(notice) {
  const direct = String(notice?.jesa_room_code || "").trim().toUpperCase();
  if (direct && direct.length >= 4) return direct;
  const body = String(notice?.body || "");
  const m = body.match(/방번호\s*([A-Za-z0-9]{4,12})/i);
  return m ? m[1].toUpperCase() : "";
}

function jesaGuestEntryUrl(notice, nick = "") {
  const svc = String(notice?.jesa_service_type || "premium").toLowerCase();
  const base = (
    svc === "general" || svc === "standard"
      ? JESA_STANDARD_URL
      : svc === "hyangu3d" || svc === "3d" || svc === "jesa-3p"
        ? JESA_3D_URL
        : JESA_PREMIUM_URL
  ).replace(/\/$/, "");
  const code = resolveJesaRoomCode(notice);
  const qs = [];
  if (code) qs.push(`code=${encodeURIComponent(code)}`);
  if (nick) qs.push(`nick=${encodeURIComponent(nick)}`);
  return qs.length ? `${base}/approval/request?${qs.join("&")}` : `${base}/approval/request`;
}

function roomCodeLabel(n) {
  const code = resolveJesaRoomCode(n);
  if (code) return `방번호 ${code}`;
  if (n?.room_id) return `#${n.room_id}`;
  return "";
}

const EVENT_LABEL_KEY = {
  death: "notices.eventDeath",
  birth: "notices.eventBirth",
  chuseok: "notices.eventChuseok",
  seollal: "notices.eventSeollal",
  service: "notices.eventService",
  jesa: "notices.eventJesa",
  jesa_deposit_confirmed: "notices.eventJesaDeposit",
  ilchon: "notices.eventIlchon",
  payment: "notices.eventPayment",
};

function noticeEventLabel(n, t) {
  const apiLabel = String(n?.event_label || "").trim();
  if (apiLabel && !apiLabel.includes("_")) return apiLabel;
  const labelKey = EVENT_LABEL_KEY[n?.event_type];
  return labelKey ? t(labelKey) : t("notices.badge");
}

function isJesaNotice(n) {
  return (n?.event_type || "") === "jesa" || (n?.category || "") === "jesa";
}

function formatWhen(iso, locale) {
  if (!iso) return "";
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return String(iso).slice(0, 16);
    return d.toLocaleString(locale || "ko-KR", {
      year: "numeric", month: "2-digit", day: "2-digit",
      hour: "2-digit", minute: "2-digit",
    });
  } catch {
    return String(iso).slice(0, 16);
  }
}

export default function NoticesScreen() {
  const { t, i18n } = useTranslation();
  const navigation = useNavigation();
  const [items, setItems] = useState([]);
  const [unread, setUnread] = useState(0);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [selected, setSelected] = useState(null);

  const load = useCallback(async (isRefresh = false, soft = false) => {
    if (isRefresh) setRefreshing(true);
    else if (!soft) setLoading(true);
    setError("");
    try {
      const data = await listMyNotices(50);
      setItems(Array.isArray(data?.notices) ? data.notices : []);
      setUnread(Number(data?.unread_count || 0));
    } catch (e) {
      const detail = e.response?.data?.detail;
      if (!soft) {
        setError(typeof detail === "string" ? detail : t("notices.loadError"));
      }
    } finally {
      if (!soft) setLoading(false);
      setRefreshing(false);
    }
  }, [t]);

  useFocusEffect(useCallback(() => {
    load();
    const POLL_MS = 8000;
    const id = setInterval(() => { load(false, true); }, POLL_MS);
    return () => clearInterval(id);
  }, [load]));

  const markRead = async (n) => {
    if (!n || n.is_read) return;
    try {
      await markNoticeRead(n.id);
      setItems((prev) => prev.map((x) => (x.id === n.id ? { ...x, is_read: true } : x)));
      setUnread((u) => Math.max(0, u - 1));
      setSelected((cur) => (cur && cur.id === n.id ? { ...cur, is_read: true } : cur));
    } catch {}
  };

  const onOpen = async (n) => {
    setSelected(n);
    await markRead(n);
  };

  const goJesa = async () => {
    const notice = selected;
    setSelected(null);
    try {
      await Linking.openURL(jesaGuestEntryUrl(notice));
    } catch {}
  };

  const renderItem = ({ item: n }) => {
    const unreadItem = !n.is_read;
    const label = noticeEventLabel(n, t);
    const codeLbl = roomCodeLabel(n);
    return (
      <TouchableOpacity
        style={[S.card, unreadItem && S.cardUnread]}
        onPress={() => onOpen(n)}
        activeOpacity={PlatformPress.activeOpacity}
      >
        <View style={S.cardTop}>
          <Text style={S.cardTitle} numberOfLines={2}>{n.title || t("notices.badge")}</Text>
          <View style={[S.badge, unreadItem && S.badgeNew]}>
            <Text style={[S.badgeText, unreadItem && S.badgeNewText]}>
              {unreadItem ? t("notices.unread") : label}
            </Text>
          </View>
        </View>
        <Text style={S.cardBody} numberOfLines={2}>{n.body}</Text>
        <View style={S.cardMeta}>
          <Text style={S.metaText}>
            {label}{codeLbl ? ` · ${codeLbl}` : ""}
          </Text>
          <Text style={S.metaText}>{formatWhen(n.created_at, i18n.language)}</Text>
        </View>
      </TouchableOpacity>
    );
  };

  return (
    <View style={S.root}>
      <StatusBar barStyle="light-content" backgroundColor={M.bg} />
      <LinearGradient colors={M.hero} locations={[0, 0.5, 1]} style={S.hero}>
        <View style={S.heroBar}>
          <TouchableOpacity
            onPress={() => navigation.goBack()}
            hitSlop={12}
            accessibilityRole="button"
            accessibilityLabel={t("common.back", { defaultValue: "뒤로" })}
          >
            <Ionicons name="chevron-back" size={24} color={C.cream100} />
          </TouchableOpacity>
          <Text style={S.heroTitle}>{t("notices.title")}</Text>
          <View style={{ width: 24 }} />
        </View>
        <Text style={S.heroSub}>
          {t("notices.subtitle")}
          {unread > 0 ? ` · ${t("notices.unreadCount", { count: unread })}` : ""}
        </Text>
      </LinearGradient>

      {loading ? (
        <View style={S.center}>
          <ActivityIndicator size="large" color={C.gold600} />
        </View>
      ) : (
        <FlatList
          data={items}
          keyExtractor={(item) => String(item.id)}
          renderItem={renderItem}
          contentContainerStyle={S.list}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={() => load(true)} tintColor={C.gold600} />
          }
          ListEmptyComponent={
            <View style={S.empty}>
              <Text style={S.emptyTitle}>{error || t("notices.empty")}</Text>
              <Text style={S.emptyDesc}>{error ? "" : t("notices.emptyHint")}</Text>
            </View>
          }
        />
      )}

      <Modal
        visible={!!selected}
        transparent
        animationType="fade"
        onRequestClose={() => setSelected(null)}
      >
        <Pressable style={S.modalBackdrop} onPress={() => setSelected(null)}>
          <Pressable style={S.modalCard} onPress={(e) => e.stopPropagation?.()}>
            {selected && (
              <>
                <Text style={S.modalEyebrow}>
                  {noticeEventLabel(selected, t)}
                </Text>
                <Text style={S.modalTitle}>{selected.title || t("notices.badge")}</Text>
                <Text style={S.modalBody}>{selected.body}</Text>
                {isJesaNotice(selected) && (
                  <View style={S.roomCodeBox}>
                    <Text style={S.roomCodeLabel}>제사당 방번호</Text>
                    <Text style={S.roomCodeValue}>
                      {resolveJesaRoomCode(selected) || "준비 중"}
                    </Text>
                    {selected.room_id ? (
                      <Text style={S.roomCodeSub}>추모관 #{selected.room_id}</Text>
                    ) : null}
                  </View>
                )}
                <Text style={S.modalMeta}>
                  {formatWhen(selected.created_at, i18n.language)}
                </Text>
                <Text style={S.modalHint}>
                  {isJesaNotice(selected)
                    ? t("notices.jesaHint", { defaultValue: "게스트 입장 화면으로 이동합니다." })
                    : t("notices.serviceHint")}
                </Text>
                <View style={S.modalActions}>
                  <TouchableOpacity style={S.modalGhost} onPress={() => setSelected(null)}>
                    <Text style={S.modalGhostText}>{t("common.confirm")}</Text>
                  </TouchableOpacity>
                  {isJesaNotice(selected) && (
                    <TouchableOpacity style={S.modalPrimary} onPress={goJesa}>
                      <Text style={S.modalPrimaryText}>{t("notices.goJesa")}</Text>
                    </TouchableOpacity>
                  )}
                </View>
              </>
            )}
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

const S = StyleSheet.create({
  root: { flex: 1, backgroundColor: C.cream50 || "#F7F4EF" },
  hero: {
    paddingTop: PlatformSafe.top,
    paddingHorizontal: Spacing.lg,
    paddingBottom: Spacing.lg,
  },
  heroBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: Spacing.sm,
  },
  heroTitle: { ...Typography.h2, color: C.cream100 },
  heroSub: { ...Typography.label, color: C.gold600, marginBottom: Spacing.xs },
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  list: { padding: Spacing.lg, paddingBottom: PlatformSafe.bottom + 40 },
  card: {
    backgroundColor: "#fff",
    borderRadius: Radius.lg || 14,
    borderWidth: 1,
    borderColor: "rgba(31,53,86,0.1)",
    padding: Spacing.md,
    marginBottom: Spacing.md,
  },
  cardUnread: {
    backgroundColor: "rgba(199,166,91,0.08)",
    borderColor: "rgba(199,166,91,0.45)",
  },
  cardTop: { flexDirection: "row", justifyContent: "space-between", gap: 10 },
  cardTitle: { ...Typography.body, fontWeight: "700", color: C.navy900 || "#1F3556", flex: 1 },
  badge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 2,
    backgroundColor: "#f1f5f9",
    alignSelf: "flex-start",
  },
  badgeNew: { backgroundColor: "rgba(199,166,91,0.2)" },
  badgeText: { fontSize: 11, fontWeight: "700", color: "#64748b" },
  badgeNewText: { color: "#8a6d2b" },
  cardBody: { marginTop: Spacing.sm, fontSize: 13, lineHeight: 20, color: "#475569" },
  cardMeta: {
    marginTop: Spacing.sm,
    flexDirection: "row",
    justifyContent: "space-between",
    flexWrap: "wrap",
    gap: 6,
  },
  metaText: { fontSize: 12, color: "#94a3b8" },
  empty: {
    marginTop: 40,
    padding: Spacing.xl,
    backgroundColor: "#fff",
    borderRadius: 2,
    alignItems: "center",
  },
  emptyTitle: { fontSize: 16, fontWeight: "700", color: "#1F3556", marginBottom: 8 },
  emptyDesc: { fontSize: 13, color: "#64748b", textAlign: "center" },
  modalBackdrop: {
    flex: 1,
    backgroundColor: "rgba(15,23,42,0.45)",
    justifyContent: "center",
    padding: 20,
  },
  modalCard: {
    backgroundColor: "#fff",
    borderRadius: 2,
    padding: 20,
  },
  modalEyebrow: { fontSize: 11, fontWeight: "700", color: C.gold600, marginBottom: 8 },
  modalTitle: { fontSize: 18, fontWeight: "700", color: "#1F3556", lineHeight: 24 },
  modalBody: { marginTop: 12, fontSize: 14, lineHeight: 22, color: "#334155" },
  roomCodeBox: {
    marginTop: 14,
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 2,
    backgroundColor: "rgba(31,53,86,0.06)",
    borderWidth: 1,
    borderColor: "rgba(31,53,86,0.1)",
  },
  roomCodeLabel: { fontSize: 11, fontWeight: "700", color: "#64748b", marginBottom: 4 },
  roomCodeValue: {
    fontSize: 22,
    fontWeight: "800",
    letterSpacing: 2,
    color: "#1F3556",
  },
  roomCodeSub: { marginTop: 6, fontSize: 12, color: "#94a3b8" },
  modalMeta: { marginTop: 10, fontSize: 12, color: "#94a3b8" },
  modalHint: {
    marginTop: 14,
    padding: 12,
    borderRadius: 2,
    backgroundColor: "#f8fafc",
    fontSize: 13,
    lineHeight: 20,
    color: "#64748b",
  },
  modalActions: { flexDirection: "row", justifyContent: "flex-end", gap: 8, marginTop: 18 },
  modalGhost: {
    borderWidth: 1,
    borderColor: "#e2e8f0",
    borderRadius: 2,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  modalGhostText: { color: "#1F3556", fontWeight: "600", fontSize: 13 },
  modalPrimary: {
    backgroundColor: "#1F3556",
    borderRadius: 2,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  modalPrimaryText: { color: "#fff", fontWeight: "700", fontSize: 13 },
});
