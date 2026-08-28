/**
 * 클라이언트 사이드 테이블 정렬 유틸
 * 관리자 리스트 공통: 헤더 클릭 시 오름/내림차순 토글
 */

export function inferSortType(key, sample) {
  const k = String(key || "").toLowerCase();
  if (
    /(^id$|_id$|_count$|_sec$|_bytes$|amount|price|krw$|won$)/.test(k)
  ) {
    return "number";
  }
  if (/(_at$|_date$|^date_|datetime|time$)/.test(k)) return "date";
  if (/^(is_|has_)/.test(k)) return "boolean";
  if (typeof sample === "boolean") return "boolean";
  if (typeof sample === "number" && Number.isFinite(sample)) return "number";
  if (sample instanceof Date) return "date";
  if (typeof sample === "string" && /^\d{4}-\d{2}-\d{2}/.test(sample.trim())) return "date";
  return "string";
}

export function compareValues(a, b, type = "string") {
  if (a == null && b == null) return 0;
  if (a == null) return -1;
  if (b == null) return 1;

  switch (type) {
    case "number":
      return Number(a) - Number(b);
    case "date":
      return new Date(a).getTime() - new Date(b).getTime();
    case "boolean":
      return Number(!!a) - Number(!!b);
    default:
      return String(a).localeCompare(String(b), "ko", { numeric: true, sensitivity: "base" });
  }
}

/**
 * @param {Array} rows
 * @param {string|null} sortKey
 * @param {'asc'|'desc'|null} sortDir
 * @param {Array<{ key, sortType?, sortValue?, sortable? }>} columns
 */
export function sortRows(rows, sortKey, sortDir, columns = []) {
  if (!Array.isArray(rows) || !rows.length || !sortKey || !sortDir) {
    return rows || [];
  }

  const col = columns.find((c) => c.key === sortKey);
  if (col && col.sortable === false) return rows;

  const getVal =
    col?.sortValue ||
    ((row) => row?.[sortKey]);
  const type = col?.sortType || inferSortType(sortKey, getVal(rows[0]));

  return [...rows].sort((a, b) => {
    const cmp = compareValues(getVal(a), getVal(b), type);
    return sortDir === "asc" ? cmp : -cmp;
  });
}

export function nextSortDir(currentKey, nextKey, currentDir) {
  if (currentKey !== nextKey) return "asc";
  return currentDir === "asc" ? "desc" : "asc";
}

export function sortIndicator(activeKey, sortKey, sortDir) {
  if (activeKey !== sortKey) return "↕";
  return sortDir === "asc" ? "↑" : "↓";
}
