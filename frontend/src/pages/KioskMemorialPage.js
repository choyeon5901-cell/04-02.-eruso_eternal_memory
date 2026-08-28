import React, { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import "../kiosk.css";

const API_BASE    = process.env.REACT_APP_API_BASE_URL?.replace("/api","") || "https://api.erum2026.co.kr";
const KIOSK_API   = process.env.REACT_APP_KIOSK_API || "http://localhost:1220";

export default function KioskMemorialPage() {
  const navigate = useNavigate();
  const [rooms, setRooms]   = useState([]);
  const [query, setQuery]   = useState("");
  const [loading, setLoading] = useState(false);
  const [page, setPage]     = useState(1);
  const PER = 6;

  const speak = (t) => { if (!window.speechSynthesis) return; window.speechSynthesis.cancel(); const u=new SpeechSynthesisUtterance(t); u.lang="ko-KR"; u.rate=0.85; window.speechSynthesis.speak(u); };

  const load = async (q="") => {
    setLoading(true);
    let rooms = [];
    try {
      // FastAPI 1210 시도
      const qs = q ? `?q=${encodeURIComponent(q)}` : "";
      const r = await fetch(`${API_BASE}/api/memorial-rooms/public${qs}`, { signal: AbortSignal.timeout(5000) });
      if (r.ok) {
        const data = await r.json();
        rooms = Array.isArray(data) ? data : (data.items || []);
      }
    } catch {
      try {
        // 키오스크 API 폴백
        const qs = q ? `?q=${encodeURIComponent(q)}` : "";
        const r2 = await fetch(`${KIOSK_API}/api/memorial-rooms/kiosk${qs}`, { signal: AbortSignal.timeout(5000) });
        if (r2.ok) rooms = await r2.json();
      } catch {}
    }
    setRooms(rooms);
    setLoading(false);
    if (rooms.length === 0 && q) speak("검색 결과가 없습니다. 성함을 다시 확인해 주세요.");
    else if (rooms.length > 0) speak(`${rooms.length}개의 추모관을 찾았습니다.`);
  };

  useEffect(() => { speak("고인의 성함을 입력하시면 공개 추모관으로 안내해 드립니다."); load(); }, []); // eslint-disable-line

  const paged = rooms.slice((page-1)*PER, page*PER);
  const total = Math.ceil(rooms.length/PER);

  return (
    <div style={{ minHeight:"100vh", background:"#0a1628", color:"#f0f0f0", padding:"40px 24px" }}>
      <div style={{ display:"flex", alignItems:"center", gap:16, marginBottom:24, flexWrap:"wrap" }}>
        <button onClick={() => { window.speechSynthesis?.cancel(); navigate("/kiosk"); }}
          style={{ background:"rgba(255,255,255,0.1)", border:"none", borderRadius:2, padding:"12px 20px", color:"#f0f0f0", fontSize:18, cursor:"pointer" }}>
          ← 홈으로
        </button>
        <h2 style={{ fontSize:32, fontWeight:800, color:"#c8a96e", margin:0 }}>🕯️ 공개 추모관 검색</h2>
        <button
          onClick={() => { window.speechSynthesis?.cancel(); speak("분할 보기로 이동합니다."); navigate("/memorials/wall?split=16"); }}
          style={{ marginLeft:"auto", background:"#c8a96e", border:"none", borderRadius:2, padding:"12px 20px", color:"#0a1628", fontSize:16, fontWeight:700, cursor:"pointer" }}
        >
          분할 보기 (최대 16)
        </button>
      </div>
      <div style={{ display:"flex", gap:12, maxWidth:700, marginBottom:24 }}>
        <input value={query} onChange={e=>setQuery(e.target.value)} onKeyDown={e=>e.key==="Enter"&&(setPage(1),load(query))}
          placeholder="고인의 성함을 입력하세요..."
          style={{ flex:1, fontSize:20, padding:"14px 18px", borderRadius:2, border:"2px solid rgba(200,169,110,0.4)", background:"rgba(255,255,255,0.08)", color:"#f0f0f0", outline:"none" }}
        />
        <button onClick={()=>{setPage(1);load(query);}}
          style={{ padding:"14px 24px", fontSize:18, fontWeight:700, background:"#c8a96e", color:"#0a1628", border:"none", borderRadius:2, cursor:"pointer" }}>
          검색
        </button>
      </div>
      {loading ? <p style={{ fontSize:20, color:"rgba(240,240,240,0.5)", textAlign:"center" }}>검색 중...</p> : (
        <>
          <div style={{ display:"grid", gridTemplateColumns:"repeat(3,1fr)", gap:20, maxWidth:1100 }}>
            {paged.map(r => (
              <div key={r.id} onClick={() => { speak(`${r.title} 추모관으로 이동합니다.`); setTimeout(()=>navigate(`/memorial/${r.id}/public`, { state: { guestVerified: true, from: 'kiosk' } }),600); }}
                style={{ background:"rgba(255,255,255,0.06)", border:"1px solid rgba(200,169,110,0.2)", borderRadius:2, padding:"24px 20px", cursor:"pointer" }}>
                <p style={{ fontSize:22, fontWeight:800, color:"#c8a96e", marginBottom:8 }}>{r.title}</p>
                <p style={{ fontSize:14, color:"rgba(240,240,240,0.5)", margin:0 }}>{(r.description||"").slice(0,40)}</p>
              </div>
            ))}
          </div>
          {paged.length === 0 && <p style={{ color:"rgba(240,240,240,0.5)", fontSize:18, textAlign:"center", marginTop:20 }}>추모관이 없습니다.</p>}
          {total > 1 && (
            <div style={{ display:"flex", gap:12, marginTop:24 }}>
              {Array.from({length:total},(_,i)=>i+1).map(p=>(
                <button key={p} onClick={()=>setPage(p)}
                  style={{ padding:"12px 20px", fontSize:18, fontWeight:700, borderRadius:2, background:p===page?"#c8a96e":"rgba(255,255,255,0.1)", color:p===page?"#0a1628":"#f0f0f0", border:"none", cursor:"pointer" }}>
                  {p}
                </button>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}
