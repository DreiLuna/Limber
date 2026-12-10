import { useEffect, useState } from "react";
import { api } from "../api";
import { RED_FLAGS, RED_FLAG_COPY, type Plan } from "../types";
import { Choice, PAIN_WORDS, PainScale, StepProgress, cardClass, primaryButton, quietButton } from "./ui";

type ScheduledSession = Plan["schedule"][number];
type Step = "session" | "pain" | "effort" | "safety" | "review";
const STEPS: Step[] = ["session", "pain", "effort", "safety", "review"];

const EFFORT = [
  { value: 1, title: "Very easy", hint: "Barely felt like work" },
  { value: 2, title: "Easy", hint: "Comfortable the whole time" },
  { value: 3, title: "About right", hint: "Challenging but manageable" },
  { value: 4, title: "Hard", hint: "I had to push to finish" },
  { value: 5, title: "Very hard", hint: "I struggled or had to stop early" },
];

// Mirrors the reevaluation rules: any new warning symptom or pain at 8/10 stops the plan.
const REFERRAL_PAIN = 8;

function dateLabel(value: string) {
  return new Date(`${value.slice(0, 10)}T12:00:00`).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });
}

export default function SessionCheckIn({ available, onSaved }: { available: ScheduledSession[]; onSaved: () => Promise<void> | void }) {
  const latestDue = available.at(-1)?.id ?? null;
  const [step, setStep] = useState<Step>("session");
  const [scheduledId, setScheduledId] = useState<number | null>(latestDue);
  const [completed, setCompleted] = useState<boolean | null>(null);
  const [painBefore, setPainBefore] = useState(3);
  const [painAfter, setPainAfter] = useState(3);
  const [difficulty, setDifficulty] = useState<number | null>(null);
  const [redFlags, setRedFlags] = useState<string[]>([]);
  const [noFlags, setNoFlags] = useState(false);
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  // When the schedule refreshes, keep the selection pointing at a session that is still due.
  useEffect(() => {
    setScheduledId((current) => current !== null && available.some((s) => s.id === current) ? current : latestDue);
  }, [available, latestDue]);

  const index = STEPS.indexOf(step);
  const canContinue = step === "session" ? completed !== null
    : step === "effort" ? difficulty !== null
      : step === "safety" ? noFlags || redFlags.length > 0 : true;
  const willStop = redFlags.length > 0 || painBefore >= REFERRAL_PAIN || painAfter >= REFERRAL_PAIN;
  const sessionLabel = scheduledId === null ? "Extra session" : (() => {
    const s = available.find((item) => item.id === scheduledId);
    return s ? `${dateLabel(s.scheduled_date)} · week ${s.week_index + 1}` : "Scheduled session";
  })();

  function reset() {
    setStep("session"); setCompleted(null); setPainBefore(3); setPainAfter(3); setDifficulty(null);
    setRedFlags([]); setNoFlags(false); setNotes(""); setError(null); setSaved(false);
  }

  async function submit() {
    setBusy(true); setError(null);
    try {
      await api.logSession({
        scheduled_session_id: scheduledId, completed: completed ?? true,
        pain_before: painBefore, pain_after: painAfter, perceived_difficulty: difficulty ?? 3,
        new_red_flags: redFlags, notes: notes.trim() || undefined,
      });
      setSaved(true);
      await onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save this session.");
    } finally {
      setBusy(false);
    }
  }

  if (saved) {
    return (
      <section className={`${cardClass} text-center`} aria-labelledby="log-session-title" id="log-session">
        <p className="mb-2 text-sm font-semibold uppercase tracking-wide text-teal-700">Session check-in</p>
        <h2 id="log-session-title" className="text-2xl font-semibold">Session saved</h2>
        <p role="status" className="mx-auto mt-2 max-w-md text-slate-600">
          Your progress has been updated and your plan was reviewed. Check your alerts for any changes.
        </p>
        <button type="button" onClick={reset} className={`mt-6 ${quietButton} font-medium text-teal-700`}>Log another session</button>
      </section>
    );
  }

  return (
    <section className={cardClass} aria-labelledby="log-session-title" id="log-session">
      <div className="mb-6"><StepProgress label="Session check-in" index={index} total={STEPS.length} /></div>

      {step === "session" && <>
        <h2 id="log-session-title" className="text-2xl font-semibold">Which session are you checking in for?</h2>
        <p className="mb-5 mt-1 text-slate-500">Pick a scheduled session, or log an extra one you did on your own.</p>
        <div className="space-y-3">
          {available.map((s) => <Choice key={s.id} radio title={dateLabel(s.scheduled_date)} hint={`Week ${s.week_index + 1}`}
            selected={scheduledId === s.id} onClick={() => setScheduledId(s.id)} />)}
          <Choice radio title="Extra session" hint="Not on my schedule. Counts toward pain trends, not completion."
            selected={scheduledId === null} onClick={() => setScheduledId(null)} />
        </div>
        <h3 className="mb-3 mt-6 font-medium">Did you finish it?</h3>
        <div className="grid gap-3 sm:grid-cols-2">
          <Choice radio title="Yes, I finished" selected={completed === true} onClick={() => setCompleted(true)} />
          <Choice radio title="No, I skipped or stopped" selected={completed === false} onClick={() => setCompleted(false)} />
        </div>
      </>}

      {step === "pain" && <>
        <h2 id="log-session-title" className="text-2xl font-semibold">How did it feel?</h2>
        <p className="mb-6 mt-1 text-slate-500">0 means no pain. 10 is the worst pain you can imagine.</p>
        <div className="grid gap-8 sm:grid-cols-2">
          <div><h3 className="mb-3 text-center font-medium">Before the session</h3>
            <PainScale size="md" value={painBefore} onChange={setPainBefore} label="Pain before" /></div>
          <div><h3 className="mb-3 text-center font-medium">After the session</h3>
            <PainScale size="md" value={painAfter} onChange={setPainAfter} label="Pain after" /></div>
        </div>
      </>}

      {step === "effort" && <>
        <h2 id="log-session-title" className="text-2xl font-semibold">How hard was it?</h2>
        <p className="mb-5 mt-1 text-slate-500">This helps decide when your exercises should get easier or harder.</p>
        <div className="space-y-3">
          {EFFORT.map((e) => <Choice key={e.value} radio title={`${e.value} · ${e.title}`} hint={e.hint}
            selected={difficulty === e.value} onClick={() => setDifficulty(e.value)} />)}
        </div>
      </>}

      {step === "safety" && <>
        <h2 id="log-session-title" className="text-2xl font-semibold">Any new warning symptoms?</h2>
        <p className="mb-5 mt-1 text-slate-500">Since your last check-in. Select all that apply.</p>
        <div className="space-y-3">
          {RED_FLAGS.map((f) => <Choice key={f} title={RED_FLAG_COPY[f].title} hint={RED_FLAG_COPY[f].hint}
            selected={redFlags.includes(f)}
            onClick={() => { setRedFlags((c) => c.includes(f) ? c.filter((v) => v !== f) : [...c, f]); setNoFlags(false); }} />)}
          <Choice title="None of these" selected={noFlags} onClick={() => { setNoFlags(!noFlags); setRedFlags([]); }} />
        </div>
      </>}

      {step === "review" && <>
        <h2 id="log-session-title" className="text-2xl font-semibold">Review your session</h2>
        <p className="mb-5 mt-1 text-slate-500">Tap any answer to change it.</p>
        <dl className="divide-y divide-slate-200 rounded-xl ring-1 ring-slate-200">
          {([
            ["session", "Session", `${sessionLabel} · ${completed ? "finished" : "not finished"}`],
            ["pain", "Pain", `${painBefore} → ${painAfter} / 10 (${PAIN_WORDS[painAfter].toLowerCase()} after)`],
            ["effort", "Difficulty", difficulty ? `${difficulty} / 5 (${EFFORT[difficulty - 1].title.toLowerCase()})` : ""],
            ["safety", "Warning symptoms", redFlags.length ? redFlags.map((f) => RED_FLAG_COPY[f].title).join(", ") : "None"],
          ] as [Step, string, string][]).map(([s, title, value]) => (
            <button key={s} type="button" onClick={() => setStep(s)}
              className="flex w-full justify-between gap-4 px-4 py-3 text-left hover:bg-slate-50">
              <dt className="text-sm text-slate-500">{title}</dt>
              <dd className="text-right text-sm font-medium">{value}</dd>
            </button>
          ))}
        </dl>
        <label className="mt-5 block">
          <span className="mb-1 block text-sm font-medium">Notes <span className="text-slate-400">(optional)</span></span>
          <textarea className="w-full rounded-lg border border-slate-300 px-3 py-2" rows={2} maxLength={2000}
            placeholder="For example: knee felt stiff on the last set" value={notes} onChange={(e) => setNotes(e.target.value)} />
        </label>
        {willStop && <p className="mt-4 rounded-lg bg-amber-50 p-3 text-sm text-amber-900 ring-1 ring-amber-200">
          Based on these answers, saving will pause your plan and ask you to contact a licensed physical therapist.
        </p>}
        {error && <p role="alert" className="mt-4 text-sm text-red-600">{error}</p>}
      </>}

      <div className="mt-8 flex items-center justify-between">
        {index > 0 ? <button type="button" onClick={() => setStep(STEPS[index - 1])} disabled={busy} className={quietButton}>Back</button> : <span />}
        {step === "review"
          ? <button type="button" onClick={() => void submit()} disabled={busy} className={primaryButton}>{busy ? "Saving…" : "Save session"}</button>
          : <button type="button" onClick={() => setStep(STEPS[index + 1])} disabled={!canContinue} className={primaryButton}>Continue</button>}
      </div>
    </section>
  );
}
