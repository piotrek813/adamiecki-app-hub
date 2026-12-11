"""Line Scheduling Studio API.

FastAPI service backing the React frontend. All routes are exposed under
/api so the same relative URLs work through the Vite dev proxy and through
nginx in the container.

Authentication: email + password login issues an opaque session token that
the client sends as `Authorization: Bearer <token>`. Only a SHA-256 hash of
the token is stored server-side, and every write endpoint is role-guarded.
"""
import os
import uuid
from contextlib import asynccontextmanager
from datetime import date, datetime, timedelta, timezone
from typing import List, Optional

from dotenv import load_dotenv
from fastapi import Depends, FastAPI, Header, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

load_dotenv()

from apphub_utility.constants import is_local  # noqa: E402  (must follow load_dotenv)

import db  # noqa: E402
import security  # noqa: E402
import seed_data  # noqa: E402

SESSION_HOURS = int(os.getenv("SCHEDULING_SESSION_HOURS", "12"))
ROLE_RANK = {"viewer": 1, "operator": 2, "planner": 3, "admin": 4}


# --------------------------------------------------------------------------
# Schemas
# --------------------------------------------------------------------------

class Shift(BaseModel):
    id: str
    name: str
    start: str
    end: str
    workers: int = Field(ge=1)


class Break(BaseModel):
    id: str
    name: str
    start: str
    duration: int = Field(ge=1)


class Line(BaseModel):
    id: str
    name: str
    code: str
    baseWorkers: int = Field(ge=1)
    shifts: List[Shift] = []
    breaks: List[Break] = []


class Family(BaseModel):
    id: str
    name: str
    color: str = "#60606c"


class Product(BaseModel):
    code: str
    name: str
    familyId: str
    outputPerHour: int = Field(ge=1)


class User(BaseModel):
    id: str
    name: str
    email: Optional[str] = None
    role: str
    initials: str
    title: Optional[str] = ""
    line: Optional[str] = None
    mustChangePassword: bool = False
    hasPassword: bool = False


class UserCreate(BaseModel):
    name: str = Field(min_length=2)
    email: str = Field(min_length=5)
    role: str
    title: Optional[str] = ""
    line: Optional[str] = None
    password: str = Field(min_length=8)


class UserUpdate(BaseModel):
    name: Optional[str] = None
    email: Optional[str] = None
    role: Optional[str] = None
    title: Optional[str] = None
    line: Optional[str] = None


class LoginRequest(BaseModel):
    email: str
    password: str


class PasswordChange(BaseModel):
    currentPassword: Optional[str] = None
    newPassword: str = Field(min_length=8)


class Job(BaseModel):
    id: str
    productCode: str
    familyId: str
    quantity: int = Field(ge=1)
    start: int
    end: int
    status: str = "planned"
    produced: int = 0
    changeoverFrom: Optional[str] = None
    changeoverMin: int = 0


class Schedule(BaseModel):
    dateKey: str
    items: List[Job]


class Failure(BaseModel):
    id: Optional[str] = None
    lineId: str
    jobId: Optional[str] = None
    start: int
    durationMin: int = Field(ge=1)
    reason: str
    note: Optional[str] = ""
    reportedBy: Optional[str] = ""


class MasterData(BaseModel):
    families: List[Family]
    products: List[Product]
    matrix: dict
    lines: List[Line]


class ProductionReport(BaseModel):
    produced: int = Field(ge=0)


# --------------------------------------------------------------------------
# Startup / seeding
# --------------------------------------------------------------------------

def seed_if_empty() -> None:
    with db.connection() as conn:
        if db.count(conn, "families"):
            return
        db.replace_master_data(conn, seed_data.FAMILIES, seed_data.PRODUCTS, seed_data.MATRIX, seed_data.LINES)
        for user in seed_data.USERS:
            db.upsert_user(conn, user)
        today = date.today()
        for line_id, sched in seed_data.demo_schedules(today).items():
            db.save_schedule(conn, line_id, sched["dateKey"], sched["items"])
        for failure in seed_data.demo_failures(today):
            failure = {**failure, "id": failure["id"] or str(uuid.uuid4())}
            db.insert_failure(conn, failure)


def ensure_passwords() -> None:
    """Give every account without a password the initial demo password."""
    with db.connection() as conn:
        for row in conn.execute("SELECT id, password_hash FROM users").fetchall():
            if not row["password_hash"]:
                db.set_password(conn, row["id"], security.hash_password(security.default_password()), True)


@asynccontextmanager
async def lifespan(_app: FastAPI):
    db.init_db()
    seed_if_empty()
    ensure_passwords()
    yield


