/**
 * InlineCemeterySearch.js
 * service 탭 - 추모 장소 통합 검색
 * 국립묘지(국가보훈부 공공데이터 API) + 장례식장(보건복지부 공공데이터 API)
 */
import { useState, useEffect, useCallback } from "react";
import { API_BASE_URL } from "../config";

const API_BASE = String(API_BASE_URL || "/api").replace(/\/$/, "");

const GUBUN_STYLE = {
  "현충원":   { icon: "🏛️", bg: "#ebf4ff", color: "#2b6cb0", border: "#bee3f8" },
  "호국원":   { icon: "🎖️", bg: "#f0fff4", color: "#276749", border: "#c6f6d5" },
  "민주묘지": { icon: "✊",  bg: "#fff5f5", color: "#9b2c2c", border: "#fed7d7" },
  "선열공원": { icon: "🌸", bg: "#faf5ff", color: "#553c9a", border: "#e9d8fd" },
};
const CAT_STYLE = {
  "공공":   { bg: "#ebf4ff", color: "#2b6cb0" },
  "민간":   { bg: "#fff5f5", color: "#9b2c2c" },
  "지자체": { bg: "#f0fff4", color: "#276749" },
};

function mapCemeteryItem(item) {
  return {
    id: item.id || item.명칭,
    name: item.명칭 || item.name || "",
    category: "공공",
    gubun: item.구분 || item.gubun || "",
    region: item.region || "",
    sigungu: item.sigungu || "",
    address: item.address || "",
    phone: item.전화번호 || item.phone || "",
    lat: item.lat,
    lng: item.lng,
    website: item.홈페이지 || item.website || "",
    source: "national-cemetery-api",
  };
}

function mapFuneralItem(item) {
  const gubun = item.gubun || "";
  const category = gubun.includes("공설") ? "지자체" : "민간";
  return {
    id: `FF-${item.fcltNm}-${item.ctpv || ""}`,
    name: item.fcltNm || "",
    category,
    gubun: gubun || (category === "지자체" ? "공설" : "사설"),
    region: item.ctpv || "",
    sigungu: item.sigungu || "",
    address: item.addr || "",
    phone: item.telno || "",
    lat: null,
    lng: null,
    website: item.homepageUrl || "",
    source: "funeral-facility-api",
  };
}

function PlaceCard({ item, onSelect }) {
  const [open, setOpen] = useState(false);
  const gs = GUBUN_STYLE[item.gubun] || { icon: "🏛️", bg: "#f7fafc", color: "#4a5568" };
  const cs = CAT_STYLE[item.category] || { bg: "#f7fafc", color: "#4a5568" };
  const addrText = item.address || [(item.region || ""), (item.sigungu || "")].filter(Boolean).join(" ");
  const gubunLabel = item.category + (item.gubun ? " · " + item.gubun : "");

  return (
    <div style={{
      background: "#fff", border: "1.5px solid #e8ecf0", borderRadius: 2,
      padding: "14px 16px", marginBottom: 10,
      boxShadow: "0 1px 6px rgba(0,0,0,0.04)",
    }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 8 }}>
        <div style={{ flex: 1 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 3 }}>
            <span style={{ fontSize: 16 }}>{gs.icon}</span>
            <strong style={{ fontSize: 15, color: "#1a365d" }}>{item.name}</strong>
          </div>
          {addrText && (
            <p style={{ margin: 0, fontSize: 12, color: "#718096" }}>{"📍 " + addrText.trim()}</p>
          )}
        </div>
        <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: 4, marginLeft: 10, flexShrink: 0 }}>
          <span style={{ padding: "2px 10px", borderRadius: 2, fontSize: 11, fontWeight: 700, background: cs.bg, color: cs.color }}>
            {gubunLabel}
          </span>
          {item.phone && (
            <a href={"tel:" + item.phone} style={{ fontSize: 12, color: "#4a5568", textDecoration: "none" }}>
              {"📞 " + item.phone}
            </a>
          )}
        </div>
      </div>

      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        <button className="secondary-button small-button" onClick={() => onSelect && onSelect(item)}>
          📌 위치로 선택
        </button>
        <button
          onClick={() => setOpen((o) => !o)}
          style={{ background: "none", border: "none", cursor: "pointer", fontSize: 12, color: "#3182ce", padding: 0, fontWeight: 600 }}
        >
          {open ? "▲ 닫기" : "▼ 상세"}
        </button>
        {item.name && (
          <a
            href={"https://map.naver.com/p/search/" + encodeURIComponent(item.name)}
            target="_blank" rel="noreferrer"
            style={{ fontSize: 12, color: "#03c75a", fontWeight: 600, textDecoration: "none" }}
          >
            🗺️ 지도
          </a>
        )}
      </div>

      {open && (
        <div style={{ marginTop: 10, paddingTop: 10, borderTop: "1px solid #edf2f7", fontSize: 12, color: "#4a5568", lineHeight: 1.6 }}>
          {item.website && (
            <div>홈페이지: <a href={item.website} target="_blank" rel="noreferrer">{item.website}</a></div>
          )}
          <div>데이터: {item.source === "national-cemetery-api" ? "국가보훈부 국립묘지 API" : "보건복지부 장례식장 API"}</div>
        </div>
      )}
    </div>
  );
}

