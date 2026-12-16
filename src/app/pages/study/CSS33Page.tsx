import React, { useState } from "react";
import { useNavigate } from "react-router";
import { PaginatedScaleShell } from "../../components/PaginatedScaleShell";
import { CSS33_ITEMS, CSS33_SCALE } from "../../data/instruments";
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

const CSS33_PAGES = scalePages("css33");

export default function CSS33Page() {
  const navigate = useNavigate();
  const [responses, setResponses] = useState<Record<string, number>>(
    () => getOwnedDraft<Record<string, number>>(STORAGE_KEYS.CSS33, getParticipantId()) || {}
  );
  const [loading, setLoading] = useState(false);
  const [apiError, setApiError] = useState("");

  const handleSelect = (itemNum: number, value: number) => {
    const pid = getParticipantId();
    setResponses((prev) => {
      const next = { ...prev, [`item_${itemNum}`]: value };
      setOwnedDraft(STORAGE_KEYS.CSS33, pid, next);
      return next;
    });
  };

  const handleSubmit = async () => {
    setLoading(true);
    setApiError("");
    const id = requireParticipant();
    try {
      await studyApi.saveCSS33(id, responses);
      markStepComplete("css33");
      navigate("/gad7");
    } catch (err) {
      if (isNetworkError(err)) {
        enqueuePendingSync({ participantId: id, type: "css33", payload: responses, savedAt: new Date().toISOString() });
        markStepComplete("css33");
        navigate("/gad7");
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
      stepKey="css33"
      toolName="CSS-33"
      title="Escala de Severidade da Cybercondria (CSS-33)"
      citation="da Silva et al. (2016) · Trends in Psychiatry and Psychotherapy"
      instructions={
        <>
          Abaixo estão afirmações sobre o uso da internet para buscar informações de saúde. Indique com que{" "}
          <strong>frequência</strong> cada afirmação se aplica a você, considerando os{" "}
          <strong>últimos 3 meses</strong> (0 = Nunca a 4 = Sempre).
        </>
      }
      items={CSS33_ITEMS}
      scale={CSS33_SCALE}
      onLeave={async () => {
        // escala já enviada e completa: reenvia o que mudou antes de sair pelo índice
        const id = getParticipantId();
        if (!id || !isStepComplete("css33") || Object.keys(responses).length < 33) return;
        try {
          await studyApi.saveCSS33(id, responses);
        } catch (err) {
          if (isNetworkError(err)) enqueuePendingSync({ participantId: id, type: "css33", payload: responses, savedAt: new Date().toISOString() });
        }
      }}
      pages={CSS33_PAGES}
      responses={responses}
      onSelect={handleSelect}
      onSubmit={handleSubmit}
      onBack={() => navigate("/sociodemografico")}
      backLabel="← Voltar ao Perfil"
      submitLabel="Avançar para GAD-7 →"
      loading={loading}
      apiError={apiError}
    />
  );
}
