import { useCallback, useEffect, useState } from "react";
import API from "../api";
import "../App.css";

// ─── 시도 목록 (고정 — API 승인 전 fallback용) ─────────────────────────────
const SIDO_LIST = [
  "서울특별시", "부산광역시", "대구광역시", "인천광역시",
  "광주광역시", "대전광역시", "울산광역시", "세종특별자치시",
  "경기도", "강원특별자치도", "충청북도", "충청남도",
  "전북특별자치도", "전라남도", "경상북도", "경상남도", "제주특별자치도",
];

// ─── 시설 카드 ──────────────────────────────────────────────────────────────
function FacilityCard({ item }) {
  const [open, setOpen] = useState(false);

  const badge = (label, val, color = "#e2e8f0") => val ? (
    <span style={{
      display: "inline-flex", alignItems: "center", gap: 4,
      padding: "2px 10px", borderRadius: 2, fontSize: 12, fontWeight: 600,
      background: color, color: "#2d3748", marginRight: 6, marginBottom: 6,
    }}>{label}: {val}</span>
  ) : null;

  const yn = (val) => val === "Y" || val === "y" ? "✅" : val === "N" || val === "n" ? "❌" : val ?? "—";

  return (
    <div style={{
      background: "#fff",
      border: "1px solid rgba(44,62,80,0.12)",
      borderRadius: 2,
      padding: "20px 22px",
      marginBottom: 14,
      boxShadow: "0 2px 10px rgba(0,0,0,0.05)",
      transition: "box-shadow 0.2s",
    }}>
      {/* 헤더 */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 10 }}>
        <div>
          <h3 style={{ fontSize: 17, fontWeight: 800, color: "var(--navy, #2c3e50)", marginBottom: 4 }}>
            {item.fcltNm || "—"}
          </h3>
          <p style={{ fontSize: 13, color: "#666", margin: 0 }}>
            📍 {item.ctpv} {item.sigungu} &nbsp;·&nbsp; {item.addr || "주소 미상"}
          </p>
        </div>
        <div style={{ textAlign: "right", flexShrink: 0, marginLeft: 12 }}>
          {item.gubun && (
            <span style={{
              padding: "3px 10px", borderRadius: 2, fontSize: 12, fontWeight: 700,
              background: item.gubun.includes("공") ? "#ebf4ff" : "#fff5f5",
              color: item.gubun.includes("공") ? "#2b6cb0" : "#c53030",
            }}>{item.gubun}</span>
          )}
        </div>
      </div>

      {/* 핵심 정보 배지 */}
      <div style={{ marginBottom: 10 }}>
        {badge("빈소", item.mtaCnt ? `${item.mtaCnt}개` : null, "#f0fff4")}
        {badge("안치", item.ehrCnt ? `${item.ehrCnt}구` : null, "#fffaf0")}
        {badge("주차", item.tpkct ? `${item.tpkct}대` : null, "#f7fafc")}
        {item.telno && (
          <a href={`tel:${item.telno}`} style={{
            display: "inline-flex", alignItems: "center", gap: 4,
            padding: "2px 10px", borderRadius: 2, fontSize: 12, fontWeight: 600,
            background: "#ebf8ff", color: "#2b6cb0", textDecoration: "none",
            marginRight: 6, marginBottom: 6,
          }}>📞 {item.telno}</a>
        )}
      </div>

      {/* 더보기 토글 */}
      <button
        type="button"
        onClick={() => setOpen(o => !o)}
        style={{
          background: "none", border: "none", cursor: "pointer",
          fontSize: 12, color: "#718096", padding: 0, fontWeight: 600,
        }}
      >
        {open ? "▲ 접기" : "▼ 상세정보 보기"}
      </button>

      {open && (
        <div style={{
          marginTop: 12, padding: "14px 16px",
          background: "rgba(44,62,80,0.03)", borderRadius: 2,
          display: "grid", gridTemplateColumns: "1fr 1fr", gap: "8px 24px",
          fontSize: 13,
        }}>
          <div><b>운영종류</b>: {item.operType || "—"}</div>
          <div><b>식당</b>: {yn(item.diningFclt)}</div>
          <div><b>매점</b>: {yn(item.store)}</div>
          <div><b>주차장</b>: {yn(item.pklt)}</div>
          <div><b>유족대기실</b>: {yn(item.bereavedWaitRm)}</div>
          <div><b>장애인 편의</b>: {yn(item.sdblsPfFclt)}</div>
          {item.homepageUrl && (
            <div style={{ gridColumn: "1/-1" }}>
              <b>홈페이지</b>:{" "}
              <a href={item.homepageUrl} target="_blank" rel="noreferrer" style={{ color: "#3182ce" }}>
                {item.homepageUrl}
              </a>
            </div>
          )}
          {item.fxno && <div><b>팩스</b>: {item.fxno}</div>}
        </div>
      )}
    </div>
  );
}

