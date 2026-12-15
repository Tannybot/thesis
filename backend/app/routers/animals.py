"""Animals router — CRUD operations for livestock."""
import os
from fastapi import APIRouter, Depends, HTTPException, Query, status
from typing import Annotated
from sqlalchemy.orm import Session
from app.database import get_db
from app.models.animal import Animal
from app.models.user import User
from app.schemas.animal import (
    AnimalCreate, AnimalBatchCreate, AnimalUpdate,
    AnimalDeleteResponse, AnimalResponse, AnimalDetailResponse, AnimalListResponse, AnimalScanResponse,
)
from app.services.animal_service import (
    create_animal, delete_animal as delete_animal_record, update_animal, get_animals, get_scan_thumbnail,
)
from app.middleware.auth import get_current_user, require_user_or_admin

router = APIRouter(prefix="/api/animals", tags=["Animals"])


@router.post("/", response_model=AnimalResponse, status_code=201)
def register_animal(
    data: AnimalCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_user_or_admin),
):
    """Register a new animal with automatic UID and QR code generation."""
    animal = create_animal(db, data, current_user)
    return AnimalResponse(
        id=animal.id, animal_uid=animal.animal_uid, name=animal.name,
        species=animal.species, breed=animal.breed,
        date_of_birth=animal.date_of_birth, gender=animal.gender,
        weight=animal.weight, growth_stage=animal.growth_stage,
        status=animal.status, owner_id=animal.owner_id,
        owner_name=animal.owner.full_name,
        registered_by=animal.registered_by,
        qr_code_path=f"/api/qr-codes/{animal.id}", notes=animal.notes,
        created_at=animal.created_at, updated_at=animal.updated_at,
    )


@router.post("/batch", response_model=list[AnimalResponse], status_code=201)
def batch_register(
    data: AnimalBatchCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_user_or_admin),
):
    """Register multiple animals at once."""
    created = []
    try:
        for animal_data in data.animals:
            created.append(create_animal(db, animal_data, current_user, commit=False))
        db.commit()
    except Exception:
        db.rollback()
        for animal in created:
            if animal.qr_code_path and os.path.exists(animal.qr_code_path):
                os.remove(animal.qr_code_path)
        raise

    results = []
    for animal in created:
        db.refresh(animal)
        results.append(AnimalResponse(
            id=animal.id, animal_uid=animal.animal_uid, name=animal.name,
            species=animal.species, breed=animal.breed,
            date_of_birth=animal.date_of_birth, gender=animal.gender,
            weight=animal.weight, growth_stage=animal.growth_stage,
            status=animal.status, owner_id=animal.owner_id,
            owner_name=animal.owner.full_name,
            registered_by=animal.registered_by,
            qr_code_path=f"/api/qr-codes/{animal.id}", notes=animal.notes,
            created_at=animal.created_at, updated_at=animal.updated_at,
        ))
    return results


@router.get("/", response_model=AnimalListResponse)
def list_animals(
    page: int = Query(1, ge=1, le=1000000),
    per_page: int = Query(20, ge=1, le=100),
    species: Annotated[str | None, Query(max_length=50)] = None,
    status: Annotated[str | None, Query(max_length=30)] = None,
    search: Annotated[str | None, Query(max_length=160)] = None,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """List animals with pagination, filtering, and search."""
    animals, total = get_animals(db, current_user, page, per_page, species, status, search)
    return AnimalListResponse(
        animals=[
            AnimalResponse(
                id=a.id, animal_uid=a.animal_uid, name=a.name,
                species=a.species, breed=a.breed,
                date_of_birth=a.date_of_birth, gender=a.gender,
                weight=a.weight, growth_stage=a.growth_stage,
                status=a.status, owner_id=a.owner_id,
                owner_name=a.owner.full_name,
                registered_by=a.registered_by,
                qr_code_path=f"/api/qr-codes/{a.id}", notes=a.notes,
                created_at=a.created_at, updated_at=a.updated_at,
            ) for a in animals
        ],
        total=total, page=page, per_page=per_page,
    )


@router.get("/{animal_id}", response_model=AnimalDetailResponse)
def get_animal(
    animal_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Get detailed animal profile."""
    animal = db.query(Animal).filter(Animal.id == animal_id).first()
    if not animal:
        raise HTTPException(status_code=404, detail="Animal not found")

    if current_user.role.name != "admin" and animal.owner_id != current_user.id:
        raise HTTPException(status_code=403, detail="Not authorized")

    return AnimalDetailResponse(
        id=animal.id, animal_uid=animal.animal_uid, name=animal.name,
        species=animal.species, breed=animal.breed,
        date_of_birth=animal.date_of_birth, gender=animal.gender,
        weight=animal.weight, growth_stage=animal.growth_stage,
        status=animal.status, owner_id=animal.owner_id,
        owner_name=animal.owner.full_name,
        registered_by=animal.registered_by,
        qr_code_path=f"/api/qr-codes/{animal.id}", notes=animal.notes,
        created_at=animal.created_at, updated_at=animal.updated_at,
        health_records_count=len(animal.health_records),
        treatments_count=len(animal.treatments),
        vaccinations_count=len(animal.vaccinations),
        movements_count=len(animal.movements),
    )


@router.get("/uid/{animal_uid}", response_model=AnimalScanResponse)
def get_animal_by_uid(
    animal_uid: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Get animal by UID (used after QR scan)."""
    animal = db.query(Animal).filter(Animal.animal_uid == animal_uid).first()
    if not animal:
        raise HTTPException(status_code=404, detail="Animal not found")
    if current_user.role.name != "admin" and animal.owner_id != current_user.id:
        raise HTTPException(status_code=403, detail="Not authorized")

    return AnimalScanResponse(
        thumbnail=get_scan_thumbnail(db, animal.id),
        id=animal.id, animal_uid=animal.animal_uid, name=animal.name,
        species=animal.species, breed=animal.breed,
        date_of_birth=animal.date_of_birth, gender=animal.gender,
        weight=animal.weight, growth_stage=animal.growth_stage,
        status=animal.status, owner_id=animal.owner_id,
        owner_name=animal.owner.full_name,
        registered_by=animal.registered_by,
        qr_code_path=f"/api/qr-codes/{animal.id}", notes=animal.notes,
        created_at=animal.created_at, updated_at=animal.updated_at,
        health_records_count=len(animal.health_records),
        treatments_count=len(animal.treatments),
        vaccinations_count=len(animal.vaccinations),
        movements_count=len(animal.movements),
    )


@router.put("/{animal_id}", response_model=AnimalResponse)
def update_animal_endpoint(
    animal_id: int,
    data: AnimalUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Update an animal record."""
    animal = update_animal(db, animal_id, data, current_user)
    return AnimalResponse(
        id=animal.id, animal_uid=animal.animal_uid, name=animal.name,
        species=animal.species, breed=animal.breed,
        date_of_birth=animal.date_of_birth, gender=animal.gender,
        weight=animal.weight, growth_stage=animal.growth_stage,
        status=animal.status, owner_id=animal.owner_id,
        owner_name=animal.owner.full_name,
        registered_by=animal.registered_by,
        qr_code_path=f"/api/qr-codes/{animal.id}", notes=animal.notes,
        created_at=animal.created_at, updated_at=animal.updated_at,
    )


@router.delete("/{animal_id}", response_model=AnimalDeleteResponse)
def delete_animal(
    animal_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Delete an animal record."""
    delete_animal_record(db, animal_id, current_user)
    return {"message": "Animal deleted successfully"}
