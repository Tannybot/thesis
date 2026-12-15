"""Vaccinations router."""
from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session, joinedload
from app.database import get_db
from app.models.vaccination import Vaccination
from app.models.animal import Animal
from app.models.user import User
from app.schemas.vaccination import VaccinationCreate, VaccinationUpdate, VaccinationResponse
from app.schemas.page import RecordPage
from app.middleware.auth import get_current_user, require_animal_access
from app.services.record_service import apply_changes, writable_record

router = APIRouter(prefix="/api/vaccinations", tags=["Vaccinations"])


@router.get("/", response_model=RecordPage[VaccinationResponse])
def list_vaccinations(page: int = Query(1, ge=1, le=1000000), per_page: int = Query(50, ge=1, le=100), db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    query = db.query(Vaccination).join(Animal).options(joinedload(Vaccination.animal), joinedload(Vaccination.recorder))
    if current_user.role.name != "admin":
        query = query.filter(Animal.owner_id == current_user.id)
    total = query.count()
    records = query.order_by(Vaccination.created_at.desc()).offset((page - 1) * per_page).limit(per_page).all()
    return RecordPage(records=[VaccinationResponse(
        id=r.id, animal_id=r.animal_id, animal_uid=r.animal.animal_uid,
        vaccine_name=r.vaccine_name, batch_number=r.batch_number,
        vaccination_date=r.vaccination_date, next_due_date=r.next_due_date,
        administered_by=r.administered_by, recorded_by=r.recorded_by,
        recorder_name=r.recorder.full_name if r.recorder else "",
        notes=r.notes, created_at=r.created_at,
    ) for r in records], total=total, page=page, per_page=per_page)


@router.post("/", response_model=VaccinationResponse, status_code=201)
def create_vaccination(
    data: VaccinationCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Log a new vaccination for an animal."""
    animal = require_animal_access(db, data.animal_id, current_user)

    vaccination = Vaccination(
        animal_id=data.animal_id,
        vaccine_name=data.vaccine_name,
        batch_number=data.batch_number,
        vaccination_date=data.vaccination_date,
        next_due_date=data.next_due_date,
        administered_by=data.administered_by,
        recorded_by=current_user.id,
        notes=data.notes,
    )
    db.add(vaccination)
    db.commit()
    db.refresh(vaccination)

    return VaccinationResponse(
        id=vaccination.id, animal_id=vaccination.animal_id,
        animal_uid=animal.animal_uid,
        vaccine_name=vaccination.vaccine_name,
        batch_number=vaccination.batch_number,
        vaccination_date=vaccination.vaccination_date,
        next_due_date=vaccination.next_due_date,
        administered_by=vaccination.administered_by,
        recorded_by=vaccination.recorded_by,
        recorder_name=current_user.full_name,
        notes=vaccination.notes, created_at=vaccination.created_at,
    )


@router.get("/animal/{animal_id}", response_model=list[VaccinationResponse])
def get_animal_vaccinations(
    animal_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Get all vaccinations for an animal."""
    animal = require_animal_access(db, animal_id, current_user)

    vaccinations = (
        db.query(Vaccination)
        .filter(Vaccination.animal_id == animal_id)
        .order_by(Vaccination.vaccination_date.desc())
        .all()
    )
    return [
        VaccinationResponse(
            id=v.id, animal_id=v.animal_id,
            animal_uid=animal.animal_uid,
            vaccine_name=v.vaccine_name,
            batch_number=v.batch_number,
            vaccination_date=v.vaccination_date,
            next_due_date=v.next_due_date,
            administered_by=v.administered_by,
            recorded_by=v.recorded_by,
            recorder_name=v.recorder.full_name if v.recorder else "",
            notes=v.notes, created_at=v.created_at,
        ) for v in vaccinations
    ]


@router.put("/{vaccination_id}", response_model=VaccinationResponse)
def update_vaccination(
    vaccination_id: int,
    data: VaccinationUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Update a vaccination record."""
    vaccination = writable_record(db, Vaccination, vaccination_id, current_user)
    apply_changes(vaccination, data)

    db.commit()
    db.refresh(vaccination)

    return VaccinationResponse(
        id=vaccination.id, animal_id=vaccination.animal_id,
        animal_uid=vaccination.animal.animal_uid,
        vaccine_name=vaccination.vaccine_name,
        batch_number=vaccination.batch_number,
        vaccination_date=vaccination.vaccination_date,
        next_due_date=vaccination.next_due_date,
        administered_by=vaccination.administered_by,
        recorded_by=vaccination.recorded_by,
        recorder_name=vaccination.recorder.full_name if vaccination.recorder else "",
        notes=vaccination.notes, created_at=vaccination.created_at,
    )


@router.delete("/{vaccination_id}", status_code=204)
def delete_vaccination(
    vaccination_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    vaccination = writable_record(db, Vaccination, vaccination_id, current_user)
    db.delete(vaccination)
    db.commit()
