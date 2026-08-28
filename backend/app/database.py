import pymysql

def get_db():
    return pymysql.connect(
        host="localhost",
        user="root",
        password="1234",
        database="worker_monitoring",
        charset="utf8mb4",
        cursorclass=pymysql.cursors.DictCursor
    )