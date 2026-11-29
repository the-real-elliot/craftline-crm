'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import { getFirebaseAuth } from '@/lib/firebase/auth';
import { onIdTokenChanged } from 'firebase/auth';
import { getUserPreferences } from '@/lib/services/user-service';

/** All supported theme modes */
export type ThemeMode =
  | 'light'
  | 'dark'
  | 'system'
  | 'graphite'
  | 'midnight'
  | 'warmStone';

const VALID_THEMES: ThemeMode[] = ['light', 'dark', 'system', 'graphite', 'midnight', 'warmStone'];

function isValidTheme(value: unknown): value is ThemeMode {
  return typeof value === 'string' && VALID_THEMES.includes(value as ThemeMode);
}

interface ThemeContextValue {
  theme: ThemeMode;
  resolvedTheme: 'light' | 'dark';
  setTheme: (theme: ThemeMode) => void;
}

const THEME_STORAGE_KEY = 'craftline-theme';

const ThemeContext = createContext<ThemeContextValue | null>(null);

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setThemeState] = useState<ThemeMode>(() => {
    if (typeof window !== 'undefined') {
      const stored = window.localStorage.getItem(THEME_STORAGE_KEY);
      if (isValidTheme(stored)) return stored;
    }
    return 'system';
  });

  const resolvedTheme: 'light' | 'dark' = (() => {
    if (theme === 'system') {
      const prefersDark =
        typeof window !== 'undefined' &&
        window.matchMedia('(prefers-color-scheme: dark)').matches;
      return prefersDark ? 'dark' : 'light';
    }
    if (theme === 'light' || theme === 'dark') return theme;
    // graphite, midnight → dark-oriented; warmStone → light-oriented
    return theme === 'warmStone' ? 'light' : 'dark';
  })();

  // Apply and persist on every change
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    window.localStorage.setItem(THEME_STORAGE_KEY, theme);
  }, [theme]);

  // On auth state change, load saved theme from Firestore
  useEffect(() => {
    let cancelled = false;
    try {
      const auth = getFirebaseAuth();
      if (!auth) return;
      const unsub = onIdTokenChanged(auth, async (user) => {
        if (!user || cancelled) return;
        try {
          const prefs = await getUserPreferences(user.uid);
          if (!cancelled && isValidTheme(prefs.theme)) {
            setThemeState(prefs.theme);
          }
        } catch {
          // silently ignore — localStorage value stays active
        }
      });
      return () => {
        cancelled = true;
        unsub();
      };
    } catch {
      return undefined;
    }
  }, []);

  const setTheme = useCallback((nextTheme: ThemeMode) => {
    setThemeState(nextTheme);
  }, []);

  return (
    <ThemeContext.Provider value={{ theme, resolvedTheme, setTheme }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error('useTheme must be used within ThemeProvider');
  }
  return ctx;
}
