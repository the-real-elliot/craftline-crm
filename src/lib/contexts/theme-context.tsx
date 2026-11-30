'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import { getFirebaseAuth } from '@/lib/firebase/auth';
import { getUserPreferences } from '@/lib/services/user-service';

export type ThemeMode =
  | 'light'
  | 'dark'
  | 'system'
  | 'graphite'
  | 'midnight'
  | 'warmStone';

const VALID_THEMES: readonly ThemeMode[] = [
  'light',
  'dark',
  'system',
  'graphite',
  'midnight',
  'warmStone',
];

export const THEME_STORAGE_KEY = 'craftline-theme';

export function isValidTheme(value: unknown): value is ThemeMode {
  return typeof value === 'string' && VALID_THEMES.includes(value as ThemeMode);
}

export function resolveColorMode(
  theme: ThemeMode,
  systemPrefersDark: boolean
): 'light' | 'dark' {
  if (theme === 'system') return systemPrefersDark ? 'dark' : 'light';
  if (theme === 'dark' || theme === 'graphite' || theme === 'midnight') return 'dark';
  return 'light';
}

function applyThemeToDocument(theme: ThemeMode, colorMode: 'light' | 'dark'): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.setAttribute('data-theme', theme);
  root.setAttribute('data-color-mode', colorMode);
  root.style.colorScheme = colorMode;
}

interface ThemeContextValue {
  theme: ThemeMode;
  resolvedTheme: 'light' | 'dark';
  setTheme: (theme: ThemeMode) => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

const useIsomorphicLayoutEffect =
  typeof window !== 'undefined' ? useLayoutEffect : useEffect;

export function ThemeProvider({ children }: { children: ReactNode }) {
  // Start with deterministic 'system' / false so static HTML matches hydration without mismatch,
  // then synchronously adopt the anti-flash DOM / localStorage state in useLayoutEffect before paint.
  const [theme, setThemeState] = useState<ThemeMode>('system');
  const [systemPrefersDark, setSystemPrefersDark] = useState(false);
  const initializedRef = useRef(false);
  const syncedUidRef = useRef<string | null>(null);
  const userChangedDuringSessionRef = useRef(false);

  useIsomorphicLayoutEffect(() => {
    const mq = window.matchMedia?.('(prefers-color-scheme: dark)');
    const prefersDark = Boolean(mq?.matches);
    setSystemPrefersDark(prefersDark);

    let initial: ThemeMode = 'system';
    try {
      const stored = window.localStorage.getItem(THEME_STORAGE_KEY);
      if (isValidTheme(stored)) {
        initial = stored;
      } else {
        const attr = document.documentElement.getAttribute('data-theme');
        if (isValidTheme(attr)) initial = attr;
      }
    } catch {
      // Ignore storage read errors in restricted contexts
    }

    initializedRef.current = true;
    setThemeState(initial);
    applyThemeToDocument(initial, resolveColorMode(initial, prefersDark));
  }, []);

  // Track OS color scheme live when System mode is active
  useEffect(() => {
    const mq = window.matchMedia?.('(prefers-color-scheme: dark)');
    if (!mq) return;

    const handleChange = (e: MediaQueryListEvent) => {
      setSystemPrefersDark(e.matches);
    };
    mq.addEventListener?.('change', handleChange);
    return () => mq.removeEventListener?.('change', handleChange);
  }, []);

  // Cross-tab synchronization (e.g. Settings tab updating open CRM tab)
  useEffect(() => {
    const handleStorage = (e: StorageEvent) => {
      if (e.key === THEME_STORAGE_KEY && isValidTheme(e.newValue)) {
        setThemeState(e.newValue);
      }
    };
    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, []);

  const resolvedTheme = useMemo<'light' | 'dark'>(
    () => resolveColorMode(theme, systemPrefersDark),
    [theme, systemPrefersDark]
  );

  useEffect(() => {
    if (!initializedRef.current) return;
    applyThemeToDocument(theme, resolvedTheme);
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // Ignore storage write errors
    }
  }, [theme, resolvedTheme]);

  // Restore saved preference from Firestore on sign-in
  useEffect(() => {
    let cancelled = false;
    const auth = getFirebaseAuth();
    if (!auth) return;

    const unsub = onAuthStateChanged(auth, async (firebaseUser) => {
      if (cancelled) return;
      if (!firebaseUser) {
        syncedUidRef.current = null;
        userChangedDuringSessionRef.current = false;
        return;
      }
      if (syncedUidRef.current === firebaseUser.uid) return;
      syncedUidRef.current = firebaseUser.uid;

      try {
        const prefs = await getUserPreferences(firebaseUser.uid);
        if (cancelled || userChangedDuringSessionRef.current) return;
        if (isValidTheme(prefs.theme)) {
          setThemeState(prefs.theme);
          applyThemeToDocument(
            prefs.theme,
            resolveColorMode(
              prefs.theme,
              Boolean(window.matchMedia?.('(prefers-color-scheme: dark)').matches)
            )
          );
          try {
            window.localStorage.setItem(THEME_STORAGE_KEY, prefs.theme);
          } catch {
            // Ignore storage write errors
          }
        }
      } catch {
        // Keep localStorage theme active if Firestore preference read fails
      }
    });

    return () => {
      cancelled = true;
      unsub();
    };
  }, []);

  const setTheme = useCallback((nextTheme: ThemeMode) => {
    if (!isValidTheme(nextTheme)) return;
    initializedRef.current = true;
    userChangedDuringSessionRef.current = true;
    const prefersDark = Boolean(
      typeof window !== 'undefined' &&
        window.matchMedia?.('(prefers-color-scheme: dark)').matches
    );
    const nextMode = resolveColorMode(nextTheme, prefersDark);
    applyThemeToDocument(nextTheme, nextMode);
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, nextTheme);
    } catch {
      // Ignore storage write errors
    }
    setThemeState(nextTheme);
  }, []);

  const value = useMemo<ThemeContextValue>(
    () => ({ theme, resolvedTheme, setTheme }),
    [theme, resolvedTheme, setTheme]
  );

  return <ThemeContext value={value}>{children}</ThemeContext>;
}

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error('useTheme must be used within ThemeProvider');
  }
  return ctx;
}
