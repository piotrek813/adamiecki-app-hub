"""SQLite persistence layer for the Line Scheduling Studio.

The schema is intentionally small and normalised: master data (accounts,
families, products, changeover matrix, lines, shifts, breaks) plus the
operational data (schedules with jobs, production reports, failures).
"""
import json
import os
import sqlite3
import threading
from contextlib import contextmanager
from datetime import datetime, timezone

DB_PATH = os.getenv("SCHEDULING_DB_PATH", os.path.join(os.path.dirname(os.path.abspath(__file__)), "data", "scheduling.db"))

_lock = threading.Lock()

SCHEMA = """
CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    email TEXT UNIQUE,
    role TEXT NOT NULL,
    initials TEXT NOT NULL,
    title TEXT,
    line_id TEXT,
    password_hash TEXT,
    must_change_password INTEGER NOT NULL DEFAULT 0,
    created_at TEXT
);

CREATE TABLE IF NOT EXISTS sessions (
    token_hash TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at TEXT NOT NULL,
    expires_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);

CREATE TABLE IF NOT EXISTS families (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    color TEXT NOT NULL,
    sort_order INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS products (
    code TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    family_id TEXT NOT NULL REFERENCES families(id) ON DELETE CASCADE,
    output_per_hour INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS changeover (
    from_family TEXT NOT NULL REFERENCES families(id) ON DELETE CASCADE,
    to_family TEXT NOT NULL REFERENCES families(id) ON DELETE CASCADE,
    minutes INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (from_family, to_family)
);

CREATE TABLE IF NOT EXISTS lines (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    code TEXT NOT NULL,
    base_workers INTEGER NOT NULL DEFAULT 5,
    sort_order INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS shifts (
    id TEXT PRIMARY KEY,
    line_id TEXT NOT NULL REFERENCES lines(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    start_time TEXT NOT NULL,
    end_time TEXT NOT NULL,
    workers INTEGER NOT NULL,
    sort_order INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS breaks (
    id TEXT PRIMARY KEY,
    line_id TEXT NOT NULL REFERENCES lines(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    start_time TEXT NOT NULL,
    duration_min INTEGER NOT NULL,
    sort_order INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS schedules (
    line_id TEXT NOT NULL REFERENCES lines(id) ON DELETE CASCADE,
    date_key TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    PRIMARY KEY (line_id, date_key)
);

CREATE TABLE IF NOT EXISTS jobs (
    id TEXT PRIMARY KEY,
    line_id TEXT NOT NULL,
    date_key TEXT NOT NULL,
    position INTEGER NOT NULL,
    product_code TEXT NOT NULL,
    family_id TEXT NOT NULL,
    quantity INTEGER NOT NULL,
    start_ms INTEGER NOT NULL,
    end_ms INTEGER NOT NULL,
    status TEXT NOT NULL DEFAULT 'planned',
    produced INTEGER NOT NULL DEFAULT 0,
    changeover_from TEXT,
    changeover_min INTEGER NOT NULL DEFAULT 0,
    FOREIGN KEY (line_id, date_key) REFERENCES schedules(line_id, date_key) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS failures (
    id TEXT PRIMARY KEY,
    line_id TEXT NOT NULL REFERENCES lines(id) ON DELETE CASCADE,
    job_id TEXT,
    start_ms INTEGER NOT NULL,
    duration_min INTEGER NOT NULL,
    reason TEXT NOT NULL,
    note TEXT,
    reported_by TEXT,
    created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_jobs_line_date ON jobs(line_id, date_key);
CREATE INDEX IF NOT EXISTS idx_failures_line ON failures(line_id);
"""


def now_iso() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


@contextmanager
def connection():
    os.makedirs(os.path.dirname(DB_PATH), exist_ok=True)
    with _lock:
        conn = sqlite3.connect(DB_PATH, timeout=15)
        conn.row_factory = sqlite3.Row
        conn.execute("PRAGMA foreign_keys = ON")
        try:
            yield conn
            conn.commit()
        except Exception:
            conn.rollback()
            raise
        finally:
            conn.close()


def init_db() -> None:
    with connection() as conn:
        conn.executescript(SCHEMA)
        # Lightweight migration for databases created before authentication.
        columns = {row["name"] for row in conn.execute("PRAGMA table_info(users)")}
        if "password_hash" not in columns:
            conn.execute("ALTER TABLE users ADD COLUMN password_hash TEXT")
        if "must_change_password" not in columns:
            conn.execute("ALTER TABLE users ADD COLUMN must_change_password INTEGER NOT NULL DEFAULT 0")
        if "created_at" not in columns:
            conn.execute("ALTER TABLE users ADD COLUMN created_at TEXT")


def rows_to_dicts(rows) -> list:
    return [dict(r) for r in rows]


# --------------------------------------------------------------------------
# Read helpers
# --------------------------------------------------------------------------

def get_users(conn):
    return [
        {
            "id": r["id"],
            "name": r["name"],
            "email": r["email"],
            "role": r["role"],
            "initials": r["initials"],
            "title": r["title"],
            "line": r["line_id"],
            "mustChangePassword": bool(r["must_change_password"]),
            "hasPassword": bool(r["password_hash"]),
        }
        for r in conn.execute("SELECT * FROM users ORDER BY rowid")
    ]


