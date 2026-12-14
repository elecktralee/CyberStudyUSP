import { studyApi } from "./api";
import { getOwnedDraft, getParticipantId, storage, STORAGE_KEYS } from "./storage";

export type PendingSyncItem =
  | { participantId: string; type: "sociodemographic"; payload: Record<string, unknown>; savedAt: string }
  | { participantId: string; type: "css33"; payload: Record<string, number>; savedAt: string }
  | { participantId: string; type: "gad7"; payload: Record<string, number>; savedAt: string }
  | { participantId: string; type: "gse"; payload: Record<string, number>; savedAt: string }
  | {
      participantId: string;
      type: "igt";
      payload: { trials: unknown[]; finalBalance: number };
      savedAt: string;
    }
  | { participantId: string; type: "complete"; savedAt: string };

const STEP_ORDER: Record<PendingSyncItem["type"], number> = {
  sociodemographic: 1,
  css33: 2,
  gad7: 3,
  gse: 4,
  igt: 5,
  complete: 6,
};

export function isNetworkError(err: unknown): boolean {
  if (typeof navigator !== "undefined" && navigator.onLine === false) {
    return true;
  }
  if (err instanceof TypeError) return true;
  const msg = err instanceof Error ? err.message.toLowerCase() : String(err).toLowerCase();
  return (
    msg.includes("failed to fetch") ||
    msg.includes("network") ||
    msg.includes("load failed") ||
    msg.includes("offline") ||
    msg.includes("timeout")
  );
}

export function getPendingSync(onlyParticipantId?: string | null): PendingSyncItem[] {
  const raw = storage.get<PendingSyncItem[]>(STORAGE_KEYS.PENDING_SYNC);
  if (!Array.isArray(raw)) return [];
  const pid = onlyParticipantId ?? getParticipantId();
  if (!pid) return raw;
  return raw.filter((entry) => !entry.participantId || entry.participantId === pid);
}

export function hasPendingSync(onlyParticipantId?: string | null): boolean {
  return getPendingSync(onlyParticipantId).length > 0;
}

export function enqueuePendingSync(item: PendingSyncItem): void {
  const all = storage.get<PendingSyncItem[]>(STORAGE_KEYS.PENDING_SYNC);
  const existing = Array.isArray(all)
    ? all.filter((entry) => !(entry.participantId === item.participantId && entry.type === item.type))
    : [];
  const next = [...existing, item].sort((a, b) => STEP_ORDER[a.type] - STEP_ORDER[b.type]);
  storage.set(STORAGE_KEYS.PENDING_SYNC, next);
}

export function clearPendingSyncType(type: PendingSyncItem["type"], participantId?: string | null): void {
  const raw = storage.get<PendingSyncItem[]>(STORAGE_KEYS.PENDING_SYNC);
  if (!Array.isArray(raw)) return;
  const pid = participantId ?? getParticipantId();
  const remaining = raw.filter(
    (entry) => !(entry.type === type && (!pid || !entry.participantId || entry.participantId === pid))
  );
  if (remaining.length === 0) {
    storage.remove(STORAGE_KEYS.PENDING_SYNC);
  } else {
    storage.set(STORAGE_KEYS.PENDING_SYNC, remaining);
  }
}

export async function flushPendingSync(
  participantId: string
): Promise<{ synced: number; remaining: number; lastError?: string }> {
  const items = getPendingSync(participantId).sort((a, b) => STEP_ORDER[a.type] - STEP_ORDER[b.type]);
  let synced = 0;

  for (let i = 0; i < items.length; i += 1) {
    const item = items[i];
    try {
      if (item.type === "sociodemographic") {
        await studyApi.saveSociodemographic(participantId, item.payload);
      } else if (item.type === "css33") {
        await studyApi.saveCSS33(participantId, item.payload);
      } else if (item.type === "gad7") {
        const res = await studyApi.saveGAD7(participantId, item.payload);
        storage.set(STORAGE_KEYS.GAD7_SUPPORT, Boolean(res.needs_support));
      } else if (item.type === "gse") {
        await studyApi.saveGSE(participantId, item.payload);
      } else if (item.type === "igt") {
        await studyApi.saveIGT(participantId, item.payload.trials, item.payload.finalBalance);
      } else if (item.type === "complete") {
        const res = await studyApi.complete(participantId);
        storage.set(STORAGE_KEYS.GAD7_SUPPORT, Boolean(res.needsSupport));
      }
      clearPendingSyncType(item.type, participantId);
      synced += 1;
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Erro ao sincronizar etapa pendente";
      return { synced, remaining: getPendingSync(participantId).length, lastError: msg };
    }
  }

  return { synced, remaining: 0 };
}

export function buildAnonymousBackupJson(personalCode?: string | null): string {
  const pid = getParticipantId();
  const payload = {
    schema: "cybercondria_local_backup_v1",
    exported_at: new Date().toISOString(),
    participant_id: pid,
    personal_code: personalCode ?? storage.get<string>(STORAGE_KEYS.PERSONAL_CODE),
    igt_group: storage.get<number>(STORAGE_KEYS.IGT_GROUP),
    sociodemographic: getOwnedDraft<Record<string, unknown>>(STORAGE_KEYS.SOCIO, pid),
    css33: getOwnedDraft<Record<string, number>>(STORAGE_KEYS.CSS33, pid),
    gad7: getOwnedDraft<Record<string, number>>(STORAGE_KEYS.GAD7, pid),
    gse: getOwnedDraft<Record<string, number>>(STORAGE_KEYS.GSE, pid),
    igt_trials: getOwnedDraft<unknown[]>(STORAGE_KEYS.IGT_TRIALS, pid),
    igt_balance: getOwnedDraft<number>(STORAGE_KEYS.IGT_BALANCE, pid),
    pending_sync: getPendingSync(pid),
  };
  return JSON.stringify(payload, null, 2);
}
