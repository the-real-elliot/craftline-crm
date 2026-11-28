'use client';

import { useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  BarChart3,
  Blocks,
  CheckCircle2,
  Database,
  Globe,
  Layout,
  Package,
  ReceiptText,
  Search,
  Server,
  Users,
  Webhook,
} from 'lucide-react';
import gsap from 'gsap';
import { useGSAP } from '@gsap/react';
import { PlatformShell } from '@/components/layout/platform-shell';
import { Card, CardDescription, CardTitle } from '@/components/ui/card';
import { TiltCard } from '@/components/ui/tilt-card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { EmptyState } from '@/components/feedback/empty-state';
import { useToast } from '@/components/feedback/toast';
import { useAuth } from '@/lib/hooks/use-auth';
import { useWorkspace } from '@/lib/hooks/use-workspace';
import { usePermissions } from '@/lib/hooks/use-permissions';
import { MODULE_REGISTRY } from '@/lib/constants/modules';
import type { ModuleDefinition } from '@/lib/types/module';
import {
  activateWorkspaceModule,
  deactivateWorkspaceModule,
} from '@/lib/services/module-service';
import { logActivity } from '@/lib/services/activity-service';

gsap.registerPlugin(useGSAP);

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

type StatusFilter = 'all' | 'active' | 'available';

