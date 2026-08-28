import { sortIndicator } from "../../utils/tableSort";

/**
 * 클릭 시 정렬 토글 — thead 에서 사용
 */
export default function AdminSortableTh({
  label,
  sortKey,
  activeKey,
  sortDir,
  onSort,
  className = "",
  sortable = true,
  style,
  ...rest
}) {
  if (!sortable) {
    return (
      <th className={className || undefined} style={style} scope="col" {...rest}>
        {label}
      </th>
    );
  }

  const active = activeKey === sortKey;
  const indicator = sortIndicator(activeKey, sortKey, sortDir);

  return (
    <th
      className={["admin-sortable-th", active ? "is-active" : "", className].filter(Boolean).join(" ")}
      style={style}
      scope="col"
      {...rest}
    >
      <button
        type="button"
        className="admin-sortable-th__btn"
        onClick={() => onSort(sortKey)}
        aria-sort={active ? (sortDir === "asc" ? "ascending" : "descending") : "none"}
      >
        <span>{label}</span>
        <span className="admin-sortable-th__icon" aria-hidden="true">{indicator}</span>
      </button>
    </th>
  );
}
