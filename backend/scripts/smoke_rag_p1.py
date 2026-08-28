from app.services.memorial_rag import (
    hash_embed,
    cosine,
    embed_text,
    DEFAULT_THRESHOLD,
    _keyword_boost,
    plan_allows_chat,
)
from app.db import SessionLocal


def score(q, c, boost=0.15):
    qe, _ = embed_text(q)
    ce = hash_embed(c)
    return round(cosine(qe, ce) + boost + _keyword_boost(q, c), 4)


hit = score("고향이 어디인가요?", "고향: 세종특별자치시")
miss = score("좋아하는 야구팀은?", "고향: 세종특별자치시")
print("hit_score", hit, "pass", hit >= DEFAULT_THRESHOLD)
print("miss_score", miss, "refuse", miss < DEFAULT_THRESHOLD)
print("threshold", DEFAULT_THRESHOLD)

db = SessionLocal()
try:
    print("plan_user10", plan_allows_chat(db, 10))
finally:
    db.close()
print("IMPORT_OK")
