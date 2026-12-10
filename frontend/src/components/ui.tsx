import type { ReactNode } from "react";

/** Shared building blocks taken from the check-in flow so every patient screen looks and behaves the same. */

export const PAIN_WORDS = ["No pain", "Very mild", "Mild", "Mild", "Moderate", "Moderate", "Moderate", "Severe", "Severe", "Very severe", "Worst imaginable"];

export function painColor(p: number) {
  if (p <= 3) return "text-teal-700";
  if (p <= 6) return "text-amber-600";
  return "text-red-600";
}

export const primaryButton =
  "rounded-lg bg-teal-700 px-6 py-2.5 font-medium text-white hover:bg-teal-800 disabled:opacity-40";
export const secondaryButton =
  "rounded-lg border border-teal-700 px-4 py-2 font-medium text-teal-700 hover:bg-teal-50 disabled:opacity-40";
export const quietButton = "rounded-lg px-4 py-2 text-slate-600 hover:bg-slate-100 disabled:opacity-40";
export const cardClass = "rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-200 sm:p-6";

export function Card({ children, className = "", ...rest }: { children: ReactNode; className?: string } & React.HTMLAttributes<HTMLElement>) {
  return <section className={`${cardClass} ${className}`} {...rest}>{children}</section>;
}

export function PageHeader({ title, subtitle, eyebrow, children }: { title: string; subtitle?: ReactNode; eyebrow?: string; children?: ReactNode }) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-3">
      <div>
        {eyebrow && <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-teal-700">{eyebrow}</p>}
        <h1 className="text-2xl font-semibold">{title}</h1>
        {subtitle && <p className="mt-1 text-slate-500">{subtitle}</p>}
      </div>
      {children}
    </header>
  );
}

export function Choice({ selected, onClick, title, hint, radio = false }: {
  selected: boolean; onClick: () => void; title: string; hint?: string; radio?: boolean;
}) {
  return (
    <button type="button" aria-pressed={selected} onClick={onClick}
      className={`w-full rounded-xl border px-4 py-3 text-left transition-colors ${
        selected ? "border-teal-600 bg-teal-50 ring-2 ring-teal-600/20" : "border-slate-200 bg-white hover:border-slate-300"}`}>
      <span className="flex items-center gap-3">
        <span className={`flex h-5 w-5 shrink-0 items-center justify-center border text-xs ${radio ? "rounded-full" : "rounded"} ${
          selected ? "border-teal-700 bg-teal-700 text-white" : "border-slate-300"}`}>{selected && "✓"}</span>
        <span>
          <span className="block font-medium">{title}</span>
          {hint && <span className="block text-sm text-slate-500">{hint}</span>}
        </span>
      </span>
    </button>
  );
}

export function StepProgress({ label, index, total }: { label: string; index: number; total: number }) {
  return (
    <div>
      <div className="mb-2 flex justify-between text-xs font-medium text-slate-500">
        <span>{label}</span>
        <span>Step {index + 1} of {total}</span>
      </div>
      <div className="h-2 rounded-full bg-slate-200">
        <div className="h-2 rounded-full bg-teal-600 transition-all" style={{ width: `${((index + 1) / total) * 100}%` }} />
      </div>
    </div>
  );
}

export function PainScale({ value, onChange, label, size = "lg" }: {
  value: number; onChange: (v: number) => void; label: string; size?: "lg" | "md";
}) {
  return (
    <div>
      <div className="mb-4 text-center">
        <span className={`${size === "lg" ? "text-6xl" : "text-5xl"} font-bold ${painColor(value)}`}>{value}</span>
        <span className="text-2xl text-slate-400"> / 10</span>
        <p className={`mt-1 font-medium ${painColor(value)}`}>{PAIN_WORDS[value]}</p>
      </div>
      <input type="range" min={0} max={10} value={value} aria-label={label}
        onChange={(e) => onChange(+e.target.value)} className="w-full accent-teal-700" />
      <div className="mt-1 flex justify-between text-xs text-slate-500"><span>No pain</span><span>Worst imaginable</span></div>
    </div>
  );
}

export function Notice({ tone, children }: { tone: "error" | "success" | "warning"; children: ReactNode }) {
  const styles = {
    error: "bg-red-50 text-red-800 ring-red-200",
    success: "bg-emerald-50 text-emerald-800 ring-emerald-200",
    warning: "bg-amber-50 text-amber-900 ring-amber-200",
  }[tone];
  return <p role={tone === "error" ? "alert" : "status"} className={`rounded-xl p-4 text-sm ring-1 ${styles}`}>{children}</p>;
}
