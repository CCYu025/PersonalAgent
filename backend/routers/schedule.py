from fastapi import APIRouter, HTTPException
from pydantic import BaseModel
from datetime import date as DateType

from database import get_db

router = APIRouter(tags=["schedule"])


class ScheduleCreate(BaseModel):
    date: str
    description: str


@router.get("/schedules")
def get_schedules():
    with get_db() as conn:
        rows = conn.execute(
            "SELECT id, date, description, status, created_at FROM schedules "
            "WHERE status = 'active' ORDER BY date ASC, created_at ASC"
        ).fetchall()
    return [dict(r) for r in rows]


@router.post("/schedules", status_code=201)
def create_schedule(body: ScheduleCreate):
    if not body.date or not body.description.strip():
        raise HTTPException(status_code=422, detail="date and description are required")
    with get_db() as conn:
        cur = conn.execute(
            "INSERT INTO schedules (date, description, status) VALUES (?, ?, 'pending_undo')",
            (body.date, body.description.strip()),
        )
        schedule_id = cur.lastrowid
        same_day = conn.execute(
            "SELECT COUNT(*) as cnt FROM schedules WHERE date = ? AND status = 'active'",
            (body.date,),
        ).fetchone()["cnt"]
    return {
        "id": schedule_id,
        "date": body.date,
        "description": body.description.strip(),
        "status": "pending_undo",
        "same_day_count": same_day,
    }


@router.patch("/schedules/{schedule_id}/commit")
def commit_schedule(schedule_id: int):
    with get_db() as conn:
        row = conn.execute(
            "SELECT id, status FROM schedules WHERE id = ?", (schedule_id,)
        ).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Schedule not found")
        if row["status"] != "pending_undo":
            raise HTTPException(status_code=409, detail="Schedule is not in pending_undo state")
        conn.execute(
            "UPDATE schedules SET status = 'active' WHERE id = ?", (schedule_id,)
        )
    return {"id": schedule_id, "status": "active"}


class ScheduleUpdate(BaseModel):
    date: str
    description: str


@router.patch("/schedules/{schedule_id}")
def update_schedule(schedule_id: int, body: ScheduleUpdate):
    if not body.date or not body.description.strip():
        raise HTTPException(status_code=422, detail="date and description are required")
    with get_db() as conn:
        row = conn.execute(
            "SELECT id, status FROM schedules WHERE id = ?", (schedule_id,)
        ).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Schedule not found")
        if row["status"] != "active":
            raise HTTPException(status_code=409, detail="Only active schedules can be updated")
        conn.execute(
            "UPDATE schedules SET date = ?, description = ? WHERE id = ?",
            (body.date, body.description.strip(), schedule_id),
        )
    return {"id": schedule_id, "date": body.date, "description": body.description.strip(), "status": "active"}


@router.delete("/schedules/{schedule_id}", status_code=204)
def delete_schedule(schedule_id: int):
    with get_db() as conn:
        row = conn.execute(
            "SELECT id FROM schedules WHERE id = ?", (schedule_id,)
        ).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Schedule not found")
        conn.execute("DELETE FROM schedules WHERE id = ?", (schedule_id,))
