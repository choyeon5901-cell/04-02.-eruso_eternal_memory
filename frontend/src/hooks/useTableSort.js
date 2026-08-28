import { useCallback, useMemo, useState } from "react";
import { nextSortDir, sortRows } from "../utils/tableSort";

/**
 * 데이터 조회 후 클라이언트 정렬
 * @param {Array} rows - 원본 목록
 * @param {Array} columns - { key, sortType?, sortValue?, sortable? }
 * @param {{ defaultKey?: string, defaultDir?: 'asc'|'desc' }} [options]
 */
export function useTableSort(rows, columns, options = {}) {
  const { defaultKey = "", defaultDir = "desc" } = options;
  const [sortKey, setSortKey] = useState(defaultKey);
  const [sortDir, setSortDir] = useState(defaultDir);

  const toggleSort = useCallback((key) => {
    const col = columns.find((c) => c.key === key);
    if (col?.sortable === false) return;
    if (sortKey === key) {
      setSortDir((d) => nextSortDir(key, key, d));
    } else {
      setSortKey(key);
      setSortDir("asc");
    }
  }, [columns, sortKey]);

  const sortedRows = useMemo(
    () => sortRows(rows, sortKey, sortDir, columns),
    [rows, sortKey, sortDir, columns]
  );

  return { sortKey, sortDir, toggleSort, sortedRows, setSortKey, setSortDir };
}
