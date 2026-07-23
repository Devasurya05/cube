import { createContext, useContext, useMemo, useState, type ReactNode } from 'react';
import { defaultTheme, THEMES } from './themes';
import type { CubeTheme } from './types';

interface ThemeContextValue {
  readonly theme: CubeTheme;
  readonly setThemeId: (id: string) => void;
}

// Theming is the one documented exception to "no React Context for app
// state" (ARCHITECTURE.md §1).
const ThemeContext = createContext<ThemeContextValue | null>(null);

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [themeId, setThemeId] = useState(defaultTheme.id);
  const value = useMemo<ThemeContextValue>(() => {
    const theme = THEMES.find((t) => t.id === themeId) ?? defaultTheme;
    return { theme, setThemeId };
  }, [themeId]);
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useCubeTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useCubeTheme must be used within a ThemeProvider');
  return ctx;
}
