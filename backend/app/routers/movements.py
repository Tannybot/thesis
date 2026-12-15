"""Movements / Supply Chain router."""
from datetime import datetime, timezone
from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session, joinedload
from app.database import get_db
from app.models.movement import Movement
from app.models.animal import Animal
from app.models.health_record import HealthRecord
from app.models.treatment import Treatment
from app.models.vaccination import Vaccination
from app.models.user import User
from app.schemas.movement import MovementCreate, MovementUpdate, MovementResponse, TimelineEvent
from app.schemas.page import RecordPage
from app.middleware.auth import get_current_user, require_animal_access
from app.services.record_service import apply_changes, writable_record

router = APIRouter(prefix="/api/movements", tags=["Supply Chain / Movements"])
STATUS_BY_TYPE = {"sale": "sold", "slaughter": "deceased"}


def refresh_movement_status(db: Session, animal: Animal) -> None:
    """Replay the status changes in logging order after a correction or removal."""
    db.flush()
    latest = (
        db.query(Movement)
        .filter(Movement.animal_id == animal.id, Movement.movement_type.in_(STATUS_BY_TYPE))
        .order_by(Movement.created_at.desc(), Movement.id.desc())
        .first()
    )
    if latest:
        animal.status = STATUS_BY_TYPE[latest.movement_type]
    elif animal.status in STATUS_BY_TYPE.values():
        animal.status = "active"


