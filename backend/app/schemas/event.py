import uuid
from datetime import date, datetime, time
from typing import Optional
from pydantic import BaseModel, Field
from app.models.event import EventCategory, EventStatus


class EventCreate(BaseModel):
    title: str = Field(min_length=3, max_length=200)
    description: str = Field(min_length=10, max_length=5000)
    organizer: str = Field(min_length=2, max_length=150)
    category: EventCategory
    event_date: date
    start_time: time
    end_time: time
    venue: str = Field(min_length=2, max_length=255)
    registration_deadline: Optional[datetime] = None
    registration_url: Optional[str] = Field(default=None, max_length=500)
    poster_key: Optional[str] = Field(default=None, max_length=500)
    status: EventStatus = EventStatus.PUBLISHED


class EventUpdate(BaseModel):
    title: Optional[str] = Field(default=None, min_length=3, max_length=200)
    description: Optional[str] = Field(default=None, min_length=10, max_length=5000)
    organizer: Optional[str] = Field(default=None, min_length=2, max_length=150)
    category: Optional[EventCategory] = None
    event_date: Optional[date] = None
    start_time: Optional[time] = None
    end_time: Optional[time] = None
    venue: Optional[str] = Field(default=None, min_length=2, max_length=255)
    registration_deadline: Optional[datetime] = None
    registration_url: Optional[str] = Field(default=None, max_length=500)
    poster_key: Optional[str] = Field(default=None, max_length=500)
    status: Optional[EventStatus] = None


class EventOut(BaseModel):
    id: uuid.UUID
    title: str
    description: str
    organizer: str
    category: EventCategory
    event_date: date
    start_time: time
    end_time: time
    venue: str
    registration_deadline: Optional[datetime] = None
    registration_url: Optional[str] = None
    poster_key: Optional[str] = None
    poster_url: Optional[str] = None
    status: EventStatus
    is_saved: bool = False
    created_at: datetime