def get_families(conn):
    return rows_to_dicts(conn.execute("SELECT * FROM families ORDER BY sort_order, name"))


def get_products(conn):
    return [
        {"code": r["code"], "name": r["name"], "familyId": r["family_id"], "outputPerHour": r["output_per_hour"]}
        for r in conn.execute("SELECT * FROM products ORDER BY code")
    ]


def get_matrix(conn):
    matrix = {}
    for row in conn.execute("SELECT * FROM changeover"):
        matrix.setdefault(row["from_family"], {})[row["to_family"]] = row["minutes"]
    return matrix


def get_lines(conn):
    lines = []
    for line in conn.execute("SELECT * FROM lines ORDER BY sort_order, name"):
        item = {
            "id": line["id"],
            "name": line["name"],
            "code": line["code"],
            "baseWorkers": line["base_workers"],
        }
        item["shifts"] = [
            {"id": s["id"], "name": s["name"], "start": s["start_time"], "end": s["end_time"], "workers": s["workers"]}
            for s in conn.execute(
                "SELECT * FROM shifts WHERE line_id = ? ORDER BY sort_order, start_time", (line["id"],)
            )
        ]
        item["breaks"] = [
            {"id": b["id"], "name": b["name"], "start": b["start_time"], "duration": b["duration_min"]}
            for b in conn.execute(
                "SELECT * FROM breaks WHERE line_id = ? ORDER BY sort_order, start_time", (line["id"],)
            )
        ]
        lines.append(item)
    return lines


def get_schedules(conn):
    schedules = {}
    for sched in conn.execute("SELECT * FROM schedules"):
        jobs = [
            {
                "id": j["id"],
                "productCode": j["product_code"],
                "familyId": j["family_id"],
                "quantity": j["quantity"],
                "start": j["start_ms"],
                "end": j["end_ms"],
                "status": j["status"],
                "produced": j["produced"],
                "changeoverFrom": j["changeover_from"],
                "changeoverMin": j["changeover_min"],
            }
            for j in conn.execute(
                "SELECT * FROM jobs WHERE line_id = ? AND date_key = ? ORDER BY position",
                (sched["line_id"], sched["date_key"]),
            )
        ]
        schedules[sched["line_id"]] = {
            "dateKey": sched["date_key"],
            "updatedAt": sched["updated_at"],
            "items": jobs,
        }
    return schedules


def get_failures(conn):
    return [
        {
            "id": f["id"],
            "lineId": f["line_id"],
            "jobId": f["job_id"],
            "start": f["start_ms"],
            "durationMin": f["duration_min"],
            "reason": f["reason"],
            "note": f["note"],
            "reportedBy": f["reported_by"],
        }
        for f in conn.execute("SELECT * FROM failures ORDER BY start_ms DESC")
    ]


def get_state(conn):
    return {
        "users": get_users(conn),
        "families": get_families(conn),
        "products": get_products(conn),
        "matrix": get_matrix(conn),
        "lines": get_lines(conn),
        "schedules": get_schedules(conn),
        "failures": get_failures(conn),
    }


# --------------------------------------------------------------------------
# Write helpers
# --------------------------------------------------------------------------

def replace_master_data(conn, families, products, matrix, lines):
    """Replace families, products, matrix and lines in one transaction."""
    conn.execute("DELETE FROM jobs")
    conn.execute("DELETE FROM schedules")
    conn.execute("DELETE FROM failures")
    conn.execute("DELETE FROM breaks")
    conn.execute("DELETE FROM shifts")
    conn.execute("DELETE FROM lines")
    conn.execute("DELETE FROM changeover")
    conn.execute("DELETE FROM products")
    conn.execute("DELETE FROM families")

    for idx, fam in enumerate(families):
        conn.execute(
            "INSERT INTO families (id, name, color, sort_order) VALUES (?, ?, ?, ?)",
            (fam["id"], fam["name"], fam.get("color", "#60606c"), idx),
        )
    for prod in products:
        conn.execute(
            "INSERT INTO products (code, name, family_id, output_per_hour) VALUES (?, ?, ?, ?)",
            (prod["code"], prod["name"], prod["familyId"], int(prod["outputPerHour"])),
        )
    for from_id, row in matrix.items():
        for to_id, minutes in row.items():
            conn.execute(
                "INSERT OR REPLACE INTO changeover (from_family, to_family, minutes) VALUES (?, ?, ?)",
                (from_id, to_id, int(minutes or 0)),
            )
    for idx, line in enumerate(lines):
        conn.execute(
            "INSERT INTO lines (id, name, code, base_workers, sort_order) VALUES (?, ?, ?, ?, ?)",
            (line["id"], line["name"], line["code"], int(line.get("baseWorkers", 5)), idx),
        )
        for s_idx, shift in enumerate(line.get("shifts", [])):
            conn.execute(
                "INSERT INTO shifts (id, line_id, name, start_time, end_time, workers, sort_order) VALUES (?, ?, ?, ?, ?, ?, ?)",
                (shift["id"], line["id"], shift["name"], shift["start"], shift["end"], int(shift["workers"]), s_idx),
            )
        for b_idx, brk in enumerate(line.get("breaks", [])):
            conn.execute(
                "INSERT INTO breaks (id, line_id, name, start_time, duration_min, sort_order) VALUES (?, ?, ?, ?, ?, ?)",
                (brk["id"], line["id"], brk["name"], brk["start"], int(brk["duration"]), b_idx),
            )


