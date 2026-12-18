// Utilitários de armazenamento local isolados por participante

export const storage = {
  get: <T>(key: string): T | null => {
    try {
      const v = localStorage.getItem(key);
      return v ? (JSON.parse(v) as T) : null;
    } catch (err) {
      console.warn(`Falha ao ler armazenamento local (${key}):`, err);
      return null;
    }
  },

  set: (key: string, value: unknown): boolean => {
    try {
      localStorage.setItem(key, JSON.stringify(value));
      return true;
    } catch (err) {
      console.warn(`Falha ao gravar no armazenamento local (${key}):`, err);
      return false;
    }
  },

  remove: (key: string): boolean => {
    try {
      localStorage.removeItem(key);
      return true;
    } catch (err) {
      console.warn(`Falha ao remover do armazenamento local (${key}):`, err);
      return false;
    }
  },
};

export const STORAGE_KEYS = {
  PARTICIPANT_ID: "cs_participant_id",
  IGT_GROUP: "cs_igt_group",
  SESSION_START: "cs_session_start",
  SOCIO: "cs_sociodemographic",
  CSS33: "cs_css33",
  GAD7: "cs_gad7",
  GAD7_SUPPORT: "cs_gad7_needs_support",
  GSE: "cs_gse",
  IGT_TRIALS: "cs_igt_trials",
  IGT_DECK_INDEXES: "cs_igt_deck_indexes",
  IGT_BALANCE: "cs_igt_balance",
  ADMIN_TOKEN: "cs_admin_token",
  COMPLETED_STEPS: "cs_completed_steps",
  AGE_GROUP: "cs_age_group",
  PERSONAL_CODE: "cs_personal_code",
  PENDING_SYNC: "cs_pending_sync",
  THEME: "cs_theme",
  TRAFFIC_SOURCE: "cs_traffic_src",
  LAST_ACTIVITY_AT: "cs_last_activity_at",
  SESSION_COMPLETED: "cs_session_completed",
};

export const SESSION_IDLE_TIMEOUT_MS = 20 * 60 * 1000;

export function touchLastActivity() {
  storage.set(STORAGE_KEYS.LAST_ACTIVITY_AT, Date.now());
}

export function isSessionTimedOut(maxIdleMs = SESSION_IDLE_TIMEOUT_MS): boolean {
  const last = storage.get<number>(STORAGE_KEYS.LAST_ACTIVITY_AT);
  if (!last) return false;
  return Date.now() - last > maxIdleMs;
}

export function restoreSessionFromServerState(
  id: string,
  state: {
    igtGroup?: number;
    sessionStart?: string;
    needsSupport?: boolean;
    steps: { consent: boolean; socio: boolean; css33: boolean; gad7: boolean; gse: boolean; igt: boolean; completed: boolean };
    data?: {
      socio: Record<string, any> | null;
      css33: Record<string, number> | null;
      gad7: Record<string, number> | null;
      gse: Record<string, number> | null;
      igtSummary?: Record<string, any> | null;
      igtTrials: any[] | null;
      igtPools?: Record<string, number[]> | null;
      igtBalance?: number | null;
    };
  }
) {
  storage.set(STORAGE_KEYS.PARTICIPANT_ID, id);
  if (state.igtGroup !== undefined) storage.set(STORAGE_KEYS.IGT_GROUP, state.igtGroup);
  if (state.sessionStart) storage.set(STORAGE_KEYS.SESSION_START, state.sessionStart);
  storage.set(STORAGE_KEYS.GAD7_SUPPORT, Boolean(state.needsSupport));
  storage.set(STORAGE_KEYS.SESSION_COMPLETED, Boolean(state.steps.completed));

  const done: string[] = [];
  if (state.steps.consent) done.push("tcle");
  if (state.steps.socio) done.push("socio");
  if (state.steps.css33) done.push("css33");
  if (state.steps.gad7) done.push("gad7");
  if (state.steps.gse) done.push("gse");
  if (state.steps.igt) done.push("igt");
  storage.set(STORAGE_KEYS.COMPLETED_STEPS, done);

  const s = state.data?.socio;
  if (s) {
    setOwnedDraft(STORAGE_KEYS.SOCIO, id, {
      age: String(s.age ?? ""),
      gender: s.gender ?? "",
      raceColor: s.race_color ?? "",
      religion: s.religion ?? "",
      education: s.education ?? "",
      occupation: s.occupation ?? "",
      maritalStatus: s.marital_status ?? "",
      monthlyIncome: s.monthly_income ?? "",
      internetHours: s.internet_hours ?? "",
      chronicCondition: s.chronic_condition ?? "",
      psychiatricDiagnosis: s.psychiatric_diagnosis ?? "",
      medications: s.medications ?? "",
      healthSearchFrequency: s.health_search_frequency ?? "",
      healthSources: s.health_sources ?? "",
      healthcareAccess: s.healthcare_access ?? "",
      stateUF: s.state_uf ?? "",
    });
  }
  if (state.data?.css33) setOwnedDraft(STORAGE_KEYS.CSS33, id, state.data.css33);
  if (state.data?.gad7) setOwnedDraft(STORAGE_KEYS.GAD7, id, state.data.gad7);
  if (state.data?.gse) setOwnedDraft(STORAGE_KEYS.GSE, id, state.data.gse);
  if (state.data?.igtTrials && state.data.igtTrials.length > 0) {
    setOwnedDraft(STORAGE_KEYS.IGT_TRIALS, id, state.data.igtTrials);
    const last = state.data.igtTrials[state.data.igtTrials.length - 1];
    const balance = typeof state.data.igtBalance === "number" ? state.data.igtBalance : last?.running_total;
    if (typeof balance === "number") {
      setOwnedDraft(STORAGE_KEYS.IGT_BALANCE, id, balance);
    }
    if (state.data.igtPools) {
      setOwnedDraft(STORAGE_KEYS.IGT_DECK_INDEXES, id, state.data.igtPools);
    }
  }
  touchLastActivity();
}

