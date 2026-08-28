/**
 * AdminStatChips — 추모관 관리형 작은 통계 박스
 * 검색바 아래. 클릭하면 목록 필터.
 * 숫자는 1,000 단위 쉼표(ko-KR).
 */
import AdminButton from "./AdminButton";

function formatCount(count) {
  if (count == null || count === "") return "";
  if (typeof count === "number" && Number.isFinite(count)) {
    return count.toLocaleString("ko-KR");
  }
  return String(count);
}

export default function AdminStatChips({
  items = [],
  value,
  onChange,
  className = "",
}) {
  const clickable = typeof onChange === "function";
  return (
    <div
      className={["admin-stat-chips", className].filter(Boolean).join(" ")}
      role="group"
    >
      {items.map((item) => {
        const countText = formatCount(item.count);
        const label = countText
          ? `${item.label} ${countText}`
          : item.label;
        const interactive = clickable && item.filter !== false;
        if (!interactive) {
          return (
            <span key={item.id} className="admin-stat-chips__box">
              {label}
            </span>
          );
        }
        return (
          <AdminButton
            key={item.id}
            type="button"
            variant={value === item.id ? "primary" : "secondary"}
            onClick={() => onChange(item.id)}
          >
            {label}
          </AdminButton>
        );
      })}
    </div>
  );
}
