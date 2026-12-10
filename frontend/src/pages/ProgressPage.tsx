import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from "react";
import MeasuredProgress from "../components/MeasuredProgress";
import RecoveryCalendar from "../components/RecoveryCalendar";
import SessionCheckIn from "../components/SessionCheckIn";
import SessionHistory from "../components/SessionHistory";
import { Card, Notice, PageHeader, primaryButton, secondaryButton } from "../components/ui";
import { ApiError, api } from "../api";
import { type Notification, type Plan, type Progress, type SessionLog } from "../types";

const PainTrendChart = lazy(() => import("../components/PainTrendChart"));

const today = () => {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
};

function dateLabel(value: string) {
  return new Date(`${value.slice(0, 10)}T12:00:00`).toLocaleDateString(undefined, {
    month: "short", day: "numeric", year: "numeric",
  });
}

export default function ProgressPage() {
  const [plan, setPlan] = useState<Plan | null>(null);
  const [progress, setProgress] = useState<Progress | null>(null);
  const [sessions, setSessions] = useState<SessionLog[]>([]);
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [notificationTab, setNotificationTab] = useState<"alerts" | "reminders">("alerts");
  const [now, setNow] = useState(Date.now());
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  // Only the first load shows the loading screen; later refreshes keep the page (and the check-in state) mounted.
  const refresh = useCallback(async () => {
    setError(null);
    try {
      const [logs, alerts] = await Promise.all([api.sessions(), api.notifications()]);
      setSessions(logs);
      setNotifications(alerts);
      try {
        setPlan(await api.currentPlan());
        setProgress(await api.progress());
      } catch (err) {
        if (err instanceof ApiError && err.status === 404) {
          setPlan(null); setProgress(null);
        } else { throw err; }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load your tracking information.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void refresh(); }, [refresh]);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 60_000);
    return () => window.clearInterval(timer);
  }, []);

  const loggedScheduleIds = useMemo(
    () => new Set(sessions.map((s) => s.scheduled_session_id).filter((id): id is number => id !== null)),
    [sessions],
  );
  const availableSessions = useMemo(() =>
    (plan?.schedule ?? []).filter((s) => s.scheduled_date <= today() && !loggedScheduleIds.has(s.id)),
  [plan, loggedScheduleIds]);
  const withinNextDay = now + 24 * 60 * 60 * 1000;
  const alertNotifications = notifications.filter((n) =>
    n.kind !== "reminder" || Date.parse(n.send_at) <= withinNextDay,
  );
  const upcomingReminders = notifications
    .filter((n) => n.kind === "reminder" && Date.parse(n.send_at) > withinNextDay)
    .sort((a, b) => Date.parse(a.send_at) - Date.parse(b.send_at));
  const visibleNotifications = notificationTab === "alerts" ? alertNotifications : upcomingReminders;
  const unreadAlerts = alertNotifications.filter((n) => !n.read).length;

  async function markRead(notification: Notification) {
    try {
      const updated = await api.markNotificationRead(notification.id);
      setNotifications((current) => current.map((item) => item.id === updated.id ? updated : item));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update the notification.");
    }
  }

  async function reviewPlan() {
    setBusy(true); setError(null); setSuccess(null);
    try {
      const result = await api.reevaluate();
      const messages: Record<string, string> = {
        continue: "Continue your current plan. Level increases require two full weeks of low pain and consistent measured movement.",
        reduce: "Your plan was reviewed. Check My plan for the current session frequency.",
        increase: "Your exercise level was increased. Check My plan for the updated exercises.",
        reassess: "Please complete a new check-in before continuing your plan.",
        refer: "Your plan has been stopped. Please contact a licensed physical therapist.",
      };
      setSuccess([messages[result.action] ?? "Your plan was reviewed.", ...(result.explanations ?? [])].join(" "));
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not review your plan.");
    } finally { setBusy(false); }
  }

  if (loading) return <p role="status">Loading your progress…</p>;
  if (!plan) return <div className="space-y-6">
    <PageHeader title="Progress" subtitle="Your session history and measured movement." />
    {error && <Notice tone="error">{error}</Notice>}
    {success && <Notice tone="success">{success}</Notice>}
    {notifications.filter((notice) => notice.kind === "referral" || notice.kind === "plan_update")
      .map((notice) => <Notice key={notice.id} tone="warning">{notice.message}</Notice>)}
    <Card className="text-center" aria-labelledby="no-plan-title">
      <h2 id="no-plan-title" className="text-xl font-semibold">No active recovery plan</h2>
      <p className="mx-auto mt-1 max-w-md text-slate-500">Complete a new check-in so we can build a plan that fits how you feel today.</p>
      <a href="/intake" className={`mt-5 inline-block ${primaryButton}`}>Start a new check-in</a>
    </Card>
    {sessions.length > 0 && <>
      <Suspense fallback={<p role="status" className="text-sm text-slate-500">Loading pain chart…</p>}>
        <PainTrendChart sessions={sessions} />
      </Suspense>
      <SessionHistory sessions={sessions} />
    </>}
    <MeasuredProgress />
  </div>;

  return (
    <div className="space-y-6">
      <PageHeader title="Progress" subtitle="Check in after each session and see how your pain changes over time.">
        <div className="flex gap-2">
          <button disabled={busy} onClick={() => void reviewPlan()} className={secondaryButton}>Review my plan</button>
          <button onClick={() => void refresh()} className="rounded-lg px-3 py-2 text-sm text-slate-600 hover:bg-slate-100">Refresh</button>
        </div>
      </PageHeader>

      {error && <Notice tone="error">{error}</Notice>}
      {success && <Notice tone="success">{success}</Notice>}

      <SessionCheckIn available={availableSessions} onSaved={refresh} />

      <Card aria-labelledby="weekly-progress-title">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div><h2 id="weekly-progress-title" className="text-lg font-semibold">Weekly progress</h2>
            <p className="text-sm text-slate-500">{progress?.explanation}</p></div>
        </div>
        {progress?.weeks.length ? <div className="space-y-4">
          {progress.weeks.map((week) => <div key={week.week_index} className="rounded-xl border border-slate-200 p-4">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-medium">Week {week.week_index + 1}</h3>
              <span className="text-sm text-slate-600">{Math.round(week.completion_rate * 100)}% complete · {week.missed_sessions} due</span>
            </div>
            <div className="mb-3 h-2 overflow-hidden rounded-full bg-slate-100" role="progressbar"
              aria-label={`Week ${week.week_index + 1} completion`} aria-valuemin={0} aria-valuemax={100}
              aria-valuenow={Math.round(week.completion_rate * 100)}>
              <div className="h-full rounded-full bg-teal-600" style={{ width: `${Math.round(week.completion_rate * 100)}%` }} />
            </div>
            <div className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-3">
              <p>Avg. pain after session <b>{week.avg_post_pain === null ? "—" : `${week.avg_post_pain}/10`}</b></p>
              <p>Highest pain <b>{week.max_session_pain === null ? "—" : `${week.max_session_pain}/10`}</b></p>
              <p>Pain change <b>{week.pain_change === null ? "—" : `${week.pain_change > 0 ? "+" : ""}${week.pain_change}`}</b></p>
            </div>
          </div>)}
        </div> : <p className="text-sm text-slate-500">Your weekly summary will appear after a session is due.</p>}
      </Card>

      <Suspense fallback={<p role="status" className="text-sm text-slate-500">Loading pain chart…</p>}>
        <PainTrendChart sessions={sessions} />
      </Suspense>
      <RecoveryCalendar plan={plan} sessions={sessions} />

      <MeasuredProgress />
      <Card aria-labelledby="notifications-title">
        <h2 id="notifications-title" className="mb-3 text-lg font-semibold">Alerts &amp; reminders</h2>
        <div role="tablist" aria-label="Notification categories" className="mb-4 grid max-w-sm grid-cols-2 gap-1 rounded-lg bg-slate-100 p-1">
          <button role="tab" aria-selected={notificationTab === "alerts"} onClick={() => setNotificationTab("alerts")}
            className={`rounded-md px-3 py-2 text-sm ${notificationTab === "alerts" ? "bg-white font-medium shadow-sm" : "text-slate-600"}`}>
            Alerts {unreadAlerts > 0 && <span>({unreadAlerts} unread)</span>}
          </button>
          <button role="tab" aria-selected={notificationTab === "reminders"} onClick={() => setNotificationTab("reminders")}
            className={`rounded-md px-3 py-2 text-sm ${notificationTab === "reminders" ? "bg-white font-medium shadow-sm" : "text-slate-600"}`}>
            Reminders {upcomingReminders.length > 0 && <span>({upcomingReminders.length})</span>}
          </button>
        </div>
        {visibleNotifications.length ? <ul role="tabpanel" className="space-y-3">{visibleNotifications.map((notice) => <li key={notice.id} className={`rounded-lg border p-3 ${notice.read ? "border-slate-100" : "border-teal-200 bg-teal-50/50"}`}>
          <div className="flex flex-wrap items-start justify-between gap-2"><div>
            <p className="font-medium">{notice.kind === "referral" ? "Please seek care" : notice.kind === "reminder" ? notificationTab === "alerts" ? "Session due soon" : "Session reminder" : "Plan update"}</p>
            <p className="mt-1 text-sm text-slate-700">{notice.message}</p>
            <p className="mt-1 text-xs text-slate-500">{dateLabel(notice.send_at)}</p>
          </div>{!notice.read && <button onClick={() => void markRead(notice)} className="text-sm text-teal-800 underline">Mark read</button>}</div>
        </li>)}</ul> : <p className="text-sm text-slate-500">{notificationTab === "alerts" ? "No alerts right now." : "No future reminders scheduled."}</p>}
      </Card>

      <SessionHistory sessions={sessions} />
      <p className="text-xs text-slate-500">Plans are reviewed when you save a session. Weekly changes use completed weeks. A warning symptom or pain of 8/10 or higher before or after a session stops your plan and prompts you to contact a licensed physical therapist.</p>
    </div>
  );
}
