/**
 * src/screens/CreateMemorialScreen.js
 * 새 추모관 만들기
 */
import React, { useState } from "react";
import {
  View, Text, TextInput, TouchableOpacity, StyleSheet,
  ScrollView, Alert, KeyboardAvoidingView, Platform, Image,
} from "react-native";
import { createMemorial } from "../api/memorial";
import { notifyMemorialChange } from "../store/memorialStore";
import _Colors from "../theme/colors";
const Colors = _Colors; // CommonJS — StyleSheet 초기화 안전
import { Spacing, Typography, Preset, Radius } from "../theme/tokens";
import OrnamentCard from "../components/OrnamentCard";

const RELATIONS = ["부친", "모친", "배우자", "조부", "조모", "자녀", "형제", "기타"];

export default function CreateMemorialScreen({ navigation }) {
  const [step,    setStep]    = useState(0); // 0=고인정보 1=추가정보
  const [loading, setLoading] = useState(false);

  // 필수
  const [deceasedName,  setDeceasedName]  = useState("");
  const [relation,      setRelation]      = useState("");

  // 선택
  const [birthDate,     setBirthDate]     = useState("");
  const [deathDate,     setDeathDate]     = useState("");
  const [roomDesc,      setRoomDesc]      = useState("");
  const [biography,     setBiography]     = useState("");

  const validate0 = () => {
    if (!deceasedName.trim()) { Alert.alert("알림", "고인 성함을 입력해주세요."); return false; }
    return true;
  };

  const handleCreate = async () => {
    setLoading(true);
    try {
      const result = await createMemorial({
        deceased_name:       deceasedName.trim(),
        deceased_birth_date: birthDate.trim()  || undefined,
        deceased_death_date: deathDate.trim()  || undefined,
        deceased_relation:   relation          || undefined,
        room_description:    roomDesc.trim()   || undefined,
      });
      Alert.alert(
        "🕊️ 추모관 생성 완료",
        `${deceasedName}님의 추모관이 만들어졌습니다.`,
        [{
          text: "추모관으로 이동",
          onPress: () => {
            notifyMemorialChange();
            navigation.navigate("MainTabs", { screen: "Home" });
            // HomeScreen에서 focus 시 자동 새로고침
          },
        }]
      );
    } catch (e) {
      const status = e.response?.status;
      const detail = e.response?.data?.detail;
      const msg = Array.isArray(detail)
        ? detail.map(d => d.msg).join("\n")
        : (typeof detail === "string" ? detail : null);
      const netErr = !e.response ? "서버에 연결할 수 없습니다.\n\n서버가 실행 중인지 확인해주세요." : null;
      Alert.alert(
        "생성 실패",
        netErr || msg || ("오류 " + (status || "") + "\n" + (e.message || "알 수 없는 오류"))
      );
      console.error("createMemorial error:", e.message, status, detail);
    } finally { setLoading(false); }
  };

  return (
    <KeyboardAvoidingView style={S.root} behavior={Platform.OS==="ios"?"padding":undefined}>
      <View style={S.bgTop}/>

      {/* 헤더 */}
      <View style={S.header}>
        <TouchableOpacity onPress={() => step===0 ? navigation.goBack() : setStep(0)}>
          <Text style={S.back}>← {step===0?"취소":"이전"}</Text>
        </TouchableOpacity>
        <Text style={S.title}>추모관 만들기</Text>
        <Text style={S.stepBadge}>{step+1}/2</Text>
      </View>

      <ScrollView contentContainerStyle={S.content} keyboardShouldPersistTaps="handled">

        {/* 스텝 바 */}
        <View style={S.stepBar}>
          {[0,1].map(i=>(
            <View key={i} style={[S.stepSegment, i<=step&&S.stepSegmentActive]}/>
          ))}
        </View>

        {step===0 ? (
          // ── 스텝 0: 고인 정보 ─────────────────────────
          <OrnamentCard style={S.card}>
            <Text style={S.cardTitle}>고인 정보</Text>
            <Text style={S.cardSub}>소중한 분을 기억하기 위한 정보를 입력해주세요</Text>

            <Text style={S.label}>성함 *</Text>
            <TextInput style={S.input} value={deceasedName} onChangeText={setDeceasedName}
              placeholder="홍길동" placeholderTextColor={Colors.textSecondary} />

            <Text style={S.label}>나와의 관계</Text>
            <View style={S.chipRow}>
              {RELATIONS.map(r=>(
                <TouchableOpacity key={r} style={[S.chip, relation===r&&S.chipActive]}
                  onPress={()=>setRelation(relation===r?"":r)}>
                  <Text style={[S.chipText, relation===r&&S.chipTextActive]}>{r}</Text>
                </TouchableOpacity>
              ))}
            </View>

            <Text style={S.label}>생년월일</Text>
            <TextInput style={S.input} value={birthDate} onChangeText={setBirthDate}
              placeholder="1945-03-15" placeholderTextColor={Colors.textSecondary}
              keyboardType="numeric" />

            <Text style={S.label}>기일(별세일)</Text>
            <TextInput style={S.input} value={deathDate} onChangeText={setDeathDate}
              placeholder="2024-11-20" placeholderTextColor={Colors.textSecondary}
              keyboardType="numeric" />

            <TouchableOpacity style={S.nextBtn} onPress={()=>{ if(validate0()) setStep(1); }}>
              <Text style={S.nextBtnText}>다음 →</Text>
            </TouchableOpacity>
          </OrnamentCard>

        ) : (
          // ── 스텝 1: 추가 정보 ─────────────────────────
          <OrnamentCard style={S.card}>
            <Text style={S.cardTitle}>추모관 정보</Text>
            <Text style={S.cardSub}>추모관을 꾸밀 추가 정보 (선택사항)</Text>

            <Text style={S.label}>봉안 위치 / 소개</Text>
            <TextInput style={S.input} value={roomDesc} onChangeText={setRoomDesc}
              placeholder="2관 3층 B-301호" placeholderTextColor={Colors.textSecondary} />

            <Text style={S.label}>고인 소개</Text>
            <TextInput
              style={[S.input, S.textarea]}
              value={biography} onChangeText={setBiography}
              placeholder={"고인의 삶, 좋아하셨던 것들,\n남기고 싶은 이야기를 적어주세요..."}
              placeholderTextColor={Colors.textSecondary}
              multiline numberOfLines={4}
              textAlignVertical="top"
            />

            <View style={S.infoBox}>
              <Text style={S.infoBoxText}>
                💡 추모관 생성 후 배경 이미지와 사진을 추가할 수 있습니다.
              </Text>
            </View>

            <TouchableOpacity
              style={[S.createBtn, loading&&{opacity:0.7}]}
              onPress={handleCreate} disabled={loading}
            >
              <Text style={S.createBtnText}>
                {loading ? "생성 중..." : "🕊️ 추모관 만들기"}
              </Text>
            </TouchableOpacity>
          </OrnamentCard>
        )}

        <View style={{height:60}}/>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const S = StyleSheet.create({
  root:   { flex:1, backgroundColor:"#FAF8F5" },
  bgTop:  { position:"absolute", top:0, left:0, right:0, height:"35%", backgroundColor:"#F7F5F2" },

  header: {
    flexDirection:"row", alignItems:"center", justifyContent:"space-between",
    paddingHorizontal:Spacing.xl,
    paddingTop:Platform.OS==="ios"?54:44,
    paddingBottom:Spacing.lg,
  },
  back:      { ...Typography.label, color:"#C7A65B", fontWeight:"700" },
  title:     { ...Typography.h3, color:"#1F2937" },
  stepBadge: { ...Typography.label, color:"#9CA3AF" },

  stepBar: { flexDirection:"row", gap:6, marginHorizontal:Spacing.xl, marginBottom:Spacing.xl },
  stepSegment: {
    flex:1, height:3, borderRadius:2,
    backgroundColor:"rgba(140,112,64,0.2)",
  },
  stepSegmentActive: { backgroundColor:"#C7A65B" },

  content: { padding:Spacing.xl, paddingTop:0 },
  card:    { marginBottom:0 },

  cardTitle: { ...Typography.h3, color:"#C7A65B", marginBottom:6 },
  cardSub:   { ...Typography.label, color:"#9CA3AF", marginBottom:Spacing.xl, lineHeight:20 },

  label: { ...Typography.label, color:"#C7A65B", marginBottom:Spacing.sm, marginTop:Spacing.lg },
  input: { ...Preset.input },
  textarea: { height:100, paddingTop:12 },

  chipRow: { flexDirection:"row", flexWrap:"wrap", gap:8, marginBottom:4 },
  chip: {
    paddingHorizontal:14, paddingVertical:7,
    borderRadius:20, borderWidth:1, borderColor:"rgba(199,166,91,0.18)",
    backgroundColor:"rgba(140,112,64,0.08)",
  },
  chipActive:     { backgroundColor:"#C7A65B", borderColor:"#C7A65B" },
  chipText:       { ...Typography.label, color:"#9CA3AF" },
  chipTextActive: { color:"#1F2937", fontWeight:"700" },

  nextBtn: {
    ...Preset.primaryButton,
    marginTop:Spacing.xl,
  },
  nextBtnText: { ...Typography.btn, color:"#1F2937" },

  infoBox: {
    backgroundColor:"rgba(200,160,96,0.08)",
    borderRadius:Radius.sm, borderWidth:1, borderColor:"#E5E7EB",
    padding:Spacing.md, marginTop:Spacing.lg,
  },
  infoBoxText: { ...Typography.label, color:"#9CA3AF", lineHeight:20 },

  createBtn: {
    ...Preset.primaryButton,
    marginTop:Spacing.xl,
    shadowColor:"#C7A65B", shadowOffset:{width:0,height:4}, shadowOpacity:0.3, shadowRadius:8, elevation:4,
  },
  createBtnText: { ...Typography.btn, color:"#1F2937" },
});;
