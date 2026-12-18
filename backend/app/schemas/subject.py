from typing import List, Optional

from pydantic import BaseModel, ConfigDict, Field


class ScheduleSlotSchema(BaseModel):
    day: str = Field(..., min_length=2, max_length=15)
    start_time: str = Field(..., min_length=3, max_length=10)
    end_time: str = Field(..., min_length=3, max_length=10)
    room: Optional[str] = Field(default=None, max_length=60)


class SubjectBase(BaseModel):
    code: str = Field(..., min_length=1, max_length=30)
    name: str = Field(..., min_length=1, max_length=150)
    instructor: Optional[str] = Field(default=None, max_length=120)
    credits: Optional[float] = Field(default=None, ge=0, le=20)
    attended_classes: int = Field(default=0, ge=0)
    total_classes: int = Field(default=0, ge=0)
    target_attendance: int = Field(default=75, ge=1, le=100)
    schedule: List[ScheduleSlotSchema] = Field(default_factory=list)


class SubjectCreate(SubjectBase):
    pass


class SubjectUpdate(BaseModel):
    code: Optional[str] = Field(default=None, min_length=1, max_length=30)
    name: Optional[str] = Field(default=None, min_length=1, max_length=150)
    instructor: Optional[str] = Field(default=None, max_length=120)
    credits: Optional[float] = Field(default=None, ge=0, le=20)
    attended_classes: Optional[int] = Field(default=None, ge=0)
    total_classes: Optional[int] = Field(default=None, ge=0)
    target_attendance: Optional[int] = Field(default=None, ge=1, le=100)
    schedule: Optional[List[ScheduleSlotSchema]] = None


class SubjectResponse(SubjectBase):
    id: str
    user_id: str

    model_config = ConfigDict(from_attributes=True)
