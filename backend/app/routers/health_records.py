"""Health Records router."""
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session, joinedload
from app.database import get_db
from app.models.health_record import HealthRecord
from app.models.animal import Animal
from app.models.user import User
from app.schemas.health_record import HealthRecordCreate, HealthRecordUpdate, HealthRecordResponse
from app.schemas.page import RecordPage
from app.middleware.auth import get_current_user, require_animal_access
from app.services.record_service import apply_changes, writable_record

router = APIRouter(prefix="/api/health-records", tags=["Health Records"])


@router.get("/", response_model=RecordPage[HealthRecordResponse])
def list_health_records(page: int = Query(1, ge=1, le=1000000), per_page: int = Query(50, ge=1, le=100), db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    query = db.query(HealthRecord).join(Animal).options(joinedload(HealthRecord.animal), joinedload(HealthRecord.recorder))
    if current_user.role.name != "admin":
        query = query.filter(Animal.owner_id == current_user.id)
    total = query.count()
    records = query.order_by(HealthRecord.created_at.desc()).offset((page - 1) * per_page).limit(per_page).all()
    return RecordPage(records=[HealthRecordResponse(
        id=r.id, animal_id=r.animal_id, animal_uid=r.animal.animal_uid,
        record_type=r.record_type, description=r.description, severity=r.severity,
        diagnosis=r.diagnosis, record_date=r.record_date, recorded_by=r.recorded_by,
        recorder_name=r.recorder.full_name if r.recorder else "", created_at=r.created_at,
    ) for r in records], total=total, page=page, per_page=per_page)


@router.post("/", response_model=HealthRecordResponse, status_code=201)
def create_health_record(
    data: HealthRecordCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Create a new health record for an animal."""
    animal = require_animal_access(db, data.animal_id, current_user)

    record = HealthRecord(
        animal_id=data.animal_id,
        record_type=data.record_type,
        description=data.description,
        severity=data.severity,
        diagnosis=data.diagnosis,
        record_date=data.record_date,
        recorded_by=current_user.id,
    )
    db.add(record)
    db.commit()
    db.refresh(record)

    return HealthRecordResponse(
        id=record.id, animal_id=record.animal_id,
        animal_uid=animal.animal_uid,
        record_type=record.record_type,
        description=record.description,
        severity=record.severity, diagnosis=record.diagnosis,
        record_date=record.record_date,
        recorded_by=record.recorded_by,
        recorder_name=current_user.full_name,
        created_at=record.created_at,
    )


@router.get("/animal/{animal_id}", response_model=list[HealthRecordResponse])
def get_animal_health_records(
    animal_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Get all health records for an animal."""
    animal = require_animal_access(db, animal_id, current_user)

    records = (
        db.query(HealthRecord)
        .filter(HealthRecord.animal_id == animal_id)
        .order_by(HealthRecord.record_date.desc())
        .all()
    )
    return [
        HealthRecordResponse(
            id=r.id, animal_id=r.animal_id,
            animal_uid=animal.animal_uid,
            record_type=r.record_type, description=r.description,
            severity=r.severity, diagnosis=r.diagnosis,
            record_date=r.record_date, recorded_by=r.recorded_by,
            recorder_name=r.recorder.full_name if r.recorder else "",
            created_at=r.created_at,
        ) for r in records
    ]


@router.put("/{record_id}", response_model=HealthRecordResponse)
def update_health_record(
    record_id: int,
    data: HealthRecordUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Update a health record."""
    record = writable_record(db, HealthRecord, record_id, current_user)
    apply_changes(record, data)

    db.commit()
    db.refresh(record)

    return HealthRecordResponse(
        id=record.id, animal_id=record.animal_id,
        animal_uid=record.animal.animal_uid,
        record_type=record.record_type, description=record.description,
        severity=record.severity, diagnosis=record.diagnosis,
        record_date=record.record_date, recorded_by=record.recorded_by,
        recorder_name=record.recorder.full_name if record.recorder else "",
        created_at=record.created_at,
    )


@router.delete("/{record_id}", status_code=204)
def delete_health_record(
    record_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    record = writable_record(db, HealthRecord, record_id, current_user)
    # Deleting the health record also removes its link from each treatment.
    if current_user.role.name != "admin" and any(t.recorded_by != current_user.id for t in record.treatments):
        raise HTTPException(409, "An administrator must delete this record because another creator linked a treatment.")
    db.delete(record)
    db.commit()
