'use client';

import { Suspense, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  Activity,
  ArrowRight,
  Bell,
  Blocks,
  Settings,
  Users,
} from 'lucide-react';
import {
  ModulesMarkIcon,
  OrgMarkIcon,
  WorkspaceMarkIcon,
} from '@/components/ui/craft-icons';
import { PlatformShell } from '@/components/layout/platform-shell';
import { PendingInvitationsPanel } from '@/components/workspace/pending-invitations-panel';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { TiltCard } from '@/components/ui/tilt-card';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/feedback/empty-state';
import { LoadingScreen } from '@/components/feedback/loading-screen';
import { WordLoader } from '@/components/ui/word-loader';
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
    <div className="relative flex flex-col gap-6">
      {/* Subtle ambient depth backdrop behind the top workspace canvas */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-10 left-1/2 -z-10 h-64 w-[min(100%,56rem)] -translate-x-1/2 rounded-full bg-gradient-to-b from-cl-primary/12 via-sky-400/6 to-transparent blur-3xl"
      />

      {/* Workspace Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-1">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2.5">
            <h1 className="text-[28px] sm:text-[32px] font-semibold tracking-[-0.03em] leading-[1.1] text-cl-text-primary">
              {currentWorkspace?.name ?? 'Workspace Overview'}
            </h1>
            {role && (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-cl-primary/12 px-2.5 py-0.5 text-[11px] font-medium tracking-[0.01em] text-cl-primary-deep ring-1 ring-inset ring-cl-primary/20 backdrop-blur-sm capitalize">
                <span className="h-1.5 w-1.5 rounded-full bg-cl-primary-deep/80" aria-hidden="true" />
                {role}
              </span>
            )}
          </div>
          <p className="text-[13.5px] leading-relaxed text-cl-text-secondary">
            {currentWorkspace
              ? `${currentOrganization?.name ?? 'Organization'} · Signed in as `
              : 'Signed in as '}
            <span className="font-medium text-cl-text-primary/90">{displayName}</span>
            {!currentWorkspace && ' · Complete onboarding or create a workspace to begin'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {!currentWorkspace && (
            <Link href={ROUTES.ONBOARDING}>
              <Button
                size="sm"
                className="h-9 rounded-[10px] border-0 bg-gradient-to-b from-[#4FA8E8] to-[#2374B5] px-3.5 text-[13px] font-medium text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.32),0_4px_12px_-2px_rgba(40,127,193,0.38)] hover:brightness-105 active:scale-[0.97] transition-[transform,filter,box-shadow] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)]"
              >
                Complete onboarding
              </Button>
            </Link>
          )}
          {can('modules:activate') && (
            <Link href={ROUTES.MODULES}>
              <Button
                variant="ghost"
                size="sm"
                icon={<Blocks className="h-3.5 w-3.5 text-cl-text-secondary" strokeWidth={1.75} />}
                className="h-9 rounded-[10px] bg-cl-surface/75 px-3.5 text-[13px] font-medium text-cl-text-primary backdrop-blur-md ring-1 ring-inset ring-cl-border/70 shadow-[inset_0_1px_0_rgba(255,255,255,0.6),0_2px_8px_-2px_rgba(15,23,42,0.08)] dark:bg-white/[0.05] dark:ring-white/[0.1] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.08),0_4px_12px_-2px_rgba(0,0,0,0.35)] hover:bg-cl-surface dark:hover:bg-white/[0.08] active:scale-[0.97] transition-[transform,background-color,box-shadow] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)]"
              >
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

      {/* Layered Glass Summary Grid */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {/* Organization Card */}
        <TiltCard max={8}>
        <div className="group relative overflow-hidden rounded-2xl bg-white/90 dark:bg-white/[0.04] p-5 backdrop-blur-xl ring-1 ring-inset ring-cl-border/70 dark:ring-white/[0.08] shadow-[0_1px_2px_rgba(14,17,22,0.04),0_10px_28px_-14px_rgba(14,17,22,0.12)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.06),0_14px_32px_-10px_rgba(0,0,0,0.55)] transition-[transform,box-shadow,background-color] duration-200 ease-[cubic-bezier(0.23,1,0.32,1)]">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#050315]/[0.03] dark:bg-white/[0.05] border border-[#050315]/[0.08] dark:border-white/[0.08] text-cl-text-secondary">
                <OrgMarkIcon />
              </div>
              <div className="min-w-0">
                <span className="block text-[12px] font-medium text-cl-text-secondary">
                  Organization
                </span>
                <p className="text-[17px] font-semibold tracking-[-0.02em] text-cl-text-primary truncate mt-0.5">
                  {currentOrganization?.name ?? 'Not configured'}
                </p>
              </div>
            </div>
          </div>
          <div className="mt-4 pt-3 border-t border-cl-border/50 dark:border-white/[0.06] flex items-center justify-between text-xs text-cl-text-secondary">
            <span className="truncate">{currentOrganization?.businessType ?? '—'}</span>
            <Link
              href={ROUTES.SETTINGS.ORGANIZATION}
              className="font-medium text-cl-primary-deep dark:text-sky-300 hover:opacity-80 active:scale-[0.97] transition-[opacity,transform] duration-150"
            >
              Settings
            </Link>
          </div>
        </div>
        </TiltCard>

        {/* Active Workspace Card */}
        <TiltCard max={8}>
        <div className="group relative overflow-hidden rounded-2xl bg-white/90 dark:bg-white/[0.04] p-5 backdrop-blur-xl ring-1 ring-inset ring-cl-border/70 dark:ring-white/[0.08] shadow-[0_1px_2px_rgba(14,17,22,0.04),0_10px_28px_-14px_rgba(14,17,22,0.12)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.06),0_14px_32px_-10px_rgba(0,0,0,0.55)] transition-[transform,box-shadow,background-color] duration-200 ease-[cubic-bezier(0.23,1,0.32,1)]">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#050315]/[0.03] dark:bg-white/[0.05] border border-[#050315]/[0.08] dark:border-white/[0.08] text-cl-text-secondary">
                <WorkspaceMarkIcon />
              </div>
              <div className="min-w-0">
                <span className="block text-[12px] font-medium text-cl-text-secondary">
                  Active Workspace
                </span>
                <p className="text-[17px] font-semibold tracking-[-0.02em] text-cl-text-primary truncate mt-0.5">
                  {currentWorkspace?.name ?? 'None'}
                </p>
              </div>
            </div>
          </div>
          <div className="mt-4 pt-3 border-t border-cl-border/50 dark:border-white/[0.06] flex items-center justify-between text-xs text-cl-text-secondary">
            <span className="tabular-nums">
              {workspaces.length} workspace{workspaces.length === 1 ? '' : 's'}
            </span>
            <span className="inline-flex items-center rounded-full bg-indigo-500/12 px-2.5 py-0.5 text-[11px] font-medium text-indigo-700 dark:text-indigo-300 ring-1 ring-inset ring-indigo-500/20 capitalize">
              {role ?? 'No role'}
            </span>
          </div>
        </div>
        </TiltCard>

        {/* Active Modules Card */}
        <TiltCard max={8}>
        <div className="group relative overflow-hidden rounded-2xl bg-white/90 dark:bg-white/[0.04] p-5 backdrop-blur-xl ring-1 ring-inset ring-cl-border/70 dark:ring-white/[0.08] shadow-[0_1px_2px_rgba(14,17,22,0.04),0_10px_28px_-14px_rgba(14,17,22,0.12)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.06),0_14px_32px_-10px_rgba(0,0,0,0.55)] transition-[transform,box-shadow,background-color] duration-200 ease-[cubic-bezier(0.23,1,0.32,1)]">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#050315]/[0.03] dark:bg-white/[0.05] border border-[#050315]/[0.08] dark:border-white/[0.08] text-cl-text-secondary">
                <ModulesMarkIcon />
              </div>
              <div className="min-w-0">
                <span className="block text-[12px] font-medium text-cl-text-secondary">
                  Active Modules
                </span>
                <p className="text-[17px] font-semibold tracking-[-0.02em] text-cl-text-primary tabular-nums mt-0.5">
                  {activeModules.length} enabled
                </p>
              </div>
            </div>
          </div>
          <div className="mt-4 pt-3 border-t border-cl-border/50 dark:border-white/[0.06] flex items-center justify-between text-xs text-cl-text-secondary">
            <span>Workspace scope</span>
            <Link
              href={ROUTES.MODULES}
              className="font-medium text-emerald-700 dark:text-emerald-300 hover:opacity-80 active:scale-[0.97] transition-[opacity,transform] duration-150"
            >
              Browse catalog
            </Link>
          </div>
        </div>
        </TiltCard>
      </div>

      {/* Asymmetric Main Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-8 flex flex-col gap-6">
          <Card
            padding="lg"
            className="border-0 rounded-2xl bg-gradient-to-b from-white/85 to-white/65 dark:from-white/[0.055] dark:to-white/[0.025] backdrop-blur-xl ring-1 ring-inset ring-cl-border/60 dark:ring-white/[0.08] shadow-[inset_0_1px_0_rgba(255,255,255,0.85),0_12px_32px_-10px_rgba(23,37,54,0.10)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.08),0_16px_36px_-12px_rgba(0,0,0,0.55)]"
          >
            <CardHeader className="flex flex-row items-center justify-between border-cl-border/50 dark:border-white/[0.07] pb-4">
              <div>
                <CardTitle className="text-[15px] font-semibold tracking-[-0.015em]">
                  Active Modules
                </CardTitle>
                <CardDescription className="text-[13px] text-cl-text-secondary/90 mt-0.5">
                  Modules currently enabled in this workspace
                </CardDescription>
              </div>
              <Link href={ROUTES.MODULES}>
                <Button
                  variant="ghost"
                  size="sm"
                  icon={<ArrowRight className="h-3.5 w-3.5" />}
                  className="h-8 rounded-lg text-xs font-medium text-cl-text-secondary hover:text-cl-text-primary hover:bg-cl-primary/10 dark:hover:bg-white/[0.06] active:scale-[0.97] transition-[transform,background-color,color] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)]"
                >
                  Module manager
                </Button>
              </Link>
            </CardHeader>
            <CardContent className="pt-4">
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
                      target={mod.id === 'crm' ? '_blank' : undefined}
                      rel={mod.id === 'crm' ? 'noopener noreferrer' : undefined}
                      className="group p-4 rounded-xl bg-cl-bg/50 dark:bg-white/[0.03] ring-1 ring-inset ring-cl-border/60 dark:ring-white/[0.07] shadow-[inset_0_1px_0_rgba(255,255,255,0.5)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.05)] hover:bg-cl-surface/90 dark:hover:bg-white/[0.06] hover:ring-cl-primary/40 active:scale-[0.985] transition-[transform,background-color,box-shadow] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] flex flex-col justify-between gap-3"
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[14px] font-semibold tracking-[-0.01em] text-cl-text-primary">
                            {mod.name}
                          </span>
                          <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/12 px-2 py-0.5 text-[11px] font-medium text-emerald-700 dark:text-emerald-300 ring-1 ring-inset ring-emerald-500/20">
                            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" aria-hidden="true" />
                            Active
                          </span>
                        </div>
                        <p className="text-xs leading-relaxed text-cl-text-secondary mt-1.5">
                          {mod.description}
                        </p>
                      </div>
                      <span className="inline-flex items-center gap-1 text-xs font-medium text-cl-primary-deep dark:text-sky-300">
                        Open module
                        <ArrowRight className="h-3 w-3 transition-transform duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] group-hover:translate-x-0.5" />
                      </span>
                    </Link>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          <Card
            padding="lg"
            className="border-0 rounded-2xl bg-gradient-to-b from-white/85 to-white/65 dark:from-white/[0.055] dark:to-white/[0.025] backdrop-blur-xl ring-1 ring-inset ring-cl-border/60 dark:ring-white/[0.08] shadow-[inset_0_1px_0_rgba(255,255,255,0.85),0_12px_32px_-10px_rgba(23,37,54,0.10)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.08),0_16px_36px_-12px_rgba(0,0,0,0.55)]"
          >
            <CardHeader className="border-cl-border/50 dark:border-white/[0.07] pb-4">
              <CardTitle className="flex items-center gap-2 text-[15px] font-semibold tracking-[-0.015em]">
                <Activity className="h-4 w-4 text-cl-primary-deep dark:text-sky-300" strokeWidth={1.75} aria-hidden="true" />
                Recent Workspace Activity
              </CardTitle>
              <CardDescription className="text-[13px] text-cl-text-secondary/90 mt-0.5">
                Recorded events from your active workspace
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
                  title="No recorded activity yet"
                  description="Actions such as activating modules, inviting team members, and updating settings will appear here"
                />
              ) : (
                <ul className="divide-y divide-cl-border/50 dark:divide-white/[0.06]">
                  {activities.map((item) => (
                    <li
                      key={item.id}
                      className="py-3 px-2 -mx-2 rounded-lg hover:bg-cl-bg/60 dark:hover:bg-white/[0.03] transition-colors duration-150 flex items-center justify-between gap-4 text-sm"
                    >
                      <div className="min-w-0 truncate flex items-center gap-2.5">
                        <span className="h-1.5 w-1.5 rounded-full bg-cl-primary/70 shrink-0" aria-hidden="true" />
                        <span className="font-medium text-cl-text-primary">{item.action}</span>
                        <span className="text-cl-text-secondary">· {item.entityType}</span>
                      </div>
                      <span className="font-mono text-[11px] text-cl-text-secondary shrink-0 tabular-nums">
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
        <Card
          padding="lg"
          className="lg:col-span-4 border-0 rounded-2xl bg-gradient-to-b from-white/85 to-white/65 dark:from-white/[0.055] dark:to-white/[0.025] backdrop-blur-xl ring-1 ring-inset ring-cl-border/60 dark:ring-white/[0.08] shadow-[inset_0_1px_0_rgba(255,255,255,0.85),0_12px_32px_-10px_rgba(23,37,54,0.10)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.08),0_16px_36px_-12px_rgba(0,0,0,0.55)]"
        >
          <CardHeader className="border-cl-border/50 dark:border-white/[0.07] pb-4">
            <CardTitle className="text-[15px] font-semibold tracking-[-0.015em]">
              Workspace Shortcuts
            </CardTitle>
            <CardDescription className="text-[13px] text-cl-text-secondary/90 mt-0.5">
              Quick access to platform controls
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-2 pt-4">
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
                  className="group flex items-center justify-between p-2.5 rounded-xl bg-cl-bg/45 dark:bg-white/[0.025] ring-1 ring-inset ring-cl-border/50 dark:ring-white/[0.06] hover:bg-cl-surface/90 dark:hover:bg-white/[0.06] hover:ring-cl-primary/35 active:scale-[0.98] text-[13.5px] font-medium text-cl-text-primary transition-[transform,background-color,box-shadow] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)]"
                >
                  <span className="flex items-center gap-2.5">
                    <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-cl-primary/10 dark:bg-white/[0.06] text-cl-primary-deep dark:text-sky-300">
                      <Icon className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                    </span>
                    {item.label}
                  </span>
                  <ArrowRight className="h-3.5 w-3.5 text-cl-text-secondary transition-transform duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] group-hover:translate-x-0.5" />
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