def save_schedule(conn, line_id, date_key, items):
    conn.execute("DELETE FROM jobs WHERE line_id = ? AND date_key = ?", (line_id, date_key))
    conn.execute(
        "INSERT OR REPLACE INTO schedules (line_id, date_key, updated_at) VALUES (?, ?, ?)",
        (line_id, date_key, now_iso()),
    )
    for idx, job in enumerate(items):
        conn.execute(
            """INSERT INTO jobs (id, line_id, date_key, position, product_code, family_id, quantity,
                                 start_ms, end_ms, status, produced, changeover_from, changeover_min)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
            (
                job["id"],
                line_id,
                date_key,
                idx,
                job["productCode"],
                job["familyId"],
                int(job["quantity"]),
                int(job["start"]),
                int(job["end"]),
                job.get("status", "planned"),
                int(job.get("produced", 0)),
                job.get("changeoverFrom"),
                int(job.get("changeoverMin", 0)),
            ),
        )


def update_production(conn, line_id, job_id, produced):
    cur = conn.execute(
        "UPDATE jobs SET produced = ? WHERE id = ? AND line_id = ?",
        (max(0, int(produced)), job_id, line_id),
    )
    if cur.rowcount:
        conn.execute("UPDATE schedules SET updated_at = ? WHERE line_id = ?", (now_iso(), line_id))
    return cur.rowcount > 0


def insert_failure(conn, failure):
    conn.execute(
        """INSERT INTO failures (id, line_id, job_id, start_ms, duration_min, reason, note, reported_by, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)""",
        (
            failure["id"],
            failure["lineId"],
            failure.get("jobId"),
            int(failure["start"]),
            int(failure["durationMin"]),
            failure["reason"],
            failure.get("note", ""),
            failure.get("reportedBy", ""),
            now_iso(),
        ),
    )


def delete_failure(conn, failure_id):
    return conn.execute("DELETE FROM failures WHERE id = ?", (failure_id,)).rowcount > 0


def upsert_user(conn, user):
    """Insert or update an account. password_hash is only written when given."""
    existing = conn.execute("SELECT * FROM users WHERE id = ?", (user["id"],)).fetchone()
    password_hash = user.get("password_hash") or (existing["password_hash"] if existing else None)
    must_change = user.get("must_change_password")
    if must_change is None:
        must_change = existing["must_change_password"] if existing else 0
    conn.execute(
        """INSERT INTO users (id, name, email, role, initials, title, line_id, password_hash, must_change_password, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT(id) DO UPDATE SET name=excluded.name, email=excluded.email, role=excluded.role,
             initials=excluded.initials, title=excluded.title, line_id=excluded.line_id,
             password_hash=excluded.password_hash, must_change_password=excluded.must_change_password""",
        (
            user["id"],
            user["name"],
            user.get("email"),
            user["role"],
            user["initials"],
            user.get("title", ""),
            user.get("line"),
            password_hash,
            int(must_change or 0),
            existing["created_at"] if existing else now_iso(),
        ),
    )


def get_user_by_email(conn, email):
    return conn.execute("SELECT * FROM users WHERE lower(email) = lower(?)", (email,)).fetchone()


def get_user(conn, user_id):
    return conn.execute("SELECT * FROM users WHERE id = ?", (user_id,)).fetchone()


def set_password(conn, user_id, password_hash, must_change=False):
    conn.execute(
        "UPDATE users SET password_hash = ?, must_change_password = ? WHERE id = ?",
        (password_hash, int(must_change), user_id),
    )


def create_session(conn, token_hash, user_id, created_at, expires_at):
    conn.execute(
        "INSERT INTO sessions (token_hash, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)",
        (token_hash, user_id, created_at, expires_at),
    )


def get_session(conn, token_hash):
    return conn.execute("SELECT * FROM sessions WHERE token_hash = ?", (token_hash,)).fetchone()


def delete_session(conn, token_hash):
    conn.execute("DELETE FROM sessions WHERE token_hash = ?", (token_hash,))


def delete_user_sessions(conn, user_id):
    conn.execute("DELETE FROM sessions WHERE user_id = ?", (user_id,))


def purge_expired_sessions(conn, now):
    conn.execute("DELETE FROM sessions WHERE expires_at < ?", (now,))


def delete_user(conn, user_id):
    conn.execute("DELETE FROM sessions WHERE user_id = ?", (user_id,))
    return conn.execute("DELETE FROM users WHERE id = ?", (user_id,)).rowcount > 0


def count(conn, table):
    return conn.execute(f"SELECT COUNT(*) AS c FROM {table}").fetchone()["c"]


def dump_json(value):
    return json.dumps(value, separators=(",", ":"))
