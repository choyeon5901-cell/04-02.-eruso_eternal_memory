/**
 * src/components/MemorialSpace.js
 * 추모공간 메인 컴포넌트
 */
import React, { useState, useEffect, useRef } from "react";
import {
  View, Text, TouchableOpacity, Image,
  StyleSheet, ScrollView, Animated, Dimensions,
} from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import TemplateSelector from "./TemplateSelector";
import TEMPLATES        from "../data/templates";
import { BASE_URL }     from "../api/client";
import { LinearGradient } from "expo-linear-gradient";
import { SvgXml }         from "react-native-svg";
import { useTranslation } from "react-i18next";

const { width: SW, height: SH } = Dimensions.get("window");
const AMBER = "#C7A65B"; // Colors.gold600

/* ── 추모 행위 SVG 아이콘 (Option B 모노크롬, #3b4a6b + gold) ─── */
const CANDLE_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 28 28">
  <rect x="10" y="12" width="8" height="12" rx="2" fill="#3b4a6b"/>
  <rect x="11" y="11" width="6" height="3" rx="1" fill="#5a6e96"/>
  <ellipse cx="14" cy="10" rx="2" ry="3" fill="#f0c060" opacity="0.9"/>
  <ellipse cx="14" cy="8.5" rx="1.2" ry="1.8" fill="#fff8e0" opacity="0.7"/>
  <line x1="14" y1="12" x2="14" y2="11" stroke="#c8a866" stroke-width="1.5"/>
</svg>`;

const INCENSE_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 28 28">
  <rect x="13" y="14" width="2" height="11" rx="1" fill="#3b4a6b"/>
  <path d="M14 14 Q11 10 14 6 Q17 10 14 14" fill="#c8a866" opacity="0.85"/>
  <path d="M14 6 Q12 4 13 2" stroke="#c8a866" stroke-width="1.2" fill="none" opacity="0.5"/>
  <rect x="6" y="22" width="16" height="3" rx="1.5" fill="#3b4a6b" opacity="0.5"/>
</svg>`;

const FLOWER_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 28 28">
  <circle cx="14" cy="14" r="3" fill="#c8a866"/>
  <ellipse cx="14" cy="8" rx="2.5" ry="4" fill="#3b4a6b" opacity="0.8"/>
  <ellipse cx="14" cy="20" rx="2.5" ry="4" fill="#3b4a6b" opacity="0.8"/>
  <ellipse cx="8" cy="14" rx="4" ry="2.5" fill="#3b4a6b" opacity="0.8"/>
  <ellipse cx="20" cy="14" rx="4" ry="2.5" fill="#3b4a6b" opacity="0.8"/>
  <ellipse cx="9.5" cy="9.5" rx="2.5" ry="4" fill="#5a6e96" opacity="0.6" transform="rotate(45 9.5 9.5)"/>
  <ellipse cx="18.5" cy="9.5" rx="2.5" ry="4" fill="#5a6e96" opacity="0.6" transform="rotate(-45 18.5 9.5)"/>
  <ellipse cx="9.5" cy="18.5" rx="2.5" ry="4" fill="#5a6e96" opacity="0.6" transform="rotate(-45 9.5 18.5)"/>
  <ellipse cx="18.5" cy="18.5" rx="2.5" ry="4" fill="#5a6e96" opacity="0.6" transform="rotate(45 18.5 18.5)"/>
