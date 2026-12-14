import React, { useEffect, useMemo, useRef, useState } from "react";
import { StudyLayout } from "./StudyLayout";
import { useAutoScroll } from "../hooks/useAutoScroll";
import { useEditGuards } from "../hooks/useBatchReveal";
import { isStepComplete } from "../utils/storage";

export interface ScaleOption {
  value: number;
  label: string;
}

interface PaginatedScaleShellProps {
  stepKey: "css33" | "gad7" | "gse";
  title: string;
  citation: string;
  instructions: React.ReactNode;
  items: string[];
  scale: ScaleOption[];
  pages: [number, number][];
  responses: Record<string, number>;
  onSelect: (itemNum: number, value: number) => void;
  onSubmit: () => Promise<void>;
  onBack: () => void;
  backLabel: string;
  submitLabel: string;
  loading: boolean;
  apiError: string;
}

const SCALE_SIDEBAR_ITEMS = [
  { key: "css33", title: "1. CSS-33", subtitle: "33 itens · Busca online" },
  { key: "gad7", title: "2. GAD-7", subtitle: "7 itens · Últimas 2 semanas" },
  { key: "gse", title: "3. GSE", subtitle: "10 itens · Autoeficácia" },
];

export function PaginatedScaleShell({
  stepKey,
  title,
  citation,
  instructions,
  items,
  scale,
  pages,
  responses,
  onSelect,
  onSubmit,
  onBack,
  backLabel,
  submitLabel,
  loading,
  apiError,
}: PaginatedScaleShellProps) {
  const [pageIdx, setPageIdx] = useState(0);
  const [showErrors, setShowErrors] = useState(false);
  const [showMap, setShowMap] = useState(false);
  const [mapFilter, setMapFilter] = useState<"all" | "missing">("all");
  const [isOnline, setIsOnline] = useState(() => (typeof navigator !== "undefined" ? navigator.onLine : true));
  const itemRefs = useRef<Record<number, HTMLDivElement | null>>({});

  const { autoScroll, toggleAutoScroll, pausedByManualScroll, scrollToTarget, activityHint, notifyPausedForEdit } =
    useAutoScroll(true);
  const { openForEdit, isEditing } = useEditGuards();

  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
    };
  }, []);

  const totalItems = items.length;
  const answeredCount = useMemo(
    () => items.filter((_, i) => `item_${i + 1}` in responses).length,
    [items, responses]
  );
  const allAnswered = answeredCount === totalItems;
  const [startIdx, endIdx] = pages[pageIdx] || [0, totalItems];
  const currentSlice = useMemo(
    () => items.slice(startIdx, endIdx).map((text, idx) => ({ itemNum: startIdx + idx + 1, text })),
    [items, startIdx, endIdx]
  );

  const pageMissing = useMemo(
    () => currentSlice.filter((item) => !(`item_${item.itemNum}` in responses)),
    [currentSlice, responses]
  );

  const findPageForItem = (itemNum: number): number => {
    const zeroIdx = itemNum - 1;
    const found = pages.findIndex(([s, e]) => zeroIdx >= s && zeroIdx < e);
    return found >= 0 ? found : 0;
  };

  const handleChoose = (itemNum: number, value: number) => {
    const wasAnswered = `item_${itemNum}` in responses;
    onSelect(itemNum, value);

    if (wasAnswered && isEditing(String(itemNum))) {
      notifyPausedForEdit();
      return;
    }

    for (let next = itemNum + 1; next <= endIdx; next += 1) {
      if (!(`item_${next}` in responses)) {
        scrollToTarget(itemRefs.current[next] ?? null);
        break;
      }
    }
  };

  const handleNextPage = () => {
    if (pageMissing.length > 0) {
      setShowErrors(true);
      itemRefs.current[pageMissing[0].itemNum]?.scrollIntoView({ behavior: "smooth", block: "center" });
      return;
    }
    setShowErrors(false);
    setPageIdx((p) => Math.min(pages.length - 1, p + 1));
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleFinish = async () => {
    if (!allAnswered) {
      setShowErrors(true);
      const firstMissingIdx = items.findIndex((_, i) => !(`item_${i + 1}` in responses));
      if (firstMissingIdx >= 0) {
        const missingNum = firstMissingIdx + 1;
        const targetPage = findPageForItem(missingNum);
        setPageIdx(targetPage);
        window.setTimeout(() => {
          itemRefs.current[missingNum]?.scrollIntoView({ behavior: "smooth", block: "center" });
        }, 80);
      }
      return;
    }
    await onSubmit();
  };

  const jumpToItem = (itemNum: number) => {
    openForEdit(String(itemNum));
    const targetPage = findPageForItem(itemNum);
    setPageIdx(targetPage);
    setShowMap(false);
    window.setTimeout(() => {
      itemRefs.current[itemNum]?.scrollIntoView({ behavior: "smooth", block: "center" });
    }, 80);
  };

  const mapIndices = items
    .map((_, i) => i + 1)
    .filter((num) => (mapFilter === "missing" ? !(`item_${num}` in responses) : true));

  return (
    <StudyLayout
      currentStep={stepKey}
      substepCurrent={pageIdx + 1}
      substepTotal={pages.length}
      substepLabel={pages.length > 1 ? `Bloco ${pageIdx + 1}` : "Bloco único"}
      headerRight={
        <div style={{ display: "flex", alignItems: "center", gap: "0.45rem" }}>
          <button
            type="button"
            onClick={toggleAutoScroll}
            className={`autoscroll-chip ${pausedByManualScroll ? "is-paused" : autoScroll ? "is-active" : ""}`}
          >
            {pausedByManualScroll ? "Rolagem pausada · Retomar" : autoScroll ? "Rolagem auto: ligada" : "Rolagem auto: desligada"}
          </button>
          {allAnswered && (
            <button type="button" onClick={handleFinish} disabled={loading} className="btn-top-next">
              {loading ? "Salvando..." : "Avançar →"}
            </button>
          )}
        </div>
      }
    >
      <div className="scale-shell">
        <aside className="scale-aside">
          <div style={{ fontSize: "0.74rem", fontWeight: 700, color: "var(--primary-strong)", textTransform: "uppercase", marginBottom: "0.6rem" }}>
            Escalas do estudo
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: "0.45rem" }}>
            {SCALE_SIDEBAR_ITEMS.map((entry) => {
              const current = entry.key === stepKey;
              const done = isStepComplete(entry.key);
              return (
                <div
                  key={entry.key}
                  style={{
                    padding: "0.6rem 0.7rem",
                    borderRadius: "12px",
                    border: current ? "1.5px solid var(--primary)" : "1px solid var(--border)",
                    background: current ? "var(--primary-soft)" : "var(--surface-muted)",
                  }}
                >
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: "0.84rem", fontWeight: 700 }}>
                    <span>{entry.title}</span>
                    <span>{done ? "✓" : current ? "•" : ""}</span>
                  </div>
                  <div style={{ fontSize: "0.72rem", color: "var(--text-subtle)", marginTop: "0.15rem" }}>
                    {entry.subtitle}
                  </div>
                </div>
              );
            })}
          </div>

          <div style={{ marginTop: "1rem", paddingTop: "0.85rem", borderTop: "1px solid var(--border)" }}>
            <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.78rem", fontWeight: 700, marginBottom: "0.35rem" }}>
              <span>Respondidas</span>
              <span>
                {answeredCount}/{totalItems}
              </span>
            </div>
            <div style={{ width: "100%", height: "7px", borderRadius: "999px", background: "var(--border)" }}>
              <div
                style={{
                  width: `${(answeredCount / totalItems) * 100}%`,
                  height: "100%",
                  borderRadius: "999px",
                  background: allAnswered ? "var(--ready)" : "var(--primary)",
                  transition: "width 0.25s ease",
                }}
              />
            </div>

            <button
              type="button"
              onClick={() => setShowMap((v) => !v)}
              className="btn-secondary-pill"
              style={{ width: "100%", marginTop: "0.75rem", padding: "0.48rem 0.75rem", fontSize: "0.78rem" }}
            >
              Mapa de respostas ({totalItems - answeredCount} restante{totalItems - answeredCount === 1 ? "" : "s"})
            </button>
          </div>
        </aside>

        <div style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
          {!isOnline && (
            <div className="net-banner" role="status">
              <span>
                Sem conexão com a internet no momento. Você pode continuar respondendo normalmente e seus dados ficarão salvos neste aparelho até o envio.
              </span>
            </div>
          )}

          <div className="study-card">
            <h1 style={{ fontSize: "1.4rem", fontWeight: 700, margin: "0 0 0.25rem" }}>{title}</h1>
            <p style={{ fontSize: "0.8rem", color: "var(--text-subtle)", margin: "0 0 0.9rem" }}>{citation}</p>
            <div
              style={{
                padding: "0.9rem 1rem",
                borderRadius: "14px",
                background: "var(--surface-muted)",
                border: "1px solid var(--border)",
                fontSize: "0.88rem",
                lineHeight: 1.58,
              }}
            >
              {instructions}
            </div>
          </div>

          {showMap && (
            <div className="study-card" style={{ borderColor: "var(--primary)" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "0.5rem", flexWrap: "wrap", marginBottom: "0.75rem" }}>
                <div style={{ fontWeight: 700, fontSize: "0.95rem" }}>Mapa de respostas · {title}</div>
                <div style={{ display: "flex", gap: "0.4rem" }}>
                  <button
                    type="button"
                    onClick={() => setMapFilter("all")}
                    className={`map-pill ${mapFilter === "all" ? "is-done" : ""}`}
                  >
                    Todos ({totalItems})
                  </button>
                  <button
                    type="button"
                    onClick={() => setMapFilter("missing")}
                    className={`map-pill ${mapFilter === "missing" ? "is-missing" : ""}`}
                  >
                    Faltam ({totalItems - answeredCount})
                  </button>
                </div>
              </div>
              <div style={{ display: "flex", flexWrap: "wrap", gap: "0.4rem" }}>
                {mapIndices.map((num) => {
                  const done = `item_${num}` in responses;
                  return (
                    <button
                      key={num}
                      type="button"
                      onClick={() => jumpToItem(num)}
                      className={`map-pill ${done ? "is-done" : "is-missing"}`}
                    >
                      #{num} {done ? "✓" : "•"}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {currentSlice.map(({ itemNum, text }) => {
            const key = `item_${itemNum}`;
            const currentVal = responses[key] ?? null;
            const hasError = showErrors && !(key in responses);

            return (
              <div
                key={itemNum}
                ref={(el) => {
                  itemRefs.current[itemNum] = el;
                }}
                className={`q-block ${currentVal !== null ? "is-answered" : ""}`}
                style={hasError ? { borderColor: "var(--danger)" } : undefined}
              >
                <div style={{ display: "flex", alignItems: "flex-start", gap: "0.65rem" }}>
                  <span
                    style={{
                      flexShrink: 0,
                      width: "26px",
                      height: "26px",
                      borderRadius: "8px",
                      background: currentVal !== null ? "var(--primary)" : "var(--surface-muted)",
                      color: currentVal !== null ? "#ffffff" : "var(--text-muted)",
                      border: "1px solid var(--border)",
                      fontSize: "0.78rem",
                      fontWeight: 700,
                      display: "inline-flex",
                      alignItems: "center",
                      justifyContent: "center",
                      marginTop: "0.1rem",
                    }}
                  >
                    {itemNum}
                  </span>
                  <p style={{ margin: 0, fontSize: "0.95rem", fontWeight: 600, lineHeight: 1.48 }}>{text}</p>
                </div>

                {currentVal !== null && isEditing(String(itemNum)) && (
                  <div className="q-guard-bar">
                    <span>Respondida · modo revisão ativo</span>
                    <span>
                      {currentVal} - {scale.find((s) => s.value === currentVal)?.label}
                    </span>
                  </div>
                )}

                <div className="likert-grid">
                  {scale.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => handleChoose(itemNum, opt.value)}
                      className={`likert-opt ${currentVal === opt.value ? "is-selected" : ""}`}
                    >
                      <span style={{ fontSize: "0.95rem", fontWeight: 700 }}>{opt.value}</span>
                      <span style={{ lineHeight: 1.25 }}>{opt.label}</span>
                    </button>
                  ))}
                </div>

                {hasError && (
                  <p style={{ color: "var(--danger)", fontSize: "0.78rem", fontWeight: 600, margin: "0.5rem 0 0" }}>
                    Escolha uma opção para continuar.
                  </p>
                )}
              </div>
            );
          })}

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

          <div
            className="study-card"
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              gap: "0.75rem",
              flexWrap: "wrap",
            }}
          >
            <button
              type="button"
              onClick={() => {
                if (pageIdx > 0) {
                  setPageIdx((p) => p - 1);
                  window.scrollTo({ top: 0, behavior: "smooth" });
                } else {
                  onBack();
                }
              }}
              className="btn-secondary-pill"
            >
              {pageIdx > 0 ? "← Bloco anterior" : backLabel}
            </button>

            {pageIdx < pages.length - 1 ? (
              <button
                type="button"
                onClick={handleNextPage}
                className={`btn-primary ${pageMissing.length === 0 ? "is-ready" : ""}`}
              >
                Próximo bloco ({pageIdx + 2}/{pages.length}) →
              </button>
            ) : (
              <button
                type="button"
                onClick={handleFinish}
                disabled={loading}
                className={`btn-primary ${allAnswered && !loading ? "is-ready" : ""}`}
              >
                {loading ? "Salvando respostas..." : submitLabel}
              </button>
            )}
          </div>
        </div>
      </div>

      {activityHint && <div className="cs-activity-pill">{activityHint}</div>}
    </StudyLayout>
  );
}
