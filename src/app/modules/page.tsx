'use client';

import { useMemo, useState } from 'react';
import {
  BarChart3,
  Blocks,
  CheckCircle2,
  Database,
  Globe,
  Layout,
  Package,
  Server,
  Users,
  Webhook,
} from 'lucide-react';
import { PlatformShell } from '@/components/layout/platform-shell';
import { Card, CardDescription, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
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

const ICON_MAP: Record<string, typeof Users> = {
  Users,
  Package,
  Globe,
  Layout,
  BarChart3,
  Server,
  Database,
  Webhook,
};

function ModulesContent() {
  const { user } = useAuth();
  const { currentWorkspace, currentOrganization, workspaceModules, refreshWorkspaceData } =
    useWorkspace();
  const { can } = usePermissions();
  const { addToast } = useToast();

  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('All');
  const [confirmDeactivate, setConfirmDeactivate] = useState<ModuleDefinition | null>(null);
  const [busyModuleId, setBusyModuleId] = useState<string | null>(null);

  const categories = useMemo(
    () => ['All', ...Array.from(new Set(MODULE_REGISTRY.map((m) => m.category)))],
    []
  );

  const activeMap = useMemo(() => {
    const map = new Map<string, boolean>();
    for (const wm of workspaceModules) {
      map.set(wm.moduleId, wm.isActive);
    }
    return map;
  }, [workspaceModules]);

  const filteredModules = useMemo(() => {
    const q = search.trim().toLowerCase();
    return MODULE_REGISTRY.filter((m) => {
      const matchesCat = category === 'All' || m.category === category;
      const matchesQuery =
        !q ||
        m.name.toLowerCase().includes(q) ||
        m.description.toLowerCase().includes(q) ||
        m.category.toLowerCase().includes(q);
      return matchesCat && matchesQuery;
    });
  }, [search, category]);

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
        action: `module.activated`,
        entityType: 'module',
        entityId: mod.id,
        metadata: { moduleName: mod.name },
      });
      await refreshWorkspaceData();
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
        action: `module.deactivated`,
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
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-cl-text-primary">
          Module Manager
        </h1>
        <p className="text-sm text-cl-text-secondary mt-1">
          Browse and activate Craftline modules for{' '}
          <span className="font-medium text-cl-text-primary">
            {currentWorkspace?.name ?? 'your workspace'}
          </span>
          .
        </p>
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          {categories.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategory(cat)}
              className={`h-8 px-3 rounded-[var(--cl-radius-md)] text-xs font-medium transition-colors cursor-pointer ${
                category === cat
                  ? 'bg-cl-primary text-white'
                  : 'border border-cl-border bg-cl-surface text-cl-text-secondary hover:text-cl-text-primary'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        <div className="w-full sm:w-64">
          <Input
            placeholder="Search modules…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
      </div>

      {/* Module Grid */}
      {filteredModules.length === 0 ? (
        <Card>
          <EmptyState
            icon={Blocks}
            title="No matching modules"
            description="Try adjusting your category filter or search term."
          />
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredModules.map((mod) => {
            const Icon = ICON_MAP[mod.icon] ?? Blocks;
            const isActive = activeMap.get(mod.id) === true;
            const isAvailable = mod.status === 'available';
            const isBusy = busyModuleId === mod.id;

            return (
              <Card key={mod.id} padding="lg" className="flex flex-col justify-between gap-4">
                <div>
                  <div className="flex items-start justify-between gap-3 mb-3">
                    <div className="h-9 w-9 rounded-[var(--cl-radius-md)] bg-cl-primary-10 flex items-center justify-center shrink-0">
                      <Icon className="h-5 w-5 text-cl-primary-deep" aria-hidden="true" />
                    </div>
                    <div className="flex items-center gap-1.5">
                      {isActive && (
                        <Badge variant="success">
                          <CheckCircle2 className="h-3 w-3 mr-1" /> Active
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

                  <CardTitle>{mod.name}</CardTitle>
                  <CardDescription className="mt-1.5 leading-relaxed">
                    {mod.description}
                  </CardDescription>

                  {mod.dependencies.length > 0 && (
                    <p className="mt-2.5 text-xs text-cl-text-secondary">
                      Requires: {mod.dependencies.join(', ')}
                    </p>
                  )}
                </div>

                <div className="pt-3 border-t border-cl-border flex items-center justify-between gap-2">
                  <span className="text-xs text-cl-text-secondary">{mod.category}</span>

                  {!isAvailable ? (
                    <Button variant="outline" size="sm" disabled>
                      Unavailable
                    </Button>
                  ) : isActive ? (
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={!can('modules:deactivate') || isBusy}
                      loading={isBusy}
                      onClick={() => setConfirmDeactivate(mod)}
                    >
                      Deactivate
                    </Button>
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
