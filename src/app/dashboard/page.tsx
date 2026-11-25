'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  Activity,
  ArrowRight,
  Bell,
  Blocks,
  Building2,
  Layers,
  Settings,
  Users,
} from 'lucide-react';
import { PlatformShell } from '@/components/layout/platform-shell';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/feedback/empty-state';
import { LoadingScreen } from '@/components/feedback/loading-screen';
import { ThemedBackground } from '@/components/ui/themed-background';
import { useAuth } from '@/lib/hooks/use-auth';
import { useWorkspace } from '@/lib/hooks/use-workspace';
import { usePermissions } from '@/lib/hooks/use-permissions';
import { ROUTES } from '@/lib/constants/routes';
import { getModuleById } from '@/lib/constants/modules';
import { getWorkspaceActivity, type ActivityLog } from '@/lib/services/activity-service';
import { formatRelativeTime } from '@/lib/utils/format';

function DashboardContent() {
  const { user, profile } = useAuth();
  const {
    currentOrganization,
    currentWorkspace,
    workspaces,
    workspaceModules,
    loading: wsLoading,
  } = useWorkspace();
  const { role, can } = usePermissions();

  const [activities, setActivities] = useState<ActivityLog[]>([]);
  const [loadingActivity, setLoadingActivity] = useState(false);

  const activeModules = useMemo(
    () =>
      workspaceModules
        .filter((m) => m.isActive)
        .map((m) => getModuleById(m.moduleId))
        .filter((m): m is NonNullable<typeof m> => Boolean(m)),
    [workspaceModules]
  );

  useEffect(() => {
    if (!currentWorkspace?.id) return;
    let mounted = true;
    Promise.resolve().then(() => {
      if (mounted) setLoadingActivity(true);
    });

    getWorkspaceActivity(currentWorkspace.id, 10)
      .then((logs) => {
        if (mounted) setActivities(logs);
      })
      .catch(() => {
        if (mounted) setActivities([]);
      })
      .finally(() => {
        if (mounted) setLoadingActivity(false);
      });

    return () => {
      mounted = false;
    };
  }, [currentWorkspace?.id]);

  if (wsLoading) {
    return <LoadingScreen message="Loading workspace…" />;
  }

  const displayName = profile?.displayName ?? user?.displayName ?? user?.email ?? 'there';

  return (
    <div className="flex flex-col gap-6">
      {/* Greeting & Workspace Header */}
      <div className="relative overflow-hidden rounded-[var(--cl-radius-lg)] border border-cl-border bg-cl-surface p-5 shadow-cl-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <ThemedBackground variant="horizon" opacityClass="opacity-15" />
        <div className="relative z-10">
          <h1 className="text-2xl font-semibold tracking-tight text-cl-text-primary">
            {currentWorkspace?.name ?? 'Workspace Overview'}
          </h1>
          <p className="text-sm text-cl-text-secondary mt-1">
            {currentWorkspace
              ? `${currentOrganization?.name ?? 'Organization'} · Signed in as ${displayName}`
              : `Signed in as ${displayName} · Complete onboarding or create a workspace to begin`}
          </p>
        </div>

        <div className="relative z-10 flex flex-wrap items-center gap-2">
          {!currentWorkspace && (
            <Link href={ROUTES.ONBOARDING}>
              <Button size="sm">Complete onboarding</Button>
            </Link>
          )}
          {can('modules:activate') && (
            <Link href={ROUTES.MODULES}>
              <Button variant="outline" size="sm" icon={<Blocks className="h-4 w-4" />}>
                Manage modules
              </Button>
            </Link>
          )}
        </div>
      </div>

      {/* Overview Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center gap-1.5">
              <Building2 className="h-4 w-4 text-cl-primary-deep" aria-hidden="true" />
              Organization
            </CardDescription>
            <CardTitle className="text-lg truncate">
              {currentOrganization?.name ?? 'Not configured'}
            </CardTitle>
          </CardHeader>
          <CardContent className="pt-3 flex items-center justify-between text-xs text-cl-text-secondary">
            <span>{currentOrganization?.businessType ?? '—'}</span>
            <Link href={ROUTES.SETTINGS.ORGANIZATION} className="text-cl-primary-deep hover:underline">
              Settings
            </Link>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center gap-1.5">
              <Layers className="h-4 w-4 text-cl-primary-deep" aria-hidden="true" />
              Active Workspace
            </CardDescription>
            <CardTitle className="text-lg truncate">
              {currentWorkspace?.name ?? 'None'}
            </CardTitle>
          </CardHeader>
          <CardContent className="pt-3 flex items-center justify-between text-xs text-cl-text-secondary">
            <span>{workspaces.length} total workspace{workspaces.length === 1 ? '' : 's'}</span>
            <Badge variant="primary" className="capitalize">
              {role ?? 'No role'}
            </Badge>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center gap-1.5">
              <Blocks className="h-4 w-4 text-cl-primary-deep" aria-hidden="true" />
              Active Modules
            </CardDescription>
            <CardTitle className="text-lg tabular-nums">{activeModules.length} enabled</CardTitle>
          </CardHeader>
          <CardContent className="pt-3 flex items-center justify-between text-xs text-cl-text-secondary">
            <span>Workspace scope</span>
            <Link href={ROUTES.MODULES} className="text-cl-primary-deep hover:underline">
              Browse catalog
            </Link>
          </CardContent>
        </Card>
      </div>

      {/* Main Content Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Active Modules */}
        <Card className="lg:col-span-2" padding="lg">
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle>Active Modules</CardTitle>
              <CardDescription>Modules currently enabled in this workspace.</CardDescription>
            </div>
            <Link href={ROUTES.MODULES}>
              <Button variant="ghost" size="sm" icon={<ArrowRight className="h-4 w-4" />}>
                Module manager
              </Button>
            </Link>
          </CardHeader>
          <CardContent>
            {activeModules.length === 0 ? (
              <EmptyState
                icon={Blocks}
                title="No modules activated"
                description="Enable supported modules like CRM from the Module Manager to unlock business capabilities."
                actionLabel="Browse modules"
                onAction={() => {
                  window.location.href = ROUTES.MODULES;
                }}
              />
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {activeModules.map((mod) => (
                  <div
                    key={mod.id}
                    className="p-3.5 rounded-[var(--cl-radius-md)] border border-cl-border bg-cl-bg/40 flex flex-col justify-between gap-2"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-semibold text-cl-text-primary">{mod.name}</span>
                        <Badge variant="success">Active</Badge>
                      </div>
                      <p className="text-xs text-cl-text-secondary mt-1">{mod.description}</p>
                    </div>
                    <div className="pt-1 flex items-center justify-between text-xs">
                      <span className="text-cl-text-secondary">{mod.category}</span>
                      <Link href={ROUTES.MODULES} className="text-cl-primary-deep hover:underline">
                        Configure
                      </Link>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Shortcuts & Account */}
        <Card padding="lg">
          <CardHeader>
            <CardTitle>Workspace Shortcuts</CardTitle>
            <CardDescription>Quick access to common platform controls.</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-2">
            <Link
              href={ROUTES.SETTINGS.TEAM}
              className="flex items-center justify-between p-2.5 rounded-[var(--cl-radius-md)] border border-cl-border hover:bg-cl-primary-10/60 text-sm transition-colors"
            >
              <span className="flex items-center gap-2.5">
                <Users className="h-4 w-4 text-cl-primary-deep" aria-hidden="true" />
                Team & Roles
              </span>
              <ArrowRight className="h-4 w-4 text-cl-text-secondary" />
            </Link>

            <Link
              href={ROUTES.MODULES}
              className="flex items-center justify-between p-2.5 rounded-[var(--cl-radius-md)] border border-cl-border hover:bg-cl-primary-10/60 text-sm transition-colors"
            >
              <span className="flex items-center gap-2.5">
                <Blocks className="h-4 w-4 text-cl-primary-deep" aria-hidden="true" />
                Module Marketplace
              </span>
              <ArrowRight className="h-4 w-4 text-cl-text-secondary" />
            </Link>

            <Link
              href={ROUTES.NOTIFICATIONS}
              className="flex items-center justify-between p-2.5 rounded-[var(--cl-radius-md)] border border-cl-border hover:bg-cl-primary-10/60 text-sm transition-colors"
            >
              <span className="flex items-center gap-2.5">
                <Bell className="h-4 w-4 text-cl-primary-deep" aria-hidden="true" />
                Notifications
              </span>
              <ArrowRight className="h-4 w-4 text-cl-text-secondary" />
            </Link>

            <Link
              href={ROUTES.SETTINGS.WORKSPACE}
              className="flex items-center justify-between p-2.5 rounded-[var(--cl-radius-md)] border border-cl-border hover:bg-cl-primary-10/60 text-sm transition-colors"
            >
              <span className="flex items-center gap-2.5">
                <Settings className="h-4 w-4 text-cl-primary-deep" aria-hidden="true" />
                Workspace Settings
              </span>
              <ArrowRight className="h-4 w-4 text-cl-text-secondary" />
            </Link>
          </CardContent>
        </Card>
      </div>

      {/* Recent Activity */}
      <Card padding="lg">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Activity className="h-4 w-4 text-cl-primary-deep" aria-hidden="true" />
            Recent Workspace Activity
          </CardTitle>
          <CardDescription>Recorded events from your active workspace.</CardDescription>
        </CardHeader>
        <CardContent>
          {loadingActivity ? (
            <p className="text-sm text-cl-text-secondary py-4">Loading activity…</p>
          ) : activities.length === 0 ? (
            <EmptyState
              icon={Activity}
              title="No recorded activity yet"
              description="Actions such as activating modules, inviting team members, and updating settings will appear here."
            />
          ) : (
            <ul className="divide-y divide-cl-border">
              {activities.map((item) => (
                <li key={item.id} className="py-3 flex items-center justify-between gap-4 text-sm">
                  <div>
                    <span className="font-medium text-cl-text-primary">{item.action}</span>
                    <span className="text-cl-text-secondary"> — {item.entityType}</span>
                  </div>
                  <span className="text-xs text-cl-text-secondary shrink-0">
                    {formatRelativeTime(item.createdAt)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

export default function DashboardPage() {
  return (
    <PlatformShell>
      <DashboardContent />
    </PlatformShell>
  );
}
