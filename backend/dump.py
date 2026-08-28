import sqlite3

def dump_sqlite_to_sql(db_file, output_sql):
    conn = sqlite3.connect(db_file)
    with open(output_sql, 'w', encoding='utf-8') as f:
        for line in conn.iterdump():
            f.write(f'{line}\n')
    conn.close()
    print(f"Dump completed: {output_sql}")

# 파일명 확인 후 실행
dump_sqlite_to_sql('eruso_eternal_memory.db', 'dump.sql')