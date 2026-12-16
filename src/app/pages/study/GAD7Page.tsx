import React, { useState } from "react";
import { useNavigate } from "react-router";
import { PaginatedScaleShell } from "../../components/PaginatedScaleShell";
import { GAD7_ITEMS, GAD7_SCALE } from "../../data/instruments";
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

const GAD7_PAGES = scalePages("gad7");

export default function GAD7Page() {
  const navigate = useNavigate();
  const [responses, setResponses] = useState<Record<string, number>>(
    () => getOwnedDraft<Record<string, number>>(STORAGE_KEYS.GAD7, getParticipantId()) || {}
  );
  const [loading, setLoading] = useState(false);
  const [apiError, setApiError] = useState("");

  const handleSelect = (itemNum: number, value: number) => {
    const pid = getParticipantId();
    setResponses((prev) => {
      const next = { ...prev, [`item_${itemNum}`]: value };
      setOwnedDraft(STORAGE_KEYS.GAD7, pid, next);
      return next;
    });
  };

  const handleSubmit = async () => {
    setLoading(true);
    setApiError("");
    const id = requireParticipant();
    const localTotal = Object.values(responses).reduce((acc, v) => acc + Number(v || 0), 0);
    try {
      const res = await studyApi.saveGAD7(id, responses);
      storage.set(STORAGE_KEYS.GAD7_SUPPORT, Boolean(res.needs_support));
      markStepComplete("gad7");
      navigate("/gse");
    } catch (err) {
      if (isNetworkError(err)) {
        storage.set(STORAGE_KEYS.GAD7_SUPPORT, localTotal >= 10);
        enqueuePendingSync({ participantId: id, type: "gad7", payload: responses, savedAt: new Date().toISOString() });
        markStepComplete("gad7");
        navigate("/gse");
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
      stepKey="gad7"
      toolName="GAD-7"
      title="Transtorno de Ansiedade Generalizada (GAD-7)"
      citation="Spitzer et al. (2006) · Adaptação brasileira: Moreno et al. (2016)"
      instructions={
        <>
          Durante as <strong>últimas 2 semanas</strong>, com que frequência você foi incomodado/a pelos problemas abaixo? Indique a opção que melhor corresponde à frequência de cada um deles.
        </>
      }
      items={GAD7_ITEMS}
      scale={GAD7_SCALE}
      onLeave={async () => {
        // escala já enviada e completa: reenvia o que mudou antes de sair pelo índice
        const id = getParticipantId();
        if (!id || !isStepComplete("gad7") || Object.keys(responses).length < 7) return;
        storage.set(STORAGE_KEYS.GAD7_SUPPORT, Object.values(responses).reduce((a, b) => a + b, 0) >= 10);
        try {
          await studyApi.saveGAD7(id, responses);
        } catch (err) {
          if (isNetworkError(err)) enqueuePendingSync({ participantId: id, type: "gad7", payload: responses, savedAt: new Date().toISOString() });
        }
      }}
      pages={GAD7_PAGES}
      responses={responses}
      onSelect={handleSelect}
      onSubmit={handleSubmit}
      onBack={() => navigate("/css33")}
      backLabel="← Voltar para CSS-33"
      submitLabel="Avançar para GSE →"
      loading={loading}
      apiError={apiError}
    />
  );
}
