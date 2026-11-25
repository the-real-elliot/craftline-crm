'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { Menu, X } from 'lucide-react';
import gsap from 'gsap';
import { useGSAP } from '@gsap/react';
import { ROUTES } from '@/lib/constants/routes';
import { BrandLogo } from '@/components/ui/brand-logo';
import { ThemeToggle } from '@/components/ui/theme-toggle';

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
    <div ref={navContainerRef} className="sticky top-3 z-30 px-4 sm:px-6 w-full" data-hero="header">
      <header
        className={`max-w-6xl mx-auto h-14 rounded-2xl cl-liquid-glass px-3.5 sm:px-5 flex items-center justify-between gap-3 transition-[box-shadow,border-color] duration-200 ease-out ${
          scrolled ? 'shadow-cl-md' : ''
        }`}
      >
        <Link
          href={ROUTES.HOME}
          className="flex items-center gap-2.5 font-semibold text-cl-text-primary shrink-0 rounded-lg py-1"
        >
          <BrandLogo className="h-7 w-7" />
          <span className="tracking-[-0.015em] text-sm sm:text-base">Craftline</span>
        </Link>

        <nav className="hidden lg:flex items-center gap-1" aria-label="Page sections">
          {NAV_LINKS.map((item) => (
            <a
              key={item.href}
              href={item.href}
              className="px-3 py-1.5 rounded-lg text-sm font-medium text-cl-text-secondary hover:text-cl-text-primary hover:bg-cl-primary-10/60 active:scale-[0.98] transition-[color,background-color,transform] duration-150 ease-out whitespace-nowrap"
            >
              {item.label}
            </a>
          ))}
        </nav>

        <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
          <ThemeToggle />

          <Link
            href={ROUTES.LOGIN}
            className="hidden sm:inline-flex items-center justify-center h-8 px-2.5 text-sm font-medium text-cl-text-secondary hover:text-cl-text-primary transition-colors duration-150 rounded-lg whitespace-nowrap"
          >
            Sign in
          </Link>

          <Link
            href={ROUTES.REGISTER}
            className="h-8 px-3 sm:px-3.5 inline-flex items-center justify-center text-xs sm:text-sm font-medium bg-cl-primary-deep text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.20),0_1px_2px_rgba(23,37,54,0.14)] hover:bg-cl-primary-hover active:scale-[0.97] rounded-xl transition-[background-color,transform] duration-150 ease-out whitespace-nowrap"
          >
            Create account
          </Link>

          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-expanded={mobileOpen}
            aria-controls="craftline-mobile-nav"
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
            className="lg:hidden h-8 w-8 inline-flex items-center justify-center rounded-xl border border-cl-border/75 bg-cl-surface/75 text-cl-text-secondary hover:text-cl-text-primary active:scale-[0.95] transition-[color,background-color,transform] duration-150 ease-out cursor-pointer"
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
          className="lg:hidden max-w-6xl mx-auto mt-2 rounded-2xl border border-cl-border cl-material-elevated shadow-cl-lg p-3 origin-top"
        >
          <nav className="flex flex-col gap-1" aria-label="Mobile sections">
            {NAV_LINKS.map((item) => (
              <a
                key={item.href}
                href={item.href}
                onClick={() => setMobileOpen(false)}
                className="min-h-[44px] px-3 flex items-center justify-between rounded-xl text-sm font-medium text-cl-text-primary hover:bg-cl-primary-10/60 active:scale-[0.99] transition-[background-color,transform] duration-150"
              >
                {item.label}
              </a>
            ))}
          </nav>

          <div className="mt-2.5 pt-2.5 border-t border-cl-border grid grid-cols-2 gap-2">
            <Link
              href={ROUTES.LOGIN}
              onClick={() => setMobileOpen(false)}
              className="min-h-[44px] inline-flex items-center justify-center rounded-xl border border-cl-border bg-cl-surface text-sm font-medium text-cl-text-primary hover:bg-cl-primary-10/50 transition-colors"
            >
              Sign in
            </Link>
            <Link
              href={ROUTES.REGISTER}
              onClick={() => setMobileOpen(false)}
              className="min-h-[44px] inline-flex items-center justify-center rounded-xl bg-cl-primary-deep text-sm font-medium text-white hover:bg-cl-primary-hover transition-colors"
            >
              Create account
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
