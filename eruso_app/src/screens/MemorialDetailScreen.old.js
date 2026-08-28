/**
 * src/screens/MemorialDetailScreen.js
 * 추모관 상세
 *  - 기본 탭: 추모공간 (향불/촛불 애니메이션)
 *  - 사이드 메뉴 (☰): 앨범 / 방명록 / 정보 / 공유
 */
import React, {
  useState, useEffect, useCallback, useMemo, useRef,
} from "react";
import {
  View, Text, TouchableOpacity, StyleSheet, Image,
  Modal, ScrollView, StatusBar, Platform, Animated,
  RefreshControl, Alert, Share, useWindowDimensions,
} from "react-native";
import * as ImagePicker from "expo-image-picker";
import { BASE_URL } from "../api/client";
import { getMemorialPhotos, uploadPhoto, deletePhoto } from "../api/memorial";
import MemorialSpaceComp from "../components/MemorialSpace";

/* ─────────────────────────────────────────────────────────────────
   레이아웃
───────────────────────────────────────────────────────────────── */
const COLS = 3;
const GAP  = 4;

const PATTERNS = [
  { w:2,h:2 },{ w:1,h:1 },{ w:1,h:1 },
  { w:1,h:1 },{ w:1,h:2 },{ w:2,h:1 },
  { w:1,h:1 },{ w:2,h:1 },{ w:1,h:1 },
  { w:1,h:1 },{ w:1,h:1 },{ w:2,h:2 },
  { w:2,h:1 },{ w:1,h:1 },{ w:1,h:2 },
];
const getSpan = (i) => PATTERNS[i % PATTERNS.length];

function buildLayout(photos, SW) {
  const CELL = (SW - GAP * (COLS + 1)) / COLS;
  const grid = []; const cells = [];
  const occupy = (r,c,w,h) => {
    for (let rr=r; rr<r+h; rr++) {
      if (!grid[rr]) grid[rr]=new Array(COLS).fill(false);
      for (let cc=c; cc<c+w; cc++) if (cc>=COLS||grid[rr][cc]) return false;
    } return true;
  };
  const mark = (r,c,w,h) => {
    for (let rr=r; rr<r+h; rr++) {
      if (!grid[rr]) grid[rr]=new Array(COLS).fill(false);
      for (let cc=c; cc<c+w; cc++) grid[rr][cc]=true;
    }
  };
  photos.forEach((photo,idx) => {
    let {w,h}=getSpan(idx); let placed=false;
    for (let row=0;!placed&&row<999;row++) for (let col=0;!placed&&col<COLS;col++) {
      let cw=w,ch=h;
      while (cw>0&&!placed) {
        if (col+cw<=COLS&&occupy(row,col,cw,ch)) {
          mark(row,col,cw,ch); cells.push({photo,row,col,w:cw,h:ch}); placed=true;
        } else { cw--; if (cw===0&&ch>1){cw=w;ch--;} }
      }
    }
  });
  const maxRow = cells.reduce((m,c)=>Math.max(m,c.row+c.h),0);
  return { cells, totalH: maxRow*(CELL+GAP)+GAP, CELL };
}

function photoUri(p) {
  const u = p?.url || p?.file_path;
  if (!u) return null;
  return u.startsWith("http") ? u : `${BASE_URL}${u}`;
}

/* ─────────────────────────────────────────────────────────────────
   SpringCell
───────────────────────────────────────────────────────────────── */
function SpringCell({ photo, w, h, left, top, CELL, onPress, onLongPress }) {
  const scale = useRef(new Animated.Value(1)).current;
  const pressIn  = () => Animated.spring(scale,{ toValue:0.94, useNativeDriver:true, tension:300, friction:10 }).start();
  const pressOut = () => Animated.spring(scale,{ toValue:1,    useNativeDriver:true, tension:40,  friction:3  }).start();
  const uri   = photoUri(photo);
  const cellW = w*CELL+(w-1)*GAP;
  const cellH = h*CELL+(h-1)*GAP;
  return (
    <Animated.View style={[S.collageCell,{ width:cellW,height:cellH,left,top,transform:[{scale}] }]}>
      <TouchableOpacity activeOpacity={1} onPress={onPress} onLongPress={onLongPress}
        onPressIn={pressIn} onPressOut={pressOut} delayLongPress={600} style={{flex:1}}>
        {uri
          ? <Image source={{uri}} style={S.collageImg} resizeMode="cover" />
          : <View style={S.collagePlaceholder}><Text style={{fontSize:28}}>🖼️</Text></View>
        }
        <View style={S.badge}><Text style={S.badgeText}>{photo.sort_order}</Text></View>
      </TouchableOpacity>
    </Animated.View>
  );
}


