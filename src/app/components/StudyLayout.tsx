import React, { useEffect } from "react";
import { STATUS_CEP, PESQUISADORA } from "../config/study";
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

  // Ao trocar de etapa ou parte, abre sempre no topo
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "instant" });
  }, [currentStep, substepCurrent]);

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
        <div className={`study-container ${narrow ? "is-narrow" : ""}`}>{children}</div>
      </main>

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
