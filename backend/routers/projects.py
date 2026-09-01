import sqlite3
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel

from database import get_db

router = APIRouter(tags=["projects"])


class ProjectCreate(BaseModel):
    name: str


@router.get("/projects")
def get_projects():
    with get_db() as conn:
        rows = conn.execute(
            "SELECT id, name, created_at FROM projects ORDER BY name ASC"
        ).fetchall()
    return [dict(r) for r in rows]


@router.post("/projects", status_code=201)
def create_project(body: ProjectCreate):
    name = body.name.strip()
    if not name:
        raise HTTPException(status_code=422, detail="name is required")
    with get_db() as conn:
        try:
            cur = conn.execute("INSERT INTO projects (name) VALUES (?)", (name,))
            project_id = cur.lastrowid
        except sqlite3.IntegrityError:
            existing = conn.execute(
                "SELECT id FROM projects WHERE name = ?", (name,)
            ).fetchone()
            project_id = existing["id"]
    return {"id": project_id, "name": name}
