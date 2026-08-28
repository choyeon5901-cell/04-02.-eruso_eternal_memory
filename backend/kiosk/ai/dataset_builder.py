# -*- coding: utf-8 -*-
"""Build training pairs for kiosk intent/entity ranking from AI-Hub text zips and DB names.

Example:
  python dataset_builder.py --aihub-zips TS1.zip TS2.zip --db-json ../db-sample.json --out-dir data --max-aihub 50000
"""
import argparse, json, os, random, re, zipfile
from pathlib import Path
from feature_utils import normalize_text, heuristic_intent, only_korean

LOCATION_TEMPLATES = [
    "{name} 봉안당 찾아줘", "{name} 봉안함 위치 알려줘", "{name} 어디 있어요", "{name} 위패 위치 안내",
    "{name} 납골당 찾아주세요", "{name} 안치함 위치", "{name} 봉안 위치 확인해줘",
]
ANNIV_TEMPLATES = [
    "{name} 기일 알려줘", "{name} 제삿날 확인", "{name} 기일 확인하고 싶어요", "{name} 음력 기일 알려주세요",
]
NOISE = [("순", "숨"), ("순", "수"), ("순", "숭"), ("봉안당", "봉안장"), ("봉안당", "공안당"), ("찾아줘", "차다죠"), ("찾아줘", "사자죠")]

def iter_json_objects_from_zip(zip_path):
    """Stream objects from {data:[...]} without loading the 1GB JSON into memory."""
    decoder = json.JSONDecoder()
    with zipfile.ZipFile(zip_path) as z:
        name = z.namelist()[0]
        with z.open(name) as raw:
            text = ""
            in_array = False
            while True:
                chunk = raw.read(1024 * 1024)
                if not chunk and not text:
                    break
                text += chunk.decode("utf-8", "ignore") if chunk else ""
                while True:
                    if not in_array:
                        idx = text.find('"data"')
                        if idx < 0:
                            text = text[-20:]
                            break
                        lb = text.find('[', idx)
                        if lb < 0:
                            text = text[idx:]
                            break
                        text = text[lb+1:]
                        in_array = True
                    text = text.lstrip()
                    if text.startswith(']'):
                        return
                    if text.startswith(','):
                        text = text[1:].lstrip()
                    try:
                        obj, end = decoder.raw_decode(text)
                    except json.JSONDecodeError:
                        if not chunk:
                            return
                        break
                    yield obj
                    text = text[end:]
                if not chunk:
                    break

def load_db_names(db_json):
    p = Path(db_json)
    if not p.exists():
        return ["홍길동", "김영희", "이순자", "이수자", "박상철", "최갑순"]
    data = json.loads(p.read_text(encoding="utf-8"))
    rows = data if isinstance(data, list) else data.get("memorials") or data.get("people") or data.get("data") or []
    names = []
    for r in rows:
        n = only_korean(r.get("name", "")) if isinstance(r, dict) else ""
        if 2 <= len(n) <= 4 and n not in names:
            names.append(n)
    return names or ["홍길동", "김영희", "이순자", "이수자", "박상철", "최갑순"]

def corrupt(text, rate=0.35):
    out = text
    for a,b in NOISE:
        if a in out and random.random() < rate:
            out = out.replace(a,b)
    return out

def write_jsonl(path, rows):
    with open(path, "w", encoding="utf-8") as f:
        for r in rows:
            f.write(json.dumps(r, ensure_ascii=False) + "\n")

def build(args):
    random.seed(args.seed)
    out_dir = Path(args.out_dir); out_dir.mkdir(parents=True, exist_ok=True)
    names = load_db_names(args.db_json)
    rows = []
    # Domain positive/negative entity-pair samples from DB names.
    for name in names:
        for intent, templates in [("location_query", LOCATION_TEMPLATES), ("anniversary", ANNIV_TEMPLATES)]:
            for tmpl in templates:
                target = tmpl.format(name=name)
                asr = corrupt(target)
                rows.append({"asr_text": asr, "target_text": target, "intent": intent, "target_name": name, "candidate_name": name, "label": 1})
                for neg in random.sample([n for n in names if n != name], k=min(args.negatives, max(0, len(names)-1))):
                    rows.append({"asr_text": asr, "target_text": target, "intent": intent, "target_name": name, "candidate_name": neg, "label": 0})
    # AI-Hub generic Korean utterances as unknown intent negatives.
    taken = 0
    for zp in args.aihub_zips or []:
        for obj in iter_json_objects_from_zip(zp):
            ko = normalize_text(obj.get("ko") or obj.get("ko_original") or "")
            if len(ko) < 4 or len(ko) > 80:
                continue
            rows.append({"asr_text": ko, "target_text": ko, "intent": "unknown", "target_name": "", "candidate_name": random.choice(names), "label": 0})
            taken += 1
            if taken >= args.max_aihub:
                break
        if taken >= args.max_aihub:
            break
    random.shuffle(rows)
    cut = int(len(rows) * (1 - args.valid_ratio))
    write_jsonl(out_dir / "train_pairs.jsonl", rows[:cut])
    write_jsonl(out_dir / "valid_pairs.jsonl", rows[cut:])
    (out_dir / "entity_names.json").write_text(json.dumps(names, ensure_ascii=False, indent=2), encoding="utf-8")
    meta = {"count": len(rows), "train": cut, "valid": len(rows)-cut, "names": len(names), "aihub_unknown_samples": taken}
    (out_dir / "dataset_meta.json").write_text(json.dumps(meta, ensure_ascii=False, indent=2), encoding="utf-8")
    print(json.dumps(meta, ensure_ascii=False, indent=2))

if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--aihub-zips", nargs="*", default=[])
    ap.add_argument("--db-json", default="../db-sample.json")
    ap.add_argument("--out-dir", default="data")
    ap.add_argument("--max-aihub", type=int, default=50000)
    ap.add_argument("--negatives", type=int, default=4)
    ap.add_argument("--valid-ratio", type=float, default=0.15)
    ap.add_argument("--seed", type=int, default=42)
    build(ap.parse_args())
