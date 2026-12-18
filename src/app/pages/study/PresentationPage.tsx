import React, { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Link, useNavigate } from "react-router";
import { BrainCanvas } from "../../components/BrainCanvas";
import { PESQUISADORA, STATUS_CEP, STATUS_CEP_CURTO, TEMPO_ESTIMADO } from "../../config/study";
import { studyApi } from "../../utils/api";
import {
  captureTrafficSourceFromUrl,
  clearStudyData,
  getNextPendingRoute,
  getParticipantId,
  getTrafficSource,
  restoreSessionFromServerState,
  STORAGE_KEYS,
  storage,
} from "../../utils/storage";
import { ThemeToggleButton } from "../../utils/theme";

const WORKFLOW_TILES = [
  {
    num: "1",
    name: "TCLE e seu código",
    meta: "18+ · Código anônimo",
    icon: (
      <svg viewBox="0 0 96 80" className="w-full h-auto" aria-hidden="true">
        <ellipse cx="50" cy="44" rx="38" ry="30" fill="var(--cs-mark)" />
        <path stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" fill="none" d="M32 14h26l12 12v40a4 4 0 0 1-4 4H32a4 4 0 0 1-4-4V18a4 4 0 0 1 4-4z" />
        <path stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" fill="none" d="M58 14v12h12M36 34h22M36 42h26M36 50h16" />
        <circle cx="66" cy="60" r="11" fill="var(--cs-link)" />
        <path d="M61 60l4 4 7-8" stroke="var(--cs-sheet)" strokeWidth="2.6" fill="none" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    ),
  },
  {
    num: "2",
    name: "Dados Sociodemográficos",
    meta: "Perfil do grupo",
    icon: (
      <svg viewBox="0 0 96 80" className="w-full h-auto" aria-hidden="true">
        <ellipse cx="48" cy="44" rx="38" ry="30" fill="var(--cs-mark)" />
        <circle stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" fill="none" cx="34" cy="32" r="9" />
        <path stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" fill="none" d="M18 62c2-10 8-15 16-15s14 5 16 15" />
        <path stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" fill="none" d="M58 28h22M58 40h18M58 52h22" />
      </svg>
    ),
  },
  {
    num: "3",
    name: "CSS-33",
    meta: "33 perguntas",
    icon: (
      <svg viewBox="0 0 96 80" className="w-full h-auto" aria-hidden="true">
        <ellipse cx="48" cy="42" rx="38" ry="30" fill="var(--cs-mark)" />
        <rect stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" fill="none" x="24" y="10" width="32" height="60" rx="6" />
        <path stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" fill="none" d="M32 24h16M32 32h12" />
        <circle cx="60" cy="48" r="11" fill="var(--cs-sheet)" stroke="var(--cs-link)" strokeWidth="3.2" />
        <path d="M68 56l9 9" stroke="var(--cs-link)" strokeWidth="3.6" strokeLinecap="round" />
      </svg>
    ),
  },
  {
    num: "4",
    name: "GAD-7",
    meta: "7 perguntas",
    icon: (
      <svg viewBox="0 0 96 80" className="w-full h-auto" aria-hidden="true">
        <ellipse cx="48" cy="42" rx="38" ry="30" fill="var(--cs-mark)" />
        <path stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" fill="none" d="M12 44c8 0 8-16 16-16s8 30 16 30 8-22 16-22 8 12 16 12 6-4 8-4" />
        <circle cx="44" cy="58" r="4.5" fill="var(--cs-link)" />
      </svg>
    ),
  },
  {
    num: "5",
    name: "GSE",
    meta: "10 perguntas",
    icon: (
      <svg viewBox="0 0 96 80" className="w-full h-auto" aria-hidden="true">
        <ellipse cx="48" cy="44" rx="38" ry="30" fill="var(--cs-mark)" />
        <path stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" fill="none" d="M10 68l24-34 12 16 10-12 30 30z" />
        <path stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" fill="none" d="M56 38V16" />
        <path d="M56 16h16l-4 5 4 5H56z" fill="var(--cs-link)" />
      </svg>
    ),
  },
  {
    num: "6",
    name: "Jogo das cartas (IGT)",
    meta: "Escolha do baralho + 100 jogadas",
    icon: (
      <svg viewBox="0 0 96 80" className="w-full h-auto" aria-hidden="true">
        <ellipse cx="48" cy="42" rx="42" ry="33" fill="var(--cs-mark)" />
        <rect x="6" y="23" width="20" height="35" rx="3.5" fill="var(--cs-sheet)" stroke="currentColor" strokeWidth="2.1" />
        <text x="16" y="45" textAnchor="middle" fontSize="12" fontWeight="700" fill="currentColor">1</text>
        <rect x="28" y="23" width="20" height="35" rx="3.5" fill="var(--cs-sheet)" stroke="currentColor" strokeWidth="2.1" />
        <text x="38" y="45" textAnchor="middle" fontSize="12" fontWeight="700" fill="currentColor">2</text>
        <g transform="rotate(-6 58 40)">
          <rect x="49" y="17" width="20" height="35" rx="3.5" fill="var(--cs-link)" stroke="currentColor" strokeWidth="2.1" />
          <text x="59" y="39" textAnchor="middle" fontSize="12" fontWeight="700" fill="var(--cs-sheet)">3</text>
        </g>
        <rect x="70" y="23" width="20" height="35" rx="3.5" fill="var(--cs-sheet)" stroke="currentColor" strokeWidth="2.1" />
        <text x="80" y="45" textAnchor="middle" fontSize="12" fontWeight="700" fill="currentColor">4</text>
      </svg>
    ),
  },
];

