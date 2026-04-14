from pydantic import BaseModel
from typing import List, Optional
from datetime import datetime


class ActionItemCreate(BaseModel):
    description: str
    assignee: Optional[str] = None
    status: str = "todo"
    due_date: Optional[str] = None
    notes: Optional[str] = None


class ActionItemUpdate(BaseModel):
    description: Optional[str] = None
    assignee: Optional[str] = None
    status: Optional[str] = None
    due_date: Optional[str] = None
    notes: Optional[str] = None


class ActionItemOut(BaseModel):
    id: str
    meeting_id: str
    description: str
    assignee: Optional[str]
    status: str
    due_date: Optional[str]
    notes: Optional[str]
    created_at: datetime
    updated_at: datetime

    class Config:
        from_attributes = True


class MeetingCreate(BaseModel):
    title: Optional[str] = None
    date: Optional[datetime] = None
    summary: Optional[str] = None
    decisions: Optional[List[str]] = []
    topics: Optional[List[str]] = []
    transcript: Optional[str] = None
    source: str = "audio"
    telegram_user_id: Optional[str] = None
    telegram_chat_id: Optional[str] = None
    telegram_username: Optional[str] = None


class MeetingUpdate(BaseModel):
    title: Optional[str] = None
    summary: Optional[str] = None
    decisions: Optional[List[str]] = None
    topics: Optional[List[str]] = None
    transcript: Optional[str] = None


class MeetingOut(BaseModel):
    id: str
    title: Optional[str]
    date: datetime
    summary: Optional[str]
    decisions: List[str]
    topics: List[str]
    transcript: Optional[str]
    source: str
    telegram_user_id: Optional[str]
    telegram_username: Optional[str]
    action_items: List[ActionItemOut] = []
    created_at: datetime
    updated_at: datetime

    class Config:
        from_attributes = True


class MeetingListOut(BaseModel):
    id: str
    title: Optional[str]
    date: datetime
    summary: Optional[str]
    topics: List[str]
    source: str
    open_action_items: int = 0
    total_action_items: int = 0
    decisions_count: int = 0
    created_at: datetime

    class Config:
        from_attributes = True


class AnalyticsOut(BaseModel):
    total_meetings: int
    total_action_items: int
    open_action_items: int
    done_action_items: int
    completion_rate: float
    meetings_by_month: List[dict]
    top_topics: List[dict]
    assignee_workload: List[dict]
    recent_activity: List[dict]
