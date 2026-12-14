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
  const [autoScroll, setAutoScroll] = useState(initialEnabled);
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
    const handleManualInterrupt = () => {
      if (Date.now() < programScrollUntilRef.current) return;
      if (autoScroll && !pausedByManualScroll) {
        setPausedByManualScroll(true);
        showHint("Rolagem manual assumida · automática pausada");
      }
    };

    window.addEventListener("wheel", handleManualInterrupt, { passive: true });
    window.addEventListener("touchmove", handleManualInterrupt, { passive: true });
    return () => {
      window.removeEventListener("wheel", handleManualInterrupt);
      window.removeEventListener("touchmove", handleManualInterrupt);
      if (timerRef.current) window.clearTimeout(timerRef.current);
    };
  }, [autoScroll, pausedByManualScroll, showHint]);

  const scrollToTarget = useCallback(
    (element: HTMLElement | null) => {
      if (!element || !autoScroll || pausedByManualScroll) return;
      programScrollUntilRef.current = Date.now() + 900;
      window.setTimeout(() => {
        element.scrollIntoView({ behavior: "smooth", block: "center" });
      }, 160);
    },
    [autoScroll, pausedByManualScroll]
  );

  const toggleAutoScroll = useCallback(() => {
    if (pausedByManualScroll) {
      setPausedByManualScroll(false);
      setAutoScroll(true);
      showHint("Rolagem automática ligada");
      return;
    }
    const next = !autoScroll;
    setAutoScroll(next);
    setPausedByManualScroll(false);
    showHint(next ? "Rolagem automática ligada" : "Rolagem automática desligada");
  }, [autoScroll, pausedByManualScroll, showHint]);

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
