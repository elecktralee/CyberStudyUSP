import React, { useState } from "react";
import { Link, useNavigate } from "react-router";
import { BrainCanvas } from "../../components/BrainCanvas";
import { PESQUISADORA, STATUS_CEP, STATUS_CEP_CURTO, TEMPO_ESTIMADO, TITULO_PESQUISA } from "../../config/study";
import { studyApi } from "../../utils/api";
import { STORAGE_KEYS, storage } from "../../utils/storage";
import { ThemeToggleButton } from "../../utils/theme";

const WORKFLOW_TILES = [
  { n: "1", title: "Consentimento e código", time: "2 min", desc: "Leitura do TCLE e criação do código pessoal anônimo." },
  { n: "2", title: "Perfil sociodemográfico", time: "3 min", desc: "Idade, escolaridade, uso de internet e contexto de saúde." },
  { n: "3", title: "Escala CSS-33", time: "5 min", desc: "Como você busca e reage a informações de saúde online." },
  { n: "4", title: "Escala GAD-7", time: "2 min", desc: "Frequência de sinais de ansiedade nas últimas duas semanas." },
  { n: "5", title: "Escala GSE", time: "2 min", desc: "Percepção de confiança para lidar com problemas do cotidiano." },
  { n: "6", title: "Iowa Gambling Task", time: "10 min", desc: "Jogo com 4 baralhos e 100 escolhas com dinheiro fictício." },
];

const DEMO_LIKERT = [
  { val: 0, label: "Nunca" },
  { val: 1, label: "Raramente" },
  { val: 2, label: "Às vezes" },
  { val: 3, label: "Frequentemente" },
  { val: 4, label: "Sempre" },
];

