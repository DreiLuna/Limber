import type { Assessment, AssessmentCreate, Exercise, Notification, Plan, Progress, SessionCreate, SessionLog } from "./types";

const TOKEN_KEY = "limber_token";
export const PET_REFRESH_EVENT = "limber:pet-refresh";

export const auth = {
  get token() {
    try { return localStorage.getItem(TOKEN_KEY); } catch { return null; }
  },
  set(token: string | null) {
    try { token ? localStorage.setItem(TOKEN_KEY, token) : localStorage.removeItem(TOKEN_KEY); } catch { /* ignore */ }
  },
};

export class ApiError extends Error {
  constructor(public status: number, public detail: unknown) {
    super(errorMessage(status, detail));
  }
}

function errorMessage(status: number, detail: unknown): string {
  if (typeof detail === "string") return detail;
  if (Array.isArray(detail)) return detail.map((d: { msg?: string }) => d.msg).filter(Boolean).join(". ") || `HTTP ${status}`;
  return (detail as { message?: string })?.message ?? `HTTP ${status}`;
}

export async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  if (auth.token) headers.set("Authorization", `Bearer ${auth.token}`);
  if (init.body && !(init.body instanceof URLSearchParams)) headers.set("Content-Type", "application/json");
  const res = await fetch(`/api${path}`, { ...init, headers });
  const body = res.status === 204 ? null : await res.json().catch(() => null);
  if (!res.ok) throw new ApiError(res.status, body?.detail ?? body);
  return body as T;
}

export const api = {
  measurements: () => request<import("./types").SavedMeasurement[]>("/measurements"),
  register: (email: string, password: string, display_name = "") =>
    request<{ access_token: string }>("/auth/register", {
      method: "POST", body: JSON.stringify({ email, password, display_name }),
    }),
  login: (email: string, password: string) =>
    request<{ access_token: string }>("/auth/login", {
      method: "POST",
      body: new URLSearchParams({ username: email, password }),
    }),
  createAssessment: (a: AssessmentCreate) =>
    request<Assessment>("/assessments", { method: "POST", body: JSON.stringify(a) }),
  cameraBaselineOptions: (a: AssessmentCreate) =>
    request<string[]>("/assessments/camera-baseline", { method: "POST", body: JSON.stringify(a) }),
  latestAssessment: () => request<Assessment>("/assessments/latest"),
  createPlan: () => request<Plan>("/plans", { method: "POST" }),
  currentPlan: () => request<Plan>("/plans/current"),
  exercises: () => request<Exercise[]>("/exercises"),
  exercise: (id: string) => request<Exercise>(`/exercises/${encodeURIComponent(id)}`),
  progress: () => request<Progress>("/progress"),
  reevaluate: () => request<{ plan_id: number; action: string; reasons: string[]; explanations?: string[] }>(
    "/reevaluations", { method: "POST" },
  ),
  sessions: () => request<SessionLog[]>("/sessions"),
  logSession: (session: SessionCreate) =>
    request<SessionLog>("/sessions", { method: "POST", body: JSON.stringify(session) }).then((log) => {
      window.dispatchEvent(new Event(PET_REFRESH_EVENT)); // the Tomigotchi widget re-reads its state
      return log;
    }),
  me: () => request<{ id: number; email: string; display_name: string; role: string }>("/users/me"),
  notifications: () => request<Notification[]>("/notifications"),
  markNotificationRead: (id: number) =>
    request<Notification>(`/notifications/${id}/read`, { method: "POST" }),
  pet: () => request<import("./types").Pet>("/pet"),
  updatePet: (changes: { name?: string; species?: import("./types").PetSpecies }) =>
    request<import("./types").Pet>("/pet", { method: "PATCH", body: JSON.stringify(changes) }),
};
