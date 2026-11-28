'use client';

import { useRef, useState } from 'react';
import { Blocks, Building2, Layers, ShieldCheck } from 'lucide-react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { useGSAP } from '@gsap/react';
import { ContainerScroll } from '@/components/ui/container-scroll-animation';

gsap.registerPlugin(useGSAP, ScrollTrigger);

interface ArchitectureStep {
  number: string;
  id: 'org' | 'workspace' | 'modules' | 'security';
  title: string;
  summary: string;
  scopePath: string;
  detail: string;
  icon: typeof Building2;
}

const ARCHITECTURE_STEPS: ArchitectureStep[] = [
  {
    number: '01',
    id: 'org',
    title: 'One organization, isolated tenants',
    summary:
      'Model each company as a top-level organization with deterministic tenant boundaries across workspaces and records.',
    scopePath: 'organizations/{organizationId}',
    detail: 'Organization ownership, billing entity metadata, and cross-workspace member directory',
    icon: Building2,
  },
  {
    number: '02',
    id: 'workspace',
    title: 'Focused workspaces per unit',
    summary:
      'Separate regional teams or business departments into dedicated workspaces without duplicating user accounts.',
    scopePath: 'workspaces/{workspaceId}',
    detail: 'Instant workspace switching inside PlatformShell with independent settings and team rosters',
    icon: Layers,
  },
  {
    number: '03',
    id: 'modules',
    title: 'Modular activation per workspace',
    summary:
      'Enable only the operational modules a workspace uses today and add new platform domains without migrations.',
    scopePath: 'workspaceModules/{workspaceId}_{moduleId}',
    detail: 'Route-level module guards and dynamic sidebar navigation driven by active module flags',
    icon: Blocks,
  },
  {
    number: '04',
    id: 'security',
    title: 'Database-enforced access control',
    summary:
      'Every membership carries an explicit role verified against Cloud Firestore security rules on read and write.',
    scopePath: 'workspaceMembers/{workspaceId}_{userId}',
    detail: 'Five-role permission hierarchy from Owner and Admin down to read-only Viewer',
    icon: ShieldCheck,
  },
];

