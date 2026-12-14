import React, { useEffect } from "react";
import { STATUS_CEP, PESQUISADORA } from "../config/study";
import { ThemeToggleButton } from "../utils/theme";

export interface StudyStep {
  key: string;
  label: string;
}

// Ordem oficial das etapas do estudo
export const STUDY_STEPS: StudyStep[] = [
  { key: "tcle", label: "Consentimento" },
  { key: "socio", label: "Perfil" },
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
  maxWidth?: string;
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
  narrow = false,
  lockTheme = false,
  lockThemeReason,
  headerRight,
  children,
}: StudyLayoutProps) {
  const currentIndex = STUDY_STEPS.findIndex((s) => s.key === currentStep);
  const currentMeta = currentIndex >= 0 ? STUDY_STEPS[currentIndex] : null;

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "instant" });
  }, [currentStep]);

  return (
    <div className="study-root">
      <header className="stage-head">
        <div className="stage-head-inner">
          <div className="stage-head-top">
            <a href="/" className="brand-mark">
              <span className="brand-badge">CS</span>
              <span>Cybercondria &amp; Tomada de Decisão</span>
            </a>

            <div className="stage-controls">
              {currentMeta && (
                <span className="stage-pill">
                  Etapa {currentIndex + 1} de {STUDY_STEPS.length} · {currentMeta.label}
                </span>
              )}
              {headerRight}
              <ThemeToggleButton disabled={lockTheme} disabledReason={lockThemeReason} />
            </div>
          </div>

          {currentStep && (
            <div className="substeps" aria-label="Progresso nas etapas do estudo">
              <div className="substep-track">
                {STUDY_STEPS.map((step, i) => {
                  const statusClass =
                    i < currentIndex
                      ? "is-done"
                      : i === currentIndex
                      ? "is-current"
                      : "";
                  return (
                    <div
                      key={step.key}
                      className={`substep-seg ${statusClass}`}
                      title={`${i + 1}. ${step.label}`}
                    />
                  );
                })}
              </div>
              {substepCurrent !== undefined && substepTotal !== undefined && (
                <span className="substep-label">
                  {substepLabel ? `${substepLabel} · ` : ""}
                  {substepCurrent} de {substepTotal}
                </span>
              )}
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
