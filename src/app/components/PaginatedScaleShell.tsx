import React, { useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router";
import { PhoneScrollIcon, StudyLayout } from "./StudyLayout";
import { useAutoScroll } from "../hooks/useAutoScroll";
import { useEditGuards } from "../hooks/useBatchReveal";
import { getOwnedDraft, getParticipantId, isStepComplete } from "../utils/storage";
import { SCALE_INDEX } from "../data/scalePages";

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
  // Antes de sair pelo índice: se a escala já foi enviada e mudou, reenvia as respostas
  onLeave?: () => Promise<void>;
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
  onLeave,
}: PaginatedScaleShellProps) {
  const location = useLocation();
  // Vindo do índice de outra escala, abre direto na página escolhida
  const [pageIdx, setPageIdx] = useState(() => {
    const p = Number((location.state as { page?: number } | null)?.page);
    if (Number.isInteger(p) && p >= 0 && p < pages.length) return p;
    const firstOpen = pages.findIndex(([s, e]) => {
      for (let i = s; i < e; i += 1) if (!(`item_${i + 1}` in responses)) return true;
      return false;
    });
    return firstOpen >= 0 ? firstOpen : 0;
  });
  const [showErrors, setShowErrors] = useState(false);
  const [reverseNextItem, setReverseNextItem] = useState<number | null>(null);
  const [isOnline, setIsOnline] = useState(() => (typeof navigator !== "undefined" ? navigator.onLine : true));
  const itemRefs = useRef<Record<number, HTMLDivElement | null>>({});
  const navigate = useNavigate();
  const [indexOpen, setIndexOpen] = useState(false);
  const [indexScale, setIndexScale] = useState<string>(stepKey);
  const [asideOpen, setAsideOpen] = useState<string | null>(null);
  const [leaving, setLeaving] = useState(false);

  // Sair para outra etapa pelo índice: guarda as respostas e reenvia se a escala já tinha sido enviada
  const goTo = async (path: string, page?: number) => {
    if (leaving) return;
    setLeaving(true);
    try {
      await onLeave?.();
    } catch {
      // as respostas seguem no aparelho; o reenvio acontece no próximo "Avançar"
    }
    setLeaving(false);
    navigate(path, page !== undefined ? { state: { page } } : undefined);
  };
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
    setAsideOpen(null);
  }, [pageIdx, stepKey]);

  useEffect(() => {
    if (indexOpen) setIndexScale(stepKey);
  }, [indexOpen, stepKey]);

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
            <div style={{ borderRadius: "12px", border: "1px solid var(--border)", background: "var(--surface-muted)" }}>
              <div
                role="button"
                tabIndex={0}
                aria-expanded={asideOpen === "socio"}
                onClick={() => setAsideOpen(asideOpen === "socio" ? null : "socio")}
                onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && setAsideOpen(asideOpen === "socio" ? null : "socio")}
                title={asideOpen === "socio" ? "Fechar" : "Rever ou mudar os dados sociodemográficos"}
                style={{ padding: "0.6rem 0.7rem", cursor: "pointer", fontSize: "0.84rem", fontWeight: 700, display: "flex", justifyContent: "space-between", alignItems: "center" }}
              >
                <span>Dados sociodemográficos</span>
                <span style={{ display: "flex", gap: "0.4rem", alignItems: "center" }}>
                  {isStepComplete("socio") ? "✓" : ""}
                  <span style={{ fontSize: "0.6rem", color: "var(--text-subtle)" }}>{asideOpen === "socio" ? "▲" : "▼"}</span>
                </span>
              </div>
              {asideOpen === "socio" && (
                <div style={{ padding: "0 0.7rem 0.6rem" }}>
                  <button
                    type="button"
                    onClick={() => goTo("/sociodemografico")}
                    style={{ width: "100%", padding: "0.4rem 0.5rem", borderRadius: "8px", border: "1px solid var(--border)", background: "var(--surface)", cursor: "pointer", fontSize: "0.76rem", fontWeight: 600, color: "var(--text)" }}
                  >
                    Rever ou mudar respostas
                  </button>
                </div>
              )}
            </div>
            {SCALE_SIDEBAR_ITEMS.map((entry) => {
              const current = entry.key === stepKey;
              const done = isStepComplete(entry.key);
              const sc = SCALE_INDEX.find((x) => x.key === entry.key);
              const open = asideOpen === entry.key;
              const resp = current ? responses : (sc && getOwnedDraft<Record<string, number>>(sc.draftKey, getParticipantId())) || {};
              const toggle = () => setAsideOpen(open ? null : entry.key);
              return (
                <div
                  key={entry.key}
                  style={{
                    borderRadius: "12px",
                    border: current ? "1.5px solid var(--primary)" : "1px solid var(--border)",
                    background: current ? "var(--primary-soft)" : "var(--surface-muted)",
                  }}
                >
                  <div
                    role="button"
                    tabIndex={0}
                    aria-expanded={open}
                    onClick={toggle}
                    onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && toggle()}
                    title={open ? "Fechar páginas" : "Ver páginas desta escala"}
                    style={{ padding: "0.6rem 0.7rem", cursor: "pointer" }}
                  >
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: "0.84rem", fontWeight: 700 }}>
                      <span>{entry.title}</span>
                      <span style={{ display: "flex", gap: "0.4rem", alignItems: "center" }}>
                        {done ? "✓" : current ? "•" : ""}
                        <span style={{ fontSize: "0.6rem", color: "var(--text-subtle)" }}>{open ? "▲" : "▼"}</span>
                      </span>
                    </div>
                    <div style={{ fontSize: "0.72rem", color: "var(--text-subtle)", marginTop: "0.15rem" }}>{entry.subtitle}</div>
                  </div>
                  {open && sc && (
                    <div style={{ display: "flex", flexWrap: "wrap", gap: "0.3rem", padding: "0 0.7rem 0.6rem" }}>
                      {sc.pages.map(([s0, e0], idx) => {
                        let pageDone = true;
                        for (let k = s0 + 1; k <= e0; k += 1) if (!(`item_${k}` in resp)) pageDone = false;
                        const active = current && idx === pageIdx;
                        return (
                          <button
                            key={idx}
                            type="button"
                            onClick={() => {
                              setAsideOpen(null);
                              if (current) setPageIdx(idx);
                              else goTo(`/${entry.key}`, idx);
                            }}
                            title={`Página ${idx + 1} · itens ${s0 + 1}–${e0}`}
                            style={{
                              minWidth: "1.9rem",
                              padding: "0.2rem 0.45rem",
                              borderRadius: "8px",
                              fontSize: "0.72rem",
                              fontWeight: 700,
                              cursor: "pointer",
                              border: active ? "1.5px solid var(--primary)" : "1px solid var(--border)",
                              background: active ? "var(--primary)" : pageDone ? "var(--ready-soft)" : "var(--surface)",
                              color: active ? "#ffffff" : pageDone ? "var(--ready)" : "var(--text-muted)",
                            }}
                          >
                            {sc.pages.length > 1 ? idx + 1 : "Abrir"}
                          </button>
                        );
                      })}
                    </div>
                  )}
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

            <div className="scale-desktop-counter" style={{ display: "flex", justifyContent: "center", alignItems: "center", flexWrap: "wrap", gap: "0.5rem", fontSize: "0.78rem", color: "var(--text-subtle)" }}>
              <span>
                {answeredCount}/{totalItems} itens respondidos nesta escala
              </span>
            </div>
          </div>
        </div>
      </div>

      {activityHint && <div className="cs-activity-pill">{activityHint}</div>}

      {/* Índice de respostas no celular: fixo no rodapé, fora da caixa dos botões, fechado por padrão */}
      <div ref={indexRef} className={`scale-index-dock ${indexOpen ? "is-open" : ""}`} aria-label="Índice de respostas">
        {indexOpen && (
          <div className="scale-index-panel">
            <div className="scale-index-tabs" role="tablist">
              {SCALE_INDEX.map((sc) => {
                const done = isStepComplete(sc.key);
                const active = sc.key === indexScale;
                return (
                  <button
                    key={sc.key}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setIndexScale(sc.key)}
                    className={`scale-index-tab ${active ? "is-active" : ""}`}
                  >
                    {sc.title} {done ? "✓" : sc.key === stepKey ? "•" : ""}
                  </button>
                );
              })}
            </div>
            <button type="button" className="scale-index-page" onClick={() => goTo("/sociodemografico")}>
              <span>Dados sociodemográficos · rever ou mudar</span>
              <span>{isStepComplete("socio") ? "✓" : ""}</span>
            </button>
            <div className="scale-index-pages">
              {(() => {
                const sc = SCALE_INDEX.find((x) => x.key === indexScale) || SCALE_INDEX[0];
                const isHere = sc.key === stepKey;
                const resp = isHere ? responses : getOwnedDraft<Record<string, number>>(sc.draftKey, getParticipantId()) || {};
                return sc.pages.map(([s0, e0], idx) => {
                  let answered = 0;
                  for (let k = s0 + 1; k <= e0; k += 1) if (`item_${k}` in resp) answered += 1;
                  const total = e0 - s0;
                  const pageDone = answered === total;
                  const active = isHere && idx === pageIdx;
                  return (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => {
                        setIndexOpen(false);
                        if (isHere) setPageIdx(idx);
                        else goTo(`/${sc.key}`, idx);
                      }}
                      className={`scale-index-page ${active ? "is-active" : pageDone ? "is-done" : ""}`}
                    >
                      <span>
                        {sc.pages.length > 1 ? "" : "Bloco único · "}Itens {s0 + 1}–{e0}
                      </span>
                      <span>{pageDone ? "✓" : `${answered}/${total}`}</span>
                    </button>
                  );
                });
              })()}
            </div>
          </div>
        )}
        <button
          type="button"
          className="scale-index-toggle"
          onClick={() => setIndexOpen((v) => !v)}
          aria-expanded={indexOpen}
        >
          <span className="scale-index-label">
            <span aria-hidden="true" />
            <span>Índice de respostas · {toolName}</span>
            <span className="scale-index-arrow" aria-hidden="true">{indexOpen ? "▼" : "▲"}</span>
          </span>
        </button>
      </div>
    </StudyLayout>
  );
}
