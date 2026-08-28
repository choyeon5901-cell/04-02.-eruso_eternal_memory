import sys
sys.path.insert(0, "/app")
from sqlalchemy import text
from app.db import SessionLocal

db = SessionLocal()
try:
    db.execute(text(
        "ALTER TABLE memorial_rooms "
        "ADD COLUMN portrait_style VARCHAR(50) NOT NULL DEFAULT 'morning-mist'"
    ))
    db.commit()
    print("added portrait_style")
except Exception as e:
    db.rollback()
    print("alter:", type(e).__name__, str(e)[:200])

rows = db.execute(text("SHOW COLUMNS FROM memorial_rooms LIKE 'portrait_style'")).fetchall()
print("cols:", rows)
db.close()