@router.get("/", response_model=RecordPage[MovementResponse])
def list_movements(page: int = Query(1, ge=1, le=1000000), per_page: int = Query(50, ge=1, le=100), db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    query = db.query(Movement).join(Animal).options(joinedload(Movement.animal), joinedload(Movement.recorder))
    if current_user.role.name != "admin":
        query = query.filter(Animal.owner_id == current_user.id)
    total = query.count()
    records = query.order_by(Movement.created_at.desc()).offset((page - 1) * per_page).limit(per_page).all()
    return RecordPage(records=[MovementResponse(
        id=r.id, animal_id=r.animal_id, animal_uid=r.animal.animal_uid,
        movement_type=r.movement_type, from_location=r.from_location,
        to_location=r.to_location, departure_date=r.departure_date,
        arrival_date=r.arrival_date, handler=r.handler,
        transport_method=r.transport_method, purpose=r.purpose,
        buyer_info=r.buyer_info, recorded_by=r.recorded_by,
        recorder_name=r.recorder.full_name if r.recorder else "",
        notes=r.notes, created_at=r.created_at,
    ) for r in records], total=total, page=page, per_page=per_page)


@router.post("/", response_model=MovementResponse, status_code=201)
def create_movement(
    data: MovementCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Log a new movement/transport event for an animal."""
    animal = require_animal_access(db, data.animal_id, current_user)

    movement = Movement(
        animal_id=data.animal_id,
        movement_type=data.movement_type,
        from_location=data.from_location,
        to_location=data.to_location,
        departure_date=data.departure_date,
        arrival_date=data.arrival_date,
        handler=data.handler,
        transport_method=data.transport_method,
        purpose=data.purpose,
        buyer_info=data.buyer_info,
        recorded_by=current_user.id,
        notes=data.notes,
    )
    db.add(movement)

    # Auto-update animal status for sale/slaughter movements
    if data.movement_type in STATUS_BY_TYPE:
        animal.status = STATUS_BY_TYPE[data.movement_type]

    db.commit()
    db.refresh(movement)

    return MovementResponse(
        id=movement.id, animal_id=movement.animal_id,
        animal_uid=animal.animal_uid,
        movement_type=movement.movement_type,
        from_location=movement.from_location,
        to_location=movement.to_location,
        departure_date=movement.departure_date,
        arrival_date=movement.arrival_date,
        handler=movement.handler,
        transport_method=movement.transport_method,
        purpose=movement.purpose, buyer_info=movement.buyer_info,
        recorded_by=movement.recorded_by,
        recorder_name=current_user.full_name,
        notes=movement.notes, created_at=movement.created_at,
    )


@router.get("/animal/{animal_id}", response_model=list[MovementResponse])
def get_animal_movements(
    animal_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Get all movements for an animal."""
    animal = require_animal_access(db, animal_id, current_user)

    movements = (
        db.query(Movement)
        .filter(Movement.animal_id == animal_id)
        .order_by(Movement.departure_date.desc())
        .all()
    )
    return [
        MovementResponse(
            id=m.id, animal_id=m.animal_id,
            animal_uid=animal.animal_uid,
            movement_type=m.movement_type,
            from_location=m.from_location, to_location=m.to_location,
            departure_date=m.departure_date, arrival_date=m.arrival_date,
            handler=m.handler, transport_method=m.transport_method,
            purpose=m.purpose, buyer_info=m.buyer_info,
            recorded_by=m.recorded_by,
            recorder_name=m.recorder.full_name if m.recorder else "",
            notes=m.notes, created_at=m.created_at,
        ) for m in movements
    ]


@router.get("/timeline/{animal_id}", response_model=list[TimelineEvent])
def get_animal_timeline(
    animal_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Get full traceability timeline for an animal — combines all record types."""
    animal = require_animal_access(db, animal_id, current_user)

    events = []

    # Registration event
    events.append(TimelineEvent(
        event_type="registration",
        title="Animal Registered",
        description=f"{animal.species} ({animal.breed or 'N/A'}) registered as {animal.animal_uid}",
        date=animal.created_at,
        details={"species": animal.species, "breed": animal.breed, "gender": animal.gender},
    ))

    # Health records
    for hr in animal.health_records:
        events.append(TimelineEvent(
            event_type="health",
            title=f"Health: {hr.record_type.title()}",
            description=hr.description,
            date=hr.created_at,
            details={"severity": hr.severity, "diagnosis": hr.diagnosis},
        ))

    # Treatments
    for t in animal.treatments:
        events.append(TimelineEvent(
            event_type="treatment",
            title=f"Treatment: {t.treatment_type.title()}",
            description=f"{t.medication or 'N/A'} — {t.dosage or 'N/A'}",
            date=t.created_at,
            details={"medication": t.medication, "dosage": t.dosage},
        ))

    # Vaccinations
    for v in animal.vaccinations:
        events.append(TimelineEvent(
            event_type="vaccination",
            title=f"Vaccination: {v.vaccine_name}",
            description=f"Batch: {v.batch_number or 'N/A'}",
            date=v.created_at,
            details={"vaccine": v.vaccine_name, "batch": v.batch_number},
        ))

    # Movements
    for m in animal.movements:
        events.append(TimelineEvent(
            event_type="movement",
            title=f"Movement: {m.movement_type.title()}",
            description=f"{m.from_location} → {m.to_location}",
            date=m.created_at,
            details={"handler": m.handler, "transport": m.transport_method},
        ))

    # Sort by date descending
    events.sort(key=lambda e: e.date, reverse=True)
    return events


@router.put("/{movement_id}", response_model=MovementResponse)
def update_movement(
    movement_id: int,
    data: MovementUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Update a movement record (e.g., set arrival date)."""
    movement = writable_record(db, Movement, movement_id, current_user)
    old_type = movement.movement_type
    apply_changes(movement, data)
    if old_type != movement.movement_type and (old_type in STATUS_BY_TYPE or movement.movement_type in STATUS_BY_TYPE):
        refresh_movement_status(db, movement.animal)

    db.commit()
    db.refresh(movement)

    return MovementResponse(
        id=movement.id, animal_id=movement.animal_id,
        animal_uid=movement.animal.animal_uid,
        movement_type=movement.movement_type,
        from_location=movement.from_location,
        to_location=movement.to_location,
        departure_date=movement.departure_date,
        arrival_date=movement.arrival_date,
        handler=movement.handler,
        transport_method=movement.transport_method,
        purpose=movement.purpose, buyer_info=movement.buyer_info,
        recorded_by=movement.recorded_by,
        recorder_name=movement.recorder.full_name if movement.recorder else "",
        notes=movement.notes, created_at=movement.created_at,
    )


@router.delete("/{movement_id}", status_code=204)
def delete_movement(
    movement_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    movement = writable_record(db, Movement, movement_id, current_user)
    animal = movement.animal
    db.delete(movement)
    if movement.movement_type in STATUS_BY_TYPE:
        refresh_movement_status(db, animal)
    db.commit()
