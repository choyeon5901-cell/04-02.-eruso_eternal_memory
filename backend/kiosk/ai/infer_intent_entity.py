# -*- coding: utf-8 -*-
"""CLI inference for kiosk intent + entity matching.

Input JSON on stdin or --input-json:
{"text":"이숨자 봉안장 차다죠", "intentHint":"location_query", "confidence":0.53, "dbNames":["이순자","이수자"]}
"""
import argparse
import json
import sys
from pathlib import Path

import joblib

from feature_utils import pair_features, heuristic_intent, normalize_text


try:
    sys.stdin.reconfigure(encoding="utf-8")
except Exception:
    pass

try:
    sys.stdout.reconfigure(encoding="utf-8")
except Exception:
    pass


def load_json_arg(s):
    if s:
        raw = s
    else:
        # PowerShell 파이프 입력에서 BOM이 붙는 경우가 있으므로 utf-8-sig로 처리
        raw_bytes = sys.stdin.buffer.read()
        raw = raw_bytes.decode("utf-8-sig", errors="replace")

    raw = (raw or "").strip()

    if not raw:
        raise ValueError("stdin input is empty")

    return json.loads(raw)


def infer(payload, model_dir):
    model_dir = Path(model_dir)

    original_text = payload.get("text", "")
    text = normalize_text(original_text)

    confidence = float(payload.get("confidence") or payload.get("conf") or 0)
    intent_hint = payload.get("intentHint") or payload.get("intent") or None
    db_names = payload.get("dbNames") or []
    top_k = int(payload.get("topK") or 5)

    intent = intent_hint

    try:
        intent_model = joblib.load(model_dir / "intent_classifier.pkl")
        if not intent:
            intent = str(intent_model.predict([text])[0])
    except Exception:
        intent = heuristic_intent(text, intent_hint)

    candidates = []

    try:
        ranker = joblib.load(model_dir / "entity_ranker.pkl")

        feats = [
            pair_features(text, name, confidence, intent)
            for name in db_names
        ]

        probs = ranker.predict_proba(feats)[:, 1] if feats else []

        candidates = [
            {
                "name": name,
                "score": float(prob),
            }
            for name, prob in zip(db_names, probs)
        ]

    except Exception:
        # 모델이 아직 없거나 로딩 실패 시 휴리스틱 fallback
        for name in db_names:
            f = pair_features(text, name, confidence, intent)

            # f 인덱스는 feature_utils.py의 pair_features 정의 기준
            # 음절/자모/초성/성씨/포함 여부 기반의 임시 점수
            score = min(
                1.0,
                0.35 * f[1] +
                0.35 * f[3] +
                0.15 * f[6] +
                0.15 * f[7]
            )

            candidates.append({
                "name": name,
                "score": float(score),
            })

    candidates = sorted(
        candidates,
        key=lambda x: x["score"],
        reverse=True
    )[:top_k]

    top1 = candidates[0]["score"] if candidates else 0.0
    top2 = candidates[1]["score"] if len(candidates) > 1 else 0.0

    meta = {}

    try:
        meta = json.loads(
            (model_dir / "model_meta.json").read_text(encoding="utf-8")
        )
    except Exception:
        pass

    auto_th = float(
        payload.get("autoThreshold") or
        meta.get("auto_threshold") or
        0.88
    )

    margin_th = float(
        payload.get("marginThreshold") or
        meta.get("margin_threshold") or
        0.12
    )

    if not text:
        decision = "retry"
    elif not candidates or top1 < 0.45:
        decision = "not_found"
    elif top1 >= auto_th and (top1 - top2) >= margin_th:
        decision = "auto"
    else:
        decision = "ask_user"

    return {
        "success": True,
        "intent": intent or "unknown",
        "heard_text": original_text,
        "normalized_text": text,
        "confidence": confidence,
        "decision": decision,
        "candidates": candidates,
        "thresholds": {
            "auto": auto_th,
            "margin": margin_th,
        },
    }


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument(
        "--model-dir",
        default=str(Path(__file__).resolve().parent / "model")
    )
    ap.add_argument("--input-json", default=None)

    args = ap.parse_args()

    try:
        result = infer(load_json_arg(args.input_json), args.model_dir)
        print(json.dumps(result, ensure_ascii=False))

    except Exception as e:
        print(json.dumps({
            "success": False,
            "error": str(e),
        }, ensure_ascii=False))
        sys.exit(1)