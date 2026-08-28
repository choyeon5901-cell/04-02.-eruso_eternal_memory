import { useEffect, useMemo, useRef, useState, useCallback } from "react";
import { nextSortDir, sortRows } from "../../utils/tableSort";
import { sortIndicator } from "../../utils/tableSort";

/** 문서 표준 정렬: left=긴텍스트, center=짧은규격·날짜, right=숫자·금액 */
const ALIGN_CLASS = {
  left: "admin-cell-left",
  center: "admin-cell-center",
  right: "admin-cell-right",
};

function cellClassName(col) {
  const parts = [ALIGN_CLASS[col.align], col.className].filter(Boolean);
  return parts.length ? parts.join(" ") : undefined;
}

function keyOf(row, idx, rowKey) {
  if (typeof rowKey === "function") return rowKey(row, idx);
  if (typeof rowKey === "string" && row?.[rowKey] != null) return row[rowKey];
  return row?.id ?? row?.key ?? idx;
}

function toSet(keys) {
  if (keys instanceof Set) return keys;
  return new Set(Array.isArray(keys) ? keys : []);
}

/**
 * AdminDataTable — horizontal scroll wrapper + table
 *
 * columns?: [{ key, label, align?, className?, render?(row), sortable?, sortType?, sortValue? }]
 * data?: row[]
 * sortable?: boolean (default true when columns mode)
 * selectable?: 선택 열 — 헤더 전체 선택 · 행 사용자 선택
 * rowKey?: (row, idx) => key | string 필드명
 * selectedKeys?: Set | array
 * onSelectedChange?: (next: Set) => void
 * Or pass children (thead/tbody) directly
 *
 * align: 'left' | 'center' | 'right' — 본문 셀만 적용 (헤더는 항상 가운데)
 */
export default function AdminDataTable({
  columns,
  data,
  className = "",
  empty,
  children,
  caption = "목록",
  sortable = true,
  defaultSortKey = "",
  defaultSortDir = "desc",
  selectable = false,
  rowKey,
  selectedKeys,
  onSelectedChange,
  selectLabel = "선택",
  ...rest
}) {
  const scrollClass = ["admin-table-scroll", className].filter(Boolean).join(" ");
  const [sortKey, setSortKey] = useState(defaultSortKey);
  const [sortDir, setSortDir] = useState(defaultSortDir);
  const columnsMode = Array.isArray(columns);
  const rows = Array.isArray(data) ? data : [];
  const headerCheckRef = useRef(null);

  const toggleSort = useCallback((key) => {
    const col = columns?.find((c) => c.key === key);
    if (col?.sortable === false) return;
    setSortKey((prevKey) => {
      if (prevKey === key) {
        setSortDir((prevDir) => nextSortDir(key, key, prevDir));
        return key;
      }
      setSortDir("asc");
      return key;
    });
  }, [columns]);

  const displayRows = useMemo(() => {
    if (!columnsMode || !sortable || !sortKey) return rows;
    return sortRows(rows, sortKey, sortDir, columns);
  }, [columnsMode, rows, sortKey, sortDir, columns, sortable]);

  const pageKeys = useMemo(
    () => (selectable ? displayRows.map((row, idx) => keyOf(row, idx, rowKey)) : []),
    [selectable, displayRows, rowKey]
  );
  const selectedSet = useMemo(() => toSet(selectedKeys), [selectedKeys]);
  const selectedOnPage = pageKeys.filter((k) => selectedSet.has(k)).length;
  const allOn = pageKeys.length > 0 && selectedOnPage === pageKeys.length;
  const someOn = selectedOnPage > 0 && !allOn;

  useEffect(() => {
    if (headerCheckRef.current) headerCheckRef.current.indeterminate = someOn;
  }, [someOn]);

  const emitSelected = (next) => {
    if (onSelectedChange) onSelectedChange(next);
  };

  const toggleAll = () => {
    const next = new Set(selectedSet);
    if (allOn) pageKeys.forEach((k) => next.delete(k));
    else pageKeys.forEach((k) => next.add(k));
    emitSelected(next);
  };

  const toggleOne = (key) => {
    const next = new Set(selectedSet);
    if (next.has(key)) next.delete(key);
    else next.add(key);
    emitSelected(next);
  };

  if (columnsMode) {
    const colCount = (columns.length || 1) + (selectable ? 1 : 0);
    return (
      <div className={scrollClass} {...rest}>
        <table className="admin-data-table">
          {caption ? <caption className="visually-hidden">{caption}</caption> : null}
          <thead>
            <tr>
              {selectable ? (
                <th key="__select" scope="col" className="admin-table-check-th">
                  <label className="admin-table-check-wrap">
                    <input
                      ref={headerCheckRef}
                      type="checkbox"
                      className="admin-table-check"
                      checked={allOn}
                      disabled={!pageKeys.length}
                      onChange={toggleAll}
                      aria-label="전체 선택"
                      title="전체 선택"
                    />
                    <span>{selectLabel}</span>
                  </label>
                </th>
              ) : null}
              {columns.map((col) => {
                const canSort = sortable && col.sortable !== false && col.key;
                const active = sortKey === col.key;
                if (!canSort) {
                  return (
                    <th key={col.key} scope="col">
                      {col.label}
                    </th>
                  );
                }
                return (
                  <th
                    key={col.key}
                    className={["admin-sortable-th", active ? "is-active" : ""].filter(Boolean).join(" ")}
                    scope="col"
                  >
                    <button
                      type="button"
                      className="admin-sortable-th__btn"
                      onClick={() => toggleSort(col.key)}
                      aria-sort={active ? (sortDir === "asc" ? "ascending" : "descending") : "none"}
                    >
                      <span>{col.label}</span>
                      <span className="admin-sortable-th__icon" aria-hidden="true">
                        {sortIndicator(sortKey, col.key, sortDir)}
                      </span>
                    </button>
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {displayRows.length === 0 ? (
              <tr>
                <td colSpan={colCount} className="admin-cell-center">
                  {empty ?? <span className="admin-empty__desc">데이터가 없습니다.</span>}
                </td>
              </tr>
            ) : (
              displayRows.map((row, idx) => {
                const k = keyOf(row, idx, rowKey);
                return (
                  <tr key={k} className={selectable && selectedSet.has(k) ? "is-selected" : undefined}>
                    {selectable ? (
                      <td className="admin-cell-center admin-table-check-td">
                        <input
                          type="checkbox"
                          className="admin-table-check"
                          checked={selectedSet.has(k)}
                          onChange={() => toggleOne(k)}
                          aria-label="사용자 선택"
                          title="사용자 선택"
                        />
                      </td>
                    ) : null}
                    {columns.map((col) => (
                      <td key={col.key} className={cellClassName(col)}>
                        {col.render
                          ? col.render(row, idx)
                          : row[col.key]}
                      </td>
                    ))}
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    );
  }

  return (
    <div className={scrollClass} {...rest}>
      <table className="admin-data-table">
        {caption ? <caption className="visually-hidden">{caption}</caption> : null}
        {children}
      </table>
    </div>
  );
}
