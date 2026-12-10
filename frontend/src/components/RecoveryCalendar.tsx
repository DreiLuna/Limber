import { useMemo, useState } from "react";
import type { Plan, SessionLog } from "../types";

const keyFor = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
const todayKey = () => keyFor(new Date());

function monthLabel(date: Date) {
  return date.toLocaleDateString(undefined, { month: "long", year: "numeric" });
}

function shiftMonth(date: Date, amount: number) {
  return new Date(date.getFullYear(), date.getMonth() + amount, 1);
}

export default function RecoveryCalendar({ plan, sessions }: { plan: Plan; sessions: SessionLog[] }) {
  const [month, setMonth] = useState(() => new Date(new Date().getFullYear(), new Date().getMonth(), 1));
  const schedule = useMemo(() => {
    const sessionByScheduleId = new Map<number, SessionLog>(sessions
      .filter((session) => session.scheduled_session_id !== null)
      .map((session) => [session.scheduled_session_id as number, session] as const));
    return plan.schedule.map((item) => {
      const session = sessionByScheduleId.get(item.id);
      const status = session ? (session.completed ? "Completed" : "Missed")
        : item.scheduled_date < todayKey() ? "Missed" : "Upcoming";
      return { ...item, status };
    });
  }, [plan.schedule, sessions]);
  const itemsByDate = useMemo(() => {
    const grouped = new Map<string, typeof schedule>();
    for (const item of schedule) grouped.set(item.scheduled_date, [...(grouped.get(item.scheduled_date) ?? []), item]);
    return grouped;
  }, [schedule]);

  const firstWeekday = new Date(month.getFullYear(), month.getMonth(), 1).getDay();
  const daysInMonth = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  const cells: (number | null)[] = [...Array(firstWeekday).fill(null), ...Array.from({ length: daysInMonth }, (_, i) => i + 1)];
  while (cells.length % 7 !== 0) cells.push(null);
  const weeks = Array.from({ length: cells.length / 7 }, (_, index) => cells.slice(index * 7, index * 7 + 7));
  const statusClass: Record<string, string> = {
    Completed: "bg-emerald-50 text-emerald-800",
    Missed: "bg-rose-50 text-rose-800",
    Upcoming: "bg-sky-50 text-sky-800",
  };

  return (
    <section className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-200 sm:p-6" aria-labelledby="recovery-calendar-title">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 id="recovery-calendar-title" className="text-lg font-semibold">Recovery calendar</h2>
          <p className="text-sm text-slate-500">Your scheduled sessions by date.</p>
        </div>
        <div className="flex items-center gap-2">
          <button type="button" aria-label="Previous month" onClick={() => setMonth((value) => shiftMonth(value, -1))}
            className="rounded border px-3 py-1.5 text-sm hover:bg-slate-50">Previous</button>
          <span className="min-w-32 text-center font-medium" aria-live="polite">{monthLabel(month)}</span>
          <button type="button" aria-label="Next month" onClick={() => setMonth((value) => shiftMonth(value, 1))}
            className="rounded border px-3 py-1.5 text-sm hover:bg-slate-50">Next</button>
        </div>
      </div>
      <ul className="mb-3 flex flex-wrap gap-4 text-xs text-slate-600" aria-label="Calendar legend">
        {Object.entries(statusClass).map(([label, styles]) => <li key={label} className="flex items-center gap-1.5">
          <span className={`inline-block h-3 w-3 rounded-sm ${styles}`} aria-hidden="true" />{label}
        </li>)}
      </ul>
      <div className="grid grid-cols-7 text-center text-xs font-medium text-slate-500" aria-hidden="true">
        {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((day) => <div key={day} className="py-2">{day}</div>)}
      </div>
      <div role="grid" aria-label={`Recovery sessions for ${monthLabel(month)}`}>
        {weeks.map((week, weekIndex) => <div key={weekIndex} role="row" className="mb-1 grid grid-cols-7 gap-1">
          {week.map((day, dayIndex) => {
            if (day === null) return <div key={`blank-${weekIndex}-${dayIndex}`} role="gridcell" className="min-h-20 rounded border border-transparent" aria-hidden="true" />;
            const date = keyFor(new Date(month.getFullYear(), month.getMonth(), day));
            const scheduled = itemsByDate.get(date) ?? [];
            const current = date === todayKey();
            return <div key={date} role="gridcell" aria-label={`${date}${scheduled.length ? `: ${scheduled.map((item) => item.status).join(', ')}` : ''}`}
              className={`min-h-20 rounded border p-1.5 sm:p-2 ${current ? 'border-teal-700' : 'border-slate-200'}`}>
              <span className={`text-sm ${current ? 'font-bold text-teal-800' : 'text-slate-700'}`}>{day}</span>
              <ul className="mt-1 space-y-1">{scheduled.map((item) => <li key={item.id}
                className={`truncate rounded px-1 py-0.5 text-[10px] sm:text-xs ${statusClass[item.status]}`} title={`${item.status} · week ${item.week_index + 1}`}>
                {item.status}
              </li>)}</ul>
            </div>;
          })}
        </div>)}
      </div>
      {schedule.length === 0 && <p className="mt-3 text-sm text-slate-500">No sessions are scheduled yet.</p>}
    </section>
  );
}
