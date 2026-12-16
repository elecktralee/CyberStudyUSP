import React, { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router";
import { PhoneScrollIcon, StudyLayout } from "./StudyLayout";
import { useAutoScroll } from "../hooks/useAutoScroll";
import { useEditGuards } from "../hooks/useBatchReveal";
import { isStepComplete } from "../utils/storage";

export interface ScaleOption {
  value: number;
  label: string;
}

interface PaginatedScaleShellProps {
  stepKey: "css33" | "gad7" | "gse";
  toolName: string;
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
  toolName,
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
  const [reverseNextItem, setReverseNextItem] = useState<number | null>(null);
  const [isOnline, setIsOnline] = useState(() => (typeof navigator !== "undefined" ? navigator.onLine : true));
  const itemRefs = useRef<Record<number, HTMLDivElement | null>>({});
  const navigate = useNavigate();
  const [indexOpen, setIndexOpen] = useState(false);
  const indexRef = useRef<HTMLDivElement | null>(null);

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

  useEffect(() => {
    if (!indexOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      if (indexRef.current && !indexRef.current.contains(e.target as Node)) setIndexOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [indexOpen]);

  useEffect(() => {
    setIndexOpen(false);
  }, [pageIdx]);

  useEffect(() => {
    setReverseNextItem(null);
    window.scrollTo({ top: 0, behavior: "instant" });
  }, [pageIdx]);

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
  const pageComplete = pageMissing.length === 0;

  const findPageForItem = (itemNum: number): number => {
    const zeroIdx = itemNum - 1;
    const found = pages.findIndex(([s, e]) => zeroIdx >= s && zeroIdx < e);
    return found >= 0 ? found : 0;
  };

  const handleChoose = (itemNum: number, value: number) => {
    const wasAnswered = `item_${itemNum}` in responses;
    const updated = { ...responses, [`item_${itemNum}`]: value };
    onSelect(itemNum, value);

    if (wasAnswered && isEditing(String(itemNum))) {
      notifyPausedForEdit();
      return;
    }

    let nextBelow: number | null = null;
    for (let next = itemNum + 1; next <= endIdx; next += 1) {
      if (!(`item_${next}` in updated)) {
        nextBelow = next;
        break;
      }
    }

    if (nextBelow !== null) {
      setReverseNextItem(null);
      scrollToTarget(itemRefs.current[nextBelow] ?? null);
      return;
    }

    // Detecta preenchimento de baixo para cima (nenhum pendente abaixo, pendentes acima)
    let nearestAbove: number | null = null;
    for (let prev = itemNum - 1; prev >= startIdx + 1; prev -= 1) {
      if (!(`item_${prev}` in updated)) {
        nearestAbove = prev;
        break;
      }
    }

    if (nearestAbove !== null) {
      setReverseNextItem(nearestAbove);
    } else {
      setReverseNextItem(null);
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

  const handleTopOrContinue = () => {
    if (pageIdx < pages.length - 1) {
      handleNextPage();
    } else {
      handleFinish();
    }
  };

  const scrollButtonTitle = pausedByManualScroll
    ? "Rolagem pausada · tocar para retomar"
    : autoScroll
    ? "Rolagem automática ligada"
    : "Rolagem automática desligada";

  return (
    <StudyLayout
      currentStep={stepKey}
      toolName={toolName}
      substepCurrent={pageIdx + 1}
      substepTotal={pages.length}
      substepLabel={pages.length > 1 ? "Página" : "Bloco único"}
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
      <div className="scale-shell">
        <aside className="scale-aside" aria-label="Progresso das escalas">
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
          </div>
        </aside>

        <div style={{ display: "flex", flexDirection: "column", gap: "0.95rem" }}>
          {!isOnline && (
            <div className="net-banner" role="status">
              <span>
                Sem conexão com a internet no momento. Você pode continuar respondendo normalmente e seus dados ficarão salvos neste aparelho até o envio.
              </span>
            </div>
          )}

          <div className="study-card">
            <div className="title-action-row">
              <h1 style={{ fontSize: "1.32rem", fontWeight: 700, margin: 0 }}>{title}</h1>
              {pageComplete && (
                <button
                  type="button"
                  onClick={handleTopOrContinue}
                  disabled={loading}
                  className="btn-top-next"
                  aria-label={pageIdx < pages.length - 1 ? "Avançar para a próxima página" : submitLabel}
                  title={pageIdx < pages.length - 1 ? "Próxima página" : submitLabel}
                >
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <line x1="5" y1="12" x2="19" y2="12" />
                    <polyline points="12 5 19 12 12 19" />
                  </svg>
                </button>
              )}
            </div>
            <p style={{ fontSize: "0.78rem", color: "var(--text-subtle)", margin: "0.25rem 0 0.75rem" }}>{citation}</p>
            <div
              style={{
                padding: "0.85rem 0.95rem",
                borderRadius: "14px",
                background: "var(--surface-muted)",
                border: "1px solid var(--border)",
                fontSize: "0.86rem",
                lineHeight: 1.55,
              }}
            >
              {instructions}
            </div>
          </div>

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

          {reverseNextItem !== null && (
            <div className="cs-continue-float">
              <button
                type="button"
                className="btn-primary"
                onClick={() => {
                  const target = reverseNextItem;
                  setReverseNextItem(null);
                  itemRefs.current[target]?.scrollIntoView({ behavior: "smooth", block: "center" });
                }}
              >
                Continuar · Ir para o item {reverseNextItem} ↑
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

          <div
            className="study-card"
            style={{
              display: "flex",
              flexDirection: "column",
              gap: "0.75rem",
            }}
          >
            <div className="scale-nav-actions">
              {pageIdx < pages.length - 1 ? (
                <button
                  type="button"
                  onClick={handleNextPage}
                  className={`btn-primary scale-btn-next ${pageComplete ? "is-ready" : ""}`}
                >
                  Próxima página ({pageIdx + 2}/{pages.length}) →
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleFinish}
                  disabled={loading}
                  className={`btn-primary scale-btn-next ${allAnswered && !loading ? "is-ready" : ""}`}
                >
                  {loading ? "Salvando respostas..." : submitLabel}
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  if (pageIdx > 0) {
                    setPageIdx((p) => p - 1);
                  } else {
                    onBack();
                  }
                }}
                className="btn-secondary-pill scale-btn-back"
              >
                {pageIdx > 0 ? "← Página anterior" : backLabel}
              </button>
            </div>

            <div ref={indexRef} className="scale-mobile-index" aria-label="Índice de respostas no celular">
              <button
                type="button"
                onClick={() => setIndexOpen((v) => !v)}
                aria-expanded={indexOpen}
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  width: "100%",
                  background: "transparent",
                  border: 0,
                  padding: 0,
                  cursor: "pointer",
                  color: "inherit",
                }}
              >
                <span style={{ fontSize: "0.78rem", fontWeight: 700 }}>
                  Índice de respostas ({toolName})
                </span>
                <span style={{ display: "flex", alignItems: "center", gap: "0.45rem", fontSize: "0.76rem", fontWeight: 700, color: "var(--text-subtle)" }}>
                  {answeredCount}/{totalItems} {indexOpen ? "▲" : "▼"}
                </span>
              </button>
              <div style={{ width: "100%", height: "6px", borderRadius: "999px", background: "var(--border)" }}>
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
              {indexOpen && (
                <>
                  <div style={{ display: "flex", flexWrap: "wrap", gap: "0.35rem" }}>
                    {pages.map(([s, e], idx) => {
                      let pageDone = true;
                      for (let k = s + 1; k <= e; k += 1) {
                        if (!(`item_${k}` in responses)) {
                          pageDone = false;
                          break;
                        }
                      }
                      const active = idx === pageIdx;
                      return (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => setPageIdx(idx)}
                          style={{
                            padding: "0.3rem 0.55rem",
                            borderRadius: "999px",
                            fontSize: "0.72rem",
                            fontWeight: 700,
                            border: active ? "1.5px solid var(--primary)" : "1px solid var(--border)",
                            background: active ? "var(--primary)" : pageDone ? "var(--ready-soft)" : "var(--surface-muted)",
                            color: active ? "#ffffff" : pageDone ? "var(--ready)" : "var(--text-muted)",
                            cursor: "pointer",
                          }}
                        >
                          {s + 1}–{e} {pageDone ? "✓" : ""}
                        </button>
                      );
                    })}
                  </div>
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: "0.35rem", paddingTop: "0.2rem" }}>
                    {SCALE_SIDEBAR_ITEMS.map((entry) => {
                      const current = entry.key === stepKey;
                      const done = isStepComplete(entry.key);
                      return (
                        <button
                          key={entry.key}
                          type="button"
                          onClick={() => {
                            if (!current) navigate(`/${entry.key}`);
                          }}
                          aria-current={current ? "step" : undefined}
                          style={{
                            padding: "0.35rem 0.45rem",
                            borderRadius: "9px",
                            fontSize: "0.7rem",
                            fontWeight: 700,
                            textAlign: "center",
                            cursor: current ? "default" : "pointer",
                            border: current ? "1.5px solid var(--primary)" : "1px solid var(--border)",
                            background: current ? "var(--primary-soft)" : "var(--surface-muted)",
                            color: current ? "var(--primary-strong)" : "var(--text-muted)",
                          }}
                        >
                          {entry.title} {done ? "✓" : current ? "•" : "falta"}
                        </button>
                      );
                    })}
                  </div>
                </>
              )}
            </div>

            <div className="scale-desktop-counter" style={{ display: "flex", justifyContent: "center", alignItems: "center", flexWrap: "wrap", gap: "0.5rem", fontSize: "0.78rem", color: "var(--text-subtle)" }}>
              <span>
                {answeredCount}/{totalItems} itens respondidos nesta escala
              </span>
            </div>
          </div>
        </div>
      </div>

      {activityHint && <div className="cs-activity-pill">{activityHint}</div>}
    </StudyLayout>
  );
}
