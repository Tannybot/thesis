"""Vaccination schemas."""
from pydantic import BaseModel, Field
from datetime import date, datetime
from typing import Optional


class VaccinationCreate(BaseModel, extra="forbid", str_strip_whitespace=True):
    animal_id: int = Field(gt=0, le=2147483647)
    vaccine_name: str = Field(..., min_length=1, max_length=255)
    batch_number: Optional[str] = Field(None, max_length=100)
    vaccination_date: date
    next_due_date: Optional[date] = None
    administered_by: Optional[str] = Field(None, max_length=255)
    notes: Optional[str] = Field(None, max_length=8000)


class VaccinationUpdate(BaseModel, extra="forbid", str_strip_whitespace=True):
    vaccine_name: Optional[str] = Field(None, min_length=1, max_length=255)
    batch_number: Optional[str] = Field(None, max_length=100)
    vaccination_date: Optional[date] = None
    administered_by: Optional[str] = Field(None, max_length=255)
    next_due_date: Optional[date] = None
    notes: Optional[str] = Field(None, max_length=8000)


class VaccinationResponse(BaseModel):
    id: int
    animal_id: int
    animal_uid: str = ""
    vaccine_name: str
    batch_number: Optional[str]
    vaccination_date: date
    next_due_date: Optional[date]
    administered_by: Optional[str]
    recorded_by: int
    recorder_name: str = ""
    notes: Optional[str]
    created_at: datetime

    class Config:
        from_attributes = True
