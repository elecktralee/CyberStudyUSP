import { storage, STORAGE_KEYS } from "./storage";

// Mensagem para quando o servidor recusa salvar uma etapa. As respostas continuam no aparelho (rascunho);
// nada é marcado como concluído, então nada se perde ao tentar de novo.
export function saveErrorMessage(err: unknown): { message: string; goToConsent: boolean } {
  const status = (err as { status?: number } | null)?.status;
  if (status === 403) {
    // O servidor não tem o consentimento desta sessão: volta ao termo, mantendo as respostas guardadas
    const steps = (storage.get<string[]>(STORAGE_KEYS.COMPLETED_STEPS) || []).filter((s) => s !== "tcle");
    storage.set(STORAGE_KEYS.COMPLETED_STEPS, steps);
    return {
      message: "Antes de enviar, falta confirmar o Termo de Consentimento. Suas respostas continuam guardadas neste aparelho.",
      goToConsent: true,
    };
  }
  return {
    message:
      "Não conseguimos salvar agora. Suas respostas continuam guardadas neste aparelho: toque de novo no botão para tentar outra vez. Se persistir, confira a internet.",
    goToConsent: false,
  };
}
