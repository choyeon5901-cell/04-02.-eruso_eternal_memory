from __future__ import annotations

import re
from typing import Iterable, List

from .glossary import apply_glossary


def merge_to_paragraphs(texts: Iterable[str], max_chars: int = 700) -> str:
    """Merge transcript chunks into readable paragraphs."""
    paragraphs: List[str] = []
    current = ""

    sentence_end = re.compile(r"([.!?。！？]|다\.|요\.|니다\.)$")

    for raw in texts:
        text = " ".join((raw or "").split())
        if not text:
            continue

        if not current:
            current = text
        else:
            current += " " + text

        should_break = len(current) >= max_chars or bool(sentence_end.search(text))
        if should_break:
            paragraphs.append(current.strip())
            current = ""

    if current.strip():
        paragraphs.append(current.strip())

    return "\n\n".join(paragraphs)


def postprocess_transcript(
    texts: Iterable[str],
    glossary: dict[str, str] | None = None,
    max_paragraph_chars: int = 700,
) -> str:
    merged = merge_to_paragraphs(texts, max_chars=max_paragraph_chars)

    if glossary:
        merged = apply_glossary(merged, glossary)

    return merged.strip()
