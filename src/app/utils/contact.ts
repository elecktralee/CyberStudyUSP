// Contato opcional da tela de conclusão (nome/e-mail + opt-ins).
//
// PRIVACIDADE POR DESENHO:
// - Este módulo NÃO importa nem conhece participant_id, código pessoal ou respostas.
// - O payload enviado não tem nenhum campo de vínculo.
// - A tabela `study_contacts` (ver supabase/study_contacts.sql) nem possui essas colunas,
//   então ligar o contato às respostas é impossível mesmo se alguém alterar este código.
import { projectId, publicAnonKey } from "/utils/supabase/info";

export interface ContactPayload {
  name: string | null;
  email: string;
  summary_optin: boolean;
  future_optin: boolean;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function isValidEmail(email: string): boolean {
  return EMAIL_RE.test(email.trim());
}

/**
 * Grava o contato na tabela separada `study_contacts` via PostgREST.
 * A chave usada é a anon (pública por desenho); a RLS permite apenas INSERT
 * para anon — leitura só pelo painel do Supabase.
 * Lança erro em qualquer falha (nada de sucesso silencioso).
 */
export async function submitContact(payload: ContactPayload): Promise<void> {
  const res = await fetch(`https://${projectId}.supabase.co/rest/v1/study_contacts`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      apikey: publicAnonKey,
      Authorization: `Bearer ${publicAnonKey}`,
      Prefer: "return=minimal",
    },
    body: JSON.stringify({
      name: payload.name?.trim() ? payload.name.trim() : null,
      email: payload.email.trim().toLowerCase(),
      summary_optin: payload.summary_optin,
      future_optin: payload.future_optin,
    }),
  });
  if (!res.ok) {
    throw new Error(`Falha ao registrar contato (HTTP ${res.status})`);
  }
}
