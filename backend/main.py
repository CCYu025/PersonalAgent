from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from contextlib import asynccontextmanager

from database import init_db, cleanup_stale_pending_undo
from routers import schedule, memory, settings, report, projects
from services.memory_service import check_daily_summarize, run_summarize
import asyncio


@asynccontextmanager
async def lifespan(app: FastAPI):
    init_db()
    cleanup_stale_pending_undo()
    if check_daily_summarize():
        asyncio.get_event_loop().run_in_executor(None, run_summarize)
    yield


app = FastAPI(title="PersonalAgent API", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://localhost:5174"],
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(report.router, prefix="/api")
app.include_router(schedule.router, prefix="/api")
app.include_router(memory.router, prefix="/api")
app.include_router(settings.router, prefix="/api")
app.include_router(projects.router, prefix="/api")
