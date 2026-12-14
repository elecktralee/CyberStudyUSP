import React, { useState } from "react";
import { useNavigate } from "react-router";
import { PaginatedScaleShell } from "../../components/PaginatedScaleShell";
import { GAD7_ITEMS, GAD7_SCALE } from "../../data/instruments";
import { studyApi } from "../../utils/api";
import { enqueuePendingSync, isNetworkError } from "../../utils/pendingSync";
import { markStepComplete, requireParticipant, STORAGE_KEYS, storage } from "../../utils/storage";

const GAD7_PAGES: [number, number][] = [[0, 7]];

export default function GAD7Page() {
  const navigate = useNavigate();
  const [responses, setResponses] = useState<Record<string, number>>(
    () => storage.get<Record<string, number>>(STORAGE_KEYS.GAD7) || {}
  );
  const [loading, setLoading] = useState(false);
  const [apiError, setApiError] = useState("");

  const handleSelect = (itemNum: number, value: number) => {
    setResponses((prev) => {
      const next = { ...prev, [`item_${itemNum}`]: value };
      storage.set(STORAGE_KEYS.GAD7, next);
      return next;
    });
  };

  const handleSubmit = async () => {
    setLoading(true);
    setApiError("");
    const localTotal = Object.values(responses).reduce((acc, v) => acc + Number(v || 0), 0);
    try {
      const id = requireParticipant();
      const res = await studyApi.saveGAD7(id, responses);
      storage.set(STORAGE_KEYS.GAD7_SUPPORT, Boolean(res.needs_support));
      markStepComplete("gad7");
      storage.remove(STORAGE_KEYS.GAD7);
      navigate("/gse");
    } catch (err) {
      if (isNetworkError(err)) {
        storage.set(STORAGE_KEYS.GAD7_SUPPORT, localTotal >= 10);
        enqueuePendingSync({ type: "gad7", payload: responses, savedAt: new Date().toISOString() });
        markStepComplete("gad7");
        navigate("/gse");
      } else {
        setApiError("Erro ao salvar suas respostas da GAD-7. Tente novamente.");
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <PaginatedScaleShell
      stepKey="gad7"
      title="Transtorno de Ansiedade Generalizada (GAD-7)"
      citation="Spitzer et al. (2006) · Adaptação brasileira: Moreno et al. (2016)"
      instructions={
        <>
          Durante as <strong>últimas 2 semanas</strong>, com que frequência você foi incomodado/a pelos problemas abaixo? Indique a opção que melhor corresponde à frequência de cada um deles.
        </>
      }
      items={GAD7_ITEMS}
      scale={GAD7_SCALE}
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
