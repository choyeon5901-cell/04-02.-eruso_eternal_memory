/**
 * AdminPeriodFilter — 기간 검색 2줄
 *
 * 1행: 프리셋 + 시작일 + 종료일 + extraLead(상태 등) + children
 * 2행: extra(이름·유형 등)
 * 오른쪽: 조회 + (extraActions 있으면 초기화, 없으면 새로고침). extra 있으면 두 줄 높이
 */
import AdminButton from "./AdminButton";
import { ADMIN_PERIOD_PRESETS } from "./periodPresets";

function PresetButtons({ presets, activePreset, onPreset }) {
  return presets.map((p) => (
    <button
      key={p.key}
      type="button"
      className={[
        "admin-period-search__preset",
        activePreset === p.key ? "is-active" : "",
      ]
        .filter(Boolean)
        .join(" ")}
      onClick={() => onPreset && onPreset(p.key)}
    >
      {p.label}
    </button>
  ));
}

export default function AdminPeriodFilter({
  presets = ADMIN_PERIOD_PRESETS,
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
  className = "",
  hidePeriod = false,
  children,
  extraLead,
  extra,
  extraTail,
  extraActions,
  ...rest
}) {
  const hasSecondRow = Boolean(extra || (extraLead && extraTail));
  const hasLeadOnly = Boolean(extraLead) && !hasSecondRow && !extraTail;
  const hasInlineFilters = !hasSecondRow && Boolean(extraLead || extraTail);
  const presetList = Array.isArray(presets) ? presets : [];
  const classes = [
    "admin-period-search",
    hasSecondRow ? "admin-period-search--extra" : "",
    hasLeadOnly ? "admin-period-search--lead" : "",
    hasInlineFilters ? "admin-period-search--inline" : "",
    className,
  ]
    .filter(Boolean)
    .join(" ");

  const handleSubmit = (e) => {
    e.preventDefault();
    if (onSearch) onSearch(e);
  };

  if (hidePeriod) {
    const fieldsOnlyClasses = [
      "admin-period-search",
      "admin-period-search--fields-only",
      className,
    ]
      .filter(Boolean)
      .join(" ");

    return (
      <form className={fieldsOnlyClasses} onSubmit={handleSubmit} {...rest}>
        <div className="admin-period-search__main">
          {extra ? (
            <div className="admin-period-search__extra">
              <div className="admin-period-search__extra-fields">{extra}</div>
            </div>
          ) : null}
          {extraLead ? (
            <div className="admin-period-search__lead">{extraLead}</div>
          ) : null}
          {extraTail ? (
            <div className="admin-period-search__tail">{extraTail}</div>
          ) : null}
          {children}
        </div>
        <div className="admin-period-search__submit">
          <AdminButton type="submit" variant="primary" size="md">
            {searchLabel}
          </AdminButton>
          {extraActions || (
            <AdminButton
              type="button"
              variant="secondary"
              size="md"
              onClick={onRefresh || onSearch}
            >
              {refreshLabel}
            </AdminButton>
          )}
        </div>
      </form>
    );
  }

  const periodBlock = (
    <div className="admin-period-search__period">
      {presetList.length > 0 ? (
        <div className="admin-period-search__presets" role="group" aria-label="기간 프리셋">
          <PresetButtons
            presets={presetList}
            activePreset={activePreset}
            onPreset={onPreset}
          />
        </div>
      ) : null}
      <div className="admin-period-search__dates">
        <label>
          <span className="admin-period-search__kw-phrase">시작일</span>
          <input
            type="date"
            value={dateFrom ?? ""}
            onChange={(e) => onDateFromChange && onDateFromChange(e.target.value)}
            aria-label="시작일자"
            title="시작일자"
          />
        </label>
        <label>
          <span className="admin-period-search__kw-phrase">종료일</span>
          <input
            type="date"
            value={dateTo ?? ""}
            onChange={(e) => onDateToChange && onDateToChange(e.target.value)}
            aria-label="종료일자"
            title="종료일자"
          />
        </label>
      </div>
      {children}
    </div>
  );

  return (
    <form className={classes} onSubmit={handleSubmit} {...rest}>
      <div className="admin-period-search__main">
        {hasSecondRow ? (
          <div className="admin-period-search__left">
            {periodBlock}
            <div className="admin-period-search__extra">
              <div className="admin-period-search__extra-fields">{extra}</div>
            </div>
          </div>
        ) : (
          periodBlock
        )}
        {extraLead ? (
          <div className="admin-period-search__lead">{extraLead}</div>
        ) : null}
        {extraTail ? (
          <div className="admin-period-search__tail">{extraTail}</div>
        ) : null}
      </div>
      <div className="admin-period-search__submit">
        <AdminButton type="submit" variant="primary" size="md">
          {searchLabel}
        </AdminButton>
        {extraActions || (
          <AdminButton
            type="button"
            variant="secondary"
            size="md"
            onClick={onRefresh || onSearch}
          >
            {refreshLabel}
          </AdminButton>
        )}
      </div>
    </form>
  );
}
