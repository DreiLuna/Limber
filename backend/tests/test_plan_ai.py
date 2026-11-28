"""The plan route uses the AI planner when one is configured and logs every call."""
from sqlalchemy import select

from app.core.database import SessionLocal
from app.modules.ai.models import AIOutputLog
from app.modules.plans.models import RecoveryPlan


class PicksLastFour:
    """Stands in for Gemini: returns a valid plan over the eligible exercises it was given."""

    def __init__(self):
        self.calls = 0

    def propose_plan(self, eligible, context):
        self.calls += 1
        chosen = list(reversed(eligible))[:4]
        return {"exercises": [{"exercise_id": e["id"], "sets": e["sets"][0], "reps": e["reps"][0]}
                              for e in chosen], "rationale": "Matched to your check-in."}


class Fails:
    def propose_plan(self, eligible, context):
        raise TimeoutError


def _create_plan(client, make_user):
    """Returns the plan response and the AI log rows for that user (the test database is shared)."""
    headers = make_user()
    client.post("/api/assessments", headers=headers, json={"body_region": "knee", "pain_level": 5})
    response = client.post("/api/plans", headers=headers)
    user_id = client.get("/api/users/me", headers=headers).json()["id"]
    with SessionLocal() as db:
        logs = list(db.scalars(select(AIOutputLog).where(AIOutputLog.user_id == user_id)))
        plan = db.scalar(select(RecoveryPlan).where(RecoveryPlan.user_id == user_id))
        return response, logs, plan


def test_without_llm_settings_plan_is_rule_based_and_unlogged(client, make_user):
    response, logs, _ = _create_plan(client, make_user)
    assert response.status_code == 201 and response.json()["source"] == "fallback"
    assert logs == []


def test_configured_planner_is_used_and_logged(client, make_user, monkeypatch):
    fake = PicksLastFour()
    monkeypatch.setattr("app.modules.plans.router.get_planner_client", lambda config: fake)
    response, [log], plan = _create_plan(client, make_user)
    assert response.status_code == 201, response.text
    assert response.json()["source"] == "ai" and fake.calls == 1
    assert log.valid and not log.used_fallback and log.errors == []
    assert log.config_version_id == plan.config_version_id


def test_failing_planner_falls_back_and_logs_the_error(client, make_user, monkeypatch):
    monkeypatch.setattr("app.modules.plans.router.get_planner_client", lambda config: Fails())
    response, [log], _ = _create_plan(client, make_user)
    assert response.status_code == 201 and response.json()["source"] == "fallback"
    assert not log.valid and log.used_fallback and log.errors == ["client_error:TimeoutError"]
