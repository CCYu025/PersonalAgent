from fastapi import APIRouter, BackgroundTasks
from services.memory_service import run_summarize, should_summarize

router = APIRouter(tags=["memory"])


@router.post("/memory/summarize")
def summarize_memory(background_tasks: BackgroundTasks):
    if not should_summarize():
        return {"status": "skipped", "reason": "recently summarized or insufficient data"}
    background_tasks.add_task(run_summarize)
    return {"status": "started"}


@router.post("/memory/summarize/force")
def force_summarize():
    """強制執行彙整（不受防重複限制，供測試用）"""
    result = run_summarize()
    return {"status": "done", **result}
