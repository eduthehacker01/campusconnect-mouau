"use client";

import { createContext, useCallback, useContext, useEffect, useState } from "react";

const STORAGE_KEY = "mouau_theme";

const ThemeContext = createContext({
  theme: "light",
  setTheme: () => {},
  toggleTheme: () => {},
});

export function useTheme() {
  return useContext(ThemeContext);
}

function applyThemeToDocument(nextTheme) {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  root.dataset.theme = nextTheme;
  root.classList.toggle("light", nextTheme === "light");
  root.classList.toggle("dark", nextTheme === "dark");
  root.style.colorScheme = nextTheme;

  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) {
    meta.setAttribute("content", nextTheme === "light" ? "#f4f8f5" : "#060c07");
  }
}

export function ThemeProvider({ children }) {
  const [theme, setThemeState] = useState("light");

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      const initial = saved === "light" || saved === "dark" ? saved : "light";
      setThemeState(initial);
      applyThemeToDocument(initial);
    } catch {
      applyThemeToDocument("light");
    }
  }, []);

  const setTheme = useCallback((next) => {
    const valid = next === "light" ? "light" : "dark";
    setThemeState(valid);
    applyThemeToDocument(valid);
    try {
      window.localStorage.setItem(STORAGE_KEY, valid);
    } catch {}
  }, []);

  const toggleTheme = useCallback(() => {
    setThemeState((prev) => {
      const next = prev === "light" ? "dark" : "light";
      applyThemeToDocument(next);
      try {
        window.localStorage.setItem(STORAGE_KEY, next);
      } catch {}
      return next;
    });
  }, []);

  return (
    <ThemeContext.Provider value={{ theme, setTheme, toggleTheme }}>
      {children}
    </ThemeContext.Provider>
  );
}
