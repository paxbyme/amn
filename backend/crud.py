from sqlalchemy.orm import Session
from sqlalchemy import func, or_
from database import Meeting, ActionItem
from schemas import MeetingCreate, MeetingUpdate, ActionItemCreate, ActionItemUpdate
from datetime import datetime
import uuid


# ─── Meetings ────────────────────────────────────────────────────────────────

def create_meeting(db: Session, data: MeetingCreate) -> Meeting:
    meeting = Meeting(
        id=str(uuid.uuid4()),
        title=data.title,
        date=data.date or datetime.utcnow(),
        summary=data.summary,
        decisions=data.decisions or [],
        topics=data.topics or [],
        transcript=data.transcript,
        source=data.source,
        telegram_user_id=data.telegram_user_id,
        telegram_chat_id=data.telegram_chat_id,
        telegram_username=data.telegram_username,
    )
    db.add(meeting)
    db.commit()
    db.refresh(meeting)
    return meeting


def get_meeting(db: Session, meeting_id: str) -> Meeting | None:
    return db.query(Meeting).filter(Meeting.id == meeting_id).first()


def list_meetings(
    db: Session,
    search: str = None,
    date_from: datetime = None,
    date_to: datetime = None,
    skip: int = 0,
    limit: int = 50,
) -> list[Meeting]:
    q = db.query(Meeting)
    if search:
        term = f"%{search}%"
        q = q.filter(
            or_(
                Meeting.title.ilike(term),
                Meeting.summary.ilike(term),
                Meeting.transcript.ilike(term),
            )
        )
    if date_from:
        q = q.filter(Meeting.date >= date_from)
    if date_to:
        q = q.filter(Meeting.date <= date_to)
    return q.order_by(Meeting.date.desc()).offset(skip).limit(limit).all()


def update_meeting(db: Session, meeting_id: str, data: MeetingUpdate) -> Meeting | None:
    meeting = get_meeting(db, meeting_id)
    if not meeting:
        return None
    for field, value in data.model_dump(exclude_none=True).items():
        setattr(meeting, field, value)
    meeting.updated_at = datetime.utcnow()
    db.commit()
    db.refresh(meeting)
    return meeting


def delete_meeting(db: Session, meeting_id: str) -> bool:
    meeting = get_meeting(db, meeting_id)
    if not meeting:
        return False
    db.query(ActionItem).filter(ActionItem.meeting_id == meeting_id).delete()
    db.delete(meeting)
    db.commit()
    return True


# ─── Action Items ─────────────────────────────────────────────────────────────

def create_action_item(db: Session, meeting_id: str, data: ActionItemCreate) -> ActionItem:
    item = ActionItem(
        id=str(uuid.uuid4()),
        meeting_id=meeting_id,
        description=data.description,
        assignee=data.assignee,
        status=data.status,
        due_date=data.due_date,
        notes=data.notes,
    )
    db.add(item)
    db.commit()
    db.refresh(item)
    return item


def get_action_item(db: Session, item_id: str) -> ActionItem | None:
    return db.query(ActionItem).filter(ActionItem.id == item_id).first()


def list_action_items(
    db: Session,
    meeting_id: str = None,
    status: str = None,
    assignee: str = None,
) -> list[ActionItem]:
    q = db.query(ActionItem)
    if meeting_id:
        q = q.filter(ActionItem.meeting_id == meeting_id)
    if status:
        q = q.filter(ActionItem.status == status)
    if assignee:
        q = q.filter(ActionItem.assignee.ilike(f"%{assignee}%"))
    return q.order_by(ActionItem.created_at.desc()).all()


def update_action_item(db: Session, item_id: str, data: ActionItemUpdate) -> ActionItem | None:
    item = get_action_item(db, item_id)
    if not item:
        return None
    for field, value in data.model_dump(exclude_none=True).items():
        setattr(item, field, value)
    item.updated_at = datetime.utcnow()
    db.commit()
    db.refresh(item)
    return item


