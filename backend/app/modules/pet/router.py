"""Tomigotchi companion pet for patients."""
from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.deps import get_current_user
from app.modules.pet import service
from app.modules.pet.schemas import PetOut, PetUpdate
from app.modules.users.models import User

router = APIRouter(prefix="/pet", tags=["pet"])


@router.get("", response_model=PetOut)
def get_pet(user: User = Depends(get_current_user), db: Session = Depends(get_db)) -> dict:
    result = service.snapshot(db, user.id)
    db.commit()
    return result


@router.patch("", response_model=PetOut)
def update_pet(
    body: PetUpdate, user: User = Depends(get_current_user), db: Session = Depends(get_db)
) -> dict:
    pet = service.get_or_create(db, user.id)
    if body.name is not None:
        pet.name = body.name.strip() or pet.name
    if body.species is not None:
        pet.species = body.species.value
    result = service.snapshot(db, user.id)
    db.commit()
    return result
