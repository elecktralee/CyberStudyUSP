// Utilitários de armazenamento local para continuidade da sessão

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
};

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

export function clearStudyData() {
  Object.values(STORAGE_KEYS).forEach((k) => {
    if (k !== STORAGE_KEYS.ADMIN_TOKEN && k !== STORAGE_KEYS.THEME) {
      storage.remove(k);
    }
  });
}
