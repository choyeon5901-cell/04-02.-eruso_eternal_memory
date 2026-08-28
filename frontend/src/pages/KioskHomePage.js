import React, { useState, useEffect, useRef, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import "../kiosk.css";

const IDLE_TIMEOUT = 300;

export default function KioskHomePage() {
  const navigate = useNavigate();
  const [time, setTime] = useState(new Date());
  const [idle, setIdle] = useState(IDLE_TIMEOUT);
  const [listening, setListening] = useState(false);
  const [voiceText, setVoiceText] = useState("");
  const recognitionRef = useRef(null);

  useEffect(() => { const t = setInterval(() => setTime(new Date()), 1000); return () => clearInterval(t); }, []);

  const resetIdle = useCallback(() => setIdle(IDLE_TIMEOUT), []);
  useEffect(() => {
    const events = ["touchstart","mousemove","keydown","click"];
    events.forEach(ev => window.addEventListener(ev, resetIdle));
    return () => events.forEach(ev => window.removeEventListener(ev, resetIdle));
  }, [resetIdle]);

  useEffect(() => {
    if (idle <= 0) { setVoiceText(""); return; }
    const t = setTimeout(() => setIdle(i => i - 1), 1000);
    return () => clearTimeout(t);
  }, [idle]);

  const speak = useCallback((text) => {
    if (!window.speechSynthesis) return;
    window.speechSynthesis.cancel();
    const utt = new SpeechSynthesisUtterance(text);
    utt.lang = "ko-KR"; utt.rate = 0.85;
    window.speechSynthesis.speak(utt);
  }, []);

  useEffect(() => {
    speak("안녕하세요. 디지털 추모관 안내 키오스크입니다. 원하시는 서비스를 선택해 주세요.");
  }, [speak]);

  const startVoice = () => {
    // HTTPS 또는 localhost 아닌 경우 브라우저가 마이크 권한 차단
    const isSecure = window.location.protocol === "https:" || window.location.hostname === "localhost";
    if (!isSecure) {
      speak("음성 인식은 보안 연결(HTTPS)에서만 사용 가능합니다. 관리자에게 문의하세요.");
      alert("⚠️ 음성 인식은 HTTPS 또는 localhost 환경에서만 작동합니다.\n\nHTTP 외부 접속에서는 브라우저 보안 정책으로 마이크가 차단됩니다.\n\nngrok HTTPS 터널 주소로 접속해 주세요.");
      return;
    }
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) { speak("이 기기는 음성 인식을 지원하지 않습니다."); return; }
    const rec = new SR();
    rec.lang = "ko-KR"; rec.continuous = false; rec.interimResults = false;
    recognitionRef.current = rec;
    rec.onstart = () => setListening(true);
    rec.onend   = () => setListening(false);
    rec.onerror = () => { setListening(false); speak("다시 말씀해 주세요."); };
    rec.onresult = (e) => {
      const text = e.results[0][0].transcript;
      setVoiceText(text);
      const t = text.toLowerCase();
      if (t.includes("위치")||t.includes("봉안")||t.includes("어디")) { speak("봉안당 위치 안내로 이동합니다."); setTimeout(() => navigate("/kiosk/location"), 800); }
      else if (t.includes("추모")||t.includes("열람")) { speak("디지털 추모관으로 이동합니다."); setTimeout(() => navigate("/kiosk/memorial"), 800); }
      else if (t.includes("ai")||t.includes("콘텐츠")||t.includes("만들")) { speak("AI 추모 콘텐츠로 이동합니다."); setTimeout(() => navigate("/kiosk/ai-content"), 800); }
      else if (t.includes("안내")||t.includes("시설")) { speak("시설 안내로 이동합니다."); setTimeout(() => navigate("/kiosk/facility-info"), 800); }
      else { speak(`${text} 라고 하셨군요. 원하시는 메뉴를 직접 눌러 주세요.`); }
    };
    rec.start();
  };

  const tiles = [
    { icon:"🏛️", label:"봉안당 위치 안내", desc:"봉안함 위치와 동선을 음성으로 안내합니다", path:"/kiosk/location",      tts:"봉안당 위치 안내로 이동합니다." },
    { icon:"🕯️", label:"디지털 추모관",    desc:"온라인 추모관 열람 및 방명록 작성",          path:"/kiosk/memorial",      tts:"디지털 추모관으로 이동합니다." },
    { icon:"▦", label:"추모관 분할 보기", desc:"4·9·16분할로 공개 추모관을 한눈에 봅니다", path:"/memorials/wall?split=16", tts:"공개 추모관 분할 보기로 이동합니다." },
    { icon:"🤖", label:"AI 추모 콘텐츠",   desc:"AI가 추모 카드·영상·음악을 만들어 드립니다", path:"/kiosk/ai-content",    tts:"AI 추모 콘텐츠 생성으로 이동합니다." },
    { icon:"📋", label:"시설 안내",         desc:"장례식장·봉안당·주차·교통 등 시설 정보",    path:"/kiosk/facility-info", tts:"시설 안내로 이동합니다." },
  ];

  const fmt = (d) => `${d.getFullYear()}년 ${d.getMonth()+1}월 ${d.getDate()}일 ${"일월화수목금토"[d.getDay()]}요일 ${String(d.getHours()).padStart(2,"0")}:${String(d.getMinutes()).padStart(2,"0")}`;

  return (
    <div className="kiosk-home" style={{ position:"relative" }}>
      {/* 상단 네비 바 */}
      <div style={{ position:"fixed", top:0, left:0, right:0, zIndex:100, display:"flex", justifyContent:"space-between", alignItems:"center",
        background:"rgba(10,22,40,0.95)", borderBottom:"1px solid rgba(200,169,110,0.2)", padding:"10px 24px" }}>
        <div style={{ display:"flex", gap:10 }}>
          <button onClick={() => { window.speechSynthesis?.cancel(); navigate("/"); }}
            style={{ background:"rgba(255,255,255,0.1)", border:"none", borderRadius:2, padding:"10px 20px", color:"#f0f0f0", fontSize:16, cursor:"pointer" }}>
            🏠 추모관 홈
          </button>
          <button onClick={() => { window.speechSynthesis?.cancel(); navigate("/kiosk"); }}
            style={{ background:"rgba(200,169,110,0.2)", border:"1px solid rgba(200,169,110,0.4)", borderRadius:2, padding:"10px 20px", color:"#c8a96e", fontSize:16, cursor:"pointer" }}>
            🎙️ AI 음성 안내
          </button>
        </div>
        <span style={{ color:"#c8a96e", fontWeight:700, fontSize:18 }}>🖥️ 안내 키오스크</span>
        <span style={{ fontSize:13, color:"rgba(240,240,240,0.4)" }}>
          🕊️ 디지털 추모관 안내
        </span>
      </div>
      <div style={{ paddingTop:60 }} />
      <p style={{ fontSize:16, color:"rgba(240,240,240,0.4)", marginBottom:4 }}>{fmt(time)}</p>
      <h1>디지털 추모관 안내</h1>
      <p className="subtitle">원하시는 서비스를 선택하거나, 아래 음성 버튼을 눌러 주세요.</p>
      {voiceText && (
        <div style={{ background:"rgba(200,169,110,0.15)", border:"1px solid rgba(200,169,110,0.4)", borderRadius:2, padding:"10px 20px", marginBottom:24 }}>
          <p style={{ fontSize:18, color:"#c8a96e", margin:0 }}>🎤 "{voiceText}"</p>
        </div>
      )}
      <div className="kiosk-menu-grid">
        {tiles.map(tile => (
          <div key={tile.path} className="kiosk-menu-tile"
            onClick={() => { speak(tile.tts); setTimeout(() => navigate(tile.path), 700); }}>
            <span className="tile-icon">{tile.icon}</span>
            <span className="tile-label">{tile.label}</span>
            <span className="tile-desc">{tile.desc}</span>
          </div>
        ))}
      </div>
      <div style={{ marginTop:40, display:"flex", flexDirection:"column", alignItems:"center", gap:12 }}>
        <button className={`kiosk-voice-btn${listening?" listening":""}`} onClick={startVoice} style={{ border:"none" }}>
          {listening ? "🔴" : "🎤"}
        </button>
        <p style={{ fontSize:16, color:"rgba(240,240,240,0.5)" }}>{listening ? "말씀해 주세요..." : "터치하여 음성으로 찾기"}</p>
      </div>
      {idle < 60 && (
        <div style={{ position:"fixed", bottom:20, left:"50%", transform:"translateX(-50%)", background:"rgba(0,0,0,0.7)", borderRadius:2, padding:"10px 24px" }}>
          <p style={{ color:"#c8a96e", fontSize:16, margin:0 }}>{idle}초 후 홈 화면으로 돌아갑니다</p>
        </div>
      )}
      <div className="kiosk-timeout-bar">
        <div className="kiosk-timeout-bar-fill" style={{ width:`${(idle/IDLE_TIMEOUT)*100}%` }} />
      </div>
    </div>
  );
}
