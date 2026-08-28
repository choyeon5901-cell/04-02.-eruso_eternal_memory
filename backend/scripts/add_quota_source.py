"""Add memorial_photos.quota_source if missing."""
from sqlalchemy import text
from app.db import engine

with engine.begin() as conn:
    cols = [r[0] for r in conn.execute(text("SHOW COLUMNS FROM memorial_photos")).fetchall()]
    print("cols:", cols)
    if "quota_source" not in cols:
        conn.execute(
            text(
                "ALTER TABLE memorial_photos "
                "ADD COLUMN quota_source VARCHAR(16) NOT NULL DEFAULT 'plan'"
            )
        )
        print("ADDED quota_source")
    else:
        print("quota_source already exists")
