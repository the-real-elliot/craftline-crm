'use client';

import { useRef, type ReactNode } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import gsap from 'gsap';
import { useGSAP } from '@gsap/react';
import { ROUTES } from '@/lib/constants/routes';
import { BrandLogo } from '@/components/ui/brand-logo';
import { ThemedBackground } from '@/components/ui/themed-background';
import { ThemeToggle } from '@/components/ui/theme-toggle';

gsap.registerPlugin(useGSAP);

export default function AuthLayout({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const isWide = pathname === ROUTES.LOGIN;
  const layoutRef = useRef<HTMLDivElement>(null);

  useGSAP(
    () => {
      if (!layoutRef.current) return;
      const mm = gsap.matchMedia();

      mm.add('(prefers-reduced-motion: no-preference)', () => {
        const tl = gsap.timeline({ defaults: { ease: 'power3.out' } });

        tl.from('[data-auth-layout="header"]', {
          opacity: 0,
          y: -12,
          duration: 0.3,
          clearProps: 'opacity,transform',
        }).from(
          '[data-auth-layout="footer"]',
          {
            opacity: 0,
            duration: 0.25,
            clearProps: 'opacity',
          },
          '-=0.15'
        );
      });

      return () => mm.revert();
    },
    { scope: layoutRef, dependencies: [pathname] }
  );

  return (
    <div
      ref={layoutRef}
      className="relative min-h-screen flex flex-col bg-cl-bg text-cl-text-primary overflow-x-hidden"
    >
      <ThemedBackground variant="architectural" />

      <div className="sticky top-3 z-20 px-4 sm:px-6 w-full" data-auth-layout="header">
        <header className="max-w-6xl mx-auto h-14 rounded-2xl cl-liquid-glass px-3.5 sm:px-5 flex items-center justify-between gap-3">
          <Link
            href={ROUTES.HOME}
            className="flex items-center gap-2.5 font-semibold text-cl-text-primary shrink-0 rounded-lg py-1"
          >
            <BrandLogo className="h-7 w-7" />
            <span className="tracking-[-0.015em] text-sm sm:text-base">Craftline</span>
          </Link>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <Link
              href={ROUTES.HOME}
              className="text-xs sm:text-sm font-medium text-cl-text-secondary hover:text-cl-text-primary transition-colors px-2 py-1 rounded-lg whitespace-nowrap"
            >
              Overview
            </Link>
            <ThemeToggle />
          </div>
        </header>
      </div>

      <main className="relative z-10 flex-1 flex items-center justify-center p-4 sm:p-6">
        <div className={`w-full ${isWide ? 'max-w-5xl' : 'max-w-md'}`}>{children}</div>
      </main>

      <footer
        data-auth-layout="footer"
        className="relative z-10 py-4 px-4 text-center text-xs text-cl-text-secondary"
      >
        Craftline — The unified operating platform for growing businesses
      </footer>
    </div>
  );
}
