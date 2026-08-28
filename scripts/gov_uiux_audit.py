# -*- coding: utf-8 -*-
"""디지털 정부 UI/UX 적용 현황을 코드에서 다시 점검하고 엑셀로 저장합니다.

  python scripts/gov_uiux_audit.py

산출: docs/00. 메뉴얼/디지털정부_UIUX_적용현황.xlsx

자동 점검은 ‘파일이 있는지 / 문구가 있는지’만 봅니다.
가이드 문장 전체를 맞췄는지는 사람이 판정합니다.
자동으로 화면을 고치지는 않습니다.
"""
from __future__ import annotations

import sys
from collections import Counter
from datetime import date
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT / "scripts") not in sys.path:
    sys.path.insert(0, str(ROOT / "scripts"))

from gov_uiux_catalog import as_rows  # noqa: E402

SRC_DIRS = [
    ROOT / "frontend" / "src",
    ROOT / "eruso_app" / "src",
    ROOT / "docs" / "00. 메뉴얼",
]
OUT = ROOT / "docs" / "00. 메뉴얼" / "디지털정부_UIUX_적용현황.xlsx"

SKIP_PARTS = {".old.", "__pycache__", "node_modules"}


def iter_text_files():
    exts = {".js", ".jsx", ".css", ".html", ".md"}
    for base in SRC_DIRS:
        if not base.exists():
            continue
        for path in base.rglob("*"):
            if not path.is_file() or path.suffix.lower() not in exts:
                continue
            if any(p in path.name or p in str(path) for p in SKIP_PARTS):
                continue
            yield path


def load_corpus():
    files = {}
    blobs = []
    for path in iter_text_files():
        try:
            text = path.read_text(encoding="utf-8", errors="ignore")
        except OSError:
            continue
        rel = path.relative_to(ROOT).as_posix()
        files[rel] = text
        blobs.append(text)
    return files, "\n".join(blobs)


def run_check(check, files, blob):
    if not check:
        return "수동", ""
    hits = []
    ok = True
    for rel in check.get("any_files") or []:
        norm = rel.replace("\\", "/")
        found = any(k.replace("\\", "/").endswith(norm) or k.replace("\\", "/") == norm for k in files)
        if found:
            hits.append(norm)
        else:
            # also allow substring match
            found2 = any(norm in k.replace("\\", "/") for k in files)
            if found2:
                hits.append(norm)
            else:
                ok = False
    texts = check.get("any_text") or []
    if texts:
        if any(t in blob for t in texts):
            hits.append("문구")
        else:
            ok = False
    required = check.get("all_text") or []
    for t in required:
        if t in blob:
            hits.append(t[:24])
        else:
            ok = False
    return ("통과" if ok else "미검출"), ", ".join(hits[:4])


def audit():
    files, blob = load_corpus()
    rows = as_rows()
    out = []
    for row in rows:
        auto, evidence = run_check(row["check"], files, blob)
        status = row["status"]
        if auto == "미검출" and status == "적용":
            status = "부분적용"
            note = (row["note"] or "") + " 자동점검에서 근거 파일을 못 찾음."
        else:
            note = row["note"]
        out.append({**row, "status": status, "auto": auto, "evidence": evidence, "note": note})
    return out


