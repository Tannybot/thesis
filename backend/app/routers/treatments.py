"""Treatments router."""
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session, joinedload
from app.database import get_db
from app.models.treatment import Treatment
from app.models.animal import Animal
from app.models.health_record import HealthRecord
from app.models.user import User
from app.schemas.treatment import TreatmentCreate, TreatmentUpdate, TreatmentResponse
from app.schemas.page import RecordPage
from app.middleware.auth import get_current_user, require_animal_access
from app.services.record_service import apply_changes, writable_record

router = APIRouter(prefix="/api/treatments", tags=["Treatments"])


@router.get("/", response_model=RecordPage[TreatmentResponse])
def list_treatments(page: int = Query(1, ge=1, le=1000000), per_page: int = Query(50, ge=1, le=100), db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    query = db.query(Treatment).join(Animal).options(joinedload(Treatment.animal), joinedload(Treatment.recorder))
    if current_user.role.name != "admin":
        query = query.filter(Animal.owner_id == current_user.id)
    total = query.count()
    records = query.order_by(Treatment.created_at.desc()).offset((page - 1) * per_page).limit(per_page).all()
    return RecordPage(records=[TreatmentResponse(
        id=r.id, animal_id=r.animal_id, animal_uid=r.animal.animal_uid,
        health_record_id=r.health_record_id, treatment_type=r.treatment_type,
        medication=r.medication, dosage=r.dosage, treatment_date=r.treatment_date,
        next_treatment_date=r.next_treatment_date, administered_by=r.administered_by,
        recorded_by=r.recorded_by, recorder_name=r.recorder.full_name if r.recorder else "",
        notes=r.notes, created_at=r.created_at,
    ) for r in records], total=total, page=page, per_page=per_page)


@router.post("/", response_model=TreatmentResponse, status_code=201)
def create_treatment(
    data: TreatmentCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Log a new treatment for an animal."""
    animal = require_animal_access(db, data.animal_id, current_user)
    if data.health_record_id is not None and db.query(HealthRecord).filter(
        HealthRecord.id == data.health_record_id,
        HealthRecord.animal_id == data.animal_id,
    ).first() is None:
        raise HTTPException(status_code=400, detail="Health record must belong to this animal")

    treatment = Treatment(
        animal_id=data.animal_id,
        health_record_id=data.health_record_id,
        treatment_type=data.treatment_type,
        medication=data.medication,
        dosage=data.dosage,
        treatment_date=data.treatment_date,
        next_treatment_date=data.next_treatment_date,
        administered_by=data.administered_by,
        recorded_by=current_user.id,
        notes=data.notes,
    )
    db.add(treatment)
    db.commit()
    db.refresh(treatment)

    return TreatmentResponse(
        id=treatment.id, animal_id=treatment.animal_id,
        animal_uid=animal.animal_uid,
        health_record_id=treatment.health_record_id,
        treatment_type=treatment.treatment_type,
        medication=treatment.medication, dosage=treatment.dosage,
        treatment_date=treatment.treatment_date,
        next_treatment_date=treatment.next_treatment_date,
        administered_by=treatment.administered_by,
        recorded_by=treatment.recorded_by,
        recorder_name=current_user.full_name,
        notes=treatment.notes, created_at=treatment.created_at,
    )


@router.get("/animal/{animal_id}", response_model=list[TreatmentResponse])
def get_animal_treatments(
    animal_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Get all treatments for an animal."""
    animal = require_animal_access(db, animal_id, current_user)

    treatments = (
        db.query(Treatment)
        .filter(Treatment.animal_id == animal_id)
        .order_by(Treatment.treatment_date.desc())
        .all()
    )
    return [
        TreatmentResponse(
            id=t.id, animal_id=t.animal_id,
            animal_uid=animal.animal_uid,
            health_record_id=t.health_record_id,
            treatment_type=t.treatment_type,
            medication=t.medication, dosage=t.dosage,
            treatment_date=t.treatment_date,
            next_treatment_date=t.next_treatment_date,
            administered_by=t.administered_by,
            recorded_by=t.recorded_by,
            recorder_name=t.recorder.full_name if t.recorder else "",
            notes=t.notes, created_at=t.created_at,
        ) for t in treatments
    ]


@router.put("/{treatment_id}", response_model=TreatmentResponse)
def update_treatment(
    treatment_id: int,
    data: TreatmentUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Update a treatment record."""
    treatment = writable_record(db, Treatment, treatment_id, current_user)
    apply_changes(treatment, data)

    db.commit()
    db.refresh(treatment)

    return TreatmentResponse(
        id=treatment.id, animal_id=treatment.animal_id,
        animal_uid=treatment.animal.animal_uid,
        health_record_id=treatment.health_record_id,
        treatment_type=treatment.treatment_type,
        medication=treatment.medication, dosage=treatment.dosage,
        treatment_date=treatment.treatment_date,
        next_treatment_date=treatment.next_treatment_date,
        administered_by=treatment.administered_by,
        recorded_by=treatment.recorded_by,
        recorder_name=treatment.recorder.full_name if treatment.recorder else "",
        notes=treatment.notes, created_at=treatment.created_at,
    )


@router.delete("/{treatment_id}", status_code=204)
def delete_treatment(
    treatment_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    treatment = writable_record(db, Treatment, treatment_id, current_user)
    db.delete(treatment)
    db.commit()
