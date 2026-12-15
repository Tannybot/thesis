"""Movement / Supply Chain schemas."""
from pydantic import BaseModel, Field
from datetime import datetime
from typing import Optional, Literal


class MovementCreate(BaseModel, extra="forbid", str_strip_whitespace=True):
    animal_id: int = Field(gt=0, le=2147483647)
    movement_type: Literal["transfer", "transport", "sale", "slaughter"]
    from_location: str = Field(..., min_length=1, max_length=255)
    to_location: str = Field(..., min_length=1, max_length=255)
    departure_date: datetime
    arrival_date: Optional[datetime] = None
    handler: Optional[str] = Field(None, max_length=255)
    transport_method: Optional[str] = Field(None, max_length=100)
    purpose: Optional[str] = Field(None, max_length=255)
    buyer_info: Optional[str] = Field(None, max_length=500)
    notes: Optional[str] = Field(None, max_length=8000)


class MovementUpdate(BaseModel, extra="forbid", str_strip_whitespace=True):
    movement_type: Optional[Literal["transfer", "transport", "sale", "slaughter"]] = None
    from_location: Optional[str] = Field(None, min_length=1, max_length=255)
    to_location: Optional[str] = Field(None, min_length=1, max_length=255)
    departure_date: Optional[datetime] = None
    transport_method: Optional[str] = Field(None, max_length=100)
    purpose: Optional[str] = Field(None, max_length=255)
    buyer_info: Optional[str] = Field(None, max_length=500)
    arrival_date: Optional[datetime] = None
    handler: Optional[str] = Field(None, max_length=255)
    notes: Optional[str] = Field(None, max_length=8000)


class MovementResponse(BaseModel):
    id: int
    animal_id: int
    animal_uid: str = ""
    movement_type: str
    from_location: str
    to_location: str
    departure_date: datetime
    arrival_date: Optional[datetime]
    handler: Optional[str]
    transport_method: Optional[str]
    purpose: Optional[str]
    buyer_info: Optional[str]
    recorded_by: int
    recorder_name: str = ""
    notes: Optional[str]
    created_at: datetime

    class Config:
        from_attributes = True


class TimelineEvent(BaseModel):
    """Unified timeline event for traceability view."""
    event_type: str  # registration, health, treatment, vaccination, movement
    title: str
    description: str
    date: datetime
    details: dict = {}
