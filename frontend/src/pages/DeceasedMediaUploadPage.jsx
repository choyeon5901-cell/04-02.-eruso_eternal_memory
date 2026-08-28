import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import API from "../api";
import DeceasedMediaUploadPanel from "../components/DeceasedMediaUploadPanel";

const NAV = {
  display: "inline-flex", alignItems: "center", gap: 7,
  padding: "6px 14px 6px 10px",
  borderRadius: 2, border: "1.5px solid #e2e8f0",
  background: "#fff", color: "#1f3556",
  fontSize: 13, fontWeight: 500, cursor: "pointer",
  fontFamily: "'Pretendard','Noto Sans KR',sans-serif",
};

/**
 * 유가족 — 고인 영상·음성 업로드 (전용 페이지 · 딥링크용)
 * 추모관 상세에서는 팝업(DeceasedMediaUploadModal) 사용
 */
export default function DeceasedMediaUploadPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [roomTitle, setRoomTitle] = useState("");

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await API.get(`/memorial-rooms/${id}`);
        if (!cancelled) {
          setRoomTitle(res.data?.title || res.data?.memorial_name || `추모관 #${id}`);
        }
      } catch {
        if (!cancelled) setRoomTitle(`추모관 #${id}`);
      }
    })();
    return () => { cancelled = true; };
  }, [id]);

  return (
    <main style={{
      minHeight: "100vh",
      background: "var(--eruso-cream-50, #f7f4ef)",
      fontFamily: "'Pretendard','Noto Sans KR',sans-serif",
    }}>
      <div style={{
        position: "sticky", top: 0, zIndex: 50,
        display: "flex", alignItems: "center", justifyContent: "space-between",
        padding: "0 20px", height: 52,
        background: "rgba(250,248,245,0.96)",
        backdropFilter: "blur(20px)",
        borderBottom: "1px solid rgba(31,53,86,0.07)",
      }}>
        <span style={{ fontSize: 14, fontWeight: 700, color: "#1f3556" }}>고인 영상·음성</span>
        <div style={{ display: "flex", gap: 6 }}>
          <button type="button" onClick={() => navigate(`/memorial/${id}`)} style={NAV}>← 추모관</button>
          <button type="button" onClick={() => navigate("/home")} style={NAV}>⌂ 홈</button>
        </div>
      </div>

      <div style={{
        background: "var(--eruso-gradient-navy, linear-gradient(135deg,#1F3556,#2D5390))",
        padding: "28px 24px 32px",
      }}>
        <div style={{ maxWidth: 720, margin: "0 auto" }}>
          <div style={{ fontSize: 11, letterSpacing: "0.16em", color: "#C7A65B", fontWeight: 500, marginBottom: 8 }}>
            DECEASED MEDIA · AUTO APPROVE
          </div>
          <h1 style={{ margin: 0, fontSize: 24, color: "#F7F1E6", fontWeight: 700, lineHeight: 1.35 }}>
            고인 영상·음성 등록
          </h1>
          {roomTitle ? (
            <p style={{ margin: "10px 0 0", fontSize: 13, color: "rgba(247,241,230,0.72)" }}>
              {roomTitle}
            </p>
          ) : null}
          <p style={{ margin: "12px 0 0", fontSize: 13, color: "rgba(247,241,230,0.78)", lineHeight: 1.6 }}>
            영상·음성 파일 또는 URL(클립보드 붙여넣기)로 등록합니다. 확인·AI 심사 통과 시 자동 승인됩니다.
          </p>
        </div>
      </div>

      <div style={{ maxWidth: 720, margin: "0 auto", padding: "24px 20px 60px" }}>
        <div style={{
          background: "#fff", borderRadius: 2, border: "1px solid rgba(31,53,86,0.08)",
          padding: 20,
        }}>
          <DeceasedMediaUploadPanel roomId={id} />
        </div>
      </div>
    </main>
  );
}
