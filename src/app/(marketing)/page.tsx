'use client';

import { useRef } from 'react';
import Link from 'next/link';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { useGSAP } from '@gsap/react';
import { ROUTES } from '@/lib/constants/routes';
import { ContainerScroll } from '@/components/ui/container-scroll-animation';
import { HaloRingHero } from '@/components/ui/halo-ring-hero';
import TextLoop from '@/components/ui/text-loop';
import { ApplicationsShowcase } from '@/components/landing/applications-showcase';
import { ArchitectureStory } from '@/components/landing/architecture-story';
import { PermissionsShowcase } from '@/components/landing/permissions-showcase';
import { ModuleEcosystem } from '@/components/landing/module-ecosystem';

gsap.registerPlugin(useGSAP, ScrollTrigger);

const PLATFORM_FACTS = [
  { value: '5 roles', label: 'Database RBAC' },
  { value: 'Multi-tenant', label: 'Org & workspace scope' },
  { value: 'CRM live', label: 'Contacts, pipeline, tasks' },
  { value: '8 modules', label: 'Expandable registry' },
];

const HALO_CARDS = Array.from({ length: 4 }).flatMap(() => [
  '/images/halo-ring/card-1.jpg',
  '/images/halo-ring/card-2.jpg',
  '/images/halo-ring/card-3.jpg',
  '/images/halo-ring/card-4.jpg',
]);