def write_xlsx(rows):
    from openpyxl import Workbook
    from openpyxl.chart import PieChart, Reference
    from openpyxl.styles import Alignment, Border, Font, PatternFill, Side
    from openpyxl.utils import get_column_letter

    wb = Workbook()

    counts = Counter(r["status"] for r in rows)
    remain = counts.get("미적용", 0) + counts.get("부분적용", 0)
    target = sum(counts[k] for k in counts if k != "해당없음")
    done = counts.get("적용", 0)

    # ── 요약 ──
    ws = wb.active
    ws.title = "요약"
    ws["A1"] = "디지털 정부 UI/UX 가이드라인 적용 현황"
    ws["A1"].font = Font(name="Malgun Gothic", size=16, bold=True, color="1F3556")
    ws["A2"] = f"기준: 2025.08 수정본 · 이루소(민간) · 작성 {date.today().isoformat()}"
    ws["A2"].font = Font(name="Malgun Gothic", size=11, color="4B5563")
    ws["A3"] = "정부 공식 배너·식별자·정부 청색은 해당 없음. 사용성·접근성만 맞춤."
    ws["A3"].font = Font(name="Malgun Gothic", size=11, color="4B5563")

    summary_rows = [
        ("전체 항목", len(rows)),
        ("해당없음 (제외)", counts.get("해당없음", 0)),
        ("적용 대상", target),
        ("적용", done),
        ("부분적용", counts.get("부분적용", 0)),
        ("미적용", counts.get("미적용", 0)),
        ("남은 작업 (부분+미적용)", remain),
    ]
    fills = {
        "적용": "C6F0D2",
        "부분적용": "F6DE9C",
        "미적용": "FFD0C8",
        "해당없음": "E5E7EB",
        "적용 대상": "DCE5F3",
        "남은 작업 (부분+미적용)": "F8E4B0",
    }
    ws["A5"] = "구분"
    ws["B5"] = "건수"
    ws["A5"].font = Font(name="Malgun Gothic", bold=True, color="FFFFFF")
    ws["B5"].font = Font(name="Malgun Gothic", bold=True, color="FFFFFF")
    ws["A5"].fill = PatternFill("solid", fgColor="1F3556")
    ws["B5"].fill = PatternFill("solid", fgColor="1F3556")
    for i, (label, n) in enumerate(summary_rows, start=6):
        ws.cell(i, 1, label).font = Font(name="Malgun Gothic", size=11)
        ws.cell(i, 2, n).font = Font(name="Malgun Gothic", size=11, bold=True)
        hexfill = fills.get(label)
        if hexfill:
            ws.cell(i, 1).fill = PatternFill("solid", fgColor=hexfill)
            ws.cell(i, 2).fill = PatternFill("solid", fgColor=hexfill)

    ws["A14"] = "다음에 손댈 우선순위 (남은 작업)"
    ws["A14"].font = Font(name="Malgun Gothic", bold=True, size=12, color="1F3556")
    ws["A15"] = "1. 미적용: 콘텐츠 내 탐색, 따라하기 패널, 코치마크"
    ws["A16"] = "2. 부분적용 중 체감 큰 것: 모달 전수 함정, 링크·버튼 이름, 입력 레이블, 오류 메시지"
    ws["A17"] = "3. 미디어 자막·원고는 가족 업로드에 대본이 생기기 전에는 확대하지 않음"
    ws["A18"] = "4. 해당없음은 다시 만들지 않음 (공식 배너, 언어 변경, 캐러셀, 정책정보)"
    for r in range(15, 19):
        ws.cell(r, 1).font = Font(name="Malgun Gothic", size=11)

    ws["A20"] = "자동화"
    ws["A20"].font = Font(name="Malgun Gothic", bold=True, size=12, color="1F3556")
    ws["A21"] = "python scripts/gov_uiux_audit.py"
    ws["A22"] = "코드를 훑어 근거 파일·문구를 확인하고 이 엑셀을 다시 씁니다. 화면을 자동으로 고치지는 않습니다."
    ws["A21"].font = Font(name="Malgun Gothic", size=11)
    ws["A22"].font = Font(name="Malgun Gothic", size=11, color="4B5563")

    ws.column_dimensions["A"].width = 42
    ws.column_dimensions["B"].width = 12

    # pie data
    ws["D5"] = "판정"
    ws["E5"] = "건수"
    pie_labels = ["적용", "부분적용", "미적용", "해당없음"]
    for i, lab in enumerate(pie_labels, start=6):
        ws.cell(i, 4, lab)
        ws.cell(i, 5, counts.get(lab, 0))
    pie = PieChart()
    pie.title = "판정 구성"
    labels = Reference(ws, min_col=4, min_row=6, max_row=9)
    data = Reference(ws, min_col=5, min_row=5, max_row=9)
    pie.add_data(data, titles_from_data=True)
    pie.set_categories(labels)
    pie.width = 12
    pie.height = 8
    ws.add_chart(pie, "D12")

    # ── 목록 ──
    ws2 = wb.create_sheet("적용목록")
    headers = ["ID", "구분", "항목", "영문", "가이드쪽", "판정", "자동점검", "근거", "비고"]
    head_fill = PatternFill("solid", fgColor="1F3556")
    status_fill = {
        "적용": PatternFill("solid", fgColor="C6F0D2"),
        "부분적용": PatternFill("solid", fgColor="F6DE9C"),
        "미적용": PatternFill("solid", fgColor="FFD0C8"),
        "해당없음": PatternFill("solid", fgColor="E5E7EB"),
    }
    thin = Border(
        left=Side(style="thin", color="D1D5DB"),
        right=Side(style="thin", color="D1D5DB"),
        top=Side(style="thin", color="D1D5DB"),
        bottom=Side(style="thin", color="D1D5DB"),
    )
    for c, h in enumerate(headers, start=1):
        cell = ws2.cell(1, c, h)
        cell.font = Font(name="Malgun Gothic", bold=True, color="FFFFFF")
        cell.fill = head_fill
        cell.alignment = Alignment(horizontal="center", vertical="center")
    for i, row in enumerate(rows, start=2):
        vals = [
            row["id"], row["group"], row["name"], row["en"], row["page"],
            row["status"], row["auto"], row["evidence"], row["note"],
        ]
        for c, v in enumerate(vals, start=1):
            cell = ws2.cell(i, c, v)
            cell.font = Font(name="Malgun Gothic", size=10)
            cell.alignment = Alignment(vertical="center", wrap_text=c >= 8)
            cell.border = thin
            if c == 6:
                cell.fill = status_fill.get(row["status"], PatternFill())
                cell.alignment = Alignment(horizontal="center", vertical="center")
    widths = [14, 14, 26, 22, 10, 12, 10, 36, 56]
    for i, w in enumerate(widths, start=1):
        ws2.column_dimensions[get_column_letter(i)].width = w
    ws2.auto_filter.ref = f"A1:I{len(rows) + 1}"
    ws2.freeze_panes = "A2"
    ws2.row_dimensions[1].height = 22

    # ── 남은 작업 ──
    ws3 = wb.create_sheet("남은작업")
    leftover = [r for r in rows if r["status"] in ("미적용", "부분적용")]
    for c, h in enumerate(["우선", "판정", "구분", "항목", "쪽", "다음에 할 일"], start=1):
        cell = ws3.cell(1, c, h)
        cell.font = Font(name="Malgun Gothic", bold=True, color="FFFFFF")
        cell.fill = head_fill
    order = {"미적용": 0, "부분적용": 1}
    leftover.sort(key=lambda r: (order[r["status"]], r["page"]))
    for i, row in enumerate(leftover, start=2):
        ws3.cell(i, 1, i - 1)
        ws3.cell(i, 2, row["status"]).fill = status_fill[row["status"]]
        ws3.cell(i, 3, row["group"])
        ws3.cell(i, 4, row["name"])
        ws3.cell(i, 5, row["page"])
        ws3.cell(i, 6, row["note"])
        for c in range(1, 7):
            ws3.cell(i, c).font = Font(name="Malgun Gothic", size=10)
            ws3.cell(i, c).alignment = Alignment(vertical="center", wrap_text=c == 6)
    for i, w in enumerate([8, 12, 14, 26, 8, 70], start=1):
        ws3.column_dimensions[get_column_letter(i)].width = w
    ws3.freeze_panes = "A2"
    ws3.auto_filter.ref = f"A1:F{len(leftover) + 1}"

    OUT.parent.mkdir(parents=True, exist_ok=True)
    wb.save(OUT)
    return counts, remain, target, done, leftover


def main():
    rows = audit()
    counts, remain, target, done, leftover = write_xlsx(rows)
    print(f"저장: {OUT}")
    print(f"전체 {len(rows)} · 해당없음 {counts.get('해당없음', 0)} · 적용대상 {target}")
    print(f"적용 {done} · 부분적용 {counts.get('부분적용', 0)} · 미적용 {counts.get('미적용', 0)}")
    print(f"남은 작업 {remain}건 (부분+미적용)")
    print("미적용:")
    for r in leftover:
        if r["status"] == "미적용":
            print(f"  - {r['name']} (p.{r['page']})")


if __name__ == "__main__":
    main()
