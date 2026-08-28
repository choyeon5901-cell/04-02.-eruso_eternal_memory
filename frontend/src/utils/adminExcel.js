const SKIP_KEYS = new Set(["actions", "action", "detail", "change", "pick"]);

function csvCell(v) {
  const s = String(v ?? "");
  if (/[",\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

export function excelFilename(name) {
  const d = new Date();
  const p = (n) => String(n).padStart(2, "0");
  return `이루소_${name}_${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}.csv`;
}

export function downloadAdminExcel({ filename, headers = [], rows = [] }) {
  const lines = [
    headers.map(csvCell).join(","),
    ...rows.map((r) => r.map(csvCell).join(",")),
  ];
  const blob = new Blob(["\uFEFF" + lines.join("\n")], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename.endsWith(".csv") ? filename : `${filename}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

function cellValue(col, row) {
  if (typeof col.exportValue === "function") return col.exportValue(row);
  const v = row?.[col.key];
  if (v == null || v === "") return "";
  if (typeof v === "boolean") return v ? "Y" : "N";
  if (Array.isArray(v) || (typeof v === "object" && !(v instanceof Date))) return "";
  const s = String(v);
  if (/^\d{4}-\d{2}-\d{2}T/.test(s)) return s.replace("T", " ").slice(0, 19);
  return s;
}

export function tableToExcel(columns = [], data = []) {
  const cols = (columns || []).filter(
    (c) => c && c.export !== false && c.key && !SKIP_KEYS.has(c.key) && c.label
  );
  return {
    headers: cols.map((c) => c.label),
    rows: (data || []).map((row) => cols.map((c) => cellValue(c, row))),
  };
}
