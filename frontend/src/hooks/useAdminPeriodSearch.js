import { useCallback, useMemo, useState } from "react";
import {
  ADMIN_PERIOD_DEFAULT_KEY,
  rangeForAdminPreset,
} from "../components/admin/periodPresets";

/**
 * Shared period-search state for admin pages (대시보드와 동일 프리셋).
 */
export default function useAdminPeriodSearch({
  defaultKey = ADMIN_PERIOD_DEFAULT_KEY,
  autoApply = true,
} = {}) {
  const initial = useMemo(
    () => (defaultKey ? rangeForAdminPreset(defaultKey) : { from: "", to: "" }),
    [defaultKey]
  );
  const [preset, setPreset] = useState(defaultKey);
  const [dateFrom, setDateFrom] = useState(initial.from);
  const [dateTo, setDateTo] = useState(initial.to);
  const [applied, setApplied] = useState(initial);
  const [reloadAt, setReloadAt] = useState(0);

  const applyRange = useCallback((from, to, nextPreset = "custom") => {
    setDateFrom(from);
    setDateTo(to);
    setPreset(nextPreset);
    if (autoApply) setApplied({ from, to });
  }, [autoApply]);

  const applyPreset = useCallback((key) => {
    const r = rangeForAdminPreset(key);
    applyRange(r.from, r.to, key);
  }, [applyRange]);

  const requestReload = useCallback(() => {
    setReloadAt(Date.now());
  }, []);

  const handleSearch = useCallback((e) => {
    e?.preventDefault?.();
    setPreset((prev) => (prev && prev !== "custom" ? prev : "custom"));
    setApplied({ from: dateFrom, to: dateTo });
    setReloadAt(Date.now());
  }, [dateFrom, dateTo]);

  const onDateFromChange = useCallback((v) => {
    setDateFrom(v);
    setPreset("custom");
  }, []);

  const onDateToChange = useCallback((v) => {
    setDateTo(v);
    setPreset("custom");
  }, []);

  return {
    preset,
    dateFrom,
    dateTo,
    applied,
    reloadAt,
    setApplied,
    applyPreset,
    handleSearch,
    requestReload,
    onDateFromChange,
    onDateToChange,
    barProps: {
      activePreset: preset,
      onPreset: applyPreset,
      dateFrom,
      dateTo,
      onDateFromChange,
      onDateToChange,
      onSearch: handleSearch,
      onRefresh: requestReload,
    },
  };
}
