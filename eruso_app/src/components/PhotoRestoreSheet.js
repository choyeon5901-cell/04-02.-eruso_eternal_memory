/**
 * src/components/PhotoRestoreSheet.js
 * 사진첩 뷰어용 AI 복원 시트 — 모드 선택 → 복원 → 전후 비교 → 채택
 */
import React, { useEffect, useMemo, useState } from "react";
import {
  View, Text, Image, Modal, TouchableOpacity, StyleSheet,
  ActivityIndicator, Alert, Dimensions, ScrollView,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useTranslation } from "react-i18next";
import { BASE_URL } from "../api/client";
import {
  restorePhoto,
  adoptRestoredPhoto,
  getRestorePricing,
  getRestoreModes,
  getRestoreProgressMeta,
  DEFAULT_RESTORE_COSTS,
} from "../api/photoRestore";
import _Colors from "../theme/colors";
import { Radius, Spacing } from "../theme/tokens";

const C = _Colors;
const { width: SW, height: SH } = Dimensions.get("window");

function resolveUri(url) {
  if (!url) return null;
  if (url.startsWith("http") || url.startsWith("data:")) return url;
  return `${BASE_URL}/${String(url).replace(/^\//, "")}`;
}

export default function PhotoRestoreSheet({
  visible,
  photo,
  onClose,
  onDone,
}) {
  const { t } = useTranslation();
  const restoreModes = useMemo(() => getRestoreModes(t), [t]);
  const [mode, setMode] = useState("enhance");
  const [costs, setCosts] = useState(DEFAULT_RESTORE_COSTS);
  const [working, setWorking] = useState(false);
  const [adopting, setAdopting] = useState(false);
  const [result, setResult] = useState(null);
  const [showAfter, setShowAfter] = useState(true);
  const [progressPct, setProgressPct] = useState(0);
  const [progressStatus, setProgressStatus] = useState("");
  const [progressStage, setProgressStage] = useState("");
  const [progressIcon, setProgressIcon] = useState("sync-outline");

  const detailMessage = (err) => {
    const d = err?.response?.data?.detail;
    if (!d) return err?.message || t("photoRestore.failed");
    if (typeof d === "string") return d;
    if (d?.message) return d.message;
    return JSON.stringify(d);
  };

  useEffect(() => {
    if (!visible) return;
    setMode("enhance");
    setResult(null);
    setShowAfter(true);
    setWorking(false);
    setAdopting(false);
    setProgressPct(0);
    setProgressStatus("");
    setProgressStage("");
    setProgressIcon("sync-outline");
    getRestorePricing()
      .then((data) => {
        const map = { ...DEFAULT_RESTORE_COSTS };
        (data?.modes || []).forEach((m) => {
          if (m?.mode) map[m.mode] = m.points;
        });
        setCosts(map);
      })
      .catch(() => {});
  }, [visible, photo?.id]);

  if (!photo) return null;

  const originalUri = resolveUri(photo.photo_url || photo.url || photo.image_url);
  const previewUri = result
    ? resolveUri(showAfter ? result.restored_url : result.original_url)
    : originalUri;
  const cost = costs[mode] ?? 100;

  const runRestore = () => {
    const modeLabel = restoreModes.find((m) => m.mode === mode)?.label || mode;
    Alert.alert(
      t("photoRestore.confirmTitle"),
      t("photoRestore.confirmMessage", { label: modeLabel, cost }),
      [
        { text: t("common.cancel"), style: "cancel" },
        {
          text: t("photoRestore.restoreForPoints", { cost }),
          onPress: async () => {
            setWorking(true);
            setProgressPct(0);
            setProgressStage("queueing");
            setProgressIcon("sync-outline");
            setProgressStatus(t("photoRestore.queueing"));
            try {
              const res = await restorePhoto(photo.id, {
                mode,
                onProgress: (job) => {
                  const meta = getRestoreProgressMeta(job, t);
                  setProgressPct(meta.pct);
                  setProgressStatus(meta.label);
                  setProgressStage(meta.stage);
                  setProgressIcon(meta.icon);
                },
              });
              setProgressPct(100);
              setProgressStage("done");
              setProgressIcon("checkmark-circle");
              setProgressStatus(t("photoRestore.done"));
              setResult(res);
              setShowAfter(true);
            } catch (e) {
              const status = e?.response?.status;
              const msg = detailMessage(e);
              setProgressStage("failed");
              setProgressIcon("close-circle");
              if (status === 402) {
                Alert.alert(t("photoRestore.pointsInsufficient"), msg, [
                  { text: t("common.confirm"), style: "cancel" },
                ]);
              } else {
                Alert.alert(t("photoRestore.restoreFailed"), msg);
              }
            } finally {
              setWorking(false);
            }
          },
        },
      ]
    );
  };

  const adopt = (action) => {
    const title = action === "replace"
      ? t("photoRestore.applyToOriginal")
      : t("photoRestore.saveToAlbum");
    const body = action === "replace"
      ? t("photoRestore.applyToOriginalConfirm")
      : t("photoRestore.saveToAlbumConfirm");
    Alert.alert(title, body, [
      { text: t("common.cancel"), style: "cancel" },
      {
        text: t("common.confirm"),
        onPress: async () => {
          setAdopting(true);
          try {
            await adoptRestoredPhoto(photo.id, action);
            Alert.alert(
              t("memorialDetail.uploadComplete"),
              action === "replace"
                ? t("photoRestore.appliedToOriginal")
                : t("photoRestore.savedToAlbum"),
            );
            onDone?.(action);
            onClose?.();
          } catch (e) {
            Alert.alert(t("photoRestore.saveFailed"), detailMessage(e));
          } finally {
            setAdopting(false);
          }
        },
      },
    ]);
  };

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <View style={S.backdrop}>
        <View style={S.sheet}>
          <View style={S.handle} />
          <View style={S.header}>
            <Text style={S.title}>{t("photoRestore.title")}</Text>
            <TouchableOpacity onPress={onClose} hitSlop={12} disabled={working || adopting}>
              <Ionicons name="close" size={22} color={C.ink400} />
            </TouchableOpacity>
          </View>

          <View style={S.previewWrap}>
            {previewUri ? (
              <Image source={{ uri: previewUri }} style={S.preview} resizeMode="contain" />
            ) : (
              <View style={[S.preview, S.previewEmpty]}>
                <Ionicons name="image-outline" size={40} color={C.ink400} />
              </View>
            )}
            {working && (
              <View style={S.busyOverlay}>
                <View style={S.busyIconWrap}>
                  {progressStage === "done" || progressStage === "failed" ? (
                    <Ionicons
                      name={progressIcon}
                      size={34}
                      color={progressStage === "failed" ? "#F97066" : C.gold400}
                    />
                  ) : (
                    <ActivityIndicator size="large" color={C.gold600} />
                  )}
                </View>
                <Ionicons
                  name={progressIcon}
                  size={18}
                  color={progressStage === "failed" ? "#F97066" : C.gold400}
                  style={{ marginBottom: 2 }}
                />
                <Text style={S.busyText}>{progressStatus || t("photoRestore.restoring")}</Text>
                <Text style={S.busyPct}>{t("photoRestore.progressPct", { pct: progressPct })}</Text>
                <View style={S.progressTrack}>
                  <View style={[S.progressFill, { width: `${Math.max(2, progressPct)}%` }]} />
                </View>
                <View style={S.stepRow}>
                  {[
                    { id: "queued", icon: "ellipse-outline", label: t("photoRestore.steps.queued") },
                    { id: "preparing", icon: "scan-outline", label: t("photoRestore.steps.preparing") },
                    { id: "restoring", icon: "sparkles-outline", label: t("photoRestore.steps.restoring") },
                    { id: "saving", icon: "cloud-upload-outline", label: t("photoRestore.steps.saving") },
                  ].map((step) => {
                    const order = ["queued", "preparing", "restoring", "saving", "done"];
                    const active = progressStage === step.id || (progressStage === "queueing" && step.id === "queued");
                    const done =
                      order.indexOf(progressStage) > order.indexOf(step.id) ||
                      progressStage === "done";
                    return (
                      <View
                        key={step.id}
                        style={[
                          S.stepChip,
                          active && S.stepChipOn,
                          done && !active && S.stepChipDone,
                        ]}
                      >
                        <Ionicons
                          name={step.icon}
                          size={11}
                          color={active ? C.gold400 : done ? "rgba(255,255,255,0.75)" : "rgba(255,255,255,0.35)"}
                        />
                        <Text
                          style={[
                            S.stepChipText,
                            active && S.stepChipTextOn,
                            done && !active && S.stepChipTextDone,
                          ]}
                        >
                          {step.label}
                        </Text>
                      </View>
                    );
                  })}
                </View>
              </View>
            )}
            {result && !working && (
              <View style={S.compareBar}>
                <TouchableOpacity
                  style={[S.compareBtn, !showAfter && S.compareOn]}
                  onPress={() => setShowAfter(false)}
                >
                  <Text style={[S.compareText, !showAfter && S.compareTextOn]}>
                    {t("photoRestore.original")}
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[S.compareBtn, showAfter && S.compareOn]}
                  onPress={() => setShowAfter(true)}
                >
                  <Text style={[S.compareText, showAfter && S.compareTextOn]}>
                    {t("photoRestore.restored")}
                  </Text>
                </TouchableOpacity>
              </View>
            )}
          </View>

          {!result ? (
            <>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={S.modes}>
                {restoreModes.map((m) => {
                  const on = mode === m.mode;
                  return (
                    <TouchableOpacity
                      key={m.mode}
                      style={[S.modeCard, on && S.modeOn]}
                      onPress={() => setMode(m.mode)}
                      disabled={working}
                    >
                      <Text style={[S.modeLabel, on && S.modeLabelOn]}>{m.label}</Text>
                      <Text style={S.modeCost}>{costs[m.mode] ?? "?"}P</Text>
                      <Text style={S.modeDesc} numberOfLines={2}>{m.desc}</Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>
              <TouchableOpacity
                style={[S.cta, working && S.ctaDisabled]}
                onPress={runRestore}
                disabled={working}
              >
                <Text style={S.ctaText}>
                  {working
                    ? t("photoRestore.progressPct", { pct: progressPct })
                    : t("photoRestore.restoreForPointsBtn", { cost })}
                </Text>
              </TouchableOpacity>
            </>
          ) : (
            <>
            <TouchableOpacity
              style={[S.cta, adopting && S.ctaDisabled]}
              onPress={() => adopt("replace")}
              disabled={adopting}
            >
              <Text style={S.ctaText}>
                {adopting
                  ? t("photoRestore.saving")
                  : t("photoRestore.applyToOriginal", {
                      cost: result?.points_pending || cost,
                    })}
              </Text>
            </TouchableOpacity>
            <Text style={[S.hint, { marginTop: 8 }]}>
              {t("photoRestore.applyToOriginalConfirm")}
            </Text>
            </>
          )}

          {result?.points_charged > 0 ? (
            <Text style={S.hint}>
              {t("photoRestore.pointsCharged", {
                charged: result.points_charged,
                balance: result.balance_after ?? "—",
              })}
            </Text>
          ) : result?.points_pending > 0 ? (
            <Text style={S.hint}>
              {t("photoRestore.pointsPending", {
                pending: result.points_pending,
              })}
            </Text>
          ) : null}
        </View>
      </View>
    </Modal>
  );
}

const S = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.55)",
    justifyContent: "flex-end",
  },
  sheet: {
    backgroundColor: C.cream50,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    paddingBottom: Spacing.xl,
    maxHeight: SH * 0.92,
  },
  handle: {
    alignSelf: "center",
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: C.mist,
    marginTop: 10,
    marginBottom: 6,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: Spacing.lg,
    paddingVertical: 8,
  },
  title: { fontSize: 17, fontWeight: "700", color: C.navy900 },
  previewWrap: {
    height: SH * 0.38,
    marginHorizontal: Spacing.lg,
    borderRadius: Radius.card || 12,
    overflow: "hidden",
    backgroundColor: "#111",
  },
  preview: { width: "100%", height: "100%" },
  previewEmpty: { justifyContent: "center", alignItems: "center" },
  busyOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(0,0,0,0.62)",
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 20,
    gap: 8,
  },
  busyIconWrap: {
    width: 64,
    height: 64,
    borderRadius: 2,
    backgroundColor: "rgba(199,166,91,0.18)",
    borderWidth: 1.5,
    borderColor: "rgba(199,166,91,0.45)",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 4,
  },
  busyText: { color: "#fff", fontSize: 14, fontWeight: "700", textAlign: "center" },
  busyPct: { color: C.gold400, fontSize: 20, fontWeight: "800", marginTop: 2 },
  progressTrack: {
    width: "86%",
    maxWidth: 280,
    height: 8,
    borderRadius: 2,
    backgroundColor: "rgba(255,255,255,0.16)",
    overflow: "hidden",
    marginTop: 6,
  },
  progressFill: {
    height: "100%",
    borderRadius: 2,
    backgroundColor: C.gold600,
  },
  stepRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "center",
    gap: 6,
    marginTop: 10,
  },
  stepChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 2,
    borderWidth: 1,
    borderColor: "transparent",
  },
  stepChipOn: {
    backgroundColor: "rgba(199,166,91,0.28)",
    borderColor: "rgba(199,166,91,0.5)",
  },
  stepChipDone: {
    backgroundColor: "rgba(255,255,255,0.08)",
  },
  stepChipText: {
    fontSize: 11,
    fontWeight: "600",
    color: "rgba(255,255,255,0.35)",
  },
  stepChipTextOn: { color: C.gold400 },
  stepChipTextDone: { color: "rgba(255,255,255,0.75)" },
  compareBar: {
    position: "absolute",
    bottom: 12,
    alignSelf: "center",
    flexDirection: "row",
    backgroundColor: "rgba(0,0,0,0.55)",
    borderRadius: 2,
    padding: 3,
  },
  compareBtn: { paddingHorizontal: 16, paddingVertical: 7, borderRadius: 2 },
  compareOn: { backgroundColor: C.gold600 },
  compareText: { color: "rgba(255,255,255,0.7)", fontSize: 12, fontWeight: "600" },
  compareTextOn: { color: "#fff" },
  modes: { paddingHorizontal: Spacing.lg, paddingTop: 14, gap: 8 },
  modeCard: {
    width: 120,
    padding: 12,
    borderRadius: 2,
    borderWidth: 1,
    borderColor: C.fog,
    backgroundColor: "#fff",
  },
  modeOn: { borderColor: C.gold600, backgroundColor: C.gold50 },
  modeLabel: { fontSize: 13, fontWeight: "700", color: C.navy900 },
  modeLabelOn: { color: C.gold700 },
  modeCost: { fontSize: 12, fontWeight: "700", color: C.gold600, marginTop: 2 },
  modeDesc: { fontSize: 11, color: C.ink400, marginTop: 4, lineHeight: 15 },
  cta: {
    marginHorizontal: Spacing.lg,
    marginTop: 14,
    backgroundColor: C.gold600,
    borderRadius: Radius.buttonSm || 10,
    minHeight: 48,
    alignItems: "center",
    justifyContent: "center",
  },
  ctaDisabled: { opacity: 0.55 },
  ctaText: { color: "#fff", fontSize: 15, fontWeight: "700" },
  adoptRow: {
    flexDirection: "row",
    gap: 10,
    marginHorizontal: Spacing.lg,
    marginTop: 14,
  },
  adoptGhost: {
    borderWidth: 1,
    borderColor: "rgba(200,160,96,0.45)",
    borderRadius: Radius.buttonSm || 10,
    minHeight: 48,
    paddingHorizontal: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  adoptGhostText: { color: C.gold600, fontSize: 14, fontWeight: "700" },
  hint: {
    textAlign: "center",
    marginTop: 10,
    fontSize: 12,
    color: C.ink400,
  },
});