function ModulesContent() {
  const { user } = useAuth();
  const { currentWorkspace, currentOrganization, workspaceModules, refreshWorkspaceData } =
    useWorkspace();
  const { can } = usePermissions();
  const { addToast } = useToast();

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [confirmDeactivate, setConfirmDeactivate] = useState<ModuleDefinition | null>(null);
  const [busyModuleId, setBusyModuleId] = useState<string | null>(null);

  const gridRef = useRef<HTMLDivElement>(null);

  const activeMap = useMemo(() => {
    const map = new Map<string, boolean>();
    for (const wm of workspaceModules) {
      map.set(wm.moduleId, wm.isActive);
    }
    return map;
  }, [workspaceModules]);

  const activeCount = useMemo(
    () => MODULE_REGISTRY.filter((m) => activeMap.get(m.id) === true).length,
    [activeMap]
  );

  const filteredModules = useMemo(() => {
    const q = search.trim().toLowerCase();
    return MODULE_REGISTRY.filter((m) => {
      const isActive = activeMap.get(m.id) === true;
      const matchesStatus =
        statusFilter === 'all' ||
        (statusFilter === 'active' && isActive) ||
        (statusFilter === 'available' && m.status === 'available');
      const matchesQuery =
        !q || m.name.toLowerCase().includes(q) || m.description.toLowerCase().includes(q);
      return matchesStatus && matchesQuery;
    });
  }, [search, statusFilter, activeMap]);

  useGSAP(
    () => {
      if (!gridRef.current) return;
      const cards = gridRef.current.querySelectorAll('[data-module-card]');
      if (cards.length === 0) return;

      const mm = gsap.matchMedia();
      mm.add('(prefers-reduced-motion: no-preference)', () => {
        gsap.fromTo(
          cards,
          { opacity: 0, y: 10 },
          {
            opacity: 1,
            y: 0,
            duration: 0.24,
            stagger: 0.03,
            ease: 'power2.out',
            clearProps: 'transform',
          }
        );
      });
      return () => mm.revert();
    },
    { scope: gridRef }
  );

  function pulseCard(moduleId: string) {
    if (!gridRef.current) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const cardEl = gridRef.current.querySelector(`[data-module-id="${moduleId}"]`);
    if (!cardEl) return;
    gsap.fromTo(
      cardEl,
      { scale: 0.985 },
      { scale: 1, duration: 0.22, ease: 'power2.out', clearProps: 'transform' }
    );
  }

  async function handleActivate(mod: ModuleDefinition) {
    if (!user || !currentWorkspace || !currentOrganization) {
      addToast('error', 'Select or create a workspace first.');
      return;
    }
    if (!can('modules:activate')) {
      addToast('error', 'You do not have permission to activate modules.');
      return;
    }

    setBusyModuleId(mod.id);
    try {
      await activateWorkspaceModule({
        workspaceId: currentWorkspace.id,
        organizationId: currentOrganization.id,
        moduleId: mod.id,
        activatedBy: user.uid,
      });
      await logActivity({
        userId: user.uid,
        workspaceId: currentWorkspace.id,
        organizationId: currentOrganization.id,
        action: 'module.activated',
        entityType: 'module',
        entityId: mod.id,
        metadata: { moduleName: mod.name },
      });
      await refreshWorkspaceData();
      pulseCard(mod.id);
      addToast('success', `${mod.name} activated for ${currentWorkspace.name}.`);
    } catch (err) {
      addToast('error', err instanceof Error ? err.message : 'Unable to activate module.');
    } finally {
      setBusyModuleId(null);
    }
  }

  async function handleDeactivate(mod: ModuleDefinition) {
    if (!user || !currentWorkspace || !currentOrganization) return;

    setBusyModuleId(mod.id);
    try {
      await deactivateWorkspaceModule(currentWorkspace.id, mod.id);
      await logActivity({
        userId: user.uid,
        workspaceId: currentWorkspace.id,
        organizationId: currentOrganization.id,
        action: 'module.deactivated',
        entityType: 'module',
        entityId: mod.id,
        metadata: { moduleName: mod.name },
      });
      await refreshWorkspaceData();
      setConfirmDeactivate(null);
      addToast('info', `${mod.name} deactivated.`);
    } catch (err) {
      addToast('error', err instanceof Error ? err.message : 'Unable to deactivate module.');
    } finally {
      setBusyModuleId(null);
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <div className="flex items-baseline gap-3">
            <h1 className="text-2xl font-semibold tracking-[-0.015em] leading-[1.2] text-cl-text-primary">
              Module Manager
            </h1>
            <span className="font-mono text-xs text-cl-text-secondary tabular-nums">
              {activeCount} active / {MODULE_REGISTRY.length} total
            </span>
          </div>
          <p className="text-sm text-cl-text-secondary mt-1">
            Activate and manage business modules for{' '}
            <span className="font-medium text-cl-text-primary">
              {currentWorkspace?.name ?? 'your workspace'}
            </span>
          </p>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center gap-3">
          {/* Apple-style Segmented Control (status only, zero categories) */}
          <div
            role="group"
            aria-label="Filter modules by status"
            className="inline-flex items-center gap-1 p-1 rounded-full bg-white border border-[#e3e8ee] shadow-[0_1px_1px_rgba(14,17,22,0.04),0_12px_24px_-16px_rgba(14,17,22,0.14)] max-w-full overflow-x-auto shrink-0"
          >
            {(
              [
                { id: 'all', label: 'All' },
                { id: 'active', label: 'Active' },
              ] as const
            ).map((seg) => (
              <button
                key={seg.id}
                type="button"
                onClick={() => setStatusFilter(seg.id)}
                className={`inline-flex items-center justify-center h-7 px-3.5 rounded-full text-xs font-medium whitespace-nowrap transition-[background-color,color,box-shadow] duration-[220ms] ease-[cubic-bezier(0.22,1,0.36,1)] focus-visible:outline-none focus-visible:shadow-[0_0_0_3px_rgba(137,207,240,0.45)] cursor-pointer ${
                  statusFilter === seg.id
                    ? 'bg-[#89CFF0] text-[#050315] shadow-[0_1px_1px_rgba(14,17,22,0.05),0_6px_14px_-6px_rgba(137,207,240,0.75)]'
                    : 'text-[#5b6472] hover:text-[#050315]'
                }`}
              >
                {seg.label}
              </button>
            ))}
          </div>

          <div className="relative w-full sm:w-64">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-cl-text-secondary"
              strokeWidth={1.75}
              aria-hidden="true"
            />
            <input
              type="search"
              aria-label="Search modules"
              placeholder="Search modules"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="h-9 w-full rounded-[var(--cl-radius-md)] border border-cl-border bg-cl-surface pl-9 pr-3 text-sm text-cl-text-primary placeholder:text-cl-text-secondary transition-[border-color,box-shadow] duration-150 focus:outline-none focus:ring-2 focus:ring-cl-primary focus:border-transparent"
            />
          </div>
        </div>
      </div>

      {/* Unified Module Grid */}
      {filteredModules.length === 0 ? (
        <Card>
          <EmptyState
            icon={Blocks}
            title="No matching modules"
            description="Try adjusting your status filter or search term"
          />
        </Card>
      ) : (
        <div
          ref={gridRef}
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4"
        >
          {filteredModules.map((mod) => {
            const Icon = ICON_MAP[mod.icon] ?? Blocks;
            const isActive = activeMap.get(mod.id) === true;
            const isAvailable = mod.status === 'available';
            const isBusy = busyModuleId === mod.id;

            return (
              <TiltCard key={mod.id} max={8} className="h-full">
                <Card
                  padding="md"
                  data-module-card
                  data-module-id={mod.id}
                  className={`h-full flex flex-col justify-between gap-5 transition-[box-shadow,border-color] duration-150 ease-out hover:shadow-cl-md ${
                  isActive ? 'border-cl-primary/50' : ''
                }`}
              >
                <div>
                  <div className="flex items-start justify-between gap-3 mb-3.5">
                    <div
                      className={`h-9 w-9 rounded-[var(--cl-radius-md)] flex items-center justify-center shrink-0 ${
                        isActive
                          ? 'bg-cl-primary-deep text-white'
                          : 'bg-cl-primary-10 text-cl-primary-deep'
                      }`}
                    >
                      <Icon className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                    </div>
                    <div className="flex items-center gap-1.5">
                      {isActive && (
                        <Badge variant="success">
                          <CheckCircle2 className="h-3 w-3 mr-1" aria-hidden="true" />
                          Active
                        </Badge>
                      )}
                      {!isAvailable && (
                        <Badge variant={mod.status === 'coming_soon' ? 'warning' : 'default'}>
                          {mod.status === 'coming_soon' ? 'Coming soon' : 'Unavailable'}
                        </Badge>
                      )}
                      {isAvailable && !isActive && <Badge variant="primary">Available</Badge>}
                    </div>
                  </div>

                  <CardTitle className="text-base tracking-[-0.01em]">{mod.name}</CardTitle>
                  <CardDescription className="mt-1.5 text-sm leading-relaxed">
                    {mod.description}
                  </CardDescription>

                  {mod.dependencies.length > 0 && (
                    <p className="mt-2.5 text-xs text-cl-text-secondary">
                      Requires: {mod.dependencies.join(', ')}
                    </p>
                  )}
                </div>

                <div className="pt-3.5 border-t border-cl-border flex items-center justify-between gap-2">
                  <span className="text-xs text-cl-text-secondary">
                    {isActive ? 'Enabled' : isAvailable ? 'Ready to enable' : 'In development'}
                  </span>

                  {!isAvailable ? (
                    <Button variant="outline" size="sm" disabled>
                      Coming soon
                    </Button>
                  ) : isActive ? (
                    <div className="flex items-center gap-1.5">
                      {mod.baseHref && (
                        <Link
                          href={mod.baseHref}
                          target={mod.id === 'crm' ? '_blank' : undefined}
                          rel={mod.id === 'crm' ? 'noopener noreferrer' : undefined}
                        >
                          <Button
                            variant="primary"
                            size="sm"
                            icon={<ArrowRight className="h-3.5 w-3.5" />}
                          >
                            Open
                          </Button>
                        </Link>
                      )}
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={!can('modules:deactivate') || isBusy}
                        loading={isBusy}
                        onClick={() => setConfirmDeactivate(mod)}
                      >
                        Deactivate
                      </Button>
                    </div>
                  ) : (
                    <Button
                      variant="primary"
                      size="sm"
                      disabled={!can('modules:activate') || isBusy}
                      loading={isBusy}
                      onClick={() => handleActivate(mod)}
                    >
                      Activate
                    </Button>
                  )}
                </div>
              </Card>
              </TiltCard>
            );
          })}
        </div>
      )}

      <Dialog
        open={Boolean(confirmDeactivate)}
        onClose={() => setConfirmDeactivate(null)}
        title={`Deactivate ${confirmDeactivate?.name ?? 'module'}?`}
        description="Team members in this workspace will no longer see this module in navigation. Existing records remain preserved."
      >
        <div className="flex justify-end gap-2 pt-2">
          <Button variant="outline" onClick={() => setConfirmDeactivate(null)}>
            Cancel
          </Button>
          <Button
            variant="danger"
            loading={Boolean(busyModuleId)}
            onClick={() => confirmDeactivate && handleDeactivate(confirmDeactivate)}
          >
            Deactivate module
          </Button>
        </div>
      </Dialog>
    </div>
  );
}

export default function ModulesPage() {
  return (
    <PlatformShell>
      <ModulesContent />
    </PlatformShell>
  );
}
