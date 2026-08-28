from __future__ import annotations

import csv
import json
from pathlib import Path
from typing import Dict


def load_glossary(path: str | Path | None) -> Dict[str, str]:
    """Load glossary for terminology correction.

    Supported formats:
    - JSON: {"wrong": "correct"}
    - CSV: wrong,correct
    """
    if not path:
        return {}

    p = Path(path)
    if not p.exists():
        return {}

    if p.suffix.lower() == ".json":
        data = json.loads(p.read_text(encoding="utf-8"))
        return {str(k): str(v) for k, v in data.items()}

    if p.suffix.lower() == ".csv":
        mapping: Dict[str, str] = {}
        with p.open("r", encoding="utf-8-sig", newline="") as f:
            reader = csv.reader(f)
            for row in reader:
                if len(row) >= 2:
                    wrong, correct = row[0].strip(), row[1].strip()
                    if wrong and correct:
                        mapping[wrong] = correct
        return mapping

    return {}


def apply_glossary(text: str, glossary: Dict[str, str]) -> str:
    result = text
    for wrong, correct in glossary.items():
        result = result.replace(wrong, correct)
    return result