</svg>`;

/* ── 촛불 컴포넌트 ───────────────────────────────────────────── */
function RealisticCandle() {
  const flicker = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(flicker, { toValue: 0.7, duration: 120 + Math.random() * 80, useNativeDriver: true }),
        Animated.timing(flicker, { toValue: 1.0, duration: 80  + Math.random() * 60, useNativeDriver: true }),
        Animated.timing(flicker, { toValue: 0.85,duration: 150 + Math.random() * 100,useNativeDriver: true }),
        Animated.timing(flicker, { toValue: 1.0, duration: 100 + Math.random() * 80, useNativeDriver: true }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, []);
  return (
    <View style={{ alignItems: "center" }}>
      <Animated.View style={[S.flame, { opacity: flicker }]} />
      <View style={S.candleBody}>
        <View style={S.candleGlow} />
      </View>
    </View>
  );
}

/* ── 향 컴포넌트 ─────────────────────────────────────────────── */
function RealisticIncense() {
  const smokeAnim = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(smokeAnim, { toValue: 1, duration: 2000, useNativeDriver: true }),
        Animated.timing(smokeAnim, { toValue: 0, duration: 0,    useNativeDriver: true }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, []);
  const smokeY = smokeAnim.interpolate({ inputRange: [0, 1], outputRange: [0, -20] });
  return (
    <View style={{ alignItems: "center" }}>
      <Animated.View style={[S.smoke, { transform: [{ translateY: smokeY }] }]} />
      <View style={S.incenseStick} />
    </View>
  );
}

/* ── 어두운 오버레이 ─────────────────────────────────────────── */
function DarkOverlay() {
  return (
    <>
      <View style={S.overlayTop}    pointerEvents="none" />
      <View style={S.overlayBottom} pointerEvents="none" />
    </>
  );
}

/* ── 메인 추모공간 ───────────────────────────────────────────── */
/**
 * 공양 버튼 스크롤 노출 임계점 (갭 3 구현)
 *
 * MemorialSpace 는 ScrollView 내부에 배치되며, 콘텐츠 순서는:
 *   [배경 이미지 영역(heroBgWrap 없음, root View가 fullscreen)]
 *   → LifeStorySection (이름/날짜/소개: ~160px)
 *   → altarRow 제단 (~80px)
 *   → offerRow  ← 여기가 노출 대상
 *
 * MemorialDetailScreen 의 HeroCard(고정 높이 120px) 아래에서 스크롤이 시작.
 * 실측: SM_F721N(2640px 기기) 기준 MemorialSpace 상단이 HeroCard 바로 아래.
 * LifeStory(~160) + altarRow(~80) = 240px 스크롤 후 offerRow 진입 예상.
 * 여유 40px 빼서 REVEAL_START=200 → REVEAL_END=260 (60px 구간 fade).
 *
 * onLayout 대신 상수 사용 이유:
 *   LifeStorySection 높이는 텍스트 양에 따라 가변. 그러나 짧은 텍스트라도
 *   최소 140px 이상이며 altarRow 고정이므로 200px 임계점이 실기기에서 안전.
 *   기기 폭/높이와 무관(스크롤 Y 절대값 비교이므로 해상도 독립적).
 */
const OFFER_REVEAL_START = 200; // 스크롤 Y가 이 값을 넘으면 fade-in 시작
const OFFER_REVEAL_END   = 260; // 이 값을 넘으면 완전히 표시 (60px 구간)

export default function MemorialSpace({ memorial, onBgUpdated, showBgPicker, scrollY: externalScrollY }) {
  const { t } = useTranslation();
  const name = memorial?.deceased?.name || memorial?.title || t("common.memorial");

  // 고인 사진: deceased.portrait_url → image_url 순으로 확인 (배경 이미지와 분리)
  const rawPortrait = memorial?.deceased?.portrait_url || memorial?.image_url || null;
  const heroUri = rawPortrait
    ? (rawPortrait.startsWith("http") ? rawPortrait : `${BASE_URL}${rawPortrait}`)
    : null;

  // 배경 이미지: bg_image_url 전용 (앨범 사진/고인사진과 무관)
  const rawBg = memorial?.bg_image_url || null;
  const birthDate = memorial?.deceased?.birth_date;
  const deathDate = memorial?.deceased?.death_date;

  const storageKey    = `memorial_template_${memorial?.id}`;
  const customBgKey   = `memorial_custom_bg_${memorial?.id}`;

  const [templateId,     setTemplateId]     = useState(TEMPLATES[0].id);
  const [showTmplPicker, setShowTmplPicker] = useState(false);
  // 외부(Settings 탭)에서 배경 변경 트리거
  React.useEffect(() => {
    if (showBgPicker) setShowTmplPicker(true);
  }, [showBgPicker]);
  // 커스텀 배경 URL (서버 업로드 후 반환된 URL)
  const [customBgUrl,    setCustomBgUrl]    = useState(null);

  const currentTmpl = TEMPLATES.find(t => t.id === templateId) || TEMPLATES[0];

  const [candles,  setCandles]  = useState(1);
  const [incenses, setIncenses] = useState(0);
  const [flowers,  setFlowers]  = useState(0);

  const fadeIn    = useRef(new Animated.Value(0)).current;
  const photoFade = useRef(new Animated.Value(0)).current;

  // ── 공양 버튼 노출 애니메이션 (갭 3) ──────────────────────────
  // 구조상 MemorialSpace(flex:1)는 ScrollView를 꽉 채우므로
  // contentOffset 스크롤 감지 불가 → 진입 딜레이 fade-in 방식으로 구현.
  //
  // 동작:
  //   1) 마운트 시 opacity=0, translateY=20 (숨김)
  //   2) OFFER_DELAY(ms) 후 → opacity=1, translateY=0 (600ms ease-out)
  //   3) externalScrollY prop은 후일 구조 변경 시 활용 예약
  //
  // OFFER_REVEAL_START/END 상수는 스크롤 기반 interpolate 예약용으로 유지.
  const OFFER_DELAY = 900; // ms — 진입 후 약 0.9초 뒤 나타남

  const offerOpacity    = useRef(new Animated.Value(0)).current;
  const offerTranslateY = useRef(new Animated.Value(20)).current;

  useEffect(() => {
    const timer = setTimeout(() => {
      Animated.parallel([
        Animated.timing(offerOpacity, {
          toValue: 1, duration: 600,
          useNativeDriver: true,
        }),
        Animated.timing(offerTranslateY, {
          toValue: 0, duration: 600,
          useNativeDriver: true,
        }),
      ]).start();
    }, OFFER_DELAY);
    return () => clearTimeout(timer);
  // memorial.id 변경(다른 추모관) 시 재실행
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [memorial?.id]);

  useEffect(() => {
    // 저장된 템플릿/커스텀 배경 복원
    AsyncStorage.getItem(storageKey).then(v => { if (v) setTemplateId(v); });
    AsyncStorage.getItem(customBgKey).then(v => { if (v) setCustomBgUrl(v); });
    Animated.timing(fadeIn, { toValue: 1, duration: 2000, useNativeDriver: true }).start();
    setTimeout(() => {
      Animated.timing(photoFade, { toValue: 1, duration: 2500, useNativeDriver: true }).start();
    }, 500);
  }, [memorial?.id]);

  const applyTemplate = (id) => {
    setTemplateId(id);
    AsyncStorage.setItem(storageKey, id);
    if (id !== "__custom__") {
      // 기본 템플릿 선택 시 커스텀 배경 초기화
      setCustomBgUrl(null);
      AsyncStorage.removeItem(customBgKey);
    }
  };

  const handleCustomUploaded = (url) => {
    // 배경 업로드 완료 → bg_image_url 기반으로 교체
    const fullUrl = url.startsWith("http") ? url : `${BASE_URL}${url}`;
    setCustomBgUrl(fullUrl);
    setTemplateId("__custom__");
    AsyncStorage.setItem(storageKey, "__custom__");
    AsyncStorage.setItem(customBgKey, fullUrl);
    // 부모에게 알림 (선택적)
    if (onBgUpdated) onBgUpdated(fullUrl);
  };

  // 실제로 표시할 배경 결정
  // 우선순위: 1) 방금 업로드한 커스텀 2) 서버 bg_image_url 3) 로컬 저장 템플릿
  const serverBg = rawBg ? (rawBg.startsWith("http") ? rawBg : `${BASE_URL}${rawBg}`) : null;
  const bgSource = (templateId === "__custom__" && customBgUrl)
    ? { uri: customBgUrl }
    : serverBg
      ? { uri: serverBg }
      : currentTmpl.image;

  return (
    <View style={S.root}>
      {/* ★ 배경: 커스텀/서버 bg 있으면 Image, 없으면 navy LG 3-stop */}
      {(templateId === "__custom__" && customBgUrl) || serverBg ? (
        <Image source={bgSource} style={S.bg} resizeMode="cover" />
      ) : (
        <LinearGradient
          colors={["#0e1118", "#1a1c22", "#0e1118"]}
          locations={[0, 0.5, 1]}
          style={S.bg}
        />
      )}
      <DarkOverlay />

      <View style={S.scroll}>
        <Animated.View style={{ opacity: fadeIn, alignItems: "center", paddingTop: 16 }}>

          {/* 고인 사진 */}
          {heroUri && (
            <Animated.View style={[S.portraitWrap, { opacity: photoFade }]}>
              <Image source={{ uri: heroUri }} style={S.portrait} resizeMode="cover" />
              <View style={S.portraitFade1} pointerEvents="none" />
              <View style={S.portraitFade2} pointerEvents="none" />
            </Animated.View>
          )}

          {/* 이름 / 날짜 */}
          <View style={S.nameWrap}>
            <Text style={S.name}>{name}</Text>
            {(birthDate || deathDate) && (
              <Text style={S.dates}>
                {birthDate || ""}{birthDate && deathDate ? "  ~  " : ""}{deathDate || ""}
              </Text>
            )}
            {memorial?.description ? (
              <Text style={S.desc} numberOfLines={2}>{memorial.description}</Text>
            ) : null}
          </View>

          {/* 제단 */}
          <View style={S.altarRow}>
            {incenses > 0 && Array.from({ length: Math.min(incenses, 2) }).map((_, i) => (
              <RealisticIncense key={`inc-l-${i}`} />
            ))}
            <View style={S.candleGroup}>
              {Array.from({ length: Math.min(candles, 5) }).map((_, i) => (
                <RealisticCandle key={`c-${i}`} />
              ))}
            </View>
            {incenses > 0 && Array.from({ length: Math.min(incenses, 2) }).map((_, i) => (
              <RealisticIncense key={`inc-r-${i}`} />
            ))}
          </View>

          {/* ★ 추모 행위 버튼 — 스크롤 노출 (갭 3 구현) */}
          {/* opacity=0 + translateY=20 초기 → 스크롤 임계점 통과 시 fade-in+slide-up */}
          <Animated.View
            style={[
              S.offerRow,
              {
                opacity:   offerOpacity,
                transform: [{ translateY: offerTranslateY }],
              },
            ]}
          >
            <TouchableOpacity style={S.offerBtn} onPress={() => setCandles(c => Math.min(c+1,5))}>
              <View style={S.offerIconWrap}>
                <SvgXml xml={CANDLE_SVG} width={28} height={28} />
              </View>
              <Text style={S.offerLabel}>
                {t("memorialDetail.offerCandle")}{candles > 0 ? ` (${candles})` : ""}
              </Text>
            </TouchableOpacity>
            <TouchableOpacity style={S.offerBtn} onPress={() => setIncenses(i => Math.min(i+1,4))}>
              <View style={S.offerIconWrap}>
                <SvgXml xml={INCENSE_SVG} width={28} height={28} />
              </View>
              <Text style={S.offerLabel}>
                {t("memorialDetail.offerIncense")}{incenses > 0 ? ` (${incenses})` : ""}
              </Text>
            </TouchableOpacity>
            <TouchableOpacity style={S.offerBtn} onPress={() => setFlowers(f => Math.min(f+1,3))}>
              <View style={S.offerIconWrap}>
                <SvgXml xml={FLOWER_SVG} width={28} height={28} />
              </View>
              <Text style={S.offerLabel}>
                {t("memorialDetail.offerFlower")}{flowers > 0 ? ` (${flowers})` : ""}
              </Text>
            </TouchableOpacity>
          </Animated.View>

          {/* 배경 변경 트리거 제거됨 — Settings 탭으로 이동 (showBgPicker prop) */}

          <View style={{ height: 40 }} />
        </Animated.View>
      </View>

      <TemplateSelector
        visible={showTmplPicker}
        currentId={templateId}
        currentCustomUri={customBgUrl}
        roomId={memorial?.id}
        onSelect={applyTemplate}
        onClose={() => setShowTmplPicker(false)}
        onCustomUploaded={handleCustomUploaded}
      />
    </View>
  );
}

/* ── 스타일 ──────────────────────────────────────────────────── */
const S = StyleSheet.create({
  root: { flex: 1, backgroundColor: "#080c18" },
  bg: { ...StyleSheet.absoluteFillObject },
  overlayTop: {
    position: "absolute", top: 0, left: 0, right: 0,
    height: "40%", backgroundColor: "rgba(8,12,24,0.35)",
  },
  overlayBottom: {
    position: "absolute", bottom: 0, left: 0, right: 0,
    height: "55%", backgroundColor: "rgba(4,8,18,0.72)",
  },
  scroll: { alignItems: "center", paddingTop: 16, paddingBottom: 32 },

  portraitWrap: { width: SW * 0.55, height: SW * 0.72, overflow: "hidden", position: "relative" },
  portrait:     { width: "100%", height: "100%" },
  portraitFade1: { position:"absolute", bottom:0, left:0, right:0, height:"40%", backgroundColor:"rgba(4,8,18,0.5)" },
  portraitFade2: { position:"absolute", bottom:0, left:0, right:0, height:"20%", backgroundColor:"rgba(4,8,18,0.85)" },

  nameWrap: { alignItems: "center", marginTop: 16, paddingHorizontal: 24 },
  name:     { fontSize: 26, fontWeight: "800", color: "#f0e6d0", letterSpacing: 1, textShadowColor:"rgba(0,0,0,0.8)", textShadowOffset:{width:0,height:2}, textShadowRadius:6 },
  dates:    { fontSize: 13, color: "rgba(200,160,96,0.8)", marginTop: 6, letterSpacing: 0.5 },
  desc:     { fontSize: 13, color: "rgba(220,210,190,0.65)", marginTop: 8, textAlign: "center", lineHeight: 18 },

  altarRow:    { flexDirection:"row", alignItems:"flex-end", justifyContent:"center", marginTop:24, gap:12 },
  candleGroup: { flexDirection:"row", gap:8, alignItems:"flex-end" },

  flame:       { width:10, height:18, borderRadius:2, backgroundColor:"#ffaa00", shadowColor:"#ff8800", shadowOffset:{width:0,height:0}, shadowOpacity:0.9, shadowRadius:8 },
  candleBody:  { width:14, height:50, backgroundColor:"#f8e8c0", borderRadius:2, alignItems:"center", justifyContent:"flex-start", paddingTop:4 },
  candleGlow:  { width:10, height:10, borderRadius:2, backgroundColor:"rgba(255,220,100,0.4)" },
  smoke:       { width:3, height:30, backgroundColor:"rgba(200,180,150,0.5)", borderRadius:2, marginBottom:2 },
  incenseStick:{ width:2, height:60, backgroundColor:"#8b5e3c", borderRadius:1 },

  offerRow: { flexDirection:"row", gap:16, marginTop:24 },
  offerBtn: { alignItems:"center", padding:10, borderRadius:2, backgroundColor:"rgba(200,160,96,0.1)", borderWidth:1, borderColor:"rgba(200,160,96,0.2)", minWidth:72 },
  offerIconWrap: { width:50, height:50, borderRadius:2, backgroundColor:"rgba(247,243,236,0.18)", alignItems:"center", justifyContent:"center", marginBottom:4 },  // ★ 원형
  offerIconSvg: { fontSize:24 },
  offerIcon: { fontSize:22 },
  offerLabel:{ fontSize:11, color:AMBER, marginTop:4, fontWeight:"600" },

  tmplBtn: { marginTop:20, paddingHorizontal:24, paddingVertical:10, borderRadius:2, borderWidth:1, borderColor:"rgba(200,160,96,0.4)", backgroundColor:"rgba(200,160,96,0.08)" },
  tmplBtnHint: { marginTop:20, paddingHorizontal:16, paddingVertical:6, borderRadius:2, borderWidth:1, borderColor:"rgba(200,160,96,0.18)", backgroundColor:"rgba(0,0,0,0.12)" },  // ★ 옵션C
  tmplBtnHintText: { fontSize:10, color:"rgba(200,160,96,0.45)", fontWeight:"500", letterSpacing:0.5 },  // ★ 희미하게
  tmplBtnText: { fontSize:13, color:AMBER, fontWeight:"700" },
});
