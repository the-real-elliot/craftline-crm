'use client';

import type { ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { Blocks } from 'lucide-react';
import { PlatformShell } from '@/components/layout/platform-shell';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/feedback/empty-state';
import { LoadingScreen } from '@/components/feedback/loading-screen';
import { useWorkspace } from '@/lib/hooks/use-workspace';
import { ROUTES } from '@/lib/constants/routes';

export function CrmModuleGuard({ children }: { children: ReactNode }) {
  const router = useRouter();
  const { workspaceModules, currentWorkspace, loading } = useWorkspace();

  const isCrmActive = workspaceModules.some((m) => m.moduleId === 'crm' && m.isActive);

  return (
    <PlatformShell>
      {loading ? (
        <LoadingScreen message="Loading CRM workspace…" />
      ) : !currentWorkspace || !isCrmActive ? (
        <Card padding="lg">
          <EmptyState
            icon={Blocks}
            title="CRM module is not active"
            description="Activate the CRM module for this workspace in the Module Manager to access contacts, leads, pipeline, deals, and tasks."
            actionLabel="Open Module Manager"
            onAction={() => router.push(ROUTES.MODULES)}
          />
        </Card>
      ) : (
        children
      )}
    </PlatformShell>
  );
}