const DEMO_LIKERT = [
  { val: 0, label: "Nunca" },
  { val: 1, label: "Raramente" },
  { val: 2, label: "Às vezes" },
  { val: 3, label: "Frequen\u00ADtemente" },
  { val: 4, label: "Sempre" },
];

export default function PresentationPage() {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [sampleVal, setSampleVal] = useState<number>(2);
  const [existingSessionPrompt, setExistingSessionPrompt] = useState<{
    nextRoute: string;
    code: string;
  } | null>(null);

  useEffect(() => {
    captureTrafficSourceFromUrl();
  }, []);

  useEffect(() => {
    const fechar = (e: KeyboardEvent) => {
      if (e.key === "Escape") setExistingSessionPrompt(null);
    };
    window.addEventListener("keydown", fechar);
    return () => window.removeEventListener("keydown", fechar);
  }, []);

  const startBrandNewSession = async () => {
    setLoading(true);
    setError("");
    setExistingSessionPrompt(null);
    try {
      const src = captureTrafficSourceFromUrl() || getTrafficSource();
      clearStudyData(true);
      const res = await studyApi.init(src);
      storage.set(STORAGE_KEYS.PARTICIPANT_ID, res.participantId);
      storage.set(STORAGE_KEYS.IGT_GROUP, res.igtGroup);
      storage.set(STORAGE_KEYS.SESSION_START, res.sessionStart);
      storage.set(STORAGE_KEYS.COMPLETED_STEPS, []);
      navigate("/tcle");
    } catch {
      setError("Não foi possível iniciar uma sessão agora. Verifique sua conexão e tente novamente.");
    } finally {
      setLoading(false);
    }
  };

  const handleStart = async () => {
    const existingId = getParticipantId();
    const completed = Boolean(storage.get<boolean>(STORAGE_KEYS.SESSION_COMPLETED));
    const pendingRoute = existingId ? (completed ? "/conclusao" : getNextPendingRoute()) : null;
    if (existingId && pendingRoute) {
      const code = storage.get<string>(STORAGE_KEYS.PERSONAL_CODE) || "";
      setExistingSessionPrompt({ nextRoute: pendingRoute, code });
      return;
    }
    await startBrandNewSession();
  };

  // "Sou a mesma pessoa": confere no servidor onde a sessão parou e restaura respostas e IGT parcial,
  // em vez de abrir a triagem de novo (o que gerava um código novo)
  const continueSamePerson = async (fallbackRoute: string) => {
    const pid = getParticipantId();
    if (!pid) return navigate(fallbackRoute);
    setLoading(true);
    try {
      const st = await studyApi.getState(pid);
      restoreSessionFromServerState(pid, st);
      const s = st.steps;
      navigate(
        s.completed
          ? "/conclusao"
          : !s.consent
          ? "/tcle"
          : !s.socio
          ? "/sociodemografico"
          : !s.css33
          ? "/css33"
          : !s.gad7
          ? "/gad7"
          : !s.gse
          ? "/gse"
          : !s.igt
          ? "/igt"
          : "/conclusao"
      );
    } catch {
      navigate(fallbackRoute);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="study-root">
      <section className="ibro-hero" id="topo">
        <div className="hero-diagonal" />

        <div className="ibro-hero-top-actions">
          <Link
            to="/login"
            style={{
              fontSize: "0.84rem",
              fontWeight: 600,
              color: "#bae6fd",
              textDecoration: "underline",
              textUnderlineOffset: "3px",
            }}
          >
            Já tenho código · Retomar
          </Link>
          <ThemeToggleButton compact />
        </div>

        <div className="ibro-hero-grid">
          <div>
            <span
              style={{
                display: "inline-block",
                fontSize: "0.74rem",
                fontWeight: 700,
                letterSpacing: "0.06em",
                textTransform: "uppercase",
                padding: "0.3rem 0.75rem",
                borderRadius: "999px",
                background: "rgba(56, 189, 248, 0.16)",
                border: "1px solid rgba(56, 189, 248, 0.38)",
                color: "#bae6fd",
                marginBottom: "0.9rem",
              }}
            >
              {STATUS_CEP_CURTO}
            </span>

            <h1 className="hero-title">Quando buscar sintomas online afeta suas decisões?</h1>
            <p className="hero-lead-dark">
              Pessoas de 18 a 25 anos · {TEMPO_ESTIMADO}. Participe de forma anônima respondendo a questionários curtos e a um jogo rápido de cartas.
            </p>

            {error && (
              <div
                role="alert"
                style={{
                  marginBottom: "0.85rem",
                  padding: "0.75rem 1rem",
                  borderRadius: "12px",
                  border: "1px solid rgba(248, 113, 113, 0.55)",
                  background: "rgba(220, 38, 38, 0.18)",
                  color: "#fee2e2",
                  fontSize: "0.86rem",
                  fontWeight: 600,
                }}
              >
                {error}
              </div>
            )}

            <div style={{ display: "flex", alignItems: "center", gap: "0.85rem", flexWrap: "wrap" }}>
              <button
                type="button"
                onClick={handleStart}
                disabled={loading}
                className="btn-primary"
              >
                {loading ? "Preparando sua sessão..." : "Participar da pesquisa →"}
              </button>
              <a
                href="#como-funciona"
                style={{
                  color: "#e2e8f0",
                  fontSize: "0.88rem",
                  fontWeight: 600,
                  textDecoration: "underline",
                  textUnderlineOffset: "4px",
                }}
              >
                Ver as etapas
              </a>
            </div>

            {/* Portal: o aviso fica acima de qualquer cartão da página */}
            {existingSessionPrompt && createPortal(
              <div
                style={{
                  position: "fixed",
                  inset: 0,
                  zIndex: 60,
                  background: "rgba(7, 15, 29, 0.72)",
                  backdropFilter: "blur(4px)",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  padding: "1rem",
                }}
                onClick={() => setExistingSessionPrompt(null)}
              >
                <div
                  role="dialog"
                  aria-modal="true"
                  aria-label="Participação anterior neste aparelho"
                  onClick={(e) => e.stopPropagation()}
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
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: "0.75rem" }}>
                    <div style={{ fontWeight: 700, fontSize: "0.98rem", lineHeight: 1.35 }}>
                      {existingSessionPrompt.nextRoute === "/conclusao" ? "Participação já concluída neste aparelho" : "Participação anterior em andamento neste aparelho"}
                      {existingSessionPrompt.code ? ` (${existingSessionPrompt.code})` : ""}
                    </div>
                    <button
                      type="button"
                      aria-label="Fechar aviso"
                      onClick={() => setExistingSessionPrompt(null)}
                      style={{
                        background: "transparent",
                        border: "none",
                        color: "#94a3b8",
                        fontSize: "1.1rem",
                        lineHeight: 1,
                        cursor: "pointer",
                        padding: "0.15rem 0.35rem",
                      }}
                    >
                      ✕
                    </button>
                  </div>
                  <p style={{ margin: 0, fontSize: "0.86rem", color: "#cbd5e1", lineHeight: 1.5 }}>
                    Se duas pessoas estiverem respondendo no mesmo celular ou computador, escolha começar do zero para não misturar as respostas.
                  </p>
                  <div style={{ display: "flex", gap: "0.6rem", flexWrap: "wrap" }}>
                    <button
                      type="button"
                      onClick={() => continueSamePerson(existingSessionPrompt.nextRoute)}
                      disabled={loading}
                      className="btn-primary is-ready"
                      style={{ fontSize: "0.84rem", padding: "0.65rem 1.05rem" }}
                    >
                      {existingSessionPrompt.code ? `Sou ${existingSessionPrompt.code} · ${existingSessionPrompt.nextRoute === "/conclusao" ? "Ver conclusão" : "Continuar"}` : "Sou a mesma pessoa · Continuar"}
                    </button>
                    <button
                      type="button"
                      onClick={startBrandNewSession}
                      disabled={loading}
                      style={{
                        fontSize: "0.84rem",
                        padding: "0.65rem 1.05rem",
                        borderRadius: "999px",
                        border: "1px solid rgba(255,255,255,0.28)",
                        background: "transparent",
                        color: "#f8fafc",
                        fontWeight: 600,
                        cursor: "pointer",
                      }}
                    >
                      Outra pessoa · Começar do zero
                    </button>
                  </div>
                </div>
              </div>,
              document.body
            )}
          </div>

          <BrainCanvas />
        </div>
      </section>

      <section className="overlap-wrap" aria-label="Resumo inicial">
        <div className="trio-card">
          <div className="trio-item">
            <div className="trio-illus">
              <svg viewBox="0 0 96 80" className="w-full h-auto" aria-hidden="true">
                <ellipse cx="48" cy="44" rx="38" ry="30" fill="var(--cs-mark)" />
                <circle stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" fill="none" cx="34" cy="32" r="9" />
                <path stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" fill="none" d="M18 62c2-10 8-15 16-15s14 5 16 15" />
                <path stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" fill="none" d="M58 28h22M58 40h18M58 52h22" />
              </svg>
            </div>
            <h2 className="trio-title">Quem pode participar</h2>
            <p className="trio-text">
              Pessoas de 18 a 25 anos que leem português. Veja os{" "}
              <a className="inline-link" href="#antes">
                critérios
              </a>
              .
            </p>
          </div>

          <div className="trio-item">
            <div className="trio-illus">
              <svg viewBox="0 0 96 80" className="w-full h-auto" aria-hidden="true">
                <ellipse cx="48" cy="42" rx="38" ry="30" fill="var(--cs-mark)" />
                <rect stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" fill="none" x="24" y="10" width="32" height="60" rx="6" />
                <path stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" fill="none" d="M32 24h16M32 32h12" />
                <circle cx="60" cy="48" r="11" fill="var(--cs-sheet)" stroke="var(--cs-link)" strokeWidth="3.2" />
                <path d="M68 56l9 9" stroke="var(--cs-link)" strokeWidth="3.6" strokeLinecap="round" />
              </svg>
            </div>
            <h2 className="trio-title">O que você vai fazer</h2>
            <p className="trio-text">
              Responder questionários e um jogo de cartas, no celular ou no computador. Veja{" "}
              <a className="inline-link" href="#como-funciona">
                as etapas
              </a>
              .
            </p>
          </div>

          <div className="trio-item">
            <div className="trio-illus">
              <svg viewBox="0 0 96 80" className="w-full h-auto" aria-hidden="true">
                <ellipse cx="50" cy="44" rx="38" ry="30" fill="var(--cs-mark)" />
                <path stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" fill="none" d="M32 14h26l12 12v40a4 4 0 0 1-4 4H32a4 4 0 0 1-4-4V18a4 4 0 0 1 4-4z" />
                <path stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" fill="none" d="M58 14v12h12M36 34h22M36 42h26M36 50h16" />
                <circle cx="66" cy="60" r="11" fill="var(--cs-link)" />
                <path d="M61 60l4 4 7-8" stroke="var(--cs-sheet)" strokeWidth="2.6" fill="none" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </div>
            <h2 className="trio-title">Termo de consentimento</h2>
            <p className="trio-text">
              Leia com calma antes de decidir e{" "}
              <a className="inline-link" href="/TCLE_versao_limpa_assinado.pdf" download="TCLE_versao_limpa_assinado.pdf" target="_blank" rel="noopener">
                baixe o PDF
              </a>{" "}
              para guardar.
            </p>
          </div>
        </div>
      </section>

      <section className="ibro-why">
        <div className="ibro-why-inner">
          <h2 className="why-heading">Por que este estudo</h2>
          <div className="why-paragraphs">
            <p>
              Cerca de metade dos usuários de internet no Brasil procura informações de saúde na rede (Cetic.br, 2024). Para algumas pessoas, essa busca aumenta a preocupação em vez de ajudar, o que se chama cybercondria.
            </p>
            <p>
              Este estudo investiga a relação entre a cybercondria, a ansiedade, a confiança em si e a forma como tomamos decisões.
            </p>
          </div>
        </div>
      </section>

      <section className="ibro-section" id="como-funciona">
        <h2 className="sec-head">Como funciona</h2>
        <p className="sec-sub">Seis etapas. Dá para salvar e sair quando quiser.</p>

        <ol className="steps-tiles">
          {WORKFLOW_TILES.map((t) => (
            <li key={t.num} className="step-tile">
              <div className="tile-illus">{t.icon}</div>
              <div>
                <div className="tile-label">
                  <span className="tile-num">{t.num}</span>
                  <span>{t.name}</span>
                </div>
                <div className="tile-meta">{t.meta}</div>
              </div>
            </li>
          ))}
        </ol>

        <div className="likert-demo-card">
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              flexWrap: "wrap",
              gap: "0.4rem",
              fontSize: "0.78rem",
              color: "var(--text-muted)",
              marginBottom: "0.55rem",
            }}
          >
            <span>
              <strong style={{ color: "var(--primary-strong)" }}>EXEMPLO</strong> · Etapa 3 de 6 (CSS-33)
            </span>
            <span>Assim aparece uma pergunta da escala (apenas demonstração)</span>
          </div>
          <p style={{ fontSize: "0.96rem", fontWeight: 700, margin: "0 0 0.85rem" }}>
            Pesquiso os mesmos sintomas na Internet mais de uma vez.
          </p>
          <div className="likert-demo-grid" role="group" aria-label="Exemplo de resposta na escala Likert">
            {DEMO_LIKERT.map((opt) => (
              <button
                key={opt.val}
                type="button"
                className={`likert-demo-btn ${sampleVal === opt.val ? "is-selected" : ""}`}
                onClick={() => setSampleVal(opt.val)}
                aria-pressed={sampleVal === opt.val}
              >
                <span style={{ fontSize: "0.92rem", fontWeight: 700 }}>{opt.val}</span>
                <span>{opt.label}</span>
              </button>
            ))}
          </div>
        </div>
      </section>

      <section className="ibro-section" id="antes">
        <div className="ibro-faq">
          <h2 className="sec-head" style={{ marginBottom: "0.4rem" }}>
            Antes de começar
          </h2>
          <div className="faq-list">
            <details className="cs-details">
              <summary>Quem pode participar</summary>
              <div className="faq-body">
                <p>Pessoas de 18 a 25 anos que leem português e têm acesso à internet.</p>
                <p>
                  Não podem participar pessoas com menos de 18 anos, com transtorno neurológico ou psiquiátrico grave que atrapalhe a compreensão das tarefas, nem quem usa medicamento psicotrópico que afete muito a atenção ou o humor.
                </p>
              </div>
            </details>

            <details className="cs-details">
              <summary>O que acontece com as suas respostas</summary>
              <div className="faq-body">
                <p>
                  As respostas não levam o seu nome. Elas ficam ligadas só ao seu código pessoal (com sufixo aleatório de 2 dígitos), que serve para retomar a sessão ou pedir a exclusão dos dados pelo e-mail do projeto, se quiser.
                </p>
                <p>
                  Os dados ficam em ambiente protegido por senha, com acesso só da equipe, por pelo menos 5 anos. Os resultados são analisados em conjunto, sem identificar ninguém.
                </p>
              </div>
            </details>

            <details className="cs-details">
              <summary>Se você se sentir mal</summary>
              <div className="faq-body">
                <p>
                  Algumas perguntas falam de saúde e ansiedade. Você pode pausar, pular uma pergunta ou parar quando quiser, sem nenhum prejuízo.
                </p>
                <p>
                  A equipe responde pelo e-mail {PESQUISADORA.email} em {PESQUISADORA.prazoResposta}. Não fazemos atendimento psicológico, mas acolhemos e indicaremos serviços gratuitos de saúde.
                </p>
              </div>
            </details>

            <details className="cs-details">
              <summary>Quem faz a pesquisa</summary>
              <div className="faq-body">
                <p>
                  {PESQUISADORA.nome}, mestranda do Programa de Pós-Graduação em Psicobiologia da FFCLRP-USP, com orientação do {PESQUISADORA.orientador}.
                </p>
                <p>CEP FFCLRP-USP: (16) 3315-4811 · coetp@listas.ffclrp.usp.br.</p>
              </div>
            </details>
          </div>
        </div>
      </section>

      <section className="ibro-section">
        <div className="ibro-closing">
          <p className="ibro-closing-text" style={{ margin: 0, fontSize: "1rem", fontWeight: 700, maxWidth: "40ch" }}>
            A participação é voluntária e você pode parar a qualquer momento.
          </p>
          <div className="ibro-closing-actions">
            <button type="button" className="btn-primary" onClick={handleStart} disabled={loading}>
              {loading ? "Preparando..." : "Participar da pesquisa"}
            </button>
            <a className="btn-secondary-pill" href="#como-funciona">
              Ver as etapas
            </a>
          </div>
        </div>
      </section>

      <footer className="ibro-footer">
        <div className="ibro-footer-inner">
          <span>{STATUS_CEP}</span>
          <span>Contato: {PESQUISADORA.email}</span>
        </div>
      </footer>
    </div>
  );
}
