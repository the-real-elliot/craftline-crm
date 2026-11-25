'use client';

import { useRef } from 'react';
import { Blocks, CheckCircle2, Layers, Users } from 'lucide-react';
import gsap from 'gsap';
import { useGSAP } from '@gsap/react';

gsap.registerPlugin(useGSAP);

const PREVIEW_STAGES = [
  { stage: 'Qualified', deal: 'Northwind Logistics', value: '$18,500' },
  { stage: 'Proposal', deal: 'Beacon Health Systems', value: '$32,000' },
  { stage: 'Negotiation', deal: 'Harbor Retail Group', value: '$24,800' },
];

/**
 * Code-rendered preview of Craftline's Workspace Shell & CRM Pipeline
 * using the platform's actual design tokens and tabular numerals.
 */
export function ProductPreview() {
  const frameRef = useRef<HTMLDivElement>(null);

  useGSAP(
    () => {
      if (!frameRef.current) return;
      const mm = gsap.matchMedia();
      mm.add('(prefers-reduced-motion: no-preference)', () => {
        gsap.fromTo(
          frameRef.current,
          { opacity: 0, y: 12 },
          { opacity: 1, y: 0, duration: 0.35, ease: 'power2.out', clearProps: 'transform' }
        );
      });
      return () => mm.revert();
    },
    { scope: frameRef }
  );

  return (
    <div
      ref={frameRef}
      aria-label="Craftline workspace preview"
      className="rounded-[var(--cl-radius-xl)] border border-cl-border bg-cl-surface shadow-cl-lg overflow-hidden"
    >
      {/* Window chrome */}
      <div className="h-9 px-3.5 border-b border-cl-border bg-cl-bg/60 flex items-center justify-between">
        <div className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-cl-border" />
          <span className="h-2.5 w-2.5 rounded-full bg-cl-border" />
          <span className="h-2.5 w-2.5 rounded-full bg-cl-border" />
        </div>
        <span className="hidden sm:inline font-mono text-[11px] text-cl-text-secondary truncate">
          acme-operations / main-workspace
        </span>
        <span className="text-[11px] font-medium text-cl-success flex items-center gap-1 shrink-0">
          <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
          CRM active
        </span>
      </div>

      {/* App body */}
      <div className="grid grid-cols-12 min-h-[280px]">
        {/* Mini sidebar */}
        <div className="hidden sm:flex sm:col-span-4 border-r border-cl-border p-3 bg-cl-bg/30 flex-col justify-between">
          <div className="flex flex-col gap-1">
            <div className="flex items-center gap-2 px-2 py-1.5 rounded-[var(--cl-radius-sm)] bg-cl-primary-10 text-cl-primary-deep text-xs font-medium">
              <Layers className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>Workspace</span>
            </div>
            <div className="flex items-center gap-2 px-2 py-1.5 text-xs text-cl-text-secondary">
              <Blocks className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>Modules</span>
            </div>
            <div className="mt-2 pt-2 border-t border-cl-border">
              <span className="px-2 text-[11px] font-medium text-cl-text-secondary">
                Active modules
              </span>
              <div className="mt-1 flex items-center gap-2 px-2 py-1 text-xs font-medium text-cl-text-primary">
                <Users className="h-3.5 w-3.5 text-cl-primary-deep shrink-0" aria-hidden="true" />
                <span>CRM</span>
              </div>
              <div className="pl-6 flex flex-col gap-0.5 mt-0.5 text-[11px] text-cl-text-secondary">
                <span className="text-cl-primary-deep font-medium">Pipeline</span>
                <span>Contacts</span>
                <span>Leads</span>
                <span>Tasks</span>
              </div>
            </div>
          </div>

          <div className="pt-2 border-t border-cl-border flex items-center justify-between text-[11px] text-cl-text-secondary">
            <span>Role</span>
            <span className="font-mono text-cl-text-primary">owner</span>
          </div>
        </div>

        {/* Pipeline preview */}
        <div className="col-span-12 sm:col-span-8 p-4 flex flex-col justify-between gap-3">
          <div className="flex items-baseline justify-between">
            <div>
              <p className="text-xs font-semibold text-cl-text-primary">Sales Pipeline</p>
              <p className="text-[11px] text-cl-text-secondary">Open opportunities</p>
            </div>
            <span className="font-mono text-sm font-semibold text-cl-primary-deep tabular-nums">
              $75,300
            </span>
          </div>

          <div className="flex flex-col gap-2">
            {PREVIEW_STAGES.map((row) => (
              <div
                key={row.deal}
                className="p-2.5 rounded-[var(--cl-radius-md)] border border-cl-border bg-cl-bg/40 flex items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <p className="text-xs font-medium text-cl-text-primary truncate">{row.deal}</p>
                  <p className="text-[11px] text-cl-text-secondary">{row.stage}</p>
                </div>
                <span className="font-mono text-xs font-medium text-cl-text-primary tabular-nums shrink-0">
                  {row.value}
                </span>
              </div>
            ))}
          </div>

          <div className="pt-2 border-t border-cl-border flex items-center justify-between text-[11px] text-cl-text-secondary">
            <span>Tenant isolation</span>
            <span className="font-mono text-cl-text-primary">workspace_crm</span>
          </div>
        </div>
      </div>
    </div>
  );
}
