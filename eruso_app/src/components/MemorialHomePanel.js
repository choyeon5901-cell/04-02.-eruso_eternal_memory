/**
 * MemorialHomePanel
 *  Monument edition (기본): D/E/F — monument / gallery / cathedral
 *  Funeral edition (별도): yeongjeong / bugo / binso / hansik
 */
import React, { useState } from "react";
import {
  View, Text, TouchableOpacity, Image, StyleSheet,
  Modal, Pressable, Dimensions, StatusBar,
} from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { Ionicons } from "@expo/vector-icons";
import { useTranslation } from "react-i18next";
import { resolveHomeLayout, DEFAULT_HOME_LAYOUT } from "../data/homeLayouts";
import _Colors from "../theme/colors";

const C = _Colors;
const { width: SW, height: SH } = Dimensions.get("window");

function PortraitLightbox({ uri, caption, visible, onClose }) {
  if (!uri) return null;
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <StatusBar barStyle="light-content" backgroundColor="#000" />
      <Pressable style={LB.root} onPress={onClose}>
        <TouchableOpacity style={LB.close} onPress={onClose} hitSlop={12}>
          <Text style={LB.closeTxt}>닫기</Text>
        </TouchableOpacity>
        <Image source={{ uri }} style={LB.img} resizeMode="contain" />
        {caption ? <Text style={LB.cap}>{caption}</Text> : null}
      </Pressable>
    </Modal>
  );
}

