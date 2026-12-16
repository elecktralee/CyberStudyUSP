import React, { useState } from "react";
import { useNavigate } from "react-router";
import { PaginatedScaleShell } from "../../components/PaginatedScaleShell";
import { GSE_ITEMS, GSE_SCALE } from "../../data/instruments";
import { studyApi } from "../../utils/api";
import { enqueuePendingSync, isNetworkError } from "../../utils/pendingSync";
import {
  getOwnedDraft,
  getParticipantId,
  markStepComplete,
  requireParticipant,
  setOwnedDraft,
  STORAGE_KEYS,
  storage,
  isStepComplete,
} from "../../utils/storage";
import { saveErrorMessage } from "../../utils/saveError";
import { scalePages } from "../../data/scalePages";

const GSE_PAGES = scalePages("gse");

export default function GSEPage() {
  const navigate = useNavigate();
  const [responses, setResponses] = useState<Record<string, number>>(
    () => getOwnedDraft<Record<string, number>>(STORAGE_KEYS.GSE, getParticipantId()) || {}
  );
  const [loading, setLoading] = useState(false);
  const [apiError, setApiError] = useState("");

  const handleSelect = (itemNum: number, value: number) => {
    const pid = getParticipantId();
    setResponses((prev) => {
      const next = { ...prev, [`item_${itemNum}`]: value };
      setOwnedDraft(STORAGE_KEYS.GSE, pid, next);
      return next;
    });
  };

  const handleSubmit = async () => {
    setLoading(true);
    setApiError("");
    const id = requireParticipant();
    try {
      await studyApi.saveGSE(id, responses);
      markStepComplete("gse");
      navigate("/igt");
    } catch (err) {
      if (isNetworkError(err)) {
        enqueuePendingSync({ participantId: id, type: "gse", payload: responses, savedAt: new Date().toISOString() });
        markStepComplete("gse");
        navigate("/igt");
      } else {
        const { message, goToConsent } = saveErrorMessage(err);
        setApiError(message);
        if (goToConsent) window.setTimeout(() => navigate("/tcle"), 2200);
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <PaginatedScaleShell
      stepKey="gse"
      toolName="GSE"
      title="Escala de Autoeficácia Geral (GSE)"
      citation="Schwarzer & Jerusalem (1995) · Adaptação brasileira: Sbicigo et al. (2012) / Gomes-Valério (2016)"
      instructions={
        <>
          Abaixo são apresentadas algumas frases. Leia cada frase e selecione a opção que melhor descreve você, conforme o quanto cada afirmação é <strong>verdadeira a seu respeito</strong>.
        </>
      }
      items={GSE_ITEMS}
      scale={GSE_SCALE}
      onLeave={async () => {
        // escala já enviada e completa: reenvia o que mudou antes de sair pelo índice
        const id = getParticipantId();
        if (!id || !isStepComplete("gse") || Object.keys(responses).length < 10) return;
        try {
          await studyApi.saveGSE(id, responses);
        } catch (err) {
          if (isNetworkError(err)) enqueuePendingSync({ participantId: id, type: "gse", payload: responses, savedAt: new Date().toISOString() });
        }
      }}
      pages={GSE_PAGES}
      responses={responses}
      onSelect={handleSelect}
      onSubmit={handleSubmit}
      onBack={() => navigate("/gad7")}
      backLabel="← Voltar para GAD-7"
      submitLabel="Avançar para o Jogo de Cartas →"
      loading={loading}
      apiError={apiError}
    />
  );
}
