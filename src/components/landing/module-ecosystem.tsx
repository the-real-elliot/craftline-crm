'use client';

import { useMemo, useRef, useState } from 'react';
import {
  BarChart3,
  Blocks,
  Check,
  Database,
  Globe,
  Layout,
  Package,
  ReceiptText,
  Server,
  Users,
  Webhook,
} from 'lucide-react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { useGSAP } from '@gsap/react';
import { ContainerScroll } from '@/components/ui/container-scroll-animation';
import { MODULE_REGISTRY } from '@/lib/constants/modules';
import { DEFAULT_PIPELINE_STAGES } from '@/lib/types/crm';

gsap.registerPlugin(useGSAP, ScrollTrigger);

const ICON_MAP: Record<string, typeof Users> = {
  Users,
  Package,
  ReceiptText,
  Globe,
  Layout,
  BarChart3,
  Server,
  Database,
  Webhook,
};

type EcosystemFilter = 'all' | 'available' | 'coming_soon';

export function ModuleEcosystem() {
  const sectionRef = useRef<HTMLElement>(null);
  const [filter, setFilter] = useState<EcosystemFilter>('all');

  const crmModule = MODULE_REGISTRY.find((m) => m.id === 'crm');
  const availableCount = MODULE_REGISTRY.filter((m) => m.status === 'available').length;
  const plannedCount = MODULE_REGISTRY.length - availableCount;
  const filteredModules = useMemo(() => {
    if (filter === 'all') return MODULE_REGISTRY;
    return MODULE_REGISTRY.filter((m) => m.status === filter);
  }, [filter]);

  useGSAP(
    () => {
      if (!sectionRef.current) return;
      const mm = gsap.matchMedia();
      mm.add('(prefers-reduced-motion: no-preference)', () => {
        gsap.from('[data-mod-reveal]', {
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

  return (
    <section
      id="modules"
      ref={sectionRef}
      aria-labelledby="modules-heading"
      className="scroll-mt-24 border-b border-cl-border"
    >
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-16 lg:py-20">
        <ContainerScroll frameless compact>
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-start">
        {/* Left Featured CRM Spotlight */}
        <div
          data-mod-reveal
          className="lg:col-span-5 rounded-[var(--cl-radius-xl)] border border-cl-border bg-cl-surface p-6 shadow-cl-md flex flex-col gap-5"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <span className="h-10 w-10 rounded-[var(--cl-radius-md)] bg-cl-primary-solid text-white flex items-center justify-center shrink-0">
                <Users className="h-5 w-5" aria-hidden="true" />
              </span>
              <div>
                <h2
                  id="modules-heading"
                  className="text-lg font-semibold tracking-[-0.015em] text-cl-text-primary"
                >
                  CRM Ready Today
                </h2>
                <p className="text-xs text-cl-success font-medium">Available in every workspace</p>
              </div>
            </div>
            <span className="font-mono text-xs text-cl-text-secondary tabular-nums">
              {crmModule?.navItems?.length ?? 6} views
            </span>
          </div>

          <p className="text-sm text-cl-text-secondary leading-relaxed">
            {crmModule?.description ??
              'Customer relationship management, contacts, deals, and pipeline tracking.'}
          </p>

          <div>
            <p className="text-xs font-medium text-cl-text-secondary mb-2.5">
              Default CRM workspace navigation
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {(crmModule?.navItems ?? []).map((item) => (
                <div
                  key={item.href}
                  className="px-3 py-2 rounded-[var(--cl-radius-md)] border border-cl-border bg-cl-bg/60 text-xs font-medium text-cl-text-primary"
                >
                  {item.label}
                </div>
              ))}
            </div>
          </div>

          <div className="pt-4 border-t border-cl-border">
            <p className="text-xs font-medium text-cl-text-secondary mb-2.5">
              Validated seven-stage pipeline sequence
            </p>
            <div className="flex flex-wrap gap-1.5">
              {DEFAULT_PIPELINE_STAGES.map((stage) => (
                <span
                  key={stage.id}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[var(--cl-radius-sm)] border border-cl-border bg-cl-bg/40 text-xs text-cl-text-primary tabular-nums"
                >
                  <span className="font-mono text-[10px] text-cl-text-secondary">
                    {stage.order}
                  </span>
                  {stage.label}
                </span>
              ))}
            </div>
          </div>
        </div>

        {/* Right Filterable Eight-Module Registry */}
        <div
          data-mod-reveal
          className="lg:col-span-7 rounded-[var(--cl-radius-xl)] border border-cl-border bg-cl-surface p-6 shadow-cl-sm"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-cl-border">
            <div>
              <h3 className="text-base font-semibold tracking-[-0.01em] text-cl-text-primary">
                Eight-Module Ecosystem Registry
              </h3>
              <p className="text-xs text-cl-text-secondary mt-0.5">
                Designed for phased activation inside a shared organization shell
              </p>
            </div>

            <div
              role="group"
              aria-label="Filter ecosystem modules"
              className="inline-flex items-center rounded-[var(--cl-radius-md)] border border-cl-border bg-cl-bg/75 p-0.5 self-start shrink-0"
            >
              {(
                plannedCount > 0
                  ? ([
                      { id: 'all', label: `All (${MODULE_REGISTRY.length})` },
                      { id: 'available', label: `Available (${availableCount})` },
                      { id: 'coming_soon', label: `Planned (${plannedCount})` },
                    ] as const)
                  : ([
                      { id: 'all', label: `All (${MODULE_REGISTRY.length})` },
                      { id: 'available', label: `Available (${availableCount})` },
                    ] as const)
              ).map((seg) => (
                <button
                  key={seg.id}
                  type="button"
                  onClick={() => setFilter(seg.id)}
                  className={`h-7 px-2.5 rounded-[var(--cl-radius-sm)] text-xs font-medium whitespace-nowrap shrink-0 transition-[background-color,color,box-shadow] duration-150 cursor-pointer ${
                    filter === seg.id
                      ? 'bg-cl-surface text-cl-text-primary shadow-cl-sm'
                      : 'text-cl-text-secondary hover:text-cl-text-primary'
                  }`}
                >
                  {seg.label}
                </button>
              ))}
            </div>
          </div>

          <ul className="divide-y divide-cl-border mt-1">
            {filteredModules.map((mod) => {
              const Icon = ICON_MAP[mod.icon] ?? Blocks;
              const available = mod.status === 'available';
              return (
                <li
                  key={mod.id}
                  className="py-3.5 flex items-start sm:items-center justify-between gap-4"
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <span
                      className={`h-8 w-8 rounded-[var(--cl-radius-md)] flex items-center justify-center shrink-0 mt-0.5 sm:mt-0 ${
                        available
                          ? 'bg-cl-primary-10 text-cl-primary-deep'
                          : 'bg-cl-bg text-cl-text-secondary border border-cl-border/70'
                      }`}
                    >
                      <Icon className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                    </span>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-medium text-cl-text-primary">
                          {mod.name}
                        </span>
                        <span className="font-mono text-[11px] text-cl-text-secondary">
                          {mod.category}
                        </span>
                      </div>
                      <p className="text-xs text-cl-text-secondary mt-0.5 leading-relaxed">
                        {mod.description}
                      </p>
                    </div>
                  </div>

                  {available ? (
                    <span className="inline-flex items-center gap-1 text-xs font-medium text-cl-success shrink-0">
                      <Check className="h-3.5 w-3.5" aria-hidden="true" />
                      Available
                    </span>
                  ) : (
                    <span className="text-xs text-cl-text-secondary shrink-0">Coming soon</span>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
          </div>
        </ContainerScroll>
      </div>
    </section>
  );
}
