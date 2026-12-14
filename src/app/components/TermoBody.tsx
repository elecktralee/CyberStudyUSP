import React from "react";
import { PESQUISADORA, CEP } from "../config/study";

export function Secao({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    <section>
      <h3
        style={{
          fontSize: "1.02rem",
          fontWeight: 700,
          color: "var(--text)",
          margin: "0 0 0.65rem",
          paddingBottom: "0.4rem",
          borderBottom: "1px solid var(--border)",
        }}
      >
        {titulo}
      </h3>
      <div style={{ display: "flex", flexDirection: "column", gap: "0.65rem", color: "var(--text-muted)" }}>
        {children}
      </div>
    </section>
  );
}

export function Lista({ itens }: { itens: string[]; cor?: "indigo" | "amber" }) {
  return (
    <ul style={{ listStyle: "none", padding: 0, margin: 0, display: "flex", flexDirection: "column", gap: "0.55rem" }}>
      {itens.map((t, i) => (
        <li key={i} style={{ display: "flex", alignItems: "flex-start", gap: "0.65rem" }}>
          <span
            style={{
              flexShrink: 0,
              width: "22px",
              height: "22px",
              borderRadius: "999px",
              background: "var(--primary-soft)",
              color: "var(--primary-strong)",
              fontSize: "0.74rem",
              fontWeight: 700,
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              marginTop: "0.18rem",
            }}
          >
            {i + 1}
          </span>
          <span>{t}</span>
        </li>
      ))}
    </ul>
  );
}

export function Contatos({ mostrarOrientador = true }: { mostrarOrientador?: boolean }) {
  return (
    <div className="tcle-contacts" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(230px, 1fr))", gap: "0.85rem" }}>
      <div
        style={{
          background: "var(--surface-muted)",
          border: "1px solid var(--border)",
          borderRadius: "14px",
          padding: "0.95rem",
          fontSize: "0.84rem",
          display: "flex",
          flexDirection: "column",
          gap: "0.28rem",
        }}
      >
        <p style={{ fontWeight: 700, color: "var(--text)", margin: "0 0 0.2rem" }}>Equipe de Pesquisa</p>
        <p style={{ margin: 0 }}>
          <strong>Pesquisadora:</strong> {PESQUISADORA.nome}
        </p>
        <p style={{ margin: 0 }}>
          <strong>E-mail:</strong> {PESQUISADORA.email}
        </p>
        <p style={{ margin: 0 }}>
          <strong>Telefone:</strong> {PESQUISADORA.telefone}
        </p>
        {mostrarOrientador && (
          <p style={{ margin: "0.25rem 0 0", paddingTop: "0.35rem", borderTop: "1px solid var(--border)" }}>
            <strong>Orientador:</strong> {PESQUISADORA.orientador}
          </p>
        )}
      </div>

      <div
        style={{
          background: "var(--surface-muted)",
          border: "1px solid var(--border)",
          borderRadius: "14px",
          padding: "0.95rem",
          fontSize: "0.84rem",
          display: "flex",
          flexDirection: "column",
          gap: "0.28rem",
        }}
      >
        <p style={{ fontWeight: 700, color: "var(--text)", margin: "0 0 0.2rem" }}>Comitê de Ética em Pesquisa</p>
        <p style={{ fontWeight: 600, color: "var(--text)", margin: 0 }}>{CEP.nome}</p>
        <p style={{ margin: 0 }}>{CEP.endereco}</p>
        <p style={{ margin: 0 }}>
          <strong>Fone:</strong> {CEP.fone}
        </p>
        <p style={{ margin: 0 }}>
          <strong>E-mail:</strong> {CEP.email}
        </p>
        <p style={{ margin: "0.2rem 0 0", fontSize: "0.76rem", color: "var(--text-subtle)" }}>{CEP.atendimento}</p>
      </div>
    </div>
  );
}

export function BotaoBaixarPDF({
  href,
  onPrint,
}: {
  href?: string;
  onPrint?: () => void;
  cor?: "indigo" | "amber";
}) {
  if (onPrint) {
    return (
      <button type="button" onClick={onPrint} className="btn-secondary-pill no-print" style={{ fontSize: "0.8rem", justifyContent: "center" }}>
        Imprimir ou salvar Termo em PDF
      </button>
    );
  }
  return (
    <a href={href || "#"} download className="btn-secondary-pill no-print" style={{ fontSize: "0.8rem" }}>
      Baixar Termo em PDF
    </a>
  );
}

export const TEXTO_CEP_DUVIDAS =
  "As dúvidas direcionadas ao Comitê de Ética em Pesquisa (CEP) são somente relativas aos aspectos éticos da pesquisa, incluindo denúncias ou reclamações sobre a conduta ética do estudo. Dúvidas sobre o conteúdo da pesquisa devem ser encaminhadas à pesquisadora responsável.";
