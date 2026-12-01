"""Progress metrics computed from logged sessions. Pure functions so they are easy to test
and so the numbers the AI explains can always be checked against these values."""
from collections import defaultdict
from collections.abc import Sequence
from dataclasses import dataclass


@dataclass(frozen=True)
class SessionLog:
    week_index: int
    completed: bool
    pain_after: int
    pain_before: int
    perceived_difficulty: int


@dataclass(frozen=True)
class WeekStats:
    week_index: int
    completion_rate: float
    avg_post_pain: float | None
    max_session_pain: int | None
    pain_change: float | None
    missed_sessions: int
    pain_adjusted_completion: float | None = None  # completion minus a pain penalty, 0..1


def compute_weekly_stats(
    sessions: Sequence[SessionLog], scheduled_per_week: dict[int, int]
) -> list[WeekStats]:
    by_week: dict[int, list[SessionLog]] = defaultdict(list)
    for s in sessions:
        by_week[s.week_index].append(s)

    stats: list[WeekStats] = []
    prev_avg: float | None = None
    for week in sorted(scheduled_per_week):
        scheduled = scheduled_per_week[week]
        logs = by_week.get(week, [])
        done = [s for s in logs if s.completed]
        completion = min(1.0, len(done) / scheduled) if scheduled else 0.0
        avg = round(sum(s.pain_after for s in done) / len(done), 2) if done else None
        max_pain = max((s.pain_after for s in logs), default=None)
        change = round(avg - prev_avg, 2) if avg is not None and prev_avg is not None else None

        # Pain adjustment, using ONLY this week's completed sessions
        if done:
            session_delta = sum(s.pain_after - s.pain_before for s in done) / len(done)
            avg_difficulty = sum(s.perceived_difficulty for s in done) / len(done)
            penalty = max(0.0, session_delta) * 0.1 * (avg_difficulty / 5)
        else:
            penalty = 0.0
        adjusted = max(0.0, min(1.0, completion - penalty))

        stats.append(
            WeekStats(
                week_index=week,
                completion_rate=round(completion, 2),
                avg_post_pain=avg,
                max_session_pain=max_pain,
                pain_change=change,
                missed_sessions=max(0, scheduled - len(done)),
                pain_adjusted_completion=round(adjusted, 2),
            )
        )
        if avg is not None:
            prev_avg = avg
    return stats
