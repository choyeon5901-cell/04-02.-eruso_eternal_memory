import os
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker, declarative_base

# .env 자동 로드 (python-dotenv 설치 시)
try:
    from dotenv import load_dotenv
    _env_path = os.path.join(os.path.dirname(__file__), "..", ".env")
    load_dotenv(dotenv_path=_env_path, override=False)
except ImportError:
    pass

# DB 설정 - 환경변수 우선, 없으면 SQLite 로컬 fallback
_DATABASE_URL = os.getenv(
    "DATABASE_URL",
    "sqlite:///./eruso_eternal_memory.db"
)

# MySQL 연결 옵션은 SQLite에서 미지원이므로 분기
if _DATABASE_URL.startswith("sqlite"):
    engine = create_engine(
        _DATABASE_URL,
        connect_args={"check_same_thread": False}
    )
else:
    engine = create_engine(
        _DATABASE_URL,
        pool_size=10,
        max_overflow=20,
        pool_recycle=1800
    )

SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)

Base = declarative_base()


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
