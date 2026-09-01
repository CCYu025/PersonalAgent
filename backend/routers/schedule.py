from fastapi import APIRouter, HTTPException
from pydantic import BaseModel
from datetime import date as DateType

from database import get_db, CATEGORIES

router = APIRouter(tags=["schedule"])


class ScheduleCreate(BaseModel):
    date: str
    description: str
    category: str
    project_id: int | None = None


@router.get("/schedules")
def get_schedules():
    with get_db() as conn:
        rows = conn.execute(
            "SELECT id, date, description, status, category, project_id, created_at FROM schedules "
            "WHERE status = 'active' ORDER BY date ASC, created_at ASC"
        ).fetchall()
    return [dict(r) for r in rows]


@router.post("/schedules", status_code=201)
def create_schedule(body: ScheduleCreate):
    if not body.date or not body.description.strip():
        raise HTTPException(status_code=422, detail="date and description are required")
    if body.category not in CATEGORIES:
        raise HTTPException(status_code=422, detail=f"category must be one of {CATEGORIES}")
    with get_db() as conn:
        cur = conn.execute(
            "INSERT INTO schedules (date, description, status, category, project_id) "
            "VALUES (?, ?, 'pending_undo', ?, ?)",
            (body.date, body.description.strip(), body.category, body.project_id),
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
        "category": body.category,
        "project_id": body.project_id,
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


@router.patch("/schedules/{schedule_id}/complete")
def complete_schedule(schedule_id: int):
    """清單頁打勾完成：active -> pending_complete，開始 5 秒可撤銷倒數。"""
    with get_db() as conn:
        row = conn.execute(
            "SELECT id, status FROM schedules WHERE id = ?", (schedule_id,)
        ).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Schedule not found")
        if row["status"] != "active":
            raise HTTPException(status_code=409, detail="Schedule is not in active state")
        conn.execute(
            "UPDATE schedules SET status = 'pending_complete' WHERE id = ?", (schedule_id,)
        )
    return {"id": schedule_id, "status": "pending_complete"}


@router.patch("/schedules/{schedule_id}/complete-undo")
def undo_complete_schedule(schedule_id: int):
    """5 秒倒數內使用者按撤銷：pending_complete -> active。"""
    with get_db() as conn:
        row = conn.execute(
            "SELECT id, status FROM schedules WHERE id = ?", (schedule_id,)
        ).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Schedule not found")
        if row["status"] != "pending_complete":
            raise HTTPException(status_code=409, detail="Schedule is not in pending_complete state")
        conn.execute(
            "UPDATE schedules SET status = 'active' WHERE id = ?", (schedule_id,)
        )
    return {"id": schedule_id, "status": "active"}


@router.patch("/schedules/{schedule_id}/complete-commit")
def commit_complete_schedule(schedule_id: int):
    """5 秒倒數結束、未撤銷：反查該筆 schedule 的 category/project_id 寫入
    新建的 task（status='done', source='schedule'），再刪除該筆 schedule。"""
    today = DateType.today().isoformat()
    with get_db() as conn:
        row = conn.execute(
            "SELECT id, description, category, project_id, status FROM schedules WHERE id = ?",
            (schedule_id,),
        ).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Schedule not found")
        if row["status"] != "pending_complete":
            raise HTTPException(status_code=409, detail="Schedule is not in pending_complete state")
        cur = conn.execute(
            "INSERT INTO tasks (description, date, status, source, category, project_id) "
            "VALUES (?, ?, 'done', 'schedule', ?, ?)",
            (row["description"], today, row["category"], row["project_id"]),
        )
        task_id = cur.lastrowid
        conn.execute("DELETE FROM schedules WHERE id = ?", (schedule_id,))
    return {"task_id": task_id, "schedule_id": schedule_id, "status": "done"}
