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
};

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
    if (k === STORAGE_KEYS.ADMIN_TOKEN || k === STORAGE_KEYS.THEME) return;
    if (preservePendingQueue && k === STORAGE_KEYS.PENDING_SYNC) return;
    storage.remove(k);
  });
}
