"""One-off: reindex fact cards for a room after short-chunk fix."""
import sys
from app.db import SessionLocal
from app.models.memorial_rag import MemorialAiJob, MemorialAiSettings, MemorialFactCard, MemorialMemoryChunk
from app.services.memorial_rag import index_fact_card, public_id, rebuild_room_index


def main(room_id: int) -> None:
    db = SessionLocal()
    try:
        facts = (
            db.query(MemorialFactCard)
            .filter(
                MemorialFactCard.room_id == room_id,
                MemorialFactCard.is_active.is_(True),
                MemorialFactCard.deleted_at.is_(None),
            )
            .all()
        )
        print("facts", len(facts))
        for f in facts:
            n = index_fact_card(db, f)
            print("indexed", f.label, f.value, "->", n)
        db.commit()

        job = MemorialAiJob(
            public_id=public_id("idx"),
            room_id=room_id,
            job_type="index_rebuild",
            status="queued",
            request_json={"sources": ["profile", "guestbook", "messages", "fact_cards"]},
        )
        db.add(job)
        db.commit()
        db.refresh(job)
        result = rebuild_room_index(
            db,
            room_id=room_id,
            job=job,
            sources=["profile", "guestbook", "messages", "fact_cards"],
        )
        print("rebuild", result)
        chunks = (
            db.query(MemorialMemoryChunk)
            .filter(MemorialMemoryChunk.room_id == room_id, MemorialMemoryChunk.is_active.is_(True))
            .all()
        )
        for c in chunks:
            print(c.source_type, c.content[:60])
    finally:
        db.close()


if __name__ == "__main__":
    main(int(sys.argv[1]) if len(sys.argv) > 1 else 38)
