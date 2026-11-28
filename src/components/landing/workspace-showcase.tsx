'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Blocks,
  Briefcase,
  Building2,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Layers,
  RotateCcw,
  ShieldCheck,
  Users,
} from 'lucide-react';
import gsap from 'gsap';
import { useGSAP } from '@gsap/react';
import { MODULE_REGISTRY } from '@/lib/constants/modules';
import type { DealStage } from '@/lib/types/crm';

gsap.registerPlugin(useGSAP);

type ShowcaseTab = 'pipeline' | 'contacts' | 'modules';

interface PreviewDeal {
  id: string;
  deal: string;
  contact: string;
  stage: DealStage;
  value: number;
}

interface PreviewContact {
  id: string;
  name: string;
  role: string;
  company: string;
  email: string;
  status: 'Active' | 'Qualified';
  lastNote: string;
  dealValue: string;
}

interface PreviewWorkspace {
  id: string;
  org: string;
  name: string;
  slug: string;
  role: 'Owner' | 'Administrator';
  membersCount: number;
  initialDeals: PreviewDeal[];
  contacts: PreviewContact[];
}

const ORDERED_STAGES: { id: DealStage; label: string }[] = [
  { id: 'qualified', label: 'Qualified' },
  { id: 'proposal', label: 'Proposal' },
  { id: 'negotiation', label: 'Negotiation' },
  { id: 'won', label: 'Won' },
];

const WORKSPACES: PreviewWorkspace[] = [
  {
    id: 'main',
    org: 'Acme Operations',
    name: 'Main Workspace',
    slug: 'org/acme/main-workspace',
    role: 'Owner',
    membersCount: 14,
    initialDeals: [
      { id: 'd1', deal: 'Northwind Logistics', contact: 'Hannah Lindholm', stage: 'qualified', value: 24500 },
      { id: 'd2', deal: 'Beacon Health Systems', contact: 'David Park', stage: 'proposal', value: 42000 },
      { id: 'd3', deal: 'Harbor Retail Group', contact: 'Claire Moreau', stage: 'negotiation', value: 31900 },
      { id: 'd4', deal: 'Kestrel Freight', contact: 'Tomás Herrera', stage: 'won', value: 20000 },
    ],
    contacts: [
      {
        id: 'c1',
        name: 'Hannah Lindholm',
        role: 'VP of Operations',
        company: 'Northwind Logistics',
        email: 'hannah@northwind.example',
        status: 'Active',
        lastNote: 'Reviewed workspace role mapping for 18 regional dispatchers',
        dealValue: '$24,500',
      },
      {
        id: 'c2',
        name: 'David Park',
        role: 'IT Director',
        company: 'Beacon Health Systems',
        email: 'dpark@beaconhealth.example',
        status: 'Qualified',
        lastNote: 'Confirmed tenant separation requirements and CRM onboarding timeline',
        dealValue: '$42,000',
      },
      {
        id: 'c3',
        name: 'Claire Moreau',
        role: 'Commercial Lead',
        company: 'Harbor Retail Group',
        email: 'cmoreau@harborretail.example',
        status: 'Active',
        lastNote: 'Requested viewer permissions for executive pipeline reporting',
        dealValue: '$31,900',
      },
    ],
  },
  {
    id: 'emea',
    org: 'Acme Operations',
    name: 'EMEA Field Sales',
    slug: 'org/acme/emea-field',
    role: 'Administrator',
    membersCount: 8,
    initialDeals: [
      { id: 'e1', deal: 'Bergmann Industrial', contact: 'Lukas Weber', stage: 'qualified', value: 19400 },
      { id: 'e2', deal: 'Nordic Timber Co.', contact: 'Astrid Holm', stage: 'proposal', value: 27800 },
      { id: 'e3', deal: 'Vanguard Marine', contact: 'Mateo Ruiz', stage: 'negotiation', value: 17000 },
    ],
    contacts: [
      {
        id: 'ec1',
        name: 'Lukas Weber',
        role: 'Procurement Head',
        company: 'Bergmann Industrial',
        email: 'l.weber@bergmann.example',
        status: 'Active',
        lastNote: 'Scheduled technical walkthrough for multi-workspace team setup',
        dealValue: '$19,400',
      },
      {
        id: 'ec2',
        name: 'Astrid Holm',
        role: 'Managing Partner',
        company: 'Nordic Timber Co.',
        email: 'astrid@nordictimber.example',
        status: 'Qualified',
        lastNote: 'Approved Q2 rollout scope with CRM module enabled first',
        dealValue: '$27,800',
      },
    ],
  },
];

