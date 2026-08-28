"""
migrate_email_hash.py
====================
users 테이블에 email_hash 컬럼을 추가하고
기존 암호화된 email을 SHA-256 해시로 인덱싱하는 마이그레이션 스크립트.

실행:
  cd backend
  python scripts/migrate_email_hash.py

목적:
  find_user_by_email() 함수가 현재 전체 행 스캔(O(n))으로 동작.
  email_hash(SHA-256) 컬럼 + UNIQUE 인덱스를 추가해 O(1) 검색으로 개선.

  ⚠️  email_hash는 실제 이메일 주소를 SHA-256 해시한 값이므로
       평문 이메일이 DB에 노출되지 않으면서 인덱스 검색이 가능합니다.
"""
import hashlib
import logging
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.dirname(__file__)))

from dotenv import load_dotenv
load_dotenv(os.path.join(os.path.dirname(__file__), "..", ".env"))

from sqlalchemy import create_engine, text
from sqlalchemy.orm import sessionmaker

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
log = logging.getLogger("migrate_email_hash")

DATABASE_URL = os.getenv("DATABASE_URL")
if not DATABASE_URL:
    log.error("DATABASE_URL 환경변수가 없습니다.")
    sys.exit(1)

engine = create_engine(DATABASE_URL)
Session = sessionmaker(bind=engine)


def sha256_hex(text_val: str) -> str:
    return hashlib.sha256(text_val.strip().lower().encode("utf-8")).hexdigest()


def run():
    with engine.connect() as conn:
        # 1) 컬럼 존재 여부 확인
        res = conn.execute(text("DESCRIBE users"))
        cols = [row[0] for row in res]
        log.info("현재 컬럼: %s", cols)

        if "email_hash" not in cols:
            log.info("email_hash 컬럼 추가 중...")
            conn.execute(text(
                "ALTER TABLE users ADD COLUMN email_hash VARCHAR(64) NULL COMMENT 'SHA-256(lowercase email) for fast lookup'"
            ))
            conn.commit()
            log.info("✅ email_hash 컬럼 추가 완료")
        else:
            log.info("ℹ  email_hash 컬럼 이미 존재")

        # 2) 인덱스 존재 여부 확인
        res2 = conn.execute(text("SHOW INDEX FROM users WHERE Key_name = 'idx_email_hash'"))
        idx_exists = res2.fetchone() is not None

        if not idx_exists:
            log.info("idx_email_hash 인덱스 추가 중...")
            conn.execute(text(
                "CREATE UNIQUE INDEX idx_email_hash ON users(email_hash)"
            ))
            conn.commit()
            log.info("✅ idx_email_hash 인덱스 추가 완료")
        else:
            log.info("ℹ  idx_email_hash 인덱스 이미 존재")

    # 3) 기존 rows email_hash 채우기
    log.info("기존 유저 email_hash 백필 시작...")
    db = Session()
    try:
        from app.models.user import User
        from app.services.aes256_crypto import decrypt_text

        updated = 0
        skipped = 0
        for user in db.query(User).all():
            if user.email_hash:
                skipped += 1
                continue
            try:
                plain_email = decrypt_text(user.email)
                user.email_hash = sha256_hex(plain_email)
                updated += 1
            except Exception as e:
                log.warning("유저 id=%s email 복호화 실패: %s", user.id, e)
                skipped += 1

        db.commit()
        log.info("✅ 백필 완료: 업데이트=%d / 스킵=%d", updated, skipped)
    finally:
        db.close()

    log.info("🎉 마이그레이션 완료")


if __name__ == "__main__":
    run()
