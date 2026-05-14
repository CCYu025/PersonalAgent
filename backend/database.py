import sqlite3
import os
from contextlib import contextmanager

DB_PATH = os.path.join(os.path.dirname(__file__), "agent.db")


def get_connection():
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA journal_mode=WAL")
    conn.execute("PRAGMA foreign_keys=ON")
    return conn


@contextmanager
def get_db():
    conn = get_connection()
    try:
        yield conn
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()


def init_db():
    with get_db() as conn:
        conn.executescript("""
            CREATE TABLE IF NOT EXISTS tasks (
                id          INTEGER PRIMARY KEY AUTOINCREMENT,
                description TEXT    NOT NULL,
                date        TEXT    NOT NULL,
                status      TEXT    NOT NULL DEFAULT 'pending'
                                    CHECK(status IN ('pending','pending_undo','done')),
                source      TEXT    NOT NULL DEFAULT 'report'
                                    CHECK(source IN ('report','schedule')),
                created_at  TEXT    NOT NULL DEFAULT (datetime('now','localtime'))
            );

            CREATE TABLE IF NOT EXISTS schedules (
                id          INTEGER PRIMARY KEY AUTOINCREMENT,
                date        TEXT    NOT NULL,
                description TEXT    NOT NULL,
                status      TEXT    NOT NULL DEFAULT 'active'
                                    CHECK(status IN ('active','pending_undo')),
                created_at  TEXT    NOT NULL DEFAULT (datetime('now','localtime'))
            );

            CREATE TABLE IF NOT EXISTS memories (
                id          INTEGER PRIMARY KEY AUTOINCREMENT,
                layer       TEXT    NOT NULL CHECK(layer IN ('short','long')),
                content     TEXT    NOT NULL,
                summarized  INTEGER NOT NULL DEFAULT 0,
                created_at  TEXT    NOT NULL DEFAULT (datetime('now','localtime'))
            );

            CREATE TABLE IF NOT EXISTS settings (
                id          INTEGER PRIMARY KEY AUTOINCREMENT,
                key         TEXT    NOT NULL UNIQUE,
                value       TEXT    NOT NULL DEFAULT '',
                updated_at  TEXT    NOT NULL DEFAULT (datetime('now','localtime'))
            );

            INSERT OR IGNORE INTO settings (key, value) VALUES ('profile', '');
            INSERT OR IGNORE INTO settings (key, value) VALUES ('last_summarized_at', '');
        """)


def cleanup_stale_pending_undo():
    """啟動時清理上次未完成的 pending_undo 資料，以及孤兒排程。"""
    from datetime import date
    today = date.today().isoformat()
    with get_db() as conn:
        conn.execute("DELETE FROM tasks WHERE status = 'pending_undo'")
        conn.execute("UPDATE schedules SET status = 'active' WHERE status = 'pending_undo'")

        # Orphaned schedule cleanup: today's active schedules whose descriptions already appear
        # in confirmed (done) tasks — these were confirmed without a schedule_id link (old bug).
        # We use description matching here only because the id association was never recorded;
        # the DELETE itself still uses schedule.id to avoid false broader deletes.
        done_descs = {
            r[0] for r in conn.execute(
                "SELECT description FROM tasks WHERE date = ? AND status = 'done'", (today,)
            )
        }
        if done_descs:
            today_scheds = conn.execute(
                "SELECT id, description FROM schedules WHERE date = ? AND status = 'active'", (today,)
            ).fetchall()
            for row in today_scheds:
                if row[1] in done_descs:
                    conn.execute("DELETE FROM schedules WHERE id = ?", (row[0],))
