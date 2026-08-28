/**
 * KakaoMapView — OpenStreetMap + Leaflet 지도 컴포넌트
 * - API 키 불필요, 완전 무료
 * - 주소 → 좌표: Nominatim API (OSM), 다단계 fallback
 * - 지도: Leaflet + OpenStreetMap 타일
 * - 일반/위성 레이어 전환 지원
 */
import { useEffect, useRef, useState } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";

// Leaflet 기본 마커 아이콘 경로 수정 (CRA 빌드 이슈)
delete L.Icon.Default.prototype._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png",
  iconUrl:       "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png",
  shadowUrl:     "https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png",
});

// 타일 레이어 정의
const TILES = {
  normal: {
    url: "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",
    attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
    maxZoom: 19,
  },
  satellite: {
    url: "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
    attribution: "© Esri, Maxar, GeoEye",
    maxZoom: 18,
  },
};

// 주소 정규화 — 쉼표 뒤 부가설명, 괄호 내용 제거
function cleanAddress(addr) {
  if (!addr) return "";
  return addr
    .replace(/,.*$/g, "")          // 쉼표 이후 제거 (예: ,은하수공원 (산울동))
    .replace(/\(.*?\)/g, "")       // 괄호 내용 제거
    .replace(/\s+/g, " ")
    .trim();
}

// Nominatim 지오코딩 (캐시 포함)
const _geocodeCache = {};
async function nominatim(q) {
  if (!q) return null;
  if (_geocodeCache[q]) return _geocodeCache[q];
  const url = `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(q)}&countrycodes=kr&limit=1`;
  try {
    const res = await fetch(url, { headers: { "User-Agent": "eruso-kiosk/1.0", "Accept-Language": "ko" } });
    const data = await res.json();
    if (data && data[0]) {
      const result = { lat: parseFloat(data[0].lat), lng: parseFloat(data[0].lon) };
      _geocodeCache[q] = result;
      return result;
    }
  } catch { /* ignore */ }
  return null;
}

// 다단계 geocode: 주소 정규화 → 장소명+시도 → 시도만
async function geocodeWithFallback(placeName, address) {
  const addrClean = cleanAddress(address);

  // 1) 정규화된 주소
  if (addrClean) {
    const r = await nominatim(addrClean);
    if (r) return r;
  }

  // 2) 장소명
  if (placeName) {
    const r = await nominatim(placeName);
    if (r) return r;
  }

  // 3) 장소명 + 시도 (주소 첫 단어)
  if (placeName && addrClean) {
    const sido = addrClean.split(" ")[0];
    const r = await nominatim(`${placeName} ${sido}`);
    if (r) return r;
  }

  // 4) 시도 + 도로명 (주소 앞 2단어)
  if (addrClean) {
    const parts = addrClean.split(" ").slice(0, 3).join(" ");
    const r = await nominatim(parts);
    if (r) return r;
  }

  return null;
}

