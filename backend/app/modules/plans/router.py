from datetime import UTC, date, datetime, time

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from app.core.database import get_db, utcnow
from app.core.deps import get_current_user
from app.modules.ai.models import AIOutputLog
from app.modules.ai.planner import get_planner_client, plan_with_fallback
from app.modules.assessment.eligibility import EligibilityService
from app.modules.assessment.models import Assessment
from app.modules.catalog.models import Exercise
from app.modules.model_config.service import get_active_config
from app.modules.notifications.models import Notification
from app.modules.plans.models import PlanItem, RecoveryPlan, ScheduledSession
from app.modules.plans.scheduling import build_schedule
from app.modules.plans.schemas import PlanOut
from app.modules.recommendation.filtering import InsufficientExercisesError
from app.modules.users.models import User

router = APIRouter(prefix="/plans", tags=["plans"])


@router.post("", response_model=PlanOut, status_code=status.HTTP_201_CREATED)
def create_plan(user: User = Depends(get_current_user), db: Session = Depends(get_db)) -> RecoveryPlan:
    """Create a plan from the user's latest assessment: scope -> filter -> AI or fallback -> schedule."""
    # Pair with assessment creation so a check-in cannot race plan activation.
    db.scalar(select(User.id).where(User.id == user.id).with_for_update())
    latest_id = db.scalar(select(Assessment.id).where(
        Assessment.user_id == user.id,
    ).order_by(Assessment.id.desc()).limit(1))
    stopped = db.scalar(select(RecoveryPlan).where(
        RecoveryPlan.user_id == user.id, RecoveryPlan.assessment_id == latest_id,
        RecoveryPlan.status.in_(["referred", "reassessment_required"]),
    ).limit(1))
    if stopped is not None:
        raise HTTPException(status.HTTP_409_CONFLICT, "Complete a new check-in before creating another plan")
    config = get_active_config(db)
    t = config.thresholds
    assessment = db.scalar(
        select(Assessment).where(Assessment.user_id == user.id).order_by(Assessment.id.desc()).limit(1)
    )
    if assessment is None:
        raise HTTPException(status.HTTP_409_CONFLICT, "Complete an assessment first")
    eligibility = EligibilityService(t).evaluate(assessment, db.scalars(select(Exercise)).all())
    if not eligibility.scope.in_scope:
        raise HTTPException(
            status.HTTP_409_CONFLICT,
            {"message": "Out of scope: see a licensed physical therapist",
             "referral_reasons": eligibility.scope.referral_reasons},
        )

    eligible = eligibility.exercises
    # None unless LLM_PROVIDER and LLM_API_KEY are set; plan_with_fallback then uses the rule-based planner.
    client = get_planner_client(config)
    try:
        result = plan_with_fallback(
            eligible, assessment.activity_difficulties, client,
            context={
                "body_region": assessment.body_region,
                "pain_level": assessment.pain_level,
                "limitations": assessment.limitations,
                "activity_difficulties": assessment.activity_difficulties,
                "starting_difficulty": assessment.starting_difficulty,
            },
            t=t,
        )
    except InsufficientExercisesError as exc:
        raise HTTPException(
            status.HTTP_409_CONFLICT,
            {"message": "Not enough approved exercises for this case: see a licensed physical therapist",
             "detail": str(exc)},
        ) from exc

    if client is not None:
        db.add(AIOutputLog(
            user_id=user.id, task="plan", request={"assessment_id": assessment.id},
            response=(result.ai_response if isinstance(result.ai_response, dict)
                      else {"raw": result.ai_response}),
            valid=result.source == "ai", errors=result.ai_errors,
            used_fallback=result.source == "fallback", latency_ms=result.latency_ms,
            config_version_id=config.id,
        ))

    # Only one active plan per user.
    for old in db.scalars(select(RecoveryPlan).where(
        RecoveryPlan.user_id == user.id, RecoveryPlan.status == "active"
    )):
        old.status = "superseded"

    # Remove future unread reminders tied to the plan being replaced.
    db.execute(delete(Notification).where(
        Notification.user_id == user.id, Notification.kind == "reminder",
        Notification.read.is_(False), Notification.send_at >= utcnow(),
    ))

    freq = t["plan"]["default_frequency_per_week"]
    start = date.today()
    plan = RecoveryPlan(
        user_id=user.id, assessment_id=assessment.id, difficulty_level=eligibility.scope.starting_difficulty,
        frequency_per_week=freq, source=result.source, start_date=start,
        config_version_id=config.id,
    )
    plan.items = [
        PlanItem(exercise_id=p.exercise_id, position=i, sets=p.sets, reps=p.reps)
        for i, p in enumerate(result.exercises)
    ]
    plan.schedule = [
        ScheduledSession(user_id=user.id, scheduled_date=d, week_index=w)
        for d, w in build_schedule(start, freq, t["reevaluation"]["reassess_after_weeks"])
    ]
    db.add(plan)
    db.flush()  # assign scheduled-session ids before linking reminder notifications
    # Persist reminders for display in the in-app Reminders tab.
    for scheduled in plan.schedule:
        message = (
            f"You have a LIMBER recovery session scheduled for {scheduled.scheduled_date.isoformat()}. "
            "Open My plan to follow the exercises and log your session."
        )
        db.add(Notification(
            user_id=user.id, kind="reminder",
            message=message,
            send_at=datetime.combine(scheduled.scheduled_date, time(9), tzinfo=UTC), read=False,
            scheduled_session_id=scheduled.id,
        ))
    db.commit()
    db.refresh(plan)
    return plan


@router.get("/current", response_model=PlanOut)
def current_plan(user: User = Depends(get_current_user), db: Session = Depends(get_db)) -> RecoveryPlan:
    plan = db.scalar(
        select(RecoveryPlan)
        .where(RecoveryPlan.user_id == user.id, RecoveryPlan.status == "active")
        .order_by(RecoveryPlan.id.desc())
        .limit(1)
    )
    if plan is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "No active plan")
    return plan
