import { useEffect, useState } from "react";
import { useLocation } from "react-router-dom";
import { api, PET_REFRESH_EVENT } from "../api";
import type { Pet, PetMood, PetSpecies, PetStage } from "../types";

const OPEN_KEY = "limber_pet_open";
const HIDDEN_ON = ["/camera", "/intake"]; // keep the full-screen flows clear

const SPECIES: { id: PetSpecies; label: string }[] = [
  { id: "sprout", label: "Sprout" }, { id: "pup", label: "Pup" }, { id: "blob", label: "Blob" },
];

const COLORS: Record<PetSpecies, { body: string; accent: string }> = {
  sprout: { body: "#5eead4", accent: "#0f766e" },
  pup: { body: "#fcd34d", accent: "#b45309" },
  blob: { body: "#c4b5fd", accent: "#6d28d9" },
};

const MOOD_LABEL: Record<PetMood, string> = {
  curious: "Curious", thriving: "Thriving", happy: "Happy", okay: "Okay", sleepy: "Sleepy", lonely: "Lonely",
};

const STAGE_SCALE: Record<PetStage, number> = { egg: 1, baby: 0.75, teen: 0.88, adult: 1 };

function Face({ mood }: { mood: PetMood }) {
  const eyes = mood === "sleepy"
    ? <><path d="M38 52h8M54 52h8" stroke="#1e293b" strokeWidth="3" strokeLinecap="round" /></>
    : <><circle cx="42" cy="52" r="3.5" fill="#1e293b" /><circle cx="58" cy="52" r="3.5" fill="#1e293b" /></>;
  const mouth = {
    thriving: "M40 62q10 12 20 0", happy: "M42 62q8 8 16 0", curious: "M46 64h8",
    okay: "M44 64h12", sleepy: "M46 65q4 -3 8 0", lonely: "M42 67q8 -7 16 0",
  }[mood];
  return <>
    {eyes}
    <path d={mouth} stroke="#1e293b" strokeWidth="3" fill="none" strokeLinecap="round" />
    {(mood === "thriving" || mood === "happy") && <>
      <circle cx="34" cy="60" r="4" fill="#fb7185" opacity=".5" /><circle cx="66" cy="60" r="4" fill="#fb7185" opacity=".5" />
    </>}
    {mood === "lonely" && <path d="M62 56q2 5 0 7" stroke="#38bdf8" strokeWidth="2.5" fill="none" strokeLinecap="round" />}
  </>;
}

export function PetSprite({ pet, size = 64 }: { pet: Pick<Pet, "species" | "stage" | "mood">; size?: number }) {
  const { body, accent } = COLORS[pet.species];
  const bounce = pet.mood === "thriving" || pet.mood === "happy";
  if (pet.stage === "egg") {
    return <svg viewBox="0 0 100 100" width={size} height={size} aria-hidden="true" className="motion-safe:animate-pulse">
      <ellipse cx="50" cy="56" rx="26" ry="32" fill="#f8fafc" stroke={accent} strokeWidth="3" />
      <path d="M30 56l8 -6 8 6 8 -6 8 6 8 -6" stroke={accent} strokeWidth="3" fill="none" strokeLinejoin="round" />
      <circle cx="42" cy="40" r="3" fill={body} /><circle cx="58" cy="72" r="4" fill={body} />
    </svg>;
  }
  const s = STAGE_SCALE[pet.stage];
  return <svg viewBox="0 0 100 100" width={size} height={size} aria-hidden="true"
    className={bounce ? "motion-safe:animate-bounce" : ""} style={bounce ? { animationDuration: "2s" } : undefined}>
    <g transform={`translate(50 58) scale(${s}) translate(-50 -58)`}>
      {pet.species === "sprout" && <>
        <path d="M50 22q-4 -10 -14 -12q2 12 14 12zM50 22q4 -10 14 -12q-2 12 -14 12z" fill="#22c55e" />
        <path d="M50 22v8" stroke="#15803d" strokeWidth="3" />
        <rect x="24" y="30" width="52" height="54" rx="24" fill={body} stroke={accent} strokeWidth="3" />
      </>}
      {pet.species === "pup" && <>
        <ellipse cx="27" cy="44" rx="9" ry="16" fill={accent} transform="rotate(-20 27 44)" />
        <ellipse cx="73" cy="44" rx="9" ry="16" fill={accent} transform="rotate(20 73 44)" />
        <circle cx="50" cy="56" r="28" fill={body} stroke={accent} strokeWidth="3" />
        <ellipse cx="50" cy="60" rx="4" ry="3" fill="#1e293b" />
      </>}
      {pet.species === "blob" && <>
        <path d="M22 80q-4 -46 28 -50q32 4 28 50q-6 6 -12 0q-6 6 -12 0q-6 6 -12 0q-6 6 -12 0q-6 6 -8 0z"
          fill={body} stroke={accent} strokeWidth="3" strokeLinejoin="round" />
      </>}
      <Face mood={pet.mood} />
      {pet.stage === "adult" && <path d="M38 24l4 -8 8 6 8 -6 4 8z" fill="#facc15" stroke="#a16207" strokeWidth="2" />}
    </g>
  </svg>;
}

