"""Health Record schemas."""
from pydantic import BaseModel, Field
from datetime import date, datetime
from typing import Optional, Literal


class HealthRecordCreate(BaseModel, extra="forbid", str_strip_whitespace=True):
    animal_id: int = Field(gt=0, le=2147483647)
    record_type: Literal["checkup", "disease", "mortality", "observation"]
    description: str = Field(..., min_length=1, max_length=8000)
    severity: Optional[Literal["low", "medium", "high", "critical"]] = None
    diagnosis: Optional[str] = Field(None, max_length=255)
    record_date: date


class HealthRecordUpdate(BaseModel, extra="forbid", str_strip_whitespace=True):
    record_type: Optional[Literal["checkup", "disease", "mortality", "observation"]] = None
    record_date: Optional[date] = None
    description: Optional[str] = Field(None, min_length=1, max_length=8000)
    severity: Optional[Literal["low", "medium", "high", "critical"]] = None
    diagnosis: Optional[str] = Field(None, max_length=255)


class HealthRecordResponse(BaseModel):
    id: int
    animal_id: int
    animal_uid: str = ""
    record_type: str
    description: str
    severity: Optional[str]
    diagnosis: Optional[str]
    record_date: date
    recorded_by: int
    recorder_name: str = ""
    created_at: datetime

    class Config:
        from_attributes = True
