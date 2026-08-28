import sys
import os

sys.path.append(os.path.dirname(os.path.dirname(__file__)))

from app.services.aes256_crypto import decrypt_text
import pymysql

conn = pymysql.connect(
    host="localhost",
    user="root",
    password="1234",
    database="eruso_eternal_memory"
)

cursor = conn.cursor()

cursor.execute("""
SELECT
    id,
    login_id,
    email,
    password,
    name,
    phone,
    provider,
    provider_id
FROM users
""")

rows = cursor.fetchall()

for row in rows:

    print("=" * 60)

    print(f"id           : {row[0]}")

    login_id = decrypt_text(row[1]) if row[1] else None
    print(f"login_id     : {login_id}")

    email = decrypt_text(row[2]) if row[2] else None
    print(f"email        : {email}")

    print(f"password     : {row[3]}")
    print("(bcrypt hash - 복호화 불가)")

    name = decrypt_text(row[4]) if row[4] else None
    print(f"name         : {name}")

    phone = decrypt_text(row[5]) if row[5] else None
    print(f"phone        : {phone}")

    print(f"provider     : {row[6]}")
    print(f"provider_id  : {row[7]}")

print("=" * 60)

conn.close()