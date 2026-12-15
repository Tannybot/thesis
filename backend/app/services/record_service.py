"""Shared write checks for records attached to an animal."""
from typing import TypeVar

from fastapi import HTTPException
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.middleware.auth import require_animal_access, require_creator
from app.models.health_record import HealthRecord
from app.models.movement import Movement
from app.models.treatment import Treatment
from app.models.user import User
from app.models.vaccination import Vaccination

Record = TypeVar("Record", HealthRecord, Treatment, Vaccination, Movement)


def writable_record(db: Session, model: type[Record], record_id: int, user: User) -> Record:
    record = db.query(model).filter_by(id=record_id).with_for_update().first()
    if record is None:
        raise HTTPException(404, "Record not found")
    require_animal_access(db, record.animal_id, user)
    require_creator(record.recorded_by, user)
    return record


def apply_changes(record: Record, data: BaseModel) -> None:
    changes = data.model_dump(exclude_unset=True)
    for field, value in changes.items():
        if value is None and not record.__table__.columns[field].nullable:
            raise HTTPException(422, f"{field.replace('_', ' ').capitalize()} cannot be null")
    for field, value in changes.items():
        setattr(record, field, value)