export function sanitizeTrafficSource(raw: unknown): string | null {
  const cleaned = String(raw ?? "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, "")
    .slice(0, 40);
  return cleaned || null;
}

export function captureTrafficSourceFromUrl(): string | null {
  if (typeof window === "undefined") return null;
  try {
    const params = new URLSearchParams(window.location.search);
    const fromUrl = sanitizeTrafficSource(params.get("src"));
    if (fromUrl) {
      storage.set(STORAGE_KEYS.TRAFFIC_SOURCE, fromUrl);
      return fromUrl;
    }
  } catch {
    // ignora falha de URLSearchParams
  }
  return getTrafficSource();
}

export function getTrafficSource(): string | null {
  return sanitizeTrafficSource(storage.get<string>(STORAGE_KEYS.TRAFFIC_SOURCE));
}

interface ScopedEnvelope<T> {
  ownerId: string;
  data: T;
}

/**
 * Grava rascunho vinculado ao participantId atual, impedindo que outra pessoa
 * usando o mesmo celular herde respostas ou código de uma sessão diferente.
 */
export function setOwnedDraft<T>(key: string, participantId: string | null, data: T): boolean {
  if (!participantId) return false;
  const envelope: ScopedEnvelope<T> = { ownerId: participantId, data };
  return storage.set(key, envelope);
}

/**
 * Lê o rascunho somente se pertencer ao participantId informado.
 * Caso encontre envelope de outro participante ou formato antigo sem dono quando já há ID novo, ignora.
 */
export function getOwnedDraft<T>(key: string, participantId: string | null): T | null {
  if (!participantId) return null;
  const raw = storage.get<ScopedEnvelope<T> | T>(key);
  if (raw === null || raw === undefined) return null;

  if (typeof raw === "object" && raw !== null && "ownerId" in raw && "data" in raw) {
    const env = raw as ScopedEnvelope<T>;
    return env.ownerId === participantId ? env.data : null;
  }
  return null;
}

export function getParticipantId(): string | null {
  return storage.get<string>(STORAGE_KEYS.PARTICIPANT_ID);
}

export function requireParticipant(): string {
  const id = getParticipantId();
  if (!id) {
    window.location.href = "/";
    throw new Error("Sessão não encontrada");
  }
  return id;
}

export function markStepComplete(step: string) {
  const steps = storage.get<string[]>(STORAGE_KEYS.COMPLETED_STEPS) || [];
  if (!steps.includes(step)) {
    storage.set(STORAGE_KEYS.COMPLETED_STEPS, [...steps, step]);
  }
}

export function isStepComplete(step: string): boolean {
  const steps = storage.get<string[]>(STORAGE_KEYS.COMPLETED_STEPS) || [];
  return steps.includes(step);
}

/**
 * Retorna a rota da próxima etapa pendente para uma sessão ativa neste aparelho.
 */
export function getNextPendingRoute(): string | null {
  const id = getParticipantId();
  if (!id) return null;
  const completed = storage.get<string[]>(STORAGE_KEYS.COMPLETED_STEPS) || [];
  if (!completed.includes("tcle")) return "/tcle";
  if (!completed.includes("socio")) return "/sociodemografico";
  if (!completed.includes("css33")) return "/css33";
  if (!completed.includes("gad7")) return "/gad7";
  if (!completed.includes("gse")) return "/gse";
  if (!completed.includes("igt")) return "/igt";
  return null;
}

/**
 * Limpa rascunhos e dados da sessão atual.
 * Ao iniciar novo participante (preservePendingQueue = true), preserva apenas
 * fila offline de sessões anteriores já vinculadas ao participantId original.
 */
export function clearStudyData(preservePendingQueue = false) {
  Object.values(STORAGE_KEYS).forEach((k) => {
    if (k === STORAGE_KEYS.ADMIN_TOKEN || k === STORAGE_KEYS.THEME || k === STORAGE_KEYS.TRAFFIC_SOURCE) return;
    if (preservePendingQueue && k === STORAGE_KEYS.PENDING_SYNC) return;
    storage.remove(k);
  });
}