export default function HomePage() {
  const pageRef = useRef<HTMLDivElement>(null);

  useGSAP(
    () => {
      if (!pageRef.current) return;
      const mm = gsap.matchMedia();

      mm.add('(prefers-reduced-motion: no-preference)', () => {
        const tl = gsap.timeline({ defaults: { ease: 'power3.out' } });

        tl.from('[data-hero="kicker"]', {
          opacity: 0,
          y: 8,
          duration: 0.28,
          clearProps: 'opacity,transform',
        })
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
    <div ref={pageRef}>
      <div className="flex flex-col overflow-hidden">
        <ContainerScroll
          titleComponent={
            <h2 className="text-3xl sm:text-4xl md:text-6xl font-bold tracking-[-0.03em] leading-[1.08] text-[#050315] mb-6">
              Every Part of Business.{' '}
              <span className="text-[#433bff]">One Place.</span>
            </h2>
          }
        >
          <HaloRingHero
            height="100%"
            cards={HALO_CARDS}
            sky="/images/halo-ring/sky.jpg"
            loadingLabel="Loading CRAFTLINE"
          />
        </ContainerScroll>
      </div>

      {/* Hero & Clean Odoo-style Applications Showcase */}
      <section
        id="showcase"
        className="relative overflow-hidden border-b border-cl-border scroll-mt-20"
      >
        <div className="relative z-10 max-w-6xl mx-auto px-4 sm:px-6 pt-12 pb-16 sm:pt-16 sm:pb-20 lg:py-20">
          <div className="text-center max-w-3xl mx-auto mb-12 lg:mb-14">
            <div className="flex justify-center mb-5">
              <TextLoop
                staticText="One platform to"
                rotatingTexts={[
                  'Run your business',
                  'Connect your teams',
                  'Manage every workflow',
                  'Simplify operations',
                  'Accelerate growth',
                ]}
                interval={2500}
                transition={{ duration: 0.75, ease: [0.22, 1, 0.36, 1] }}
                className="flex-nowrap justify-center whitespace-nowrap text-base sm:text-2xl md:text-2xl font-bold tracking-[-0.02em] text-[#050315]"
                staticTextClassName="mr-2 text-[#050315]"
                backgroundClassName="bg-gradient-to-r from-transparent via-[#89CFF0]/20 to-[#89CFF0]/35 rounded-r-md"
                rotatingTextClassName="bg-gradient-to-r from-[#0284c7] to-[#2f27ce] pr-1.5"
                cursorClassName="w-[2.5px] md:w-[3px] bg-[#0284c7]/80 h-[1.05em] ml-0.5 rounded-full"
              />
            </div>

            <h1
              data-hero="headline"
              className="text-3xl sm:text-4xl lg:text-[46px] font-bold tracking-[-0.03em] text-[#050315] leading-[1.08]"
            >
              Workspaces, permissions, and CRM built as one system
            </h1>

            <p
              data-hero="subhead"
              className="mt-4 text-sm sm:text-base text-[#050315]/70 leading-relaxed max-w-2xl mx-auto"
            >
              Isolate organizations and workspaces under five-role access control. Activate
              customer operations today and expand modularly as teams grow.
            </p>

            <div
              data-hero="actions"
              className="mt-7 flex flex-wrap items-center justify-center gap-3"
            >
              <Link
                href={ROUTES.REGISTER}
                className="h-10 px-5 inline-flex items-center justify-center text-sm font-medium bg-gradient-to-b from-[#2f27ce] to-[#433bff] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.28),0_8px_20px_-4px_rgba(67,59,255,0.42)] hover:brightness-105 active:scale-[0.97] rounded-[var(--cl-radius-md)] transition-[transform,filter,box-shadow] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)]"
              >
                Create workspace account
              </Link>
              <Link
                href={ROUTES.LOGIN}
                className="h-10 px-5 inline-flex items-center justify-center text-sm font-medium border border-[#2f27ce]/15 bg-white text-[#050315] hover:bg-[#dedcff]/40 active:scale-[0.97] rounded-[var(--cl-radius-md)] transition-[background-color,border-color,transform] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)]"
              >
                Sign in
              </Link>
            </div>
          </div>

          <div data-hero="showcase">
            <ApplicationsShowcase />
          </div>

          <dl
            data-hero="facts"
            className="mt-10 pt-8 border-t border-cl-border grid grid-cols-2 lg:grid-cols-4 gap-6 text-center"
          >
            {PLATFORM_FACTS.map((fact) => (
              <div key={fact.value}>
                <dt className="font-mono text-sm font-semibold text-[#050315] tabular-nums">
                  {fact.value}
                </dt>
                <dd className="text-xs text-[#050315]/65 mt-0.5">{fact.label}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      <ArchitectureStory />
      <PermissionsShowcase />
      <ModuleEcosystem />

      {/* Closing Architectural Callout */}
      <section aria-labelledby="closing-cta-heading" className="relative overflow-hidden">
        <div
          data-closing-cta
          className="relative z-10 max-w-6xl mx-auto px-4 sm:px-6 py-20 lg:py-24 flex flex-col lg:flex-row lg:items-center justify-between gap-8"
        >
          <div className="max-w-xl">
            <p className="font-mono text-xs font-medium text-[#433bff] mb-2.5">Get Started</p>
            <h2
              id="closing-cta-heading"
              className="text-2xl sm:text-3xl font-bold tracking-[-0.03em] text-[#050315] leading-[1.12]"
            >
              Start with CRM. Expand across your organization.
            </h2>
            <p className="mt-3 text-sm sm:text-base text-[#050315]/70 leading-relaxed">
              Create an account to provision your organization, configure your first workspace,
              and begin managing pipeline records immediately.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <Link
              href={ROUTES.REGISTER}
              className="h-10 px-5 inline-flex items-center justify-center text-sm font-medium bg-gradient-to-b from-[#2f27ce] to-[#433bff] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.28),0_8px_20px_-4px_rgba(67,59,255,0.42)] hover:brightness-105 active:scale-[0.97] rounded-[var(--cl-radius-md)] transition-[transform,filter,box-shadow] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)]"
            >
              Create an account
            </Link>
            <Link
              href={ROUTES.LOGIN}
              className="h-10 px-5 inline-flex items-center justify-center text-sm font-medium border border-[#2f27ce]/15 bg-white text-[#050315] hover:bg-[#dedcff]/40 active:scale-[0.97] rounded-[var(--cl-radius-md)] transition-[background-color,border-color,transform] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)]"
            >
              Sign in to workspace
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
