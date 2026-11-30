'use client';

import { useRef, type ReactNode } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import gsap from 'gsap';
import { useGSAP } from '@gsap/react';
import { ROUTES } from '@/lib/constants/routes';
import { BrandLogo } from '@/components/ui/brand-logo';
import { ThemedBackground } from '@/components/ui/themed-background';
import { usePendingStageTransition } from '@/components/layout/route-transition';

gsap.registerPlugin(useGSAP);

export default function AuthLayout({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const isWide = pathname === ROUTES.LOGIN;
  const layoutRef = useRef<HTMLDivElement>(null);
  const authMainRef = useRef<HTMLElement>(null);

  usePendingStageTransition(authMainRef, pathname ?? '/login');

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

      <div className="sticky top-4 z-20 px-4 sm:px-6 w-full" data-auth-layout="header">
        <header className="max-w-5xl mx-auto h-14 rounded-full bg-gradient-to-b from-white/55 to-[#dedcff]/25 backdrop-blur-md backdrop-saturate-[180%] border border-[#2f27ce]/12 shadow-[inset_2px_2px_5px_-2px_rgba(255,255,255,0.7),inset_-2px_-2px_5px_2px_rgba(255,255,255,0.5),inset_0_-2px_0_rgba(255,255,255,0.3),0_10px_30px_rgba(0,0,0,0.06)] px-4 sm:px-5 flex items-center justify-between gap-3">
          <Link
            href={ROUTES.HOME}
            className="flex items-center gap-2.5 font-semibold text-[#050315] shrink-0 rounded-full py-1 px-1.5"
          >
            <BrandLogo className="h-7 w-7" />
            <span className="tracking-[-0.015em] text-sm sm:text-base">Craftline</span>
          </Link>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <Link
              href={ROUTES.HOME}
              className="px-3.5 py-1.5 rounded-full text-xs sm:text-sm font-medium text-[#050315]/75 hover:text-[#2f27ce] hover:bg-white/45 hover:shadow-[inset_2px_2px_5px_-2px_rgba(255,255,255,0.6),inset_-2px_-1px_5px_0_rgba(255,255,255,0.5)] active:scale-[0.98] transition-[background-color,color,transform,box-shadow] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] whitespace-nowrap"
            >
              Overview
            </Link>
          </div>
        </header>
      </div>

      <main
        ref={authMainRef}
        data-cl-page-stage="true"
        data-cl-pathname={pathname ?? '/login'}
        className="cl-page-stage relative z-10 flex-1 flex items-center justify-center p-4 sm:p-6"
      >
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
