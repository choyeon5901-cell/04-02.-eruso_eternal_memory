/**
 * src/screens/LoginScreen.js
 * 로그인 화면 — Eternal Memory 디자인 시스템 적용
 */
import React, { useState, useRef } from "react";
import {
  View, Text, TextInput, TouchableOpacity,
  StyleSheet, Alert, KeyboardAvoidingView,
  Platform, ScrollView, Animated,
} from "react-native";
import { appLogin } from "../api/auth";
import { notifyAuthChange } from "../store/authStore";
import _Colors from "../theme/colors";
const Colors = _Colors; // CommonJS — StyleSheet 초기화 안전
import { Spacing, Radius, Typography, Preset } from "../theme/tokens";

export default function LoginScreen({ navigation }) {
  const [loginId,  setLoginId]  = useState("");
  const [password, setPassword] = useState("");
  const [loading,  setLoading]  = useState(false);
  const [showPw,   setShowPw]   = useState(false);
  const [idFocus,  setIdFocus]  = useState(false);
  const [pwFocus,  setPwFocus]  = useState(false);

  const logoAnim = useRef(new Animated.Value(0)).current;
  React.useEffect(() => {
    Animated.timing(logoAnim, { toValue:1, duration:1000, useNativeDriver:true }).start();
  }, []);

  const handleLogin = async () => {
    if (!loginId.trim() || !password) {
      Alert.alert("알림", "아이디와 비밀번호를 입력해주세요."); return;
    }
    setLoading(true);
    try {
      await appLogin(loginId.trim(), password);
      notifyAuthChange(true);
    } catch (e) {
      // 상세 에러 진단
      const status = e.response?.status;
      const raw = e.response?.data?.detail;
      const code = e.code || "";
      const msg = Array.isArray(raw)
        ? raw.map(d => d.msg).join("\n")
        : (raw || e.message || "로그인에 실패했습니다.");
      const detail = `[${status || code || "NET"}] ${msg}`;
      console.log("[LOGIN ERROR]", e.message, "status:", status, "code:", code);
      Alert.alert("오류", detail);
    } finally { setLoading(false); }
  };

  return (
    <View style={S.root}>
      {/* 배경 그라디언트 효과 */}
      <View style={S.bgTop} />
      <View style={S.bgGlow} />

      <KeyboardAvoidingView
        style={{ flex:1 }}
        behavior={Platform.OS==="ios"?"padding":"height"}
        keyboardVerticalOffset={0}
      >
        <ScrollView
          contentContainerStyle={S.scroll}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {/* 로고 */}
          <Animated.View style={[S.logoWrap, { opacity: logoAnim, transform:[{translateY: logoAnim.interpolate({inputRange:[0,1],outputRange:[-20,0]})}] }]}>
            <Text style={S.logoIcon}>🕊️</Text>
            <Text style={S.brandTitle}>Eternal Memory</Text>
            <Text style={S.brandSub}>소중한 기억을 영원히</Text>
          </Animated.View>

          {/* 로그인 카드 */}
          <View style={S.card}>
            <Text style={S.cardTitle}>로그인</Text>

            {/* 아이디 */}
            <Text style={S.label}>아이디</Text>
            <TextInput
              style={[S.input, idFocus && S.inputFocus]}
              placeholder="아이디를 입력하세요"
              placeholderTextColor={Colors.textSecondary}
              value={loginId}
              onChangeText={setLoginId}
              autoCapitalize="none"
              autoComplete="username"
              onFocus={()=>setIdFocus(true)}
              onBlur={()=>setIdFocus(false)}
            />

            {/* 비밀번호 */}
            <Text style={[S.label, {marginTop:Spacing.lg}]}>비밀번호</Text>
            <View style={S.pwWrap}>
              <TextInput
                style={[S.input, S.pwInput, pwFocus && S.inputFocus]}
                placeholder="비밀번호를 입력하세요"
                placeholderTextColor={Colors.textSecondary}
                value={password}
                onChangeText={setPassword}
                secureTextEntry={!showPw}
                autoComplete="password"
                onFocus={()=>setPwFocus(true)}
                onBlur={()=>setPwFocus(false)}
              />
              <TouchableOpacity style={S.pwToggle} onPress={()=>setShowPw(p=>!p)}>
                <Text style={{fontSize:18}}>{showPw?"🙈":"👁️"}</Text>
              </TouchableOpacity>
            </View>

            {/* 로그인 버튼 */}
            <TouchableOpacity
              style={[S.primaryBtn, loading && {opacity:0.7}]}
              onPress={handleLogin}
              disabled={loading}
              activeOpacity={0.85}
            >
              <Text style={S.primaryBtnText}>{loading ? "로그인 중..." : "로그인"}</Text>
            </TouchableOpacity>

            {/* 구분선 */}
            <View style={S.divider}>
              <View style={S.dividerLine}/><Text style={S.dividerText}>또는</Text><View style={S.dividerLine}/>
            </View>

            {/* 회원가입 */}
            <TouchableOpacity
              style={S.secondaryBtn}
              onPress={() => navigation.navigate("Register")}
            >
              <Text style={S.secondaryBtnText}>회원가입</Text>
            </TouchableOpacity>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

const S = StyleSheet.create({
  root: { flex:1, backgroundColor: "#F7F5F2" },
  bgTop: {
    position:"absolute", top:0, left:0, right:0, height:"55%",
    backgroundColor: "#FAF8F5",
  },
  bgGlow: {
    position:"absolute", top:"20%", left:"25%", right:"25%", height:200,
    borderRadius:100,
    backgroundColor:"rgba(212,175,55,0.04)",
    transform:[{scaleX:2}],
  },

  scroll: { flexGrow:1, justifyContent:"center", padding:Spacing.xl, paddingTop:60 },

  logoWrap:   { alignItems:"center", marginBottom:Spacing.xxl },
  logoIcon:   { fontSize:56, marginBottom:12 },
  brandTitle: { ...Typography.h1, color:"#C7A65B", letterSpacing:1.5, textAlign:"center" },
  brandSub:   { ...Typography.label, color:"#9CA3AF", marginTop:6, textAlign:"center" },

  card: {
    backgroundColor:"rgba(30,41,59,0.85)",
    borderRadius:Radius.card,
    borderWidth:1,
    borderColor:"rgba(199,166,91,0.35)",
    padding:Spacing.xl,
    ...{shadowColor:"#000",shadowOffset:{width:0,height:8},shadowOpacity:0.4,shadowRadius:20,elevation:12},
  },
  cardTitle: { ...Typography.h2, color:"#C7A65B", marginBottom:Spacing.xl, textAlign:"center" },

  label: { ...Typography.label, color:"#1F2937", marginBottom:Spacing.sm },
  input: {
    ...Preset.input,
    marginBottom:0,
  },
  inputFocus: {
    borderColor:"#C7A65B",
    shadowColor:"#C7A65B",
    shadowOffset:{width:0,height:0},
    shadowOpacity:0.3,
    shadowRadius:6,
    elevation:2,
  },
  pwWrap:   { position:"relative" },
  pwInput:  { paddingRight:50 },
  pwToggle: { position:"absolute", right:14, top:14 },

  primaryBtn: {
    ...Preset.primaryButton,
    marginTop:Spacing.xl,
    shadowColor:"#C7A65B",
    shadowOffset:{width:0,height:4},
    shadowOpacity:0.3,
    shadowRadius:8,
    elevation:4,
  },
  primaryBtnText: { ...Typography.btn, color:"#1F2937" },

  divider:     { flexDirection:"row", alignItems:"center", marginVertical:Spacing.lg, gap:Spacing.md },
  dividerLine: { flex:1, height:1, backgroundColor:"#E5E7EB" },
  dividerText: { ...Typography.caption, color:"#9CA3AF" },

  secondaryBtn:     { ...Preset.secondaryButton },
  secondaryBtnText: { ...Typography.btn, color:"#1F2937" },
});;
