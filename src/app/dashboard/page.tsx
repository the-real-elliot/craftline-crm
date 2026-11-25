'use client';

import { Suspense, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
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
import { PendingInvitationsPanel } from '@/components/workspace/pending-invitations-panel';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/feedback/empty-state';
import { LoadingScreen } from '@/components/feedback/loading-screen';
import { useAuth } from '@/lib/hooks/use-auth';
import { useWorkspace } from '@/lib/hooks/use-workspace';
import { usePermissions } from '@/lib/hooks/use-permissions';
import { ROUTES } from '@/lib/constants/routes';
import { getModuleById } from '@/lib/constants/modules';
import { getWorkspaceActivity, type ActivityLog } from '@/lib/services/activity-service';
import { formatRelativeTime } from '@/lib/utils/format';
import {
  readPendingInviteId,
  sanitizeInviteParam,
  savePendingInviteId,
} from '@/lib/utils/invitations';

function DashboardContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const queryInvite = sanitizeInviteParam(searchParams.get('invite'));
  const inviteId = queryInvite ?? readPendingInviteId();
  const [dismissedInvite, setDismissedInvite] = useState(false);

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

  useEffect(() => {
    if (queryInvite) {
      savePendingInviteId(queryInvite);
    }
  }, [queryInvite]);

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
      {/* Workspace Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-[-0.015em] leading-[1.2] text-cl-text-primary">
            {currentWorkspace?.name ?? 'Workspace Overview'}
          </h1>
          <p className="text-sm text-cl-text-secondary mt-1">
            {currentWorkspace
              ? `${currentOrganization?.name ?? 'Organization'} · Signed in as ${displayName}`
              : `Signed in as ${displayName} · Complete onboarding or create a workspace to begin`}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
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

      <PendingInvitationsPanel
        highlightedInviteId={dismissedInvite ? null : inviteId}
        onClearHighlightedInvite={() => {
          setDismissedInvite(true);
          if (queryInvite) {
            router.replace(ROUTES.DASHBOARD);
          }
        }}
      />

      {/* Unified Summary Strip */}
      <Card padding="none" className="grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-cl-border">
        <div className="p-5 flex flex-col justify-between gap-2">
          <span className="text-xs font-medium text-cl-text-secondary flex items-center gap-1.5">
            <Building2 className="h-4 w-4 text-cl-primary-deep" strokeWidth={1.75} aria-hidden="true" />
            Organization
          </span>
          <p className="text-lg font-semibold tracking-[-0.01em] text-cl-text-primary truncate">
            {currentOrganization?.name ?? 'Not configured'}
          </p>
          <div className="flex items-center justify-between text-xs text-cl-text-secondary">
            <span>{currentOrganization?.businessType ?? '—'}</span>
            <Link href={ROUTES.SETTINGS.ORGANIZATION} className="text-cl-primary-deep hover:underline">
              Settings
            </Link>
          </div>
        </div>

        <div className="p-5 flex flex-col justify-between gap-2">
          <span className="text-xs font-medium text-cl-text-secondary flex items-center gap-1.5">
            <Layers className="h-4 w-4 text-cl-primary-deep" strokeWidth={1.75} aria-hidden="true" />
            Active Workspace
          </span>
          <p className="text-lg font-semibold tracking-[-0.01em] text-cl-text-primary truncate">
            {currentWorkspace?.name ?? 'None'}
          </p>
          <div className="flex items-center justify-between text-xs text-cl-text-secondary">
            <span className="tabular-nums">
              {workspaces.length} workspace{workspaces.length === 1 ? '' : 's'}
            </span>
            <Badge variant="primary" className="capitalize">
              {role ?? 'No role'}
            </Badge>
          </div>
        </div>

        <div className="p-5 flex flex-col justify-between gap-2">
          <span className="text-xs font-medium text-cl-text-secondary flex items-center gap-1.5">
            <Blocks className="h-4 w-4 text-cl-primary-deep" strokeWidth={1.75} aria-hidden="true" />
            Active Modules
          </span>
          <p className="text-lg font-semibold tracking-[-0.01em] text-cl-text-primary tabular-nums">
            {activeModules.length} enabled
          </p>
          <div className="flex items-center justify-between text-xs text-cl-text-secondary">
            <span>Workspace scope</span>
            <Link href={ROUTES.MODULES} className="text-cl-primary-deep hover:underline">
              Browse catalog
            </Link>
          </div>
        </div>
      </Card>

      {/* Asymmetric Main Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-8 flex flex-col gap-6">
          <Card padding="lg">
            <CardHeader className="flex flex-row items-center justify-between">
              <div>
                <CardTitle>Active Modules</CardTitle>
                <CardDescription>Modules currently enabled in this workspace</CardDescription>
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
                  description="Enable supported modules like CRM from the Module Manager to unlock business capabilities"
                  actionLabel="Browse modules"
                  onAction={() => router.push(ROUTES.MODULES)}
                />
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {activeModules.map((mod) => (
                    <Link
                      key={mod.id}
                      href={mod.baseHref ?? ROUTES.MODULES}
                      className="p-4 rounded-[var(--cl-radius-md)] border border-cl-border bg-cl-bg/40 hover:border-cl-primary/50 hover:bg-cl-primary-10/30 transition-colors flex flex-col justify-between gap-2"
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-semibold text-cl-text-primary">{mod.name}</span>
                          <Badge variant="success">Active</Badge>
                        </div>
                        <p className="text-xs text-cl-text-secondary mt-1">{mod.description}</p>
                      </div>
                      <span className="text-xs font-medium text-cl-primary-deep">Open module</span>
                    </Link>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          <Card padding="lg">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Activity className="h-4 w-4 text-cl-primary-deep" strokeWidth={1.75} aria-hidden="true" />
                Recent Workspace Activity
              </CardTitle>
              <CardDescription>Recorded events from your active workspace</CardDescription>
            </CardHeader>
            <CardContent>
              {loadingActivity ? (
                <p className="text-sm text-cl-text-secondary py-4">Loading activity…</p>
              ) : activities.length === 0 ? (
                <EmptyState
                  icon={Activity}
                  title="No recorded activity yet"
                  description="Actions such as activating modules, inviting team members, and updating settings will appear here"
                />
              ) : (
                <ul className="divide-y divide-cl-border">
                  {activities.map((item) => (
                    <li key={item.id} className="py-3 flex items-center justify-between gap-4 text-sm">
                      <div className="min-w-0 truncate">
                        <span className="font-medium text-cl-text-primary">{item.action}</span>
                        <span className="text-cl-text-secondary"> — {item.entityType}</span>
                      </div>
                      <span className="font-mono text-xs text-cl-text-secondary shrink-0 tabular-nums">
                        {formatRelativeTime(item.createdAt)}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Right Rail */}
        <Card className="lg:col-span-4" padding="lg">
          <CardHeader>
            <CardTitle>Workspace Shortcuts</CardTitle>
            <CardDescription>Quick access to platform controls</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-2">
            {[
              { href: ROUTES.SETTINGS.TEAM, label: 'Team & Roles', icon: Users },
              { href: ROUTES.MODULES, label: 'Module Marketplace', icon: Blocks },
              { href: ROUTES.NOTIFICATIONS, label: 'Notifications', icon: Bell },
              { href: ROUTES.SETTINGS.WORKSPACE, label: 'Workspace Settings', icon: Settings },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className="flex items-center justify-between p-2.5 rounded-[var(--cl-radius-md)] border border-cl-border hover:bg-cl-primary-10/60 text-sm transition-colors"
                >
                  <span className="flex items-center gap-2.5">
                    <Icon className="h-4 w-4 text-cl-primary-deep" strokeWidth={1.75} aria-hidden="true" />
                    {item.label}
                  </span>
                  <ArrowRight className="h-4 w-4 text-cl-text-secondary" />
                </Link>
              );
            })}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

export default function DashboardPage() {
  return (
    <PlatformShell>
      <Suspense fallback={<LoadingScreen message="Loading workspace…" />}>
        <DashboardContent />
      </Suspense>
    </PlatformShell>
  );
}
