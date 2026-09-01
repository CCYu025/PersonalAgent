import json
from datetime import date, timedelta
from fastapi import APIRouter, HTTPException
from fastapi.responses import StreamingResponse
from pydantic import BaseModel

from database import get_db
from services.claude_service import (
    build_system_prompt,
    stream_report,
    get_feedback_after_confirm,
)
from services.memory_service import write_layer2

router = APIRouter(tags=["report"])


def _sse(payload: dict) -> str:
    return f"data: {json.dumps(payload, ensure_ascii=False)}\n\n"


def _get_setting(conn, key: str) -> str:
    row = conn.execute("SELECT value FROM settings WHERE key = ?", (key,)).fetchone()
    return row["value"] if row else ""


def _get_layer3(conn) -> list[str]:
    rows = conn.execute(
        "SELECT content FROM memories WHERE layer = 'long' ORDER BY created_at DESC LIMIT 20"
    ).fetchall()
    return [r["content"] for r in rows]


def _get_layer2(conn, days: int = 3) -> list[str]:
    since = (date.today() - timedelta(days=days)).isoformat()
    rows = conn.execute(
        "SELECT content FROM memories WHERE layer = 'short' AND created_at >= ? ORDER BY created_at DESC",
        (since,),
    ).fetchall()
    return [r["content"] for r in rows]


def _get_today_schedules(conn) -> list[dict]:
    today = date.today().isoformat()
    rows = conn.execute(
        "SELECT id, date, description FROM schedules WHERE date = ? AND status = 'active'",
        (today,),
    ).fetchall()
    return [dict(r) for r in rows]


def _get_today_completed(conn) -> list[str]:
    today = date.today().isoformat()
    rows = conn.execute(
        "SELECT description FROM tasks WHERE date = ? AND status IN ('done', 'pending_undo')",
        (today,),
    ).fetchall()
    return [r["description"] for r in rows]


def _is_cold_start(conn) -> bool:
    profile = _get_setting(conn, "profile")
    has_memories = conn.execute("SELECT COUNT(*) as cnt FROM memories").fetchone()["cnt"] > 0
    return not profile.strip() and not has_memories


@router.get("/report")
def trigger_report():
    with get_db() as conn:
        if _is_cold_start(conn):
            def cold_start_stream():
                yield _sse({"type": "cold_start"})
            return StreamingResponse(cold_start_stream(), media_type="text/event-stream")

        profile = _get_setting(conn, "profile")
        layer3 = _get_layer3(conn)
        layer2 = _get_layer2(conn)
        completed_today = _get_today_completed(conn)
        completed_set = set(completed_today)
        pending_schedules = [
            s for s in _get_today_schedules(conn)
            if s["description"] not in completed_set
        ]

    # Claude only supplements schedules; schedules are pre-emitted verbatim
    system = build_system_prompt(profile, layer3, layer2, pending_schedules, completed_today)
    today_str = date.today().strftime("%Y-%m-%d")

    def event_stream():
        try:
            for desc in completed_today:
                yield _sse({"type": "completed_task", "description": desc})
            for sched in pending_schedules:
                yield _sse({"type": "schedule_task", "schedule_id": sched["id"], "description": sched["description"]})
            for chunk in stream_report(system, today_str, completed_today):
                yield _sse({"type": "chunk", "text": chunk})
            yield _sse({"type": "done"})
        except Exception as e:
            error_type = "timeout" if "timeout" in str(e).lower() else "error"
            yield _sse({"type": "error", "error_type": error_type, "message": str(e)})

    return StreamingResponse(event_stream(), media_type="text/event-stream")


class ConfirmBody(BaseModel):
    task_ids: list[int]
    descriptions: list[str]
    schedule_ids: list[int | None] = []


@router.post("/report/confirm")
def confirm_report(body: ConfirmBody):
    if not body.task_ids:
        raise HTTPException(status_code=422, detail="task_ids is required")
    if len(body.schedule_ids) != len(body.task_ids):
        raise HTTPException(status_code=422, detail="schedule_ids must be the same length as task_ids")

    today = date.today().isoformat()
    tomorrow = (date.today() + timedelta(days=1)).isoformat()

    with get_db() as conn:
        for tid, desc, sid in zip(body.task_ids, body.descriptions, body.schedule_ids):
            # category/project_id 一律以後端反查 schedule 為準，不信任前端傳入的值；
            # 找不到對應 schedule（sid 為 None 或該筆已不存在）時退回「未分類」/ 無專案。
            category = "未分類"
            project_id = None
            if sid is not None:
                srow = conn.execute(
                    "SELECT category, project_id FROM schedules WHERE id = ?", (sid,)
                ).fetchone()
                if srow:
                    category = srow["category"]
                    project_id = srow["project_id"]

            existing = conn.execute("SELECT id FROM tasks WHERE id = ?", (tid,)).fetchone()
            if existing:
                conn.execute(
                    "UPDATE tasks SET status = 'pending_undo', category = ?, project_id = ? WHERE id = ?",
                    (category, project_id, tid),
                )
            else:
                conn.execute(
                    "INSERT INTO tasks (id, description, date, status, source, category, project_id) "
                    "VALUES (?, ?, ?, 'pending_undo', 'report', ?, ?)",
                    (tid, desc, today, category, project_id),
                )

        # Delete confirmed schedules by their exact DB id (not string matching)
        for sid in body.schedule_ids:
            if sid is not None:
                conn.execute("DELETE FROM schedules WHERE id = ?", (sid,))

        remaining = conn.execute(
            "SELECT description FROM tasks WHERE date = ? AND status = 'pending'",
            (today,),
        ).fetchall()
        remaining_descs = [r["description"] for r in remaining]

        tomorrow_schedules = conn.execute(
            "SELECT date, description FROM schedules WHERE date = ? AND status = 'active'",
            (tomorrow,),
        ).fetchall()
        tomorrow_list = [dict(r) for r in tomorrow_schedules]

        profile = _get_setting(conn, "profile")
        layer3 = _get_layer3(conn)

    write_layer2(body.descriptions, today)

    try:
        feedback = get_feedback_after_confirm(
            completed=body.descriptions,
            remaining=remaining_descs,
            tomorrow_schedules=tomorrow_list,
            profile=profile,
            layer3=layer3,
        )
    except Exception:
        feedback = "已記錄完成的工作項目。"

    return {
        "confirmed_ids": body.task_ids,
        "remaining": remaining_descs,
        "feedback": feedback,
    }


@router.patch("/tasks/{task_id}/commit")
def commit_task(task_id: int):
    with get_db() as conn:
        row = conn.execute("SELECT status FROM tasks WHERE id = ?", (task_id,)).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Task not found")
        if row["status"] != "pending_undo":
            raise HTTPException(status_code=409, detail="Task is not in pending_undo state")
        conn.execute("UPDATE tasks SET status = 'done' WHERE id = ?", (task_id,))
    return {"id": task_id, "status": "done"}


@router.delete("/tasks/{task_id}", status_code=204)
def delete_task(task_id: int):
    with get_db() as conn:
        row = conn.execute("SELECT id FROM tasks WHERE id = ?", (task_id,)).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Task not found")
        conn.execute("DELETE FROM tasks WHERE id = ?", (task_id,))