/* ─────────────────────────────────────────────────────────────────
   메인 화면
───────────────────────────────────────────────────────────────── */
export default function MemorialDetailScreen({ route, navigation }) {
  const { memorial, readOnly = false } = route.params;
  const deceased = memorial.deceased;
  const { width: SW, height: SH } = useWindowDimensions();

  const [photos,     setPhotos]     = useState([]);
  const [uploading,  setUploading]  = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [tab,        setTab]        = useState("memorial"); // memorial | album | guestbook
  const [viewerIdx,  setViewerIdx]  = useState(null);
  const [sideOpen,   setSideOpen]   = useState(false);

  const sideAnim = useRef(new Animated.Value(-280)).current;

  const openSide  = () => { setSideOpen(true);  Animated.spring(sideAnim,{toValue:0,   useNativeDriver:true,tension:80,friction:12}).start(); };
  const closeSide = () => { Animated.spring(sideAnim,{toValue:-280,useNativeDriver:true,tension:80,friction:12}).start(()=>setSideOpen(false)); };

  const loadPhotos = useCallback(async () => {
    try { const d = await getMemorialPhotos(memorial.id); setPhotos(Array.isArray(d)?d:[]); }
    catch { setPhotos([]); }
  }, [memorial.id]);

  useEffect(() => { loadPhotos(); }, [loadPhotos]);

  const onRefresh = async () => { setRefreshing(true); await loadPhotos(); setRefreshing(false); };

  const handleDeletePhoto = (photo) => {
    Alert.alert("사진 삭제", "이 사진을 삭제할까요?", [
      { text: "취소", style: "cancel" },
      { text: "삭제", style: "destructive", onPress: async () => {
        try { await deletePhoto(memorial.id, photo.id); await loadPhotos(); }
        catch { Alert.alert("오류","삭제에 실패했습니다."); }
      }},
    ]);
  };

  const handleAddPhoto = async () => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (perm.status !== "granted") { Alert.alert("권한 필요","갤러리 접근을 허용해주세요."); return; }
    let result;
    try { result = await ImagePicker.launchImageLibraryAsync({ mediaTypes:["images"], allowsMultipleSelection:true, quality:0.85, selectionLimit:10 }); }
    catch { result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ImagePicker.MediaTypeOptions?.Images??"Images", allowsMultipleSelection:true, quality:0.85 }); }
    if (!result||result.canceled) return;
    setUploading(true);
    let ok=0,fail=0;
    for (const asset of result.assets) { try { await uploadPhoto(memorial.id,asset.uri); ok++; } catch { fail++; } }
    setUploading(false); await loadPhotos();
    if (ok>0) Alert.alert("완료",`${ok}장 업로드됐습니다.${fail>0?` (${fail}장 실패)`:""}`);
    else if (fail>0) Alert.alert("실패","업로드에 실패했습니다.");
  };

  const handleShare = async () => {
    const name = deceased?.name || memorial.title;
    try { await Share.share({ title:`${name} 추모관`, message:`${name}님의 추모관입니다.\n${BASE_URL}/api/app/memorial/${memorial.id}/public` }); }
    catch {}
  };

  const layout = useMemo(() => buildLayout(photos, SW), [photos, SW]);
  const name   = deceased?.name || memorial.title || "추모관";
  const heroUri = memorial.image_url
    ? (memorial.image_url.startsWith("http") ? memorial.image_url : `${BASE_URL}${memorial.image_url}`)
    : null;

  const goTab = (t) => { setTab(t); closeSide(); };

  return (
    <View style={S.root}>
      <StatusBar barStyle="light-content" backgroundColor="#0d1829" />

      {/* ── 헤더 ── */}
      <View style={S.header}>
        <TouchableOpacity style={S.menuBtn} onPress={openSide}>
          <Text style={S.menuBtnText}>☰</Text>
        </TouchableOpacity>
        <View style={S.headerCenter}>
          {heroUri
            ? <Image source={{uri:heroUri}} style={S.headerAvatar} />
            : <Text style={{fontSize:18}}>🕊️</Text>
          }
          <Text style={S.headerName}>{name}</Text>
        </View>
        <TouchableOpacity style={S.backBtn} onPress={() => navigation.goBack()}>
          <Text style={S.backBtnText}>✕</Text>
        </TouchableOpacity>
      </View>

      {/* ── 탭 콘텐츠 ── */}
      {tab === "memorial" && <MemorialSpaceComp memorial={memorial} />}

      {tab === "album" && (
        <ScrollView style={{flex:1}} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={AMBER}/>}>
          {!readOnly && (
            <TouchableOpacity style={S.addBtn} onPress={handleAddPhoto} disabled={uploading}>
              <Text style={S.addBtnIcon}>{uploading?"⏳":"+"}</Text>
              <Text style={S.addBtnText}>{uploading?"업로드 중...":"사진 추가"}</Text>
            </TouchableOpacity>
          )}
          {photos.length===0
            ? <View style={S.emptyAlbum}><Text style={{fontSize:48}}>📷</Text><Text style={S.emptyAlbumText}>아직 사진이 없습니다</Text></View>
            : <View style={[S.collage,{height:layout.totalH}]}>
                {layout.cells.map(({photo,row,col,w,h},ci)=>(
                  <SpringCell key={photo.id??ci} photo={photo} w={w} h={h} CELL={layout.CELL}
                    left={GAP+col*(layout.CELL+GAP)} top={GAP+row*(layout.CELL+GAP)}
                    onPress={()=>{ const idx=photos.findIndex(p=>p.id===photo.id); setViewerIdx(idx>=0?idx:ci); }}
                    onLongPress={()=>!readOnly&&handleDeletePhoto(photo)}
                  />
                ))}
              </View>
          }
          <View style={{height:60}}/>
        </ScrollView>
      )}

      {tab === "guestbook" && (
        <View style={{flex:1}}>
          {/* GuestbookScreen을 인라인으로 navigation.navigate 대신 바로 렌더 */}
          {(() => {
            const GS = require("./GuestbookScreen").default;
            return <GS route={{params:{memorial}}} navigation={navigation} />;
          })()}
        </View>
      )}

      {tab === "info" && (
        <ScrollView contentContainerStyle={S.infoContent}>
          <View style={S.infoCard}>
            <Text style={S.infoTitle}>추모관 정보</Text>
            {[
              {label:"추모관명", value:memorial.title},
              {label:"고인명",   value:deceased?.name},
              {label:"생년월일", value:deceased?.birth_date},
              {label:"기일",     value:deceased?.death_date},
              {label:"설명",     value:memorial.description},
            ].filter(r=>r.value).map(row=>(
              <View key={row.label} style={S.infoRow}>
                <Text style={S.infoLabel}>{row.label}</Text>
                <Text style={S.infoValue}>{row.value}</Text>
              </View>
            ))}
          </View>
        </ScrollView>
      )}

      {/* ── 사이드 메뉴 ── */}
      {sideOpen && (
        <TouchableOpacity style={S.overlay} activeOpacity={1} onPress={closeSide} />
      )}
      {sideOpen && (
        <Animated.View style={[S.side, {transform:[{translateX:sideAnim}]}]}>
          <View style={S.sideHeader}>
            {heroUri
              ? <Image source={{uri:heroUri}} style={S.sideAvatar} />
              : <Text style={{fontSize:36}}>🕊️</Text>
            }
            <Text style={S.sideName}>{name}</Text>
          </View>
          {[
            { key:"memorial",  icon:"🕯️", label:"추모 공간" },
            { key:"album",     icon:"📷", label:"앨범" },
            { key:"guestbook", icon:"📖", label:"방명록" },
            { key:"info",      icon:"ℹ️", label:"정보" },
          ].map(item=>(
            <TouchableOpacity key={item.key}
              style={[S.sideItem, tab===item.key && S.sideItemActive]}
              onPress={()=>goTab(item.key)}>
              <Text style={S.sideItemIcon}>{item.icon}</Text>
              <Text style={[S.sideItemLabel, tab===item.key && S.sideItemLabelActive]}>{item.label}</Text>
              {tab===item.key && <View style={S.sideItemDot}/>}
            </TouchableOpacity>
          ))}
          <View style={S.sideDivider}/>
          <TouchableOpacity style={S.sideItem} onPress={handleShare}>
            <Text style={S.sideItemIcon}>🔗</Text>
            <Text style={S.sideItemLabel}>공유하기</Text>
          </TouchableOpacity>
          <TouchableOpacity style={S.sideItem} onPress={closeSide}>
            <Text style={S.sideItemIcon}>✕</Text>
            <Text style={S.sideItemLabel}>닫기</Text>
          </TouchableOpacity>
        </Animated.View>
      )}

      {/* ── 전체화면 뷰어 ── */}
      <Modal visible={viewerIdx!==null} transparent animationType="fade"
        onRequestClose={()=>setViewerIdx(null)} statusBarTranslucent>
        <View style={{flex:1,backgroundColor:"#000"}}>
          {viewerIdx!==null && (
            <ScrollView horizontal pagingEnabled showsHorizontalScrollIndicator={false}
              contentOffset={{x:viewerIdx*SW,y:0}} style={{flex:1}}>
              {photos.map((p,i)=>{
                const uri=photoUri(p);
                return (
                  <TouchableOpacity key={p.id??i} activeOpacity={1}
                    onPress={()=>setViewerIdx(null)}
                    style={{width:SW,height:SH,justifyContent:"center",alignItems:"center",backgroundColor:"#000"}}>
                    {uri
                      ? <Image source={{uri}} style={{width:SW,height:SH}} resizeMode="contain"/>
                      : <Text style={{color:"#fff",fontSize:40}}>🖼️</Text>
                    }
                    <View style={S.viewerCaption} pointerEvents="none">
                      <Text style={S.viewerOrder}>{p.sort_order??(i+1)}</Text>
                      {p.caption?<Text style={S.viewerCaptionText}>{p.caption}</Text>:null}
                      <Text style={S.viewerHint}>탭하여 닫기</Text>
                    </View>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          )}
        </View>
      </Modal>
    </View>
  );
}

/* ─────────────────────────────────────────────────────────────────
   스타일
───────────────────────────────────────────────────────────────── */
const AMBER = "#c8a96e";
const NAVY  = "#0d1829";
const BG    = "#0d1829";

const S = StyleSheet.create({
  root: { flex:1, backgroundColor:BG },

  // 헤더
  header: {
    backgroundColor:"#1c2a44",
    paddingTop: Platform.OS==="ios"?54:44,
    paddingBottom:14, paddingHorizontal:16,
    flexDirection:"row", alignItems:"center",
    justifyContent:"space-between",
  },
  menuBtn:     { padding:8 },
  menuBtnText: { fontSize:22, color:AMBER },
  headerCenter:{ flexDirection:"row", alignItems:"center", gap:8 },
  headerAvatar:{ width:32, height:32, borderRadius:16, borderWidth:1.5, borderColor:AMBER },
  headerName:  { fontSize:15, fontWeight:"900", color:"#fff" },
  backBtn:     { padding:8 },
  backBtnText: { fontSize:18, color:"rgba(255,255,255,0.5)" },

  // 사이드 메뉴
  overlay: { ...StyleSheet.absoluteFillObject, backgroundColor:"rgba(0,0,0,0.55)", zIndex:10 },
  side: {
    position:"absolute", left:0, top:0, bottom:0, width:280,
    backgroundColor:"#1c2a44", zIndex:20,
    shadowColor:"#000", shadowOpacity:0.4, shadowRadius:16, elevation:20,
  },
  sideHeader:   { padding:24, paddingTop:Platform.OS==="ios"?60:50, alignItems:"center", borderBottomWidth:1, borderBottomColor:"rgba(200,169,110,0.15)", marginBottom:8 },
  sideAvatar:   { width:72, height:72, borderRadius:36, borderWidth:2, borderColor:AMBER, marginBottom:10 },
  sideName:     { fontSize:16, fontWeight:"900", color:"#fff" },
  sideItem:     { flexDirection:"row", alignItems:"center", gap:14, paddingHorizontal:24, paddingVertical:15 },
  sideItemActive:{ backgroundColor:"rgba(200,169,110,0.1)" },
  sideItemIcon: { fontSize:20, width:28, textAlign:"center" },
  sideItemLabel:{ fontSize:15, fontWeight:"600", color:"rgba(255,255,255,0.7)", flex:1 },
  sideItemLabelActive:{ color:AMBER, fontWeight:"800" },
  sideItemDot:  { width:6, height:6, borderRadius:3, backgroundColor:AMBER },
  sideDivider:  { height:1, backgroundColor:"rgba(200,169,110,0.15)", marginHorizontal:24, marginVertical:8 },

  // 앨범
  addBtn: { flexDirection:"row", alignItems:"center", justifyContent:"center", margin:12, padding:14, borderRadius:14, gap:8, borderWidth:1.5, borderStyle:"dashed", borderColor:AMBER, backgroundColor:"rgba(200,169,110,0.06)" },
  addBtnIcon: { fontSize:22, color:AMBER },
  addBtnText: { fontSize:14, fontWeight:"700", color:AMBER },
  emptyAlbum:     { alignItems:"center", padding:48 },
  emptyAlbumText: { fontSize:15, fontWeight:"700", color:"rgba(255,255,255,0.4)", marginTop:12 },
  collage: { position:"relative" },
  collageCell: { position:"absolute", overflow:"hidden", borderRadius:6, backgroundColor:"#1a2a42", shadowColor:"#000", shadowOffset:{width:0,height:3}, shadowOpacity:0.15, shadowRadius:6, elevation:4 },
  collageImg:        { width:"100%", height:"100%" },
  collagePlaceholder:{ flex:1, justifyContent:"center", alignItems:"center" },
  badge: { position:"absolute", top:5, left:5, backgroundColor:"rgba(13,24,41,0.78)", borderRadius:9, minWidth:20, height:20, justifyContent:"center", alignItems:"center", paddingHorizontal:4 },
  badgeText: { color:AMBER, fontSize:10, fontWeight:"900" },

  // 정보 탭
  infoContent: { padding:20, paddingBottom:40 },
  infoCard: { backgroundColor:"#1c2a44", borderRadius:16, padding:20, marginBottom:16 },
  infoTitle: { fontSize:15, fontWeight:"900", color:"#fff", marginBottom:14 },
  infoRow:   { flexDirection:"row", justifyContent:"space-between", paddingVertical:10, borderBottomWidth:1, borderBottomColor:"rgba(255,255,255,0.06)" },
  infoLabel: { fontSize:13, color:"rgba(255,255,255,0.4)", fontWeight:"600" },
  infoValue: { fontSize:13, color:"#fff", fontWeight:"500", flex:1, textAlign:"right" },

  // 뷰어
  viewerCaption:     { position:"absolute", bottom:60, left:0, right:0, alignItems:"center" },
  viewerOrder:       { color:AMBER, fontSize:14, fontWeight:"900" },
  viewerCaptionText: { color:"rgba(255,255,255,0.65)", fontSize:13 },
  viewerHint:        { color:"rgba(255,255,255,0.3)", fontSize:11, marginTop:4 },
});

/* ─────────────────────────────────────────────────────────────────
   추모공간 스타일
───────────────────────────────────────────────────────────────── */
const MS = StyleSheet.create({
  bgImage: {
    position: "absolute", top: 0, left: 0, right: 0, bottom: 0, zIndex: 0,
  },
  bgOverlay: {
    position: "absolute", top: 0, left: 0, right: 0, bottom: 0,
    backgroundColor: "rgba(10,18,35,0.55)", zIndex: 1,
  },
  tmplBtn: {
    position: "absolute", bottom: 16, right: 16,
    backgroundColor: "rgba(20,33,61,0.85)",
    borderRadius: 20, paddingHorizontal: 14, paddingVertical: 8,
    borderWidth: 1, borderColor: "rgba(200,160,96,0.5)", zIndex: 5,
  },
  tmplBtnText: { fontSize: 13, fontWeight: "700", color: Colors.gold600 },
  root:    { flex:1, backgroundColor:"transparent", zIndex:2 },
  content: { alignItems:"center", paddingTop:30, paddingHorizontal:24 },

  portraitWrap:  { position:"relative", marginBottom:20 },
  portrait:      { width:130, height:130, borderRadius:65, borderWidth:3, borderColor:AMBER },
  portraitEmpty: { width:130, height:130, borderRadius:65, borderWidth:2, borderColor:"rgba(200,169,110,0.3)", justifyContent:"center", alignItems:"center", backgroundColor:"#1c2a44" },
  portraitGlow:  { position:"absolute", width:150, height:150, borderRadius:75, backgroundColor:"rgba(200,169,110,0.06)", top:-10, left:-10 },

  name:  { fontSize:22, fontWeight:"900", color:"#fff", textAlign:"center", marginBottom:6 },
  dates: { fontSize:13, color:"rgba(255,255,255,0.4)", marginBottom:24 },

  effectWrap: { marginVertical:8, alignItems:"center" },
  flowerRow:  { flexDirection:"row", flexWrap:"wrap", justifyContent:"center", gap:6, marginVertical:8 },
  flowerEmoji:{ fontSize:26 },

  btnGroup: { flexDirection:"row", gap:16, marginTop:20, marginBottom:16 },
  offerBtn: {
    alignItems:"center", justifyContent:"center",
    backgroundColor:"#1c2a44", borderRadius:16,
    padding:16, width:90,
    borderWidth:1, borderColor:"rgba(200,169,110,0.25)",
    position:"relative",
  },
  offerIcon:  { fontSize:28, marginBottom:6 },
  offerLabel: { fontSize:11, fontWeight:"700", color:"rgba(255,255,255,0.6)" },
  offerBadge: { position:"absolute", top:8, right:8, backgroundColor:AMBER, borderRadius:8, minWidth:18, height:18, justifyContent:"center", alignItems:"center", paddingHorizontal:3 },
  offerBadgeText: { fontSize:10, fontWeight:"900", color:"#1c2a44" },

  descWrap: { backgroundColor:"#1c2a44", borderRadius:14, padding:18, marginTop:16, width:"100%", borderWidth:1, borderColor:"rgba(200,169,110,0.15)" },
  desc:     { fontSize:14, color:"rgba(255,255,255,0.6)", lineHeight:22, textAlign:"center" },
});

/* 촛불/향 스타일 */
const F = StyleSheet.create({
  row: { flexDirection:"row", justifyContent:"center", gap:20 },
  wrap:{ alignItems:"center" },

  candleWrap: { alignItems:"center" },
  flame:      { fontSize:28, marginBottom:-4 },
  candleBody: { width:14, height:50, backgroundColor:"#f8e8c0", borderRadius:4, alignItems:"center", justifyContent:"flex-start", paddingTop:4 },
  candleGlow: { width:10, height:10, borderRadius:5, backgroundColor:"rgba(255,220,100,0.4)" },

  incenseWrap:  { alignItems:"center" },
  smoke:        { width:3, height:30, backgroundColor:"rgba(200,180,150,0.5)", borderRadius:2, marginBottom:2 },
  incenseStick: { width:2, height:60, backgroundColor:"#8b5e3c", borderRadius:1 },
});
