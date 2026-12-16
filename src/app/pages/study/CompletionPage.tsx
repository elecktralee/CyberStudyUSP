import React, { useEffect, useState } from "react";
import { STUDY_STEPS, StudyLayout } from "../../components/StudyLayout";
import { PESQUISADORA, STATUS_CEP } from "../../config/study";
import { studyApi } from "../../utils/api";
import { isValidEmail, submitContact } from "../../utils/contact";
import { buildInviteCardAsset, type InviteCardAsset } from "../../utils/inviteCardCanvas";
import {
  buildAnonymousBackupJson,
  flushPendingSync,
  getPendingSync,
  type PendingSyncItem,
} from "../../utils/pendingSync";
import {
  clearStudyData,
  getParticipantId,
  STORAGE_KEYS,
  storage,
} from "../../utils/storage";

const SHARE_TEXT =
  "Você sente algo estranho e a primeira coisa que faz é pesquisar na internet? Participe da pesquisa Cybercondria e Tomada de Decisão (USP):";

type SubmitState = "idle" | "submitting" | "done" | "error";

export default function CompletionPage() {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [summaryOptin, setSummaryOptin] = useState(false);
  const [futureOptin, setFutureOptin] = useState(false);
  const [state, setState] = useState<SubmitState>("idle");
  const [errorMsg, setErrorMsg] = useState("");

  const [gad7NeedsSupport] = useState<boolean>(() =>
    Boolean(storage.get<boolean>(STORAGE_KEYS.GAD7_SUPPORT))
  );
  const [personalCode] = useState<string>(
    () => storage.get<string>(STORAGE_KEYS.PERSONAL_CODE) || ""
  );
  const [codeCopyMsg, setCodeCopyMsg] = useState("");
  const [participantIdSnapshot] = useState<string>(() => getParticipantId() || "");

  const [pendingItems, setPendingItems] = useState<PendingSyncItem[]>(() =>
    getPendingSync(getParticipantId())
  );
  const [syncingPending, setSyncingPending] = useState(false);
  const [syncStatusMsg, setSyncStatusMsg] = useState("");

  const [shareMsg, setShareMsg] = useState("");
  const [sharingCard, setSharingCard] = useState(false);
  const [fallbackAsset, setFallbackAsset] = useState<InviteCardAsset | null>(null);
  const [stepsExpanded, setStepsExpanded] = useState<boolean>(() =>
    typeof window !== "undefined" ? window.innerWidth >= 880 : true
  );

  const anyOptin = summaryOptin || futureOptin;
  const shareUrl = typeof window !== "undefined" ? `${window.location.origin}/?src=indicacao` : "";
  const fullInviteText = `${SHARE_TEXT} ${shareUrl}`;

  // Pré-gera o card 900x1030, marca sessao concluida e remove rascunhos locais se sincronizado
  useEffect(() => {
    const pid = getParticipantId();
    // Só conclui quem terminou o IGT: link direto para /conclusao no meio da sessão não pode marcar tudo como feito
    const stepsNow = storage.get<string[]>(STORAGE_KEYS.COMPLETED_STEPS) || [];
    if (!pid || (!stepsNow.includes("igt") && !storage.get<boolean>(STORAGE_KEYS.SESSION_COMPLETED))) return;
    storage.set(STORAGE_KEYS.SESSION_COMPLETED, true);
    storage.set(STORAGE_KEYS.COMPLETED_STEPS, ["tcle", "socio", "css33", "gad7", "gse", "igt"]);
    if (getPendingSync(pid).length === 0) {
      [
        STORAGE_KEYS.SOCIO,
        STORAGE_KEYS.CSS33,
        STORAGE_KEYS.GAD7,
        STORAGE_KEYS.GSE,
        STORAGE_KEYS.IGT_TRIALS,
        STORAGE_KEYS.IGT_DECK_INDEXES,
        STORAGE_KEYS.IGT_BALANCE,
      ].forEach((k) => storage.remove(k));
    }
    buildInviteCardAsset().catch((err) => {
      console.warn("Pré-geração do card de convite falhou:", err);
    });
  }, []);

  function copyTextRobust(text: string): Promise<boolean> {
    if (navigator.clipboard?.writeText) {
      return navigator.clipboard
        .writeText(text)
        .then(() => true)
        .catch(() => execCommandCopy(text));
    }
    return Promise.resolve(execCommandCopy(text));
  }

  function execCommandCopy(text: string): boolean {
    try {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.setAttribute("readonly", "");
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand("copy");
      document.body.removeChild(ta);
      return ok;
    } catch {
      return false;
    }
  }

  async function handleCopyCode() {
    if (!personalCode) return;
    setCodeCopyMsg("");
    const ok = await copyTextRobust(personalCode);
    setCodeCopyMsg(
      ok
        ? "Código copiado! Guarde em local seguro."
        : `Não foi possível copiar automaticamente. Anote manualmente: ${personalCode}`
    );
  }

  function trackShare(shareType: "link" | "image" | "image_download" | "link_fallback") {
    const pid = getParticipantId() || participantIdSnapshot;
    if (!pid) return;
    studyApi.recordShare(pid, shareType).catch((err) => {
      console.warn("Falha ao registrar métrica de compartilhamento:", err);
    });
  }

  async function handleCopyLink() {
    setShareMsg("");
    const ok = await copyTextRobust(fullInviteText);
    if (ok) trackShare("link");
    setShareMsg(
      ok
        ? "Link e mensagem de convite copiados!"
        : `Não foi possível copiar automaticamente. Copie manualmente: ${shareUrl}`
    );
  }

  async function handleShareCard() {
    setSharingCard(true);
    setShareMsg("");
    setFallbackAsset(null);

    try {
      const asset = await buildInviteCardAsset();
      const nav = navigator as Navigator & {
        canShare?: (data?: ShareData) => boolean;
      };

      if (nav.share && asset.file && (!nav.canShare || nav.canShare({ files: [asset.file] }))) {
        try {
          await nav.share({
            files: [asset.file],
            title: "Cybercondria e Tomada de Decisão (USP)",
            text: fullInviteText,
          });
          trackShare("image");
          setShareMsg("Card compartilhado!");
          return;
        } catch (err: unknown) {
          if (err instanceof Error && err.name === "AbortError") {
            return;
          }
          // Se o compartilhamento com arquivo falhou neste dispositivo, tenta link apenas ou abre fallback
        }
      }

      if (nav.share) {
        try {
          await nav.share({
            title: "Cybercondria e Tomada de Decisão (USP)",
            text: SHARE_TEXT,
            url: shareUrl,
          });
          trackShare("link_fallback");
          setShareMsg("Convite compartilhado! Você também pode baixar a imagem abaixo.");
          setFallbackAsset(asset);
          return;
        } catch (err: unknown) {
          if (err instanceof Error && err.name === "AbortError") {
            return;
          }
        }
      }

      setFallbackAsset(asset);
      setShareMsg("Este navegador não abre compartilhamento direto. Salve a imagem ou copie o texto abaixo.");
    } catch {
      setShareMsg(`Não foi possível preparar a imagem agora. Você pode compartilhar o link: ${shareUrl}`);
    } finally {
      setSharingCard(false);
    }
  }

  function handleDownloadPng() {
    if (!fallbackAsset) return;
    trackShare("image_download");
    const url = URL.createObjectURL(fallbackAsset.blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "convite-pesquisa-cibercondria.png";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  async function handleRetryPendingSync() {
    const pid = getParticipantId();
    if (!pid) {
      setSyncStatusMsg("Sessão local sem identificador. Use o botão ao lado para baixar a cópia anônima em JSON.");
      return;
    }

    setSyncingPending(true);
    setSyncStatusMsg("");
    const result = await flushPendingSync(pid);
    setPendingItems(getPendingSync(pid));
    setSyncingPending(false);

    if (result.remaining === 0) {
      clearStudyData(true);
      setSyncStatusMsg("Todas as etapas pendentes foram enviadas com sucesso ao servidor!");
    } else {
      setSyncStatusMsg(
        `Enviadas ${result.synced} etapa(s), mas ainda restam ${result.remaining}. Tente novamente ou baixe a cópia local.`
      );
    }
  }

  function handleDownloadBackupJson() {
    const jsonText = buildAnonymousBackupJson(personalCode);
    const blob = new Blob([jsonText], { type: "application/json;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `backup-anonimo-${personalCode || "pesquisa"}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  async function handleSubmitContact(e: React.FormEvent) {
    e.preventDefault();
    if (!isValidEmail(email)) {
      setErrorMsg("Informe um e-mail válido para contato.");
      setState("idle");
      return;
    }

    setErrorMsg("");
    setState("submitting");
    try {
      // Registro separado em study_contacts, sem vínculo com código ou respostas
      await submitContact({
        name,
        email,
        summary_optin: summaryOptin,
        future_optin: futureOptin,
      });
      setState("done");
      if (getPendingSync(getParticipantId()).length === 0) {
        clearStudyData(true);
      }
    } catch {
      setState("error");
      setErrorMsg(
        "Não foi possível registrar seu contato agora. Tente novamente; se continuar falhando, seus dados de contato não foram gravados."
      );
    }
  }

  return (
    <StudyLayout currentStep="igt" toolName="Conclusão" substepCurrent={6} substepTotal={6} substepLabel="Finalizada">
      <div className="end-shell">
        <aside className="end-aside">
          {personalCode && (
            <div className="code-card">
              <div style={{ fontSize: "0.72rem", fontWeight: 700, color: "var(--primary-strong)", textTransform: "uppercase" }}>
                Seu código pessoal único
              </div>
              <div
                style={{
                  fontSize: "1.35rem",
                  fontWeight: 700,
                  fontFamily: "monospace",
                  letterSpacing: "0.14em",
                  margin: "0.35rem 0",
                }}
              >
                {personalCode}
              </div>
              <p style={{ fontSize: "0.78rem", color: "var(--text-muted)", lineHeight: 1.5, margin: "0 0 0.75rem" }}>
                Guarde este código caso queira solicitar a exclusão dos seus dados pelo e-mail da pesquisadora.
              </p>
              <button
                type="button"
                onClick={handleCopyCode}
                className="btn-secondary-pill"
                style={{ width: "100%", padding: "0.5rem 0.85rem", fontSize: "0.8rem" }}
              >
                Copiar código
              </button>
              {codeCopyMsg && (
                <p role="status" style={{ fontSize: "0.76rem", color: "var(--primary-strong)", margin: "0.45rem 0 0" }}>
                  {codeCopyMsg}
                </p>
              )}
            </div>
          )}

          <div className="study-card" style={{ padding: "1.05rem" }}>
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: "0.5rem",
                marginBottom: stepsExpanded ? "0.6rem" : 0,
              }}
            >
              <span style={{ fontSize: "0.75rem", fontWeight: 700, color: "var(--ready)", textTransform: "uppercase" }}>
                6 de 6 etapas concluídas
              </span>
              <button
                type="button"
                onClick={() => setStepsExpanded((v) => !v)}
                aria-expanded={stepsExpanded}
                style={{
                  background: "var(--surface-muted)",
                  border: "1px solid var(--border)",
                  borderRadius: "999px",
                  padding: "0.24rem 0.65rem",
                  fontSize: "0.72rem",
                  fontWeight: 700,
                  color: "var(--text-muted)",
                  cursor: "pointer",
                }}
              >
                {stepsExpanded ? "Recolher ▴" : "Ver etapas ▾"}
              </button>
            </div>
            {stepsExpanded && (
              <div style={{ display: "flex", flexDirection: "column", gap: "0.45rem" }}>
                {STUDY_STEPS.map((st, idx) => (
                  <div
                    key={st.key}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      fontSize: "0.83rem",
                      padding: "0.42rem 0.65rem",
                      borderRadius: "10px",
                      background: "var(--surface-muted)",
                      border: "1px solid var(--border)",
                    }}
                  >
                    <span>
                      {idx + 1}. {st.label}
                    </span>
                    <span style={{ color: "var(--ready)", fontWeight: 700 }}>✓</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </aside>

        <div className="end-main" style={{ display: "flex", flexDirection: "column", gap: "1.25rem" }}>
          <section className="study-card">
            <span className="stage-pill" style={{ background: "var(--ready-soft)", color: "var(--ready)" }}>
              Participação finalizada
            </span>
            <h1 style={{ fontSize: "1.65rem", fontWeight: 700, margin: "0.7rem 0 0.45rem" }}>
              Muito obrigada pela sua participação!
            </h1>
            <p style={{ fontSize: "0.95rem", color: "var(--text-muted)", lineHeight: 1.6, margin: 0 }}>
              Você concluiu todas as etapas do estudo sobre <strong>Cybercondria e Tomada de Decisão</strong>. Suas respostas contribuem diretamente para o conhecimento científico sobre saúde digital no Brasil.
            </p>
          </section>

          {pendingItems.length > 0 && (
            <section
              className="end-pending"
              aria-label="Pendência de envio local"
              style={{
                padding: "1.2rem",
                borderRadius: "18px",
                border: "1.5px solid var(--warning)",
                background: "var(--warning-soft)",
                display: "flex",
                flexDirection: "column",
                gap: "0.75rem",
              }}
            >
              <div style={{ fontWeight: 700, fontSize: "0.98rem" }}>
                Dados aguardando sincronização ({pendingItems.length} etapa{pendingItems.length > 1 ? "s" : ""})
              </div>
              <p style={{ fontSize: "0.86rem", margin: 0, lineHeight: 1.55 }}>
                Uma oscilação de internet impediu o envio imediato de parte das respostas, mas elas foram preservadas neste aparelho.
              </p>
              <div style={{ display: "flex", gap: "0.6rem", flexWrap: "wrap" }}>
                <button
                  type="button"
                  onClick={handleRetryPendingSync}
                  disabled={syncingPending}
                  className="btn-primary is-ready"
                  style={{ fontSize: "0.84rem", padding: "0.65rem 1.05rem" }}
                >
                  {syncingPending ? "Enviando..." : "Tentar enviar agora"}
                </button>
                <button
                  type="button"
                  onClick={handleDownloadBackupJson}
                  className="btn-secondary-pill"
                  style={{ fontSize: "0.84rem" }}
                >
                  Baixar cópia anônima (.json)
                </button>
              </div>
              {syncStatusMsg && (
                <p role="status" style={{ fontSize: "0.82rem", fontWeight: 600, margin: 0 }}>
                  {syncStatusMsg}
                </p>
              )}
            </section>
          )}

          {gad7NeedsSupport && (
            <section className="care-card" aria-label="Orientação de acolhimento e cuidado">
              <h2 style={{ fontSize: "1.1rem", fontWeight: 700, margin: "0 0 0.5rem" }}>
                Orientação de acolhimento e cuidado
              </h2>
              <p style={{ fontSize: "0.9rem", lineHeight: 1.6, margin: "0 0 0.85rem", color: "var(--text-muted)" }}>
                Suas respostas na escala de ansiedade (GAD-7) indicam sintomas que merecem atenção.{" "}
                <strong>Este retorno não constitui diagnóstico clínico.</strong>
              </p>

              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: "0.75rem", marginBottom: "0.85rem" }}>
                <div style={{ padding: "0.85rem", borderRadius: "12px", background: "var(--surface)", border: "1px solid var(--border)" }}>
                  <div style={{ fontWeight: 700, fontSize: "0.88rem" }}>Unidade Básica de Saúde (UBS) de referência</div>
                  <p style={{ fontSize: "0.8rem", color: "var(--text-muted)", margin: "0.3rem 0 0", lineHeight: 1.5 }}>
                    Procure a UBS mais próxima da sua residência para avaliação e acolhimento gratuito pelo SUS.
                  </p>
                </div>

                <div style={{ padding: "0.85rem", borderRadius: "12px", background: "var(--surface)", border: "1px solid var(--border)" }}>
                  <div style={{ fontWeight: 700, fontSize: "0.88rem" }}>Centro de Psicologia Aplicada (CPA) · FFCLRP-USP</div>
                  <p style={{ fontSize: "0.8rem", color: "var(--text-muted)", margin: "0.3rem 0 0", lineHeight: 1.5 }}>
                    Serviço-escola gratuito vinculado à Universidade de São Paulo (Ribeirão Preto).
                  </p>
                </div>
              </div>

              <p style={{ fontSize: "0.82rem", color: "var(--text-muted)", lineHeight: 1.58, margin: 0 }}>
                O atendimento nesses serviços depende da disponibilidade de vagas e demanda de cada local, não cabendo à equipe de pesquisa garanti-lo.{" "}
                <strong>Em situação de urgência, procure o serviço de saúde mais próximo.</strong> Caso precise de orientação sobre encaminhamentos disponíveis, escreva para{" "}
                <a href={`mailto:${PESQUISADORA.email}`} style={{ color: "var(--primary-strong)", fontWeight: 600 }}>
                  {PESQUISADORA.email}
                </a>{" "}
                (prazo de resposta: {PESQUISADORA.prazoResposta}). A equipe não realiza atendimento clínico.
              </p>
            </section>
          )}

          <section className="study-card optin-box">
            <h2 style={{ fontSize: "1.1rem", fontWeight: 700, margin: "0 0 0.4rem" }}>
              Contato opcional (separado das suas respostas)
            </h2>
            <p style={{ fontSize: "0.84rem", color: "var(--text-muted)", margin: "0 0 0.9rem", lineHeight: 1.55 }}>
              Se desejar receber o resumo dos resultados ou convites para estudos futuros do laboratório, marque abaixo. Esse registro fica separado do estudo e nunca é ligado ao seu código.
            </p>

            <div style={{ display: "flex", flexDirection: "column", gap: "0.6rem" }}>
              <label style={{ display: "flex", alignItems: "flex-start", gap: "0.65rem", cursor: "pointer", fontSize: "0.9rem" }}>
                <input
                  type="checkbox"
                  checked={summaryOptin}
                  onChange={(e) => {
                    setSummaryOptin(e.target.checked);
                    if (state === "done") setState("idle");
                  }}
                  style={{ width: "17px", height: "17px", marginTop: "0.18rem", accentColor: "var(--primary)" }}
                />
                <span>Quero receber o resumo geral dos resultados quando o estudo for concluído</span>
              </label>

              <label style={{ display: "flex", alignItems: "flex-start", gap: "0.65rem", cursor: "pointer", fontSize: "0.9rem" }}>
                <input
                  type="checkbox"
                  checked={futureOptin}
                  onChange={(e) => {
                    setFutureOptin(e.target.checked);
                    if (state === "done") setState("idle");
                  }}
                  style={{ width: "17px", height: "17px", marginTop: "0.18rem", accentColor: "var(--primary)" }}
                />
                <span>Aceito receber convite para pesquisas futuras do laboratório (com TCLE próprio)</span>
              </label>
            </div>

            {anyOptin && (
              <form onSubmit={handleSubmitContact} noValidate style={{ marginTop: "1rem", display: "flex", flexDirection: "column", gap: "0.75rem" }}>
                <div>
                  <label htmlFor="contact-name" style={{ display: "block", fontSize: "0.82rem", fontWeight: 600, marginBottom: "0.3rem" }}>
                    Nome (opcional)
                  </label>
                  <input
                    id="contact-name"
                    type="text"
                    value={name}
                    onChange={(e) => {
                      setName(e.target.value);
                      if (state === "done") setState("idle");
                    }}
                    placeholder="Como prefere ser chamado(a)"
                    style={{
                      width: "100%",
                      padding: "0.72rem 0.9rem",
                      borderRadius: "12px",
                      border: "1.5px solid var(--border-strong)",
                      background: "var(--surface-muted)",
                      color: "var(--text)",
                      boxSizing: "border-box",
                    }}
                  />
                </div>

                <div>
                  <label htmlFor="contact-email" style={{ display: "block", fontSize: "0.82rem", fontWeight: 600, marginBottom: "0.3rem" }}>
                    E-mail para contato
                  </label>
                  <input
                    id="contact-email"
                    type="email"
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      if (state === "done") setState("idle");
                    }}
                    placeholder="voce@exemplo.com"
                    required
                    style={{
                      width: "100%",
                      padding: "0.72rem 0.9rem",
                      borderRadius: "12px",
                      border: "1.5px solid var(--border-strong)",
                      background: "var(--surface-muted)",
                      color: "var(--text)",
                      boxSizing: "border-box",
                    }}
                  />
                </div>

                {errorMsg && (
                  <p role="alert" style={{ color: "var(--danger)", fontSize: "0.84rem", fontWeight: 600, margin: 0 }}>
                    {errorMsg}
                  </p>
                )}

                {state === "done" && (
                  <p role="status" style={{ color: "var(--ready)", fontSize: "0.86rem", fontWeight: 700, margin: 0 }}>
                    Contato salvo separadamente com sucesso!
                  </p>
                )}

                <button
                  type="submit"
                  disabled={state === "submitting"}
                  className="btn-primary is-ready"
                  style={{ alignSelf: "flex-start" }}
                >
                  {state === "submitting" ? "Salvando contato..." : "Enviar contato opcional"}
                </button>
              </form>
            )}
          </section>

          <section className="study-card share-box">
            <h2 style={{ fontSize: "1.1rem", fontWeight: 700, margin: "0 0 0.35rem" }}>
              Compartilhar o convite da pesquisa
            </h2>
            <p style={{ fontSize: "0.86rem", color: "var(--text-muted)", margin: "0 0 1.1rem", lineHeight: 1.55 }}>
              Se você conhece outras pessoas adultas (especialmente entre 18 e 25 anos), pode compartilhar o convite abaixo.
            </p>

            <div className="invite-card" style={{ marginBottom: "1.1rem" }}>
              <div style={{ display: "flex", alignItems: "center", gap: "0.75rem", marginBottom: "0.9rem" }}>
                <img
                  src="/assets/logo-psicobiologia.svg"
                  alt="Logo Pós-Graduação em Psicobiologia FFCLRP-USP"
                  width={54}
                  height={34}
                  style={{ background: "#ffffff", borderRadius: "8px", padding: "3px" }}
                />
                <div style={{ fontSize: "0.75rem", color: "#bae6fd", lineHeight: 1.35 }}>
                  <div style={{ fontWeight: 700 }}>Pós-Graduação em Psicobiologia</div>
                  <div>FFCLRP · USP · {STATUS_CEP.split("·")[0].trim()}</div>
                </div>
              </div>

              <p style={{ fontSize: "1.08rem", fontWeight: 700, lineHeight: 1.35, margin: "0 0 0.65rem" }}>
                Você sente algo estranho e a primeira coisa que faz é pesquisar na internet?
              </p>
              <p style={{ fontSize: "0.84rem", color: "#cbd5e1", margin: 0, lineHeight: 1.5 }}>
                É isso que essa pesquisa busca investigar. Participação online, anônima e para maiores de 18 anos.
              </p>
            </div>

            <div style={{ display: "flex", gap: "0.65rem", justifyContent: "center", flexWrap: "wrap" }}>
              <button
                type="button"
                onClick={handleShareCard}
                disabled={sharingCard}
                className="btn-primary"
              >
                {sharingCard ? "Preparando imagem..." : "Compartilhar card do estudo"}
              </button>
              <button type="button" onClick={handleCopyLink} className="btn-secondary-pill">
                Copiar link do estudo
              </button>
            </div>

            {shareMsg && (
              <p role="status" style={{ fontSize: "0.84rem", textAlign: "center", color: "var(--primary-strong)", margin: "0.8rem 0 0", fontWeight: 600 }}>
                {shareMsg}
              </p>
            )}

            {fallbackAsset && (
              <div
                style={{
                  marginTop: "1rem",
                  padding: "0.95rem",
                  borderRadius: "14px",
                  background: "var(--surface-muted)",
                  border: "1px solid var(--border)",
                  display: "flex",
                  justifyContent: "center",
                  gap: "0.65rem",
                  flexWrap: "wrap",
                }}
              >
                <button type="button" onClick={handleDownloadPng} className="btn-primary is-ready" style={{ fontSize: "0.84rem", padding: "0.6rem 1.05rem" }}>
                  Salvar imagem do card (.png)
                </button>
                <button type="button" onClick={handleCopyLink} className="btn-secondary-pill" style={{ fontSize: "0.84rem" }}>
                  Copiar texto e link
                </button>
              </div>
            )}
          </section>
        </div>
      </div>
    </StudyLayout>
  );
}
