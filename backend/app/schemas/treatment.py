"""Treatment schemas."""
from pydantic import BaseModel, Field
from datetime import date, datetime
from typing import Optional, Literal


class TreatmentCreate(BaseModel, extra="forbid", str_strip_whitespace=True):
    animal_id: int = Field(gt=0, le=2147483647)
    health_record_id: Optional[int] = Field(None, gt=0, le=2147483647)
    treatment_type: Literal["medication", "surgery", "therapy", "other"]
    medication: Optional[str] = Field(None, max_length=255)
    dosage: Optional[str] = Field(None, max_length=100)
    treatment_date: date
    next_treatment_date: Optional[date] = None
    administered_by: Optional[str] = Field(None, max_length=255)
    notes: Optional[str] = Field(None, max_length=8000)


class TreatmentUpdate(BaseModel, extra="forbid", str_strip_whitespace=True):
    treatment_type: Optional[Literal["medication", "surgery", "therapy", "other"]] = None
    treatment_date: Optional[date] = None
    administered_by: Optional[str] = Field(None, max_length=255)
    medication: Optional[str] = Field(None, max_length=255)
    dosage: Optional[str] = Field(None, max_length=100)
    next_treatment_date: Optional[date] = None
    notes: Optional[str] = Field(None, max_length=8000)


class TreatmentResponse(BaseModel):
    id: int
    animal_id: int
    animal_uid: str = ""
    health_record_id: Optional[int]
    treatment_type: str
    medication: Optional[str]
    dosage: Optional[str]
    treatment_date: date
    next_treatment_date: Optional[date]
    administered_by: Optional[str]
    recorded_by: int
    recorder_name: str = ""
    notes: Optional[str]
    created_at: datetime

    class Config:
        from_attributes = True
