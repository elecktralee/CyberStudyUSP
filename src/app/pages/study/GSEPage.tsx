import React, { useState } from "react";
import { useNavigate } from "react-router";
import { PaginatedScaleShell } from "../../components/PaginatedScaleShell";
import { GSE_ITEMS, GSE_SCALE } from "../../data/instruments";
import { studyApi } from "../../utils/api";
import { enqueuePendingSync, isNetworkError } from "../../utils/pendingSync";
import { markStepComplete, requireParticipant, STORAGE_KEYS, storage } from "../../utils/storage";

const GSE_PAGES: [number, number][] = [
  [0, 5],
  [5, 10],
];

export default function GSEPage() {
  const navigate = useNavigate();
  const [responses, setResponses] = useState<Record<string, number>>(
    () => storage.get<Record<string, number>>(STORAGE_KEYS.GSE) || {}
  );
  const [loading, setLoading] = useState(false);
  const [apiError, setApiError] = useState("");

  const handleSelect = (itemNum: number, value: number) => {
    setResponses((prev) => {
      const next = { ...prev, [`item_${itemNum}`]: value };
      storage.set(STORAGE_KEYS.GSE, next);
      return next;
    });
  };

  const handleSubmit = async () => {
    setLoading(true);
    setApiError("");
    try {
      const id = requireParticipant();
      await studyApi.saveGSE(id, responses);
      markStepComplete("gse");
      storage.remove(STORAGE_KEYS.GSE);
      navigate("/igt");
    } catch (err) {
      if (isNetworkError(err)) {
        enqueuePendingSync({ type: "gse", payload: responses, savedAt: new Date().toISOString() });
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
