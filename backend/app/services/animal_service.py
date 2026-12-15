"""
Animal service — business logic for animal registration, UID generation, etc.
"""
import os
import secrets
from base64 import b64encode
from string import ascii_uppercase, digits
from datetime import datetime, timezone
from sqlalchemy.orm import Session
from fastapi import HTTPException, status
from app.models.animal import Animal, AnimalPhoto
from app.models.qr_code import QRCode
from app.models.user import User
from app.middleware.auth import require_animal_access, require_creator
from app.schemas.animal import AnimalCreate, AnimalUpdate
from app.services.qr_service import generate_qr_code

SERIAL_ALPHABET = ascii_uppercase + digits


def get_scan_thumbnail(db: Session, animal_id: int) -> str | None:
    """Match the first gallery tile without loading the private gallery."""
    thumbnail = (
        db.query(AnimalPhoto.thumbnail)
        .filter(AnimalPhoto.animal_id == animal_id)
        .order_by(AnimalPhoto.id.desc())
        .limit(1)
        .scalar()
    )
    return b64encode(thumbnail).decode("ascii") if thumbnail else None


def generate_animal_uid(species: str) -> str:
    """Keep the species and year prefix and issue a six-character mixed serial."""
    year = datetime.now(timezone.utc).year
    species_code = species.upper()[:5]
    while True:
        serial = "".join(secrets.choice(SERIAL_ALPHABET) for _ in range(6))
        if not serial.isalpha() and not serial.isdigit():
            return f"LV-{species_code}-{year}-{serial}"


def create_animal(db: Session, data: AnimalCreate, current_user: User, commit: bool = True) -> Animal:
    """Register a new animal with auto-generated UID and QR code."""
    owner_id = data.owner_id if data.owner_id is not None else current_user.id
    if current_user.role.name != "admin" and owner_id != current_user.id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not authorized to assign another owner")
    if db.query(User).filter(User.id == owner_id).first() is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Owner not found")

    animal_uid = generate_animal_uid(data.species)

    # Ensure UID uniqueness (extremely unlikely collision)
    while db.query(Animal).filter(Animal.animal_uid == animal_uid).first():
        animal_uid = generate_animal_uid(data.species)

    animal = Animal(
        animal_uid=animal_uid,
        name=data.name,
        species=data.species,
        breed=data.breed,
        date_of_birth=data.date_of_birth,
        gender=data.gender,
        weight=data.weight,
        growth_stage=data.growth_stage,
        status="active",
        owner_id=owner_id,
        registered_by=current_user.id,
        notes=data.notes,
    )
    qr_path = None
    try:
        db.add(animal)
        db.flush()  # Get the animal.id before generating its QR code
        qr_data, qr_path = generate_qr_code(animal_uid)
        animal.qr_code_path = qr_path
        db.add(QRCode(animal_id=animal.id, qr_data=qr_data, qr_image_path=qr_path))
        db.flush()
        if commit:
            db.commit()
            db.refresh(animal)
    except Exception:
        db.rollback()
        if qr_path and os.path.exists(qr_path):
            os.remove(qr_path)
        raise

    return animal


def update_animal(db: Session, animal_id: int, data: AnimalUpdate, current_user: User) -> Animal:
    """Edit animal details without changing its identity or registration."""
    animal = require_animal_access(db, animal_id, current_user)
    require_creator(animal.registered_by, current_user)

    for field, value in data.model_dump(exclude_unset=True).items():
        setattr(animal, field, value)
    db.commit()
    db.refresh(animal)
    return animal


def delete_animal(db: Session, animal_id: int, current_user: User) -> None:
    """Protect records that would otherwise be removed by the animal cascade."""
    animal = require_animal_access(db, animal_id, current_user)
    require_creator(animal.registered_by, current_user)
    if current_user.role.name != "admin":
        db.query(Animal.id).filter_by(id=animal.id).with_for_update().one()
        for records in (animal.health_records, animal.treatments, animal.vaccinations, animal.movements):
            if any(record.recorded_by != current_user.id for record in records):
                raise HTTPException(409, "An administrator must delete this animal because it has records from another creator.")

    db.delete(animal)
    db.commit()


def get_animals(
    db: Session,
    current_user: object,
    page: int = 1,
    per_page: int = 20,
    species: str | None = None,
    status_filter: str | None = None,
    search: str | None = None,
) -> tuple[list[Animal], int]:
    """Get paginated, filterable list of animals."""
    query = db.query(Animal)

    # Non-admin users only see their own animals
    if current_user.role.name != "admin":
        query = query.filter(Animal.owner_id == current_user.id)

    if species:
        query = query.filter(Animal.species == species)
    if status_filter:
        query = query.filter(Animal.status == status_filter)
    if search:
        query = query.filter(
            (Animal.animal_uid.ilike(f"%{search}%")) |
            (Animal.name.ilike(f"%{search}%")) |
            (Animal.breed.ilike(f"%{search}%"))
        )

    total = query.count()
    animals = query.order_by(Animal.created_at.desc()).offset((page - 1) * per_page).limit(per_page).all()

    return animals, total
