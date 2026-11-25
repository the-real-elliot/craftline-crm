'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  Activity,
  Award,
  Briefcase,
  CheckSquare,
  MessageSquare,
  UserCheck,
  Users,
} from 'lucide-react';
import { CrmModuleGuard } from '@/components/crm/crm-module-guard';
import { CrmSubnav } from '@/components/crm/crm-subnav';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Select } from '@/components/ui/select';
import { EmptyState } from '@/components/feedback/empty-state';
import { ErrorState } from '@/components/feedback/error-state';
import { LoadingScreen } from '@/components/feedback/loading-screen';
import { useWorkspace } from '@/lib/hooks/use-workspace';
import { ROUTES } from '@/lib/constants/routes';
import {
  DEFAULT_PIPELINE_STAGES,
  calculateWeightedDealValue,
  getStageProbability,
  getTodayYmd,
  isTaskOverdue,
  type CrmContact,
  type CrmDeal,
  type CrmInteraction,
  type CrmLead,
  type CrmTask,
  type DealStage,
} from '@/lib/types/crm';
import { getWorkspaceContacts } from '@/lib/services/crm-contacts-service';
import { getWorkspaceLeads } from '@/lib/services/crm-leads-service';
import { getPipelineStages, getWorkspaceDeals } from '@/lib/services/crm-deals-service';
import { getWorkspaceTasks } from '@/lib/services/crm-tasks-service';
import { getWorkspaceInteractions } from '@/lib/services/crm-interactions-service';
import { getWorkspaceActivity, type ActivityLog } from '@/lib/services/activity-service';
import { formatRelativeTime } from '@/lib/utils/format';

function formatCurrency(amount: number): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 0,
  }).format(amount);
}

const STAGE_BAR_COLORS: Record<DealStage, string> = {
  new: 'bg-cl-primary-light',
  contacted: 'bg-cl-primary/75',
  qualified: 'bg-cl-primary',
  proposal: 'bg-cl-primary-deep/85',
  negotiation: 'bg-cl-primary-deep',
  won: 'bg-cl-success',
  lost: 'bg-cl-error/65',
};

