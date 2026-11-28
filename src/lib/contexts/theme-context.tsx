'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  type ReactNode,
} from 'react';

export type ThemeMode = 'light' | 'dark' | 'system';

interface ThemeContextValue {
  theme: ThemeMode;
  resolvedTheme: 'light' | 'dark';
  setTheme: (theme: ThemeMode) => void;
}

const THEME_STORAGE_KEY = 'craftline-theme';

const ThemeContext = createContext<ThemeContextValue | null>(null);

export function ThemeProvider({ children }: { children: ReactNode }) {
  const theme: ThemeMode = 'light';
  const resolvedTheme: 'light' | 'dark' = 'light';

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', 'light');
    window.localStorage.setItem(THEME_STORAGE_KEY, 'light');
  }, []);

  const setTheme = useCallback(() => {
    document.documentElement.setAttribute('data-theme', 'light');
    window.localStorage.setItem(THEME_STORAGE_KEY, 'light');
  }, []);

  return (
    <ThemeContext value={{ theme, resolvedTheme, setTheme }}>
      {children}
    </ThemeContext>
  );
}

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error('useTheme must be used within ThemeProvider');
  }
  return ctx;
}