export default function PresentationPage() {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [sampleVal, setSampleVal] = useState<number | null>(null);

  const handleStart = async () => {
    setLoading(true);
    setError("");
    try {
      const res = await studyApi.init();
      storage.set(STORAGE_KEYS.PARTICIPANT_ID, res.participantId);
      storage.set(STORAGE_KEYS.IGT_GROUP, res.igtGroup);
      storage.set(STORAGE_KEYS.SESSION_START, res.sessionStart);
      storage.set(STORAGE_KEYS.COMPLETED_STEPS, []);
      storage.remove(STORAGE_KEYS.PENDING_SYNC);
      navigate("/tcle");
    } catch {
      setError("Não foi possível iniciar uma sessão agora. Verifique sua conexão e tente novamente.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="study-root">
      <section className="hero-section">
        <div className="hero-diagonal" />

        <nav
          style={{
            position: "relative",
            zIndex: 5,
            maxWidth: "1080px",
            margin: "0 auto 2rem",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: "0.75rem",
            flexWrap: "wrap",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "0.65rem" }}>
            <img
              src="/assets/favicon-cybercondria.svg"
              alt=""
              width={32}
              height={32}
              style={{ borderRadius: "10px" }}
            />
            <div>
              <div style={{ fontSize: "0.72rem", opacity: 0.72, letterSpacing: "0.08em", textTransform: "uppercase" }}>
                FFCLRP-USP · Psicobiologia
              </div>
              <div style={{ fontSize: "0.9rem", fontWeight: 700 }}>Pesquisa de Mestrado</div>
            </div>
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: "0.6rem" }}>
            <Link
              to="/login"
              style={{
                color: "#e2e8f0",
                textDecoration: "none",
                fontSize: "0.82rem",
                fontWeight: 600,
                padding: "0.42rem 0.85rem",
                borderRadius: "999px",
                border: "1px solid rgba(255,255,255,0.22)",
                background: "rgba(255,255,255,0.06)",
              }}
            >
              Já tenho código · Retomar
            </Link>
            <ThemeToggleButton />
          </div>
        </nav>

        <div className="hero-inner">
          <div>
            <span
              style={{
                display: "inline-block",
                fontSize: "0.75rem",
                fontWeight: 700,
                letterSpacing: "0.06em",
                textTransform: "uppercase",
                padding: "0.32rem 0.75rem",
                borderRadius: "999px",
                background: "rgba(56, 189, 248, 0.16)",
                border: "1px solid rgba(56, 189, 248, 0.35)",
                color: "#bae6fd",
                marginBottom: "1rem",
              }}
            >
              {STATUS_CEP_CURTO}
            </span>

            <h1 style={{ fontSize: "clamp(1.9rem, 4.2vw, 3.05rem)", fontWeight: 700, lineHeight: 1.12, margin: "0 0 1rem" }}>
              Quando buscar sintomas online afeta suas decisões?
            </h1>

            <p style={{ fontSize: "1rem", lineHeight: 1.6, color: "#cbd5e1", margin: "0 0 1.4rem", maxWidth: "560px" }}>
              {TITULO_PESQUISA}. Participe de forma totalmente anônima respondendo a questionários curtos e a um jogo rápido de cartas.
            </p>

            {error && (
              <div
                role="alert"
                style={{
                  marginBottom: "1rem",
                  padding: "0.75rem 1rem",
                  borderRadius: "12px",
                  background: "rgba(220, 38, 38, 0.18)",
                  border: "1px solid rgba(248, 113, 113, 0.45)",
                  color: "#fee2e2",
                  fontSize: "0.86rem",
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
                style={{ padding: "0.95rem 1.7rem", fontSize: "1rem" }}
              >
                {loading ? "Preparando sua sessão..." : "Iniciar participação →"}
              </button>

              <Link
                to="/login"
                style={{
                  color: "#cbd5e1",
                  fontSize: "0.86rem",
                  fontWeight: 600,
                  textDecoration: "underline",
                  textUnderlineOffset: "4px",
                }}
              >
                Retomar com meu código
              </Link>
            </div>
          </div>

          <BrainCanvas />
        </div>
      </section>

      <section className="cards-section" aria-label="Informações principais do estudo">
        <div className="hero-cards-grid">
          <div className="summary-tile">
            <div style={{ fontSize: "0.75rem", fontWeight: 700, color: "var(--primary-strong)", textTransform: "uppercase" }}>
              Duração média
            </div>
            <div style={{ fontSize: "1.2rem", fontWeight: 700, marginTop: "0.25rem" }}>{TEMPO_ESTIMADO}</div>
            <p style={{ fontSize: "0.84rem", color: "var(--text-muted)", margin: "0.35rem 0 0", lineHeight: 1.5 }}>
              Sessão única 100% online. Se precisar pausar, seu código pessoal permite retomar do ponto em que parou.
            </p>
          </div>

          <div className="summary-tile">
            <div style={{ fontSize: "0.75rem", fontWeight: 700, color: "var(--primary-strong)", textTransform: "uppercase" }}>
              Privacidade e LGPD
            </div>
            <div style={{ fontSize: "1.2rem", fontWeight: 700, marginTop: "0.25rem" }}>Sem nome ou CPF</div>
            <p style={{ fontSize: "0.84rem", color: "var(--text-muted)", margin: "0.35rem 0 0", lineHeight: 1.5 }}>
              Apenas um código gerado por você e salvo como resumo criptográfico (hash SHA-256).
            </p>
          </div>

          <div className="summary-tile">
            <div style={{ fontSize: "0.75rem", fontWeight: 700, color: "var(--primary-strong)", textTransform: "uppercase" }}>
              Ética em pesquisa
            </div>
            <div style={{ fontSize: "1.2rem", fontWeight: 700, marginTop: "0.25rem" }}>Aprovado na USP</div>
            <p style={{ fontSize: "0.84rem", color: "var(--text-muted)", margin: "0.35rem 0 0", lineHeight: 1.5 }}>
              {STATUS_CEP}.
            </p>
          </div>
        </div>
      </section>

      <main className="study-main">
        <div className="study-container" style={{ display: "flex", flexDirection: "column", gap: "2.5rem", paddingTop: "1rem" }}>
          <section className="study-card">
            <h2 style={{ fontSize: "1.35rem", fontWeight: 700, margin: "0 0 0.5rem" }}>Por que este estudo</h2>
            <p style={{ fontSize: "0.94rem", color: "var(--text-muted)", lineHeight: 1.65, margin: 0 }}>
              Pesquisar sintomas na internet pode ajudar a tirar dúvidas rápidas, mas em algumas situações aumenta a preocupação com a saúde (cybercondria). Queremos investigar como essa busca, junto à ansiedade e à confiança na própria capacidade de resolver problemas, se relaciona com escolhas sob incerteza no dia a dia.
            </p>
          </section>

          <section>
            <div style={{ marginBottom: "1rem" }}>
              <h2 style={{ fontSize: "1.35rem", fontWeight: 700, margin: 0 }}>Como funciona na prática</h2>
              <p style={{ fontSize: "0.9rem", color: "var(--text-muted)", margin: "0.3rem 0 0" }}>
                São 6 etapas rápidas na ordem abaixo. Não existe resposta certa ou errada.
              </p>
            </div>
            <div className="steps-grid">
              {WORKFLOW_TILES.map((item) => (
                <div key={item.n} className="step-tile">
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "0.5rem" }}>
                    <span
                      style={{
                        width: "28px",
                        height: "28px",
                        borderRadius: "8px",
                        background: "var(--primary-soft)",
                        color: "var(--primary-strong)",
                        fontWeight: 700,
                        fontSize: "0.84rem",
                        display: "inline-flex",
                        alignItems: "center",
                        justifyContent: "center",
                      }}
                    >
                      {item.n}
                    </span>
                    <span style={{ fontSize: "0.75rem", color: "var(--text-subtle)", fontWeight: 600 }}>
                      ~ {item.time}
                    </span>
                  </div>
                  <h3 style={{ fontSize: "0.98rem", fontWeight: 700, margin: "0 0 0.25rem" }}>{item.title}</h3>
                  <p style={{ fontSize: "0.83rem", color: "var(--text-muted)", lineHeight: 1.5, margin: 0 }}>
                    {item.desc}
                  </p>
                </div>
              ))}
            </div>
          </section>

          <section className="study-card">
            <div style={{ fontSize: "0.76rem", fontWeight: 700, color: "var(--primary-strong)", textTransform: "uppercase" }}>
              Exemplo de pergunta (não salvo)
            </div>
            <h3 style={{ fontSize: "1.05rem", fontWeight: 700, margin: "0.35rem 0 0.35rem" }}>
              Experimente como você vai responder nos questionários
            </h3>
            <p style={{ fontSize: "0.88rem", color: "var(--text-muted)", margin: "0 0 1rem" }}>
              “Quando pesquiso um sintoma online, continuo buscando outras páginas para ter mais certeza.”
            </p>
            <div className="demo-likert-grid">
              {DEMO_LIKERT.map((opt) => (
                <button
                  key={opt.val}
                  type="button"
                  onClick={() => setSampleVal(opt.val)}
                  className={`likert-opt ${sampleVal === opt.val ? "is-selected" : ""}`}
                >
                  <span style={{ fontSize: "0.95rem", fontWeight: 700 }}>{opt.val}</span>
                  <span>{opt.label}</span>
                </button>
              ))}
            </div>
          </section>

          <section style={{ display: "flex", flexDirection: "column", gap: "0.75rem" }}>
            <h2 style={{ fontSize: "1.35rem", fontWeight: 700, margin: "0 0 0.25rem" }}>Antes de começar</h2>

            <details className="faq-item">
              <summary>Quem pode participar?</summary>
              <p style={{ fontSize: "0.88rem", color: "var(--text-muted)", marginTop: "0.65rem", lineHeight: 1.6 }}>
                Pessoas com 18 anos ou mais (com foco principal de análise entre 18 e 25 anos). Caso você tenha menos de 18 anos, a plataforma avisará logo na triagem inicial antes de coletar dados.
              </p>
            </details>

            <details className="faq-item">
              <summary>Meus dados pessoais ou IP ficam ligados ao meu nome?</summary>
              <p style={{ fontSize: "0.88rem", color: "var(--text-muted)", marginTop: "0.65rem", lineHeight: 1.6 }}>
                Não pedimos nome, CPF ou endereço nas respostas. A plataforma registra informações técnicas de acesso (como navegador, sistema operacional, endereço IP e localização aproximada) apenas para segurança e funcionamento técnico da coleta, detalhadas no TCLE antes de você aceitar.
              </p>
            </details>

            <details className="faq-item">
              <summary>Como funciona o código pessoal para retomar ou pedir exclusão?</summary>
              <p style={{ fontSize: "0.88rem", color: "var(--text-muted)", marginTop: "0.65rem", lineHeight: 1.6 }}>
                Na próxima tela você cria uma base simples (3 letras + dia e mês) e o sistema adiciona um sufixo de 2 dígitos, como MAR0703-48. Guarde esse código para retomar em outro momento ou solicitar a exclusão dos seus dados pelo e-mail {PESQUISADORA.email}.
              </p>
            </details>

            <details className="faq-item">
              <summary>O jogo de cartas envolve dinheiro real ou pontuação avaliativa?</summary>
              <p style={{ fontSize: "0.88rem", color: "var(--text-muted)", marginTop: "0.65rem", lineHeight: 1.6 }}>
                Não. Todo o saldo do Iowa Gambling Task é fictício e serve apenas para simular ganhos e perdas durante as escolhas. Também não há pagamento nem gratificação pela participação.
              </p>
            </details>
          </section>

          <section
            className="study-card"
            style={{
              textAlign: "center",
              background: "var(--surface)",
              borderColor: "color-mix(in srgb, var(--primary) 35%, var(--border))",
            }}
          >
            <h2 style={{ fontSize: "1.35rem", fontWeight: 700, margin: "0 0 0.5rem" }}>Pronto para começar?</h2>
            <p style={{ fontSize: "0.9rem", color: "var(--text-muted)", margin: "0 0 1.25rem" }}>
              Você lerá o Termo de Consentimento completo antes de responder a qualquer pergunta.
            </p>
            <button type="button" onClick={handleStart} disabled={loading} className="btn-primary is-ready">
              {loading ? "Preparando sua sessão..." : "Começar agora →"}
            </button>
          </section>
        </div>
      </main>

      <footer className="study-footer">
        <div>
          {STATUS_CEP} · Pesquisadora responsável: {PESQUISADORA.nome} ({PESQUISADORA.email})
        </div>
        <div style={{ marginTop: "0.25rem", opacity: 0.85 }}>
          Orientação: {PESQUISADORA.orientador} · FFCLRP-USP
        </div>
      </footer>
    </div>
  );
}
