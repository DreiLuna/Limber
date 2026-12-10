"""Tomigotchi pet: streak, mood, growth, once-per-day XP, and per-user isolation."""
from datetime import UTC, date, datetime, timedelta

import pytest

from app.core.database import SessionLocal
from app.modules.pet import service
from app.modules.pet.models import Pet
from app.modules.sessions.models import ExerciseSession

NOW = datetime(2026, 12, 9, 15, tzinfo=UTC)
TODAY = NOW.date()


def days_ago(*offsets: int) -> list[date]:
    return sorted({TODAY - timedelta(days=o) for o in offsets}, reverse=True)


@pytest.mark.parametrize("offsets, expected", [
    ((), 0),
    ((0,), 1),
    ((0, 1, 2), 3),
    ((1, 2, 3), 3),  # streak survives until today ends
    ((2, 3), 0),
    ((0, 1, 3, 4), 2),
])
def test_streak(offsets, expected):
    assert service.streak(days_ago(*offsets), TODAY) == expected


@pytest.mark.parametrize("offsets, expected", [
    ((), "curious"),
    ((0, 1, 2), "thriving"),
    ((0,), "happy"),
    ((1,), "okay"),
    ((3,), "sleepy"),
    ((7,), "lonely"),
])
def test_mood(offsets, expected):
    days = days_ago(*offsets)
    assert service.mood(days, TODAY, service.streak(days, TODAY)) == expected


@pytest.mark.parametrize("xp, expected", [(0, "egg"), (10, "baby"), (99, "baby"), (100, "teen"), (300, "adult")])
def test_stage(xp, expected):
    assert service.stage(xp) == expected


def test_feed_credits_each_day_once():
    pet = Pet(xp=0, last_fed_on=None)
    service.feed(pet, days_ago(0, 1))
    assert (pet.xp, pet.last_fed_on) == (20, TODAY)
    service.feed(pet, days_ago(0, 1))
    assert pet.xp == 20


@pytest.fixture
def patient(client, make_user, monkeypatch):
    monkeypatch.setattr("app.modules.pet.service.utcnow", lambda: NOW)

    def make():
        headers = make_user()
        client.post("/api/assessments", headers=headers,
                    json={"body_region": "knee", "pain_level": 3, "limitations": []})
        plan = client.post("/api/plans", headers=headers)
        assert plan.status_code == 201, plan.text
        return headers, plan.json()["id"]
    return make


def add_sessions(client, headers, plan_id, *times, completed=True):
    user_id = client.get("/api/users/me", headers=headers).json()["id"]
    with SessionLocal() as db:
        for when in times:
            db.add(ExerciseSession(user_id=user_id, plan_id=plan_id, performed_at=when, completed=completed,
                                   pain_before=2, pain_after=2, perceived_difficulty=3))
        db.commit()


def test_new_pet_is_an_egg(client, patient):
    headers, _ = patient()
    pet = client.get("/api/pet", headers=headers).json()
    assert pet | {"message": None} == pet | {
        "name": "Tomi", "species": "sprout", "xp": 0, "level": 1, "stage": "egg",
        "mood": "curious", "streak_days": 0, "days_since_session": None, "message": None,
    }


def test_sessions_feed_pet_once_per_day(client, patient):
    headers, plan_id = patient()
    add_sessions(client, headers, plan_id,
                 NOW, NOW - timedelta(hours=2),  # two sessions today count once
                 NOW - timedelta(days=1), NOW - timedelta(days=2))
    add_sessions(client, headers, plan_id, NOW - timedelta(days=5), completed=False)
    pet = client.get("/api/pet", headers=headers).json()
    assert (pet["xp"], pet["streak_days"], pet["mood"], pet["stage"]) == (30, 3, "thriving", "baby")
    # Reading again doesn't double-credit.
    assert client.get("/api/pet", headers=headers).json()["xp"] == 30


def test_rename_and_species(client, patient, make_user):
    headers, _ = patient()
    r = client.patch("/api/pet", headers=headers, json={"name": "  Biscuit ", "species": "pup"})
    assert r.status_code == 200, r.text
    assert (r.json()["name"], r.json()["species"]) == ("Biscuit", "pup")
    assert "Biscuit" in r.json()["message"]
    assert client.patch("/api/pet", headers=headers, json={"species": "dragon"}).status_code == 422
    assert client.patch("/api/pet", headers=headers, json={"name": ""}).status_code == 422
    # Another patient's pet is untouched.
    assert client.get("/api/pet", headers=make_user()).json()["name"] == "Tomi"


def test_pet_requires_auth(client):
    assert client.get("/api/pet").status_code == 401
