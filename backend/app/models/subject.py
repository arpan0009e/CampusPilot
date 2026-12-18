from typing import List, Optional

from pydantic import BaseModel, Field


class ScheduleSlot(BaseModel):
    """Weekly class slot for a subject."""

    day: str  # e.g. Mon, Tue, Wed, Thu, Fri, Sat
    start_time: str  # e.g. 09:00
    end_time: str  # e.g. 10:00
    room: Optional[str] = None


class Subject(BaseModel):
    """Course / Subject model for CampusPilot."""

    id: Optional[str] = Field(default=None, alias="_id")
    user_id: str
    code: str
    name: str
    instructor: Optional[str] = None
    credits: Optional[float] = None
    attended_classes: int = 0
    total_classes: int = 0
    target_attendance: int = 75
    schedule: List[ScheduleSlot] = Field(default_factory=list)

    class Config:
        populate_by_name = True
        from_attributes = True
