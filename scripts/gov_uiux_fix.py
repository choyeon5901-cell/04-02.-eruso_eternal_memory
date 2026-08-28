# -*- coding: utf-8 -*-
"""기계적으로 확실한 접근성만 고칩니다. 기본은 미리보기입니다.

  python scripts/gov_uiux_fix.py
  python scripts/gov_uiux_fix.py --apply

고치는 것
  - 표에 caption 없음 → 숨긴 caption「목록」
  - thead 의 th에 scope 없음 → scope="col"
  - file input 이 display:none / hidden → .visually-hidden

고치지 않는 것
  - 이미지 alt 문구 (내용을 짐작하지 않음. 빠진 것만 보고)
  - 영상 자막·정부 배너·다국어·코치마크
  - 모달 함정, 레이아웃·색
"""
from __future__ import annotations

import argparse
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SRC = ROOT / "frontend" / "src"
SKIP = (".old.", "__pycache__", "node_modules")

RE_TABLE_OPEN = re.compile(r"<table\b[^>]*>", re.I)
RE_CAPTION = re.compile(r"<caption\b", re.I)
RE_THEAD_TH = re.compile(r"(<th)(\s|>)", re.I)
RE_SCOPE = re.compile(r"\bscope\s*=", re.I)
RE_FILE_INPUT = re.compile(
    r"<input\b[^>]*\btype\s*=\s*['\"]file['\"][^>]*>",
    re.I | re.S,
)
RE_IMG = re.compile(r"<img\b[^>]*>", re.I | re.S)
RE_ALT = re.compile(r"\balt\s*=", re.I)
RE_MEDIA = re.compile(r"<(video|audio)\b[^>]*>", re.I | re.S)
RE_MEDIA_NAME = re.compile(r"\b(aria-label|aria-hidden|title)\s*=", re.I)


def iter_src():
    for path in SRC.rglob("*"):
        if path.suffix.lower() not in {".js", ".jsx"}:
            continue
        if any(s in path.name or s in str(path) for s in SKIP):
            continue
        yield path


def split_tables(text: str):
    """대략적인 <table>...</table> 구간. JSX 중첩은 얕게만 처리."""
    out = []
    i = 0
    while True:
        m = RE_TABLE_OPEN.search(text, i)
        if not m:
            break
        start = m.start()
        end_tag = text.find("</table>", m.end())
        if end_tag < 0:
            break
        end = end_tag + len("</table>")
        out.append((start, end, text[start:end]))
        i = end
    return out


def fix_table_block(block: str):
    notes = []
    new = block
    if not RE_CAPTION.search(block):
        new = RE_TABLE_OPEN.sub(
            lambda m: m.group(0) + '\n                <caption className="visually-hidden">목록</caption>',
            new,
            count=1,
        )
        notes.append("caption 추가")
    # thead 안 th 만
    thead = re.search(r"<thead\b[^>]*>.*?</thead>", new, re.I | re.S)
    if thead:
        chunk = thead.group(0)

        def add_scope(m):
            tag = m.group(0)
            if RE_SCOPE.search(tag):
                return tag
            return m.group(1) + ' scope="col"' + m.group(2)

        # th 한 줄짜리만
        fixed_chunk, n = re.subn(
            r"<th(?![^>]*\bscope=)([^>]*)>",
            r'<th scope="col"\1>',
            chunk,
            flags=re.I,
        )
        if n:
            new = new[: thead.start()] + fixed_chunk + new[thead.end() :]
            notes.append(f"th scope={n}")
    return new, notes


def fix_file_inputs(text: str):
    notes = []

    def repl(m):
        tag = m.group(0)
        if "visually-hidden" in tag:
            return tag
        hidden_attr = bool(re.search(r"\bhidden\b", tag))
        none_style = bool(re.search(r"display\s*:\s*['\"]?none['\"]?", tag))
        if not hidden_attr and not none_style:
            return tag
        out = tag
        out = re.sub(r"\s+hidden\b", "", out)
        # style={{ display:"none" }} / style={{ display: "none" }}
        out = re.sub(
            r"\s*style=\{\{\s*display\s*:\s*['\"]none['\"]\s*\}\}",
            "",
            out,
        )
        if "className=" in out:
            out = re.sub(
                r'className="([^"]*)"',
                lambda cm: f'className="{cm.group(1)} visually-hidden"'
                if "visually-hidden" not in cm.group(1)
                else cm.group(0),
                out,
                count=1,
            )
        else:
            out = out.replace("<input", '<input className="visually-hidden"', 1)
        notes.append("file input visually-hidden")
        return out

    new = RE_FILE_INPUT.sub(repl, text)
    return new, notes


def report_missing_names(text: str, rel: str):
    rows = []
    for m in RE_IMG.finditer(text):
        tag = m.group(0)
        if not RE_ALT.search(tag):
            line = text.count("\n", 0, m.start()) + 1
            rows.append((rel, line, "img에 alt 없음 (자동으로 안 넣음)"))
    for m in RE_MEDIA.finditer(text):
        tag = m.group(0)
        if not RE_MEDIA_NAME.search(tag):
            line = text.count("\n", 0, m.start()) + 1
            rows.append((rel, line, f"{m.group(1)}에 접근 이름 없음 (자동으로 안 넣음)"))
    return rows


def process_file(path: Path):
    text = path.read_text(encoding="utf-8")
    rel = path.relative_to(ROOT).as_posix()
    notes = []
    new = text

    pieces = []
    last = 0
    for start, end, block in split_tables(new):
        pieces.append(new[last:start])
        fixed, n = fix_table_block(block)
        pieces.append(fixed)
        notes.extend(n)
        last = end
    pieces.append(new[last:])
    new = "".join(pieces)

    new, n2 = fix_file_inputs(new)
    notes.extend(n2)

    reports = report_missing_names(text, rel)
    return new, notes, reports


def main():
    ap = argparse.ArgumentParser(description="디지털 정부 UI/UX — 안전한 항목만 수정")
    ap.add_argument("--apply", action="store_true", help="실제로 파일을 고칩니다. 없으면 미리보기만.")
    args = ap.parse_args()

    changes = []
    reports = []
    for path in iter_src():
        new, notes, missing = process_file(path)
        reports.extend(missing)
        if not notes:
            continue
        rel = path.relative_to(ROOT).as_posix()
        old = path.read_text(encoding="utf-8")
        if new == old:
            continue
        changes.append((path, rel, notes, new))

    print("모드:", "적용" if args.apply else "미리보기 (--apply 없음)")
    print(f"고칠 파일 {len(changes)}개")
    for _, rel, notes, _ in changes:
        print(f"  {rel}")
        for n in notes:
            print(f"    - {n}")

    print(f"\n자동으로 안 고치는 누락 {len(reports)}건 (alt·aria-label)")
    for rel, line, msg in reports[:30]:
        print(f"  {rel}:{line}  {msg}")
    if len(reports) > 30:
        print(f"  … 외 {len(reports) - 30}건")

    if args.apply:
        for path, rel, notes, new in changes:
            path.write_text(new, encoding="utf-8")
        print(f"\n저장했습니다. {len(changes)}개 파일.")
        print("브라우저를 새로고침해 확인하세요.")
    else:
        print("\n아직 파일을 바꾸지 않았습니다. 적용하려면:")
        print("  python scripts/gov_uiux_fix.py --apply")


if __name__ == "__main__":
    main()
