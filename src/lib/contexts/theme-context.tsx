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

import {
  THEME_STORAGE_KEY,
  isCustomTheme,
  isEnhancedTheme,
  isLuxuryTheme,
  isValidTheme,
  normalizeThemePreference,
  resolveColorMode,
  type CustomThemeMode,
  type LuxuryThemeMode,
  type ThemeMode,
} from '@/lib/theme/theme-config';

export {
  THEME_STORAGE_KEY,
  isCustomTheme,
  isEnhancedTheme,
  isLuxuryTheme,
  isValidTheme,
  normalizeThemePreference,
  resolveColorMode,
  type CustomThemeMode,
  type LuxuryThemeMode,
  type ThemeMode,
};

function applyThemeToDocument(theme: ThemeMode, colorMode: 'light' | 'dark'): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.setAttribute('data-theme', theme);
  root.setAttribute('data-color-mode', colorMode);
  if (isLuxuryTheme(theme)) {
    root.setAttribute('data-theme-variant', 'luxury');
  } else if (isCustomTheme(theme)) {
    root.setAttribute('data-theme-variant', 'custom');
  } else {
    root.removeAttribute('data-theme-variant');
  }
  root.style.colorScheme = colorMode;
}

interface ThemeContextValue {
  theme: ThemeMode;
  resolvedTheme: 'light' | 'dark';
  isCustom: boolean;
  isLuxury: boolean;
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
      const stored = normalizeThemePreference(window.localStorage.getItem(THEME_STORAGE_KEY));
      if (stored) {
        initial = stored;
        window.localStorage.setItem(THEME_STORAGE_KEY, stored);
      } else {
        const attr = normalizeThemePreference(document.documentElement.getAttribute('data-theme'));
        if (attr) initial = attr;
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
      if (e.key === THEME_STORAGE_KEY) {
        const normalized = normalizeThemePreference(e.newValue);
        if (normalized) setThemeState(normalized);
      }
    };
    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, []);

  const resolvedTheme = useMemo<'light' | 'dark'>(
    () => resolveColorMode(theme, systemPrefersDark),
    [theme, systemPrefersDark]
  );

  const isCustom = useMemo(() => isCustomTheme(theme), [theme]);
  const isLuxury = useMemo(() => isLuxuryTheme(theme), [theme]);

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
        const normalized = normalizeThemePreference(prefs.theme);
        if (normalized) {
          setThemeState(normalized);
          applyThemeToDocument(
            normalized,
            resolveColorMode(
              normalized,
              Boolean(window.matchMedia?.('(prefers-color-scheme: dark)').matches)
            )
          );
          try {
            window.localStorage.setItem(THEME_STORAGE_KEY, normalized);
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
    const normalized = normalizeThemePreference(nextTheme);
    if (!normalized) return;
    initializedRef.current = true;
    userChangedDuringSessionRef.current = true;
    const prefersDark = Boolean(
      typeof window !== 'undefined' &&
        window.matchMedia?.('(prefers-color-scheme: dark)').matches
    );
    const nextMode = resolveColorMode(normalized, prefersDark);
    applyThemeToDocument(normalized, nextMode);
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, normalized);
    } catch {
      // Ignore storage write errors
    }
    setThemeState(normalized);
  }, []);

  const value = useMemo<ThemeContextValue>(
    () => ({ theme, resolvedTheme, isCustom, isLuxury, setTheme }),
    [theme, resolvedTheme, isCustom, isLuxury, setTheme]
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
