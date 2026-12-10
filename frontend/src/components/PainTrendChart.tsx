import { useState } from "react";
import {
  CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";
import type { SessionLog } from "../types";

function sessionDate(value: string) {
  return new Date(value).toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

export default function PainTrendChart({ sessions }: { sessions: SessionLog[] }) {
  const [showTable, setShowTable] = useState(false);
  const rows = sessions
    .slice()
    .sort((a, b) => Date.parse(a.performed_at) - Date.parse(b.performed_at))
    .map((session, index) => ({
      ...session,
      label: `${sessionDate(session.performed_at)} · ${index + 1}`,
      date: sessionDate(session.performed_at),
    }));

  return (
    <section className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-200 sm:p-6" aria-labelledby="pain-trend-title">
      <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 id="pain-trend-title" className="text-lg font-semibold">Pain before and after sessions</h2>
          <p className="text-sm text-slate-500">Compare your 0–10 pain ratings over time.</p>
        </div>
        {rows.length > 0 && <button type="button" onClick={() => setShowTable((value) => !value)}
          className="rounded-md px-2 py-1 text-sm text-teal-800 underline">
          {showTable ? "Show chart" : "Show values"}
        </button>}
      </div>
      {!rows.length ? <p className="py-8 text-center text-sm text-slate-500">Log a session to start your pain trend.</p>
        : showTable ? <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <caption className="sr-only">Pain ratings before and after each session</caption>
            <thead><tr className="border-b text-slate-600"><th className="p-2">Date</th><th className="p-2">Before / 10</th><th className="p-2">After / 10</th></tr></thead>
            <tbody>{rows.map((row) => <tr key={row.id} className="border-b border-slate-100">
              <td className="p-2">{sessionDate(row.performed_at)}</td><td className="p-2">{row.pain_before}</td><td className="p-2">{row.pain_after}</td>
            </tr>)}</tbody>
          </table>
        </div> : <div role="img" aria-label="Line chart comparing pain ratings before and after logged sessions">
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={rows} margin={{ top: 8, right: 16, bottom: 4, left: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                <XAxis dataKey="label" tick={{ fill: "#475569", fontSize: 11 }} minTickGap={18} />
                <YAxis domain={[0, 10]} ticks={[0, 2, 4, 6, 8, 10]} tick={{ fill: "#475569", fontSize: 11 }} />
                <Tooltip labelFormatter={(_, payload) => payload?.[0]?.payload?.date ?? "Session"}
                  formatter={(value, name) => [`${value}/10`, name]} />
                <Legend />
                <Line type="monotone" dataKey="pain_before" name="Pain before" stroke="#0f766e" strokeWidth={2}
                  dot={{ r: 3 }} isAnimationActive={false} />
                <Line type="monotone" dataKey="pain_after" name="Pain after" stroke="#2563eb" strokeWidth={2}
                  dot={{ r: 3 }} isAnimationActive={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>}
    </section>
  );
}