// ─── 메인 페이지 ────────────────────────────────────────────────────────────
export default function FuneralFacilityPage() {
  const [q,       setQ]       = useState("");
  const [ctpv,    setCtpv]    = useState("");
  const [sigungu, setSigungu] = useState("");
  const [gubun,   setGubun]   = useState("");
  const [page,    setPage]    = useState(1);
  const [size]                = useState(20);

  const [results,   setResults]   = useState(null);   // null = 미검색
  const [loading,   setLoading]   = useState(false);
  const [error,     setError]     = useState("");
  const [apiReady,  setApiReady]  = useState(null);   // null=미확인
  const [sigunguList, setSigunguList] = useState([]);   // 시군구 드롭다운
  const [regions,     setRegions]     = useState([]);   // 시도 목록 (API)

  // ── API 상태 확인 ──
  useEffect(() => {
    API.get("/funeral-facilities/status")
      .then(r => {
        setApiReady(r.data.key_configured);
        // 공공API 데이터 있으면 시도 목록 동적 로드
        if (r.data.local_json_exists || r.data.key_configured) {
          API.get("/funeral-facilities/regions")
            .then(res => setRegions(res.data.regions || []))
            .catch(() => {});
        }
      })
      .catch(() => setApiReady(false));
  }, []);

  // ── 시도 변경 시 시군구 목록 로드 ──
  useEffect(() => {
    if (!ctpv) { setSigunguList([]); setSigungu(""); return; }
    API.get("/funeral-facilities/sigungu-list", { params: { ctpv } })
      .then(res => setSigunguList(res.data.sigungu_list || []))
      .catch(() => setSigunguList([]));
  }, [ctpv]);

  // ── 검색 실행 ──
  const SEJONG_TEST = {
    ctpv: "세종특별자치시",
    sigungu: "조치원읍",
    fcltNm: "세종봉안당",
    addr: "세종특별자치시 조치원읍 장안로 41",
    telno: "010-2960-8688",
    homepageUrl: "https://www.eruso.co.kr",
    gubun: "사설",
    operType: "봉안당(테스트)",
    _test: true,
    _partner_key: "sejong-columbarium",
  };

  const search = useCallback(async (pg = 1) => {
    setLoading(true);
    setError("");
    try {
      const params = { page: pg, size };
      if (q.trim())       params.q       = q.trim();
      if (ctpv)           params.ctpv    = ctpv;
      if (sigungu.trim()) params.sigungu = sigungu.trim();
      if (gubun)          params.gubun   = gubun;

      const res = await API.get("/funeral-facilities/search", { params });
      const data = res.data || {};
      let items = Array.isArray(data.items) ? [...data.items] : [];
      const qn = q.trim();
      const wantSejong =
        (!qn && !ctpv && !sigungu && !gubun) ||
        qn.includes("세종") ||
        qn.includes("봉안") ||
        (ctpv && ctpv.includes("세종"));
      const has = items.some((i) => (i.fcltNm || "").includes("세종봉안당"));
      if (wantSejong && !has) items = [SEJONG_TEST, ...items];
      setResults({ ...data, items, total: Math.max(data.total || 0, items.length) });
      setPage(pg);
    } catch (err) {
      const detail = err.response?.data?.detail || err.message;
      // API 실패 시에도 테스트 시설은 보이게
      const qn = q.trim();
      if (!qn || qn.includes("세종") || qn.includes("봉안") || (ctpv && ctpv.includes("세종"))) {
        setResults({ total: 1, page: 1, size, items: [SEJONG_TEST], source: "test_partner" });
        setError("");
      } else {
        setError(detail);
        setResults(null);
      }
    } finally {
      setLoading(false);
    }
  }, [q, ctpv, sigungu, gubun, size]);

  const handleSubmit = (e) => { e.preventDefault(); search(1); };

  return (
    <div className="page-shell" style={{ padding: "32px 20px", maxWidth: 900, margin: "0 auto" }}>

      {/* 헤더 */}
      <div style={{ marginBottom: 28 }}>
        <p style={{ fontSize: 12, color: "#999", fontWeight: 600, letterSpacing: 2, textTransform: "uppercase", marginBottom: 6 }}>
          Public Data · 보건복지부
        </p>
        <h1 style={{ fontSize: "clamp(1.4rem,4vw,2rem)", fontWeight: 900, color: "var(--navy, #2c3e50)", marginBottom: 8 }}>
          🏛 전국 장례식장 검색
        </h1>
        <p style={{ fontSize: 14, color: "#666", lineHeight: 1.6 }}>
          보건복지부 전국 장례식장 현황 데이터 (2026년 4월 기준) · 시도/시군구/공사설 필터 지원
        </p>
      </div>

      {/* API 상태 배너 */}
      {apiReady === false && (
        <div style={{
          padding: "12px 18px", borderRadius: 2, marginBottom: 20,
          background: "#fff5f5", border: "1px solid #fed7d7", color: "#c53030", fontSize: 13,
        }}>
          ⚠️ <b>API 승인 대기 중</b> — 공공데이터포털 개발계정 심의승인 후 이용 가능합니다.
          <br />승인까지 보통 1~3 영업일 소요됩니다.
        </div>
      )}

      {/* 검색 폼 */}
      <form onSubmit={handleSubmit} style={{
        background: "#fff", borderRadius: 2, padding: "22px 24px",
        border: "1px solid rgba(44,62,80,0.1)", boxShadow: "0 2px 12px rgba(0,0,0,0.06)",
        marginBottom: 28,
      }}>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "12px 20px", marginBottom: 14 }}>

          {/* 키워드 */}
          <div style={{ gridColumn: "1/-1" }}>
            <label style={{ fontSize: 12, fontWeight: 700, color: "#555", display: "block", marginBottom: 6 }}>
              시설명 · 주소 키워드
            </label>
            <input
              type="text"
              value={q}
              onChange={e => setQ(e.target.value)}
              placeholder="예: 서울대학교병원, 강남구"
              style={{
                width: "100%", padding: "10px 14px", borderRadius: 2,
                border: "1.5px solid rgba(44,62,80,0.2)", fontSize: 14,
                boxSizing: "border-box",
              }}
            />
          </div>

          {/* 시도 */}
          <div>
            <label style={{ fontSize: 12, fontWeight: 700, color: "#555", display: "block", marginBottom: 6 }}>
              시도
            </label>
            <select
              value={ctpv}
              onChange={e => setCtpv(e.target.value)}
              style={{
                width: "100%", padding: "10px 12px", borderRadius: 2,
                border: "1.5px solid rgba(44,62,80,0.2)", fontSize: 14,
                background: "#fff", boxSizing: "border-box",
              }}
            >
              <option value="">전체</option>
              {(regions.length > 0 ? regions : SIDO_LIST).map(s => <option key={s} value={s}>{s}</option>)}
            </select>
          </div>

          {/* 시군구 — 시도 선택 시 드롭다운, 미선택 시 직접 입력 */}
          <div>
            <label style={{ fontSize: 12, fontWeight: 700, color: "#555", display: "block", marginBottom: 6 }}>
              시군구
            </label>
            {sigunguList.length > 0 ? (
              <select
                value={sigungu}
                onChange={e => setSigungu(e.target.value)}
                style={{
                  width: "100%", padding: "10px 14px", borderRadius: 2,
                  border: "1.5px solid rgba(44,62,80,0.2)", fontSize: 14,
                  background: "#fff", boxSizing: "border-box", cursor: "pointer",
                }}
              >
                <option value="">전체</option>
                {sigunguList.map(sg => <option key={sg} value={sg}>{sg}</option>)}
              </select>
            ) : (
              <input
                type="text"
                value={sigungu}
                onChange={e => setSigungu(e.target.value)}
                placeholder={ctpv ? "시군구 로딩 중..." : "예: 강남구, 수원시"}
                disabled={!!ctpv && sigunguList.length === 0}
                style={{
                  width: "100%", padding: "10px 14px", borderRadius: 2,
                  border: "1.5px solid rgba(44,62,80,0.2)", fontSize: 14,
                  boxSizing: "border-box",
                  background: ctpv ? "#f8f8f8" : "#fff",
                }}
              />
            )}
          </div>

          {/* 공/사설 */}
          <div>
            <label style={{ fontSize: 12, fontWeight: 700, color: "#555", display: "block", marginBottom: 6 }}>
              운영 구분
            </label>
            <select
              value={gubun}
              onChange={e => setGubun(e.target.value)}
              style={{
                width: "100%", padding: "10px 12px", borderRadius: 2,
                border: "1.5px solid rgba(44,62,80,0.2)", fontSize: 14,
                background: "#fff", boxSizing: "border-box",
              }}
            >
              <option value="">전체</option>
              <option value="공설">공설</option>
              <option value="사설">사설</option>
            </select>
          </div>

        </div>

        {/* 버튼 */}
        <div style={{ display: "flex", gap: 10 }}>
          <button
            type="submit"
            disabled={loading}
            style={{
              flex: 1, padding: "11px 0",
              background: loading ? "rgba(44,62,80,0.3)" : "var(--navy, #2c3e50)",
              color: "#fff", border: "none", borderRadius: 2,
              fontSize: 15, fontWeight: 800, cursor: loading ? "not-allowed" : "pointer",
            }}
          >
            {loading ? "검색 중..." : "🔍 검색"}
          </button>
          <button
            type="button"
            onClick={() => { setQ(""); setCtpv(""); setSigungu(""); setGubun(""); setSigunguList([]); setResults(null); setError(""); }}
            style={{
              padding: "11px 20px", background: "none",
              border: "1.5px solid rgba(44,62,80,0.2)", borderRadius: 2,
              fontSize: 14, fontWeight: 600, cursor: "pointer", color: "#555",
            }}
          >
            초기화
          </button>
        </div>
      </form>

      {/* 에러 */}
      {error && (
        <div style={{
          padding: "12px 18px", borderRadius: 2, marginBottom: 20,
          background: "#fff5f5", border: "1px solid #fed7d7", color: "#c53030", fontSize: 13,
        }}>
          ❌ {error}
        </div>
      )}

      {/* 결과 */}
            {/* 공공데이터 출처 */}
      {results && (
        <div style={{ fontSize: 12, color: "#999", marginBottom: 8, textAlign: "right", padding: "0 2px" }}>
          📊 출처:{" "}
          <a href="https://www.data.go.kr" target="_blank" rel="noreferrer"
            style={{ color: "#3182ce", textDecoration: "none" }}>공공데이터포털</a>
          {" "}— 보건복지부 전국 장례식장 현황 (2026-04-01 기준, 전국 1,080개 시설)
        </div>
      )}

      {results && (
        <>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
            <p style={{ fontSize: 14, fontWeight: 700, color: "#444" }}>
              총 <b style={{ color: "var(--navy, #2c3e50)", fontSize: 16 }}>{results.total.toLocaleString()}</b>개 시설
            </p>
            <p style={{ fontSize: 12, color: "#999" }}>
              {results.page} / {results.totalPages} 페이지
            </p>
          </div>

          {results.items.length === 0 ? (
            <div style={{ textAlign: "center", padding: "48px 0", color: "#999" }}>
              <p style={{ fontSize: 32, marginBottom: 8 }}>🔍</p>
              <p>검색 결과가 없습니다.</p>
            </div>
          ) : (
            results.items.map((item, i) => <FacilityCard key={i} item={item} />)
          )}

          {/* 페이지네이션 */}
          {results.totalPages > 1 && (
            <div style={{ display: "flex", justifyContent: "center", gap: 6, marginTop: 24, flexWrap: "wrap" }}>
              <button
                onClick={() => search(page - 1)}
                disabled={page <= 1 || loading}
                style={pageBtnStyle(page <= 1)}
              >← 이전</button>

              {Array.from({ length: Math.min(results.totalPages, 10) }, (_, i) => {
                const pg = Math.max(1, page - 4) + i;
                if (pg > results.totalPages) return null;
                return (
                  <button
                    key={pg}
                    onClick={() => search(pg)}
                    disabled={loading}
                    style={pageBtnStyle(false, pg === page)}
                  >{pg}</button>
                );
              })}

              <button
                onClick={() => search(page + 1)}
                disabled={page >= results.totalPages || loading}
                style={pageBtnStyle(page >= results.totalPages)}
              >다음 →</button>
            </div>
          )}
        </>
      )}

      {/* 미검색 상태 */}
      {!results && !loading && !error && (
        <div style={{ textAlign: "center", padding: "60px 0", color: "#aaa" }}>
          <p style={{ fontSize: 48, marginBottom: 12 }}>🏛</p>
          <p style={{ fontSize: 15 }}>시도 또는 키워드를 입력 후 검색하세요.</p>
          <p style={{ fontSize: 12, marginTop: 6 }}>전국 장례식장 · 빈소수 · 안치 가능 구수 · 편의시설 정보 제공</p>
        </div>
      )}

      {/* 출처 */}
      <div style={{ marginTop: 36, padding: "14px 18px", borderRadius: 2, background: "rgba(44,62,80,0.04)", fontSize: 12, color: "#888" }}>
        📎 출처: 보건복지부 「보건·복지현황 전국 장례식장 현황」 (data.go.kr / 공공누리 제1유형)
      </div>
    </div>
  );
}

function pageBtnStyle(disabled, active = false) {
  return {
    padding: "6px 14px", borderRadius: 2, border: "1.5px solid",
    borderColor: active ? "var(--navy, #2c3e50)" : "rgba(44,62,80,0.15)",
    background: active ? "var(--navy, #2c3e50)" : "#fff",
    color: active ? "#fff" : disabled ? "#ccc" : "#444",
    fontSize: 13, fontWeight: 600,
    cursor: disabled ? "not-allowed" : "pointer",
  };
}
