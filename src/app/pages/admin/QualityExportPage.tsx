import React, { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router";
import { AdminLayout } from "../../components/admin/AdminLayout";
import { adminApi } from "../../utils/api";
import { buildUnifiedQualityRows, type ParticipantQualityRow } from "../../utils/researchFlags";
import { downloadCodebookCSV, downloadCodebookMarkdown } from "../../data/studyGuideData";
import {
  LAST_EXPORT_KEY,
  buildWideExport,
  buildItemsExport,
  buildTrialsExport,
  buildContactsExport,
  formatDelimitedString,
  triggerTextDownload,
} from "../../utils/exportHelpers";
import {
  Download,
  RefreshCw,
  CheckCircle2,
  AlertTriangle,
  Eye,
  FileSpreadsheet,
  ShieldCheck,
  PackageCheck,
} from "lucide-react";

const STANDARD_CSV_FORMAT = {
  delimiter: "," as const,
  missingToken: "" as const,
  booleanFormat: "native" as const,
  bom: true,
};

export default function QualityExportPage() {
  const navigate = useNavigate();
  const [rows, setRows] = useState<ParticipantQualityRow[]>([]);
  const [allTrials, setAllTrials] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [onlyEligible, setOnlyEligible] = useState(false);
  const [excludeTechnical, setExcludeTechnical] = useState(true);
  const [filterMode, setFilterMode] = useState<"all" | "eligible" | "flagged" | "incomplete">("all");
  const [exportingTrials, setExportingTrials] = useState(false);
  const [lastExportAt, setLastExportAt] = useState<string>(() => localStorage.getItem(LAST_EXPORT_KEY) || "");

  const load = async () => {
    setLoading(true);
    setError("");
    try {
      const [parts, socio, css33, gad7, gse, igtSum, trials] = await Promise.all([
        adminApi.participants(),
        adminApi.sociodemographic(),
        adminApi.css33(),
        adminApi.gad7(),
        adminApi.gse(),
        adminApi.igtSummary(),
        adminApi.igtTrials(),
      ]);
      setRows(buildUnifiedQualityRows(parts, socio, css33, gad7, gse, igtSum));
      setAllTrials(trials || []);
    } catch (e: any) {
      setError(e?.message || "Erro ao carregar dados de conferência.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const markExportNow = () => {
    const label = new Date().toLocaleString("pt-BR");
    localStorage.setItem(LAST_EXPORT_KEY, label);
    setLastExportAt(label);
  };

  const isMobileRow = (r: ParticipantQualityRow) =>
    /Mobile|Android|iPhone|iPad/i.test(String(r.participant?.user_agent || ""));

  const medianNum = (arr: number[]): number | null => {
    if (arr.length === 0) return null;
    const s = [...arr].sort((a, b) => a - b);
    const mid = Math.floor(s.length / 2);
    return s.length % 2 !== 0 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
  };

  const fmtSec = (sec: number | null) => {
    if (sec === null || !Number.isFinite(sec) || sec < 0) return "-";
    if (sec < 60) return `${Math.round(sec)}s`;
    const m = Math.floor(sec / 60);
    const s = Math.round(sec % 60);
    return `${m}m ${s}s`;
  };

  const funnel = useMemo(() => {
    const total = rows.length || 1;
    const steps = [
      { label: "1. Acessaram / Iniciaram", list: rows },
      { label: "2. Aceitaram TCLE", list: rows.filter((r) => r.flag_tcle) },
      { label: "3. Perfil Sociodemográfico", list: rows.filter((r) => Boolean(r.socio)) },
      { label: "4. CSS-33", list: rows.filter((r) => Boolean(r.css33)) },
      { label: "5. GAD-7", list: rows.filter((r) => Boolean(r.gad7)) },
      { label: "6. GSE", list: rows.filter((r) => Boolean(r.gse)) },
      { label: "7. IGT (100 jogadas)", list: rows.filter((r) => r.flag_igt_100) },
      { label: "Elegíveis 18–25 completas", list: rows.filter((r) => r.flag_elegivel_analise) },
    ];
    return steps.map((s, idx) => {
      const count = s.list.length;
      const prevCount = idx > 0 ? steps[idx - 1].list.length : count;
      const drop = idx > 0 && idx < 7 ? prevCount - count : 0;
      const dropPct = idx > 0 && idx < 7 && prevCount > 0 ? Math.round((drop / prevCount) * 100) : 0;
      const mobileCount = s.list.filter(isMobileRow).length;
      const pcCount = count - mobileCount;
      return {
        label: s.label,
        count,
        pct: rows.length > 0 ? Math.round((count / total) * 100) : 0,
        drop,
        dropPct,
        pcCount,
        mobileCount,
      };
    });
  }, [rows]);

  const stageTimesAndDropout = useMemo(() => {
    const parseTs = (v: any) => {
      if (!v) return null;
      const t = new Date(v).getTime();
      return Number.isFinite(t) ? t : null;
    };
    const stagePairs: { label: string; getA: (r: ParticipantQualityRow) => number | null; getB: (r: ParticipantQualityRow) => number | null }[] = [
      { label: "Capa → TCLE", getA: (r) => parseTs(r.participant?.session_start), getB: (r) => parseTs(r.participant?.consent_at) },
      { label: "TCLE → Perfil", getA: (r) => parseTs(r.participant?.consent_at), getB: (r) => parseTs(r.socio?.created_at || r.socio?.completed_at) },
      { label: "Perfil → CSS-33", getA: (r) => parseTs(r.socio?.created_at || r.socio?.completed_at), getB: (r) => parseTs(r.css33?.created_at || r.css33?.completed_at) },
      { label: "CSS-33 → GAD-7", getA: (r) => parseTs(r.css33?.created_at || r.css33?.completed_at), getB: (r) => parseTs(r.gad7?.created_at || r.gad7?.completed_at) },
      { label: "GAD-7 → GSE", getA: (r) => parseTs(r.gad7?.created_at || r.gad7?.completed_at), getB: (r) => parseTs(r.gse?.created_at || r.gse?.completed_at) },
      { label: "GSE → Fim do IGT", getA: (r) => parseTs(r.gse?.created_at || r.gse?.completed_at), getB: (r) => parseTs(r.igtSum?.created_at || r.igtSum?.completed_at) },
    ];

    const stageMedians = stagePairs.map((sp) => {
      const allSec: number[] = [];
      const pcSec: number[] = [];
      const mobSec: number[] = [];
      for (const r of rows) {
        const a = sp.getA(r);
        const b = sp.getB(r);
        if (a !== null && b !== null && b >= a) {
          const sec = (b - a) / 1000;
          if (sec <= 7200) {
            allSec.push(sec);
            if (isMobileRow(r)) mobSec.push(sec);
            else pcSec.push(sec);
          }
        }
      }
      return {
        label: sp.label,
        n: allSec.length,
        medAll: fmtSec(medianNum(allSec)),
        medPc: fmtSec(medianNum(pcSec)),
        medMob: fmtSec(medianNum(mobSec)),
      };
    });

    const maxTrialByPid = new Map<string, number>();
    for (const t of allTrials) {
      const pid = String(t?.participant_id || "");
      const tn = Number(t?.trial_number || 0);
      if (!pid || !tn) continue;
      const cur = maxTrialByPid.get(pid) || 0;
      if (tn > cur) maxTrialByPid.set(pid, tn);
    }

    const incompleteIgtStops = rows
      .filter((r) => !r.flag_igt_100 && (maxTrialByPid.get(r.participant_id) || 0) > 0)
      .map((r) => {
        const lastTrial = maxTrialByPid.get(r.participant_id) || 0;
        return {
          pid: r.participant_id,
          lastTrial,
          block: Math.ceil(lastTrial / 20),
          device: isMobileRow(r) ? "Celular" : "PC",
        };
      });

    return { stageMedians, incompleteIgtStops };
  }, [rows, allTrials]);

  const mouseTouchSummary = useMemo(() => {
    const mouseTrials = allTrials.filter((t) => String(t?.input_type || "").toLowerCase() === "mouse");
    const touchTrials = allTrials.filter((t) => String(t?.input_type || "").toLowerCase() === "touch");
    const otherTrials = allTrials.length - mouseTrials.length - touchTrials.length;

    const rtsMouse = mouseTrials.map((t) => Number(t?.response_time_ms)).filter((n) => Number.isFinite(n) && n > 0);
    const rtsTouch = touchTrials.map((t) => Number(t?.response_time_ms)).filter((n) => Number.isFinite(n) && n > 0);

    const hoversMouse = mouseTrials.map((t) => Number(t?.hover_switches ?? 0));
    const mouseWithHover = hoversMouse.filter((h) => h > 0).length;
    const avgHoverMouse =
      hoversMouse.length > 0 ? +(hoversMouse.reduce((a, b) => a + b, 0) / hoversMouse.length).toFixed(2) : null;
    const maxHoverMouse = hoversMouse.length > 0 ? Math.max(...hoversMouse) : 0;

    return {
      total: allTrials.length,
      mouseCount: mouseTrials.length,
      touchCount: touchTrials.length,
      otherCount: otherTrials,
      mousePct: allTrials.length > 0 ? Math.round((mouseTrials.length / allTrials.length) * 100) : 0,
      touchPct: allTrials.length > 0 ? Math.round((touchTrials.length / allTrials.length) * 100) : 0,
      medRtMouse: medianNum(rtsMouse),
      medRtTouch: medianNum(rtsTouch),
      mouseWithHover,
      avgHoverMouse,
      maxHoverMouse,
    };
  }, [allTrials]);

  const exportTargetRows = useMemo(
    () => (onlyEligible ? rows.filter((r) => r.flag_elegivel_analise) : rows),
    [rows, onlyEligible]
  );

  const visibleTableRows = useMemo(() => {
    return rows.filter((r) => {
      if (filterMode === "eligible") return r.flag_elegivel_analise;
      if (filterMode === "flagged") return r.flag_26_plus || r.flag_longstring_alerta || r.flag_tempo_atipico;
      if (filterMode === "incomplete") return !r.flag_igt_100 || !r.flag_escalas_completas;
      return true;
    });
  }, [rows, filterMode]);

  const handleExportWide = () => {
    const date = new Date().toISOString().slice(0, 10);
    const wide = buildWideExport(exportTargetRows, excludeTechnical);
    triggerTextDownload(
      `participantes_largo_${date}.csv`,
      formatDelimitedString(wide.headers, wide.rows, STANDARD_CSV_FORMAT)
    );
    markExportNow();
  };

  const handleExportItems = () => {
    const date = new Date().toISOString().slice(0, 10);
    const items = buildItemsExport(exportTargetRows);
    triggerTextDownload(
      `escalas_itens_${date}.csv`,
      formatDelimitedString(items.headers, items.rows, STANDARD_CSV_FORMAT)
    );
    markExportNow();
  };

  const handleExportTrials = async () => {
    setExportingTrials(true);
    try {
      const date = new Date().toISOString().slice(0, 10);
      const allTrials = await adminApi.igtTrials();
      const trials = buildTrialsExport(exportTargetRows, allTrials);
      triggerTextDownload(
        `igt_tentativas_${date}.csv`,
        formatDelimitedString(trials.headers, trials.rows, STANDARD_CSV_FORMAT)
      );
      markExportNow();
    } catch (e: any) {
      alert("Erro ao exportar tentativas do IGT: " + (e?.message || "desconhecido"));
    } finally {
      setExportingTrials(false);
    }
  };

  const handleExportContacts = async () => {
    try {
      const date = new Date().toISOString().slice(0, 10);
      const contacts = await adminApi.contacts();
      const data = buildContactsExport(contacts);
      triggerTextDownload(
        `contatos_optin_${date}.csv`,
        formatDelimitedString(data.headers, data.rows, STANDARD_CSV_FORMAT)
      );
      markExportNow();
    } catch (e: any) {
      alert("Erro ao exportar contatos: " + (e?.message || "desconhecido"));
    }
  };

  return (
    <AdminLayout>
      <div className="space-y-6 max-w-6xl mx-auto">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h2 className="text-2xl font-black text-slate-800 tracking-tight">Conferência, Qualidade e Exportação</h2>
            <p className="text-sm text-slate-500 mt-0.5">
              Funil por etapa, flags de elegibilidade sem exclusão de dados brutos e exportação pronta para JASP, jamovi e R.
            </p>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            {lastExportAt && (
              <span className="text-xs px-3 py-1.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 font-medium">
                Última exportação: {lastExportAt}
              </span>
            )}
            <button
              type="button"
              onClick={load}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-sm font-semibold"
            >
              <RefreshCw className="w-4 h-4" />
              Atualizar
            </button>
          </div>
        </div>

        {error && <div className="bg-red-50 border border-red-200 text-red-700 rounded-2xl p-4 text-sm">{error}</div>}

        {/* Funil + Export presets */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {/* Funil */}
          <section className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-bold text-slate-800 text-sm">Funil da Coleta (PC vs. Celular e Perda por Etapa)</h3>
            </div>
            <div className="space-y-2.5">
              {funnel.map((st) => (
                <div key={st.label} className="space-y-1">
                  <div className="flex justify-between items-center text-xs gap-2 flex-wrap">
                    <span className="font-medium text-slate-700">{st.label}</span>
                    <span className="text-[11px] text-slate-500">
                      PC: <strong>{st.pcCount}</strong> · Cel: <strong>{st.mobileCount}</strong>
                      {st.drop > 0 && (
                        <span className="ml-1.5 text-rose-600 font-semibold">
                          (−{st.drop} / −{st.dropPct}%)
                        </span>
                      )}
                    </span>
                    <span className="font-bold text-slate-800">
                      {st.count} ({st.pct}%)
                    </span>
                  </div>
                  <div className="w-full h-2.5 rounded-full bg-slate-100 overflow-hidden">
                    <div className="h-full rounded-full bg-indigo-600 transition-all" style={{ width: `${st.pct}%` }} />
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* Exportar Presets */}
          <section className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="font-bold text-slate-800 text-sm">Exportar Pacotes Prontos (CSV + Codebook)</h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Preserva o banco bruto e aplica flags nas colunas.
                </p>
              </div>
              <ShieldCheck className="w-5 h-5 text-emerald-600 flex-shrink-0" />
            </div>

            <div className="space-y-2 text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded-xl p-3">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={excludeTechnical}
                  onChange={(e) => setExcludeTechnical(e.target.checked)}
                  className="rounded border-slate-300 text-indigo-600"
                />
                Ocultar IP, User-Agent e cidade/UF técnica nas exportações (recomendado)
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={onlyEligible}
                  onChange={(e) => setOnlyEligible(e.target.checked)}
                  className="rounded border-slate-300 text-indigo-600"
                />
                Exportar apenas elegíveis 18–25 completas ({rows.filter((r) => r.flag_elegivel_analise).length} de {rows.length})
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={handleExportWide}
                disabled={loading || rows.length === 0}
                className="flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-bold transition-colors"
              >
                <span>1. participantes_largo.csv</span>
                <FileSpreadsheet className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={handleExportItems}
                disabled={loading || rows.length === 0}
                className="flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-50 text-white text-xs font-bold transition-colors"
              >
                <span>2. escalas_itens.csv (JASP Ômega)</span>
                <Download className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={handleExportTrials}
                disabled={loading || exportingTrials || rows.length === 0}
                className="flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-bold transition-colors"
              >
                <span>{exportingTrials ? "Exportando..." : "3. igt_tentativas.csv (R / ρDCCA)"}</span>
                <Download className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={handleExportContacts}
                disabled={loading}
                className="flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-bold transition-colors"
              >
                <span>4. contatos_optin.csv (separado)</span>
                <Download className="w-4 h-4" />
              </button>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1 text-xs">
              <div className="flex items-center gap-3">
                <button type="button" onClick={downloadCodebookCSV} className="text-indigo-600 font-semibold hover:underline">
                  Baixar Codebook (.csv)
                </button>
                <button type="button" onClick={downloadCodebookMarkdown} className="text-indigo-600 font-semibold hover:underline">
                  Baixar Codebook (.md)
                </button>
              </div>
              <button
                type="button"
                onClick={() => navigate("/admin/exportar")}
                className="inline-flex items-center gap-1.5 text-indigo-700 font-bold hover:underline"
              >
                <PackageCheck className="w-4 h-4" />
                Abrir Exportar & Serviços (.zip por software)
              </button>
            </div>
          </section>
        </div>

        {/* Tempo por etapa, Abandono no IGT + Mouse/Toques Mastigado */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {/* Tempo por etapa e Parada no IGT */}
          <section className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-4">
            <div>
              <h3 className="font-bold text-slate-800 text-sm">Tempo Mediano por Etapa &amp; Abandono no IGT</h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Ajuda a identificar etapas cansativas e em qual jogada (1 a 100) o participante desistiu.
              </p>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
                  <tr>
                    <th className="text-left py-2 px-2 font-bold">Transição de Etapa</th>
                    <th className="text-right py-2 px-2 font-bold">Mediana Geral</th>
                    <th className="text-right py-2 px-2 font-bold">PC</th>
                    <th className="text-right py-2 px-2 font-bold">Celular</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {stageTimesAndDropout.stageMedians.map((sm) => (
                    <tr key={sm.label}>
                      <td className="py-2 px-2 font-medium text-slate-700">
                        {sm.label} <span className="text-[10px] text-slate-400">(n={sm.n})</span>
                      </td>
                      <td className="py-2 px-2 text-right font-bold text-slate-800">{sm.medAll}</td>
                      <td className="py-2 px-2 text-right text-slate-600">{sm.medPc}</td>
                      <td className="py-2 px-2 text-right text-slate-600">{sm.medMob}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 space-y-1.5 text-xs">
              <p className="font-bold text-slate-700">
                Ponto de parada em IGT incompleto ({stageTimesAndDropout.incompleteIgtStops.length})
              </p>
              {stageTimesAndDropout.incompleteIgtStops.length === 0 ? (
                <p className="text-slate-500">
                  Nenhum participante parou no meio do IGT (quem iniciou o jogo foi até a 100ª escolha).
                </p>
              ) : (
                <div className="flex flex-wrap gap-1.5">
                  {stageTimesAndDropout.incompleteIgtStops.map((st) => (
                    <span
                      key={st.pid}
                      className="px-2.5 py-1 rounded-lg bg-amber-50 border border-amber-200 text-amber-900 font-medium"
                    >
                      {st.pid.slice(0, 8)}… parou na jogada {st.lastTrial}/100 (Bloco {st.block} · {st.device})
                    </span>
                  ))}
                </div>
              )}
            </div>
          </section>

          {/* Mouse, Toques na Tela e Tempo de Resposta (Mastigado) */}
          <section className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-4">
            <div>
              <h3 className="font-bold text-slate-800 text-sm">
                Mouse, Toques na Tela &amp; Tempo de Resposta no IGT (Mastigado)
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Leitura direta das {mouseTouchSummary.total} jogadas registradas, sem precisar abrir a tabela bruta.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="rounded-xl bg-blue-50 border border-blue-200 p-3 space-y-0.5">
                <p className="text-[11px] font-bold text-blue-700 uppercase">Mouse (Computador)</p>
                <p className="text-xl font-black text-blue-900">
                  {mouseTouchSummary.mouseCount} <span className="text-xs font-semibold">({mouseTouchSummary.mousePct}%)</span>
                </p>
                <p className="text-[11px] text-blue-800">
                  TR mediano:{" "}
                  <strong>
                    {mouseTouchSummary.medRtMouse !== null ? `${Math.round(mouseTouchSummary.medRtMouse)} ms` : "-"}
                  </strong>
                </p>
              </div>

              <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3 space-y-0.5">
                <p className="text-[11px] font-bold text-emerald-700 uppercase">Toque na Tela (Celular)</p>
                <p className="text-xl font-black text-emerald-900">
                  {mouseTouchSummary.touchCount} <span className="text-xs font-semibold">({mouseTouchSummary.touchPct}%)</span>
                </p>
                <p className="text-[11px] text-emerald-800">
                  TR mediano:{" "}
                  <strong>
                    {mouseTouchSummary.medRtTouch !== null ? `${Math.round(mouseTouchSummary.medRtTouch)} ms` : "-"}
                  </strong>
                </p>
              </div>
            </div>

            <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 space-y-1.5 text-xs text-slate-700">
              <p className="font-bold text-slate-800">Hesitação com o Mouse (trocas entre baralhos antes de clicar)</p>
              <div className="grid grid-cols-3 gap-2 pt-1 text-center">
                <div className="bg-white rounded-lg border border-slate-200 p-2">
                  <p className="text-[10px] text-slate-500">Jogadas com troca</p>
                  <p className="font-black text-slate-900 text-sm">{mouseTouchSummary.mouseWithHover}</p>
                </div>
                <div className="bg-white rounded-lg border border-slate-200 p-2">
                  <p className="text-[10px] text-slate-500">Média (mouse)</p>
                  <p className="font-black text-slate-900 text-sm">
                    {mouseTouchSummary.avgHoverMouse !== null ? mouseTouchSummary.avgHoverMouse : "-"}
                  </p>
                </div>
                <div className="bg-white rounded-lg border border-slate-200 p-2">
                  <p className="text-[10px] text-slate-500">Máximo em 1 jogada</p>
                  <p className="font-black text-slate-900 text-sm">{mouseTouchSummary.maxHoverMouse}</p>
                </div>
              </div>
              <p className="text-[11px] text-slate-500 pt-1 leading-relaxed">
                Em jogadas por toque no celular (<strong>touch</strong>), não há cursor pairando antes do clique, então as trocas de foco ficam zeradas por padrão.
              </p>
            </div>
          </section>
        </div>

        {/* Tabela de Flags */}
        <section className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="p-5 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <h3 className="font-bold text-slate-800 text-sm">Conferência por Participante (sem exclusão bruta)</h3>
              <p className="text-xs text-slate-400">
                Nenhum indicador isolado basta para exclusão. Clique em "Prontuário" para auditar o caso completo.
              </p>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {[
                { id: "all", label: `Todos (${rows.length})` },
                { id: "eligible", label: `Elegíveis (${rows.filter((r) => r.flag_elegivel_analise).length})` },
                {
                  id: "flagged",
                  label: `Sinalizados (${
                    rows.filter((r) => r.flag_26_plus || r.flag_longstring_alerta || r.flag_tempo_atipico).length
                  })`,
                },
                {
                  id: "incomplete",
                  label: `Incompletos (${rows.filter((r) => !r.flag_igt_100 || !r.flag_escalas_completas).length})`,
                },
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFilterMode(tab.id as any)}
                  className={`px-3 py-1 rounded-full text-xs font-semibold ${
                    filterMode === tab.id
                      ? "bg-indigo-600 text-white"
                      : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-left text-slate-500 uppercase">
                  <th className="px-4 py-3">ID</th>
                  <th className="px-4 py-3">Idade</th>
                  <th className="px-4 py-3">Duração</th>
                  <th className="px-4 py-3">Escalas</th>
                  <th className="px-4 py-3">IGT</th>
                  <th className="px-4 py-3">Atenção</th>
                  <th className="px-4 py-3">Elegível 18–25</th>
                  <th className="px-4 py-3">Prontuário</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {visibleTableRows.map((r) => (
                  <tr key={r.participant_id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 font-mono text-slate-700">{r.participant_id.slice(0, 8)}...</td>
                    <td className="px-4 py-3">
                      {r.age !== null ? (
                        <span className={r.flag_26_plus ? "text-amber-700 font-semibold" : "text-slate-700"}>
                          {r.age} {r.flag_26_plus ? "(26+)" : ""}
                        </span>
                      ) : (
                        "-"
                      )}
                    </td>
                    <td className="px-4 py-3">
                      {r.participant.duration_minutes != null
                        ? `${Number(r.participant.duration_minutes).toFixed(1)} min`
                        : "-"}
                    </td>
                    <td className="px-4 py-3">
                      {r.flag_escalas_completas ? (
                        <span className="text-emerald-700 font-semibold">CSS + GAD + GSE</span>
                      ) : (
                        <span className="text-slate-400">Parcial</span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      {r.flag_igt_100 ? (
                        <span className="font-semibold text-indigo-700">100 ({r.igtSum?.net_total ?? 0})</span>
                      ) : (
                        <span className="text-slate-400">Pendente</span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      {r.flag_atencao_ok ? (
                        <span className="inline-flex items-center gap-1 text-emerald-700 font-medium">
                          <CheckCircle2 className="w-3.5 h-3.5" /> OK
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-amber-700 font-medium">
                          <AlertTriangle className="w-3.5 h-3.5" />
                          {r.flag_longstring_alerta ? `Longstring (${r.longstring_css33})` : "Tempo"}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`px-2 py-0.5 rounded-full font-semibold ${
                          r.flag_elegivel_analise
                            ? "bg-emerald-100 text-emerald-700"
                            : "bg-slate-100 text-slate-500"
                        }`}
                      >
                        {r.flag_elegivel_analise ? "Sim" : "Não"}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <button
                        type="button"
                        onClick={() => navigate(`/admin/participante/${r.participant_id}`)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-indigo-50 text-indigo-700 hover:bg-indigo-100 font-semibold"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        Abrir
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </AdminLayout>
  );
}
