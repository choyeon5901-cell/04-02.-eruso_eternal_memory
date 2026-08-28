# -*- coding: utf-8 -*-
"""Train lightweight intent classifier + entity candidate ranker."""
import argparse, json, os
from pathlib import Path
import joblib
from sklearn.pipeline import Pipeline
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import classification_report, roc_auc_score
from feature_utils import pair_features, normalize_text, heuristic_intent

INTENTS = ["location_query", "anniversary", "facility_info", "staff_call", "unknown"]

def read_jsonl(path):
    with open(path, encoding="utf-8") as f:
        for line in f:
            if line.strip():
                yield json.loads(line)

def main(args):
    train = list(read_jsonl(Path(args.data_dir) / "train_pairs.jsonl"))
    valid_path = Path(args.data_dir) / "valid_pairs.jsonl"
    valid = list(read_jsonl(valid_path)) if valid_path.exists() else []
    out = Path(args.model_dir); out.mkdir(parents=True, exist_ok=True)

    # Intent classifier: use asr_text -> intent. AI-Hub rows become unknown negative class.
    X_intent = [normalize_text(r["asr_text"]) for r in train]
    y_intent = [r.get("intent", "unknown") for r in train]
    intent_model = Pipeline([
        ("tfidf", TfidfVectorizer(analyzer="char_wb", ngram_range=(2,5), min_df=1, max_features=50000)),
        ("clf", LogisticRegression(max_iter=1000, class_weight="balanced")),
    ])
    intent_model.fit(X_intent, y_intent)

    # Entity ranker: pair features -> match probability.
    X_rank = [pair_features(r["asr_text"], r.get("candidate_name", ""), 1.0, r.get("intent")) for r in train]
    y_rank = [int(r.get("label", 0)) for r in train]
    ranker = LogisticRegression(max_iter=1000, class_weight="balanced")
    ranker.fit(X_rank, y_rank)

    report = {}
    if valid:
        Xv_i = [normalize_text(r["asr_text"]) for r in valid]
        yv_i = [r.get("intent", "unknown") for r in valid]
        pred_i = intent_model.predict(Xv_i)
        report["intent_report"] = classification_report(yv_i, pred_i, output_dict=True, zero_division=0)
        Xv_r = [pair_features(r["asr_text"], r.get("candidate_name", ""), 1.0, r.get("intent")) for r in valid]
        yv_r = [int(r.get("label", 0)) for r in valid]
        prob = ranker.predict_proba(Xv_r)[:,1]
        report["ranker_auc"] = float(roc_auc_score(yv_r, prob)) if len(set(yv_r)) > 1 else None

    joblib.dump(intent_model, out / "intent_classifier.pkl")
    joblib.dump(ranker, out / "entity_ranker.pkl")
    meta = {"intents": INTENTS, "auto_threshold": args.auto_threshold, "margin_threshold": args.margin_threshold, "report": report}
    (out / "model_meta.json").write_text(json.dumps(meta, ensure_ascii=False, indent=2), encoding="utf-8")
    print(json.dumps(meta, ensure_ascii=False, indent=2)[:4000])

if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--data-dir", default="data")
    ap.add_argument("--model-dir", default="model")
    ap.add_argument("--auto-threshold", type=float, default=0.88)
    ap.add_argument("--margin-threshold", type=float, default=0.12)
    main(ap.parse_args())
