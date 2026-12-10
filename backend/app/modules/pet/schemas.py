from datetime import date
from enum import StrEnum

from pydantic import BaseModel, Field


class Species(StrEnum):
    sprout = "sprout"
    pup = "pup"
    blob = "blob"


class PetUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=40)
    species: Species | None = None


class PetOut(BaseModel):
    name: str
    species: Species
    xp: int
    level: int
    xp_into_level: int
    xp_per_level: int
    stage: str  # egg | baby | teen | adult
    mood: str  # curious | thriving | happy | okay | sleepy | lonely
    streak_days: int
    days_since_session: int | None
    last_fed_on: date | None
    message: str
