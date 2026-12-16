import React, { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router";
import { STATUS_CEP, PESQUISADORA } from "../config/study";
import { studyApi } from "../utils/api";
import {
  clearStudyData,
  getNextPendingRoute,
  getOwnedDraft,
  getParticipantId,
  getTrafficSource,
  isSessionTimedOut,
  restoreSessionFromServerState,
  STORAGE_KEYS,
  storage,
  touchLastActivity,
} from "../utils/storage";
import { ThemeToggleButton } from "../utils/theme";

export function PhoneScrollIcon({ size = 20 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M13.5 10.5V4.5a2 2 0 0 0-2-2h-7a2 2 0 0 0-2 2v15a2 2 0 0 0 2 2h7a2 2 0 0 0 2-2v-5.2" />
      <path d="M8 7v10" />
      <path d="M6.4 8.6L8 7l1.6 1.6" />
      <path d="M6.4 15.4L8 17l1.6-1.6" />
      <path strokeWidth="1.3" d="M13.5 7.5l8 2.5" />
      <path strokeWidth="1.3" d="M16 10.8c-2.5-.5-6-.5-6 1.4 0 1.6 2.5 1.8 4.5 2.3 1 2 2.5 3 4.5 3" />
      <path strokeWidth="1.3" d="M13.5 18.5l6 3" />
    </svg>
  );
}

export interface StudyStep {
  key: string;
  label: string;
}

// Ordem oficial das etapas do estudo
export const STUDY_STEPS: StudyStep[] = [
  { key: "tcle", label: "Consentimento" },
  { key: "socio", label: "Dados Sociodemográficos" },
  { key: "css33", label: "CSS-33" },
  { key: "gad7", label: "GAD-7" },
  { key: "gse", label: "GSE" },
  { key: "igt", label: "IGT" },
];

interface StudyLayoutProps {
  currentStep?: string;
  substepCurrent?: number;
  substepTotal?: number;
  substepLabel?: string;
  toolName?: string;
  narrow?: boolean;
  lockTheme?: boolean;
  lockThemeReason?: string;
  headerRight?: React.ReactNode;
  children: React.ReactNode;
}

export function StudyLayout({
  currentStep,
  substepCurrent,
  substepTotal,
  substepLabel,
  toolName,
  narrow = false,
  lockTheme = false,
  lockThemeReason,
  headerRight,
  children,
}: StudyLayoutProps) {
  const currentIndex = STUDY_STEPS.findIndex((s) => s.key === currentStep);
  const currentMeta = currentIndex >= 0 ? STUDY_STEPS[currentIndex] : null;
  const displayTool = toolName || currentMeta?.label || "";
  const isCompletionView = toolName === "Conclusão";
  const navigate = useNavigate();

  const [sessionModal, setSessionModal] = useState<{
    mode: "completed" | "timeout" | "restore";
    code: string;
    serverState?: Awaited<ReturnType<typeof studyApi.getState>>;
  } | null>(null);
  const [modalBusy, setModalBusy] = useState(false);
  const lastTouchRef = useRef(0);

  // Guarda de etapa: link direto, F5 ou voltar do navegador nunca abrem uma etapa fora de ordem.
  // Sem sessão → apresentação; concluída → conclusão; etapa anterior pendente → etapa pendente.
  const [guardOk, setGuardOk] = useState(!currentStep && !isCompletionView);
  useEffect(() => {
    if (!currentStep && !isCompletionView) {
      setGuardOk(true);
      return;
    }
    let cancelled = false;
    const decide = () => {
      const pid = getParticipantId();
      if (!pid) return "/";
      if (isCompletionView) {
        const doneSteps = storage.get<string[]>(STORAGE_KEYS.COMPLETED_STEPS) || [];
        return doneSteps.includes("igt") || storage.get<boolean>(STORAGE_KEYS.SESSION_COMPLETED)
          ? null
          : getNextPendingRoute() || "/";
      }
      if (storage.get<boolean>(STORAGE_KEYS.SESSION_COMPLETED)) return "/conclusao";
      const done = storage.get<string[]>(STORAGE_KEYS.COMPLETED_STEPS) || [];
      const idx = STUDY_STEPS.findIndex((s) => s.key === currentStep);
      const missing = STUDY_STEPS.slice(0, Math.max(0, idx)).some((s) => !done.includes(s.key));
      return missing ? getNextPendingRoute() || "/" : null;
    };
    const first = decide();
    if (first === null) {
      setGuardOk(true);
      return;
    }
    const pid = getParticipantId();
    if (!pid || first === "/conclusao") {
      navigate(first, { replace: true });
      return;
    }
    // Antes de mandar para uma etapa anterior, confere no servidor (outro aparelho, aparelho limpo), por até 4 s
    setGuardOk(false);
    Promise.race([
      studyApi.getState(pid),
      new Promise<never>((_, reject) => window.setTimeout(() => reject(new Error("timeout")), 4000)),
    ])
      .then((st) => {
        if (cancelled) return;
        restoreSessionFromServerState(pid, st);
        if (st.steps.completed) storage.set(STORAGE_KEYS.SESSION_COMPLETED, true);
      })
      .catch(() => {})
      .finally(() => {
        if (cancelled) return;
        const target = decide();
        if (target === null) setGuardOk(true);
        else navigate(target, { replace: true });
      });
    return () => {
      cancelled = true;
    };
  }, [currentStep, isCompletionView]);

  // Ao trocar de etapa ou parte, abre sempre no topo
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "instant" });
  }, [currentStep, substepCurrent]);

  // Atualiza atividade da sessao durante interacoes
  useEffect(() => {
    if (!currentStep || isCompletionView) return;
    const onActive = () => {
      const now = Date.now();
      if (now - lastTouchRef.current > 15000) {
        lastTouchRef.current = now;
        touchLastActivity();
      }
    };
    window.addEventListener("pointerdown", onActive, { passive: true });
    window.addEventListener("keydown", onActive, { passive: true });
    return () => {
      window.removeEventListener("pointerdown", onActive);
      window.removeEventListener("keydown", onActive);
    };
  }, [currentStep, isCompletionView]);

  // Detecta sessao concluida, expirada por timer de inatividade ou rascunho local vazio com registro no servidor
  useEffect(() => {
    if (!currentStep || isCompletionView) return;
    const pid = getParticipantId();
    if (!pid) return;
    const code = storage.get<string>(STORAGE_KEYS.PERSONAL_CODE) || "";
    const localCompleted = Boolean(storage.get<boolean>(STORAGE_KEYS.SESSION_COMPLETED));
    const timedOut = isSessionTimedOut();

    if (localCompleted) {
      setSessionModal({ mode: "completed", code });
      return;
    }

    let cancelled = false;
    const draftMap: Record<string, string | undefined> = {
      socio: STORAGE_KEYS.SOCIO,
      css33: STORAGE_KEYS.CSS33,
      gad7: STORAGE_KEYS.GAD7,
      gse: STORAGE_KEYS.GSE,
      igt: STORAGE_KEYS.IGT_TRIALS,
    };
    const draftKey = draftMap[currentStep];
    const hasLocalDraft = draftKey ? Boolean(getOwnedDraft(draftKey, pid)) : true;
    const completedSteps = storage.get<string[]>(STORAGE_KEYS.COMPLETED_STEPS) || [];
    const stepRecordedLocally = completedSteps.includes(currentStep);

    if (timedOut || (stepRecordedLocally && !hasLocalDraft)) {
      studyApi
        .getState(pid)
        .then((st) => {
          if (cancelled) return;
          if (st.steps.completed) {
            setSessionModal({ mode: "completed", code, serverState: st });
          } else if (timedOut && (code || st.steps.consent || st.steps.socio)) {
            setSessionModal({ mode: "timeout", code, serverState: st });
          } else if (!hasLocalDraft && st.data) {
            restoreSessionFromServerState(pid, st);
            setSessionModal({ mode: "restore", code, serverState: st });
          }
        })
        .catch(() => {
          if (!cancelled && timedOut && code) {
            setSessionModal({ mode: "timeout", code });
          }
        });
    } else {
      touchLastActivity();
    }

    return () => {
      cancelled = true;
    };
  }, [currentStep, isCompletionView]);

  const handleContinueAsCode = async () => {
    if (!sessionModal) return;
    setModalBusy(true);
    try {
      const pid = getParticipantId();
      if (pid && sessionModal.serverState) {
        restoreSessionFromServerState(pid, sessionModal.serverState);
      } else if (pid && !sessionModal.serverState) {
        try {
          const st = await studyApi.getState(pid);
          restoreSessionFromServerState(pid, st);
          if (st.steps.completed) {
            navigate("/conclusao");
            return;
          }
        } catch {
          // segue com estado local
        }
      }
      touchLastActivity();
      if (sessionModal.mode === "completed") {
        navigate("/conclusao");
      } else {
        setSessionModal(null);
        window.location.reload();
      }
    } finally {
      setModalBusy(false);
    }
  };

  const handleStartFresh = async () => {
    setModalBusy(true);
    try {
      const src = getTrafficSource();
      clearStudyData(true);
      const res = await studyApi.init(src);
      storage.set(STORAGE_KEYS.PARTICIPANT_ID, res.participantId);
      storage.set(STORAGE_KEYS.IGT_GROUP, res.igtGroup);
      storage.set(STORAGE_KEYS.SESSION_START, res.sessionStart);
      storage.set(STORAGE_KEYS.COMPLETED_STEPS, []);
      touchLastActivity();
      setSessionModal(null);
      navigate("/tcle");
      window.location.reload();
    } catch {
      clearStudyData(true);
      navigate("/");
    } finally {
      setModalBusy(false);
    }
  };

  const segCount = substepTotal && substepTotal > 1 ? substepTotal : STUDY_STEPS.length;
  const segActive = substepTotal && substepTotal > 1 ? (substepCurrent || 1) - 1 : currentIndex;

  return (
    <div className="study-root">
      <header className="stage-head">
        <div className="stage-head-inner">
          <div className="stage-row-compact">
            <div className="stage-left-meta">
              <span className="stage-tool-name">{displayTool || "Pesquisa"}</span>
              {substepCurrent !== undefined && substepTotal !== undefined && (
                <span className="stage-sub-meta">
                  {substepLabel ? `${substepLabel} · ` : ""}
                  {substepCurrent} de {substepTotal}
                </span>
              )}
            </div>

            <div className="stage-right-meta">
              {currentMeta && (
                <span className="stage-etapa-text">
                  Etapa {currentIndex + 1} de {STUDY_STEPS.length}
                </span>
              )}
              {headerRight}
              <ThemeToggleButton disabled={lockTheme} disabledReason={lockThemeReason} compact />
            </div>
          </div>

          {currentStep && (
            <div
              className="substep-track"
              style={{ gridTemplateColumns: `repeat(${segCount}, minmax(0, 1fr))` }}
              aria-hidden="true"
            >
              {Array.from({ length: segCount }, (_, i) => {
                const statusClass =
                  i < segActive ? "is-done" : i === segActive ? "is-current" : "";
                return <div key={i} className={`substep-seg ${statusClass}`} />;
              })}
            </div>
          )}
        </div>
      </header>

      <main className="study-main">
        <div className={`study-container ${narrow ? "is-narrow" : ""}`}>
          {guardOk ? (
            children
          ) : (
            <p style={{ textAlign: "center", color: "var(--text-subtle)", padding: "3rem 0" }}>Carregando sua etapa…</p>
          )}
        </div>
      </main>

      {sessionModal && (
        <div
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 70,
            background: "rgba(7, 15, 29, 0.78)",
            backdropFilter: "blur(4px)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: "1rem",
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Retomar ou iniciar nova participação"
            style={{
              width: "100%",
              maxWidth: "460px",
              padding: "1.25rem",
              borderRadius: "18px",
              border: "1.5px solid #38bdf8",
              background: "rgba(15, 28, 48, 0.98)",
              color: "#f8fafc",
              boxShadow: "0 20px 50px rgba(0, 0, 0, 0.45)",
              display: "flex",
              flexDirection: "column",
              gap: "0.85rem",
            }}
          >
            <div style={{ fontWeight: 700, fontSize: "1rem", lineHeight: 1.35 }}>
              {sessionModal.mode === "completed"
                ? `Participação já concluída${sessionModal.code ? ` (${sessionModal.code})` : ""}`
                : `Continuar como ${sessionModal.code || "participante anterior"}?`}
            </div>
            <p style={{ margin: 0, fontSize: "0.86rem", color: "#cbd5e1", lineHeight: 1.55 }}>
              {sessionModal.mode === "completed"
                ? "Suas respostas já foram salvas no servidor. Para não duplicar sua participação com o mesmo código, você pode voltar para a sua conclusão registrada ou começar um novo teste limpo."
                : "Encontramos suas respostas salvas no servidor para este código. Deseja continuar de onde parou com tudo restaurado ou começar um novo teste limpo?"}
            </p>
            <div style={{ display: "flex", gap: "0.6rem", flexWrap: "wrap" }}>
              <button
                type="button"
                disabled={modalBusy}
                onClick={handleContinueAsCode}
                className="btn-primary is-ready"
                style={{ fontSize: "0.85rem", padding: "0.65rem 1.05rem" }}
              >
                {modalBusy
                  ? "Restaurando..."
                  : sessionModal.mode === "completed"
                    ? `Continuar como ${sessionModal.code || "este código"} · Ver conclusão`
                    : `Continuar como ${sessionModal.code || "mesma pessoa"}`}
              </button>
              <button
                type="button"
                disabled={modalBusy}
                onClick={handleStartFresh}
                style={{
                  fontSize: "0.85rem",
                  padding: "0.65rem 1.05rem",
                  borderRadius: "999px",
                  border: "1px solid rgba(255,255,255,0.28)",
                  background: "transparent",
                  color: "#f8fafc",
                  fontWeight: 600,
                  cursor: "pointer",
                }}
              >
                Começar um novo limpo
              </button>
            </div>
          </div>
        </div>
      )}

      <footer className="study-footer">
        <div>
          {STATUS_CEP} · Contato: {PESQUISADORA.email}
        </div>
        <div style={{ marginTop: "0.25rem", opacity: 0.85 }}>
          Resolução CNS 466/2012 e 510/2016 · LGPD · FFCLRP-USP
        </div>
      </footer>
    </div>
  );
}
