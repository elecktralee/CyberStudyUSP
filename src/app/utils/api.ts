import { projectId, publicAnonKey } from "/utils/supabase/info";
import { storage, STORAGE_KEYS } from "./storage";

const BASE = `https://${projectId}.supabase.co/functions/v1/make-server-ba772e44`;

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${publicAnonKey}`,
      ...(path.startsWith("/admin/") && storage.get<string>(STORAGE_KEYS.ADMIN_TOKEN)
        ? { "x-admin-token": storage.get<string>(STORAGE_KEYS.ADMIN_TOKEN) as string }
        : {}),
      ...(options.headers || {}),
    },
  });
  const data = await res.json();
  if (!res.ok) {
    const err = new Error(data.error || `HTTP ${res.status}`) as Error & { status?: number };
    err.status = res.status;
    throw err;
  }
  return data as T;
}

// ─── Study API ───────────────────────────────────────────────────────────────

export const studyApi = {
  init: (src?: string | null) =>
    request<{ success: boolean; participantId: string; igtGroup: number; sessionStart: string }>(
      "/study/init",
      {
        method: "POST",
        ...(src ? { body: JSON.stringify({ src }) } : {}),
      }
    ),

  consent: (id: string, consentType: "adulto" = "adulto") =>
    request<{ success: boolean }>(`/study/consent/${id}`, {
      method: "POST",
      body: JSON.stringify({ consent_type: consentType }),
    }),

  saveSociodemographic: (id: string, data: Record<string, any>) =>
    request<{ success: boolean }>(`/study/sociodemographic/${id}`, {
      method: "POST",
      body: JSON.stringify(data),
    }),

  saveCSS33: (id: string, responses: Record<string, number>) =>
    request<{ success: boolean; total_score: number }>(`/study/css33/${id}`, {
      method: "POST",
      body: JSON.stringify({ responses }),
    }),

  saveGSE: (id: string, responses: Record<string, number>) =>
    request<{ success: boolean; total_score: number }>(`/study/gse/${id}`, {
      method: "POST",
      body: JSON.stringify({ responses }),
    }),

  saveGAD7: (id: string, responses: Record<string, number>) =>
    request<{ success: boolean; total_score: number; needs_support: boolean }>(`/study/gad7/${id}`, {
      method: "POST",
      body: JSON.stringify({ responses }),
    }),

  // Código pessoal único (ex.: MAR0703-48). O servidor gera o sufixo e guarda só o hash.
  setCode: (id: string, code: string) =>
    request<{ success: boolean; code: string }>(`/study/code/${id}`, {
      method: "POST",
      body: JSON.stringify({ code }),
    }),

  resume: (code: string) =>
    request<{
      success: boolean;
      participantId: string;
      igtGroup: number;
      sessionStart: string;
      needsSupport: boolean;
      steps: { consent: boolean; socio: boolean; css33: boolean; gad7: boolean; gse: boolean; igt: boolean; completed: boolean };
    }>("/study/resume", {
      method: "POST",
      body: JSON.stringify({ code }),
    }),

  getState: (id: string) =>
    request<{
      success: boolean;
      participantId: string;
      igtGroup: number;
      sessionStart: string;
      status: string;
      personalCodeSet: boolean;
      needsSupport: boolean;
      steps: { consent: boolean; socio: boolean; css33: boolean; gad7: boolean; gse: boolean; igt: boolean; completed: boolean };
      data: {
        socio: Record<string, any> | null;
        css33: Record<string, number> | null;
        gad7: Record<string, number> | null;
        gse: Record<string, number> | null;
        igtSummary: Record<string, any> | null;
        igtTrials: any[] | null;
        igtPools: Record<string, number[]> | null;
        igtBalance: number | null;
      };
    }>(`/study/state/${id}`),

  saveIGT: (id: string, trials: any[], finalBalance: number) =>
    request<{ success: boolean }>(`/study/igt/${id}`, {
      method: "POST",
      body: JSON.stringify({ trials, finalBalance }),
    }),

  // Progresso parcial (1..99). Grava no kv com session_status="partial", fora da análise principal.
  saveIGTProgress: (id: string, trials: any[], pools?: unknown, balance?: number) =>
    request<{ success: boolean; saved: number; igt_trials_saved: number }>(`/study/igt-progress/${id}`, {
      method: "POST",
      body: JSON.stringify({ trials, pools, balance }),
    }),

  // Envio final ao fechar/esconder a aba (keepalive preserva o header de Authorization, diferente de sendBeacon).
  flushIGTProgress: (id: string, trials: any[], pools?: unknown, balance?: number) => {
    try {
      const body = JSON.stringify({ trials, pools, balance });
      fetch(`${BASE}/study/igt-progress/${id}`, {
        method: "POST",
        // O navegador recusa keepalive acima de 64 KB; nesse caso envia como requisição comum.
        keepalive: new TextEncoder().encode(body).length < 60000,
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${publicAnonKey}`,
        },
        body,
      }).catch(() => {});
    } catch {
      /* ignore */
    }
  },

  complete: (id: string) =>
    request<{ success: boolean; durationMinutes: number; needsSupport: boolean }>(`/study/complete/${id}`, {
      method: "POST",
    }),

  recordShare: (id: string, shareType: "link" | "image" | "image_download" | "link_fallback") =>
    request<{ success: boolean }>(`/study/share/${id}`, {
      method: "POST",
      body: JSON.stringify({ share_type: shareType }),
    }),
};

// ─── Admin API ───────────────────────────────────────────────────────────────

export const adminApi = {
  login: (username: string, password: string) =>
    request<{ success: boolean; token: string }>("/admin/login", {
      method: "POST",
      body: JSON.stringify({ username, password }),
    }),

  metrics: () =>
    request<any>("/admin/metrics"),

  participants: () =>
    request<any[]>("/admin/participants"),

  sociodemographic: () =>
    request<any[]>("/admin/sociodemographic"),

  css33: () =>
    request<any[]>("/admin/css33"),

  gse: () =>
    request<any[]>("/admin/gse"),

  igtSummary: () =>
    request<any[]>("/admin/igt-summary"),

  igtTrials: (participantId?: string) =>
    request<any[]>(`/admin/igt-trials${participantId ? `?participant=${participantId}` : ""}`),

  analytics: () =>
    request<any>("/admin/analytics"),

  // ── DELETE participant (uso exclusivo para limpeza de testes em fase piloto) ──
  deleteParticipant: (participantId: string) =>
    request<{ success: boolean }>(`/admin/participants/${participantId}`, {
      method: "DELETE",
    }),
};
