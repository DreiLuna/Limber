import { useMemo, useState } from "react";
import type { SessionLog } from "../types";

function localDate(value: string) {
  const date = new Date(value);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function dateLabel(value: string) {
  return new Date(`${value.slice(0, 10)}T12:00:00`).toLocaleDateString(undefined, {
    month: "short", day: "numeric", year: "numeric",
  });
}

export default function SessionHistory({ sessions }: { sessions: SessionLog[] }) {
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [painMin, setPainMin] = useState("");
  const [painMax, setPainMax] = useState("");
  const [difficultyMin, setDifficultyMin] = useState("");
  const [difficultyMax, setDifficultyMax] = useState("");
  const filtered = useMemo(() => sessions.filter((session) => {
    const performedDate = localDate(session.performed_at);
    if (dateFrom && performedDate < dateFrom) return false;
    if (dateTo && performedDate > dateTo) return false;
    if (painMin !== "" && session.pain_after < Number(painMin)) return false;
    if (painMax !== "" && session.pain_after > Number(painMax)) return false;
    if (difficultyMin !== "" && session.perceived_difficulty < Number(difficultyMin)) return false;
    if (difficultyMax !== "" && session.perceived_difficulty > Number(difficultyMax)) return false;
    return true;
  }), [sessions, dateFrom, dateTo, painMin, painMax, difficultyMin, difficultyMax]);

  return (
    <section className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-200 sm:p-6" aria-labelledby="history-title">
      <h2 id="history-title" className="mb-3 text-lg font-semibold">Session history</h2>
      {sessions.length > 0 && <div className="mb-4 rounded-lg border border-slate-200 p-3">
        <h3 className="mb-2 text-sm font-medium">Filter sessions</h3>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <label className="text-sm">From date<input aria-label="Session date from" type="date" value={dateFrom}
            onChange={(e) => setDateFrom(e.target.value)} className="mt-1 block w-full rounded border px-2 py-1.5" /></label>
          <label className="text-sm">To date<input aria-label="Session date to" type="date" value={dateTo}
            onChange={(e) => setDateTo(e.target.value)} className="mt-1 block w-full rounded border px-2 py-1.5" /></label>
          <div className="grid grid-cols-2 gap-2">
            <label className="text-sm">Pain after min<input aria-label="Minimum pain after session" type="number" min={0} max={10} value={painMin}
              onChange={(e) => setPainMin(e.target.value)} className="mt-1 block w-full rounded border px-2 py-1.5" /></label>
            <label className="text-sm">Pain after max<input aria-label="Maximum pain after session" type="number" min={0} max={10} value={painMax}
              onChange={(e) => setPainMax(e.target.value)} className="mt-1 block w-full rounded border px-2 py-1.5" /></label>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <label className="text-sm">Difficulty min<input aria-label="Minimum session difficulty" type="number" min={1} max={5} value={difficultyMin}
              onChange={(e) => setDifficultyMin(e.target.value)} className="mt-1 block w-full rounded border px-2 py-1.5" /></label>
            <label className="text-sm">Difficulty max<input aria-label="Maximum session difficulty" type="number" min={1} max={5} value={difficultyMax}
              onChange={(e) => setDifficultyMax(e.target.value)} className="mt-1 block w-full rounded border px-2 py-1.5" /></label>
          </div>
          <div className="flex items-end justify-between gap-2">
            <p className="pb-1 text-sm text-slate-600">Showing {filtered.length} of {sessions.length}</p>
            <button type="button" onClick={() => {
              setDateFrom(""); setDateTo(""); setPainMin(""); setPainMax("");
              setDifficultyMin(""); setDifficultyMax("");
            }} className="rounded px-2 py-1.5 text-sm text-teal-800 underline">Clear filters</button>
          </div>
        </div>
      </div>}
      {sessions.length === 0 ? <p className="text-sm text-slate-500">No sessions logged yet.</p>
        : filtered.length ? <ul className="divide-y">{filtered.map((session) => <li key={session.id} className="flex flex-wrap justify-between gap-2 py-3 text-sm">
          <span>{dateLabel(session.performed_at)} · {session.completed ? "Completed" : "Missed"}</span>
          <span className="text-slate-600">Pain {session.pain_before} → {session.pain_after}/10 · difficulty {session.perceived_difficulty}/5</span>
        </li>)}</ul> : <p className="text-sm text-slate-500">No sessions match these filters.</p>}
    </section>
  );
}
