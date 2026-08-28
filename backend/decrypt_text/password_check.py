import pymysql
from passlib.context import CryptContext

pwd_context = CryptContext(
    schemes=["bcrypt"],
    deprecated="auto"
)

conn = pymysql.connect(
    host="localhost",
    user="root",
    password="1234",
    database="eruso_eternal_memory"
)

cursor = conn.cursor()

cursor.execute("""
SELECT email, password
FROM users
""")

rows = cursor.fetchall()

test_password = "1234"

for row in rows:

    email = row[0]
    hashed_password = row[1]

    matched = pwd_context.verify(
        test_password,
        hashed_password
    )

    print(email, ":", matched)

conn.close()