function nextStage(current: DealStage): DealStage {
  if (current === 'qualified') return 'proposal';
  if (current === 'proposal') return 'negotiation';
  if (current === 'negotiation') return 'won';
  return 'qualified';
}

function stageLabel(stage: DealStage): string {
  return ORDERED_STAGES.find((s) => s.id === stage)?.label ?? stage;
}

/**
 * Interactive Craftline workspace preview allowing visitors to switch sample
 * workspaces, inspect CRM deals, contacts, and modular activation before signing in.
 */
export function WorkspaceShowcase() {
  const frameRef = useRef<HTMLDivElement>(null);
  const viewBodyRef = useRef<HTMLDivElement>(null);
  const totalValueRef = useRef<HTMLSpanElement>(null);
  const displayedTotalRef = useRef<number>(118400);

  const [wsId, setWsId] = useState<'main' | 'emea'>('main');
  const [wsMenuOpen, setWsMenuOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<ShowcaseTab>('pipeline');
  const [dealsByWs, setDealsByWs] = useState<Record<'main' | 'emea', PreviewDeal[]>>({
    main: WORKSPACES[0].initialDeals,
    emea: WORKSPACES[1].initialDeals,
  });
  const [selectedContactId, setSelectedContactId] = useState<string>('c1');
  const [previewCrmEnabled, setPreviewCrmEnabled] = useState(true);
  const [modified, setModified] = useState(false);

  const currentWs = useMemo(
    () => WORKSPACES.find((w) => w.id === wsId) ?? WORKSPACES[0],
    [wsId]
  );
  const currentDeals = dealsByWs[wsId];

  const totalPipelineValue = useMemo(
    () => currentDeals.reduce((sum, item) => sum + item.value, 0),
    [currentDeals]
  );

  const activeContact = useMemo(
    () =>
      currentWs.contacts.find((c) => c.id === selectedContactId) ?? currentWs.contacts[0],
    [currentWs.contacts, selectedContactId]
  );

  // Smoothly animate numeric pipeline total on workspace switch
  useGSAP(
    () => {
      const el = totalValueRef.current;
      if (!el) return;
      const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (reduced) {
        displayedTotalRef.current = totalPipelineValue;
        el.textContent = `$${totalPipelineValue.toLocaleString('en-US')}`;
        return;
      }

      const counter = { val: displayedTotalRef.current };
      gsap.to(counter, {
        val: totalPipelineValue,
        duration: 0.45,
        ease: 'power2.out',
        onUpdate: () => {
          displayedTotalRef.current = Math.round(counter.val);
          if (totalValueRef.current) {
            totalValueRef.current.textContent = `$${displayedTotalRef.current.toLocaleString('en-US')}`;
          }
        },
      });
    },
    { dependencies: [totalPipelineValue, activeTab], scope: frameRef }
  );

  // Subtle composite transition when switching inner showcase views
  useGSAP(
    () => {
      if (!viewBodyRef.current) return;
      const mm = gsap.matchMedia();
      mm.add('(prefers-reduced-motion: no-preference)', () => {
        gsap.from(viewBodyRef.current, {
          opacity: 0,
          y: 6,
          duration: 0.22,
          ease: 'power3.out',
          clearProps: 'opacity,transform',
        });
      });
      return () => mm.revert();
    },
    { dependencies: [activeTab, wsId], scope: frameRef }
  );

  // Close workspace dropdown when clicking outside
  useEffect(() => {
    if (!wsMenuOpen) return;
    function handleOutside(e: MouseEvent) {
      if (frameRef.current && !frameRef.current.contains(e.target as Node)) {
        setWsMenuOpen(false);
      }
    }
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [wsMenuOpen]);

  function handleAdvanceDeal(dealId: string) {
    setModified(true);
    setDealsByWs((prev) => ({
      ...prev,
      [wsId]: prev[wsId].map((d) =>
        d.id === dealId ? { ...d, stage: nextStage(d.stage) } : d
      ),
    }));
  }

  function handleSwitchWorkspace(nextId: 'main' | 'emea') {
    setWsId(nextId);
    setWsMenuOpen(false);
    const nextWs = WORKSPACES.find((w) => w.id === nextId) ?? WORKSPACES[0];
    setSelectedContactId(nextWs.contacts[0].id);
  }

  function handleResetDemo() {
    setDealsByWs({
      main: WORKSPACES[0].initialDeals,
      emea: WORKSPACES[1].initialDeals,
    });
    setPreviewCrmEnabled(true);
    setActiveTab('pipeline');
    setModified(false);
  }

  const stageTotals = ORDERED_STAGES.map((s) => {
    const matching = currentDeals.filter((d) => d.stage === s.id);
    const sum = matching.reduce((acc, d) => acc + d.value, 0);
    const pct = totalPipelineValue > 0 ? (sum / totalPipelineValue) * 100 : 0;
    return { ...s, count: matching.length, value: sum, pct };
  });

  const stageColorMap: Record<DealStage, string> = {
    new: 'bg-cl-border',
    contacted: 'bg-cl-text-secondary/50',
    qualified: 'bg-cl-primary/75',
    proposal: 'bg-cl-primary',
    negotiation: 'bg-cl-primary-deep',
    won: 'bg-cl-success',
    lost: 'bg-cl-error',
  };

  return (
    <div
      ref={frameRef}
      aria-label="Interactive Craftline workspace preview"
      className="cl-liger-showcase-parent"
    >
      <div className="cl-liger-showcase-card">
        {/* Layered 3D Light-Blue Glass Circles */}
        <div className="cl-liger-logo pointer-events-none z-20" aria-hidden="true">
          <span className="cl-liger-showcase-circle cl-liger-circle1" />
          <span className="cl-liger-showcase-circle cl-liger-circle2" />
          <span className="cl-liger-showcase-circle cl-liger-circle3" />
          <span className="cl-liger-showcase-circle cl-liger-circle4" />
        </div>

        <div className="cl-liger-showcase-glass">
          {/* Window chrome — architectural Craftline header with real workspace switcher */}
          <div className="min-h-[42px] px-3 sm:px-4 py-1.5 border-b border-sky-200/70 bg-sky-50/70 flex items-center justify-between gap-2">
        <div className="relative flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={() => setWsMenuOpen((o) => !o)}
            aria-expanded={wsMenuOpen}
            aria-haspopup="listbox"
            className="inline-flex items-center gap-1.5 h-7 px-2.5 rounded-[var(--cl-radius-md)] border border-cl-border bg-cl-surface text-xs font-medium text-cl-text-primary hover:border-cl-primary/50 active:scale-[0.98] transition-[border-color,transform] duration-150 cursor-pointer truncate"
          >
            <Building2 className="h-3.5 w-3.5 text-cl-primary-deep shrink-0" aria-hidden="true" />
            <span className="truncate">{currentWs.name}</span>
            <ChevronDown
              className={`h-3 w-3 text-cl-text-secondary shrink-0 transition-transform duration-150 ${
                wsMenuOpen ? 'rotate-180' : ''
              }`}
              aria-hidden="true"
            />
          </button>

          {wsMenuOpen && (
            <div
              role="listbox"
              aria-label="Switch preview workspace"
              className="absolute left-0 top-full mt-1.5 z-30 w-56 rounded-[var(--cl-radius-lg)] border border-cl-border cl-material-elevated shadow-cl-lg p-1"
            >
              {WORKSPACES.map((ws) => {
                const selected = ws.id === wsId;
                return (
                  <button
                    key={ws.id}
                    type="button"
                    role="option"
                    aria-selected={selected}
                    onClick={() => handleSwitchWorkspace(ws.id as 'main' | 'emea')}
                    className={`w-full px-2.5 py-2 rounded-[var(--cl-radius-sm)] text-left flex items-center justify-between gap-2 text-xs cursor-pointer transition-colors ${
                      selected
                        ? 'bg-cl-primary-10 text-cl-primary-deep font-medium'
                        : 'text-cl-text-primary hover:bg-cl-primary-10/50'
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="truncate">{ws.name}</p>
                      <p className="text-[11px] text-cl-text-secondary truncate">
                        {ws.membersCount} members · {ws.role}
                      </p>
                    </div>
                    {selected && <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />}
                  </button>
                );
              })}
            </div>
          )}

          <span className="hidden md:inline font-mono text-[11px] text-cl-text-secondary truncate">
            {currentWs.slug}
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {modified && (
            <button
              type="button"
              onClick={handleResetDemo}
              className="inline-flex items-center gap-1 text-[11px] font-medium text-cl-text-secondary hover:text-cl-text-primary cursor-pointer"
              title="Reset preview data"
            >
              <RotateCcw className="h-3 w-3" aria-hidden="true" />
              <span className="hidden sm:inline">Reset</span>
            </button>
          )}
          <span
            className={`text-[11px] font-medium inline-flex items-center gap-1 ${
              previewCrmEnabled ? 'text-cl-success' : 'text-cl-text-secondary'
            }`}
          >
            <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
            {previewCrmEnabled ? 'CRM active' : 'CRM paused'}
          </span>
        </div>
      </div>

      {/* Mobile View Segmented Strip (keeps showcase interactive on 390px) */}
      <div className="flex sm:hidden items-center justify-between gap-1 px-3 py-2 border-b border-cl-border bg-cl-bg/40">
        {(
          [
            { id: 'pipeline', label: 'Pipeline' },
            { id: 'contacts', label: 'Contacts' },
            { id: 'modules', label: 'Modules' },
          ] as const
        ).map((tab) => {
          const disabled = !previewCrmEnabled && tab.id !== 'modules';
          return (
            <button
              key={tab.id}
              type="button"
              disabled={disabled}
              onClick={() => setActiveTab(tab.id)}
              className={`flex-1 h-8 rounded-[var(--cl-radius-sm)] text-xs font-medium transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                activeTab === tab.id
                  ? 'bg-cl-surface text-cl-primary-deep border border-cl-border shadow-cl-sm'
                  : 'text-cl-text-secondary hover:text-cl-text-primary'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* App Shell Body */}
      <div className="grid grid-cols-12 min-h-[340px]">
        {/* Interactive Mini Sidebar */}
        <aside className="hidden sm:flex sm:col-span-4 border-r border-cl-border p-3 bg-cl-bg/35 flex-col justify-between">
          <div className="flex flex-col gap-1">
            <button
              type="button"
              onClick={() => setActiveTab('modules')}
              className={`flex items-center gap-2 px-2.5 h-8 rounded-[var(--cl-radius-sm)] text-xs font-medium text-left transition-colors cursor-pointer ${
                activeTab === 'modules'
                  ? 'bg-cl-primary-10 text-cl-primary-deep'
                  : 'text-cl-text-secondary hover:text-cl-text-primary hover:bg-cl-primary-10/50'
              }`}
            >
              <Blocks className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>Modules</span>
            </button>

            <div className="mt-2 pt-2.5 border-t border-cl-border">
              <div className="px-2.5 mb-1.5 flex items-center justify-between text-[11px] font-medium text-cl-text-secondary">
                <span>CRM Workspace</span>
                <span className="font-mono text-[10px]">
                  {previewCrmEnabled ? 'On' : 'Off'}
                </span>
              </div>

              <button
                type="button"
                disabled={!previewCrmEnabled}
                onClick={() => setActiveTab('pipeline')}
                className={`w-full flex items-center justify-between gap-2 px-2.5 h-8 rounded-[var(--cl-radius-sm)] text-xs text-left transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                  activeTab === 'pipeline'
                    ? 'bg-cl-primary-10 text-cl-primary-deep font-medium'
                    : 'text-cl-text-secondary hover:text-cl-text-primary hover:bg-cl-primary-10/50'
                }`}
              >
                <span className="flex items-center gap-2">
                  <Briefcase className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>Pipeline</span>
                </span>
                <ChevronRight className="h-3 w-3 opacity-70" aria-hidden="true" />
              </button>

              <button
                type="button"
                disabled={!previewCrmEnabled}
                onClick={() => setActiveTab('contacts')}
                className={`w-full flex items-center justify-between gap-2 px-2.5 h-8 rounded-[var(--cl-radius-sm)] text-xs text-left transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                  activeTab === 'contacts'
                    ? 'bg-cl-primary-10 text-cl-primary-deep font-medium'
                    : 'text-cl-text-secondary hover:text-cl-text-primary hover:bg-cl-primary-10/50'
                }`}
              >
                <span className="flex items-center gap-2">
                  <Users className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>Contacts</span>
                </span>
                <span className="font-mono text-[11px] opacity-75">{currentWs.contacts.length}</span>
              </button>
            </div>
          </div>

          <div className="pt-2.5 border-t border-cl-border flex flex-col gap-1.5 text-[11px] text-cl-text-secondary">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5">
                <ShieldCheck className="h-3.5 w-3.5 text-cl-primary-deep" aria-hidden="true" />
                Role
              </span>
              <span className="font-mono text-cl-text-primary">{currentWs.role}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5">
                <Layers className="h-3.5 w-3.5 text-cl-text-secondary" aria-hidden="true" />
                Members
              </span>
              <span className="font-mono text-cl-text-primary tabular-nums">
                {currentWs.membersCount}
              </span>
            </div>
          </div>
        </aside>

        {/* Active View Area */}
        <div
          ref={viewBodyRef}
          className="col-span-12 sm:col-span-8 p-4 flex flex-col justify-between gap-3"
        >
          {activeTab === 'pipeline' && (
            <>
              <div>
                <div className="flex items-baseline justify-between gap-2">
                  <div>
                    <p className="text-xs font-semibold text-cl-text-primary">Sales Pipeline</p>
                    <p className="text-[11px] text-cl-text-secondary">
                      Click any deal row to advance its stage
                    </p>
                  </div>
                  <span
                    ref={totalValueRef}
                    className="font-mono text-sm sm:text-base font-semibold text-cl-primary-deep tabular-nums"
                  >
                    ${totalPipelineValue.toLocaleString('en-US')}
                  </span>
                </div>

                {/* Live segmented stage bar mirroring src/app/crm/page.tsx */}
                <div
                  className="mt-3 h-2 w-full rounded-full bg-cl-bg border border-cl-border/80 overflow-hidden flex"
                  role="img"
                  aria-label="Distribution of deal value across CRM pipeline stages"
                >
                  {stageTotals.map((s) =>
                    s.pct > 0 ? (
                      <div
                        key={s.id}
                        style={{ width: `${s.pct}%` }}
                        title={`${s.label}: $${s.value.toLocaleString('en-US')}`}
                        className={`${stageColorMap[s.id]} h-full transition-[width] duration-300 ease-out`}
                      />
                    ) : null
                  )}
                </div>

                <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-cl-text-secondary">
                  {stageTotals.map((s) => (
                    <span key={s.id} className="inline-flex items-center gap-1.5 tabular-nums">
                      <span className={`h-1.5 w-1.5 rounded-full ${stageColorMap[s.id]}`} />
                      <span>{s.label}</span>
                      <span className="font-mono text-cl-text-primary">{s.count}</span>
                    </span>
                  ))}
                </div>
              </div>

              <div className="flex flex-col gap-2">
                {currentDeals.map((row) => (
                  <button
                    key={row.id}
                    type="button"
                    onClick={() => handleAdvanceDeal(row.id)}
                    className="w-full p-2.5 rounded-[var(--cl-radius-md)] border border-cl-border bg-cl-bg/45 hover:border-cl-primary/45 hover:bg-cl-primary-10/25 active:scale-[0.99] transition-[border-color,background-color,transform] duration-150 flex items-center justify-between gap-3 text-left cursor-pointer"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-cl-text-primary truncate">{row.deal}</p>
                      <p className="text-[11px] text-cl-text-secondary truncate">
                        {row.contact} · <span className="text-cl-primary-deep font-medium">{stageLabel(row.stage)}</span>
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="font-mono text-xs font-medium text-cl-text-primary tabular-nums">
                        ${row.value.toLocaleString('en-US')}
                      </span>
                    </div>
                  </button>
                ))}
              </div>
            </>
          )}

          {activeTab === 'contacts' && (
            <div className="flex flex-col gap-3 flex-1 justify-between">
              <div>
                <div className="flex items-baseline justify-between gap-2 mb-2.5">
                  <div>
                    <p className="text-xs font-semibold text-cl-text-primary">Workspace Contacts</p>
                    <p className="text-[11px] text-cl-text-secondary">
                      Select a contact to inspect tenant-scoped record details
                    </p>
                  </div>
                  <span className="font-mono text-[11px] text-cl-text-secondary tabular-nums whitespace-nowrap shrink-0">
                    {currentWs.contacts.length} records
                  </span>
                </div>

                <div className="flex flex-col gap-1.5">
                  {currentWs.contacts.map((contact) => {
                    const selected = contact.id === activeContact.id;
                    return (
                      <button
                        key={contact.id}
                        type="button"
                        onClick={() => setSelectedContactId(contact.id)}
                        className={`w-full p-2.5 rounded-[var(--cl-radius-md)] border text-left transition-colors flex items-center justify-between gap-2 cursor-pointer ${
                          selected
                            ? 'border-cl-primary/60 bg-cl-primary-10/40'
                            : 'border-cl-border bg-cl-bg/40 hover:border-cl-primary/35'
                        }`}
                      >
                        <div className="min-w-0">
                          <p className="text-xs font-medium text-cl-text-primary truncate">
                            {contact.name}
                          </p>
                          <p className="text-[11px] text-cl-text-secondary truncate">
                            {contact.company} · {contact.role}
                          </p>
                        </div>
                        <span className="text-[11px] font-mono text-cl-primary-deep shrink-0 tabular-nums">
                          {contact.dealValue}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="p-3 rounded-[var(--cl-radius-md)] border border-cl-border bg-cl-bg/60">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-cl-text-primary">
                    {activeContact.name}
                  </span>
                  <span className="font-mono text-[11px] text-cl-text-secondary">
                    {activeContact.email}
                  </span>
                </div>
                <p className="mt-1.5 text-xs text-cl-text-secondary leading-relaxed">
                  {activeContact.lastNote}
                </p>
              </div>
            </div>
          )}

          {activeTab === 'modules' && (
            <div className="flex flex-col gap-3 flex-1 justify-between">
              <div>
                <div className="flex items-baseline justify-between gap-2 mb-2.5">
                  <div>
                    <p className="text-xs font-semibold text-cl-text-primary">Module Activation</p>
                    <p className="text-[11px] text-cl-text-secondary">
                      Toggle workspace capability availability in preview mode
                    </p>
                  </div>
                  <span className="font-mono text-[11px] text-cl-text-secondary tabular-nums">
                    {previewCrmEnabled ? '1 active' : '0 active'}
                  </span>
                </div>

                <div className="flex flex-col gap-2">
                  {MODULE_REGISTRY.slice(0, 4).map((mod) => {
                    const isCrm = mod.id === 'crm';
                    const enabled = isCrm && previewCrmEnabled;
                    return (
                      <div
                        key={mod.id}
                        className={`p-2.5 rounded-[var(--cl-radius-md)] border flex items-center justify-between gap-3 ${
                          enabled
                            ? 'border-cl-primary/45 bg-cl-primary-10/20'
                            : 'border-cl-border bg-cl-bg/40'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <p className="text-xs font-medium text-cl-text-primary">{mod.name}</p>
                            <span className="font-mono text-[10px] text-cl-text-secondary">
                              {mod.category}
                            </span>
                          </div>
                          <p className="text-[11px] text-cl-text-secondary truncate">
                            {mod.description}
                          </p>
                        </div>

                        {isCrm ? (
                          <button
                            type="button"
                            role="switch"
                            aria-checked={previewCrmEnabled}
                            aria-label="Toggle CRM preview module"
                            onClick={() => {
                              setModified(true);
                              setPreviewCrmEnabled((v) => !v);
                            }}
                            className={`relative inline-flex h-5 w-9 shrink-0 rounded-full border transition-colors duration-150 cursor-pointer ${
                              previewCrmEnabled
                                ? 'bg-cl-primary-deep border-cl-primary-deep'
                                : 'bg-cl-border border-cl-border'
                            }`}
                          >
                            <span
                              className={`pointer-events-none inline-block h-4 w-4 rounded-full bg-white shadow-sm transform transition-transform duration-150 ${
                                previewCrmEnabled ? 'translate-x-4' : 'translate-x-0'
                              }`}
                            />
                          </button>
                        ) : (
                          <span className="text-[11px] text-cl-text-secondary shrink-0">
                            Planned
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* Honest Preview Attribution Bar */}
          <div className="pt-2 border-t border-sky-200/70 flex items-center justify-between text-[11px] text-cl-text-secondary">
            <span>Interactive preview · Illustrative tenant data</span>
            <span className="font-mono text-sky-700">workspace_{wsId}</span>
          </div>
        </div>
      </div>
        </div>
      </div>
    </div>
  );
}