function KakaoMapView({ placeName, address, lat, lng, height = "400px" }) {
  const mapContainerRef = useRef(null);
  const mapRef          = useRef(null);
  const tileLayerRef    = useRef(null);

  const [status,   setStatus]   = useState("loading");
  const [tileMode, setTileMode] = useState("normal");
  const [errMsg,   setErrMsg]   = useState("");

  const naverUrl = `https://map.naver.com/p/search/${encodeURIComponent(placeName || address || "")}`;
  const kakaoUrl = `https://map.kakao.com/link/search/${encodeURIComponent(placeName || address || "")}`;

  // 지도 초기화
  useEffect(() => {
    if (!mapContainerRef.current) return;
    let cancelled = false;

    async function init() {
      try {
        // 좌표 결정
        let centerLat = Number(lat) || 0;
        let centerLng = Number(lng) || 0;

        if (!centerLat || !centerLng) {
          const coord = await geocodeWithFallback(placeName, address);
          if (coord) { centerLat = coord.lat; centerLng = coord.lng; }
        }

        if (!centerLat || !centerLng) {
          if (!cancelled) { setStatus("error"); setErrMsg("위치를 찾을 수 없습니다"); }
          return;
        }

        if (cancelled) return;

        // Leaflet 지도 생성
        const map = L.map(mapContainerRef.current, {
          center: [centerLat, centerLng],
          zoom: 15,
          zoomControl: true,
          attributionControl: false,
        });
        mapRef.current = map;

        const tile = L.tileLayer(TILES.normal.url, {
          attribution: TILES.normal.attribution,
          maxZoom: TILES.normal.maxZoom,
        }).addTo(map);
        tileLayerRef.current = tile;

        const marker = L.marker([centerLat, centerLng]).addTo(map);
        if (placeName) {
          marker.bindPopup(
            `<div style="font-size:13px;font-weight:700;color:#1a365d;white-space:nowrap;">📍 ${placeName}</div>`,
            { offset: [0, -10] }
          ).openPopup();
        }

        if (!cancelled) setStatus("ready");
      } catch (e) {
        if (!cancelled) { setStatus("error"); setErrMsg(e.message || "지도 오류"); }
      }
    }

    init();
    return () => {
      cancelled = true;
      if (mapRef.current) { mapRef.current.remove(); mapRef.current = null; }
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [placeName, address, lat, lng]);

  // 일반/위성 전환
  useEffect(() => {
    if (!mapRef.current || !tileLayerRef.current) return;
    tileLayerRef.current.setUrl(TILES[tileMode].url);
  }, [tileMode]);

  if (!placeName && !address) {
    return (
      <div style={{
        height: "140px", background: "#f8fafc", borderRadius: 2,
        border: "1.5px dashed #e2e8f0",
        display: "flex", alignItems: "center", justifyContent: "center",
        flexDirection: "column", gap: 8, color: "#a0aec0",
      }}>
        <span style={{ fontSize: 28 }}>🗺️</span>
        <p style={{ margin: 0, fontSize: 12 }}>장소를 선택하면 지도가 표시됩니다</p>
      </div>
    );
  }

  return (
    <div style={{ width: "100%", borderRadius: 2, overflow: "hidden", border: "1.5px solid #e2e8f0" }}>

      {/* 헤더 */}
      <div style={{
        padding: "8px 12px", background: "#1a365d", color: "#fff",
        display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8,
        fontSize: 13, fontWeight: 700,
      }}>
        <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
          📍 {placeName || address}
        </span>
        <div style={{ display: "flex", gap: 6, flexShrink: 0 }}>
          <button
            onClick={() => setTileMode(m => m === "normal" ? "satellite" : "normal")}
            style={{
              padding: "3px 10px", borderRadius: 2, fontSize: 11, fontWeight: 700,
              border: "none", cursor: "pointer",
              background: tileMode === "satellite" ? "#f6c90e" : "#e2e8f0",
              color: tileMode === "satellite" ? "#3c1e1e" : "#2d3748",
            }}
          >
            {tileMode === "normal" ? "🛰️ 위성" : "🗺️ 일반"}
          </button>
          <a href={naverUrl} target="_blank" rel="noreferrer" style={{
            padding: "3px 10px", background: "#03c75a", color: "#fff",
            borderRadius: 2, fontSize: 11, fontWeight: 700, textDecoration: "none",
          }}>네이버 ↗</a>
          <a href={kakaoUrl} target="_blank" rel="noreferrer" style={{
            padding: "3px 10px", background: "#fee500", color: "#3c1e1e",
            borderRadius: 2, fontSize: 11, fontWeight: 700, textDecoration: "none",
          }}>카카오 ↗</a>
        </div>
      </div>

      {/* 지도 컨테이너 */}
      <div style={{ position: "relative", width: "100%", height }}>
        <div ref={mapContainerRef} style={{ width: "100%", height: "100%" }} />

        {status === "loading" && (
          <div style={{
            position: "absolute", inset: 0, background: "#f8fafc", zIndex: 1000,
            display: "flex", flexDirection: "column",
            alignItems: "center", justifyContent: "center", gap: 10,
          }}>
            <div style={{
              width: 28, height: 28, border: "3px solid #e2e8f0",
              borderTopColor: "#1a365d", borderRadius: "50%",
              animation: "lf-spin 0.8s linear infinite",
            }} />
            <p style={{ margin: 0, fontSize: 12, color: "#a0aec0" }}>위치 검색 중…</p>
            <style>{`@keyframes lf-spin{to{transform:rotate(360deg)}}`}</style>
          </div>
        )}

        {status === "error" && (
          <div style={{
            position: "absolute", inset: 0, background: "#f8fafc", zIndex: 1000,
            display: "flex", flexDirection: "column",
            alignItems: "center", justifyContent: "center", gap: 10, padding: 20,
            textAlign: "center",
          }}>
            <span style={{ fontSize: 28 }}>🗺️</span>
            <p style={{ margin: "0 0 4px", fontSize: 12, color: "#718096" }}>
              {placeName && <strong style={{ display: "block", color: "#2d3748" }}>{placeName}</strong>}
              {errMsg}
            </p>
            <div style={{ display: "flex", gap: 8 }}>
              <a href={naverUrl} target="_blank" rel="noreferrer" style={{
                padding: "7px 14px", background: "#03c75a", color: "#fff",
                borderRadius: 2, fontSize: 12, fontWeight: 700, textDecoration: "none",
              }}>네이버 지도 ↗</a>
              <a href={kakaoUrl} target="_blank" rel="noreferrer" style={{
                padding: "7px 14px", background: "#fee500", color: "#3c1e1e",
                borderRadius: 2, fontSize: 12, fontWeight: 700, textDecoration: "none",
              }}>카카오맵 ↗</a>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default KakaoMapView;
