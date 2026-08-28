import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { listMyFuneralNotices } from "../api/funeralNotice";
import UserSiteChrome from "../components/UserSiteChrome";
import {
  TitleWithHelp,
  CenterButtonStack,
  fullWidthBtnStyle,
  fullWidthOutlineBtnStyle,
} from "../components/UiFormHints";

const NAV = {
  display: "inline-flex", alignItems: "center", gap: 7,
  padding: "6px 14px 6px 10px",
  borderRadius: 0, border: "1.5px solid #e2e8f0",
  background: "#fff", color: "#1f3556",
  fontSize: 13, fontWeight: 500, cursor: "pointer",
  fontFamily: "'Pretendard','Noto Sans KR',sans-serif",
};

/**
 * 사용자 — 나의 부고 내역
 */
export default function MyFuneralNoticesPage() {
  const navigate = useNavigate();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      try {
        const res = await listMyFuneralNotices();
        if (!cancelled) setItems(Array.isArray(res.data) ? res.data : []);
      } catch (e) {
        if (!cancelled) setError(e.response?.data?.detail || "부고 내역을 불러오지 못했습니다.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, []);

  return (
    <UserSiteChrome activeKey="funeral">
      <div style={{
        background: "var(--eruso-gradient-navy, linear-gradient(135deg,#1F3556,#2D5390))",
        padding: "36px 24px 28px",
      }}>
        <div style={{ maxWidth: 720, margin: "0 auto" }}>
          <div style={{ fontSize: 11, letterSpacing: "0.16em", color: "#C7A65B", fontWeight: 500, marginBottom: 8 }}>
            MY FUNERAL NOTICES
          </div>
          <TitleWithHelp
            title="나의 부고 내역"
            as="h1"
            titleStyle={{ fontSize: 26, color: "#F7F1E6", fontWeight: 700 }}
            helpTone="dark"
            help="소유한 추모관의 부고장 작성·공개 상태를 확인합니다. 편집은 추모관 상세의 부고장 탭에서 이어집니다."
          />
        </div>
      </div>

      <div style={{ maxWidth: 720, margin: "0 auto", padding: "24px 20px 60px" }}>
        {loading && <p style={{ textAlign: "center", color: "#94a3b8" }}>불러오는 중…</p>}
        {error && (
          <div style={{ padding: 16, background: "#fff", borderRadius: 0, border: "1px solid #fecaca", color: "#b91c1c" }}>
            {error}
          </div>
        )}
        {!loading && !error && items.length === 0 && (
          <div style={{
            textAlign: "center", padding: "40px 20px", background: "#fff",
            borderRadius: 0, borderTop: "1px solid rgba(31,53,86,0.08)", borderBottom: "1px solid rgba(31,53,86,0.08)",
          }}>
            <p style={{ margin: "0 0 8px", fontSize: 16, fontWeight: 700, color: "#1F3556" }}>작성된 부고가 없습니다</p>
            <CenterButtonStack>
              <button type="button" onClick={() => navigate("/home")} style={fullWidthBtnStyle}>
                추모관으로 이동
              </button>
            </CenterButtonStack>
          </div>
        )}
        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          {items.map((n) => {
            const mournerCount = (n.mourners || []).length;
            return (
              <article key={n.id} style={{
                background: "#fff",
                borderRadius: 0,
                borderTop: "1px solid rgba(31,53,86,0.1)",
                borderBottom: "1px solid rgba(31,53,86,0.1)",
                padding: "20px 4px 18px",
              }}>
                <div style={{ display: "flex", justifyContent: "space-between", gap: 12, alignItems: "flex-start" }}>
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div style={{ fontSize: 17, fontWeight: 700, color: "#1F3556", wordBreak: "keep-all" }}>
                      {n.deceased_name || "고인"}
                    </div>
                    <div style={{ fontSize: 13, color: "#64748b", marginTop: 4, wordBreak: "keep-all" }}>
                      {n.room_title || `추모관 #${n.room_id}`}
                    </div>
                  </div>
                  <span style={{
                    fontSize: 11, fontWeight: 700, padding: "4px 10px", borderRadius: 0,
                    background: n.is_published ? "rgba(22,163,74,0.12)" : "#f1f5f9",
                    color: n.is_published ? "#15803d" : "#64748b",
                    flexShrink: 0,
                  }}>
                    {n.is_published ? "공개" : "초안"}
                  </span>
                </div>
                <div style={{
                  marginTop: 14, paddingTop: 12,
                  borderTop: "1px solid rgba(31,53,86,0.08)",
                  fontSize: 13, color: "#475569", lineHeight: 1.7, wordBreak: "keep-all",
                }}>
                  <div>빈소 {[n.funeral_hall_name, n.parlor_info].filter(Boolean).join(" ") || "—"}</div>
                  <div>발인 {n.funeral_datetime || "—"}</div>
                  <div>상주 {mournerCount}명 · 계좌 등록 {(n.mourners || []).filter((m) => m.account_number).length}</div>
                </div>
                <CenterButtonStack>
                  <button type="button" onClick={() => navigate(`/memorial/${n.room_id}?tab=funeral_notice`)} style={fullWidthBtnStyle}>
                    부고장 편집
                  </button>
                  {n.is_published && (
                    <button type="button" onClick={() => navigate(`/memorial/${n.room_id}/notice`)} style={fullWidthOutlineBtnStyle}>
                      공개 페이지 보기
                    </button>
                  )}
                </CenterButtonStack>
              </article>
            );
          })}
        </div>
      </div>
    </UserSiteChrome>
  );
}
