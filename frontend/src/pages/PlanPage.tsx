import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api, ApiError } from "../api";
import type { Exercise, Plan } from "../types";
import { Card, PageHeader, cardClass, primaryButton } from "../components/ui";

export default function PlanPage() {
  const [plan, setPlan] = useState<Plan | null>(null);
  const [exercises, setExercises] = useState<Record<string, Exercise>>({});
  const [state, setState] = useState<"loading" | "none" | "ready" | "error">("loading");

  useEffect(() => {
    api.currentPlan()
      .then(async (p) => {
        setPlan(p);
        const list = await Promise.all(p.items.map((i) => api.exercise(i.exercise_id)));
        setExercises(Object.fromEntries(list.map((e) => [e.id, e])));
        setState("ready");
      })
      .catch((err) => setState(err instanceof ApiError && err.status === 404 ? "none" : "error"));
  }, []);

  if (state === "loading") return <p role="status" className="text-sm text-slate-500">Loading your plan…</p>;
  if (state === "error") return <p role="alert" className="rounded-xl bg-red-50 p-4 text-sm text-red-800 ring-1 ring-red-200">Could not load your plan.</p>;
  if (state === "none" || !plan)
    return (
      <div className={`mx-auto max-w-2xl text-center ${cardClass}`}>
        <p className="mb-2 text-sm font-semibold uppercase tracking-wide text-teal-700">Get started</p>
        <h1 className="text-2xl font-semibold">You don't have a plan yet</h1>
        <p className="mx-auto mt-2 max-w-md text-slate-500">A short check-in asks where it hurts and how much, then builds a plan around it. It takes about two minutes.</p>
        <Link to="/intake" className={`mt-6 inline-block ${primaryButton}`}>Start your check-in</Link>
      </div>
    );

  const now = new Date();
  // Local calendar date, matching Progress; toISOString() would roll over to tomorrow in the evening (UTC).
  const todayKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  const upcoming = plan.schedule.filter((s) => s.scheduled_date >= todayKey).slice(0, 3);
  const dueToday = upcoming.some((s) => s.scheduled_date === todayKey);
  const day = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });

  return (
    <div className="space-y-6">
      <PageHeader eyebrow="My plan" title="Your recovery plan"
        subtitle={`Level ${plan.difficulty_level} · ${plan.frequency_per_week}x per week · started ${day(plan.start_date)}`} />
      <Card aria-labelledby="next-sessions-title" className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 id="next-sessions-title" className="font-semibold">{dueToday ? "You have a session today" : "Next sessions"}</h2>
          {upcoming.length ? <ul className="mt-2 flex flex-wrap gap-2 text-sm">{upcoming.map((s) => <li key={s.id}
            className={`rounded-full px-3 py-1 ${s.scheduled_date === todayKey ? "bg-teal-700 text-white" : "bg-slate-100 text-slate-700"}`}>
            {s.scheduled_date === todayKey ? "Today" : day(s.scheduled_date)} · week {s.week_index + 1}</li>)}</ul>
            : <p className="mt-1 text-sm text-slate-500">No upcoming sessions are scheduled.</p>}
        </div>
        <Link to="/progress" className={`shrink-0 text-center ${primaryButton}`}>Check in after a session</Link>
      </Card>
      <ol className="space-y-4">
        {plan.items.map((item) => {
          const ex = exercises[item.exercise_id];
          return (
            <li key={item.exercise_id} className={cardClass}>
              <div className="flex items-baseline justify-between gap-4">
                <h3 className="flex items-center gap-3 font-medium">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-teal-50 text-sm font-semibold text-teal-800">{item.position + 1}</span>
                  {ex?.name ?? item.exercise_id}
                </h3>
                <span className="shrink-0 rounded-full bg-teal-50 px-3 py-1 text-sm font-medium text-teal-800">
                  {item.sets} x {item.reps}{ex?.category === "stretching" ? " holds (30s)" : " reps"}
                </span>
              </div>
              {["Bodyweight_Squat", "Seated_Knee_Extension", "Wall_Press_Up"].includes(item.exercise_id) && <Link to="/camera" className="mt-2 inline-block text-sm text-teal-800 underline">Measure this exercise in Camera lab</Link>}
              {ex && (
                <div className="mt-3 flex flex-col gap-4 sm:flex-row">
                  {ex.media[0] && <img src={ex.media[0]} alt="" className="h-28 w-40 rounded object-cover"
                    onError={(e) => (e.currentTarget.style.display = "none")} />}
                  <ol className="list-decimal space-y-1 pl-5 text-sm text-slate-700">
                    {ex.instructions.map((s, i) => <li key={i}>{s}</li>)}
                  </ol>
                </div>
              )}
            </li>
          );
        })}
      </ol>
      <p className="rounded-xl bg-amber-50 p-4 text-sm text-amber-900 ring-1 ring-amber-200">
        Stop any exercise that causes sharp pain. If pain reaches 8/10 or you notice numbness or swelling, see a
        licensed physical therapist.
      </p>
    </div>
  );
}
