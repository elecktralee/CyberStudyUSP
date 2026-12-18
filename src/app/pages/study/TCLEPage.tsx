import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router";
import { StudyLayout } from "../../components/StudyLayout";
import { BotaoBaixarPDF, Contatos, Lista, Secao, TEXTO_CEP_DUVIDAS } from "../../components/TermoBody";
import { PESQUISADORA, STATUS_CEP_CURTO, TEMPO_ESTIMADO, TITULO_PESQUISA } from "../../config/study";
import { studyApi } from "../../utils/api";
import { isStepComplete, markStepComplete, requireParticipant, STORAGE_KEYS, storage } from "../../utils/storage";

type Faixa = "adulto" | "menor" | null;

const TOC_SECTIONS = [
  { id: "sec-1", label: "1. Apresentação" },
  { id: "sec-2", label: "2. Objetivo" },
  { id: "sec-3", label: "3. Procedimentos" },
  { id: "sec-4", label: "4. Riscos e desconfortos" },
  { id: "sec-5", label: "5. Benefícios" },
  { id: "sec-6", label: "6. Voluntariedade e recusa" },
  { id: "sec-7", label: "7. Confidencialidade" },
  { id: "sec-8", label: "8. Ressarcimento" },
  { id: "sec-9", label: "9. Contatos" },
  { id: "sec-10", label: "10. Registro do aceite" },
];