export function ArchitectureStory() {
  const sectionRef = useRef<HTMLElement>(null);
  const diagramCardRef = useRef<HTMLDivElement>(null);
  const [activeId, setActiveId] = useState<ArchitectureStep['id']>('org');

  const activeStep =
    ARCHITECTURE_STEPS.find((s) => s.id === activeId) ?? ARCHITECTURE_STEPS[0];

  useGSAP(
    () => {
      if (!sectionRef.current) return;
      const mm = gsap.matchMedia();

      mm.add('(prefers-reduced-motion: no-preference)', () => {
        // Subtle architectural pulse traveling along the hierarchy connector
        const pulseTween = gsap.to('[data-arch-pulse]', {
          strokeDashoffset: -36,
          duration: 2.2,
          ease: 'none',
          repeat: -1,
          paused: true,
        });

        ScrollTrigger.create({
          trigger: sectionRef.current,
          start: 'top 85%',
          end: 'bottom 15%',
          onEnter: () => pulseTween.play(),
          onEnterBack: () => pulseTween.play(),
          onLeave: () => pulseTween.pause(),
          onLeaveBack: () => pulseTween.pause(),
        });

        gsap.from('[data-arch-panel]', {
          opacity: 0,
          y: 16,
          duration: 0.45,
          stagger: 0.08,
          ease: 'power3.out',
          clearProps: 'opacity,transform',
          scrollTrigger: {
            trigger: sectionRef.current,
            start: 'top 82%',
            once: true,
          },
        });
      });

      return () => mm.revert();
    },
    { scope: sectionRef }
  );

  useGSAP(
    () => {
      if (!diagramCardRef.current) return;
      const mm = gsap.matchMedia();
      mm.add('(prefers-reduced-motion: no-preference)', () => {
        gsap.from('[data-arch-readout]', {
          opacity: 0,
          y: 4,
          duration: 0.2,
          ease: 'power2.out',
          clearProps: 'opacity,transform',
        });
      });
      return () => mm.revert();
    },
    { dependencies: [activeId], scope: diagramCardRef }
  );

  return (
    <section
      id="architecture"
      ref={sectionRef}
      aria-labelledby="architecture-heading"
      className="scroll-mt-24 border-b border-cl-border"
    >
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-20 lg:py-24 grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-start">
        {/* Left editorial sequence */}
        <div className="lg:col-span-5" data-arch-panel>
          <p className="font-mono text-xs font-medium text-[#433bff] mb-2.5">Platform Architecture</p>
          <h2
            id="architecture-heading"
            className="text-2xl sm:text-3xl font-semibold tracking-[-0.025em] text-cl-text-primary leading-[1.15]"
          >
            Built around clear tenant boundaries
          </h2>
          <p className="mt-3 text-sm sm:text-base text-cl-text-secondary leading-relaxed">
            Organize teams, scope active software modules, and verify every database read against
            explicit workspace membership.
          </p>

          <div className="mt-8 flex flex-col gap-2" role="tablist" aria-label="Architecture layers">
            {ARCHITECTURE_STEPS.map((step) => {
              const Icon = step.icon;
              const selected = step.id === activeId;
              return (
                <button
                  key={step.id}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => setActiveId(step.id)}
                  className={`group w-full text-left p-4 rounded-[var(--cl-radius-lg)] border transition-[border-color,background-color,box-shadow] duration-150 cursor-pointer ${
                    selected
                      ? 'border-cl-primary/55 bg-cl-surface shadow-cl-sm'
                      : 'border-cl-border/70 bg-transparent hover:bg-cl-surface/65 hover:border-cl-border'
                  }`}
                >
                  <div className="flex items-start gap-3">
                    <span
                      className={`font-mono text-xs pt-0.5 tabular-nums ${
                        selected ? 'text-cl-primary-deep font-semibold' : 'text-cl-text-secondary'
                      }`}
                    >
                      {step.number}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-semibold text-cl-text-primary">
                          {step.title}
                        </span>
                        <Icon
                          className={`h-4 w-4 shrink-0 ${
                            selected ? 'text-cl-primary-deep' : 'text-cl-text-secondary'
                          }`}
                          strokeWidth={1.75}
                          aria-hidden="true"
                        />
                      </div>
                      <p className="mt-1 text-xs sm:text-sm text-cl-text-secondary leading-relaxed">
                        {step.summary}
                      </p>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Right structural hierarchy diagram */}
        <div className="lg:col-span-7 lg:sticky lg:top-24 cl-liger-showcase-parent" data-arch-panel>
          <ContainerScroll frameless compact>
            <div ref={diagramCardRef} className="cl-liger-showcase-card">
            {/* Layered 3D #008CFF Glass Circles */}
            <div className="cl-liger-logo pointer-events-none z-20" aria-hidden="true">
              <span className="cl-liger-showcase-circle cl-liger-circle1" />
              <span className="cl-liger-showcase-circle cl-liger-circle2" />
              <span className="cl-liger-showcase-circle cl-liger-circle3" />
              <span className="cl-liger-showcase-circle cl-liger-circle4" />
            </div>

            <div className="cl-liger-showcase-glass p-5 sm:p-7">
              <div className="flex items-center justify-between pb-4 border-b border-sky-200/70 gap-3">
                <div>
                  <p className="text-sm font-semibold text-cl-text-primary">
                    Tenant Isolation Hierarchy
                  </p>
                  <p className="text-xs text-cl-text-secondary mt-0.5">
                    Select any layer on the left to inspect its data boundary
                  </p>
                </div>
                <span className="font-mono text-xs text-[#008cff] px-2.5 py-1 rounded-md bg-[#008cff]/12 shrink-0">
                  Layer {activeStep.number}
                </span>
              </div>

            {/* Interactive Layer Diagram */}
            <div className="py-6 flex flex-col items-center">
              {/* Node 1: Organization */}
              <button
                type="button"
                onClick={() => setActiveId('org')}
                className={`w-full max-w-md p-3.5 rounded-[var(--cl-radius-lg)] border text-left flex items-center justify-between gap-3 transition-[border-color,background-color] duration-150 cursor-pointer ${
                  activeId === 'org'
                    ? 'border-cl-primary-deep bg-cl-primary-10/35'
                    : 'border-cl-border bg-cl-bg/50 hover:border-cl-primary/40'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className="h-8 w-8 rounded-[var(--cl-radius-md)] bg-cl-surface border border-cl-border flex items-center justify-center shrink-0">
                    <Building2 className="h-4 w-4 text-cl-primary-deep" aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-cl-text-primary">
                      Organization Tenant
                    </p>
                    <p className="text-[11px] font-mono text-cl-text-secondary truncate">
                      acme-operations
                    </p>
                  </div>
                </div>
                <span className="text-[11px] font-mono text-cl-text-secondary shrink-0">
                  Root scope
                </span>
              </button>

              {/* Hairline Connector with animated signal */}
              <svg
                viewBox="0 0 120 34"
                className="w-28 h-8 text-cl-border"
                fill="none"
                aria-hidden="true"
              >
                <path
                  d="M60 0 V14 M60 14 H20 V34 M60 14 H100 V34"
                  stroke="currentColor"
                  strokeWidth="1.25"
                />
                <path
                  data-arch-pulse
                  d="M60 0 V14 M60 14 H20 V34 M60 14 H100 V34"
                  stroke="var(--cl-primary-deep)"
                  strokeWidth="1.5"
                  strokeDasharray="6 12"
                  strokeDashoffset="0"
                />
              </svg>

              {/* Node 2: Workspaces pair */}
              <div className="w-full grid grid-cols-1 sm:grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setActiveId('workspace')}
                  className={`p-3.5 rounded-[var(--cl-radius-lg)] border text-left transition-[border-color,background-color] duration-150 cursor-pointer ${
                    activeId === 'workspace'
                      ? 'border-cl-primary-deep bg-cl-primary-10/35'
                      : 'border-cl-border bg-cl-bg/50 hover:border-cl-primary/40'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-cl-text-primary">Main Workspace</span>
                    <span className="h-2 w-2 rounded-full bg-cl-success" aria-hidden="true" />
                  </div>
                  <p className="mt-1 text-[11px] text-cl-text-secondary">
                    14 members · Core operations
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveId('workspace')}
                  className={`p-3.5 rounded-[var(--cl-radius-lg)] border text-left transition-[border-color,background-color] duration-150 cursor-pointer ${
                    activeId === 'workspace'
                      ? 'border-cl-primary-deep bg-cl-primary-10/35'
                      : 'border-cl-border bg-cl-bg/50 hover:border-cl-primary/40'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-cl-text-primary">EMEA Field</span>
                    <span className="h-2 w-2 rounded-full bg-cl-primary-deep" aria-hidden="true" />
                  </div>
                  <p className="mt-1 text-[11px] text-cl-text-secondary">
                    8 members · Regional sales
                  </p>
                </button>
              </div>

              {/* Single vertical connector */}
              <svg
                viewBox="0 0 24 26"
                className="w-6 h-6 text-cl-border"
                fill="none"
                aria-hidden="true"
              >
                <path d="M12 0 V26" stroke="currentColor" strokeWidth="1.25" />
                <path
                  data-arch-pulse
                  d="M12 0 V26"
                  stroke="var(--cl-primary-deep)"
                  strokeWidth="1.5"
                  strokeDasharray="6 12"
                  strokeDashoffset="0"
                />
              </svg>

              {/* Node 3 & 4: Modules + Database Security */}
              <div className="w-full grid grid-cols-1 sm:grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setActiveId('modules')}
                  className={`p-3.5 rounded-[var(--cl-radius-lg)] border text-left transition-[border-color,background-color] duration-150 cursor-pointer ${
                    activeId === 'modules'
                      ? 'border-cl-primary-deep bg-cl-primary-10/35'
                      : 'border-cl-border bg-cl-bg/50 hover:border-cl-primary/40'
                  }`}
                >
                  <p className="text-xs font-semibold text-cl-text-primary flex items-center gap-1.5">
                    <Blocks className="h-3.5 w-3.5 text-cl-primary-deep" aria-hidden="true" />
                    Active Module Scope
                  </p>
                  <p className="mt-1 text-[11px] text-cl-text-secondary">
                    CRM enabled · 7 future modules gated
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveId('security')}
                  className={`p-3.5 rounded-[var(--cl-radius-lg)] border text-left transition-[border-color,background-color] duration-150 cursor-pointer ${
                    activeId === 'security'
                      ? 'border-cl-primary-deep bg-cl-primary-10/35'
                      : 'border-cl-border bg-cl-bg/50 hover:border-cl-primary/40'
                  }`}
                >
                  <p className="text-xs font-semibold text-cl-text-primary flex items-center gap-1.5">
                    <ShieldCheck className="h-3.5 w-3.5 text-cl-primary-deep" aria-hidden="true" />
                    Firestore RBAC Rules
                  </p>
                  <p className="mt-1 text-[11px] text-cl-text-secondary">
                    Role-checked document queries
                  </p>
                </button>
              </div>
            </div>

            {/* Active layer technical readout */}
            <div
              data-arch-readout
              className="rounded-[var(--cl-radius-lg)] border border-cl-border bg-cl-bg/75 p-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold text-cl-text-primary">
                  {activeStep.title}
                </span>
                <code className="font-mono text-[11px] text-cl-primary-deep">
                  {activeStep.scopePath}
                </code>
              </div>
              <p className="mt-1.5 text-xs text-cl-text-secondary leading-relaxed">
                {activeStep.detail}
              </p>
            </div>
            </div>
          </div>
          </ContainerScroll>
        </div>
      </div>
    </section>
  );
}
