'use client';

import type { ReactNode } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ROUTES } from '@/lib/constants/routes';
import { BrandLogo } from '@/components/ui/brand-logo';
import { ThemedBackground } from '@/components/ui/themed-background';
import { ThemeToggle } from '@/components/ui/theme-toggle';

export default function AuthLayout({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const isWide = pathname === ROUTES.LOGIN;

  return (
    <div className="relative min-h-screen flex flex-col bg-cl-bg text-cl-text-primary overflow-hidden">
      <ThemedBackground variant="horizon" opacityClass="opacity-35" />

      <div className="sticky top-3 z-20 px-4 sm:px-6 w-full">
        <header className="max-w-5xl mx-auto h-13 rounded-2xl cl-liquid-glass px-4 sm:px-5 flex items-center justify-between">
          <Link
            href={ROUTES.HOME}
            className="flex items-center gap-2.5 font-semibold text-cl-text-primary"
          >
            <BrandLogo className="h-7 w-7" />
            <span className="tracking-[-0.01em] text-base">CRAFTLINE</span>
          </Link>

          <ThemeToggle />
        </header>
      </div>

      <main className="relative z-10 flex-1 flex items-center justify-center p-4 sm:p-6">
        <div className={`w-full ${isWide ? 'max-w-5xl' : 'max-w-md'}`}>{children}</div>
      </main>

      <footer className="relative z-10 py-4 text-center text-xs text-cl-text-secondary">
        Craftline — The unified operating platform for growing businesses
      </footer>
    </div>
  );
}