export default function MemorialHomePanel({
  memorial,
  name,
  dateStr,
  description,
  portraitUri,
  heroUri,
  homeLayoutId,
  readOnly,
  onChangeLayout,
  onSelectTab,
}) {
  const { t } = useTranslation();
  const layout = resolveHomeLayout(homeLayoutId || memorial?.home_layout || DEFAULT_HOME_LAYOUT);
  const [zoom, setZoom] = useState(false);
  const displayName = (name || t("common.memorial")).replace(/^故\s*/, "");
  const bgUri = heroUri || portraitUri;
  const years = dateStr || null;

  const openZoom = () => { if (portraitUri || bgUri) setZoom(true); };

  const changeBtn = !readOnly && onChangeLayout ? (
    <TouchableOpacity style={S.changeBtn} onPress={onChangeLayout} activeOpacity={0.8}>
      <Text style={S.changeBtnTxt}>{t("homeLayout.changeStyle")}</Text>
    </TouchableOpacity>
  ) : null;

  const services = (
    <View style={S.services}>
      {[
        { id: "book", icon: "chatbubbles-outline", label: t("memorialDetail.tabs.book") },
        { id: "photo", icon: "images-outline", label: t("memorialDetail.tabs.photo") },
        { id: "life", icon: "settings-outline", label: t("memorialDetail.tabs.life") },
      ].map((s) => (
        <TouchableOpacity key={s.id} style={S.svc} onPress={() => onSelectTab?.(s.id)} activeOpacity={0.8}>
          <Ionicons name={s.icon} size={18} color={C.gold600} />
          <Text style={S.svcTxt}>{s.label}</Text>
        </TouchableOpacity>
      ))}
    </View>
  );

  let body = null;

  // ── Monument edition ─────────────────────────────────────────
  if (layout.id === "monument") {
    body = (
      <View style={S.fullBleed}>
        {bgUri ? (
          <Image source={{ uri: bgUri }} style={StyleSheet.absoluteFill} resizeMode="cover" />
        ) : (
          <View style={[StyleSheet.absoluteFill, { backgroundColor: "#0a1018" }]} />
        )}
        <LinearGradient
          colors={["rgba(5,8,15,0.35)", "rgba(5,8,15,0.15)", "rgba(5,8,15,0.7)", "rgba(5,8,15,0.97)"]}
          locations={[0, 0.3, 0.65, 1]}
          style={StyleSheet.absoluteFill}
        />
        <TouchableOpacity style={S.monumentHit} activeOpacity={1} onPress={openZoom}>
          <View style={S.monumentCopy}>
            <View style={S.goldRule} />
            <Text style={S.whisper}>{t("homePresentation.inMemoriam")}</Text>
            <Text style={S.heroName}>{displayName}</Text>
            {years ? <Text style={S.heroYears}>{years}</Text> : null}
            {description ? (
              <Text style={S.heroDesc} numberOfLines={3}>{description}</Text>
            ) : null}
          </View>
        </TouchableOpacity>
        {changeBtn}
        {services}
      </View>
    );
  } else if (layout.id === "gallery") {
    body = (
      <View style={S.galleryRoot}>
        <Text style={S.galleryTitle}>{t("homePresentation.galleryTitle")}</Text>
        <TouchableOpacity style={S.galleryFrame} onPress={openZoom} activeOpacity={0.92}>
          {portraitUri || bgUri ? (
            <Image source={{ uri: portraitUri || bgUri }} style={S.galleryImg} resizeMode="cover" />
          ) : (
            <View style={[S.galleryImg, S.emptyPhoto]}>
              <Ionicons name="flower-outline" size={40} color={C.gold600} />
            </View>
          )}
          <LinearGradient colors={["transparent", "rgba(0,0,0,0.72)"]} style={S.galleryCap}>
            <Text style={S.galleryName}>{displayName}</Text>
            {years ? <Text style={S.galleryYears}>{years}</Text> : null}
          </LinearGradient>
        </TouchableOpacity>
        {changeBtn}
        {services}
      </View>
    );
  } else if (layout.id === "cathedral") {
    body = (
      <View style={S.fullBleed}>
        {bgUri ? (
          <Image source={{ uri: bgUri }} style={StyleSheet.absoluteFill} resizeMode="cover" />
        ) : (
          <View style={[StyleSheet.absoluteFill, { backgroundColor: "#060910" }]} />
        )}
        <LinearGradient
          colors={["rgba(6,9,16,0.5)", "rgba(6,9,16,0.25)", "rgba(6,9,16,0.85)", "#060910"]}
          style={StyleSheet.absoluteFill}
        />
        <TouchableOpacity style={S.cathedralCenter} activeOpacity={1} onPress={openZoom}>
          <View style={S.vertGold} />
          <Text style={S.whisperCenter}>{t("homePresentation.eternal")}</Text>
          <Text style={S.heroNameCenter}>{displayName}</Text>
          {years ? <Text style={[S.heroYears, { textAlign: "center" }]}>{years}</Text> : null}
        </TouchableOpacity>
        {changeBtn}
        {services}
      </View>
    );
  } else if (layout.id === "bugo") {
    body = (
      <View style={S.funeralPad}>
        <Text style={S.bugoBadge}>{t("homeLayout.bugo.badge")}</Text>
        <TouchableOpacity onPress={openZoom} style={S.bugoPhoto}>
          {portraitUri ? (
            <Image source={{ uri: portraitUri }} style={StyleSheet.absoluteFill} resizeMode="cover" />
          ) : (
            <View style={[StyleSheet.absoluteFill, S.emptyPhoto]}>
              <Ionicons name="flower-outline" size={40} color={C.gold600} />
            </View>
          )}
        </TouchableOpacity>
        <Text style={S.funeralName}>故 {displayName}</Text>
        {years ? <Text style={S.funeralDates}>{years}</Text> : null}
        <Text style={S.funeralBody}>{description || t("homeLayout.blessing")}</Text>
        {changeBtn}
        {services}
      </View>
    );
  } else if (layout.id === "binso") {
    body = (
      <View style={[S.funeralPad, { minHeight: 420 }]}>
        <TouchableOpacity onPress={openZoom} style={S.binsoPhoto}>
          {portraitUri ? (
            <Image source={{ uri: portraitUri }} style={StyleSheet.absoluteFill} resizeMode="cover" />
          ) : (
            <View style={[StyleSheet.absoluteFill, S.emptyPhoto]}>
              <Ionicons name="flower-outline" size={40} color={C.gold600} />
            </View>
          )}
        </TouchableOpacity>
        <Text style={S.funeralName}>故 {displayName}</Text>
        <Text style={S.funeralBody}>{t("homeLayout.blessing")}</Text>
        {changeBtn}
        {services}
      </View>
    );
  } else if (layout.id === "hansik") {
    body = (
      <View style={S.hansik}>
        <View style={S.hanji}>
          <View style={S.hansikRow}>
            <Text style={S.vertName}>故{"\n"}{displayName.split("").join("\n")}</Text>
            <TouchableOpacity onPress={openZoom} style={S.hansikPhoto}>
              {portraitUri ? (
                <Image source={{ uri: portraitUri }} style={StyleSheet.absoluteFill} resizeMode="cover" />
              ) : (
                <View style={[StyleSheet.absoluteFill, S.emptyPhoto]}>
                  <Ionicons name="flower-outline" size={36} color={C.gold600} />
                </View>
              )}
            </TouchableOpacity>
            <Text style={S.vertSide}>{t("homeLayout.hansik.side")}</Text>
          </View>
          <Text style={S.hansikBless}>{t("homeLayout.blessing")}</Text>
        </View>
        {changeBtn}
        {services}
      </View>
    );
  } else {
    // yeongjeong
    body = (
      <View style={S.funeralPad}>
        <View style={S.ribbon} />
        <TouchableOpacity onPress={openZoom} style={S.yeongPhoto}>
          {portraitUri ? (
            <Image source={{ uri: portraitUri }} style={StyleSheet.absoluteFill} resizeMode="cover" />
          ) : (
            <View style={[StyleSheet.absoluteFill, S.emptyPhoto]}>
              <Ionicons name="flower-outline" size={40} color={C.gold600} />
            </View>
          )}
        </TouchableOpacity>
        <Text style={S.funeralName}>故 {displayName}</Text>
        {years ? <Text style={S.funeralDates}>{years}</Text> : null}
        <Text style={S.funeralBody}>{t("homeLayout.blessing")}</Text>
        {changeBtn}
        {services}
      </View>
    );
  }

  return (
    <View style={S.root}>
      {body}
      <PortraitLightbox
        uri={portraitUri || bgUri}
        caption={displayName}
        visible={zoom}
        onClose={() => setZoom(false)}
      />
    </View>
  );
}

