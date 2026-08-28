/**
 * Admin (S3) shared UI — barrel export
 *
 *   import { AdminPage, AdminButton, AdminBadge } from "../components/admin";
 */
export { default as AdminButton } from "./AdminButton";
export { default as AdminBadge } from "./AdminBadge";
export { default as AdminSection } from "./AdminSection";
export { default as AdminExcelDownload } from "./AdminExcelDownload";
export {
  default as AdminPage,
  AdminPageHeader,
  AdminPageBody,
  AdminChromeProvider,
} from "./AdminPage";
export { default as AdminFilterBar } from "./AdminFilterBar";
export { default as AdminPeriodFilter } from "./AdminPeriodFilter";
export { default as AdminDashPeriodBar } from "./AdminDashPeriodBar";
export {
  ADMIN_PERIOD_PRESETS,
  ADMIN_PERIOD_PRESET_PRIMARY_KEYS,
  ADMIN_PERIOD_PRESET_ROW1_KEYS,
  ADMIN_PERIOD_PRESET_ROW2_KEYS,
  ADMIN_PERIOD_PRESET_MONTH_KEYS,
  ADMIN_PERIOD_DEFAULT_KEY,
  rangeForAdminPreset,
  toYmd,
} from "./periodPresets";
export {
  default as AdminStatGrid,
  AdminStatTile,
} from "./AdminStatGrid";
export { default as AdminStatusChipGrid } from "./AdminStatusChipGrid";
export { default as AdminStatChips } from "./AdminStatChips";
export { default as AdminDataTable } from "./AdminDataTable";
export { default as AdminSortableTh } from "./AdminSortableTh";
export { default as AdminEmptyState } from "./AdminEmptyState";
export { default as AdminErrorBanner } from "./AdminErrorBanner";
export { default as AdminFormActions } from "./AdminFormActions";
export { default as AdminDetailModalShell } from "./AdminDetailModalShell";
export { default as AdminSplitPane } from "./AdminSplitPane";
export { default as AdminIconLabel, ADMIN_ICON_PROPS } from "./AdminIconLabel";
export { default as AdminHelpTip } from "./AdminHelpTip";
export { default as VisitUrlPanel, VisitUrlPopupPage } from "./VisitUrlPanel";
export { default as AdminVBars } from "./AdminVBars";