export default function InlineCemeterySearch({ onSelect }) {
  const [keyword, setKeyword] = useState("");
  const [mainCat, setMainCat] = useState("전체");
  const [gubun, setGubun] = useState("");
  const [ffGubun, setFfGubun] = useState("");
  const [region, setRegion] = useState("전체");
  const [regions, setRegions] = useState(["전체"]);
  const [gubunInfo, setGubunInfo] = useState({ gubun_list: [], counts: {} });
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [sourceNote, setSourceNote] = useState("");

  const doSearch = useCallback(async (cat, gb, ffGb, reg, kw) => {
    setLoading(true);
    try {
      const tasks = [];
      const wantNc = cat === "전체" || cat === "국립묘지";
      const wantFf = cat === "전체" || cat === "장례식장";

      if (wantNc) {
        const p = new URLSearchParams();
        if (kw) p.set("keyword", kw);
        if (gb) p.set("gubun", gb);
        if (reg && reg !== "전체") p.set("region", reg);
        tasks.push(
          fetch(`${API_BASE}/national-cemetery/search?${p}`)
            .then((r) => r.json())
            .then((d) => (d.items || []).map(mapCemeteryItem))
            .catch(() => [])
        );
      } else {
        tasks.push(Promise.resolve([]));
      }

      if (wantFf) {
        const p = new URLSearchParams();
        if (kw) p.set("q", kw);
        if (reg && reg !== "전체") p.set("ctpv", reg);
        if (ffGb) p.set("gubun", ffGb);
        p.set("size", "50");
        tasks.push(
          fetch(`${API_BASE}/funeral-facilities/search?${p}`)
            .then((r) => r.json())
            .then((d) => (d.items || []).map(mapFuneralItem))
            .catch(() => [])
        );
      } else {
        tasks.push(Promise.resolve([]));
      }

      const [nc, ff] = await Promise.all(tasks);
      let all = [...nc, ...ff];
      if (cat === "장례식장" && ffGb) {
        const lbl = ffGb === "공설" ? "지자체" : "민간";
        all = all.filter((i) => i.category === lbl);
      }
      setItems(all);
      setSourceNote(
        cat === "국립묘지"
          ? "국가보훈부 국립묘지 공공 API"
          : cat === "장례식장"
            ? "보건복지부 장례식장 공공 API"
            : "국립묘지·장례식장 공공 API 통합"
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetch(`${API_BASE}/national-cemetery/gubun-list`)
      .then((r) => r.json())
      .then((gi) => setGubunInfo(gi))
      .catch(() => {});
    fetch(`${API_BASE}/national-cemetery/regions`)
      .then((r) => r.json())
      .then((ri) => setRegions(["전체", ...(ri.regions || [])]))
      .catch(() => {});
    doSearch("전체", "", "", "전체", "");
  }, [doSearch]);

  const MAIN_TABS = [
    { key: "전체", label: "전체" },
    { key: "국립묘지", label: "🏛️ 국립묘지" },
    { key: "장례식장", label: "🏥 장례식장" },
  ];
  const FF_TABS = [
    { key: "", label: "전체" },
    { key: "공설", label: "🏥 지자체(공설)" },
    { key: "사설", label: "🏢 민간(사설)" },
  ];

  const handleMainCat = (cat) => {
    setMainCat(cat); setGubun(""); setFfGubun("");
    doSearch(cat, "", "", region, keyword);
  };
  const handleGubunTab = (g) => {
    const next = gubun === g ? "" : g;
    setGubun(next);
    doSearch("국립묘지", next, "", region, keyword);
  };
  const handleFfTab = (g) => {
    const next = ffGubun === g ? "" : g;
    setFfGubun(next);
    doSearch("장례식장", "", next, region, keyword);
  };
  const handleRegion = (reg) => {
    setRegion(reg);
    doSearch(mainCat, gubun, ffGubun, reg, keyword);
  };
  const handleReset = () => {
    setKeyword(""); setMainCat("전체"); setGubun(""); setFfGubun(""); setRegion("전체");
    doSearch("전체", "", "", "전체", "");
  };

  return (
    <div>
      <div style={{ display: "flex", gap: 8, marginBottom: 10, flexWrap: "wrap" }}>
        {MAIN_TABS.map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => handleMainCat(tab.key)}
            className={mainCat === tab.key ? "primary-button small-button" : "secondary-button small-button"}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {mainCat === "국립묘지" && (
        <div style={{ display: "flex", gap: 6, marginBottom: 10, flexWrap: "wrap" }}>
          {(gubunInfo.gubun_list || ["현충원", "호국원", "민주묘지", "선열공원"]).map((g) => (
            <button
              key={g}
              type="button"
              onClick={() => handleGubunTab(g)}
              className={gubun === g ? "primary-button small-button" : "secondary-button small-button"}
            >
              {g}{gubunInfo.counts?.[g] != null ? ` (${gubunInfo.counts[g]})` : ""}
            </button>
          ))}
        </div>
      )}

      {mainCat === "장례식장" && (
        <div style={{ display: "flex", gap: 6, marginBottom: 10, flexWrap: "wrap" }}>
          {FF_TABS.map((tab) => (
            <button
              key={tab.key || "all"}
              type="button"
              onClick={() => handleFfTab(tab.key)}
              className={ffGubun === tab.key ? "primary-button small-button" : "secondary-button small-button"}
            >
              {tab.label}
            </button>
          ))}
        </div>
      )}

      <div style={{ display: "flex", gap: 8, marginBottom: 8, flexWrap: "wrap" }}>
        <input
          value={keyword}
          onChange={(e) => setKeyword(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter") doSearch(mainCat, gubun, ffGubun, region, keyword); }}
          placeholder="시설명·지역 검색"
          style={{ flex: 1, minWidth: 160, padding: "8px 12px", borderRadius: 2, border: "1px solid #e2e8f0" }}
        />
        <select value={region} onChange={(e) => handleRegion(e.target.value)} style={{ padding: "8px 10px", borderRadius: 2 }}>
          {regions.map((r) => <option key={r} value={r}>{r}</option>)}
        </select>
        <button type="button" className="primary-button small-button" onClick={() => doSearch(mainCat, gubun, ffGubun, region, keyword)}>검색</button>
        <button type="button" className="secondary-button small-button" onClick={handleReset}>초기화</button>
      </div>

      <p style={{ margin: "0 0 10px", fontSize: 11, color: "#718096" }}>
        {sourceNote || "공공 API"} · {loading ? "불러오는 중..." : `${items.length}건`}
      </p>

      {loading ? (
        <div style={{ padding: 24, textAlign: "center", color: "#a0aec0" }}>검색 중...</div>
      ) : items.length === 0 ? (
        <div style={{ padding: 24, textAlign: "center", color: "#a0aec0" }}>검색 결과가 없습니다.</div>
      ) : (
        items.map((item) => <PlaceCard key={item.id || item.name} item={item} onSelect={onSelect} />)
      )}
    </div>
  );
}
