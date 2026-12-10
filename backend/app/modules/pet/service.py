"""Tomigotchi state: XP and growth from completed sessions, mood from the daily streak.

XP is credited per day, not per session, so the pet never rewards doing more than the plan asks.
"""
from datetime import date, timedelta

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.database import utcnow
from app.modules.pet.models import Pet
from app.modules.sessions.models import ExerciseSession

XP_PER_DAY = 10
XP_PER_LEVEL = 50

MESSAGES = {
    "curious": "{name} just hatched and wants to see your first session!",
    "thriving": "{name} is thriving on your {streak}-day streak!",
    "happy": "{name} is happy you moved today.",
    "okay": "{name} is waiting for your next session.",
    "sleepy": "{name} is getting sleepy. A short session would perk them up.",
    "lonely": "{name} misses you. Pick up wherever you left off.",
}


def get_or_create(db: Session, user_id: int) -> Pet:
    pet = db.scalar(select(Pet).where(Pet.user_id == user_id))
    if pet is None:
        pet = Pet(user_id=user_id, name="Tomi", species="sprout", xp=0)
        db.add(pet)
        db.flush()
    return pet


def completed_days(db: Session, user_id: int) -> list[date]:
    """Distinct UTC dates with a completed session, newest first."""
    rows = db.scalars(select(ExerciseSession.performed_at).where(
        ExerciseSession.user_id == user_id, ExerciseSession.completed.is_(True)
    ))
    return sorted({performed.date() for performed in rows}, reverse=True)


def streak(days: list[date], today: date) -> int:
    """Consecutive days ending today, or yesterday (so the streak survives until today ends)."""
    if not days or days[0] < today - timedelta(days=1):
        return 0
    count, expected = 0, days[0]
    for day in days:
        if day != expected:
            break
        count += 1
        expected = day - timedelta(days=1)
    return count


def feed(pet: Pet, days: list[date]) -> None:
    """Credit XP for each completed day after the last one credited."""
    new_days = [day for day in days if pet.last_fed_on is None or day > pet.last_fed_on]
    if new_days:
        pet.xp += XP_PER_DAY * len(new_days)
        pet.last_fed_on = max(new_days)


def mood(days: list[date], today: date, current_streak: int) -> str:
    if not days:
        return "curious"
    since = (today - days[0]).days
    if since <= 1 and current_streak >= 3:
        return "thriving"
    if since == 0:
        return "happy"
    if since <= 2:
        return "okay"
    if since <= 4:
        return "sleepy"
    return "lonely"


def stage(xp: int) -> str:
    level = 1 + xp // XP_PER_LEVEL
    if xp == 0:
        return "egg"
    if level <= 2:
        return "baby"
    if level <= 5:
        return "teen"
    return "adult"


def snapshot(db: Session, user_id: int) -> dict:
    today = utcnow().date()
    pet = get_or_create(db, user_id)
    days = completed_days(db, user_id)
    feed(pet, days)
    current_streak = streak(days, today)
    current_mood = mood(days, today, current_streak)
    return {
        "name": pet.name,
        "species": pet.species,
        "xp": pet.xp,
        "level": 1 + pet.xp // XP_PER_LEVEL,
        "xp_into_level": pet.xp % XP_PER_LEVEL,
        "xp_per_level": XP_PER_LEVEL,
        "stage": stage(pet.xp),
        "mood": current_mood,
        "streak_days": current_streak,
        "days_since_session": (today - days[0]).days if days else None,
        "last_fed_on": pet.last_fed_on,
        "message": MESSAGES[current_mood].format(name=pet.name, streak=current_streak),
    }
