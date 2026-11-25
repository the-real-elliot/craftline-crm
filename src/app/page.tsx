'use client';

import { useRef } from 'react';
import Link from 'next/link';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { useGSAP } from '@gsap/react';
import { ROUTES } from '@/lib/constants/routes';
import { ThemedBackground } from '@/components/ui/themed-background';
import { PublicNavbar } from '@/components/landing/public-navbar';
import { WorkspaceShowcase } from '@/components/landing/workspace-showcase';
import { ArchitectureStory } from '@/components/landing/architecture-story';
import { PermissionsShowcase } from '@/components/landing/permissions-showcase';
import { ModuleEcosystem } from '@/components/landing/module-ecosystem';
import { PublicFooter } from '@/components/landing/public-footer';

gsap.registerPlugin(useGSAP, ScrollTrigger);

const PLATFORM_FACTS = [
  { value: '5 roles', label: 'Database RBAC' },
  { value: 'Multi-tenant', label: 'Org & workspace scope' },
  { value: 'CRM live', label: 'Contacts, pipeline, tasks' },
  { value: '8 modules', label: 'Expandable registry' },
];

export default function HomePage() {
  const pageRef = useRef<HTMLDivElement>(null);

  useGSAP(
    () => {
      if (!pageRef.current) return;
      const mm = gsap.matchMedia();

      mm.add('(prefers-reduced-motion: no-preference)', () => {
        const tl = gsap.timeline({ defaults: { ease: 'power3.out' } });

        tl.from('[data-hero="header"]', {
          opacity: 0,
          y: -12,
          duration: 0.32,
          clearProps: 'opacity,transform',
        })
          .from(
            '[data-hero="kicker"]',
            {
              opacity: 0,
              y: 8,
              duration: 0.28,
              clearProps: 'opacity,transform',
            },
            '-=0.18'
          )
          .from(
            '[data-hero="headline"]',
            {
              opacity: 0,
              y: 14,
              duration: 0.42,
              clearProps: 'opacity,transform',
            },
            '-=0.2'
          )
          .from(
            '[data-hero="subhead"]',
            {
              opacity: 0,
              y: 10,
              duration: 0.34,
              clearProps: 'opacity,transform',
            },
            '-=0.28'
          )
          .from(
            '[data-hero="actions"]',
            {
              opacity: 0,
              y: 8,
              duration: 0.3,
              clearProps: 'opacity,transform',
            },
            '-=0.22'
          )
          .from(
            '[data-hero="facts"]',
            {
              opacity: 0,
              duration: 0.3,
              clearProps: 'opacity',
            },
            '-=0.18'
          )
          .from(
            '[data-hero="showcase"]',
            {
              opacity: 0,
              y: 18,
              scale: 0.97,
              duration: 0.48,
              clearProps: 'opacity,transform',
            },
            '-=0.45'
          );

        gsap.from('[data-closing-cta]', {
          opacity: 0,
          y: 16,
          duration: 0.42,
          ease: 'power3.out',
          clearProps: 'opacity,transform',
          scrollTrigger: {
            trigger: '[data-closing-cta]',
            start: 'top 86%',
            once: true,
          },
        });
      });

      return () => mm.revert();
    },
    { scope: pageRef }
  );

  return (
    <div ref={pageRef} className="min-h-screen flex flex-col bg-cl-bg text-cl-text-primary">
      <PublicNavbar />

      <main className="flex-1">
        {/* Hero Composition with Live Interactive Craftline Shell */}
        <section
          id="showcase"
          className="relative overflow-hidden border-b border-cl-border scroll-mt-20"
        >
          <ThemedBackground variant="architectural" />

          <div className="relative z-10 max-w-6xl mx-auto px-4 sm:px-6 pt-12 pb-16 sm:pt-16 sm:pb-20 lg:py-20 grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
            <div className="lg:col-span-5">
              <p
                data-hero="kicker"
                className="font-mono text-xs text-cl-primary-deep mb-3"
              >
                Multi-tenant workspace platform
              </p>

              <h1
                data-hero="headline"
                className="text-3xl sm:text-4xl lg:text-[42px] font-semibold tracking-[-0.03em] text-cl-text-primary leading-[1.08]"
              >
                Workspaces, permissions, and CRM built as one system
              </h1>

              <p
                data-hero="subhead"
                className="mt-4 text-sm sm:text-base text-cl-text-secondary leading-relaxed max-w-lg"
              >
                Isolate organizations and workspaces under five-role access control. Activate
                customer operations today and expand modularly as teams grow.
              </p>

              <div
                data-hero="actions"
                className="mt-7 flex flex-wrap items-center gap-3"
              >
                <Link
                  href={ROUTES.REGISTER}
                  className="h-10 px-5 inline-flex items-center justify-center text-sm font-medium bg-cl-primary-deep text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.20),0_1px_2px_rgba(23,37,54,0.14)] hover:bg-cl-primary-hover active:scale-[0.97] rounded-[var(--cl-radius-md)] transition-[background-color,transform] duration-150 ease-out"
                >
                  Create workspace account
                </Link>
                <Link
                  href={ROUTES.LOGIN}
                  className="h-10 px-5 inline-flex items-center justify-center text-sm font-medium border border-cl-border bg-cl-surface text-cl-text-primary hover:bg-cl-primary-10/60 active:scale-[0.97] rounded-[var(--cl-radius-md)] transition-[background-color,border-color,transform] duration-150 ease-out"
                >
                  Sign in
                </Link>
              </div>

              <dl
                data-hero="facts"
                className="mt-9 pt-6 border-t border-cl-border grid grid-cols-2 gap-x-6 gap-y-4"
              >
                {PLATFORM_FACTS.map((fact) => (
                  <div key={fact.value}>
                    <dt className="font-mono text-xs font-medium text-cl-text-primary tabular-nums">
                      {fact.value}
                    </dt>
                    <dd className="text-xs text-cl-text-secondary mt-0.5">{fact.label}</dd>
                  </div>
                ))}
              </dl>
            </div>

            <div data-hero="showcase" className="lg:col-span-7">
              <WorkspaceShowcase />
            </div>
          </div>
        </section>

        <ArchitectureStory />
        <PermissionsShowcase />
        <ModuleEcosystem />

        {/* Closing Architectural Callout */}
        <section aria-labelledby="closing-cta-heading" className="relative overflow-hidden">
          <ThemedBackground variant="architectural" opacityClass="opacity-70" />
          <div
            data-closing-cta
            className="relative z-10 max-w-6xl mx-auto px-4 sm:px-6 py-20 lg:py-24 flex flex-col lg:flex-row lg:items-center justify-between gap-8"
          >
            <div className="max-w-xl">
              <p className="font-mono text-xs text-cl-primary-deep mb-2.5">Get Started</p>
              <h2
                id="closing-cta-heading"
                className="text-2xl sm:text-3xl font-semibold tracking-[-0.025em] text-cl-text-primary leading-[1.15]"
              >
                Start with CRM. Expand across your organization.
              </h2>
              <p className="mt-3 text-sm sm:text-base text-cl-text-secondary leading-relaxed">
                Create an account to provision your organization, configure your first workspace,
                and begin managing pipeline records immediately.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3 shrink-0">
              <Link
                href={ROUTES.REGISTER}
                className="h-10 px-5 inline-flex items-center justify-center text-sm font-medium bg-cl-primary-deep text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.20),0_1px_2px_rgba(23,37,54,0.14)] hover:bg-cl-primary-hover active:scale-[0.97] rounded-[var(--cl-radius-md)] transition-[background-color,transform] duration-150 ease-out"
              >
                Create an account
              </Link>
              <Link
                href={ROUTES.LOGIN}
                className="h-10 px-5 inline-flex items-center justify-center text-sm font-medium border border-cl-border bg-cl-surface text-cl-text-primary hover:bg-cl-primary-10/60 active:scale-[0.97] rounded-[var(--cl-radius-md)] transition-[background-color,border-color,transform] duration-150 ease-out"
              >
                Sign in to workspace
              </Link>
            </div>
          </div>
        </section>
      </main>

      <PublicFooter />
    </div>
  );
}
