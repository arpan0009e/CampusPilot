from pydantic import BaseModel, Field
from typing import Optional
from datetime import datetime


class TaskSubtask(BaseModel):
    """Subtask milestone stored inside a Task."""

    title: str
    completed: bool = False
    estimated_minutes: Optional[int] = None


class Task(BaseModel):
    """
    Task model for CampusPilot.
    """

    id: Optional[str] = Field(default=None, alias="_id")
    user_id: str
    title: str
    description: Optional[str] = None
    status: str = "pending"
    priority: str = "medium"
    subject: Optional[str] = None
    due_date: Optional[datetime] = None
    focus_minutes: int = 0
    subtasks: list[TaskSubtask] = Field(default_factory=list)
    # created_at: datetime = Field(default_factory=datetime.utcnow)

    class Config:
        populate_by_name = True
        from_attributes = True