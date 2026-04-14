"""
MeetingMind API — FastAPI backend + Telegram bot runner.
"""
import os
import threading
import logging
from contextlib import asynccontextmanager
from datetime import datetime
from typing import Optional

from dotenv import load_dotenv
load_dotenv()

from fastapi import FastAPI, Depends, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session

from database import create_tables, get_db
from schemas import (
    MeetingCreate, MeetingUpdate, MeetingOut, MeetingListOut,
    ActionItemCreate, ActionItemUpdate, ActionItemOut, AnalyticsOut,
)
import crud

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

FRONTEND_URL = os.getenv("FRONTEND_URL", "http://localhost:5173")


# ─── Lifespan ────────────────────────────────────────────────────────────────

@asynccontextmanager
async def lifespan(app: FastAPI):
    create_tables()
    logger.info("Database tables created")

    # Start Telegram bot in background thread
    bot_token = os.getenv("TELEGRAM_BOT_TOKEN", "")
    if bot_token:
        def _run_bot():
            from bot import run_bot
            try:
                run_bot()
            except Exception as e:
                import traceback
                logger.error(f"Bot crashed: {e}\n{traceback.format_exc()}")

        bot_thread = threading.Thread(target=_run_bot, daemon=True, name="telegram-bot")
        bot_thread.start()
        logger.info("Telegram bot started")
    else:
        logger.warning("TELEGRAM_BOT_TOKEN not set — bot disabled")

    yield
    logger.info("Shutting down")


