import os
import sqlite3

# 현재 폴더부터 모든 하위 폴더를 검색
root_dir = os.getcwd()

print(f"DEBUG: '{root_dir}' 폴더 내의 모든 .db 파일을 스캔합니다...\n")

for root, dirs, files in os.walk(root_dir):
    for file in files:
        if file.endswith(".db"):
            db_path = os.path.join(root, file)
            try:
                conn = sqlite3.connect(db_path)
                cursor = conn.cursor()
                cursor.execute("SELECT name FROM sqlite_master WHERE type='table';")
                tables = [t[0] for t in cursor.fetchall()]
                
                print(f"[찾음] 파일: {db_path}")
                print(f"       테이블: {tables}")
                
                if 'users' in tables or 'user' in tables:
                    print("       >>> ★ 여기가 진짜 데이터가 있는 DB일 확률이 높습니다! ★")
                print("-" * 50)
                conn.close()
            except Exception as e:
                print(f"[오류] 파일 {db_path} 읽기 실패: {e}")

print("\n스캔 완료.")