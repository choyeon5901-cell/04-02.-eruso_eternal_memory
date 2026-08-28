import React from "react";
import { useNavigate } from "react-router-dom";
import AIContentPage from "./AIContentPage";
import "../kiosk.css";

export default function KioskAiContentPage() {
  const navigate = useNavigate();
  return (
    <div style={{ background:"#0a1628", minHeight:"100vh" }}>
      <div style={{ padding:"16px 24px", borderBottom:"1px solid rgba(200,169,110,0.2)", display:"flex", alignItems:"center", gap:12 }}>
        <button onClick={()=>navigate("/kiosk")}
          style={{ background:"rgba(255,255,255,0.1)", border:"none", borderRadius:2, padding:"12px 20px", color:"#f0f0f0", fontSize:18, cursor:"pointer" }}>
          ← 홈으로
        </button>
        <span style={{ fontSize:24, fontWeight:800, color:"#c8a96e" }}>🤖 AI 추모 콘텐츠 생성</span>
      </div>
      <AIContentPage />
    </div>
  );
}
