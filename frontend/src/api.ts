import type {
  Art24Context,
  Incident,
  IncidentStats,
  MaturityAssessment,
  MaturityQuestion,
  MetaBundle,
  OllamaStatus,
} from "./types";

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const resp = await fetch(url, {
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers ?? {}),
    },
    ...init,
  });
  if (!resp.ok) {
    let detail = `Erreur HTTP ${resp.status}`;
    try {
      const err = await resp.json();
      if (err?.detail) detail = String(err.detail);
    } catch {
      // ignore
    }
    throw new Error(detail);
  }
  return resp.json() as Promise<T>;
}

export const api = {
  getMeta: () => request<MetaBundle>("/api/meta"),
  getOllamaStatus: () => request<OllamaStatus>("/api/ollama/status"),
  listIncidents: () =>
    request<{ incidents: Incident[]; stats: IncidentStats }>("/api/incidents"),
  getIncident: (id: string) => request<Incident>(`/api/incidents/${id}`),
  createIncident: (payload: {
    title?: string;
    raw_alert: string;
    source_format: string;
    sector: string;
    operator_label: string;
    designated_officer: string;
    detected_at?: string;
    personal_data_suspected: boolean;
    transborder_suspected: boolean;
    art24_context: Art24Context;
  }) =>
    request<Incident>("/api/incidents", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  updateIncident: (id: string, payload: Record<string, unknown>) =>
    request<Incident>(`/api/incidents/${id}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
  updateConfinement: (
    id: string,
    actionId: string,
    payload: { done: boolean; note: string; actor: string }
  ) =>
    request<Incident>(`/api/incidents/${id}/confinement/${actionId}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
  addLog: (
    id: string,
    payload: { action_type: string; actor: string; message: string }
  ) =>
    request<Incident>(`/api/incidents/${id}/logs`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  summarizeIncident: (id: string, model?: string) =>
    request<{ incident: Incident; provider: string; ollama_available: boolean }>(
      `/api/incidents/${id}/summarize`,
      {
        method: "POST",
        body: JSON.stringify({ model: model ?? null }),
      }
    ),
  analyzeWithAi: (id: string) =>
    request<Incident>(`/api/incidents/${id}/ai-analysis`, { method: "POST" }),
  validateIncident: (
    id: string,
    payload: { validator_name: string; validator_role: string; attested: boolean }
  ) =>
    request<Incident>(`/api/incidents/${id}/validate`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  deleteIncident: (id: string) =>
    request<{ status: string }>(`/api/incidents/${id}`, { method: "DELETE" }),
  getMaturityQuestions: () =>
    request<{ title: string; questions: MaturityQuestion[] }>(
      "/api/maturity/questions"
    ),
  getLatestMaturity: () =>
    request<{ assessment: MaturityAssessment | null }>("/api/maturity/latest"),
  evaluateMaturity: (payload: {
    answers: Record<string, "oui" | "partiel" | "non">;
    assessor_name: string;
  }) =>
    request<MaturityAssessment>("/api/maturity/evaluate", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
};
