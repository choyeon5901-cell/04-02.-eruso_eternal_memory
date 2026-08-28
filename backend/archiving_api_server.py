import uuid
import pymysql
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware # 1. 이 줄이 반드시 있어야 합니다!
from pydantic import BaseModel
from typing import List, Dict

app = FastAPI(title="Eternal Memory Archiving API")

# 2. CORS 미들웨어 설정
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

DB_CONFIG = {
    'host': 'localhost',
    'user': 'root',           
    'password': '1234',       
    'database': 'eruso_eternal_memory', 
    'charset': 'utf8mb4',
    'cursorclass': pymysql.cursors.DictCursor
}

class ArchiveInput(BaseModel):
    file_paths: Dict[str, List[str]]

def get_db_connection():
    return pymysql.connect(**DB_CONFIG)

@app.post("/api/process-archive")
async def process_archive(data: ArchiveInput):
    conn = get_db_connection()
    try:
        report_id = str(uuid.uuid4())
        with conn.cursor() as cursor:
            sql = """INSERT INTO archived_memories 
                     (report_id, summary, key_themes, archive_data) 
                     VALUES (%s, %s, %s, %s)"""
            cursor.execute(sql, (report_id, "자동 분석된 요약", "자동 태그", str(data.file_paths)))
            
            sql_noti = """INSERT INTO sms_notification_outbox 
                          (memorial_room_id, actor_user_id, recipient_user_id, change_count, message, status, scheduled_at) 
                          VALUES (%s, %s, %s, %s, %s, %s, %s)"""
            
            cursor.execute(sql_noti, (1, 1, 1, 1, "기록 분석 완료: 자료가 아카이빙되었습니다.", "PENDING", "2026-06-15 00:00:00"))
            
        conn.commit()
        return {"status": "success", "report_id": report_id}
    except Exception as e:
        return {"status": "error", "message": str(e)}
    finally:
        conn.close()

@app.get("/api/archives")
async def get_archives(limit: int = 10):
    conn = get_db_connection()
    try:
        with conn.cursor() as cursor:
            sql = "SELECT * FROM archived_memories ORDER BY created_at DESC LIMIT %s"
            cursor.execute(sql, (limit,))
            result = cursor.fetchall()
        return {"status": "success", "data": result}
    except Exception as e:
        return {"status": "error", "message": str(e)}
    finally:
        conn.close()