def delete_action_item(db: Session, item_id: str) -> bool:
    item = get_action_item(db, item_id)
    if not item:
        return False
    db.delete(item)
    db.commit()
    return True


def get_meeting_with_items(db: Session, meeting_id: str) -> dict | None:
    meeting = get_meeting(db, meeting_id)
    if not meeting:
        return None
    items = list_action_items(db, meeting_id=meeting_id)
    return {"meeting": meeting, "action_items": items}


# ─── Analytics ────────────────────────────────────────────────────────────────

def get_analytics(db: Session) -> dict:
    total_meetings = db.query(func.count(Meeting.id)).scalar()
    total_items = db.query(func.count(ActionItem.id)).scalar()
    done_items = db.query(func.count(ActionItem.id)).filter(ActionItem.status == "done").scalar()
    open_items = db.query(func.count(ActionItem.id)).filter(ActionItem.status != "done").scalar()

    completion_rate = round((done_items / total_items * 100) if total_items > 0 else 0, 1)

    # Meetings by month (last 6 months)
    meetings = db.query(Meeting).order_by(Meeting.date.desc()).all()
    month_counts: dict = {}
    for m in meetings:
        key = m.date.strftime("%Y-%m")
        month_counts[key] = month_counts.get(key, 0) + 1
    meetings_by_month = [{"month": k, "count": v} for k, v in sorted(month_counts.items())[-6:]]

    # Top topics
    topic_counts: dict = {}
    for m in meetings:
        for t in (m.topics or []):
            topic_counts[t] = topic_counts.get(t, 0) + 1
    top_topics = sorted(
        [{"topic": k, "count": v} for k, v in topic_counts.items()],
        key=lambda x: x["count"],
        reverse=True,
    )[:10]

    # Assignee workload
    items = db.query(ActionItem).all()
    assignee_map: dict = {}
    for item in items:
        name = item.assignee or "Unassigned"
        if name not in assignee_map:
            assignee_map[name] = {"name": name, "total": 0, "open": 0, "done": 0}
        assignee_map[name]["total"] += 1
        if item.status == "done":
            assignee_map[name]["done"] += 1
        else:
            assignee_map[name]["open"] += 1
    assignee_workload = sorted(assignee_map.values(), key=lambda x: x["total"], reverse=True)[:10]

    # Recent activity (last 5 meetings)
    recent = db.query(Meeting).order_by(Meeting.created_at.desc()).limit(5).all()
    recent_activity = [
        {
            "id": m.id,
            "title": m.title,
            "date": m.date.isoformat(),
            "action_items": db.query(func.count(ActionItem.id))
            .filter(ActionItem.meeting_id == m.id)
            .scalar(),
        }
        for m in recent
    ]

    return {
        "total_meetings": total_meetings,
        "total_action_items": total_items,
        "open_action_items": open_items,
        "done_action_items": done_items,
        "completion_rate": completion_rate,
        "meetings_by_month": meetings_by_month,
        "top_topics": top_topics,
        "assignee_workload": assignee_workload,
        "recent_activity": recent_activity,
    }


def get_open_items_by_assignee(db: Session) -> dict:
    """For digest: all open action items grouped by assignee."""
    items = (
        db.query(ActionItem)
        .filter(ActionItem.status != "done")
        .order_by(ActionItem.assignee, ActionItem.created_at)
        .all()
    )
    grouped: dict = {}
    for item in items:
        name = item.assignee or "Unassigned"
        if name not in grouped:
            grouped[name] = []
        meeting = db.query(Meeting).filter(Meeting.id == item.meeting_id).first()
        grouped[name].append(
            {
                "id": item.id,
                "description": item.description,
                "status": item.status,
                "due_date": item.due_date,
                "meeting_title": meeting.title if meeting else "Unknown meeting",
                "meeting_date": meeting.date.strftime("%b %d, %Y") if meeting else "",
            }
        )
    return grouped