const LB = StyleSheet.create({
  root: {
    flex: 1, backgroundColor: "rgba(0,0,0,0.94)",
    alignItems: "center", justifyContent: "center", padding: 16,
  },
  close: { position: "absolute", top: 48, right: 24, zIndex: 2 },
  closeTxt: { color: C.gold600, fontSize: 14, letterSpacing: 1 },
  img: { width: SW - 32, height: SH * 0.72 },
  cap: {
    marginTop: 16, color: "rgba(243,238,227,0.85)",
    fontSize: 16, letterSpacing: 3, fontWeight: "600",
  },
});

const S = StyleSheet.create({
  root: { paddingBottom: 8 },
  fullBleed: {
    minHeight: SH * 0.62,
    backgroundColor: "#05080f",
    paddingBottom: 20,
  },
  monumentHit: { flex: 1, minHeight: SH * 0.42, justifyContent: "flex-end" },
  monumentCopy: { paddingHorizontal: 28, paddingBottom: 8 },
  goldRule: {
    width: 48, height: 1, backgroundColor: C.gold600, marginBottom: 16, opacity: 0.85,
  },
  whisper: {
    fontSize: 10, letterSpacing: 4, color: "rgba(212,192,154,0.9)",
    textTransform: "uppercase", marginBottom: 12, fontWeight: "500",
  },
  whisperCenter: {
    fontSize: 10, letterSpacing: 4, color: "rgba(212,192,154,0.9)",
    textTransform: "uppercase", marginBottom: 14, fontWeight: "500", textAlign: "center",
  },
  heroName: {
    fontSize: 40, color: "#f3eee3", fontWeight: "400", letterSpacing: -0.5, marginBottom: 8,
  },
  heroNameCenter: {
    fontSize: 40, color: "#f3eee3", fontWeight: "400", textAlign: "center", marginBottom: 10,
  },
  heroYears: {
    fontSize: 12, letterSpacing: 3, color: "rgba(232,226,214,0.55)",
    marginBottom: 12, fontWeight: "300",
  },
  heroDesc: {
    fontSize: 13, lineHeight: 20, color: "rgba(243,238,227,0.65)", marginBottom: 8,
  },
  cathedralCenter: {
    flex: 1, minHeight: SH * 0.42, alignItems: "center", justifyContent: "center", paddingHorizontal: 28,
  },
  vertGold: {
    width: 1, height: 44, backgroundColor: C.gold600, marginBottom: 22, opacity: 0.7,
  },

  galleryRoot: {
    backgroundColor: "#f3efe6", paddingHorizontal: 20, paddingTop: 12, paddingBottom: 16,
  },
  galleryTitle: {
    fontSize: 30, color: "#151a22", fontWeight: "400", lineHeight: 38, marginBottom: 14,
  },
  galleryFrame: {
    height: SH * 0.42, backgroundColor: "#0c1018", overflow: "hidden",
  },
  galleryImg: { width: "100%", height: "100%" },
  galleryCap: {
    position: "absolute", left: 0, right: 0, bottom: 0,
    paddingHorizontal: 16, paddingBottom: 14, paddingTop: 36,
  },
  galleryName: { color: "#fff", fontSize: 24, fontWeight: "400", marginBottom: 4 },
  galleryYears: { color: "rgba(212,192,154,0.9)", fontSize: 11, letterSpacing: 2 },

  changeBtn: {
    alignSelf: "center", marginTop: 14, paddingVertical: 8, paddingHorizontal: 14,
    borderBottomWidth: 1, borderBottomColor: "rgba(196,163,90,0.55)",
  },
  changeBtnTxt: { color: C.gold600, fontSize: 12, letterSpacing: 1, fontWeight: "600" },
  services: {
    flexDirection: "row", justifyContent: "center", gap: 18, marginTop: 20, paddingHorizontal: 16,
  },
  svc: { alignItems: "center", gap: 6, minWidth: 64 },
  svcTxt: { fontSize: 11, color: "rgba(243,238,227,0.55)" },

  funeralPad: {
    backgroundColor: "#0a0a0a", paddingTop: 28, paddingBottom: 20, alignItems: "center",
  },
  ribbon: {
    width: 36, height: 36, marginBottom: 14, borderWidth: 1, borderColor: C.gold600,
    transform: [{ rotate: "45deg" }], backgroundColor: "#111",
  },
  yeongPhoto: {
    width: SW * 0.62, height: SW * 0.78, marginBottom: 18,
    borderWidth: 1.5, borderColor: "rgba(196,163,90,0.8)", overflow: "hidden",
  },
  bugoBadge: {
    fontSize: 15, letterSpacing: 8, color: C.gold600, fontWeight: "700", marginBottom: 12,
  },
  bugoPhoto: { width: SW, height: SW * 0.95, marginBottom: 16, overflow: "hidden" },
  binsoPhoto: {
    width: SW * 0.58, height: SW * 0.74, marginTop: 12, marginBottom: 16,
    borderWidth: 1.5, borderColor: "rgba(196,163,90,0.85)", overflow: "hidden",
  },
  funeralName: {
    fontSize: 26, fontWeight: "800", color: "#f3eee3", letterSpacing: 4,
    marginBottom: 6, textAlign: "center",
  },
  funeralDates: {
    fontSize: 12, color: "rgba(243,238,227,0.5)", letterSpacing: 2,
    marginBottom: 12, textAlign: "center",
  },
  funeralBody: {
    fontSize: 13, lineHeight: 22, color: "rgba(243,238,227,0.7)",
    textAlign: "center", paddingHorizontal: 28, marginBottom: 8,
  },
  emptyPhoto: { backgroundColor: "#141414", alignItems: "center", justifyContent: "center" },

  hansik: { backgroundColor: "#1a2744", paddingTop: 16, paddingBottom: 12, paddingHorizontal: 14 },
  hanji: { backgroundColor: "#ebe4d4", paddingVertical: 28, paddingHorizontal: 16 },
  hansikRow: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 14 },
  vertName: { fontSize: 18, fontWeight: "800", color: "#1a1510", lineHeight: 26, textAlign: "center" },
  vertSide: { fontSize: 11, color: "rgba(26,21,16,0.45)", letterSpacing: 2, width: 16 },
  hansikPhoto: { width: SW * 0.42, height: SW * 0.55, overflow: "hidden" },
  hansikBless: {
    marginTop: 18, textAlign: "center", fontSize: 13, color: "rgba(26,21,16,0.65)", letterSpacing: 1,
  },
});
