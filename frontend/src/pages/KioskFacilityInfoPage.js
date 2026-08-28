import React, { useEffect } from "react";
import { useNavigate } from "react-router-dom";
import "../kiosk.css";

const INFO = [
  { icon:"🚗", title:"주차 안내",    desc:"지하 1~3층 주차장 운영\n평일 08:00~18:00 무료\n주말·공휴일 유료 (2시간 2,000원)" },
  { icon:"🚌", title:"대중교통",     desc:"지하철 ○○역 1번 출구 도보 10분\n버스 000번 ○○공원 정류장 하차" },
  { icon:"🏥", title:"편의시설",     desc:"1층: 안내데스크, 매점, 화장실\n2층: 추모의 집, 봉안당 A·B동\n3층: 봉안당 C동, 전망대" },
  { icon:"📞", title:"문의·연락처",  desc:"대표전화: 02-000-0000\n평일 09:00~18:00\n긴급: 010-0000-0000" },
  { icon:"⏰", title:"운영시간",     desc:"연중무휴 09:00~18:00\n봉안당 참배: 09:00~17:30\n명절 연장 운영" },
  { icon:"📋", title:"이용 절차",    desc:"1. 안내데스크 방문\n2. 봉안함 위치 확인\n3. 방문록 작성(선택)\n4. 참배 진행" },
];

export default function KioskFacilityInfoPage() {
  const navigate = useNavigate();
  const speak = (t) => { if (!window.speechSynthesis) return; window.speechSynthesis.cancel(); const u=new SpeechSynthesisUtterance(t); u.lang="ko-KR"; u.rate=0.85; window.speechSynthesis.speak(u); };
  useEffect(() => { speak("시설 안내입니다. 원하시는 항목을 선택하면 음성으로 안내해 드립니다."); }, []); // eslint-disable-line

  return (
    <div style={{ minHeight:"100vh", background:"#0a1628", color:"#f0f0f0", padding:"40px 24px" }}>
      <div style={{ display:"flex", alignItems:"center", gap:16, marginBottom:32 }}>
        <button onClick={()=>{window.speechSynthesis?.cancel();navigate("/kiosk");}}
          style={{ background:"rgba(255,255,255,0.1)", border:"none", borderRadius:2, padding:"12px 20px", color:"#f0f0f0", fontSize:18, cursor:"pointer" }}>
          ← 홈으로
        </button>
        <h2 style={{ fontSize:32, fontWeight:800, color:"#c8a96e", margin:0 }}>📋 시설 안내</h2>
      </div>
      <div style={{ display:"grid", gridTemplateColumns:"repeat(3,1fr)", gap:20, maxWidth:1100 }}>
        {INFO.map(item => (
          <div key={item.title} onClick={()=>speak(`${item.title}. ${item.desc.replace(/\n/g,". ")}`)}
            style={{ background:"rgba(255,255,255,0.06)", border:"1px solid rgba(200,169,110,0.2)", borderRadius:2, padding:"28px 22px", cursor:"pointer" }}>
            <div style={{ fontSize:40, marginBottom:12 }}>{item.icon}</div>
            <p style={{ fontSize:20, fontWeight:800, color:"#c8a96e", marginBottom:8 }}>{item.title}</p>
            <p style={{ fontSize:15, color:"rgba(240,240,240,0.7)", whiteSpace:"pre-line", lineHeight:1.6, margin:0 }}>{item.desc}</p>
            <p style={{ fontSize:12, color:"rgba(200,169,110,0.5)", marginTop:10 }}>🔊 터치하여 음성 안내</p>
          </div>
        ))}
      </div>
    </div>
  );
}
