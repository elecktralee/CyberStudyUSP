import React, { useEffect, useState, useCallback, useMemo } from "react";
import { useNavigate } from "react-router";
import { AdminLayout } from "../../components/admin/AdminLayout";
import { DataTable, Column } from "../../components/admin/DataTable";
import { adminApi } from "../../utils/api";
import { Trash2, RefreshCw, Eye, EyeOff, FileUser, Info, PackageCheck } from "lucide-react";

const TECHNICAL_PARTICIPANT_KEYS = new Set([
  "ip_address",
  "user_agent",
  "country",
  "state",
  "city",
  "consent_type",
  "consent_at",
  "session_start",
  "session_end",
]);

type Dataset =
  | "participants"
  | "sociodemografico"
  | "css33"
  | "gad7"
  | "gse"
  | "igt-summary"
  | "igt-trials";

interface TableViewPageProps {
  dataset: Dataset;
}

const CONFIGS: Record<Dataset, {
  title: string;
  subtitle: string;
  guide?: {
    heading: string;
    cards: { title: string; body: string }[];
  };
  fetchFn: () => Promise<any[]>;
  columns: Column[];
}> = {
  participants: {
    title: "Participantes & Prontuários",
    subtitle: "Lista de sessões coletadas · clique em Prontuário para linha do tempo e escores",
    fetchFn: () => adminApi.participants(),
    columns: [
      { key: "participant_id", label: "ID", tooltip: "Identificador interno anônimo (UUID) da sessão", render: (v) => <span className="font-mono text-xs">{String(v).slice(0, 8)}…</span> },
      { key: "created_at", label: "Data", render: (v) => v ? new Date(v).toLocaleString("pt-BR") : "—" },
      { key: "status", label: "Status", render: (v) => (
        <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${v === "completed" ? "bg-green-100 text-green-700" : "bg-amber-100 text-amber-700"}`}>
          {v === "completed" ? "Concluído" : "Em progresso"}
        </span>
      )},
      { key: "shared_summary", label: "Compartilhou", render: (_v, row) => {
        const img = Boolean(row.shared_image);
        const lnk = Boolean(row.shared_link);
        if (!img && !lnk) return <span className="text-slate-400 text-xs">Não</span>;
        return (
          <div className="flex flex-wrap gap-1">
            {img && (
              <span className="px-2 py-0.5 rounded-full text-xs font-medium bg-indigo-100 text-indigo-700" title={`${row.share_image_count || 1}x imagem`}>
                Imagem{Number(row.share_image_count || 0) > 1 ? ` (${row.share_image_count})` : ""}
              </span>
            )}
            {lnk && (
              <span className="px-2 py-0.5 rounded-full text-xs font-medium bg-sky-100 text-sky-700" title={`${row.share_link_count || 1}x link`}>
                Link{Number(row.share_link_count || 0) > 1 ? ` (${row.share_link_count})` : ""}
              </span>
            )}
          </div>
        );
      }},
      { key: "duration_minutes", label: "Duração (min)", render: (v) => v != null ? `${Number(v).toFixed(1)} min` : "—" },
      { key: "device_type", label: "Dispositivo" },
      { key: "browser", label: "Navegador" },
      { key: "os", label: "SO" },
      { key: "country", label: "País" },
      { key: "state", label: "Estado" },
      { key: "city", label: "Cidade" },
      { key: "ip_address", label: "IP" },
      { key: "user_agent", label: "User-Agent" },
      { key: "igt_group", label: "Grupo IGT" },
      { key: "consent_type", label: "Consentimento" },
      { key: "consent_at", label: "Consent. em", render: (v) => v ? new Date(v).toLocaleString("pt-BR") : "—" },
      { key: "session_start", label: "Início", render: (v) => v ? new Date(v).toLocaleString("pt-BR") : "—" },
      { key: "session_end", label: "Fim", render: (v) => v ? new Date(v).toLocaleString("pt-BR") : "—" },
    ],
  },

  sociodemografico: {
    title: "Dados Sociodemográficos",
    subtitle: "Perfil etário, regional e hábitos de saúde online",
    fetchFn: () => adminApi.sociodemographic(),
    columns: [
      { key: "participant_id", label: "ID", tooltip: "Identificador anônimo da sessão", render: (v) => <span className="font-mono text-xs">{String(v).slice(0, 8)}…</span> },
      { key: "created_at", label: "Data", render: (v) => v ? new Date(v).toLocaleString("pt-BR") : "—" },
      { key: "age", label: "Idade" },
      { key: "gender", label: "Gênero" },
      { key: "race_color", label: "Cor/Raça" },
      { key: "religion", label: "Religião" },
      { key: "education", label: "Escolaridade" },
      { key: "occupation", label: "Ocupação" },
      { key: "marital_status", label: "Estado Civil" },
      { key: "monthly_income", label: "Renda" },
      { key: "internet_hours", label: "Horas/dia Internet" },
      { key: "chronic_condition", label: "Condição Crônica" },
      { key: "psychiatric_diagnosis", label: "Diagnóstico Ansiedade" },
      { key: "medications", label: "Medicação" },
      { key: "health_search_frequency", label: "Freq. Busca Saúde" },
      { key: "healthcare_access", label: "Acesso à Saúde" },
      { key: "state_uf", label: "UF (declarada)" },
      { key: "fora_faixa_alvo", label: "Fora da faixa-alvo (26+)", tooltip: "Marca não destrutiva para separar 26+ da amostra primária 18-25 anos", render: (v) => v === undefined || v === null ? <span className="text-slate-400 text-xs">—</span> : v ? <span className="text-amber-600 text-xs font-medium">Sim</span> : <span className="text-slate-400 text-xs">Não</span> },
    ],
  },

  css33: {
    title: "CSS-33 · Respostas",
    subtitle: "Pontuação estrita 0-4 por item (total 0-132; 5 itens não pertencem às 5 subescalas)",
    fetchFn: () => adminApi.css33(),
    columns: [
      { key: "participant_id", label: "ID", render: (v) => <span className="font-mono text-xs">{String(v).slice(0, 8)}…</span> },
      { key: "created_at", label: "Data", render: (v) => v ? new Date(v).toLocaleString("pt-BR") : "—" },
      { key: "total_score", label: "Escore Total", tooltip: "Soma dos 33 itens (0-132)", render: (v) => <span className="font-bold text-indigo-700">{v}</span> },
      { key: "score_compulsion", label: "Compulsão", tooltip: "Subescala Compulsão (0-28)" },
      { key: "score_distress", label: "Sofrimento", tooltip: "Subescala Sofrimento (0-16)" },
      { key: "score_excess", label: "Excessividade", tooltip: "Subescala Excessividade (0-32)" },
      { key: "score_reassurance", label: "Reasseguramento", tooltip: "Subescala Reasseguramento (0-16)" },
      { key: "score_distrust", label: "Desconfiança", tooltip: "Subescala Desconfiança (0-20)" },
      ...Array.from({ length: 33 }, (_, i) => ({
        key: `responses`,
        label: `Item ${i + 1}`,
        render: (_v: any, row: any) => row.responses?.[`item_${i + 1}`] ?? "—",
      })).map((col, i) => ({ ...col, key: `item_${i + 1}` })),
    ],
  },

  gad7: {
    title: "GAD-7 · Respostas",
    subtitle: "Covariável de ansiedade generalizada (0-21; >=10 é rastreio de atenção, não diagnóstico)",
    fetchFn: () => adminApi.gad7(),
    columns: [
      { key: "participant_id", label: "ID", render: (v) => <span className="font-mono text-xs">{String(v).slice(0, 8)}…</span> },
      { key: "created_at", label: "Data", render: (v) => v ? new Date(v).toLocaleString("pt-BR") : "—" },
      { key: "total_score", label: "Escore Total", tooltip: "Soma dos 7 itens (0-21)", render: (v) => <span className="font-bold text-sky-700">{v}</span> },
      ...Array.from({ length: 7 }, (_, i) => ({
        key: `item_${i + 1}`,
        label: `Item ${i + 1}`,
        render: (_v: any, row: any) => row.responses?.[`item_${i + 1}`] ?? "—",
      })),
    ],
  },

  gse: {
    title: "GSE · Respostas",
    subtitle: "Moderadora de autoeficácia geral percebida (10-40 pontos)",
    fetchFn: () => adminApi.gse(),
    columns: [
      { key: "participant_id", label: "ID", render: (v) => <span className="font-mono text-xs">{String(v).slice(0, 8)}…</span> },
      { key: "created_at", label: "Data", render: (v) => v ? new Date(v).toLocaleString("pt-BR") : "—" },
      { key: "total_score", label: "Escore Total", tooltip: "Soma dos 10 itens (10-40)", render: (v) => <span className="font-bold text-emerald-700">{v}</span> },
      ...Array.from({ length: 10 }, (_, i) => ({
        key: `item_${i + 1}`,
        label: `Item ${i + 1}`,
        render: (_v: any, row: any) => row.responses?.[`item_${i + 1}`] ?? "—",
      })),
    ],
  },

  "igt-summary": {
    title: "IGT · Blocos",
    subtitle: "Resumo das 100 tentativas e escore líquido (C+D)-(A+B) em 5 blocos de 20",
    guide: {
      heading: "Como usar a aba IGT · Blocos na análise",
      cards: [
        {
          title: "1 linha por participante",
          body: "Reúne total_trials (esperado = 100), saldo final (início em R$ 2.000), contagem C+D vs A+B e o escore líquido NET Total = (C+D)-(A+B), que varia de -100 a +100 e é o desfecho primário da moderação CSS-33 x GSE.",
        },
        {
          title: "Curva de aprendizagem (NET1 a NET5)",
          body: "Cada coluna net1..net5 mede (C+D)-(A+B) em blocos de 20 jogadas (-20 a +20). Blocos 1 e 2 refletem ambiguidade inicial; Blocos 3 a 5 mostram se o participante aprendeu quais baralhos compensam a longo prazo.",
        },
        {
          title: "O que rodar fora do painel",
          body: "Para comparar os 5 blocos no tempo use Modelo Linear Misto (LMM) ou teste de Friedman. Para cruzar com CSS-33, GAD-7 e GSE já filtrando elegíveis (18-25), prefira Exportar & Serviços -> participantes_largo.csv.",
        },
      ],
    },
    fetchFn: () => adminApi.igtSummary(),
    columns: [
      { key: "participant_id", label: "ID", render: (v) => <span className="font-mono text-xs">{String(v).slice(0, 8)}…</span> },
      { key: "created_at", label: "Data", render: (v) => v ? new Date(v).toLocaleString("pt-BR") : "—" },
      { key: "total_trials", label: "Tentativas" },
      {
        key: "final_balance", label: "Saldo Final",
        render: (v) => {
          const val = Number(v);
          return <span className={`font-bold ${val >= 2000 ? "text-green-600" : "text-red-600"}`}>
            {new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(val)}
          </span>;
        }
      },
      { key: "count_advantageous", label: "N Vantaj. (C+D)" },
      { key: "count_disadvantageous", label: "N Desvantaj. (A+B)" },
      {
        key: "net_total", label: "NET Total",
        render: (v) => <span className={`font-bold ${Number(v) >= 0 ? "text-green-600" : "text-red-500"}`}>{Number(v) >= 0 ? "+" : ""}{v}</span>
      },
      { key: "net1", label: "NET 1–20", render: (v) => <span className={Number(v) >= 0 ? "text-green-600" : "text-red-500"}>{Number(v) >= 0 ? "+" : ""}{v}</span> },
      { key: "net2", label: "NET 21–40", render: (v) => <span className={Number(v) >= 0 ? "text-green-600" : "text-red-500"}>{Number(v) >= 0 ? "+" : ""}{v}</span> },
      { key: "net3", label: "NET 41–60", render: (v) => <span className={Number(v) >= 0 ? "text-green-600" : "text-red-500"}>{Number(v) >= 0 ? "+" : ""}{v}</span> },
      { key: "net4", label: "NET 61–80", render: (v) => <span className={Number(v) >= 0 ? "text-green-600" : "text-red-500"}>{Number(v) >= 0 ? "+" : ""}{v}</span> },
      { key: "net5", label: "NET 81–100", render: (v) => <span className={Number(v) >= 0 ? "text-green-600" : "text-red-500"}>{Number(v) >= 0 ? "+" : ""}{v}</span> },
    ],
  },

  "igt-trials": {
    title: "IGT · Tentativas",
    subtitle: "Série longa tentativa a tentativa (base para ρDCCA intraindividual)",
    guide: {
      heading: "Como usar a aba IGT · Tentativas na análise",
      cards: [
        {
          title: "100 linhas por participante (série longa)",
          body: "Registra cada jogada de 1 a 100 em ordem cronológica: deck_chosen (A/B desvantajosos; C/D vantajosos), ganho, perda, líquido, saldo acumulado (running_total) e categoria advantageous (0/1).",
        },
        {
          title: "Base obrigatória do ρDCCA intraindividual",
          body: "Conforme Zebende (2011), o coeficiente ρDCCA deve ser calculado estritamente dentro da série de 100 tentativas de cada indivíduo (ex.: escolha vantajosa x TR ou saldo acumulado), nunca transversalmente entre pessoas.",
        },
        {
          title: "Tempo de Resposta (TR) e Entrada",
          body: "response_time_ms costuma ter cauda longa (use mediana ou GLMM Gamma/Inversa Gaussiana). Note que hover_switches vale apenas para mouse; em input_type = touch (celular) tende a zero por desenho.",
        },
      ],
    },
    fetchFn: () => adminApi.igtTrials(),
    columns: [
      { key: "participant_id", label: "ID", render: (v) => <span className="font-mono text-xs">{String(v).slice(0, 8)}…</span> },
      { key: "trial_number", label: "Tentativa" },
      {
        key: "deck_chosen", label: "Baralho",
        render: (v) => {
          const colors: Record<string, string> = {
            A: "bg-blue-100 text-blue-700",
            B: "bg-blue-100 text-blue-700",
            C: "bg-emerald-100 text-emerald-700",
            D: "bg-emerald-100 text-emerald-700"
          };
          const type = (v === "A" || v === "B") ? "Desv." : "Vant.";
          return <span className={`px-2 py-0.5 rounded font-bold text-xs ${colors[v] || ""}`}>{v} ({type})</span>;
        }
      },
      { key: "gain", label: "Ganho", render: (v) => <span className="text-green-600 font-medium">+R${v}</span> },
      { key: "loss", label: "Perda", render: (v) => Number(v) > 0 ? <span className="text-red-500 font-medium">−R${v}</span> : <span className="text-slate-300">—</span> },
      { key: "net_gain", label: "Líquido", render: (v) => <span className={Number(v) >= 0 ? "text-green-600 font-medium" : "text-red-500 font-medium"}>{Number(v) >= 0 ? "+" : ""}R${v}</span> },
      { key: "running_total", label: "Saldo", render: (v) => <span className={Number(v) >= 2000 ? "text-green-600" : "text-red-500"}>R${v}</span> },
      { key: "response_time_ms", label: "TR (ms)" },
      { key: "hover_switches", label: "Trocas Mouse (Hover)", render: (v) => <span className="font-mono text-xs">{v ?? 0}</span> },
      { key: "deck_position", label: "Posição (1-4)", render: (v) => <span className="text-xs text-slate-500">{v ?? "-"}</span> },
      { key: "advantageous", label: "Categoria", render: (v) => v ? <span className="text-emerald-600 text-xs font-medium">Vantajoso</span> : <span className="text-red-500 text-xs font-medium">Desvantajoso</span> },
      {
        key: "input_type",
        label: "Entrada (Mouse/Toque)",
        render: (v) => {
          const val = String(v || "").toLowerCase();
          if (val === "mouse") return <span className="px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 text-xs font-semibold">Mouse (PC)</span>;
          if (val === "touch") return <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-xs font-semibold">Toque (Cel)</span>;
          return <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 text-xs">{v || "-"}</span>;
        },
      },
    ],
  },
};

// Flatten CSS-33 responses into individual columns for the table
function flattenData(dataset: Dataset, data: any[]): any[] {
  if (dataset === "participants") {
    return data.map((row) => {
      const img = Boolean(row.shared_image);
      const lnk = Boolean(row.shared_link);
      const parts: string[] = [];
      if (img) parts.push(`Imagem (${Number(row.share_image_count || 1)})`);
      if (lnk) parts.push(`Link (${Number(row.share_link_count || 1)})`);
      return {
        ...row,
        shared_summary: parts.length > 0 ? parts.join(" + ") : "Não",
      };
    });
  }
  if (dataset === "css33" || dataset === "gad7" || dataset === "gse") {
    return data.map(row => {
      const flat: Record<string, any> = { ...row };
      if (row.responses && typeof row.responses === "object") {
        Object.entries(row.responses).forEach(([k, v]) => { flat[k] = v; });
      }
      return flat;
    });
  }
  return data;
}

export default function TableViewPage({ dataset }: TableViewPageProps) {
  const navigate = useNavigate();
  const [data, setData] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [showTechnical, setShowTechnical] = useState(false);
  const [quickFilter, setQuickFilter] = useState<string>("all");

  const config = CONFIGS[dataset];

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const raw = await config.fetchFn();
      setData(flattenData(dataset, raw));
    } catch (e: any) {
      setError("Erro ao carregar dados: " + e.message);
    } finally {
      setLoading(false);
    }
  }, [dataset, config]);

  useEffect(() => {
    setQuickFilter("all");
    load();
  }, [load]);

  const filteredData = useMemo(() => {
    if (dataset === "participants") {
      if (quickFilter === "completed") return data.filter((r) => r.status === "completed");
      if (quickFilter === "in_progress") return data.filter((r) => r.status !== "completed");
      if (quickFilter === "shared") return data.filter((r) => r.shared_image || r.shared_link);
    }
    if (dataset === "sociodemografico") {
      if (quickFilter === "target_18_25") return data.filter((r) => !r.fora_faixa_alvo && Number(r.age) >= 18 && Number(r.age) <= 25);
      if (quickFilter === "age_26_plus") return data.filter((r) => Boolean(r.fora_faixa_alvo) || Number(r.age) > 25);
    }
    return data;
  }, [data, dataset, quickFilter]);

  const visibleColumns = useMemo(() => {
    const baseCols =
      dataset === "participants" && !showTechnical
        ? config.columns.filter((c) => !TECHNICAL_PARTICIPANT_KEYS.has(c.key))
        : config.columns;

    if (dataset !== "participants") return baseCols;

    return [
      ...baseCols,
      {
        key: "open_dossier",
        label: "Prontuário",
        sortable: false,
        render: (_v: any, row: any) => (
          <button
            type="button"
            onClick={() => navigate(`/admin/participante/${row.participant_id}`)}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-indigo-50 text-indigo-700 hover:bg-indigo-100 text-xs font-semibold transition-colors"
            title="Abrir linha do tempo, bandeiras de qualidade e curva IGT"
          >
            <FileUser size={13} />
            Abrir
          </button>
        ),
      },
      {
        key: "actions",
        label: "Piloto",
        sortable: false,
        tooltip: "Exclusivo da fase piloto. Bloquear antes da coleta oficial.",
        render: (_v: any, row: any) => (
          <button
            type="button"
            title="Apagar registro de teste (uso exclusivo em piloto)"
            aria-label="Apagar registro de teste"
            onClick={async () => {
              const confirmacao = window.confirm(
                "MODO PILOTO: Deseja realmente apagar todos os dados deste registro de teste? Esta ação não pode ser desfeita e não deve ser usada após o início da coleta oficial."
              );
              if (confirmacao) {
                try {
                  await adminApi.deleteParticipant(row.participant_id);
                  setData((prev) => prev.filter((p) => p.participant_id !== row.participant_id));
                } catch (err) {
                  console.error("Erro ao deletar participante", err);
                  alert("Falha ao apagar registro de teste");
                }
              }
            }}
            className="text-red-600 hover:text-red-800 p-1 rounded hover:bg-red-50"
          >
            <Trash2 size={15} />
          </button>
        ),
      },
    ];
  }, [config.columns, dataset, navigate, showTechnical]);

  return (
    <AdminLayout>
      <div className="space-y-4">
        <div className="flex items-start sm:items-center justify-between flex-wrap gap-3">
          <div>
            <h2 className="text-2xl font-bold text-slate-800">{config.title}</h2>
            <p className="text-slate-500 text-sm mt-0.5">{config.subtitle}</p>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            {dataset === "participants" && (
              <button
                type="button"
                onClick={() => setShowTechnical((s) => !s)}
                className={`flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold border transition-colors ${
                  showTechnical
                    ? "bg-amber-50 border-amber-200 text-amber-800"
                    : "bg-white border-slate-200 text-slate-600 hover:bg-slate-50"
                }`}
                title="Exibir ou ocultar IP, User-Agent, país/cidade e timestamps técnicos"
              >
                {showTechnical ? <EyeOff size={14} /> : <Eye size={14} />}
                {showTechnical ? "Ocultar campos técnicos" : "Mostrar campos técnicos (IP/UA)"}
              </button>
            )}
            <button
              onClick={load}
              className="flex items-center gap-2 px-4 py-2 bg-white border border-slate-200 rounded-lg text-sm text-slate-600 hover:bg-slate-50 transition-colors"
            >
              <RefreshCw size={14} />
              Atualizar
            </button>
          </div>
        </div>

        {(dataset === "participants" || dataset === "sociodemografico") && (
          <div className="flex flex-wrap gap-2">
            {dataset === "participants" &&
              [
                { id: "all", label: `Todos (${data.length})` },
                { id: "completed", label: `Concluídos (${data.filter((r) => r.status === "completed").length})` },
                { id: "in_progress", label: `Em progresso (${data.filter((r) => r.status !== "completed").length})` },
                { id: "shared", label: `Compartilharam (${data.filter((r) => r.shared_image || r.shared_link).length})` },
              ].map((pill) => (
                <button
                  key={pill.id}
                  type="button"
                  onClick={() => setQuickFilter(pill.id)}
                  className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition-colors ${
                    quickFilter === pill.id
                      ? "bg-indigo-600 border-indigo-600 text-white"
                      : "bg-white border-slate-200 text-slate-600 hover:bg-slate-50"
                  }`}
                >
                  {pill.label}
                </button>
              ))}
            {dataset === "sociodemografico" &&
              [
                { id: "all", label: `Todos (${data.length})` },
                { id: "target_18_25", label: "Faixa principal (18-25)" },
                { id: "age_26_plus", label: "Coorte extra (26+)" },
              ].map((pill) => (
                <button
                  key={pill.id}
                  type="button"
                  onClick={() => setQuickFilter(pill.id)}
                  className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition-colors ${
                    quickFilter === pill.id
                      ? "bg-indigo-600 border-indigo-600 text-white"
                      : "bg-white border-slate-200 text-slate-600 hover:bg-slate-50"
                  }`}
                >
                  {pill.label}
                </button>
              ))}
          </div>
        )}

        {error && (
          <div className="bg-red-50 border border-red-200 text-red-700 rounded-xl p-4">{error}</div>
        )}

        {config.guide && (
          <details className="bg-slate-50 border border-slate-200 rounded-2xl p-4 text-xs text-slate-700" open>
            <summary className="cursor-pointer font-bold text-slate-800 flex items-center justify-between gap-2 select-none">
              <span className="inline-flex items-center gap-2">
                <Info size={15} className="text-indigo-600" />
                {config.guide.heading}
              </span>
              <button
                type="button"
                onClick={(e) => {
                  e.preventDefault();
                  navigate("/admin/exportar");
                }}
                className="inline-flex items-center gap-1 text-indigo-600 hover:underline font-semibold"
              >
                <PackageCheck size={14} />
                Ir para Exportar & Serviços
              </button>
            </summary>
            <div className="mt-3 grid grid-cols-1 md:grid-cols-3 gap-3 leading-relaxed">
              {config.guide.cards.map((card) => (
                <div key={card.title} className="bg-white border border-slate-200 rounded-xl p-3">
                  <p className="font-bold text-slate-800 mb-1">{card.title}</p>
                  <p className="text-slate-600">{card.body}</p>
                </div>
              ))}
            </div>
          </details>
        )}

        <DataTable
          data={filteredData}
          columns={visibleColumns}
          title={config.title}
          loading={loading}
          emptyMessage="Nenhum dado encontrado para esta base"
        />
      </div>
    </AdminLayout>
  );
}
