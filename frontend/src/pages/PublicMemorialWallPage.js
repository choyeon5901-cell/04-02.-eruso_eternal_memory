/**
 * 공개추모관 분할 보기
 * - 기본·최대 16분할(4×4), 4·9도 선택 가능
 * - 칸 클릭 → 공개추모관 크게보기, 뒤로 → 같은 분할·페이지로 복귀
 */
import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { API_BASE_URL, getBackendAssetUrl } from "../config";

const SPLIT_MODES = [
  { id: 4, cols: 2, rows: 2, label: "4분할" },
  { id: 9, cols: 3, rows: 3, label: "9분할" },
  { id: 16, cols: 4, rows: 4, label: "16분할" },
];

function roomTitle(room) {
  const name = room?.title || room?.memorial_name || "";
  return name ? String(name).trim() : "추모관";
}

function roomThumb(room) {
  return getBackendAssetUrl(room?.bg_image_url || room?.image_url || "");
}

function roomDates(room) {
  const b = room?.deceased_birth_date;
  const d = room?.deceased_death_date;
  if (!b && !d) return "";
  return [b, d].filter(Boolean).join(" – ");
}

export default function PublicMemorialWallPage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const initialSplit = Number(searchParams.get("split")) || 16;
  const mode = SPLIT_MODES.find((m) => m.id === initialSplit) || SPLIT_MODES[2];
  const initialPage = Math.max(0, Number(searchParams.get("page")) || 0);

  const [rooms, setRooms] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(initialPage);

  const perPage = mode.id;

  const load = useCallback(async (q = "") => {
    setLoading(true);
    setError("");
    try {
      const qs = q.trim() ? `?q=${encodeURIComponent(q.trim())}` : "";
      const base = String(API_BASE_URL || "/api").replace(/\/$/, "");
      const res = await fetch(`${base}/memorial-rooms/public${qs}`, {
        signal: AbortSignal.timeout(12000),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      const list = Array.isArray(data) ? data : (data.items || []);
      setRooms(list);
      if (q.trim()) setPage(0);
    } catch (e) {
      console.error(e);
      setError("공개 추모관 목록을 불러오지 못했습니다.");
      setRooms([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const totalPages = Math.max(1, Math.ceil(rooms.length / perPage) || 1);
  const safePage = Math.min(page, totalPages - 1);
  const pageRooms = useMemo(
    () => rooms.slice(safePage * perPage, safePage * perPage + perPage),
    [rooms, safePage, perPage],
  );

  const cells = useMemo(() => {
    const out = [...pageRooms];
    while (out.length < perPage) out.push(null);
    return out;
  }, [pageRooms, perPage]);

  const syncParams = useCallback((nextSplit, nextPage) => {
    const next = new URLSearchParams(searchParams);
    next.set("split", String(nextSplit));
    if (nextPage > 0) next.set("page", String(nextPage));
    else next.delete("page");
    setSearchParams(next, { replace: true });
  }, [searchParams, setSearchParams]);

  const setSplit = (id) => {
    setPage(0);
    syncParams(id, 0);
  };

  const goPage = (p) => {
    const next = Math.max(0, Math.min(totalPages - 1, p));
    setPage(next);
    syncParams(mode.id, next);
  };

  const openRoom = (room) => {
    if (!room?.id) return;
    navigate(
      `/memorial/${room.id}/public?from=wall&split=${mode.id}&wallPage=${safePage}`,
      { state: { guestVerified: true, from: "wall", wallSplit: mode.id, wallPage: safePage } },
    );
  };

  return (
    <div className="public-wall" style={S.root}>
      <header style={S.header}>
        <div style={S.headerLeft}>
          <button type="button" style={S.ghostBtn} onClick={() => navigate(-1)}>
            ← 뒤로
          </button>
          <div>
            <p style={S.eyebrow}>공개 추모관</p>
            <h1 style={S.title}>분할 보기 · 최대 16</h1>
          </div>
        </div>

        <div style={S.splitGroup} role="group" aria-label="분할 모드">
          {SPLIT_MODES.map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => setSplit(m.id)}
              aria-pressed={mode.id === m.id}
              style={{
                ...S.splitBtn,
                ...(mode.id === m.id ? S.splitBtnActive : null),
              }}
            >
              {m.label}
            </button>
          ))}
        </div>

        <form
          style={S.search}
          onSubmit={(e) => {
            e.preventDefault();
            load(query);
          }}
        >
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="고인 성함 검색"
            style={S.searchInput}
            aria-label="고인 성함 검색"
          />
          <button type="submit" style={S.goldBtn}>검색</button>
        </form>
      </header>

      <div style={S.metaRow}>
        <span style={S.meta}>
          {loading ? "불러오는 중…" : `${rooms.length}개 · ${mode.label} · 칸 클릭 시 크게보기`}
        </span>
        {totalPages > 1 && (
          <div style={S.pager}>
            <button
              type="button"
              style={S.ghostBtn}
              disabled={safePage <= 0}
              onClick={() => goPage(safePage - 1)}
            >
              이전
            </button>
            <span style={S.meta}>{safePage + 1} / {totalPages}</span>
            <button
              type="button"
              style={S.ghostBtn}
              disabled={safePage >= totalPages - 1}
              onClick={() => goPage(safePage + 1)}
            >
              다음
            </button>
          </div>
        )}
      </div>

      {error && <p style={S.error}>{error}</p>}

      <div
        style={{
          ...S.grid,
          gridTemplateColumns: `repeat(${mode.cols}, minmax(0, 1fr))`,
          gridTemplateRows: `repeat(${mode.rows}, minmax(0, 1fr))`,
        }}
      >
        {cells.map((room, idx) => {
          if (!room) {
            return (
              <div key={`empty-${idx}`} style={S.emptyCell} aria-hidden="true" />
            );
          }
          const thumb = roomThumb(room);
          const title = roomTitle(room);
          return (
            <button
              key={room.id}
              type="button"
              style={S.cell}
              onClick={() => openRoom(room)}
              aria-label={`${title} 크게 보기`}
            >
              <div
                style={{
                  ...S.cellBg,
                  backgroundImage: thumb
                    ? `linear-gradient(180deg, rgba(8,14,28,0.15) 0%, rgba(8,14,28,0.82) 100%), url(${thumb})`
                    : "linear-gradient(160deg, #1a2744 0%, #0a1628 100%)",
                }}
              />
              <div style={S.cellBody}>
                <span style={S.cellHint}>클릭 · 크게보기</span>
                <strong style={S.cellTitle}>{title}</strong>
                {roomDates(room) ? (
                  <span style={S.cellDates}>{roomDates(room)}</span>
                ) : null}
              </div>
            </button>
          );
        })}
      </div>

      {!loading && rooms.length === 0 && !error && (
        <p style={S.emptyMsg}>표시할 공개 추모관이 없습니다.</p>
      )}
    </div>
  );
}

const S = {
  root: {
    height: "100dvh",
    maxHeight: "100dvh",
    overflow: "hidden",
    display: "flex",
    flexDirection: "column",
    background: "#070d18",
    color: "#F5F1E8",
    padding: "12px 14px 14px",
    boxSizing: "border-box",
    fontFamily: "'Pretendard','Noto Sans KR',sans-serif",
  },
  header: {
    display: "flex",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 12,
    justifyContent: "space-between",
    flexShrink: 0,
    marginBottom: 8,
  },
  headerLeft: {
    display: "flex",
    alignItems: "center",
    gap: 12,
    minWidth: 0,
  },
  eyebrow: {
    margin: 0,
    fontSize: 11,
    letterSpacing: "0.16em",
    textTransform: "uppercase",
    color: "rgba(200,169,110,0.85)",
  },
  title: {
    margin: "2px 0 0",
    fontSize: 22,
    fontWeight: 750,
    letterSpacing: "-0.02em",
    color: "#F5F1E8",
  },
  splitGroup: {
    display: "flex",
    gap: 6,
    background: "rgba(255,255,255,0.04)",
    border: "1px solid rgba(200,169,110,0.22)",
    borderRadius: 2,
    padding: 4,
  },
  splitBtn: {
    border: "none",
    background: "transparent",
    color: "rgba(245,241,232,0.72)",
    fontSize: 14,
    fontWeight: 650,
    padding: "10px 16px",
    borderRadius: 2,
    cursor: "pointer",
  },
  splitBtnActive: {
    background: "#c8a96e",
    color: "#0a1628",
  },
  search: {
    display: "flex",
    gap: 8,
    alignItems: "center",
    flex: "1 1 220px",
    maxWidth: 420,
  },
  searchInput: {
    flex: 1,
    minWidth: 0,
    borderRadius: 2,
    border: "1px solid rgba(200,169,110,0.28)",
    background: "rgba(255,255,255,0.06)",
    color: "#F5F1E8",
    padding: "10px 12px",
    fontSize: 15,
    outline: "none",
  },
  goldBtn: {
    border: "none",
    borderRadius: 2,
    background: "#c8a96e",
    color: "#0a1628",
    fontWeight: 700,
    fontSize: 14,
    padding: "10px 16px",
    cursor: "pointer",
  },
  ghostBtn: {
    border: "1px solid rgba(255,255,255,0.16)",
    borderRadius: 2,
    background: "rgba(255,255,255,0.06)",
    color: "#F5F1E8",
    fontWeight: 600,
    fontSize: 14,
    padding: "10px 14px",
    cursor: "pointer",
  },
  metaRow: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 12,
    flexShrink: 0,
    marginBottom: 8,
  },
  meta: {
    fontSize: 13,
    color: "rgba(245,241,232,0.55)",
  },
  pager: {
    display: "flex",
    alignItems: "center",
    gap: 8,
  },
  error: {
    color: "#f0a0a0",
    margin: "0 0 8px",
    fontSize: 14,
  },
  grid: {
    flex: 1,
    minHeight: 0,
    display: "grid",
    gap: 8,
  },
  cell: {
    position: "relative",
    overflow: "hidden",
    border: "1px solid rgba(200,169,110,0.22)",
    borderRadius: 2,
    padding: 0,
    cursor: "pointer",
    textAlign: "left",
    background: "#101a2e",
    minHeight: 0,
  },
  emptyCell: {
    borderRadius: 2,
    border: "1px dashed rgba(255,255,255,0.08)",
    background: "rgba(255,255,255,0.02)",
  },
  cellBg: {
    position: "absolute",
    inset: 0,
    backgroundSize: "cover",
    backgroundPosition: "center",
  },
  cellBody: {
    position: "relative",
    zIndex: 1,
    height: "100%",
    display: "flex",
    flexDirection: "column",
    justifyContent: "flex-end",
    padding: "12px 14px",
    boxSizing: "border-box",
  },
  cellHint: {
    fontSize: 11,
    color: "rgba(245,241,232,0.55)",
    marginBottom: 4,
    letterSpacing: "0.04em",
  },
  cellTitle: {
    fontSize: "clamp(14px, 1.6vw, 20px)",
    fontWeight: 750,
    color: "#F5F1E8",
    letterSpacing: "-0.02em",
  },
  cellDates: {
    marginTop: 4,
    fontSize: 12,
    color: "rgba(200,169,110,0.9)",
  },
  emptyMsg: {
    textAlign: "center",
    color: "rgba(245,241,232,0.45)",
    marginTop: 24,
  },
};
