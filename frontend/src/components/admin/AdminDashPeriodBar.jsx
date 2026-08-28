/**
 * Dashboard-style navy period search bar.
 * Same presets/dates as 대시보드 — reuse on admin list pages.
 */
import AdminPeriodFilter from "./AdminPeriodFilter";

export default function AdminDashPeriodBar({
  activePreset,
  onPreset,
  dateFrom,
  dateTo,
  onDateFromChange,
  onDateToChange,
  onSearch,
  onRefresh,
  searchLabel = "조회",
  refreshLabel = "새로고침",
  hidePeriod = false,
  children,
  extraLead,
  extra,
  extraTail,
  extraActions,
  note,
}) {
  const hasExtra = hidePeriod
    ? Boolean(extra)
    : Boolean(extra || (extraLead && extraTail));
  return (
    <div className="admin-period-bar-slot">
      <div
        className={[
          "dash-ops__toolbar",
          "dash-ops__toolbar--page",
          hidePeriod ? "dash-ops__toolbar--fields-only" : hasExtra ? "dash-ops__toolbar--extra" : "",
          note ? "dash-ops__toolbar--noted" : "",
        ]
          .filter(Boolean)
          .join(" ")}
      >
        <AdminPeriodFilter
          className="dash-ops__filter"
          hidePeriod={hidePeriod}
          activePreset={activePreset}
          onPreset={onPreset}
          dateFrom={dateFrom}
          dateTo={dateTo}
          onDateFromChange={onDateFromChange}
          onDateToChange={onDateToChange}
          onSearch={onSearch}
          onRefresh={onRefresh}
          searchLabel={searchLabel}
          refreshLabel={refreshLabel}
          extraLead={extraLead}
          extra={extra}
          extraTail={extraTail}
          extraActions={extraActions}
        >
          {children}
        </AdminPeriodFilter>
        {note ? <p className="dash-ops__toolbar-note">{note}</p> : null}
      </div>
    </div>
  );
}
