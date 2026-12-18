from pydantic import BaseModel, Field
from typing import Any, Optional
from datetime import datetime


class Note(BaseModel):

    id: Optional[str] = Field(default=None, alias="_id")
    user_id: str
    topic: str
    title: str
    content: str
    saved_summary: Optional[dict[str, Any]] = None
    saved_flashcards: list[dict[str, Any]] = Field(default_factory=list)
    # created_at: datetime = Field(default_factory=datetime.utcnow)
    # updated_at: Optional[datetime] = None

    class Config:
        populate_by_name = True
        from_attributes = True