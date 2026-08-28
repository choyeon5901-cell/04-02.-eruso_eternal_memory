/**
 * NationalCemeteryPage.js
 * 국가보훈부 국립묘지 현황 — 공공데이터포털 승인 API 연동
 * 구분: 현충원 | 호국원 | 민주묘지 | 선열공원
 */
import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import API from "../api";

// ── 구분별 스타일 ──────────────────────────────────────────────────────────────
const GUBUN_STYLE = {
  "현충원":  { icon: "🏛️", bg: "#ebf4ff", color: "#2b6cb0", border: "#bee3f8", badge: "#2b6cb0" },
  "호국원":  { icon: "🎖️", bg: "#f0fff4", color: "#276749", border: "#c6f6d5", badge: "#276749" },
  "민주묘지":{ icon: "✊", bg: "#fff5f5", color: "#9b2c2c", border: "#fed7d7", badge: "#9b2c2c" },
  "선열공원":{ icon: "🌸", bg: "#faf5ff", color: "#553c9a", border: "#e9d8fd", badge: "#553c9a" },
};
const DEFAULT_STYLE = { icon: "🏛️", bg: "#f7fafc", color: "#4a5568", border: "#e2e8f0", badge: "#4a5568" };

// ── 상세 카드 ──────────────────────────────────────────────────────────────────
function CemeteryCard({ item }) {
  const [open, setOpen] = useState(false);
  const gs = GUBUN_STYLE[item.구분] || DEFAULT_STYLE;

  const fmt = (n) => n ? Number(n).toLocaleString() : null;

  return (
    <div style={{
      background: "#fff",
      border: `1.5px solid ${gs.border}`,
      borderRadius: 2,
      padding: "20px 22px",
      marginBottom: 14,
      boxShadow: "0 2px 12px rgba(0,0,0,0.05)",
      transition: "box-shadow 0.2s",
    }}>
      {/* 헤더 */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 10 }}>
        <div style={{ flex: 1 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 4 }}>
            <span style={{ fontSize: 22 }}>{gs.icon}</span>
            <h3 style={{ fontSize: 17, fontWeight: 800, color: "#1a365d", margin: 0 }}>
              {item.명칭}
            </h3>
          </div>
          <p style={{ fontSize: 13, color: "#666", margin: 0 }}>
            📍 {item.address || `${item.region || ""} ${item.sigungu || ""}`}
          </p>
        </div>
        <span style={{
          padding: "4px 14px", borderRadius: 2, fontSize: 12, fontWeight: 800,
          background: gs.bg, color: gs.badge, border: `1px solid ${gs.border}`,
          flexShrink: 0, marginLeft: 12,
        }}>
          {gs.icon} {item.구분}
        </span>
      </div>

      {/* 핵심 정보 배지 */}
      <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginBottom: 10 }}>
        {item.전화번호 && (
          <a href={`tel:${item.전화번호}`} style={{
            padding: "4px 12px", borderRadius: 2, fontSize: 13,
            background: "#f7fafc", color: "#4a5568", textDecoration: "none",
            border: "1px solid #e2e8f0",
          }}>
            📞 {item.전화번호}
          </a>
        )}
        {item.승격일자 && (
          <span style={{
            padding: "4px 12px", borderRadius: 2, fontSize: 13,
            background: "#f7fafc", color: "#4a5568", border: "1px solid #e2e8f0",
          }}>
            📅 {item.승격일자.slice(0, 4)}년 개원
          </span>
        )}
        {fmt(item.안장능력) && (
          <span style={{
            padding: "4px 12px", borderRadius: 2, fontSize: 13,
            background: "#f7fafc", color: "#4a5568", border: "1px solid #e2e8f0",
          }}>
            🪦 안장능력: {fmt(item.안장능력)}위
          </span>
        )}
        {fmt(item.면적) && (
          <span style={{
            padding: "4px 12px", borderRadius: 2, fontSize: 13,
            background: "#f7fafc", color: "#4a5568", border: "1px solid #e2e8f0",
          }}>
            📐 {fmt(item.면적)}㎡
          </span>
        )}
        {item.admission && (
          <span style={{
            padding: "4px 12px", borderRadius: 2, fontSize: 13,
            background: "#f0fff4", color: "#276749", border: "1px solid #c6f6d5",
          }}>
            🎫 {item.admission}
          </span>
        )}
      </div>

      {/* 상세 토글 */}
      <button onClick={() => setOpen(o => !o)} style={{
        background: "none", border: "none", cursor: "pointer",
        fontSize: 13, color: "#3182ce", padding: 0, fontWeight: 600,
      }}>
        {open ? "▲ 닫기" : "▼ 상세 정보"}
      </button>

      {open && (
        <div style={{
          marginTop: 12, padding: "14px 16px", background: "#f8fafc",
          borderRadius: 2, border: "1px solid #e2e8f0", fontSize: 13, color: "#4a5568",
        }}>
          {item.operating_hours && <p style={{ margin: "0 0 6px" }}>⏰ 운영시간: {item.operating_hours}</p>}
          {item.transport && <p style={{ margin: "0 0 6px" }}>🚌 교통: {item.transport}</p>}
          {item.비고 && item.비고 !== "임시홈페이지" && (
            <p style={{ margin: "0 0 6px", fontStyle: "italic", color: "#718096" }}>ℹ️ {item.비고}</p>
          )}
          <div style={{ display: "flex", gap: 8, marginTop: 10, flexWrap: "wrap" }}>
            {item.홈페이지 && (
              <a href={item.홈페이지} target="_blank" rel="noreferrer" style={{
                padding: "6px 14px", background: "#ebf4ff", color: "#2b6cb0",
                borderRadius: 2, textDecoration: "none", fontSize: 13, fontWeight: 600,
              }}>
                🌐 공식 홈페이지
              </a>
            )}
            {item.lat && (
              <a href={`https://map.naver.com/p/search/${encodeURIComponent(item.명칭)}`}
                target="_blank" rel="noreferrer" style={{
                  padding: "6px 14px", background: "#03c75a", color: "#fff",
                  borderRadius: 2, textDecoration: "none", fontSize: 13, fontWeight: 600,
                }}>
                🗺️ 네이버 지도
              </a>
            )}
            {item.lat && (
              <a href={`https://map.kakao.com/link/search/${encodeURIComponent(item.명칭)}`}
                target="_blank" rel="noreferrer" style={{
                  padding: "6px 14px", background: "#fee500", color: "#3c1e1e",
                  borderRadius: 2, textDecoration: "none", fontSize: 13, fontWeight: 600,
                }}>
                🗺️ 카카오 지도
              </a>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

// ── 구분별 요약 카드 ──────────────────────────────────────────────────────────
function GubunSummaryCard({ gubun, count, selected, onClick }) {
  const gs = GUBUN_STYLE[gubun] || DEFAULT_STYLE;
  return (
    <div onClick={onClick} style={{
      background: selected ? gs.bg : "#fff",
      border: `2px solid ${selected ? gs.badge : "#e2e8f0"}`,
      borderRadius: 2, padding: "14px 16px", cursor: "pointer",
      textAlign: "center", transition: "all 0.15s",
      boxShadow: selected ? `0 0 0 3px ${gs.border}` : "none",
    }}>
      <div style={{ fontSize: 24, marginBottom: 4 }}>{gs.icon}</div>
      <div style={{ fontSize: 14, fontWeight: 800, color: selected ? gs.badge : "#2d3748" }}>
        {gubun}
      </div>
      <div style={{ fontSize: 20, fontWeight: 900, color: selected ? gs.badge : "#4a5568", marginTop: 2 }}>
        {count}
      </div>
      <div style={{ fontSize: 11, color: "#999" }}>개소</div>
    </div>
  );
}

// ── 메인 페이지 ───────────────────────────────────────────────────────────────
export default function NationalCemeteryPage() {
  const navigate = useNavigate();

  const [keyword,    setKeyword]    = useState("");
  const [gubun,      setGubun]      = useState("전체");
  const [region,     setRegion]     = useState("전체");
  const [regions,    setRegions]    = useState(["전체"]);
  const [gubunInfo,  setGubunInfo]  = useState({ gubun_list: [], counts: {}, total: 0 });
  const [items,      setItems]      = useState([]);
  const [loading,    setLoading]    = useState(true);
  const [error,      setError]      = useState("");

  // 초기 로드
  useEffect(() => {
    // 구분 목록
    API.get("/national-cemetery/gubun-list")
      .then(r => setGubunInfo(r.data))
      .catch(() => {});
    // 지역 목록
    API.get("/national-cemetery/regions")
      .then(r => setRegions(["전체", ...(r.data.regions || [])]))
      .catch(() => {});
    // 전체 목록
    doSearch("", "전체", "전체");
  }, []);

  const doSearch = useCallback(async (kw, gb, reg) => {
    setLoading(true); setError("");
    try {
      const params = {};
      if (kw)  params.keyword = kw;
      if (gb && gb !== "전체") params.gubun = gb;
      if (reg && reg !== "전체") params.region = reg;
      const res = await API.get("/national-cemetery/search", { params });
      setItems(res.data.items || []);
    } catch {
      setError("데이터를 불러오지 못했습니다.");
    } finally {
      setLoading(false);
    }
  }, []);

  const handleGubunClick = (g) => {
    const next = g === gubun ? "전체" : g;
    setGubun(next);
    doSearch(keyword, next, region);
  };

  const handleSearch = (e) => {
    e?.preventDefault();
    doSearch(keyword, gubun, region);
  };

  const handleReset = () => {
    setKeyword(""); setGubun("전체"); setRegion("전체");
    doSearch("", "전체", "전체");
  };

  return (
    <div style={{ minHeight: "100vh", background: "#f0f4f8", padding: "24px 16px" }}>
      <div style={{ maxWidth: 900, margin: "0 auto" }}>

        {/* 헤더 */}
        <div style={{
          background: "linear-gradient(135deg, #1a365d 0%, #2a4a7f 100%)",
          borderRadius: 2, padding: "28px 30px", marginBottom: 24, color: "#fff",
        }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
            <div>
              <h1 style={{ fontSize: 24, fontWeight: 900, margin: "0 0 6px" }}>
                🏛️ 국립묘지 현황
              </h1>
              <p style={{ margin: 0, opacity: 0.85, fontSize: 14 }}>
                국가보훈부 공공데이터포털 승인 API — 전국 {gubunInfo.total}개 국립묘지
              </p>
            </div>
            <button onClick={() => navigate(-1)} style={{
              background: "rgba(255,255,255,0.2)", border: "none", color: "#fff",
              borderRadius: 2, padding: "8px 16px", cursor: "pointer", fontSize: 14, fontWeight: 600,
            }}>
              ← 돌아가기
            </button>
          </div>
        </div>

        {/* 구분별 요약 카드 */}
        <div style={{
          display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 12, marginBottom: 20,
        }}>
          {gubunInfo.gubun_list.map(g => (
            <GubunSummaryCard
              key={g}
              gubun={g}
              count={gubunInfo.counts[g] || 0}
              selected={gubun === g}
              onClick={() => handleGubunClick(g)}
            />
          ))}
        </div>

        {/* 검색 폼 */}
        <form onSubmit={handleSearch} style={{
          background: "#fff", borderRadius: 2, padding: "20px 22px",
          marginBottom: 20, boxShadow: "0 2px 10px rgba(0,0,0,0.05)",
          border: "1px solid #e2e8f0",
        }}>
          <div style={{ display: "grid", gridTemplateColumns: "1fr auto auto", gap: 12 }}>
            {/* 키워드 */}
            <input
              type="text" value={keyword} onChange={e => setKeyword(e.target.value)}
              placeholder="🔍 시설명, 지역 검색..."
              style={{
                padding: "10px 16px", borderRadius: 2,
                border: "1.5px solid #e2e8f0", fontSize: 14,
              }}
            />

            {/* 지역 */}
            <select value={region} onChange={e => { setRegion(e.target.value); doSearch(keyword, gubun, e.target.value); }}
              style={{
                padding: "10px 12px", borderRadius: 2,
                border: "1.5px solid #e2e8f0", fontSize: 14,
                background: "#fff", cursor: "pointer",
              }}
            >
              {regions.map(r => <option key={r} value={r}>{r}</option>)}
            </select>

            {/* 버튼 */}
            <div style={{ display: "flex", gap: 8 }}>
              <button type="submit" disabled={loading} style={{
                padding: "10px 20px", background: "#1a365d", color: "#fff",
                border: "none", borderRadius: 2, fontSize: 14, fontWeight: 700, cursor: "pointer",
              }}>
                검색
              </button>
              <button type="button" onClick={handleReset} style={{
                padding: "10px 16px", background: "none",
                border: "1.5px solid #e2e8f0", borderRadius: 2,
                fontSize: 14, cursor: "pointer", color: "#555",
              }}>
                초기화
              </button>
            </div>
          </div>

          {/* 구분 탭 (선택된 구분 표시) */}
          {gubun !== "전체" && (
            <div style={{ marginTop: 10, fontSize: 13, color: "#4a5568" }}>
              필터: <strong style={{ color: GUBUN_STYLE[gubun]?.badge || "#4a5568" }}>
                {GUBUN_STYLE[gubun]?.icon} {gubun}
              </strong>
              <button onClick={() => { setGubun("전체"); doSearch(keyword, "전체", region); }}
                style={{ marginLeft: 8, background: "none", border: "none", cursor: "pointer", fontSize: 12, color: "#999" }}>
                ✕ 해제
              </button>
            </div>
          )}
        </form>

        {/* 에러 */}
        {error && (
          <div style={{
            padding: "12px 18px", borderRadius: 2, marginBottom: 16,
            background: "#fff5f5", border: "1px solid #fed7d7", color: "#9b2c2c", fontSize: 14,
          }}>
            ⚠️ {error}
          </div>
        )}

        {/* 결과 헤더 */}
        {!loading && (
          <div style={{
            display: "flex", justifyContent: "space-between", alignItems: "center",
            marginBottom: 12, fontSize: 14, color: "#4a5568",
          }}>
            <span>
              {gubun !== "전체" && (
                <span style={{
                  marginRight: 8, padding: "2px 10px", borderRadius: 2, fontSize: 12,
                  background: (GUBUN_STYLE[gubun] || DEFAULT_STYLE).bg,
                  color: (GUBUN_STYLE[gubun] || DEFAULT_STYLE).badge,
                  border: `1px solid ${(GUBUN_STYLE[gubun] || DEFAULT_STYLE).border}`,
                }}>
                  {(GUBUN_STYLE[gubun] || DEFAULT_STYLE).icon} {gubun}
                </span>
              )}
              총 <strong>{items.length}</strong>개 시설
            </span>
            <span style={{ fontSize: 12, color: "#999" }}>
              📊{" "}
              <a href="https://www.data.go.kr" target="_blank" rel="noreferrer"
                style={{ color: "#3182ce", textDecoration: "none" }}>공공데이터포털</a>
              {" "}· 국가보훈부 (2025-05-28 기준)
            </span>
          </div>
        )}

        {/* 목록 */}
        {loading ? (
          <div style={{ textAlign: "center", padding: "60px 0", color: "#718096" }}>
            <div style={{ fontSize: 36, marginBottom: 12 }}>⏳</div>
            <p>불러오는 중...</p>
          </div>
        ) : items.length === 0 ? (
          <div style={{ textAlign: "center", padding: "60px 0", color: "#718096" }}>
            <div style={{ fontSize: 40, marginBottom: 12 }}>🔍</div>
            <p>검색 결과가 없습니다.</p>
          </div>
        ) : (
          items.map(item => <CemeteryCard key={item.id || item.명칭} item={item} />)
        )}

        {/* 안내 */}
        <div style={{
          marginTop: 24, padding: "16px 20px", borderRadius: 2,
          background: "#ebf8ff", border: "1px solid #bee3f8", fontSize: 13, color: "#2c5282",
        }}>
          <strong>📌 안장 신청 안내</strong><br />
          국립묘지 안장 신청 및 상세 정보는{" "}
          <a href="https://www.ncmis.go.kr" target="_blank" rel="noreferrer" style={{ color: "#2b6cb0" }}>
            국립묘지관리원 공식 홈페이지
          </a>를 이용하세요.
          공공데이터 API 연동으로 최신 현황을 제공합니다.
        </div>
      </div>
    </div>
  );
}
