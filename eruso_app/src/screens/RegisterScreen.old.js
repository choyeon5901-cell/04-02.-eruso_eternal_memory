/**
 * src/screens/RegisterScreen.js
 * 회원가입 — Eternal Memory 디자인 시스템 적용
 */
import React, { useState } from "react";
import {
  View, Text, TextInput, TouchableOpacity,
  StyleSheet, Alert, ScrollView, KeyboardAvoidingView, Platform,
} from "react-native";
import { appRegister } from "../api/auth";
import _Colors from "../theme/colors";
const Colors = _Colors; // CommonJS — StyleSheet 초기화 안전
import { Spacing, Radius, Typography, Preset } from "../theme/tokens";

const STEPS = ["계정 정보", "고인 정보"];

export default function RegisterScreen({ navigation }) {
  const [step,    setStep]    = useState(0);
  const [loading, setLoading] = useState(false);

  const [loginId,  setLoginId]  = useState("");
  const [password, setPassword] = useState("");
  const [name,     setName]     = useState("");
  const [email,    setEmail]    = useState("");
  const [phone,    setPhone]    = useState("");

  const [deceasedName,     setDeceasedName]     = useState("");
  const [deceasedBirth,    setDeceasedBirth]    = useState("");
  const [deceasedDeath,    setDeceasedDeath]    = useState("");
  const [deceasedRelation, setDeceasedRelation] = useState("");
  const [roomDesc,         setRoomDesc]         = useState("");

  const validate0 = () => {
    if (!loginId.trim())    { Alert.alert("알림", "아이디를 입력해주세요."); return false; }
    if (loginId.length < 4) { Alert.alert("알림", "아이디는 4자 이상이어야 합니다."); return false; }
    if (!password)          { Alert.alert("알림", "비밀번호를 입력해주세요."); return false; }
    if (password.length < 6){ Alert.alert("알림", "비밀번호는 6자 이상이어야 합니다."); return false; }
    if (!name.trim())       { Alert.alert("알림", "이름을 입력해주세요."); return false; }
    if (!email.trim())      { Alert.alert("알림", "이메일을 입력해주세요."); return false; }
    return true;
  };

  const handleRegister = async () => {
    if (!deceasedName.trim()) { Alert.alert("알림", "고인 성함을 입력해주세요."); return; }
    setLoading(true);
    try {
      await appRegister({
        login_id:            loginId.trim(),
        password,
        name:                name.trim(),
        email:               email.trim(),
        phone:               phone.trim() || undefined,
        deceased_name:       deceasedName.trim(),
        deceased_birth_date: deceasedBirth.trim() || undefined,
        deceased_death_date: deceasedDeath.trim() || undefined,
        deceased_relation:   deceasedRelation.trim() || undefined,
        room_description:    roomDesc.trim() || undefined,
      });
      Alert.alert("가입 완료! 🕊️", `${deceasedName}님의 추모관이 생성되었습니다.\n${name}님, 환영합니다.`,
        [{ text: "로그인하기", onPress: () => navigation.reset({ index:0, routes:[{name:"Login"}] }) }]
      );
    } catch (e) {
      const msg = e.response?.data?.detail || "가입에 실패했습니다.";
      Alert.alert("가입 실패", typeof msg==="string"?msg:JSON.stringify(msg));
    } finally { setLoading(false); }
  };

  const FIELDS_0 = [
    { label:"아이디 *",    value:loginId,  set:setLoginId,  placeholder:"4자 이상", auto:"none" },
    { label:"비밀번호 *",  value:password, set:setPassword, placeholder:"6자 이상", secure:true },
    { label:"이름 *",      value:name,     set:setName,     placeholder:"홍길동" },
    { label:"이메일 *",    value:email,    set:setEmail,    placeholder:"example@email.com", keyboard:"email-address", auto:"none" },
    { label:"휴대폰",      value:phone,    set:setPhone,    placeholder:"010-0000-0000", keyboard:"phone-pad" },
  ];
  const FIELDS_1 = [
    { label:"고인 성함 *", value:deceasedName,     set:setDeceasedName,     placeholder:"김부친" },
    { label:"생년월일",    value:deceasedBirth,    set:setDeceasedBirth,    placeholder:"1945-03-15" },
    { label:"기일(별세일)",value:deceasedDeath,    set:setDeceasedDeath,    placeholder:"2024-11-20" },
    { label:"나와의 관계", value:deceasedRelation, set:setDeceasedRelation, placeholder:"부친, 모친, 배우자..." },
    { label:"봉안 위치",   value:roomDesc,         set:setRoomDesc,         placeholder:"2관 3층 B-301호" },
  ];

  return (
    <KeyboardAvoidingView style={S.root} behavior={Platform.OS==="ios"?"padding":undefined}>
      <View style={S.bgTop}/>
      <ScrollView contentContainerStyle={S.inner} keyboardShouldPersistTaps="handled">

        {/* 헤더 */}
        <View style={S.header}>
          <TouchableOpacity onPress={()=>step===0?navigation.goBack():setStep(0)}>
            <Text style={S.back}>← 이전</Text>
          </TouchableOpacity>
          <Text style={S.title}>회원가입</Text>
          <Text style={S.stepText}>{step+1} / {STEPS.length}</Text>
        </View>

        {/* 스텝 인디케이터 */}
        <View style={S.stepRow}>
          {STEPS.map((s,i)=>(
            <View key={i} style={[S.stepDot, i<=step&&S.stepDotActive]}>
              <Text style={[S.stepDotText, i<=step&&S.stepDotTextActive]}>{i+1}</Text>
            </View>
          ))}
        </View>
        <Text style={S.stepLabel}>{STEPS[step]}</Text>

        {/* 폼 카드 */}
        <View style={S.card}>
          {step===0?(
            <>
              {FIELDS_0.map(f=>(
                <View key={f.label} style={{marginBottom:Spacing.md}}>
                  <Text style={S.label}>{f.label}</Text>
                  <TextInput style={S.input} placeholder={f.placeholder}
                    placeholderTextColor={Colors.textSecondary} value={f.value}
                    onChangeText={f.set} secureTextEntry={!!f.secure}
                    autoCapitalize={f.auto||"words"} keyboardType={f.keyboard||"default"}
                  />
                </View>
              ))}
              <TouchableOpacity style={S.primaryBtn} onPress={()=>{ if(validate0()) setStep(1); }}>
                <Text style={S.primaryBtnText}>다음 →</Text>
              </TouchableOpacity>
            </>
          ):(
            <>
              <Text style={S.hint}>고인의 정보를 입력하면 추모관이 자동으로 생성됩니다</Text>
              {FIELDS_1.map(f=>(
                <View key={f.label} style={{marginBottom:Spacing.md}}>
                  <Text style={S.label}>{f.label}</Text>
                  <TextInput style={S.input} placeholder={f.placeholder}
                    placeholderTextColor={Colors.textSecondary} value={f.value}
                    onChangeText={f.set} autoCapitalize="none"
                  />
                </View>
              ))}
              <TouchableOpacity style={[S.primaryBtn, loading&&{opacity:0.7}]} onPress={handleRegister} disabled={loading}>
                <Text style={S.primaryBtnText}>{loading?"생성 중...":"🕊️ 추모관 만들기"}</Text>
              </TouchableOpacity>
            </>
          )}
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const S = StyleSheet.create({
  root:  { flex:1, backgroundColor:"#F7F5F2" },
  bgTop: { position:"absolute", top:0, left:0, right:0, height:"40%", backgroundColor:"#FAF8F5" },
  inner: { flexGrow:1, padding:Spacing.xl, paddingTop:50 },

  header: { flexDirection:"row", justifyContent:"space-between", alignItems:"center", marginBottom:Spacing.xl },
  back:   { ...Typography.label, color:"#C7A65B", fontWeight:"700" },
  title:  { ...Typography.h2, color:"#C7A65B" },
  stepText:{ ...Typography.caption, color:"#9CA3AF" },

  stepRow: { flexDirection:"row", gap:12, justifyContent:"center", marginBottom:Spacing.sm },
  stepDot: { width:30, height:30, borderRadius:15, backgroundColor:"rgba(140,120,83,0.2)", justifyContent:"center", alignItems:"center", borderWidth:1, borderColor:"rgba(199,166,91,0.35)" },
  stepDotActive: { backgroundColor:"#C7A65B", borderColor:"#C7A65B" },
  stepDotText: { ...Typography.caption, color:"#9CA3AF", fontWeight:"700" },
  stepDotTextActive: { color:"#1F2937" },
  stepLabel: { ...Typography.label, color:"#9CA3AF", textAlign:"center", marginBottom:Spacing.xl },

  card: {
    backgroundColor:"rgba(30,41,59,0.85)",
    borderRadius:Radius.card,
    borderWidth:1, borderColor:"rgba(199,166,91,0.35)",
    padding:Spacing.xl,
    shadowColor:"#000", shadowOffset:{width:0,height:8}, shadowOpacity:0.4, shadowRadius:20, elevation:12,
  },
  hint:  { ...Typography.caption, color:"#9CA3AF", marginBottom:Spacing.lg, lineHeight:20 },
  label: { ...Typography.label, color:"#C7A65B", marginBottom:Spacing.sm },
  input: { ...Preset.input },

  primaryBtn:     { ...Preset.primaryButton, marginTop:Spacing.lg },
  primaryBtnText: { ...Typography.btn, color:"#1F2937" },
});;