app = FastAPI(title="Line Scheduling Studio API", version="1.1.0", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)


# --------------------------------------------------------------------------
# Auth dependencies
# --------------------------------------------------------------------------

def public_user(row) -> dict:
    return {
        "id": row["id"],
        "name": row["name"],
        "email": row["email"],
        "role": row["role"],
        "initials": row["initials"],
        "title": row["title"],
        "line": row["line_id"],
        "mustChangePassword": bool(row["must_change_password"]),
    }


def current_user(authorization: Optional[str] = Header(default=None)):
    if not authorization or not authorization.lower().startswith("bearer "):
        raise HTTPException(status_code=401, detail="Not authenticated")
    token = authorization.split(" ", 1)[1].strip()
    fingerprint = security.token_fingerprint(token)
    now = datetime.now(timezone.utc).isoformat(timespec="seconds")
    with db.connection() as conn:
        session = db.get_session(conn, fingerprint)
        if not session:
            raise HTTPException(status_code=401, detail="Session expired, please sign in again")
        if session["expires_at"] < now:
            db.delete_session(conn, fingerprint)
            raise HTTPException(status_code=401, detail="Session expired, please sign in again")
        user = db.get_user(conn, session["user_id"])
        if not user:
            raise HTTPException(status_code=401, detail="Account no longer exists")
        return public_user(user)


def require_role(minimum: str):
    def guard(user=Depends(current_user)):
        if ROLE_RANK.get(user["role"], 0) < ROLE_RANK[minimum]:
            raise HTTPException(status_code=403, detail=f"Requires the {minimum} role")
        return user

    return guard


# --------------------------------------------------------------------------
# Auth routes
# --------------------------------------------------------------------------

@app.post("/api/auth/login")
def login(payload: LoginRequest):
    with db.connection() as conn:
        row = db.get_user_by_email(conn, payload.email.strip())
        if not row or not security.verify_password(payload.password, row["password_hash"]):
            raise HTTPException(status_code=401, detail="Incorrect email or password")
        token = security.new_token()
        now = datetime.now(timezone.utc)
        db.purge_expired_sessions(conn, now.isoformat(timespec="seconds"))
        db.create_session(
            conn,
            security.token_fingerprint(token),
            row["id"],
            now.isoformat(timespec="seconds"),
            (now + timedelta(hours=SESSION_HOURS)).isoformat(timespec="seconds"),
        )
        return {"token": token, "user": public_user(row)}


@app.post("/api/auth/logout")
def logout(authorization: Optional[str] = Header(default=None)):
    if authorization and authorization.lower().startswith("bearer "):
        token = authorization.split(" ", 1)[1].strip()
        with db.connection() as conn:
            db.delete_session(conn, security.token_fingerprint(token))
    return {"status": "signed out"}


@app.get("/api/auth/me")
def me(user=Depends(current_user)):
    return user


@app.post("/api/auth/password")
def change_password(payload: PasswordChange, user=Depends(current_user)):
    with db.connection() as conn:
        row = db.get_user(conn, user["id"])
        if not row:
            raise HTTPException(status_code=404, detail="Account not found")
        if not row["must_change_password"]:
            if not payload.currentPassword or not security.verify_password(payload.currentPassword, row["password_hash"]):
                raise HTTPException(status_code=400, detail="Current password is incorrect")
        db.set_password(conn, user["id"], security.hash_password(payload.newPassword), False)
        db.delete_user_sessions(conn, user["id"])
        return {"status": "password updated"}


# --------------------------------------------------------------------------
# Data routes
# --------------------------------------------------------------------------

@app.get("/api/health")
def health():
    return {"status": "ok", "mode": "local" if is_local else "cloud"}


@app.get("/api/state")
def read_state(_user=Depends(current_user)):
    with db.connection() as conn:
        return db.get_state(conn)


@app.put("/api/master-data")
def write_master_data(payload: MasterData, _user=Depends(require_role("admin"))):
    with db.connection() as conn:
        db.replace_master_data(
            conn,
            [f.model_dump() for f in payload.families],
            [p.model_dump() for p in payload.products],
            payload.matrix,
            [line.model_dump() for line in payload.lines],
        )
        return db.get_state(conn)


@app.put("/api/schedules/{line_id}/{date_key}")
def write_schedule(line_id: str, date_key: str, payload: Schedule, _user=Depends(require_role("planner"))):
    with db.connection() as conn:
        if not conn.execute("SELECT 1 FROM lines WHERE id = ?", (line_id,)).fetchone():
            raise HTTPException(status_code=404, detail="Line not found")
        db.save_schedule(conn, line_id, date_key, [job.model_dump() for job in payload.items])
        return db.get_schedules(conn)


