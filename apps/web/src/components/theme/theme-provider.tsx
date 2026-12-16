"use client";

import { createContext, useCallback, useContext, useEffect, useState } from "react";

export type OpenTroveTheme = "light" | "dark";

interface ThemeContextValue {
  theme: OpenTroveTheme;
  toggleTheme: () => void;
}

const ThemeContext = createContext<ThemeContextValue>({
  theme: "dark",
  toggleTheme: () => {},
});

/** localStorage key used by the inline, zero-flash theme script in layout.tsx. */
export const OPENTROVE_THEME_STORAGE_KEY = "opentrove-theme";

/** The inline script that runs before paint to prevent theme flash. */
export const OPENTROVE_THEME_SCRIPT = `(function(){try{var s=localStorage.getItem(${JSON.stringify(OPENTROVE_THEME_STORAGE_KEY)});var d=s?s==="dark":true;var c=document.documentElement.classList;d?c.add("dark"):c.remove("dark")}catch(e){document.documentElement.classList.add("dark")}})()`;

/**
 * Zero-flash theme provider for the Deep Nebula experience.
 *
 * The initial theme is applied by `OPENTROVE_THEME_SCRIPT` before hydration;
 * this provider keeps React state in sync and persists user changes.
 */
export function ThemeProvider({ children }: Readonly<{ children: React.ReactNode }>) {
  const [theme, setTheme] = useState<OpenTroveTheme>("dark");

  useEffect(() => {
    setTheme(document.documentElement.classList.contains("dark") ? "dark" : "light");
  }, []);

  const toggleTheme = useCallback(() => {
    setTheme((previous) => {
      const next: OpenTroveTheme = previous === "dark" ? "light" : "dark";
      document.documentElement.classList.toggle("dark", next === "dark");
      try {
        window.localStorage.setItem(OPENTROVE_THEME_STORAGE_KEY, next);
      } catch {
        // Storage can be unavailable (private mode); the toggle still works.
      }
      return next;
    });
  }, []);

  return <ThemeContext.Provider value={{ theme, toggleTheme }}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeContextValue {
  return useContext(ThemeContext);
}
