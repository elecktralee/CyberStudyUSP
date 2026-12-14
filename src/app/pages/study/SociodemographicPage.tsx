import React, { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router";
import { PhoneScrollIcon, StudyLayout } from "../../components/StudyLayout";
import { useAutoScroll } from "../../hooks/useAutoScroll";
import { useEditGuards } from "../../hooks/useBatchReveal";
import { studyApi } from "../../utils/api";
import { enqueuePendingSync, isNetworkError } from "../../utils/pendingSync";
import {
  getOwnedDraft,
  getParticipantId,
  markStepComplete,
  requireParticipant,
  setOwnedDraft,
  STORAGE_KEYS,
} from "../../utils/storage";

interface FormData {
  age: string;
  gender: string;
  raceColor: string;
  religion: string;
  education: string;
  occupation: string;
  maritalStatus: string;
  monthlyIncome: string;
  internetHours: string;
  chronicCondition: string;
  psychiatricDiagnosis: string;
  medications: string;
  healthSearchFrequency: string;
  healthcareAccess: string;
  stateUF: string;
}

const INITIAL_FORM: FormData = {
  age: "",
  gender: "",
  raceColor: "",
  religion: "",
  education: "",
  occupation: "",
  maritalStatus: "",
  monthlyIncome: "",
  internetHours: "",
  chronicCondition: "",
  psychiatricDiagnosis: "",
  medications: "",
  healthSearchFrequency: "",
  healthcareAccess: "",
  stateUF: "",
};

type QuestionType = "number" | "text" | "options" | "select";

interface QuestionOption {
  value: string;
  label: string;
  refusal?: boolean;
}

interface QuestionDef {
  key: keyof FormData;
  part: 0 | 1 | 2;
  label: string;
  required: boolean;
  why?: string;
  type: QuestionType;
  placeholder?: string;
  binary?: boolean;
  options?: QuestionOption[];
}

const STATES_BR: QuestionOption[] = [
  ["AC", "AC - Acre"], ["AL", "AL - Alagoas"], ["AP", "AP - Amapá"], ["AM", "AM - Amazonas"],
  ["BA", "BA - Bahia"], ["CE", "CE - Ceará"], ["DF", "DF - Distrito Federal"], ["ES", "ES - Espírito Santo"],
  ["GO", "GO - Goiás"], ["MA", "MA - Maranhão"], ["MT", "MT - Mato Grosso"], ["MS", "MS - Mato Grosso do Sul"],
  ["MG", "MG - Minas Gerais"], ["PA", "PA - Pará"], ["PB", "PB - Paraíba"], ["PR", "PR - Paraná"],
  ["PE", "PE - Pernambuco"], ["PI", "PI - Piauí"], ["RJ", "RJ - Rio de Janeiro"], ["RN", "RN - Rio Grande do Norte"],
  ["RS", "RS - Rio Grande do Sul"], ["RO", "RO - Rondônia"], ["RR", "RR - Roraima"], ["SC", "SC - Santa Catarina"],
  ["SP", "SP - São Paulo"], ["SE", "SE - Sergipe"], ["TO", "TO - Tocantins"],
].map(([value, label]) => ({ value, label }));

const QUESTIONS: QuestionDef[] = [
  {
    key: "age",
    part: 0,
    label: "Qual é a sua idade (em anos completos)?",
    required: true,
    type: "number",
    placeholder: "Ex.: 22",
    why: "Ajuda a separar a faixa principal da análise (18 a 25 anos) dos demais participantes adultos.",
  },
  {
    key: "gender",
    part: 0,
    label: "Com qual gênero você se identifica?",
    required: true,
    type: "options",
    options: [
      { value: "Masculino", label: "Masculino" },
      { value: "Feminino", label: "Feminino" },
      { value: "Não-binário", label: "Não-binário" },
      { value: "Outro", label: "Outro" },
      { value: "Prefiro não informar", label: "Prefiro não informar", refusal: true },
    ],
  },
  {
    key: "raceColor",
    part: 0,
    label: "Como você se autodeclara em relação à sua cor ou raça?",
    required: true,
    type: "options",
    why: "Dado sensível usado apenas para descrever o perfil geral da amostra, conforme o TCLE.",
    options: [
      { value: "Branco(a)", label: "Branco(a)" },
      { value: "Preto(a)", label: "Preto(a)" },
      { value: "Amarelo(a)", label: "Amarelo(a)" },
      { value: "Pardo(a)", label: "Pardo(a)" },
      { value: "Indígena", label: "Indígena" },
      { value: "Prefiro não informar", label: "Prefiro não informar", refusal: true },
    ],
  },
  {
    key: "religion",
    part: 0,
    label: "Você segue alguma religião? Se sim, em qual grupo se encaixa?",
    required: true,
    type: "options",
    why: "Dado sensível usado apenas na descrição demográfica da amostra.",
    options: [
      { value: "Cristianismo", label: "Cristianismo" },
      { value: "Budismo", label: "Budismo" },
      { value: "Hinduísmo", label: "Hinduísmo" },
      { value: "Judaísmo", label: "Judaísmo" },
      { value: "Sikhismo", label: "Sikhismo" },
      { value: "Islamismo", label: "Islamismo" },
      { value: "Não sigo nenhuma religião", label: "Não sigo nenhuma religião" },
      { value: "Outro", label: "Outro" },
      { value: "Prefiro não informar", label: "Prefiro não informar", refusal: true },
    ],
  },
  {
    key: "education",
    part: 0,
    label: "Qual é o seu nível de escolaridade?",
    required: true,
    type: "options",
    options: [
      { value: "Ensino Fundamental", label: "Ensino Fundamental (completo ou incompleto)" },
      { value: "Ensino Médio", label: "Ensino Médio (completo ou incompleto)" },
      { value: "Ensino Superior incompleto", label: "Ensino Superior incompleto" },
      { value: "Ensino Superior completo", label: "Ensino Superior completo" },
      { value: "Pós-graduação", label: "Pós-graduação (Especialização, Mestrado, Doutorado)" },
    ],
  },
  {
    key: "occupation",
    part: 0,
    label: "Ocupação atual (opcional)",
    required: false,
    type: "text",
    placeholder: "Ex.: Estudante, Enfermeiro(a), Autônomo(a)...",
  },
  {
    key: "maritalStatus",
    part: 0,
    label: "Qual é o seu estado civil?",
    required: true,
    type: "options",
    options: [
      { value: "Solteiro(a)", label: "Solteiro(a)" },
      { value: "Casado(a)/União estável", label: "Casado(a) / União estável" },
      { value: "Divorciado(a)/Separado(a)", label: "Divorciado(a) / Separado(a)" },
      { value: "Viúvo(a)", label: "Viúvo(a)" },
    ],
  },
  {
    key: "monthlyIncome",
    part: 0,
    label: "Renda mensal familiar aproximada",
    required: true,
    type: "options",
    options: [
      { value: "Até R$1.320", label: "Até R$ 1.320 (até 1 salário mínimo)" },
      { value: "R$1.321–R$2.640", label: "R$ 1.321 a R$ 2.640 (1 a 2 SM)" },
      { value: "R$2.641–R$5.280", label: "R$ 2.641 a R$ 5.280 (2 a 4 SM)" },
      { value: "R$5.281–R$10.560", label: "R$ 5.281 a R$ 10.560 (4 a 8 SM)" },
      { value: "Acima de R$10.560", label: "Acima de R$ 10.560 (mais de 8 SM)" },
      { value: "Prefiro não informar", label: "Prefiro não informar", refusal: true },
    ],
  },
  {
    key: "stateUF",
    part: 0,
    label: "Em qual estado você mora atualmente? (opcional)",
    required: false,
    type: "select",
    options: STATES_BR,
  },
  {
    key: "chronicCondition",
    part: 1,
    label: "Você possui alguma condição de saúde crônica diagnosticada?",
    required: true,
    type: "options",
    binary: true,
    why: "Importante para contextualizar buscas de saúde motivadas por acompanhamento médico contínuo.",
    options: [
      { value: "Sim", label: "Sim" },
      { value: "Não", label: "Não" },
      { value: "Prefiro não informar", label: "Prefiro não informar", refusal: true },
    ],
  },
  {
    key: "psychiatricDiagnosis",
    part: 1,
    label: "Você já recebeu diagnóstico de transtorno de ansiedade?",
    required: true,
    type: "options",
    binary: true,
    options: [
      { value: "Sim", label: "Sim" },
      { value: "Não", label: "Não" },
      { value: "Prefiro não responder", label: "Prefiro não responder", refusal: true },
    ],
  },
  {
    key: "medications",
    part: 1,
    label: "Você faz uso regular de algum medicamento?",
    required: true,
    type: "options",
    binary: true,
    options: [
      { value: "Sim", label: "Sim" },
      { value: "Não", label: "Não" },
      { value: "Prefiro não informar", label: "Prefiro não informar", refusal: true },
    ],
  },
  {
    key: "healthcareAccess",
    part: 1,
    label: "Qual é o seu principal tipo de acesso a serviços de saúde?",
    required: true,
    type: "options",
    options: [
      { value: "SUS exclusivamente", label: "SUS exclusivamente" },
      { value: "Plano privado exclusivamente", label: "Plano de saúde privado exclusivamente" },
      { value: "Ambos (SUS + plano privado)", label: "Ambos (SUS + plano de saúde privado)" },
    ],
  },
  {
    key: "internetHours",
    part: 2,
    label: "Quantas horas por dia, em média, você usa a internet?",
    required: true,
    type: "options",
    options: [
      { value: "Menos de 1 hora", label: "Menos de 1 hora" },
      { value: "1–3 horas", label: "1 a 3 horas" },
      { value: "3–6 horas", label: "3 a 6 horas" },
      { value: "6–9 horas", label: "6 a 9 horas" },
      { value: "Mais de 9 horas", label: "Mais de 9 horas" },
    ],
  },
  {
    key: "healthSearchFrequency",
    part: 2,
    label: "Com que frequência você busca informações de saúde na internet?",
    required: true,
    type: "options",
    options: [
      { value: "Raramente", label: "Raramente (menos de uma vez por mês)" },
      { value: "Às vezes", label: "Às vezes (algumas vezes por mês)" },
      { value: "Frequentemente", label: "Frequentemente (várias vezes por semana)" },
      { value: "Sempre", label: "Sempre (praticamente todo dia)" },
    ],
  },
];

const PARTS = [
  { id: 0 as const, title: "Parte 1 · Sobre você", subtitle: "Informações básicas de perfil demográfico." },
  { id: 1 as const, title: "Parte 2 · Sua saúde", subtitle: "Contexto de saúde e acesso a atendimento." },
  { id: 2 as const, title: "Parte 3 · Internet e saúde", subtitle: "Hábitos cotidianos de busca online." },
];

export default function SociodemographicPage() {
  const navigate = useNavigate();
  const [form, setForm] = useState<FormData>(() => {
    const pid = getParticipantId();
    const saved = getOwnedDraft<FormData>(STORAGE_KEYS.SOCIO, pid);
    return saved ? { ...INITIAL_FORM, ...saved } : INITIAL_FORM;
  });
  const [part, setPart] = useState<0 | 1 | 2>(0);
  const [showMap, setShowMap] = useState(false);
  const [mapFilter, setMapFilter] = useState<"all" | "missing">("all");
  const [whyOpen, setWhyOpen] = useState<Record<string, boolean>>({});
  const [errors, setErrors] = useState<Partial<Record<keyof FormData, string>>>({});
  const [reverseNextKey, setReverseNextKey] = useState<keyof FormData | null>(null);
  const [loading, setLoading] = useState(false);
  const [apiError, setApiError] = useState("");
  const itemRefs = useRef<Record<string, HTMLDivElement | null>>({});

  const { autoScroll, toggleAutoScroll, pausedByManualScroll, scrollToTarget, activityHint, notifyPausedForEdit } =
    useAutoScroll(true);
  const { openForEdit, isEditing } = useEditGuards();

  useEffect(() => {
    setOwnedDraft(STORAGE_KEYS.SOCIO, getParticipantId(), form);
  }, [form]);

  useEffect(() => {
    setReverseNextKey(null);
    window.scrollTo({ top: 0, behavior: "instant" });
  }, [part]);

  const partQuestions = useMemo(() => QUESTIONS.filter((q) => q.part === part), [part]);
  const requiredAll = useMemo(() => QUESTIONS.filter((q) => q.required), []);

  const missingRequiredCount = requiredAll.filter((q) => !form[q.key]).length;
  const ageNum = Number(form.age);
  const ageInvalid = Boolean(form.age) && (Number.isNaN(ageNum) || ageNum < 18 || ageNum > 120);
  const allValid = missingRequiredCount === 0 && !ageInvalid;

  const partMissingCount = partQuestions.filter((q) => q.required && !form[q.key]).length;

  const handleSelectOption = (q: QuestionDef, value: string) => {
    const updatedForm = { ...form, [q.key]: value };
    setForm(updatedForm);
    setErrors((prev) => ({ ...prev, [q.key]: "" }));

    if (isEditing(q.key)) {
      notifyPausedForEdit();
      return;
    }

    const idx = partQuestions.findIndex((item) => item.key === q.key);
    let nextBelow: QuestionDef | null = null;
    for (let i = idx + 1; i < partQuestions.length; i += 1) {
      if (!updatedForm[partQuestions[i].key] && partQuestions[i].required) {
        nextBelow = partQuestions[i];
        break;
      }
    }

    if (nextBelow) {
      setReverseNextKey(null);
      scrollToTarget(itemRefs.current[nextBelow.key] ?? null);
      return;
    }

    let nearestAbove: QuestionDef | null = null;
    for (let i = idx - 1; i >= 0; i -= 1) {
      if (!updatedForm[partQuestions[i].key] && partQuestions[i].required) {
        nearestAbove = partQuestions[i];
        break;
      }
    }
    setReverseNextKey(nearestAbove ? nearestAbove.key : null);
  };

  const handleNextPart = () => {
    const partErrs: Partial<Record<keyof FormData, string>> = {};
    partQuestions.forEach((q) => {
      if (q.required && !form[q.key]) partErrs[q.key] = "Campo obrigatório";
      if (q.key === "age" && form.age && (Number(form.age) < 18 || Number(form.age) > 120)) {
        partErrs.age = "A idade mínima para participar é 18 anos.";
      }
    });

    if (Object.keys(partErrs).length > 0) {
      setErrors((prev) => ({ ...prev, ...partErrs }));
      const firstKey = Object.keys(partErrs)[0];
      itemRefs.current[firstKey]?.scrollIntoView({ behavior: "smooth", block: "center" });
      return;
    }

    if (part < 2) {
      setPart((p) => (p + 1) as 0 | 1 | 2);
    }
  };

  const handleSubmit = async () => {
    const allErrs: Partial<Record<keyof FormData, string>> = {};
    requiredAll.forEach((q) => {
      if (!form[q.key]) allErrs[q.key] = "Campo obrigatório";
    });
    if (form.age && (Number(form.age) < 18 || Number(form.age) > 120)) {
      allErrs.age = "A idade mínima para participar é 18 anos.";
    }

    if (Object.keys(allErrs).length > 0) {
      setErrors(allErrs);
      const firstMissing = requiredAll.find((q) => allErrs[q.key]);
      if (firstMissing) {
        setPart(firstMissing.part);
        window.setTimeout(() => {
          itemRefs.current[firstMissing.key]?.scrollIntoView({ behavior: "smooth", block: "center" });
        }, 100);
      }
      return;
    }

    setLoading(true);
    setApiError("");

    const id = requireParticipant();
    const payload = { ...form, foraFaixaAlvo: Number(form.age) > 25 };

    try {
      await studyApi.saveSociodemographic(id, payload);
      markStepComplete("socio");
      navigate("/css33");
    } catch (err) {
      if (isNetworkError(err)) {
        enqueuePendingSync({ participantId: id, type: "sociodemographic", payload, savedAt: new Date().toISOString() });
        markStepComplete("socio");
        navigate("/css33");
      } else {
        setApiError("Não foi possível salvar seus dados agora. Tente novamente em instantes.");
      }
    } finally {
      setLoading(false);
    }
  };

  const jumpToQuestion = (q: QuestionDef) => {
    openForEdit(q.key);
    setPart(q.part);
    setShowMap(false);
    window.setTimeout(() => {
      itemRefs.current[q.key]?.scrollIntoView({ behavior: "smooth", block: "center" });
    }, 80);
  };

  const filteredMap = QUESTIONS.filter((q) => {
    if (mapFilter === "missing") return q.required && !form[q.key];
    return true;
  });

  const scrollButtonTitle = pausedByManualScroll
    ? "Rolagem pausada · tocar para retomar"
    : autoScroll
    ? "Rolagem automática ligada"
    : "Rolagem automática desligada";

  return (
    <StudyLayout
      currentStep="socio"
      toolName="Dados Sociodemográficos"
      substepCurrent={part + 1}
      substepTotal={3}
      substepLabel="Parte"
      narrow
      headerRight={
        <button
          type="button"
          onClick={toggleAutoScroll}
          className={`scroll-icon-btn ${pausedByManualScroll ? "is-paused" : autoScroll ? "is-on" : ""}`}
          aria-label={scrollButtonTitle}
          aria-pressed={autoScroll && !pausedByManualScroll}
          title={scrollButtonTitle}
        >
          <PhoneScrollIcon size={20} />
        </button>
      }
    >
      <div style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
        <div className="study-card" style={{ padding: "1.05rem 1.25rem" }}>
          <div className="title-action-row">
            <div>
              <h1 style={{ fontSize: "1.3rem", fontWeight: 700, margin: 0 }}>{PARTS[part].title}</h1>
              <p style={{ fontSize: "0.84rem", color: "var(--text-muted)", margin: "0.2rem 0 0" }}>
                {PARTS[part].subtitle} Suas respostas não ficam ligadas ao seu nome.
              </p>
            </div>
            {partMissingCount === 0 && (
              <button
                type="button"
                onClick={() => (part < 2 ? handleNextPart() : handleSubmit())}
                disabled={loading}
                className="btn-top-next"
                aria-label={part < 2 ? "Ir para próxima parte" : "Avançar para CSS-33"}
                title={part < 2 ? "Próxima parte" : "Avançar para CSS-33"}
              >
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <line x1="5" y1="12" x2="19" y2="12" />
                  <polyline points="12 5 19 12 12 19" />
                </svg>
              </button>
            )}
          </div>
        </div>

        {showMap && (
          <div className="study-card" style={{ borderColor: "var(--primary)" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "0.5rem", flexWrap: "wrap", marginBottom: "0.75rem" }}>
              <div>
                <h2 style={{ fontSize: "1rem", fontWeight: 700, margin: 0 }}>Mapa de respostas</h2>
                <p style={{ fontSize: "0.78rem", color: "var(--text-muted)", margin: "0.15rem 0 0" }}>
                  Clique em qualquer item para revisar ou completar.
                </p>
              </div>
              <div style={{ display: "flex", gap: "0.4rem" }}>
                <button
                  type="button"
                  onClick={() => setMapFilter("all")}
                  className={`map-pill ${mapFilter === "all" ? "is-done" : ""}`}
                >
                  Todas ({QUESTIONS.length})
                </button>
                <button
                  type="button"
                  onClick={() => setMapFilter("missing")}
                  className={`map-pill ${mapFilter === "missing" ? "is-missing" : ""}`}
                >
                  Faltam ({missingRequiredCount})
                </button>
              </div>
            </div>

            <div style={{ display: "flex", flexWrap: "wrap", gap: "0.45rem" }}>
              {filteredMap.map((q) => {
                const answered = Boolean(form[q.key]);
                return (
                  <button
                    key={q.key}
                    type="button"
                    onClick={() => jumpToQuestion(q)}
                    className={`map-pill ${answered ? "is-done" : q.required ? "is-missing" : ""}`}
                  >
                    {answered ? "✓ " : q.required ? "• " : ""}
                    {q.label.replace(" (opcional)", "").slice(0, 30)}
                    {q.label.length > 30 ? "..." : ""}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {partQuestions.map((q) => {
          const val = form[q.key];
          const answered = Boolean(val);
          const err = errors[q.key];

          return (
            <div
              key={q.key}
              ref={(el) => {
                itemRefs.current[q.key] = el;
              }}
              className={`q-block ${answered ? "is-answered" : ""}`}
            >
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: "0.65rem" }}>
                <label style={{ fontWeight: 700, fontSize: "0.95rem", lineHeight: 1.4 }}>
                  {q.label} {q.required && <span style={{ color: "var(--danger)" }}>*</span>}
                </label>

                {q.why && (
                  <button
                    type="button"
                    onClick={() => setWhyOpen((prev) => ({ ...prev, [q.key]: !prev[q.key] }))}
                    style={{
                      background: "transparent",
                      border: "none",
                      color: "var(--primary-strong)",
                      fontSize: "0.74rem",
                      fontWeight: 600,
                      cursor: "pointer",
                      flexShrink: 0,
                    }}
                  >
                    {whyOpen[q.key] ? "Ocultar nota" : "Por que perguntamos?"}
                  </button>
                )}
              </div>

              {q.why && whyOpen[q.key] && <div className="q-why">{q.why}</div>}

              {answered && isEditing(q.key) && (
                <div className="q-guard-bar">
                  <span>Respondida · modo revisão ativo</span>
                  <span style={{ fontSize: "0.74rem" }}>{val}</span>
                </div>
              )}

              {q.type === "number" && (
                <div style={{ marginTop: "0.75rem" }}>
                  <input
                    type="number"
                    min={18}
                    max={120}
                    inputMode="numeric"
                    value={val}
                    onChange={(e) => {
                      setForm((prev) => ({ ...prev, [q.key]: e.target.value }));
                      setErrors((prev) => ({ ...prev, [q.key]: "" }));
                    }}
                    placeholder={q.placeholder}
                    style={{
                      width: "100%",
                      maxWidth: "220px",
                      padding: "0.72rem 0.9rem",
                      borderRadius: "12px",
                      border: "1.5px solid var(--border-strong)",
                      background: "var(--surface-muted)",
                      color: "var(--text)",
                      fontSize: "0.95rem",
                      fontWeight: 600,
                    }}
                  />
                </div>
              )}

              {q.type === "text" && (
                <div style={{ marginTop: "0.75rem" }}>
                  <input
                    type="text"
                    value={val}
                    onChange={(e) => setForm((prev) => ({ ...prev, [q.key]: e.target.value }))}
                    placeholder={q.placeholder}
                    style={{
                      width: "100%",
                      padding: "0.72rem 0.9rem",
                      borderRadius: "12px",
                      border: "1.5px solid var(--border-strong)",
                      background: "var(--surface-muted)",
                      color: "var(--text)",
                      fontSize: "0.9rem",
                      boxSizing: "border-box",
                    }}
                  />
                </div>
              )}

              {q.type === "select" && (
                <div style={{ marginTop: "0.75rem" }}>
                  <select
                    value={val}
                    onChange={(e) => handleSelectOption(q, e.target.value)}
                    style={{
                      width: "100%",
                      padding: "0.75rem 0.9rem",
                      borderRadius: "12px",
                      border: "1.5px solid var(--border-strong)",
                      background: "var(--surface-muted)",
                      color: "var(--text)",
                      fontSize: "0.9rem",
                    }}
                  >
                    <option value="">Selecione...</option>
                    {q.options?.map((o) => (
                      <option key={o.value} value={o.value}>
                        {o.label}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {q.type === "options" && (
                <div className={`opt-grid ${q.binary ? "is-binary" : ""}`}>
                  {q.options?.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => handleSelectOption(q, opt.value)}
                      className={`opt-card ${val === opt.value ? "is-selected" : ""} ${opt.refusal ? "is-refusal" : ""}`}
                    >
                      <span
                        style={{
                          width: "18px",
                          height: "18px",
                          borderRadius: "999px",
                          border: "2px solid currentColor",
                          display: "inline-flex",
                          alignItems: "center",
                          justifyContent: "center",
                          fontSize: "0.68rem",
                          flexShrink: 0,
                        }}
                      >
                        {val === opt.value ? "●" : ""}
                      </span>
                      <span>{opt.label}</span>
                    </button>
                  ))}
                </div>
              )}

              {err && (
                <p style={{ color: "var(--danger)", fontSize: "0.8rem", fontWeight: 600, margin: "0.5rem 0 0" }}>
                  {err}
                </p>
              )}
            </div>
          );
        })}

        {reverseNextKey && (
          <div className="cs-continue-float">
            <button
              type="button"
              className="btn-primary"
              onClick={() => {
                const k = reverseNextKey;
                setReverseNextKey(null);
                itemRefs.current[k]?.scrollIntoView({ behavior: "smooth", block: "center" });
              }}
            >
              Continuar · Ir para pergunta pendente ↑
            </button>
          </div>
        )}

        {apiError && (
          <div
            role="alert"
            style={{
              padding: "0.85rem 1rem",
              borderRadius: "12px",
              border: "1px solid var(--danger)",
              background: "var(--danger-soft)",
              color: "var(--danger)",
              fontSize: "0.86rem",
              fontWeight: 600,
            }}
          >
            {apiError}
          </div>
        )}

        <div className="study-card" style={{ display: "flex", flexDirection: "column", gap: "0.75rem" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "0.75rem", flexWrap: "wrap" }}>
            <button
              type="button"
              onClick={() => (part > 0 ? setPart((p) => (p - 1) as 0 | 1 | 2) : navigate("/tcle"))}
              className="btn-secondary-pill"
            >
              {part > 0 ? "← Parte anterior" : "← Voltar ao TCLE"}
            </button>

            {part < 2 ? (
              <button
                type="button"
                onClick={handleNextPart}
                className={`btn-primary ${partMissingCount === 0 ? "is-ready" : ""}`}
              >
                Próxima parte →
              </button>
            ) : (
              <button
                type="button"
                onClick={handleSubmit}
                disabled={loading}
                className={`btn-primary ${allValid && !loading ? "is-ready" : ""}`}
              >
                {loading ? "Salvando perfil..." : "Avançar para CSS-33 →"}
              </button>
            )}
          </div>

          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "0.5rem", fontSize: "0.78rem", color: "var(--text-subtle)" }}>
            <span>
              {requiredAll.length - missingRequiredCount}/{requiredAll.length} itens obrigatórios respondidos
            </span>
            <button
              type="button"
              onClick={() => setShowMap((v) => !v)}
              className="inline-link"
              style={{ fontSize: "0.8rem" }}
            >
              {showMap ? "Fechar mapa de respostas" : "Ver mapa de respostas"}
            </button>
          </div>
        </div>
      </div>

      {activityHint && <div className="cs-activity-pill">{activityHint}</div>}
    </StudyLayout>
  );
}
