'use client';

import { Suspense, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  Activity,
  ArrowRight,
  Blocks,
  Building2,
  Layers,
  Shield,
  Users,
} from 'lucide-react';
import { PlatformShell } from '@/components/layout/platform-shell';
import { BusinessPerformanceCard } from '@/components/dashboard/BusinessPerformanceCard';
import { PendingInvitationsPanel } from '@/components/workspace/pending-invitations-panel';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { EmptyState } from '@/components/feedback/empty-state';
import { LoadingScreen } from '@/components/feedback/loading-screen';
import { WordLoader } from '@/components/ui/word-loader';
import { useAuth } from '@/lib/hooks/use-auth';
import { usePermissions } from '@/lib/hooks/use-permissions';
import { useWorkspace } from '@/lib/hooks/use-workspace';
import { MODULE_REGISTRY, getModuleById } from '@/lib/constants/modules';
import { getRoleDefinition } from '@/lib/constants/roles';
import { ROUTES } from '@/lib/constants/routes';
import type { ActivityLog } from '@/lib/services/activity-service';
import { subscribeToWorkspaceActivity } from '@/lib/services/dashboard-metrics-service';
import { formatRelativeTime } from '@/lib/utils/format';
import {
  readPendingInviteId,
  sanitizeInviteParam,
  savePendingInviteId,
} from '@/lib/utils/invitations';

const ACTION_LABELS: Record<string, string> = {
  'module.activated': 'Activated module',
  'module.deactivated': 'Deactivated module',
  'workspace.created': 'Created workspace',
  'workspace.updated': 'Updated workspace settings',
  'workspace.invitation.accepted': 'Accepted workspace invitation',
  'invitation.sent': 'Sent team invitation',
  'invitation.revoked': 'Revoked team invitation',
  'member.role_updated': 'Updated member role',
  'member.removed': 'Removed workspace member',
  'organization.updated': 'Updated organization details',
};

