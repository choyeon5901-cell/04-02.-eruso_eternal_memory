import sys
import os

# 1. 'backend' 폴더를 절대 경로로 구합니다.
base_dir = os.getcwd() # C:\GitHub\04-02. eruso_eternal_memory
backend_dir = os.path.join(base_dir, 'backend')

# 2. 파이썬 경로에 추가
if backend_dir not in sys.path:
    sys.path.append(backend_dir)

print(f"DEBUG: 파이썬이 찾는 경로(sys.path): {sys.path}")

# 3. 임포트 시도 (에러 발생 시 터미널에 더 자세한 정보가 나옵니다)
try:
    from app.models.user import User
    from app.services.password_hash import hash_password
    print("DEBUG: 임포트 성공!")
except Exception as e:
    print(f"DEBUG: 임포트 실패! 에러 내용: {e}")
    sys.exit(1)

from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

# 4. 진짜 DB 경로 설정 (아까 찾은 파일 경로)
db_path = r"C:\GitHub\04-02. eruso_eternal_memory\99. bak\eruso_eternal_memory.db"
SQLALCHEMY_DATABASE_URL = f"sqlite:///{db_path}"

engine = create_engine(SQLALCHEMY_DATABASE_URL)
SessionLocal = sessionmaker(bind=engine)
db = SessionLocal()

try:
    user = db.query(User).filter(User.login_id == "user01").first()
    if user:
        user.password = hash_password("User1234")
        db.commit()
        print("성공: user01의 비밀번호를 'User1234'로 재설정했습니다.")
    else:
        print("실패: user01 사용자를 찾을 수 없습니다.")
finally:
    db.close()