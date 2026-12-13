"""Private documentation photos for a single animal."""
from base64 import b64encode
from datetime import datetime, timezone
from io import BytesIO

from fastapi import APIRouter, Body, Depends, HTTPException, Response
from PIL import Image, ImageOps
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.database import get_db
from app.middleware.auth import get_current_user, require_animal_access
from app.models.animal import Animal, AnimalPhoto
from app.models.user import User

PHOTO_LIMIT = 30
router = APIRouter(prefix="/api/animals/{animal_id}/photos", tags=["Animal photos"])


class Caption(BaseModel, extra="forbid", str_strip_whitespace=True):
    caption: str = Field(max_length=200)


class PhotoInfo(Caption):
    id: int
    created_at: datetime
    thumbnail: str


class Gallery(BaseModel):
    photos: list[PhotoInfo]
    limit: int


def gallery_animal(animal_id: int, db: Session = Depends(get_db),
                   user: User = Depends(get_current_user)) -> Animal:
    return require_animal_access(db, animal_id, user)


def gallery_photo(photo_id: int, animal: Animal = Depends(gallery_animal),
                  db: Session = Depends(get_db)) -> AnimalPhoto:
    photo = db.query(AnimalPhoto).filter_by(animal_id=animal.id, id=photo_id).first()
    if not photo:
        raise HTTPException(404, "Photo not found.")
    return photo


def photo_info(photo: AnimalPhoto) -> PhotoInfo:
    # SQLite returns naive datetimes for UTC timestamps.
    created = photo.created_at
    return PhotoInfo(id=photo.id, caption=photo.caption,
                     created_at=created if created.tzinfo else created.replace(tzinfo=timezone.utc),
                     thumbnail=b64encode(photo.thumbnail).decode("ascii"))


def encode_jpeg(image: Image.Image, quality: int) -> bytes:
    output = BytesIO()
    image.save(output, format="JPEG", quality=quality)
    return output.getvalue()


def prepare_photo(data: bytes) -> tuple[bytes, bytes]:
    # The web client converts phone photos before upload. Verify the actual
    # format and dimensions before decoding, then discard all file metadata.
    if len(data) > 1_048_576:
        raise HTTPException(413, "Photo is too large.")
    try:
        with Image.open(BytesIO(data), formats=["JPEG"]) as source:
            if max(source.size) > 1920:
                raise HTTPException(422, "Photo dimensions exceed 1920 pixels.")
            image = ImageOps.exif_transpose(source).convert("RGB")
            image.info.clear()
            photo = encode_jpeg(image, 88)
            image.thumbnail((288, 216), Image.Resampling.LANCZOS)
            return photo, encode_jpeg(image, 75)
    except (OSError, ValueError, SyntaxError, Image.DecompressionBombError):
        raise HTTPException(422, "Choose a valid photo.") from None


@router.get("", response_model=Gallery)
def list_photos(animal: Animal = Depends(gallery_animal), db: Session = Depends(get_db)):
    photos = db.query(AnimalPhoto).filter_by(animal_id=animal.id).order_by(AnimalPhoto.id.desc())
    return Gallery(photos=[photo_info(photo) for photo in photos], limit=PHOTO_LIMIT)


@router.post("", response_model=PhotoInfo, status_code=201)
def add_photo(data: bytes = Body(media_type="image/jpeg"), animal: Animal = Depends(gallery_animal),
              db: Session = Depends(get_db)):
    image, thumbnail = prepare_photo(data)
    # Serialize concurrent additions for the same animal on PostgreSQL.
    db.query(Animal.id).filter_by(id=animal.id).with_for_update().one()
    if db.query(AnimalPhoto).filter_by(animal_id=animal.id).count() >= PHOTO_LIMIT:
        raise HTTPException(409, f"This animal already has {PHOTO_LIMIT} photos.")
    photo = AnimalPhoto(animal_id=animal.id, image=image, thumbnail=thumbnail)
    db.add(photo)
    db.commit()
    return photo_info(photo)


@router.get("/{photo_id}", response_class=Response)
def view_photo(photo: AnimalPhoto = Depends(gallery_photo)):
    return Response(photo.image, media_type="image/jpeg")


@router.put("/{photo_id}", response_model=PhotoInfo)
def update_caption(data: Caption, photo: AnimalPhoto = Depends(gallery_photo),
                   db: Session = Depends(get_db)):
    photo.caption = data.caption
    db.commit()
    return photo_info(photo)


@router.delete("/{photo_id}", status_code=204)
def delete_photo(photo: AnimalPhoto = Depends(gallery_photo), db: Session = Depends(get_db)):
    db.delete(photo)
    db.commit()
