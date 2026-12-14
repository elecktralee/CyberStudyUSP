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
} from "../../utils/storage";

const GSE_PAGES: [number, number][] = [
  [0, 5],
  [5, 10],
];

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
      storage.remove(STORAGE_KEYS.GSE);
      navigate("/igt");
    } catch (err) {
      if (isNetworkError(err)) {
        enqueuePendingSync({ participantId: id, type: "gse", payload: responses, savedAt: new Date().toISOString() });
        markStepComplete("gse");
        navigate("/igt");
      } else {
        setApiError("Erro ao salvar suas respostas da GSE. Tente novamente.");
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
      citation="Schwarzer & Jerusalem (1995) · Adaptação brasileira: Teixeira & Ferreira (2020)"
      instructions={
        <>
          As afirmações a seguir referem-se à sua crença na própria capacidade de lidar com desafios e situações difíceis. Indique o quanto você <strong>concorda ou discorda</strong> de cada uma delas.
        </>
      }
      items={GSE_ITEMS}
      scale={GSE_SCALE}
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
