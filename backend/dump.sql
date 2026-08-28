BEGIN TRANSACTION;
CREATE TABLE archived_memories (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            report_id TEXT NOT NULL,
            summary TEXT,
            key_themes TEXT,
            archive_data TEXT,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP
        );
DELETE FROM "sqlite_sequence";
COMMIT;