@app.patch("/api/schedules/{line_id}/jobs/{job_id}/production")
def report_production(line_id: str, job_id: str, payload: ProductionReport, _user=Depends(require_role("operator"))):
    with db.connection() as conn:
        if not db.update_production(conn, line_id, job_id, payload.produced):
            raise HTTPException(status_code=404, detail="Job not found")
        return db.get_schedules(conn)


@app.post("/api/failures")
def create_failure(payload: Failure, _user=Depends(require_role("operator"))):
    failure = payload.model_dump()
    failure["id"] = failure.get("id") or str(uuid.uuid4())
    with db.connection() as conn:
        db.insert_failure(conn, failure)
        return db.get_failures(conn)


@app.delete("/api/failures/{failure_id}")
def remove_failure(failure_id: str, _user=Depends(require_role("operator"))):
    with db.connection() as conn:
        if not db.delete_failure(conn, failure_id):
            raise HTTPException(status_code=404, detail="Failure not found")
        return db.get_failures(conn)


@app.post("/api/users")
def create_user(payload: UserCreate, _user=Depends(require_role("admin"))):
    if payload.role not in ROLE_RANK:
        raise HTTPException(status_code=400, detail="Unknown role")
    initials = "".join(part[0] for part in payload.name.split() if part)[:2].upper() or "NA"
    account = {
        "id": str(uuid.uuid4()),
        "name": payload.name.strip(),
        "email": payload.email.strip().lower(),
        "role": payload.role,
        "initials": initials,
        "title": payload.title or "",
        "line": payload.line,
        "password_hash": security.hash_password(payload.password),
        "must_change_password": 1,
    }
    with db.connection() as conn:
        if db.get_user_by_email(conn, account["email"]):
            raise HTTPException(status_code=409, detail="An account with this email already exists")
        db.upsert_user(conn, account)
        return db.get_users(conn)


@app.put("/api/users/{user_id}")
def update_user(user_id: str, payload: UserUpdate, user=Depends(require_role("admin"))):
    with db.connection() as conn:
        row = db.get_user(conn, user_id)
        if not row:
            raise HTTPException(status_code=404, detail="User not found")
        patch = payload.model_dump(exclude_none=True)
        if "role" in patch and patch["role"] not in ROLE_RANK:
            raise HTTPException(status_code=400, detail="Unknown role")
        if user_id == user["id"] and patch.get("role") and patch["role"] != row["role"]:
            raise HTTPException(status_code=400, detail="You cannot change your own role")
        if "email" in patch:
            other = db.get_user_by_email(conn, patch["email"])
            if other and other["id"] != user_id:
                raise HTTPException(status_code=409, detail="An account with this email already exists")
        db.upsert_user(
            conn,
            {
                "id": user_id,
                "name": patch.get("name", row["name"]),
                "email": patch.get("email", row["email"]),
                "role": patch.get("role", row["role"]),
                "initials": row["initials"],
                "title": patch.get("title", row["title"]),
                "line": patch.get("line", row["line_id"]),
            },
        )
        return db.get_users(conn)


@app.post("/api/users/{user_id}/reset-password")
def reset_password(user_id: str, _user=Depends(require_role("admin"))):
    with db.connection() as conn:
        if not db.get_user(conn, user_id):
            raise HTTPException(status_code=404, detail="User not found")
        temporary = security.default_password()
        db.set_password(conn, user_id, security.hash_password(temporary), True)
        db.delete_user_sessions(conn, user_id)
        return {"temporaryPassword": temporary}


@app.delete("/api/users/{user_id}")
def remove_user(user_id: str, user=Depends(require_role("admin"))):
    with db.connection() as conn:
        if user_id == user["id"]:
            raise HTTPException(status_code=400, detail="You cannot delete your own account")
        if db.count(conn, "users") <= 1:
            raise HTTPException(status_code=400, detail="At least one account must remain")
        if not db.delete_user(conn, user_id):
            raise HTTPException(status_code=404, detail="User not found")
        return db.get_users(conn)


@app.post("/api/reset")
def reset_demo(_user=Depends(require_role("admin"))):
    with db.connection() as conn:
        for table in ("jobs", "schedules", "failures", "breaks", "shifts", "lines", "changeover", "products", "families", "sessions", "users"):
            conn.execute(f"DELETE FROM {table}")
    seed_if_empty()
    ensure_passwords()
    with db.connection() as conn:
        return db.get_state(conn)


if __name__ == "__main__":
    import uvicorn

    uvicorn.run(app, host="0.0.0.0", port=int(os.getenv("PORT", "8000")))
