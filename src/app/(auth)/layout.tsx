'use client';

import type { ReactNode } from 'react';
import Link from 'next/link';
import { Layers, Moon, Sun } from 'lucide-react';
import { ROUTES } from '@/lib/constants/routes';
import { useTheme } from '@/lib/contexts/theme-context';
import { ThemedBackground } from '@/components/ui/themed-background';

export default function AuthLayout({ children }: { children: ReactNode }) {
  const { resolvedTheme, setTheme } = useTheme();

  return (
    <div className="relative min-h-screen flex flex-col bg-cl-bg text-cl-text-primary overflow-hidden">
      <ThemedBackground variant="horizon" opacityClass="opacity-35" />

      <div className="sticky top-3 z-20 px-4 sm:px-6 w-full">
        <header className="max-w-5xl mx-auto h-13 rounded-2xl cl-liquid-glass px-4 sm:px-5 flex items-center justify-between">
          <Link
            href={ROUTES.HOME}
            className="flex items-center gap-2.5 font-semibold text-cl-text-primary"
          >
            <span className="h-7 w-7 rounded-[var(--cl-radius-md)] bg-cl-primary-deep flex items-center justify-center text-white shadow-cl-sm">
              <Layers className="h-4 w-4" aria-hidden="true" />
            </span>
            <span className="tracking-[-0.01em] text-base">CRAFTLINE</span>
          </Link>

          <button
            type="button"
            onClick={() => setTheme(resolvedTheme === 'dark' ? 'light' : 'dark')}
            className="h-8 w-8 inline-flex items-center justify-center rounded-full border border-cl-border/70 bg-cl-surface/65 text-cl-text-secondary hover:text-cl-text-primary hover:bg-cl-surface active:scale-[0.95] transition-[background-color,color,transform] duration-100 ease-out cursor-pointer"
            aria-label={resolvedTheme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
          >
            {resolvedTheme === 'dark' ? (
              <Sun className="h-4 w-4" aria-hidden="true" />
            ) : (
              <Moon className="h-4 w-4" aria-hidden="true" />
            )}
          </button>
        </header>
      </div>

      <main className="relative z-10 flex-1 flex items-center justify-center p-4 sm:p-6">
        <div className="w-full max-w-md">{children}</div>
      </main>

      <footer className="relative z-10 py-4 text-center text-xs text-cl-text-secondary">
        Craftline — The unified operating platform for growing businesses
      </footer>
    </div>
  );
}
