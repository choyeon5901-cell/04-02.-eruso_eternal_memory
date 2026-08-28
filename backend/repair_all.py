import sys
import os
import sqlite3
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from app.models.user import User
from app.services.password_hash import hash_password

# 1. 경로 설정
backend_path = os.path.abspath(os.path.join(os.getcwd(), 'backend'))
sys.path.insert(0, backend_dir := backend_path) # 명확하게 backend 경로 추가

db_path = r"C:\GitHub\04-02. eruso_eternal_memory\99. bak\eruso_eternal_memory.db"

# 2. SQLite를 이용해 부족한 컬럼들을 강제로 추가 (Schema Migration)
def repair_db_schema(db_file):
    conn = sqlite3.connect(db_file)
    cursor = conn.cursor()
    # 추가할 컬럼 목록 (Name, Type)
    columns_to_add = [
        ("default_room_id", "INTEGER"),
        ("email_hash", "TEXT"),
        ("created_at", "DATETIME")
    ]
    
    for col_name, col_type in columns_to_add:
        try:
            cursor.execute(f"ALTER TABLE users ADD COLUMN {col_name} {col_type}")
            print(f"성공: '{col_name}' 컬럼을 추가했습니다.")
        except sqlite3.OperationalError:
            print(f"알림: '{col_name}' 컬럼은 이미 존재합니다.")
    conn.commit()
    conn.close()

# 3. 작업 수행
print(f"DEBUG: 데이터베이스 구조 수정 시작 -> {db_path}")
repair_db_schema(db_path)

# 4. 비밀번호 재설정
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