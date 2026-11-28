'use client';

import { useState, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { Blocks, Sparkles } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/feedback/empty-state';
import { LoadingScreen } from '@/components/feedback/loading-screen';
import { useToast } from '@/components/feedback/toast';
import { useAuth } from '@/lib/hooks/use-auth';
import { useWorkspace } from '@/lib/hooks/use-workspace';
import { usePermissions } from '@/lib/hooks/use-permissions';
import { activateWorkspaceModule } from '@/lib/services/module-service';
import { logActivity } from '@/lib/services/activity-service';
import { ROUTES } from '@/lib/constants/routes';

export function CrmModuleGuard({ children }: { children: ReactNode }) {
  const router = useRouter();
  const { user } = useAuth();
  const { workspaceModules, currentWorkspace, currentOrganization, loading, refreshWorkspaceData } =
    useWorkspace();
  const { can } = usePermissions();
  const { addToast } = useToast();
  const [activating, setActivating] = useState(false);

  const isCrmActive = workspaceModules.some((m) => m.moduleId === 'crm' && m.isActive);

  async function handleActivateCrm() {
    if (!user || !currentWorkspace || !currentOrganization) return;
    setActivating(true);
    try {
      await activateWorkspaceModule({
        workspaceId: currentWorkspace.id,
        organizationId: currentOrganization.id,
        moduleId: 'crm',
        activatedBy: user.uid,
      });
      await logActivity({
        userId: user.uid,
        workspaceId: currentWorkspace.id,
        organizationId: currentOrganization.id,
        action: 'module.activated',
        entityType: 'module',
        entityId: 'crm',
        metadata: { moduleName: 'CRM' },
      }).catch(() => {});
      await refreshWorkspaceData();
      addToast('success', `CRM activated for ${currentWorkspace.name}.`);
    } catch (err) {
      addToast('error', err instanceof Error ? err.message : 'Unable to activate CRM module.');
    } finally {
      setActivating(false);
    }
  }

  if (loading) {
    return <LoadingScreen message="Loading CRM workspace…" />;
  }

  if (!currentWorkspace) {
    return (
      <Card padding="lg">
        <EmptyState
          icon={Blocks}
          title="No active workspace found"
          description="Create or join a workspace in onboarding before opening the CRM workspace."
          actionLabel="Complete Onboarding"
          onAction={() => router.push(ROUTES.ONBOARDING)}
        />
      </Card>
    );
  }

  if (!isCrmActive) {
    return (
      <Card padding="lg" className="max-w-xl mx-auto mt-8">
        <div className="flex flex-col items-center text-center py-6 px-4 gap-4">
          <div className="h-12 w-12 rounded-xl bg-cl-primary-10 text-cl-primary-deep flex items-center justify-center">
            <Blocks className="h-6 w-6" aria-hidden="true" />
          </div>
          <div>
            <h2 className="text-lg font-semibold text-cl-text-primary">CRM module is not active</h2>
            <p className="text-sm text-cl-text-secondary mt-1 max-w-md">
              Activate the CRM module for <span className="font-medium text-cl-text-primary">{currentWorkspace.name}</span> to unlock Leads, Accounts, Contacts, Pipeline, Deals, Calendar, Support Cases, and Reports.
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2.5">
            {can('modules:activate') && (
              <Button
                loading={activating}
                icon={<Sparkles className="h-4 w-4" />}
                onClick={() => void handleActivateCrm()}
              >
                Activate CRM now
              </Button>
            )}
            <Button variant="outline" onClick={() => router.push(ROUTES.MODULES)}>
              Open Module Manager
            </Button>
          </div>
        </div>
      </Card>
    );
  }

  return <>{children}</>;
}
