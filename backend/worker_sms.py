import time
import pymysql

# DB 접속 설정: 실제 데이터베이스 이름으로 수정됨
DB_CONFIG = {
    'host': 'localhost', 
    'user': 'root', 
    'password': '1234', 
    'database': 'eruso_eternal_memory', # 정확한 DB명으로 수정
    'cursorclass': pymysql.cursors.DictCursor
}

def process_notifications():
    conn = pymysql.connect(**DB_CONFIG)
    try:
        with conn.cursor() as cursor:
            # PENDING 또는 scheduled 상태인 모든 데이터를 가져옵니다.
            sql_select = "SELECT * FROM sms_notification_outbox WHERE status IN ('PENDING', 'scheduled')"
            cursor.execute(sql_select)
            pendings = cursor.fetchall()
            
            for item in pendings:
                print(f"🚀 발송 중: {item['message']} -> ID: {item['id']}")
                
                # 상태를 SENT로 업데이트
                sql_update = "UPDATE sms_notification_outbox SET status = 'SENT' WHERE id = %s"
                cursor.execute(sql_update, (item['id'],))
        
        conn.commit()
    except Exception as e:
        print(f"❌ 에러 발생: {e}")
        conn.rollback()
    finally:
        conn.close()

if __name__ == "__main__":
    print("🔔 알림 워커가 시작되었습니다.")
    while True:
        process_notifications()
        time.sleep(10)