export default function TCLEPage() {
  const navigate = useNavigate();

  // Quem já tem código neste aparelho vai direto ao termo: a triagem não gera um segundo código
  const [etapa, setEtapa] = useState<"idade" | "termo">(() =>
    storage.get<string>(STORAGE_KEYS.PERSONAL_CODE) ? "termo" : "idade"
  );
  const codigoSalvo = storage.get<string>(STORAGE_KEYS.PERSONAL_CODE) || "";
  const rascunhoGate = (() => {
    try {
      const raw = sessionStorage.getItem("cs_tcle_gate_draft");
      return raw ? (JSON.parse(raw) as { faixa?: Faixa; letras?: string; dia?: string; mes?: string }) : {};
    } catch {
      return {};
    }
  })();
  const [faixa, setFaixa] = useState<Faixa>(() => (codigoSalvo ? "adulto" : rascunhoGate.faixa ?? null));
  const [letras, setLetras] = useState(() => (/^[A-Za-z]{3}\d{4}/.test(codigoSalvo) ? codigoSalvo.slice(0, 3) : rascunhoGate.letras ?? ""));
  const [dia, setDia] = useState(() => (/^[A-Za-z]{3}\d{4}/.test(codigoSalvo) ? codigoSalvo.slice(3, 5) : rascunhoGate.dia ?? ""));
  const [mes, setMes] = useState(() => (/^[A-Za-z]{3}\d{4}/.test(codigoSalvo) ? codigoSalvo.slice(5, 7) : rascunhoGate.mes ?? ""));
  const [codigoConfirmado, setCodigoConfirmado] = useState<string>(
    () => storage.get<string>(STORAGE_KEYS.PERSONAL_CODE) || ""
  );
  const [codigoCopiadoMsg, setCodigoCopiadoMsg] = useState("");
  const [gateError, setGateError] = useState("");
  const [aceitouTermo, setAceitouTermo] = useState(() => isStepComplete("tcle"));
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [tocOpen, setTocOpen] = useState(
    () => typeof window === "undefined" || window.matchMedia("(min-width: 901px)").matches
  );

  useEffect(() => {
    if (codigoConfirmado) return;
    try {
      sessionStorage.setItem("cs_tcle_gate_draft", JSON.stringify({ faixa, letras, dia, mes }));
    } catch {}
  }, [faixa, letras, dia, mes, codigoConfirmado]);

  const diaNum = Number(dia);
  const mesNum = Number(mes);
  const letrasOk = /^[A-Za-z]{3}$/.test(letras);
  const diaOk = /^\d{1,2}$/.test(dia) && diaNum >= 1 && diaNum <= 31;
  const mesOk = /^\d{1,2}$/.test(mes) && mesNum >= 1 && mesNum <= 12;

  const diaErroMsg = dia && !diaOk ? "Informe um dia de 01 a 31." : "";
  const mesErroMsg = mes && !mesOk ? "Informe um mês de 01 a 12." : "";

  const codigoValido = letrasOk && diaOk && mesOk;
  const codigoPreview = codigoValido
    ? `${letras.toUpperCase()}${String(diaNum).padStart(2, "0")}${String(mesNum).padStart(2, "0")}`
    : "";

  const padDiaOnBlur = () => {
    if (diaOk && dia.length === 1) {
      setDia(String(diaNum).padStart(2, "0"));
    }
  };

  const padMesOnBlur = () => {
    if (mesOk && mes.length === 1) {
      setMes(String(mesNum).padStart(2, "0"));
    }
  };

  const continuarIdade = async () => {
    // Código já criado nesta sessão: segue para o termo sem pedir outro ao servidor (não troca nem duplica)
    if (faixa === "adulto" && codigoConfirmado) {
      setGateError("");
      setEtapa("termo");
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }
    if (faixa !== "adulto" || !codigoValido) return;
    setLoading(true);
    setGateError("");
    try {
      const id = requireParticipant();
      let res: { success: boolean; code: string } | null = null;
      let lastErr: unknown = null;
      for (let attempt = 0; attempt < 3; attempt += 1) {
        try {
          res = await studyApi.setCode(id, codigoPreview);
          break;
        } catch (err) {
          lastErr = err;
          const m = err instanceof Error ? err.message : "";
          if (m === "Este participante já tem um código pessoal definido.") throw err;
          if (attempt < 2) await new Promise((r) => setTimeout(r, 500));
        }
      }
      if (!res) throw lastErr;
      const finalCode = res.code || codigoPreview;
      setCodigoConfirmado(finalCode);
      storage.set(STORAGE_KEYS.PERSONAL_CODE, finalCode);
      storage.set(STORAGE_KEYS.AGE_GROUP, "adulto");
      setEtapa("termo");
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : "";
      console.log("[TCLE setCode] falhou após tentativas:", msg || e);
      setGateError(
        msg === "Este participante já tem um código pessoal definido."
          ? "Este aparelho já está ligado a outro código pessoal. Se você já começou a participar, volte à página inicial e use “Retomar”. Se começou agora como nova pessoa, clique em Voltar e escolha “Começar do zero”."
          : (e as { status?: number } | null)?.status
          ? "Não foi possível guardar seu código pessoal agora. Toque em continuar de novo; se persistir, volte à página inicial e comece outra vez."
          : "Não foi possível guardar seu código pessoal. Verifique sua conexão e tente novamente."
      );
    } finally {
      setLoading(false);
    }
  };

  const copiarCodigo = async () => {
    if (!codigoConfirmado) return;
    setCodigoCopiadoMsg("");
    try {
      await navigator.clipboard.writeText(codigoConfirmado);
      setCodigoCopiadoMsg("Código copiado! Guarde em local seguro.");
    } catch {
      try {
        const ta = document.createElement("textarea");
        ta.value = codigoConfirmado;
        ta.setAttribute("readonly", "");
        ta.style.position = "fixed";
        ta.style.opacity = "0";
        document.body.appendChild(ta);
        ta.select();
        const ok = document.execCommand("copy");
        document.body.removeChild(ta);
        setCodigoCopiadoMsg(
          ok
            ? "Código copiado! Guarde em local seguro."
            : `Não foi possível copiar automaticamente. Anote manualmente: ${codigoConfirmado}`
        );
      } catch {
        setCodigoCopiadoMsg(`Não foi possível copiar automaticamente. Anote manualmente: ${codigoConfirmado}`);
      }
    }
  };

  const handleAccept = async () => {
    if (!aceitouTermo) return;
    setLoading(true);
    setError("");
    try {
      const id = requireParticipant();
      await studyApi.consent(id, "adulto");
      markStepComplete("tcle");
      navigate("/sociodemografico");
    } catch {
      setError("Erro ao registrar consentimento. Verifique sua conexão e tente novamente.");
    } finally {
      setLoading(false);
    }
  };

  if (etapa === "idade") {
    return (
      <StudyLayout currentStep="tcle" toolName="Consentimento" substepCurrent={1} substepTotal={2} substepLabel="Triagem" narrow>
        <div className="gate-wrap">
          <div className="study-card" style={{ display: "flex", flexDirection: "column", gap: "1.25rem" }}>
            <div>
              <span className="stage-pill">Antes de ler o termo</span>
              <h1 style={{ fontSize: "1.45rem", fontWeight: 700, margin: "0.7rem 0 0.35rem" }}>
                Confirmação de idade e código anônimo
              </h1>
              <p style={{ fontSize: "0.9rem", color: "var(--text-muted)", margin: 0, lineHeight: 1.55 }}>
                Esta verificação define sua elegibilidade e gera um código pessoal sem ligar sua participação ao seu nome.
              </p>
            </div>

            <div>
              <p style={{ fontSize: "0.92rem", fontWeight: 700, margin: "0 0 0.6rem" }}>Qual é a sua idade?</p>
              <div className="gate-grid">
                <button
                  type="button"
                  onClick={() => setFaixa("adulto")}
                  className={`gate-card ${faixa === "adulto" ? "is-selected" : ""}`}
                >
                  <div style={{ fontWeight: 700, fontSize: "0.98rem" }}>Tenho 18 anos ou mais</div>
                  <div style={{ fontSize: "0.8rem", color: "var(--text-muted)", marginTop: "0.25rem" }}>
                    Elegível para seguir ao TCLE
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setFaixa("menor")}
                  className={`gate-card ${faixa === "menor" ? "is-selected" : ""}`}
                >
                  <div style={{ fontWeight: 700, fontSize: "0.98rem" }}>Tenho menos de 18 anos</div>
                  <div style={{ fontSize: "0.8rem", color: "var(--text-muted)", marginTop: "0.25rem" }}>
                    Participação não disponível
                  </div>
                </button>
              </div>
            </div>

            {faixa === "menor" && (
              <div
                style={{
                  padding: "1rem",
                  borderRadius: "14px",
                  border: "1px solid var(--border-strong)",
                  background: "var(--surface-muted)",
                  fontSize: "0.9rem",
                  lineHeight: 1.6,
                }}
              >
                Muito obrigada pelo interesse. Esta pesquisa é destinada exclusivamente a pessoas com 18 anos ou mais, por isso não será possível participar. Você pode fechar esta janela.
              </div>
            )}

            {faixa === "adulto" && codigoConfirmado && (
              <div
                style={{
                  padding: "1.1rem",
                  borderRadius: "16px",
                  border: "1.5px solid var(--primary)",
                  background: "var(--primary-soft)",
                  fontSize: "0.9rem",
                  lineHeight: 1.55,
                }}
              >
                <div style={{ fontWeight: 700, fontSize: "0.96rem" }}>Seu código pessoal já foi criado</div>
                <div style={{ fontFamily: "monospace", fontSize: "1.25rem", fontWeight: 800, margin: "0.4rem 0" }}>{codigoConfirmado}</div>
                Ele continua o mesmo até o fim da participação. Toque em continuar para seguir ao termo.
              </div>
            )}

            {faixa === "adulto" && !codigoConfirmado && (
              <div
                style={{
                  padding: "1.1rem",
                  borderRadius: "16px",
                  border: "1.5px solid var(--primary)",
                  background: "var(--primary-soft)",
                  display: "flex",
                  flexDirection: "column",
                  gap: "0.85rem",
                }}
              >
                <div>
                  <div style={{ fontWeight: 700, fontSize: "0.96rem" }}>Crie seu código pessoal</div>
                  <p style={{ fontSize: "0.84rem", color: "var(--text-muted)", margin: "0.25rem 0 0", lineHeight: 1.55 }}>
                    <strong>Para que serve:</strong> este código é a única forma de encontrarmos seus dados se você quiser retomar a participação depois ou pedir a exclusão deles. Suas respostas não ficam ligadas ao seu nome. Guarde o código (por exemplo, tirando um print).
                  </p>
                  <p style={{ fontSize: "0.84rem", color: "var(--text-muted)", margin: "0.5rem 0 0", lineHeight: 1.55 }}>
                    Forme o código com as <strong>3 primeiras letras do seu primeiro nome</strong> +{" "}
                    <strong>dia (01 a 31) e mês (01 a 12) do nascimento</strong> (ex.: Maria, dia 7 de março {"->"} <strong>MAR0703</strong>). Se digitar só 1 número, o sistema completa o zero na frente automaticamente.
                  </p>
                </div>

                <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: "0.6rem" }}>
                  <input
                    type="text"
                    value={letras}
                    onChange={(e) => setLetras(e.target.value.replace(/[^A-Za-z]/g, "").slice(0, 3))}
                    placeholder="MAR"
                    maxLength={3}
                    aria-label="Três primeiras letras do primeiro nome"
                    style={{
                      padding: "0.75rem 0.5rem",
                      borderRadius: "12px",
                      border: "1.5px solid var(--border-strong)",
                      background: "var(--surface)",
                      color: "var(--text)",
                      textAlign: "center",
                      fontWeight: 700,
                      letterSpacing: "0.14em",
                      textTransform: "uppercase",
                      width: "100%",
                      boxSizing: "border-box",
                    }}
                  />
                  <input
                    type="text"
                    inputMode="numeric"
                    value={dia}
                    onChange={(e) => setDia(e.target.value.replace(/\D/g, "").slice(0, 2))}
                    onBlur={padDiaOnBlur}
                    placeholder="Dia (01 a 31)"
                    maxLength={2}
                    aria-label="Dia do nascimento"
                    style={{
                      padding: "0.75rem 0.5rem",
                      borderRadius: "12px",
                      border: `1.5px solid ${diaErroMsg ? "var(--danger)" : "var(--border-strong)"}`,
                      background: "var(--surface)",
                      color: "var(--text)",
                      textAlign: "center",
                      fontWeight: 700,
                      width: "100%",
                      boxSizing: "border-box",
                    }}
                  />
                  <input
                    type="text"
                    inputMode="numeric"
                    value={mes}
                    onChange={(e) => setMes(e.target.value.replace(/\D/g, "").slice(0, 2))}
                    onBlur={padMesOnBlur}
                    placeholder="Mês (01 a 12)"
                    maxLength={2}
                    aria-label="Mês do nascimento"
                    style={{
                      padding: "0.75rem 0.5rem",
                      borderRadius: "12px",
                      border: `1.5px solid ${mesErroMsg ? "var(--danger)" : "var(--border-strong)"}`,
                      background: "var(--surface)",
                      color: "var(--text)",
                      textAlign: "center",
                      fontWeight: 700,
                      width: "100%",
                      boxSizing: "border-box",
                    }}
                  />
                </div>

                {(diaErroMsg || mesErroMsg) && (
                  <p style={{ fontSize: "0.8rem", color: "var(--danger)", margin: 0, fontWeight: 600 }}>
                    {[diaErroMsg, mesErroMsg].filter(Boolean).join(" · ")}
                  </p>
                )}

                <p style={{ fontSize: "0.8rem", color: "var(--text-muted)", margin: 0, lineHeight: 1.5 }}>
                  {codigoValido ? (
                    <>
                      Base formatada: <strong>{codigoPreview}</strong>. Na próxima tela o sistema acrescenta 2 dígitos aleatórios para evitar códigos repetidos.
                    </>
                  ) : (
                    "Preencha os 3 campos (letras, dia 01 a 31 e mês 01 a 12) para continuar."
                  )}
                </p>
              </div>
            )}

            {gateError && (
              <div
                role="alert"
                style={{
                  padding: "0.85rem 1rem",
                  borderRadius: "12px",
                  border: "1px solid var(--danger)",
                  background: "var(--danger-soft)",
                  color: "var(--danger)",
                  fontSize: "0.86rem",
                  fontWeight: 600,
                }}
              >
                {gateError}
              </div>
            )}

            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "0.75rem", flexWrap: "wrap", paddingTop: "0.5rem", borderTop: "1px solid var(--border)" }}>
              <button type="button" onClick={() => navigate("/")} className="btn-secondary-pill">
                ← Voltar
              </button>
              <button
                type="button"
                onClick={continuarIdade}
                disabled={faixa !== "adulto" || (!codigoValido && !codigoConfirmado) || loading}
                className={`btn-primary ${faixa === "adulto" && codigoValido && !loading ? "is-ready" : ""}`}
              >
                {loading ? "Gerando código..." : "Continuar ao TCLE →"}
              </button>
            </div>
          </div>
        </div>
      </StudyLayout>
    );
  }

  return (
    <StudyLayout currentStep="tcle" toolName="TCLE" substepCurrent={2} substepTotal={2} substepLabel="Termo">
      <div className="tcle-shell">
        <aside className="tcle-aside" aria-label="Navegação do Termo">
          <button
            type="button"
            onClick={() => setTocOpen((v) => !v)}
            className="tcle-toc-toggle"
            aria-expanded={tocOpen}
            aria-label={tocOpen ? "Retrair seções do TCLE" : "Expandir seções do TCLE"}
          >
            <span>Seções do TCLE</span>
            <svg
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.4"
              strokeLinecap="round"
              strokeLinejoin="round"
              style={{
                transform: tocOpen ? "rotate(0deg)" : "rotate(180deg)",
                transition: "transform 0.2s ease",
              }}
              aria-hidden="true"
            >
              <polyline points="18 15 12 9 6 15" />
            </svg>
          </button>

          {tocOpen && (
            <nav style={{ display: "flex", flexDirection: "column", gap: "0.15rem", marginTop: "0.5rem" }}>
              {TOC_SECTIONS.map((s) => (
                <a key={s.id} href={`#${s.id}`} className="tcle-toc-link">
                  {s.label}
                </a>
              ))}
            </nav>
          )}

          {codigoConfirmado && (
            <div className="tcle-aside-center" style={{ marginTop: tocOpen ? "1rem" : "0.75rem", paddingTop: "0.9rem", borderTop: "1px solid var(--border)" }}>
              <div style={{ fontSize: "0.72rem", fontWeight: 700, color: "var(--text-subtle)", textTransform: "uppercase" }}>
                Seu código pessoal
              </div>
              <div style={{ fontSize: "1.12rem", fontWeight: 700, letterSpacing: "0.12em", fontFamily: "monospace", margin: "0.3rem 0 0.55rem" }}>
                {codigoConfirmado}
              </div>
              <button type="button" onClick={copiarCodigo} className="btn-secondary-pill" style={{ width: "100%", maxWidth: "280px", padding: "0.48rem 0.9rem", fontSize: "0.78rem", justifyContent: "center" }}>
                Copiar código
              </button>
              {codigoCopiadoMsg && (
                <p role="status" style={{ fontSize: "0.75rem", color: "var(--primary-strong)", margin: "0.4rem 0 0", lineHeight: 1.4 }}>
                  {codigoCopiadoMsg}
                </p>
              )}
            </div>
          )}

          <div className="pdf-bar tcle-aside-center" style={{ marginTop: "0.85rem" }}>
            <BotaoBaixarPDF href="/TCLE_versao_limpa_assinado.pdf" />
          </div>
        </aside>

        <article className="study-card" style={{ display: "flex", flexDirection: "column", gap: "1.35rem" }}>
          <header style={{ borderBottom: "1px solid var(--border)", paddingBottom: "1rem" }}>
            <h1 style={{ fontSize: "1.45rem", fontWeight: 700, margin: "0 0 0.35rem" }}>
              Termo de Consentimento Livre e Esclarecido (TCLE)
            </h1>
            <p style={{ fontSize: "0.86rem", color: "var(--text-muted)", margin: 0 }}>
              Para participantes com 18 anos ou mais · Resoluções CNS nº 466/2012 e nº 510/2016 · LGPD
            </p>
          </header>

          <div className="tcle-pills no-print">
            <div style={{ padding: "0.75rem", borderRadius: "12px", background: "var(--surface-muted)", border: "1px solid var(--border)" }}>
              <div style={{ fontSize: "0.7rem", fontWeight: 700, color: "var(--text-subtle)", textTransform: "uppercase" }}>Tempo médio</div>
              <div style={{ fontSize: "0.9rem", fontWeight: 700, marginTop: "0.15rem" }}>{TEMPO_ESTIMADO}</div>
            </div>
            <div style={{ padding: "0.75rem", borderRadius: "12px", background: "var(--surface-muted)", border: "1px solid var(--border)" }}>
              <div style={{ fontSize: "0.7rem", fontWeight: 700, color: "var(--text-subtle)", textTransform: "uppercase" }}>Identificação</div>
              <div style={{ fontSize: "0.9rem", fontWeight: 700, marginTop: "0.15rem" }}>Código sem nome</div>
            </div>
            <div style={{ padding: "0.75rem", borderRadius: "12px", background: "var(--surface-muted)", border: "1px solid var(--border)" }}>
              <div style={{ fontSize: "0.7rem", fontWeight: 700, color: "var(--text-subtle)", textTransform: "uppercase" }}>Ética</div>
              <div style={{ fontSize: "0.9rem", fontWeight: 700, marginTop: "0.15rem" }}>{STATUS_CEP_CURTO}</div>
            </div>
          </div>

          <div className="tcle-body" style={{ display: "flex", flexDirection: "column", gap: "1.35rem", fontSize: "0.92rem", lineHeight: 1.68 }}>
            <div id="sec-1">
              <Secao titulo="1. Apresentação da pesquisa">
                <p>
                  Você está sendo convidado(a) a participar, de forma voluntária, da pesquisa intitulada{" "}
                  <em>“{TITULO_PESQUISA}”</em>, desenvolvida por {PESQUISADORA.nome}, mestranda do Programa de
                  Pós-Graduação em Psicobiologia da Universidade de São Paulo, Ribeirão Preto, sob orientação do{" "}
                  {PESQUISADORA.orientador}.
                </p>
                <p>Antes de decidir sobre sua participação, leia atentamente as informações abaixo. Em caso de dúvida, não hesite em perguntar.</p>
              </Secao>
            </div>

            <div id="sec-2">
              <Secao titulo="2. Objetivo da pesquisa">
                <p>
                  Esta pesquisa tem como objetivo investigar a relação entre comportamentos de busca de informações
                  de saúde na internet (cybercondria), a ansiedade, a autoeficácia e os processos de tomada de
                  decisão em pessoas com 18 anos ou mais. Busca-se compreender de que forma o uso excessivo ou ansioso
                  de fontes digitais de saúde pode influenciar julgamentos e escolhas cotidianas.
                </p>
              </Secao>
            </div>

            <div id="sec-3">
              <Secao titulo="3. Procedimentos">
                <p>
                  Podem participar pessoas com 18 anos ou mais. A participação ocorre exclusivamente online, na
                  plataforma do estudo, em seu próprio dispositivo.
                </p>
                <p>
                  Caso concorde em participar, você realizará as etapas abaixo em uma única sessão online, na plataforma
                  Cybercondria &amp; Tomada de Decisão.
                </p>
                <Lista
                  itens={[
                    "Criação de um código pessoal, formado pelas três primeiras letras do seu primeiro nome e pelo dia e mês do seu nascimento, escolhidos em uma lista (exemplo: para Maria, nascida em 7 de março, MAR0703). O código não identifica você, mas permite localizar suas respostas caso você peça a exclusão dos dados e, se você autorizar, relacioná-las a uma eventual participação futura.",
                    "Questionário sociodemográfico, com informações como idade, gênero, cor ou raça, religião, escolaridade, ocupação, estado civil, renda familiar aproximada, estado onde mora, acesso à saúde (SUS ou plano privado), condições de saúde e diagnósticos autorrelatados, uso de medicamentos e hábitos de uso da internet para buscar informações de saúde.",
                    "Cyberchondria Severity Scale (CSS-33), escala de 33 itens sobre a busca de informações de saúde na internet e as reações a essa busca.",
                    "Escala de Transtorno de Ansiedade Generalizada (GAD-7), escala de 7 itens sobre sintomas de ansiedade sentidos nas últimas duas semanas.",
                    "General Self-Efficacy Scale (GSE), escala de 10 itens sobre a confiança na própria capacidade de lidar com desafios.",
                    "Iowa Gambling Task (IGT), tarefa no computador em que você faz 100 escolhas entre quatro baralhos de cartas, com dinheiro fictício, tentando ganhar o máximo possível. Não envolve dinheiro real. Durante esta tarefa, a plataforma registra o tempo que você leva para escolher em cada rodada e o movimento do cursor do mouse sobre os baralhos antes da escolha, para fins de análise da tomada de decisão.",
                  ]}
                />
                <p>
                  O tempo estimado de participação é de aproximadamente <strong>{TEMPO_ESTIMADO}</strong>. Não há
                  respostas certas ou erradas. Responda com honestidade, de acordo com sua realidade.
                </p>
              </Secao>
            </div>

            <div id="sec-4">
              <Secao titulo="4. Riscos e desconfortos">
                <p>
                  Esta pesquisa apresenta riscos mínimos. Algumas perguntas tratam de sua saúde, de preocupações
                  com saúde e de sintomas de ansiedade, o que pode gerar leve desconforto emocional. A tarefa do IGT
                  também pode causar cansaço ou frustração, por envolver perdas fictícias. Você pode pausar ou
                  interromper sua participação a qualquer momento, sem prejuízo, e pode deixar de responder a
                  qualquer pergunta.
                </p>
                <p>
                  Caso sinta desconforto após participar, você pode entrar em contato com a equipe de pesquisa pelo e-mail{" "}
                  {PESQUISADORA.email}, respondido em até 3 (três) dias úteis. A equipe não realiza atendimento psicológico
                  ou psiquiátrico, mas fará o acolhimento por e-mail e o encaminhamento a um serviço de saúde.
                </p>
                <p>
                  Ao final da participação, as pessoas cujas respostas no questionário de ansiedade (GAD-7) indicarem
                  sintomas em nível moderado ou superior receberão, na tela final, uma orientação para procurar avaliação
                  profissional, com a indicação de serviços gratuitos, como a Unidade Básica de Saúde (UBS) de referência da
                  sua residência e o Centro de Psicologia Aplicada da FFCLRP-USP. Essa orientação não constitui
                  diagnóstico. O atendimento nesses serviços depende da disponibilidade de vagas e da demanda de cada
                  serviço, não cabendo à equipe de pesquisa garanti-lo. Em situação de urgência, procure o serviço de saúde
                  mais próximo.
                </p>
                <p>
                  Por se tratar de pesquisa online, existe também um risco, embora pequeno, de violação dos dados
                  devido às limitações das tecnologias utilizadas (ver seção 7). Para reduzir esse risco, os dados são armazenados
                  em ambiente protegido por senha, com acesso restrito à equipe de pesquisa.
                </p>
                <p>Não há coleta de amostras biológicas, nem qualquer procedimento invasivo.</p>
              </Secao>
            </div>

            <div id="sec-5">
              <Secao titulo="5. Benefícios">
                <p>
                  Sua participação contribuirá para a produção de conhecimento científico sobre saúde digital e
                  comportamento humano. Os resultados desta pesquisa poderão subsidiar intervenções e políticas de
                  saúde pública relacionadas ao uso responsável da internet para fins de saúde. Não há benefício
                  direto e imediato para o(a) participante.
                </p>
              </Secao>
            </div>

            <div id="sec-6">
              <Secao titulo="6. Voluntariedade e direito de recusa">
                <p>
                  Sua participação é totalmente voluntária. Você tem plena liberdade para recusar-se a participar ou
                  para retirar seu consentimento em qualquer fase da pesquisa, sem que isso acarrete qualquer
                  penalidade, prejuízo ou constrangimento. Você dispõe de tempo para refletir sobre a participação e
                  pode consultar outras pessoas antes de decidir.
                </p>
                <p>
                  Para solicitar a exclusão de seus dados após o preenchimento, basta enviar um e-mail para{" "}
                  {PESQUISADORA.email} informando seu desejo e o seu código pessoal
                  {codigoConfirmado && (
                    <> (nesta sessão: <strong>{codigoConfirmado}</strong>)</>
                  )}
                  . Com o código, a pesquisadora localizará e excluirá suas respostas. Sem ele, como as respostas não são
                  ligadas a nome ou a outro dado de identificação, poderá não ser possível localizar o seu questionário
                  individual. Nesse caso, a pesquisadora esclarecerá a impossibilidade técnica de exclusão dos dados.
                </p>
              </Secao>
            </div>

            <div id="sec-7">
              <Secao titulo="7. Confidencialidade e sigilo">
                <p>
                  Todas as informações fornecidas são confidenciais. Os dados serão analisados de forma agregada e nenhuma
                  informação que permita sua identificação pessoal será divulgada. As respostas são codificadas por um
                  número de identificação. Os arquivos com os dados brutos serão armazenados em ambiente protegido por
                  senha, com acesso restrito à equipe de pesquisa, e mantidos por um período mínimo de 5 (cinco) anos,
                  conforme a Resolução CNS n.º 510/2016.
                </p>
                <p>
                  <strong>Limites da confidencialidade em ambiente virtual.</strong> As respostas são transmitidas
                  pela internet e armazenadas em servidores de empresas terceiras que oferecem os serviços de
                  hospedagem da plataforma e de banco de dados. A equipe de pesquisa adota medidas de segurança, como
                  conexão criptografada, acesso restrito por senha e separação entre as respostas e eventuais dados de
                  contato. Ainda assim, por se tratar de ambiente virtual, não é possível garantir sigilo absoluto,
                  havendo risco de acesso indevido ou violação dos dados, situação que, caso ocorra, será comunicada
                  aos participantes e ao Comitê de Ética. Para maior privacidade, recomenda-se responder em um
                  dispositivo pessoal e fechar o navegador ao terminar.
                </p>
                <p>
                  Ao final desta página, você poderá, se quiser, informar nome e e-mail para receber um resumo dos
                  resultados quando forem publicados. Essas informações são opcionais, ficam guardadas separadamente das
                  respostas, sem ligação com elas, e serão usadas apenas para o envio do resumo.
                </p>
                <p>
                  <strong>Contato para pesquisas futuras (opcional).</strong> Ao final, você poderá autorizar, em campo
                  específico e não obrigatório, que a equipe entre em contato futuramente para convidá-lo(a) a participar de
                  novas pesquisas sobre o tema. Nesse caso, serão solicitados nome e e-mail ou telefone, armazenados
                  separadamente das respostas. A autorização não obriga a participar: qualquer pesquisa futura terá
                  aprovação ética e termo de consentimento próprios. Você pode retirar essa autorização a qualquer momento
                  pelo e-mail do projeto.
                </p>
                <p>
                  A plataforma também registra automaticamente informações técnicas de acesso, como o tipo de dispositivo e
                  o navegador utilizados, que servem apenas para verificar o funcionamento do sistema.
                </p>
                <p>
                  As perguntas sobre cor ou raça, sobre religião e sobre saúde (condições de saúde, diagnósticos e
                  uso de medicamentos) são consideradas dados sensíveis pela Lei Geral de Proteção de Dados (Lei n.º
                  13.709/2018). As perguntas sobre cor ou raça e religião são usadas apenas para descrever o perfil
                  da amostra participante, e não fazem parte das hipóteses desta pesquisa sobre cybercondria,
                  ansiedade, autoeficácia ou tomada de decisão. As perguntas sobre saúde servem para descrever a
                  amostra e para aplicar os critérios de exclusão da pesquisa. Você pode escolher a opção “Prefiro
                  não informar” ou “Prefiro não responder” em qualquer uma delas, sem qualquer prejuízo à sua
                  participação.
                </p>
              </Secao>
            </div>

            <div id="sec-8">
              <Secao titulo="8. Ressarcimento e indenização">
                <p>
                  A participação nesta pesquisa não acarretará custos, nem haverá qualquer gratificação financeira.
                  Em caso de despesas necessárias decorrentes da pesquisa, você será devidamente ressarcido pela
                  pesquisadora responsável, mediante comprovação, como determina a Resolução CNS n.º 466/2012. Você
                  também terá direito à indenização, caso sofra eventuais danos decorrentes da sua participação na
                  pesquisa.
                </p>
              </Secao>
            </div>

            <div id="sec-9">
              <Secao titulo="9. Contatos">
                <p>
                  Para informações, dúvidas ou solicitações relacionadas à pesquisa, entre em contato com a pesquisadora.{" "}
                  {TEXTO_CEP_DUVIDAS}
                </p>
                <Contatos />
                <p>
                  Instituição: Faculdade de Filosofia, Ciências e Letras de Ribeirão Preto (FFCLRP), USP. Endereço: Av.
                  Bandeirantes, 3900, Monte Alegre, Ribeirão Preto, SP, CEP 14040-901.
                </p>
                <p style={{ fontSize: "0.78rem", color: "var(--text-subtle)" }}>
                  CONEP (Comissão Nacional de Ética em Pesquisa): SEPN 510, Norte, Bloco A, 3º Andar, Ed. Ex-INAN,
                  Brasília-DF. CEP: 70750-521. Tel.: (61) 3315-5878/5879.
                </p>
              </Secao>
            </div>

            <div id="sec-10">
              <Secao titulo="10. Registro do consentimento">
                <p>
                  Por se tratar de pesquisa online, o consentimento será registrado digitalmente. Ao clicar no botão de aceite na página da pesquisa, você
                  estará manifestando seu consentimento para participar, de forma voluntária, após a leitura das informações
                  contidas neste Termo. Caso não concorde, apenas feche a página em seu navegador.
                </p>
                <p>Este Termo pode ser baixado em PDF pelo botão disponível na página da pesquisa, para impressão ou guarda.</p>
                <p>Este documento foi elaborado em conformidade com as Resoluções CNS n.º 466/2012 e 510/2016.</p>
                <div style={{ paddingTop: "0.25rem" }}>
                  <BotaoBaixarPDF href="/TCLE_versao_limpa_assinado.pdf" />
                </div>
              </Secao>
            </div>
          </div>

          <div
            className="tcle-accept-card no-print"
            style={{
              marginTop: "0.5rem",
              padding: "1.15rem",
              borderRadius: "16px",
              border: "1.5px solid var(--border-strong)",
              background: "var(--surface-muted)",
              display: "flex",
              flexDirection: "column",
              gap: "1rem",
            }}
          >
            <label style={{ display: "flex", alignItems: "flex-start", gap: "0.75rem", cursor: "pointer", fontSize: "0.9rem", lineHeight: 1.5 }}>
              <input
                type="checkbox"
                checked={aceitouTermo}
                onChange={(e) => setAceitouTermo(e.target.checked)}
                style={{ width: "18px", height: "18px", marginTop: "0.2rem", accentColor: "var(--ready)" }}
              />
              <span>
                Declaro que li as informações deste Termo de Consentimento Livre e Esclarecido (TCLE), esclareci minhas dúvidas e aceito participar voluntariamente desta pesquisa.
              </span>
            </label>

            {error && (
              <div
                role="alert"
                style={{
                  padding: "0.75rem 0.95rem",
                  borderRadius: "10px",
                  border: "1px solid var(--danger)",
                  background: "var(--danger-soft)",
                  color: "var(--danger)",
                  fontSize: "0.84rem",
                  fontWeight: 600,
                }}
              >
                {error}
              </div>
            )}

            <div style={{ display: "flex", flexDirection: "column", gap: "0.6rem" }}>
              <button
                type="button"
                onClick={handleAccept}
                disabled={!aceitouTermo || loading}
                className={`btn-primary ${aceitouTermo && !loading ? "is-ready" : ""}`}
                style={{ width: "100%" }}
              >
                {loading ? "Registrando aceite..." : "SIM, ACEITO PARTICIPAR →"}
              </button>
              <button type="button" onClick={() => setEtapa("idade")} className="btn-secondary-pill" style={{ alignSelf: "center" }}>
                ← Voltar
              </button>
            </div>
          </div>
        </article>
      </div>
    </StudyLayout>
  );
}
