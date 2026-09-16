import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";

export const THEMES = [
  { id: "dark", label: "Dark" },
] as const;

export type ThemeId = (typeof THEMES)[number]["id"];

const STORAGE_KEY = "z_theme";

function isTheme(value: string | null): value is ThemeId {
  return !!value && THEMES.some((t) => t.id === value);
}

type ThemeContextValue = { theme: ThemeId; setTheme: (t: ThemeId) => void };

const ThemeContext = createContext<ThemeContextValue>({ theme: "dark", setTheme: () => {} });

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setThemeState] = useState<ThemeId>("dark");
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    setThemeState(isTheme(stored) ? stored : "dark");
    setReady(true);
  }, []);

  useEffect(() => {
    // Wait for the stored value so we never flash back to the default theme.
    if (!ready) return;
    document.documentElement.dataset["theme"] = theme;
  }, [theme, ready]);


  const setTheme = useCallback((next: ThemeId) => {
    setThemeState(next);
    window.localStorage.setItem(STORAGE_KEY, next);
  }, []);

  return <ThemeContext.Provider value={{ theme, setTheme }}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  return useContext(ThemeContext);
}