app = FastAPI(
    title="MeetingMind API",
    description="Turn meeting recordings into structured, actionable notes",
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[FRONTEND_URL, "http://localhost:5173", "http://localhost:3000"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# ─── Health ───────────────────────────────────────────────────────────────────

@app.get("/health")
def health():
    return {"status": "ok", "time": datetime.utcnow().isoformat()}


# ─── Meetings ────────────────────────────────────────────────────────────────

@app.get("/api/meetings", response_model=list[MeetingListOut])
def list_meetings(
    search: Optional[str] = Query(None),
    date_from: Optional[str] = Query(None),
    date_to: Optional[str] = Query(None),
    skip: int = 0,
    limit: int = 50,
    db: Session = Depends(get_db),
):
    df = datetime.fromisoformat(date_from) if date_from else None
    dt = datetime.fromisoformat(date_to) if date_to else None
    meetings = crud.list_meetings(db, search=search, date_from=df, date_to=dt, skip=skip, limit=limit)

    result = []
    for m in meetings:
        items = crud.list_action_items(db, meeting_id=m.id)
        open_count = sum(1 for i in items if i.status != "done")
        result.append(
            MeetingListOut(
                id=m.id,
                title=m.title,
                date=m.date,
                summary=m.summary,
                topics=m.topics or [],
                source=m.source,
                open_action_items=open_count,
                total_action_items=len(items),
                decisions_count=len(m.decisions or []),
                created_at=m.created_at,
            )
        )
    return result


@app.get("/api/meetings/{meeting_id}", response_model=MeetingOut)
def get_meeting(meeting_id: str, db: Session = Depends(get_db)):
    data = crud.get_meeting_with_items(db, meeting_id)
    if not data:
        raise HTTPException(status_code=404, detail="Meeting not found")

    m = data["meeting"]
    items = data["action_items"]

    return MeetingOut(
        id=m.id,
        title=m.title,
        date=m.date,
        summary=m.summary,
        decisions=m.decisions or [],
        topics=m.topics or [],
        transcript=m.transcript,
        source=m.source,
        telegram_user_id=m.telegram_user_id,
        telegram_username=m.telegram_username,
        action_items=[
            ActionItemOut(
                id=i.id,
                meeting_id=i.meeting_id,
                description=i.description,
                assignee=i.assignee,
                status=i.status,
                due_date=i.due_date,
                notes=i.notes,
                created_at=i.created_at,
                updated_at=i.updated_at,
            )
            for i in items
        ],
        created_at=m.created_at,
        updated_at=m.updated_at,
    )


@app.post("/api/meetings", response_model=MeetingOut, status_code=201)
def create_meeting(data: MeetingCreate, db: Session = Depends(get_db)):
    meeting = crud.create_meeting(db, data)
    return get_meeting(meeting.id, db)


@app.patch("/api/meetings/{meeting_id}", response_model=MeetingOut)
def update_meeting(meeting_id: str, data: MeetingUpdate, db: Session = Depends(get_db)):
    meeting = crud.update_meeting(db, meeting_id, data)
    if not meeting:
        raise HTTPException(status_code=404, detail="Meeting not found")
    return get_meeting(meeting_id, db)


@app.delete("/api/meetings/{meeting_id}", status_code=204)
def delete_meeting(meeting_id: str, db: Session = Depends(get_db)):
    if not crud.delete_meeting(db, meeting_id):
        raise HTTPException(status_code=404, detail="Meeting not found")


# ─── Action Items ─────────────────────────────────────────────────────────────

@app.get("/api/action-items", response_model=list[ActionItemOut])
def list_all_action_items(
    status: Optional[str] = Query(None),
    assignee: Optional[str] = Query(None),
    db: Session = Depends(get_db),
):
    return crud.list_action_items(db, status=status, assignee=assignee)


@app.post("/api/meetings/{meeting_id}/action-items", response_model=ActionItemOut, status_code=201)
def create_action_item(meeting_id: str, data: ActionItemCreate, db: Session = Depends(get_db)):
    if not crud.get_meeting(db, meeting_id):
        raise HTTPException(status_code=404, detail="Meeting not found")
    return crud.create_action_item(db, meeting_id, data)


@app.patch("/api/action-items/{item_id}", response_model=ActionItemOut)
def update_action_item(item_id: str, data: ActionItemUpdate, db: Session = Depends(get_db)):
    item = crud.update_action_item(db, item_id, data)
    if not item:
        raise HTTPException(status_code=404, detail="Action item not found")
    return item


@app.delete("/api/action-items/{item_id}", status_code=204)
def delete_action_item(item_id: str, db: Session = Depends(get_db)):
    if not crud.delete_action_item(db, item_id):
        raise HTTPException(status_code=404, detail="Action item not found")


# ─── Analytics ────────────────────────────────────────────────────────────────

@app.get("/api/analytics")
def get_analytics(db: Session = Depends(get_db)):
    return crud.get_analytics(db)


# ─── Digest ───────────────────────────────────────────────────────────────────

@app.get("/api/digest")
def get_digest(db: Session = Depends(get_db)):
    """Return all open action items grouped by assignee for the weekly digest."""
    return crud.get_open_items_by_assignee(db)


# ─── Entry point ─────────────────────────────────────────────────────────────

# ─── Serve React frontend (production) ───────────────────────────────────────

_static_dir = os.path.join(os.path.dirname(__file__), "static")
if os.path.isdir(_static_dir):
    _assets = os.path.join(_static_dir, "assets")
    if os.path.isdir(_assets):
        app.mount("/assets", StaticFiles(directory=_assets), name="assets")

    @app.get("/{full_path:path}", include_in_schema=False)
    async def spa_catch_all(full_path: str):
        candidate = os.path.join(_static_dir, full_path)
        if full_path and os.path.isfile(candidate):
            return FileResponse(candidate)
        return FileResponse(os.path.join(_static_dir, "index.html"))


# ─── Entry point ─────────────────────────────────────────────────────────────

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(
        "main:app",
        host=os.getenv("API_HOST", "0.0.0.0"),
        # Railway injects PORT; fall back to API_PORT then 8000
        port=int(os.getenv("PORT", os.getenv("API_PORT", "8000"))),
        reload=False,
    )
