'use client';

import { useState, type ComponentType, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { BarChart3, Database, Globe, ReceiptText, Server, Sparkles, Webhook } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/feedback/empty-state';
import { LoadingScreen } from '@/components/feedback/loading-screen';
import { useToast } from '@/components/feedback/toast';
import { useAuth } from '@/lib/hooks/use-auth';
import { useWorkspace } from '@/lib/hooks/use-workspace';
import { usePermissions } from '@/lib/hooks/use-permissions';
import { getModuleById } from '@/lib/constants/modules';
import { activateWorkspaceModule } from '@/lib/services/module-service';
import { logActivity } from '@/lib/services/activity-service';
import { ROUTES } from '@/lib/constants/routes';

export type ManagedModuleId = 'web-analytics' | 'api-management' | 'backend' | 'erp' | 'portals' | 'hosting';

const MODULE_ICONS: Record<
  ManagedModuleId,
  ComponentType<{ className?: string; 'aria-hidden'?: boolean | 'true' | 'false' }>
> = {
  'web-analytics': BarChart3,
  'api-management': Webhook,
  backend: Database,
  erp: ReceiptText,
  portals: Globe,
  hosting: Server,
};

export function ModuleAccessGuard({
  moduleId,
  children,
}: {
  moduleId: ManagedModuleId;
  children: ReactNode;
}) {
  const router = useRouter();
  const { user } = useAuth();
  const { workspaceModules, currentWorkspace, currentOrganization, loading, refreshWorkspaceData } =
    useWorkspace();
  const { can } = usePermissions();
  const { addToast } = useToast();
  const [activating, setActivating] = useState(false);

  const moduleDef = getModuleById(moduleId);
  const Icon = MODULE_ICONS[moduleId];
  const isActive = workspaceModules.some((m) => m.moduleId === moduleId && m.isActive);

  async function handleActivate() {
    if (!user || !currentWorkspace || !currentOrganization || !moduleDef) return;
    setActivating(true);
    try {
      await activateWorkspaceModule({
        workspaceId: currentWorkspace.id,
        organizationId: currentOrganization.id,
        moduleId,
        activatedBy: user.uid,
      });
      await logActivity({
        userId: user.uid,
        workspaceId: currentWorkspace.id,
        organizationId: currentOrganization.id,
        action: 'module.activated',
        entityType: 'module',
        entityId: moduleId,
        metadata: { moduleName: moduleDef.name },
      }).catch(() => {});
      await refreshWorkspaceData();
      addToast('success', `${moduleDef.name} activated for ${currentWorkspace.name}.`);
    } catch (err) {
      addToast(
        'error',
        err instanceof Error ? err.message : `Unable to activate ${moduleDef.name}.`
      );
    } finally {
      setActivating(false);
    }
  }

  if (loading) {
    return <LoadingScreen message={`Loading Craftline ${moduleDef?.name ?? 'module'}…`} />;
  }

  if (!currentWorkspace) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6 bg-cl-bg">
        <Card padding="lg" className="max-w-lg w-full">
          <EmptyState
            icon={Icon}
            title="No active workspace found"
            description="Complete onboarding or select a workspace before accessing this module."
            actionLabel="Go to Dashboard"
            onAction={() => router.push(ROUTES.DASHBOARD)}
          />
        </Card>
      </div>
    );
  }

  if (!isActive) {
    const canActivate = can('modules:activate');
    return (
      <div className="min-h-screen flex items-center justify-center p-6 bg-cl-bg">
        <Card padding="lg" className="max-w-lg w-full text-center space-y-4">
          <div className="mx-auto h-12 w-12 rounded-2xl bg-cl-primary-10 text-cl-primary-deep flex items-center justify-center">
            <Icon className="h-6 w-6" aria-hidden="true" />
          </div>
          <div className="space-y-1.5">
            <h1 className="text-xl font-bold text-cl-text-primary">
              Enable {moduleDef?.name ?? 'Module'}
            </h1>
            <p className="text-sm text-cl-text-secondary">
              {moduleDef?.description ?? 'Activate this module in your workspace to continue.'}
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2 pt-2">
            {canActivate ? (
              <Button
                variant="primary"
                loading={activating}
                icon={<Sparkles className="h-4 w-4" />}
                onClick={() => void handleActivate()}
              >
                Activate {moduleDef?.name ?? 'Module'}
              </Button>
            ) : (
              <p className="text-xs text-cl-text-secondary">
                Ask a workspace owner or admin to activate this module in Modules.
              </p>
            )}
            <Button variant="outline" onClick={() => router.push(ROUTES.MODULES)}>
              Back to Modules
            </Button>
          </div>
        </Card>
      </div>
    );
  }

  return <>{children}</>;
}
