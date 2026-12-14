import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import { storage, STORAGE_KEYS } from "./storage";

export type StudyTheme = "claro" | "escuro";

interface StudyThemeContextValue {
  theme: StudyTheme;
  toggleTheme: (anchorEl?: HTMLElement | null) => void;
  setTheme: (next: StudyTheme) => void;
}

const StudyThemeContext = createContext<StudyThemeContextValue>({
  theme: "claro",
  toggleTheme: () => {},
  setTheme: () => {},
});

function readStoredTheme(): StudyTheme {
  const saved = storage.get<StudyTheme>(STORAGE_KEYS.THEME);
  return saved === "escuro" ? "escuro" : "claro";
}

function runThemeRipple(next: StudyTheme, anchorEl?: HTMLElement | null) {
  if (typeof window === "undefined") return;
  const reduceMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  if (reduceMotion) return;

  const rect = anchorEl?.getBoundingClientRect();
  const cx = rect ? rect.left + rect.width / 2 : window.innerWidth - 36;
  const cy = rect ? rect.top + rect.height / 2 : 30;
  const maxR = Math.hypot(
    Math.max(cx, window.innerWidth - cx),
    Math.max(cy, window.innerHeight - cy)
  );

  const ripple = document.createElement("div");
  ripple.className = "theme-ripple-overlay";
  ripple.style.setProperty("--ripple-x", `${cx}px`);
  ripple.style.setProperty("--ripple-y", `${cy}px`);
  ripple.style.setProperty("--ripple-r", `${Math.ceil(maxR)}px`);
  ripple.style.background = next === "escuro" ? "rgba(7, 15, 29, 0.24)" : "rgba(255, 255, 255, 0.28)";
  document.body.appendChild(ripple);

  window.setTimeout(() => {
    ripple.remove();
  }, 560);
}

export function StudyThemeProvider({ children }: { children: React.ReactNode }) {
  const [theme, setThemeState] = useState<StudyTheme>(readStoredTheme);

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
    document.documentElement.setAttribute("data-palette", "bluesky");
    storage.set(STORAGE_KEYS.THEME, theme);
  }, [theme]);

  const setTheme = useCallback((next: StudyTheme) => {
    setThemeState(next);
  }, []);

  const toggleTheme = useCallback(
    (anchorEl?: HTMLElement | null) => {
      const next: StudyTheme = theme === "claro" ? "escuro" : "claro";
      runThemeRipple(next, anchorEl);
      setThemeState(next);
    },
    [theme]
  );

  return (
    <StudyThemeContext.Provider value={{ theme, toggleTheme, setTheme }}>
      {children}
    </StudyThemeContext.Provider>
  );
}

export function useStudyTheme() {
  return useContext(StudyThemeContext);
}

interface ThemeToggleButtonProps {
  disabled?: boolean;
  disabledReason?: string;
  compact?: boolean;
}

export function ThemeToggleButton({
  disabled = false,
  disabledReason,
  compact = true,
}: ThemeToggleButtonProps) {
  const { theme, toggleTheme } = useStudyTheme();
  const isDark = theme === "escuro";

  return (
    <button
      type="button"
      className={`theme-icon-btn ${disabled ? "is-locked" : ""}`}
      onClick={(e) => {
        if (!disabled) toggleTheme(e.currentTarget);
      }}
      disabled={disabled}
      aria-label={isDark ? "Mudar para modo claro" : "Mudar para modo escuro"}
      aria-pressed={isDark}
      title={
        disabled
          ? disabledReason || "Tema fixado durante esta etapa"
          : isDark
          ? "Alternar para tema claro"
          : "Alternar para tema escuro"
      }
    >
      {isDark ? (
        <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <circle cx="12" cy="12" r="4" />
          <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41" />
        </svg>
      ) : (
        <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z" />
          <path d="M19 3v4M21 5h-4" />
        </svg>
      )}
      {!compact && <span className="theme-toggle-label">{isDark ? "Claro" : "Escuro"}</span>}
    </button>
  );
}