function formatActivityAction(action: string, entityType: string): {
  title: string;
  context: string;
} {
  const cleanAction = action.trim();
  const title =
    ACTION_LABELS[cleanAction] ??
    cleanAction
      .replace(/[._]+/g, ' ')
      .replace(/\b\w/g, (ch) => ch.toUpperCase());
  const context = entityType
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/[._-]+/g, ' ')
    .toLowerCase();
  return { title, context };
}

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

  const [activitiesState, setActivitiesState] = useState<{
    workspaceId: string | null;
    logs: ActivityLog[];
  }>({ workspaceId: null, logs: [] });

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

  const activeModuleIds = useMemo(
    () => activeModules.map((m) => m.id),
    [activeModules]
  );

  const availableModuleCount = useMemo(
    () => MODULE_REGISTRY.filter((m) => m.status === 'available').length,
    []
  );

  const roleDefinition = useMemo(
    () => (role ? getRoleDefinition(role) : undefined),
    [role]
  );

  useEffect(() => {
    const wsId = currentWorkspace?.id;
    if (!wsId) return;

    const unsubscribe = subscribeToWorkspaceActivity(
      wsId,
      10,
      (logs) => {
        setActivitiesState({ workspaceId: wsId, logs });
      },
      () => {
        setActivitiesState({ workspaceId: wsId, logs: [] });
      }
    );

    return () => {
      unsubscribe();
    };
  }, [currentWorkspace?.id]);

  const loadingActivity = Boolean(
    currentWorkspace?.id && activitiesState.workspaceId !== currentWorkspace.id
  );
  const activities =
    currentWorkspace?.id && activitiesState.workspaceId === currentWorkspace.id
      ? activitiesState.logs
      : [];

  if (wsLoading) {
    return <LoadingScreen message="Loading workspace…" />;
  }

  const displayName = profile?.displayName ?? user?.displayName ?? user?.email ?? 'Account';

  return (
    <div className="flex flex-col gap-6">
      {/* Workspace Header */}
      <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-1 border-b border-cl-border/70">
        <div className="space-y-1 min-w-0">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-semibold tracking-tight text-cl-text-primary truncate">
              {currentWorkspace?.name ?? 'Workspace Dashboard'}
            </h1>
            {role && (
              <Badge variant="primary" className="capitalize">
                {role}
              </Badge>
            )}
          </div>
          <p className="text-sm text-cl-text-secondary">
            {currentOrganization?.name ? (
              <>
                <span className="text-cl-text-primary font-medium">{currentOrganization.name}</span>
                {currentOrganization.businessType ? ` · ${currentOrganization.businessType}` : ''}
                {' · '}
              </>
            ) : null}
            Signed in as <span className="font-medium text-cl-text-primary">{displayName}</span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0 pb-2 sm:pb-0">
          {!currentWorkspace && (
            <Link href={ROUTES.ONBOARDING}>
              <Button size="sm">Complete workspace setup</Button>
            </Link>
          )}
          {can('modules:activate') && (
            <Link href={ROUTES.MODULES}>
              <Button
                variant="outline"
                size="sm"
                icon={<Blocks className="h-3.5 w-3.5" strokeWidth={1.75} />}
              >
                Manage modules
              </Button>
            </Link>
          )}
        </div>
      </header>

      <PendingInvitationsPanel
        highlightedInviteId={dismissedInvite ? null : inviteId}
        onClearHighlightedInvite={() => {
          setDismissedInvite(true);
          if (queryInvite) {
            router.replace(ROUTES.DASHBOARD);
          }
        }}
      />

      {/* Factual Workspace Summary Metrics */}
      <section aria-label="Workspace summary" className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Card padding="md">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs font-medium text-cl-text-secondary">Enabled Modules</p>
              <p className="text-2xl font-semibold tracking-tight text-cl-text-primary tabular-nums mt-1">
                {activeModules.length}
                <span className="text-sm font-normal text-cl-text-secondary ml-1">
                  / {availableModuleCount}
                </span>
              </p>
            </div>
            <span className="h-9 w-9 rounded-[var(--cl-radius-md)] bg-cl-primary-10 text-cl-primary-deep flex items-center justify-center shrink-0">
              <Blocks className="h-4 w-4" aria-hidden="true" />
            </span>
          </div>
          <div className="mt-3 pt-2.5 border-t border-cl-border flex items-center justify-between text-xs text-cl-text-secondary">
            <span>Workspace capability scope</span>
            <Link href={ROUTES.MODULES} className="font-medium text-cl-primary-deep hover:underline">
              Open
            </Link>
          </div>
        </Card>

        <Card padding="md">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs font-medium text-cl-text-secondary">Organization Workspaces</p>
              <p className="text-2xl font-semibold tracking-tight text-cl-text-primary tabular-nums mt-1">
                {workspaces.length}
              </p>
            </div>
            <span className="h-9 w-9 rounded-[var(--cl-radius-md)] bg-cl-primary-10 text-cl-primary-deep flex items-center justify-center shrink-0">
              <Layers className="h-4 w-4" aria-hidden="true" />
            </span>
          </div>
          <div className="mt-3 pt-2.5 border-t border-cl-border flex items-center justify-between text-xs text-cl-text-secondary">
            <span className="truncate">{currentWorkspace?.name ?? 'No workspace active'}</span>
            <Link
              href={ROUTES.SETTINGS.WORKSPACE}
              className="font-medium text-cl-primary-deep hover:underline shrink-0 ml-2"
            >
              Configure
            </Link>
          </div>
        </Card>

        <Card padding="md">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs font-medium text-cl-text-secondary">Recent Audit Events</p>
              <p className="text-2xl font-semibold tracking-tight text-cl-text-primary tabular-nums mt-1">
                {loadingActivity ? '—' : activities.length}
              </p>
            </div>
            <span className="h-9 w-9 rounded-[var(--cl-radius-md)] bg-cl-primary-10 text-cl-primary-deep flex items-center justify-center shrink-0">
              <Activity className="h-4 w-4" aria-hidden="true" />
            </span>
          </div>
          <div className="mt-3 pt-2.5 border-t border-cl-border flex items-center justify-between text-xs text-cl-text-secondary">
            <span>
              {activities[0]
                ? `Last recorded ${formatRelativeTime(activities[0].createdAt)}`
                : 'No recent activity'}
            </span>
          </div>
        </Card>
      </section>

      {/* Dynamic Real-Time Business Graphs */}
      <BusinessPerformanceCard
        workspaceId={currentWorkspace?.id}
        workspaceName={currentWorkspace?.name}
        activeModuleIds={activeModuleIds}
        canManageModules={can('modules:activate')}
      />

      {/* Main Content Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-8 flex flex-col gap-6">
          <Card padding="lg">
            <CardHeader className="flex flex-row items-center justify-between pb-4">
              <div>
                <CardTitle>Active Modules</CardTitle>
                <CardDescription>
                  Enabled operational modules in {currentWorkspace?.name ?? 'your workspace'}.
                </CardDescription>
              </div>
              <Link href={ROUTES.MODULES}>
                <Button variant="ghost" size="sm" icon={<ArrowRight className="h-3.5 w-3.5" />}>
                  All modules
                </Button>
              </Link>
            </CardHeader>
            <CardContent className="pt-4">
              {activeModules.length === 0 ? (
                <EmptyState
                  icon={Blocks}
                  title="No modules enabled"
                  description="Activate CRM, Finance & Accounting, Portals, Website Studio, Analytics, or Hosting in Modules to begin."
                  actionLabel={can('modules:activate') ? 'Browse modules' : undefined}
                  onAction={can('modules:activate') ? () => router.push(ROUTES.MODULES) : undefined}
                />
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {activeModules.map((mod) => (
                    <Link
                      key={mod.id}
                      href={mod.baseHref ?? ROUTES.MODULES}
                      target={mod.id === 'crm' ? '_blank' : undefined}
                      rel={mod.id === 'crm' ? 'noopener noreferrer' : undefined}
                      className="group p-3.5 rounded-[var(--cl-radius-md)] bg-cl-bg border border-cl-border hover:bg-cl-surface hover:border-cl-primary/45 transition-colors flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-semibold text-cl-text-primary truncate">
                            {mod.name}
                          </span>
                          <Badge variant="success">Active</Badge>
                        </div>
                        <p className="text-xs text-cl-text-secondary truncate mt-1">
                          {mod.category}
                        </p>
                      </div>
                      <ArrowRight
                        className="h-4 w-4 text-cl-text-secondary group-hover:text-cl-primary-deep transition-transform group-hover:translate-x-0.5 shrink-0"
                        aria-hidden="true"
                      />
                    </Link>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          <Card padding="lg">
            <CardHeader className="pb-4">
              <CardTitle className="flex items-center gap-2">
                <Activity className="h-4 w-4 text-cl-primary-deep" strokeWidth={1.75} aria-hidden="true" />
                Recent Workspace Activity
              </CardTitle>
              <CardDescription>
                Authenticated audit trail from this workspace.
              </CardDescription>
            </CardHeader>
            <CardContent className="pt-2">
              {loadingActivity ? (
                <div className="py-6 flex justify-center">
                  <WordLoader size="sm" />
                </div>
              ) : activities.length === 0 ? (
                <EmptyState
                  icon={Activity}
                  title="No workspace activity recorded"
                  description="Module changes, team invitations, and configuration updates appear here once executed."
                />
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm border-collapse">
                    <thead>
                      <tr className="border-b border-cl-border text-xs text-cl-text-secondary">
                        <th className="py-2 pr-4 font-medium">Event</th>
                        <th className="py-2 pr-4 font-medium">Target</th>
                        <th className="py-2 text-right font-medium">Recorded</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-cl-border">
                      {activities.map((item) => {
                        const formatted = formatActivityAction(item.action, item.entityType);
                        return (
                          <tr key={item.id} className="hover:bg-cl-bg/60 transition-colors">
                            <td className="py-2.5 pr-4 font-medium text-cl-text-primary">
                              {formatted.title}
                            </td>
                            <td className="py-2.5 pr-4 text-xs text-cl-text-secondary capitalize">
                              {formatted.context || 'workspace'}
                            </td>
                            <td className="py-2.5 text-right font-mono text-xs text-cl-text-secondary whitespace-nowrap tabular-nums">
                              {formatRelativeTime(item.createdAt)}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Right Rail: Account & Access Posture */}
        <Card padding="lg" className="lg:col-span-4">
          <CardHeader className="pb-4">
            <CardTitle>Organization &amp; Access</CardTitle>
            <CardDescription>Current tenant boundary and role permissions.</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-4 pt-4">
            <dl className="space-y-3 text-sm">
              <div className="flex items-start justify-between gap-2 pb-2.5 border-b border-cl-border">
                <dt className="text-xs text-cl-text-secondary flex items-center gap-1.5">
                  <Building2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  Organization
                </dt>
                <dd className="text-xs font-medium text-cl-text-primary text-right">
                  {currentOrganization?.name ?? 'Not configured'}
                </dd>
              </div>
              <div className="flex items-start justify-between gap-2 pb-2.5 border-b border-cl-border">
                <dt className="text-xs text-cl-text-secondary flex items-center gap-1.5">
                  <Shield className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  Access Role
                </dt>
                <dd className="text-xs font-medium text-cl-text-primary text-right capitalize">
                  {roleDefinition?.label ?? role ?? 'Member'}
                </dd>
              </div>
            </dl>

            {roleDefinition && (
              <p className="text-xs text-cl-text-secondary leading-relaxed">
                {roleDefinition.description}
              </p>
            )}

            <div className="flex flex-col gap-2 pt-1">
              <Link
                href={ROUTES.SETTINGS.ORGANIZATION}
                className="flex items-center justify-between px-3 py-2 rounded-[var(--cl-radius-md)] border border-cl-border bg-cl-bg hover:bg-cl-surface text-xs font-medium text-cl-text-primary transition-colors"
              >
                <span className="flex items-center gap-2">
                  <Building2 className="h-3.5 w-3.5 text-cl-primary-deep" aria-hidden="true" />
                  Organization Settings
                </span>
                <ArrowRight className="h-3.5 w-3.5 text-cl-text-secondary" aria-hidden="true" />
              </Link>
              <Link
                href={ROUTES.SETTINGS.TEAM}
                className="flex items-center justify-between px-3 py-2 rounded-[var(--cl-radius-md)] border border-cl-border bg-cl-bg hover:bg-cl-surface text-xs font-medium text-cl-text-primary transition-colors"
              >
                <span className="flex items-center gap-2">
                  <Users className="h-3.5 w-3.5 text-cl-primary-deep" aria-hidden="true" />
                  Team &amp; Role Management
                </span>
                <ArrowRight className="h-3.5 w-3.5 text-cl-text-secondary" aria-hidden="true" />
              </Link>
            </div>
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
