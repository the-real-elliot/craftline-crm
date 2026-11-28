'use client';

import { useState, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { Layout, Sparkles } from 'lucide-react';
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

export function WebStudioModuleGuard({ children }: { children: ReactNode }) {
  const router = useRouter();
  const { user } = useAuth();
  const { workspaceModules, currentWorkspace, currentOrganization, loading, refreshWorkspaceData } =
    useWorkspace();
  const { can } = usePermissions();
  const { addToast } = useToast();
  const [activating, setActivating] = useState(false);

  const isStudioActive = workspaceModules.some(
    (m) => m.moduleId === 'website-studio' && m.isActive
  );

  async function handleActivateStudio() {
    if (!user || !currentWorkspace || !currentOrganization) return;
    setActivating(true);
    try {
      await activateWorkspaceModule({
        workspaceId: currentWorkspace.id,
        organizationId: currentOrganization.id,
        moduleId: 'website-studio',
        activatedBy: user.uid,
      });
      await logActivity({
        userId: user.uid,
        workspaceId: currentWorkspace.id,
        organizationId: currentOrganization.id,
        action: 'module.activated',
        entityType: 'module',
        entityId: 'website-studio',
        metadata: { moduleName: 'Website Studio' },
      }).catch(() => {});
      await refreshWorkspaceData();
      addToast('success', `Website Studio activated for ${currentWorkspace.name}.`);
    } catch (err) {
      addToast(
        'error',
        err instanceof Error ? err.message : 'Unable to activate Website Studio.'
      );
    } finally {
      setActivating(false);
    }
  }

  if (loading) {
    return <LoadingScreen message="Loading Craftline WebStudio…" />;
  }

  if (!currentWorkspace) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6 bg-cl-bg">
        <Card padding="lg" className="max-w-lg w-full">
          <EmptyState
            icon={Layout}
            title="No active workspace found"
            description="Complete onboarding or select a workspace before opening Website Studio."
            actionLabel="Go to Dashboard"
            onAction={() => router.push(ROUTES.DASHBOARD)}
          />
        </Card>
      </div>
    );
  }

  if (!isStudioActive) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6 bg-cl-bg">
        <Card padding="lg" className="max-w-xl w-full">
          <div className="flex flex-col items-center text-center py-6 px-4 gap-4">
            <div className="h-12 w-12 rounded-xl bg-cl-primary-10 text-cl-primary-deep flex items-center justify-center">
              <Layout className="h-6 w-6" aria-hidden="true" />
            </div>
            <div>
              <h2 className="text-lg font-semibold text-cl-text-primary">
                Website Studio is not active
              </h2>
              <p className="text-sm text-cl-text-secondary mt-1 max-w-md">
                Activate Website Studio for{' '}
                <span className="font-medium text-cl-text-primary">{currentWorkspace.name}</span> to
                design multi-page websites visually and export clean HTML, CSS, JS, and assets.
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-2.5">
              {can('modules:activate') && (
                <Button
                  loading={activating}
                  icon={<Sparkles className="h-4 w-4" />}
                  onClick={() => void handleActivateStudio()}
                >
                  Activate Website Studio
                </Button>
              )}
              <Button variant="outline" onClick={() => router.push(ROUTES.MODULES)}>
                Open Module Manager
              </Button>
            </div>
          </div>
        </Card>
      </div>
    );
  }

  return <>{children}</>;
}
