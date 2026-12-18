import { useCallback, useEffect, useRef, useState } from "react";

interface UseAutoScrollResult {
  autoScroll: boolean;
  toggleAutoScroll: () => void;
  pausedByManualScroll: boolean;
  setAutoScrollEnabled: (next: boolean) => void;
  scrollToTarget: (element: HTMLElement | null) => void;
  activityHint: string | null;
  notifyPausedForEdit: (label?: string) => void;
}

export function useAutoScroll(initialEnabled = true): UseAutoScrollResult {
  // A escolha da pessoa vale para todas as etapas e permanece ao recarregar.
  const [autoScroll, setAutoScroll] = useState(() => {
    try {
      const salvo = localStorage.getItem("cs_auto_scroll");
      return salvo === null ? initialEnabled : salvo === "1";
    } catch {
      return initialEnabled;
    }
  });
  const [pausedByManualScroll, setPausedByManualScroll] = useState(false);
  const [activityHint, setActivityHint] = useState<string | null>(null);
  const programScrollUntilRef = useRef(0);
  const timerRef = useRef<number | null>(null);

  const showHint = useCallback((msg: string) => {
    setActivityHint(msg);
    if (timerRef.current) window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => {
      setActivityHint(null);
    }, 2600);
  }, []);

  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearTimeout(timerRef.current);
    };
  }, []);

  const scrollToTarget = useCallback(
    (element: HTMLElement | null) => {
      if (!element || !autoScroll) return;
      programScrollUntilRef.current = Date.now() + 900;
      window.setTimeout(() => {
        element.scrollIntoView({ behavior: "smooth", block: "center" });
      }, 160);
    },
    [autoScroll]
  );

  const toggleAutoScroll = useCallback(() => {
    const next = !autoScroll;
    setAutoScroll(next);
    setPausedByManualScroll(false);
    try {
      localStorage.setItem("cs_auto_scroll", next ? "1" : "0");
    } catch {
      /* sem armazenamento: vale só nesta tela */
    }
    showHint(next ? "Rolagem automática ligada" : "Rolagem automática desligada");
  }, [autoScroll, showHint]);

  const setAutoScrollEnabled = useCallback((next: boolean) => {
    setAutoScroll(next);
    setPausedByManualScroll(false);
  }, []);

  const notifyPausedForEdit = useCallback(
    (label = "Modo revisão · rolagem automática pausada") => {
      showHint(label);
    },
    [showHint]
  );

  return {
    autoScroll,
    toggleAutoScroll,
    pausedByManualScroll,
    setAutoScrollEnabled,
    scrollToTarget,
    activityHint,
    notifyPausedForEdit,
  };
}
