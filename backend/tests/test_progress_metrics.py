import pytest

from app.modules.progress.metrics import SessionLog, compute_weekly_stats


def log(week=1, completed=True, after=3, before=3, difficulty=5):
    return SessionLog(
        week_index=week,
        completed=completed,
        pain_after=after,
        pain_before=before,
        perceived_difficulty=difficulty,
    )

def rate(sessions, scheduled, week):
    stats = compute_weekly_stats(sessions, scheduled)
    return next(s for s in stats if s.week_index == week).completion_rate

def test_weekly_stats():
    # The last session has after == before, so there is no completion adjustment.
    sessions = [
        log(week=0, after=4), log(week=0, after=6), log(week=0, completed=False, after=7),
        log(week=1), log(week=1), log(week=1),
    ]
    w0, w1, w2 = compute_weekly_stats(sessions, {0: 3, 1: 3, 2: 3})

    assert (w0.pain_adjusted_completion, w0.avg_post_pain, w0.max_session_pain, w0.missed_sessions) == (0.47, 5.0, 7, 1)
    assert (w1.pain_adjusted_completion, w1.avg_post_pain, w1.max_session_pain, w1.missed_sessions) == (1.0, 3.0, 3, 0)
    assert (w2.pain_adjusted_completion, w2.avg_post_pain, w2.max_session_pain, w2.missed_sessions) == (0.0, None, 
                                                                                                        None, 3)
    assert (w0.pain_change, w1.pain_change, w2.pain_change) == (None, -2.0, None)


def test_completion_capped_at_one():
    assert rate([log(after=2)] * 5, {1: 3}, week=1) == 1.0

# --- Pain adjustment --------------------------------------------------------

def test_each_week_uses_its_own_sessions():
    sessions = [log(0, before=2, after=8, difficulty=5), log(1, before=2, after=2, difficulty=1)]
    w0, w1 = compute_weekly_stats(sessions, {0: 1, 1: 1})
    assert w0.pain_adjusted_completion == pytest.approx(0.4)
    assert w1.pain_adjusted_completion == 1.0


def test_no_sessions_does_not_crash():
    (w,) = compute_weekly_stats([], {0: 3})
    assert w.completion_rate == 0.0 and w.pain_adjusted_completion == 0.0


def test_adjusted_never_negative():
    (w,) = compute_weekly_stats([log(0, before=0, after=10, difficulty=5)], {0: 1})
    assert w.pain_adjusted_completion == 0.0