import AdminButton from "./AdminButton";
import { downloadAdminExcel, excelFilename, tableToExcel } from "../../utils/adminExcel";

/**
 * 목록 제목 행 엑셀다운로드 (CSV, 엑셀에서 열림)
 * columns+data 또는 headers+rows 또는 onClick
 */
export default function AdminExcelDownload({
  name = "목록",
  filename,
  columns,
  data,
  headers,
  rows,
  disabled,
  onClick,
}) {
  const list = Array.isArray(data) ? data : Array.isArray(rows) ? rows : [];
  const empty = disabled ?? (onClick ? false : list.length === 0);

  const handleClick = () => {
    if (onClick) {
      onClick();
      return;
    }
    const file = filename || excelFilename(name);
    if (headers && rows) {
      downloadAdminExcel({ filename: file, headers, rows });
      return;
    }
    downloadAdminExcel({ filename: file, ...tableToExcel(columns, data) });
  };

  return (
    <AdminButton type="button" variant="secondary" disabled={empty} onClick={handleClick}>
      엑셀다운로드
    </AdminButton>
  );
}