export default function TomigotchiWidget() {
  const location = useLocation();
  const [pet, setPet] = useState<Pet | null>(null);
  const [open, setOpen] = useState(() => {
    try { return localStorage.getItem(OPEN_KEY) === "1"; } catch { return false; }
  });
  const [editing, setEditing] = useState(false);
  const [draftName, setDraftName] = useState("");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    const load = () => api.pet().then((p) => { if (alive) setPet(p); }).catch(() => { /* widget is optional */ });
    load();
    window.addEventListener(PET_REFRESH_EVENT, load);
    return () => { alive = false; window.removeEventListener(PET_REFRESH_EVENT, load); };
  }, [location.pathname]);

  function toggle() {
    setOpen((o) => {
      try { localStorage.setItem(OPEN_KEY, o ? "0" : "1"); } catch { /* ignore */ }
      return !o;
    });
  }

  async function save(changes: { name?: string; species?: PetSpecies }) {
    try {
      setError(null);
      setPet(await api.updatePet(changes));
      setEditing(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save");
    }
  }

  if (!pet || HIDDEN_ON.some((p) => location.pathname.startsWith(p))) return null;

  const progress = Math.round((pet.xp_into_level / pet.xp_per_level) * 100);

  return <div className="fixed bottom-4 right-4 z-40 flex flex-col items-end gap-2">
    {open && <section aria-label="Your Tomigotchi" className="w-72 max-w-[calc(100vw-2rem)] rounded-2xl border border-slate-200 bg-white p-4 shadow-xl">
      <div className="flex items-start gap-3">
        <PetSprite pet={pet} size={72} />
        <div className="min-w-0 flex-1">
          {editing ? <form onSubmit={(e) => { e.preventDefault(); void save({ name: draftName }); }} className="flex gap-1">
            <input aria-label="Pet name" autoFocus value={draftName} maxLength={40} onChange={(e) => setDraftName(e.target.value)}
              className="w-full min-w-0 rounded border border-slate-300 px-2 py-1 text-sm" />
            <button className="rounded bg-teal-700 px-2 text-sm text-white" disabled={!draftName.trim()}>Save</button>
          </form>
            : <button onClick={() => { setDraftName(pet.name); setEditing(true); }} title="Rename"
              className="truncate text-left font-semibold hover:underline">{pet.name}</button>}
          <p className="text-xs text-slate-500">Level {pet.level} · {pet.stage} · {MOOD_LABEL[pet.mood]}</p>
          <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-100" role="progressbar" aria-label="XP to next level"
            aria-valuenow={pet.xp_into_level} aria-valuemin={0} aria-valuemax={pet.xp_per_level}>
            <div className="h-full rounded-full bg-teal-600 transition-all" style={{ width: `${progress}%` }} />
          </div>
          <p className="mt-1 text-xs text-slate-500">{pet.xp_into_level}/{pet.xp_per_level} XP · {pet.streak_days}-day streak</p>
        </div>
      </div>
      <p className="mt-3 text-sm text-slate-700">{pet.message}</p>
      <div className="mt-3 flex gap-1" role="radiogroup" aria-label="Species">
        {SPECIES.map((s) => <button key={s.id} role="radio" aria-checked={pet.species === s.id}
          onClick={() => pet.species !== s.id && void save({ species: s.id })}
          className={`flex-1 rounded-lg border px-2 py-1 text-xs ${pet.species === s.id ? "border-teal-600 bg-teal-50 font-medium text-teal-800" : "border-slate-200 text-slate-600 hover:bg-slate-50"}`}>
          {s.label}
        </button>)}
      </div>
      <p className="mt-2 text-[11px] text-slate-400">Earns XP once per day you complete a session, so stick to your plan.</p>
      {error && <p role="alert" className="mt-1 text-xs text-red-700">{error}</p>}
    </section>}
    <button onClick={toggle} aria-expanded={open} aria-label={open ? "Hide your Tomigotchi" : `Show your Tomigotchi, ${pet.name}`}
      className="relative rounded-full border border-slate-200 bg-white p-1 shadow-lg hover:shadow-xl">
      <PetSprite pet={pet} size={52} />
      {pet.streak_days > 0 && <span className="absolute -right-1 -top-1 rounded-full bg-orange-500 px-1.5 text-xs font-semibold leading-5 text-white">{pet.streak_days}🔥</span>}
    </button>
  </div>;
}
