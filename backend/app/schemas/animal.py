"""Animal schemas — registration, updates, and responses."""
from pydantic import BaseModel, Field, field_validator
from datetime import date, datetime
from typing import Optional


class AnimalBase(BaseModel):
    name: Optional[str] = None
    species: str = Field(..., description="cattle, goat, sheep, pig, poultry")
    breed: Optional[str] = None
    date_of_birth: Optional[date] = None
    gender: str = Field(..., pattern="^(male|female)$")
    weight: Optional[float] = Field(None, ge=0)
    growth_stage: Optional[str] = Field(None, description="weaner, grower, finisher, breeder")
    notes: Optional[str] = None


class AnimalCreate(AnimalBase, extra="forbid", str_strip_whitespace=True):
    owner_id: Optional[int] = Field(None, gt=0, le=2147483647)
    name: Optional[str] = Field(None, max_length=100)
    breed: Optional[str] = Field(None, max_length=100)
    species: str = Field(pattern="^[a-zA-Z0-9]{1,50}$")
    growth_stage: Optional[str] = Field(None, max_length=50)
    weight: Optional[float] = Field(None, ge=0, allow_inf_nan=False)
    notes: Optional[str] = Field(None, max_length=8000)


class AnimalBatchCreate(BaseModel, extra="forbid", str_strip_whitespace=True):
    animals: list[AnimalCreate] = Field(..., min_length=1, max_length=100)


class AnimalUpdate(BaseModel, extra="forbid", str_strip_whitespace=True):
    name: Optional[str] = Field(None, min_length=2, max_length=100)
    breed: Optional[str] = Field(None, max_length=100)
    date_of_birth: Optional[date] = None
    gender: Optional[str] = Field(None, pattern="^(male|female)$")
    weight: Optional[float] = Field(None, ge=0, allow_inf_nan=False)
    growth_stage: Optional[str] = Field(None, max_length=50)
    notes: Optional[str] = Field(None, max_length=8000)

    @field_validator("gender")
    @classmethod
    def require_gender(cls, value: str | None) -> str:
        if value is None:
            raise ValueError("Gender cannot be null")
        return value


class AnimalDeleteResponse(BaseModel):
    message: str


class AnimalResponse(AnimalBase):
    id: int
    animal_uid: str
    status: str
    owner_id: int
    owner_name: str = ""
    registered_by: int
    qr_code_path: Optional[str] = None
    created_at: datetime
    updated_at: datetime

    class Config:
        from_attributes = True


class AnimalDetailResponse(AnimalResponse):
    """Extended response with related records counts."""
    health_records_count: int = 0
    treatments_count: int = 0
    vaccinations_count: int = 0
    movements_count: int = 0


class AnimalScanResponse(AnimalDetailResponse):
    thumbnail: Optional[str] = None


class AnimalListResponse(BaseModel):
    animals: list[AnimalResponse]
    total: int
    page: int
    per_page: int
