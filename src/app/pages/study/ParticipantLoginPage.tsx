import React, { useState } from "react";
import { useNavigate } from "react-router";
import { StudyLayout } from "../../components/StudyLayout";
import { studyApi } from "../../utils/api";
import { clearPendingSyncType } from "../../utils/pendingSync";
import { clearStudyData, restoreSessionFromServerState, storage, STORAGE_KEYS } from "../../utils/storage";

export default function ParticipantLoginPage() {
  const navigate = useNavigate();
  const [codigo, setCodigo] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const handleResume = async (e: React.FormEvent) => {
    e.preventDefault();
    const code = codigo.toUpperCase().replace(/[^A-Z0-9]/g, "");
    if (!/^[A-Z]{3}(0[1-9]|[12]\d|3[01])(0[1-9]|1[0-2])\d{2}$/.test(code)) {
      setError("Formato inválido. Informe o código completo com os 2 números finais (ex.: MAR0703-48).");
      return;
    }

    setLoading(true);
    setError("");
    try {
      const res = await studyApi.resume(code);
      const prevId = storage.get<string>(STORAGE_KEYS.PARTICIPANT_ID);
      if (prevId && prevId !== res.participantId) {
        clearStudyData(true);
      }

      storage.set(STORAGE_KEYS.PARTICIPANT_ID, res.participantId);
      storage.set(STORAGE_KEYS.IGT_GROUP, res.igtGroup);
      storage.set(STORAGE_KEYS.SESSION_START, res.sessionStart);
      storage.set(STORAGE_KEYS.GAD7_SUPPORT, Boolean(res.needsSupport));
      storage.set(STORAGE_KEYS.PERSONAL_CODE, `${code.slice(0, 7)}-${code.slice(7)}`);

      const done: string[] = [];
      if (res.steps.consent) {
        done.push("tcle");
        storage.set(STORAGE_KEYS.AGE_GROUP, "adulto");
      }
      if (res.steps.socio) {
        done.push("socio");
        clearPendingSyncType("sociodemographic", res.participantId);
      }
      if (res.steps.css33) {
        done.push("css33");
        clearPendingSyncType("css33", res.participantId);
      }
      if (res.steps.gad7) {
        done.push("gad7");
        clearPendingSyncType("gad7", res.participantId);
      }
      if (res.steps.gse) {
        done.push("gse");
        clearPendingSyncType("gse", res.participantId);
      }
      if (res.steps.igt) {
        done.push("igt");
        clearPendingSyncType("igt", res.participantId);
      }
      if (res.steps.completed) {
        clearPendingSyncType("complete", res.participantId);
      }

      storage.set(STORAGE_KEYS.COMPLETED_STEPS, done);

      // Traz do servidor as respostas e o IGT parcial (saldo e baralhos) para continuar em qualquer aparelho
      try {
        const st = await studyApi.getState(res.participantId);
        restoreSessionFromServerState(res.participantId, st);
      } catch {
        // segue com as etapas acima; as telas mostram o que estiver salvo neste aparelho
      }

      navigate(
        res.steps.completed
          ? "/conclusao"
          : !res.steps.consent
          ? "/tcle"
          : !res.steps.socio
          ? "/sociodemografico"
          : !res.steps.css33
          ? "/css33"
          : !res.steps.gad7
          ? "/gad7"
          : !res.steps.gse
          ? "/gse"
          : !res.steps.igt
          ? "/igt"
          : "/conclusao"
      );
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "";
      setError(msg || "Não foi possível retomar a participação. Verifique o código e tente novamente.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <StudyLayout toolName="Retomar participação" narrow>
      <div className="gate-wrap">
        <div className="study-card">
          <div style={{ textAlign: "center", marginBottom: "1.5rem" }}>
            <span className="stage-pill">Retomada segura sem nome</span>
            <h1 style={{ fontSize: "1.55rem", fontWeight: 700, margin: "0.75rem 0 0.4rem" }}>
              Retomar participação
            </h1>
            <p style={{ fontSize: "0.9rem", color: "var(--text-muted)", lineHeight: 1.55, margin: 0 }}>
              Digite seu código pessoal completo com 3 letras + dia e mês + os 2 dígitos finais gerados no início (ex.: <strong>MAR0703-48</strong>).
            </p>
          </div>

          <form onSubmit={handleResume} style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
            <div>
              <label
                htmlFor="resume-code-input"
                style={{
                  display: "block",
                  fontSize: "0.78rem",
                  fontWeight: 700,
                  color: "var(--text-muted)",
                  textTransform: "uppercase",
                  letterSpacing: "0.06em",
                  marginBottom: "0.45rem",
                }}
              >
                Código pessoal único
              </label>
              <input
                id="resume-code-input"
                type="text"
                value={codigo}
                onChange={(e) => setCodigo(e.target.value.toUpperCase())}
                placeholder="MAR0703-48"
                maxLength={12}
                autoComplete="off"
                required
                style={{
                  width: "100%",
                  padding: "0.9rem 1rem",
                  borderRadius: "14px",
                  border: "1.5px solid var(--border-strong)",
                  background: "var(--surface-muted)",
                  color: "var(--text)",
                  textAlign: "center",
                  fontSize: "1.15rem",
                  fontWeight: 700,
                  letterSpacing: "0.2em",
                  textTransform: "uppercase",
                  boxSizing: "border-box",
                }}
              />
            </div>

            {error && (
              <div
                role="alert"
                style={{
                  padding: "0.8rem 1rem",
                  borderRadius: "12px",
                  border: "1px solid var(--danger)",
                  background: "var(--danger-soft)",
                  color: "var(--danger)",
                  fontSize: "0.86rem",
                  fontWeight: 600,
                }}
              >
                {error}
              </div>
            )}

            <button type="submit" disabled={loading} className="btn-primary is-ready" style={{ width: "100%" }}>
              {loading ? "Buscando sua sessão..." : "Retomar de onde parei →"}
            </button>
          </form>

          <div style={{ marginTop: "1.25rem", textAlign: "center" }}>
            <button type="button" onClick={() => navigate("/")} className="btn-secondary-pill">
              ← Voltar à página inicial
            </button>
          </div>
        </div>
      </div>
    </StudyLayout>
  );
}
