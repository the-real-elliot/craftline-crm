'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { Menu, X } from 'lucide-react';
import gsap from 'gsap';
import { useGSAP } from '@gsap/react';
import { ROUTES } from '@/lib/constants/routes';
import { BrandLogo } from '@/components/ui/brand-logo';

gsap.registerPlugin(useGSAP);

const NAV_LINKS = [
  { href: '#showcase', label: 'Platform' },
  { href: '#architecture', label: 'Architecture' },
  { href: '#permissions', label: 'Permissions' },
  { href: '#modules', label: 'Modules' },
] as const;

export function PublicNavbar() {
  const [scrolled, setScrolled] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const navContainerRef = useRef<HTMLDivElement>(null);
  const mobileMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function onScroll() {
      const next = window.scrollY > 18;
      setScrolled((prev) => (prev === next ? prev : next));
    }
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    if (!mobileOpen) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') setMobileOpen(false);
    }
    function onPointerDown(e: MouseEvent) {
      if (navContainerRef.current && !navContainerRef.current.contains(e.target as Node)) {
        setMobileOpen(false);
      }
    }
    window.addEventListener('keydown', onKeyDown);
    document.addEventListener('mousedown', onPointerDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('mousedown', onPointerDown);
    };
  }, [mobileOpen]);

  useGSAP(
    () => {
      if (!mobileOpen || !mobileMenuRef.current) return;
      const mm = gsap.matchMedia();
      mm.add('(prefers-reduced-motion: no-preference)', () => {
        gsap.from(mobileMenuRef.current, {
          opacity: 0,
          y: -8,
          scale: 0.98,
          duration: 0.2,
          ease: 'power3.out',
          clearProps: 'opacity,transform',
        });
      });
      return () => mm.revert();
    },
    { dependencies: [mobileOpen], scope: navContainerRef }
  );

  return (
    <div ref={navContainerRef} className="fixed top-4 left-0 right-0 z-30 px-4 sm:px-6 w-full" data-hero="header">
      <header
        className={`relative max-w-5xl mx-auto h-14 rounded-full bg-gradient-to-b from-white/55 to-[#dedcff]/25 backdrop-blur-md backdrop-saturate-[180%] border border-[#2f27ce]/12 px-4 sm:px-5 flex items-center justify-between gap-3 transition-[box-shadow,background-color] duration-200 ease-[cubic-bezier(0.23,1,0.32,1)] ${
          scrolled
            ? 'shadow-[inset_2px_2px_5px_-2px_rgba(255,255,255,0.75),inset_-2px_-2px_5px_2px_rgba(255,255,255,0.55),inset_0_-2px_0_rgba(255,255,255,0.35),0_12px_32px_rgba(47,39,206,0.12)]'
            : 'shadow-[inset_2px_2px_5px_-2px_rgba(255,255,255,0.7),inset_-2px_-2px_5px_2px_rgba(255,255,255,0.5),inset_0_-2px_0_rgba(255,255,255,0.3),0_10px_30px_rgba(0,0,0,0.06)]'
        }`}
      >
        <Link
          href={ROUTES.HOME}
          className="flex items-center gap-2.5 font-semibold text-[#050315] shrink-0 rounded-full py-1 px-1.5"
        >
          <BrandLogo className="h-7 w-7" />
          <span className="tracking-[-0.015em] text-sm sm:text-base">Craftline</span>
        </Link>

        <nav className="hidden lg:flex items-center gap-1.5" aria-label="Page sections">
          {NAV_LINKS.map((item) => (
            <a
              key={item.href}
              href={item.href}
              className="px-3.5 py-1.5 rounded-full text-sm font-medium text-[#050315]/75 hover:text-[#2f27ce] hover:bg-white/45 hover:shadow-[inset_2px_2px_5px_-2px_rgba(255,255,255,0.6),inset_-2px_-1px_5px_0_rgba(255,255,255,0.5),inset_0_-2px_0_rgba(255,255,255,0.3)] hover:scale-[1.02] active:scale-[0.98] transition-[background-color,color,transform,box-shadow] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] whitespace-nowrap"
            >
              {item.label}
            </a>
          ))}
        </nav>

        <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
          <Link
            href={ROUTES.LOGIN}
            data-analytics-conversion="signin_cta_click"
            className="hidden sm:inline-flex items-center justify-center h-8 px-3 text-sm font-medium text-[#050315]/75 hover:text-[#2f27ce] hover:bg-white/45 hover:shadow-[inset_2px_2px_5px_-2px_rgba(255,255,255,0.6),inset_-2px_-1px_5px_0_rgba(255,255,255,0.5)] active:scale-[0.98] transition-[background-color,color,transform,box-shadow] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] rounded-full whitespace-nowrap"
          >
            Sign in
          </Link>

          <Link
            href={ROUTES.REGISTER}
            data-analytics-conversion="signup_cta_click"
            className="h-8 px-3.5 sm:px-4 inline-flex items-center justify-center text-xs sm:text-sm font-medium bg-[#433bff] hover:bg-[#362ee6] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.28),0_4px_12px_-2px_rgba(67,59,255,0.42)] active:scale-[0.97] rounded-full transition-[background-color,transform,box-shadow] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] whitespace-nowrap"
          >
            Create account
          </Link>

          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-expanded={mobileOpen}
            aria-controls="craftline-mobile-nav"
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
            className="lg:hidden h-8 w-8 inline-flex items-center justify-center rounded-full border border-[#2f27ce]/15 bg-white/55 text-[#050315]/75 hover:text-[#2f27ce] active:scale-[0.95] transition-[color,background-color,transform] duration-150 ease-out cursor-pointer"
          >
            {mobileOpen ? (
              <X className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
            ) : (
              <Menu className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
            )}
          </button>
        </div>
      </header>

      {/* Mobile & Tablet Dropdown Panel */}
      {mobileOpen && (
        <div
          id="craftline-mobile-nav"
          ref={mobileMenuRef}
          className="lg:hidden max-w-5xl mx-auto mt-2 rounded-3xl border border-[#2f27ce]/12 bg-white/80 backdrop-blur-xl shadow-[0_16px_40px_-10px_rgba(47,39,206,0.14)] p-3 origin-top"
        >
          <nav className="flex flex-col gap-1" aria-label="Mobile sections">
            {NAV_LINKS.map((item) => (
              <a
                key={item.href}
                href={item.href}
                onClick={() => setMobileOpen(false)}
                className="min-h-[44px] px-3.5 flex items-center justify-between rounded-full text-sm font-medium text-[#050315] hover:bg-[#dedcff]/45 hover:text-[#2f27ce] active:scale-[0.99] transition-[background-color,color,transform] duration-150"
              >
                {item.label}
              </a>
            ))}
          </nav>

          <div className="mt-2.5 pt-2.5 border-t border-[#2f27ce]/10 grid grid-cols-2 gap-2">
            <Link
              href={ROUTES.LOGIN}
              data-analytics-conversion="signin_cta_click"
              onClick={() => setMobileOpen(false)}
              className="min-h-[44px] inline-flex items-center justify-center rounded-full border border-[#2f27ce]/15 bg-white text-sm font-medium text-[#050315] hover:bg-[#dedcff]/35 transition-colors"
            >
              Sign in
            </Link>
            <Link
              href={ROUTES.REGISTER}
              data-analytics-conversion="signup_cta_click"
              onClick={() => setMobileOpen(false)}
              className="min-h-[44px] inline-flex items-center justify-center rounded-full bg-[#433bff] hover:bg-[#362ee6] text-sm font-medium text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.28)] active:scale-[0.97] transition-[background-color,transform] duration-150"
            >
              Create account
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
