'use client';

import { Moon, Sun } from 'lucide-react';
import { useTheme } from '@/lib/contexts/theme-context';

export function ThemeToggle({ className = '' }: { className?: string }) {
  const { resolvedTheme, setTheme } = useTheme();
  const isDark = resolvedTheme === 'dark';

  return (
    <button
      type="button"
      onClick={() => setTheme(isDark ? 'light' : 'dark')}
      className={`h-8 w-8 shrink-0 items-center justify-center rounded-full border border-cl-border/75 bg-cl-surface/75 text-cl-text-secondary hover:text-cl-text-primary hover:bg-cl-surface active:scale-[0.95] transition-[background-color,color,border-color,transform] duration-150 ease-out cursor-pointer ${
        className.includes('hidden') ? className : `inline-flex ${className}`
      }`}
      aria-label={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
      title={isDark ? 'Light mode' : 'Dark mode'}
    >
      {isDark ? (
        <Sun className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
      ) : (
        <Moon className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
      )}
    </button>
  );
}
