import sys
import os

# 1. 'backend' 폴더를 절대 경로로 구합니다 (C:\GitHub\04-02. eruso_eternal_memory\backend)
base_dir = os.getcwd()
backend_dir = os.path.abspath(os.path.join(base_dir, 'backend'))

# 2. 파이썬 경로에 추가
if backend_dir not in sys.path:
    sys.path.insert(0, backend_dir)

print(f"DEBUG: 시스템 경로에 추가된 폴더: {backend_dir}")

# 3. 임포트 테스트
try:
    from app.models.user import User
    from app.services.password_hash import hash_password
    print("DEBUG: 임포트 성공! (app 모듈을 찾았습니다.)")
except ImportError as e:
    print(f"DEBUG: 임포트 실패! 에러: {e}")
    print("현재 경로들:", sys.path)
    sys.exit(1)

from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
import sqlite3

# 4. DB 경로 (진짜 DB 파일)
db_path = r"C:\GitHub\04-02. eruso_eternal_memory\99. bak\eruso_eternal_memory.db"

# 5. 컬럼 추가 및 비밀번호 재설정
print(f"DEBUG: 작업할 DB 파일: {db_path}")

# SQLite 직접 연결 (테이블 수정용)
conn = sqlite3.connect(db_path)
cursor = conn.cursor()
try:
    cursor.execute("ALTER TABLE users ADD COLUMN default_room_id INTEGER")
    print("성공: 'default_room_id' 컬럼을 추가했습니다.")
except sqlite3.OperationalError:
    print("알림: 'default_room_id' 컬럼이 이미 존재합니다.")
conn.close()

# SQLAlchmey 연결 (비밀번호 수정용)
engine = create_engine(f"sqlite:///{db_path}")
SessionLocal = sessionmaker(bind=engine)
db = SessionLocal()

try:
    user = db.query(User).filter(User.login_id == "user01").first()
    if user:
        user.password = hash_password("User1234")
        db.commit()
        print("성공: user01의 비밀번호를 'User1234'로 재설정했습니다.")
    else:
        print("실패: 사용자 'user01'을 찾을 수 없습니다.")
finally:
    db.close()