function CrmDashboardInner() {
  const { currentWorkspace } = useWorkspace();

  const [contacts, setContacts] = useState<CrmContact[]>([]);
  const [leads, setLeads] = useState<CrmLead[]>([]);
  const [deals, setDeals] = useState<CrmDeal[]>([]);
  const [tasks, setTasks] = useState<CrmTask[]>([]);
  const [interactions, setInteractions] = useState<CrmInteraction[]>([]);
  const [activities, setActivities] = useState<ActivityLog[]>([]);
  const [stages, setStages] = useState(DEFAULT_PIPELINE_STAGES);
  const [dateRange, setDateRange] = useState<'all' | '30d' | '90d'>('all');
  const [referenceNowMs, setReferenceNowMs] = useState(0);
  const [reloadKey, setReloadKey] = useState(0);
  const [fetchState, setFetchState] = useState<{ key: string | null; error: string | null }>({
    key: null,
    error: null,
  });

  const expectedKey = currentWorkspace?.id ? `${currentWorkspace.id}:${reloadKey}` : null;
  const loading = Boolean(expectedKey) && fetchState.key !== expectedKey;
  const loadError = fetchState.key === expectedKey ? fetchState.error : null;

  useEffect(() => {
    if (!currentWorkspace?.id || !expectedKey) return;
    let mounted = true;
    const wsId = currentWorkspace.id;
    const key = expectedKey;

    Promise.all([
      getWorkspaceContacts(wsId),
      getWorkspaceLeads(wsId),
      getWorkspaceDeals(wsId),
      getWorkspaceTasks(wsId),
      getWorkspaceInteractions(wsId, 20).catch(() => []),
      getWorkspaceActivity(wsId, 12).catch(() => []),
      getPipelineStages(wsId).catch(() => DEFAULT_PIPELINE_STAGES),
    ])
      .then(([c, l, d, t, i, a, s]) => {
        if (!mounted) return;
        setContacts(c);
        setLeads(l);
        setDeals(d);
        setTasks(t);
        setInteractions(i);
        setActivities(a.filter((log) => log.entityType.startsWith('crm') || log.action.startsWith('crm')));
        setStages(s);
        setReferenceNowMs(Date.now());
        setFetchState({ key, error: null });
      })
      .catch((err) => {
        if (!mounted) return;
        setFetchState({
          key,
          error: err instanceof Error ? err.message : 'Unable to load CRM overview.',
        });
      });

    return () => {
      mounted = false;
    };
  }, [currentWorkspace?.id, expectedKey]);

  const cutoffMs = useMemo(() => {
    if (dateRange === 'all' || referenceNowMs === 0) return null;
    const days = dateRange === '30d' ? 30 : 90;
    return referenceNowMs - days * 24 * 60 * 60 * 1000;
  }, [dateRange, referenceNowMs]);

  const scopedContacts = useMemo(
    () => (cutoffMs ? contacts.filter((c) => c.createdAt.getTime() >= cutoffMs) : contacts),
    [contacts, cutoffMs]
  );

  const scopedLeads = useMemo(
    () => (cutoffMs ? leads.filter((l) => l.createdAt.getTime() >= cutoffMs) : leads),
    [leads, cutoffMs]
  );

  const scopedDeals = useMemo(
    () => (cutoffMs ? deals.filter((d) => d.createdAt.getTime() >= cutoffMs) : deals),
    [deals, cutoffMs]
  );

  const scopedInteractions = useMemo(
    () =>
      (cutoffMs
        ? interactions.filter((i) => i.occurredAt.getTime() >= cutoffMs)
        : interactions
      ).slice(0, 8),
    [interactions, cutoffMs]
  );

  const activeDeals = useMemo(() => scopedDeals.filter((d) => d.status === 'open'), [scopedDeals]);
  const wonDeals = useMemo(() => scopedDeals.filter((d) => d.status === 'won'), [scopedDeals]);

  const openPipelineValue = useMemo(
    () => activeDeals.reduce((sum, d) => sum + d.value, 0),
    [activeDeals]
  );

  const weightedPipelineValue = useMemo(
    () => activeDeals.reduce((sum, d) => sum + calculateWeightedDealValue(d, stages), 0),
    [activeDeals, stages]
  );

  const wonRevenue = useMemo(
    () => wonDeals.reduce((sum, d) => sum + d.value, 0),
    [wonDeals]
  );

  const convertedLeads = useMemo(
    () => scopedLeads.filter((l) => l.status === 'converted').length,
    [scopedLeads]
  );

  const conversionRate = useMemo(() => {
    if (scopedLeads.length === 0) return 0;
    return Math.round((convertedLeads / scopedLeads.length) * 100);
  }, [scopedLeads.length, convertedLeads]);

  const todayYmd = getTodayYmd();
  const openTasks = useMemo(() => tasks.filter((t) => !t.completed), [tasks]);
  const overdueCount = useMemo(
    () => openTasks.filter((t) => isTaskOverdue(t, todayYmd)).length,
    [openTasks, todayYmd]
  );
  const upcomingTasks = useMemo(() => openTasks.slice(0, 6), [openTasks]);

  if (loading) {
    return <LoadingScreen message="Loading CRM overview…" />;
  }

  if (loadError) {
    return (
      <div className="flex flex-col gap-6">
        <CrmSubnav />
        <ErrorState
          title="Unable to load CRM overview"
          message={loadError}
          onRetry={() => setReloadKey((k) => k + 1)}
        />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-cl-text-primary">CRM</h1>
          <p className="text-sm text-cl-text-secondary mt-1">
            Customer relationships, leads, pipeline, and follow-ups for {currentWorkspace?.name}.
          </p>
        </div>
        <div className="w-full sm:w-44">
          <Select
            aria-label="Overview date range"
            value={dateRange}
            onChange={(e) => {
              setDateRange(e.target.value as 'all' | '30d' | '90d');
              setReferenceNowMs(Date.now());
            }}
            options={[
              { value: 'all', label: 'All time' },
              { value: '30d', label: 'Last 30 days' },
              { value: '90d', label: 'Last 90 days' },
            ]}
          />
        </div>
      </div>

      <CrmSubnav />

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center gap-1.5">
              <Users className="h-4 w-4 text-cl-primary-deep" aria-hidden="true" />
              Contacts
            </CardDescription>
            <CardTitle className="text-2xl tabular-nums">{scopedContacts.length}</CardTitle>
          </CardHeader>
          <CardContent className="pt-2 flex items-center justify-between text-xs text-cl-text-secondary">
            <span>{scopedContacts.filter((c) => c.status === 'active').length} active</span>
            <Link href={ROUTES.CRM.CONTACTS} className="text-cl-primary-deep hover:underline">
              Manage contacts
            </Link>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center gap-1.5">
              <UserCheck className="h-4 w-4 text-cl-primary-deep" aria-hidden="true" />
              Leads & Conversion
            </CardDescription>
            <CardTitle className="text-2xl tabular-nums">{scopedLeads.length}</CardTitle>
          </CardHeader>
          <CardContent className="pt-2 flex items-center justify-between text-xs text-cl-text-secondary">
            <span>
              {convertedLeads} converted ({conversionRate}%)
            </span>
            <Link href={ROUTES.CRM.LEADS} className="text-cl-primary-deep hover:underline">
              View leads
            </Link>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center gap-1.5">
              <Briefcase className="h-4 w-4 text-cl-primary-deep" aria-hidden="true" />
              Open Pipeline
            </CardDescription>
            <CardTitle className="text-2xl tabular-nums">{formatCurrency(openPipelineValue)}</CardTitle>
          </CardHeader>
          <CardContent className="pt-2 flex items-center justify-between text-xs text-cl-text-secondary">
            <span>Weighted: {formatCurrency(Math.round(weightedPipelineValue))}</span>
            <Link href={ROUTES.CRM.PIPELINE} className="text-cl-primary-deep hover:underline">
              Pipeline
            </Link>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center gap-1.5">
              <Award className="h-4 w-4 text-cl-primary-deep" aria-hidden="true" />
              Closed Won
            </CardDescription>
            <CardTitle className="text-2xl tabular-nums">{formatCurrency(wonRevenue)}</CardTitle>
          </CardHeader>
          <CardContent className="pt-2 flex items-center justify-between text-xs text-cl-text-secondary">
            <span>{wonDeals.length} won deals</span>
            <Link href={ROUTES.CRM.DEALS} className="text-cl-primary-deep hover:underline">
              All deals
            </Link>
          </CardContent>
        </Card>
      </div>

      {/* Pipeline Summary + Upcoming Follow-ups */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <Card className="lg:col-span-2" padding="lg">
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle>Sales Pipeline</CardTitle>
              <CardDescription>Deal distribution across configured pipeline stages.</CardDescription>
            </div>
            <Link href={ROUTES.CRM.PIPELINE} className="text-xs font-medium text-cl-primary-deep hover:underline">
              Open board
            </Link>
          </CardHeader>
          <CardContent>
            {scopedDeals.length === 0 ? (
              <EmptyState
                icon={Briefcase}
                title="No deals in pipeline"
                description="Create your first deal to start tracking pipeline stages and revenue."
              />
            ) : (
              <div className="flex flex-col gap-4">
                {(() => {
                  const totalValue = scopedDeals.reduce((s, d) => s + d.value, 0);
                  return (
                    <div className="flex flex-col gap-2">
                      <div className="flex items-center justify-between text-xs text-cl-text-secondary">
                        <span>Total pipeline volume</span>
                        <span className="font-semibold text-cl-text-primary tabular-nums">
                          {formatCurrency(totalValue)}
                        </span>
                      </div>
                      <div
                        className="h-2.5 w-full rounded-full bg-cl-bg border border-cl-border/80 overflow-hidden flex"
                        role="img"
                        aria-label="Pipeline value distribution across stages"
                      >
                        {stages.map((stage) => {
                          const stageValue = scopedDeals
                            .filter((d) => d.stage === stage.id)
                            .reduce((s, d) => s + d.value, 0);
                          const pct = totalValue > 0 ? (stageValue / totalValue) * 100 : 0;
                          if (pct <= 0) return null;
                          return (
                            <div
                              key={stage.id}
                              style={{ width: `${pct}%` }}
                              title={`${stage.label}: ${formatCurrency(stageValue)}`}
                              className={`${STAGE_BAR_COLORS[stage.id] ?? 'bg-cl-primary'} h-full transition-[width] duration-300 ease-out`}
                            />
                          );
                        })}
                      </div>
                    </div>
                  );
                })()}

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  {stages.map((stage) => {
                    const stageDeals = scopedDeals.filter((d) => d.stage === stage.id);
                    const stageValue = stageDeals.reduce((s, d) => s + d.value, 0);
                    return (
                      <Link
                        key={stage.id}
                        href={ROUTES.CRM.PIPELINE}
                        className="p-3 rounded-[var(--cl-radius-md)] border border-cl-border bg-cl-bg/40 hover:border-cl-primary/60 hover:bg-cl-surface/80 transition-colors"
                      >
                        <div className="flex items-center justify-between gap-1">
                          <p className="text-xs font-medium text-cl-text-secondary truncate">
                            {stage.label}
                          </p>
                          <span className="text-[11px] text-cl-text-muted tabular-nums">
                            {getStageProbability(stage.id, stages)}%
                          </span>
                        </div>
                        <p className="text-lg font-semibold text-cl-text-primary mt-0.5 tabular-nums">
                          {stageDeals.length}
                        </p>
                        <p className="text-xs text-cl-text-secondary mt-0.5 tabular-nums">
                          {formatCurrency(stageValue)}
                        </p>
                      </Link>
                    );
                  })}
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        <Card padding="lg">
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle className="flex items-center gap-2">
                <CheckSquare className="h-4 w-4 text-cl-primary-deep" aria-hidden="true" />
                Upcoming Follow-ups
                {overdueCount > 0 && (
                  <Badge variant="error">{overdueCount} overdue</Badge>
                )}
              </CardTitle>
              <CardDescription>Open CRM tasks ordered by due date.</CardDescription>
            </div>
            <Link href={ROUTES.CRM.TASKS} className="text-xs font-medium text-cl-primary-deep hover:underline shrink-0">
              All tasks
            </Link>
          </CardHeader>
          <CardContent>
            {upcomingTasks.length === 0 ? (
              <p className="text-sm text-cl-text-secondary py-4">No pending follow-up tasks.</p>
            ) : (
              <ul className="divide-y divide-cl-border">
                {upcomingTasks.map((t) => {
                  const overdue = isTaskOverdue(t, todayYmd);
                  return (
                    <li key={t.id} className="py-2.5 flex items-center justify-between gap-2 text-sm">
                      <span className="truncate font-medium text-cl-text-primary">{t.title}</span>
                      <Badge
                        variant={
                          overdue
                            ? 'error'
                            : t.priority === 'urgent' || t.priority === 'high'
                              ? 'warning'
                              : 'default'
                        }
                      >
                        {overdue ? `Overdue · ${t.dueDate}` : t.dueDate}
                      </Badge>
                    </li>
                  );
                })}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Recent Interactions & CRM Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card padding="lg">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <MessageSquare className="h-4 w-4 text-cl-primary-deep" aria-hidden="true" />
              Recent Interactions
            </CardTitle>
            <CardDescription>Manually logged calls, meetings, emails, and notes.</CardDescription>
          </CardHeader>
          <CardContent>
            {scopedInteractions.length === 0 ? (
              <p className="text-sm text-cl-text-secondary py-4">No interactions recorded yet.</p>
            ) : (
              <ul className="divide-y divide-cl-border">
                {scopedInteractions.map((i) => (
                  <li key={i.id} className="py-2.5 flex items-start justify-between gap-3 text-sm">
                    <div className="min-w-0">
                      <p className="font-medium text-cl-text-primary truncate">{i.summary}</p>
                      <p className="text-xs text-cl-text-secondary capitalize">
                        {i.type} · {i.entityType}: {i.entityName}
                      </p>
                    </div>
                    <span className="text-xs text-cl-text-secondary shrink-0">
                      {formatRelativeTime(i.occurredAt)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card padding="lg">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Activity className="h-4 w-4 text-cl-primary-deep" aria-hidden="true" />
              Recent CRM Activity
            </CardTitle>
            <CardDescription>Workspace audit events for CRM records.</CardDescription>
          </CardHeader>
          <CardContent>
            {activities.length === 0 ? (
              <p className="text-sm text-cl-text-secondary py-4">No CRM activity recorded yet.</p>
            ) : (
              <ul className="divide-y divide-cl-border">
                {activities.map((a) => (
                  <li key={a.id} className="py-2.5 flex items-center justify-between gap-3 text-sm">
                    <span className="text-cl-text-primary font-medium truncate">{a.action}</span>
                    <span className="text-xs text-cl-text-secondary shrink-0">
                      {formatRelativeTime(a.createdAt)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

export default function CrmDashboardPage() {
  return (
    <CrmModuleGuard>
      <CrmDashboardInner />
    </CrmModuleGuard>
  );
}
