'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  Activity,
  Briefcase,
  CheckSquare,
  MessageSquare,
  TrendingUp,
  UserCheck,
  Users,
} from 'lucide-react';
import { CrmModuleGuard } from '@/components/crm/crm-module-guard';
import { CrmSubnav } from '@/components/crm/crm-subnav';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { EmptyState } from '@/components/feedback/empty-state';
import { LoadingScreen } from '@/components/feedback/loading-screen';
import { useWorkspace } from '@/lib/hooks/use-workspace';
import { ROUTES } from '@/lib/constants/routes';
import {
  DEFAULT_PIPELINE_STAGES,
  type CrmContact,
  type CrmDeal,
  type CrmInteraction,
  type CrmLead,
  type CrmTask,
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

function CrmDashboardInner() {
  const { currentWorkspace } = useWorkspace();

  const [contacts, setContacts] = useState<CrmContact[]>([]);
  const [leads, setLeads] = useState<CrmLead[]>([]);
  const [deals, setDeals] = useState<CrmDeal[]>([]);
  const [tasks, setTasks] = useState<CrmTask[]>([]);
  const [interactions, setInteractions] = useState<CrmInteraction[]>([]);
  const [activities, setActivities] = useState<ActivityLog[]>([]);
  const [stages, setStages] = useState(DEFAULT_PIPELINE_STAGES);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!currentWorkspace?.id) return;
    let mounted = true;
    const wsId = currentWorkspace.id;

    Promise.all([
      getWorkspaceContacts(wsId).catch(() => []),
      getWorkspaceLeads(wsId).catch(() => []),
      getWorkspaceDeals(wsId).catch(() => []),
      getWorkspaceTasks(wsId).catch(() => []),
      getWorkspaceInteractions(wsId, 8).catch(() => []),
      getWorkspaceActivity(wsId, 10).catch(() => []),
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
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });

    return () => {
      mounted = false;
    };
  }, [currentWorkspace?.id]);

  const activeDeals = useMemo(() => deals.filter((d) => d.status === 'open'), [deals]);
  const openPipelineValue = useMemo(
    () => activeDeals.reduce((sum, d) => sum + d.value, 0),
    [activeDeals]
  );
  const convertedLeads = useMemo(
    () => leads.filter((l) => l.status === 'converted').length,
    [leads]
  );
  const conversionRate = useMemo(() => {
    if (leads.length === 0) return 0;
    return Math.round((convertedLeads / leads.length) * 100);
  }, [leads.length, convertedLeads]);

  const upcomingTasks = useMemo(
    () => tasks.filter((t) => !t.completed).slice(0, 6),
    [tasks]
  );

  if (loading) {
    return <LoadingScreen message="Loading CRM overview…" />;
  }

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-cl-text-primary">CRM</h1>
        <p className="text-sm text-cl-text-secondary mt-1">
          Customer relationships, leads, pipeline, and follow-ups for {currentWorkspace?.name}.
        </p>
      </div>

      <CrmSubnav />

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center gap-1.5">
              <Users className="h-4 w-4 text-cl-primary-deep" aria-hidden="true" />
              Total Contacts
            </CardDescription>
            <CardTitle className="text-2xl tabular-nums">{contacts.length}</CardTitle>
          </CardHeader>
          <CardContent className="pt-2 text-xs text-cl-text-secondary">
            <Link href={ROUTES.CRM.CONTACTS} className="text-cl-primary-deep hover:underline">
              Manage contacts
            </Link>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center gap-1.5">
              <UserCheck className="h-4 w-4 text-cl-primary-deep" aria-hidden="true" />
              Total Leads
            </CardDescription>
            <CardTitle className="text-2xl tabular-nums">{leads.length}</CardTitle>
          </CardHeader>
          <CardContent className="pt-2 flex items-center justify-between text-xs text-cl-text-secondary">
            <span>Conversion: {conversionRate}%</span>
            <Link href={ROUTES.CRM.LEADS} className="text-cl-primary-deep hover:underline">
              View leads
            </Link>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center gap-1.5">
              <Briefcase className="h-4 w-4 text-cl-primary-deep" aria-hidden="true" />
              Active Deals
            </CardDescription>
            <CardTitle className="text-2xl tabular-nums">{activeDeals.length}</CardTitle>
          </CardHeader>
          <CardContent className="pt-2 flex items-center justify-between text-xs text-cl-text-secondary">
            <span>Open value: {formatCurrency(openPipelineValue)}</span>
            <Link href={ROUTES.CRM.PIPELINE} className="text-cl-primary-deep hover:underline">
              Pipeline
            </Link>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center gap-1.5">
              <TrendingUp className="h-4 w-4 text-cl-primary-deep" aria-hidden="true" />
              Lead Conversion
            </CardDescription>
            <CardTitle className="text-2xl tabular-nums">{conversionRate}%</CardTitle>
          </CardHeader>
          <CardContent className="pt-2 text-xs text-cl-text-secondary">
            {convertedLeads} of {leads.length} leads converted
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
            {deals.length === 0 ? (
              <EmptyState
                icon={Briefcase}
                title="No deals in pipeline"
                description="Create your first deal to start tracking pipeline stages and revenue."
              />
            ) : (
              <div className="flex flex-col gap-4">
                {(() => {
                  const totalValue = deals.reduce((s, d) => s + d.value, 0);
                  const stageColors = [
                    'bg-cl-primary',
                    'bg-cl-primary-deep',
                    'bg-sky-500',
                    'bg-indigo-500',
                    'bg-emerald-500',
                    'bg-amber-500',
                    'bg-rose-500',
                  ];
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
                        {stages.map((stage, idx) => {
                          const stageValue = deals
                            .filter((d) => d.stage === stage.id)
                            .reduce((s, d) => s + d.value, 0);
                          const pct = totalValue > 0 ? (stageValue / totalValue) * 100 : 0;
                          if (pct <= 0) return null;
                          return (
                            <div
                              key={stage.id}
                              style={{ width: `${pct}%` }}
                              title={`${stage.label}: ${formatCurrency(stageValue)}`}
                              className={`${stageColors[idx % stageColors.length]} h-full transition-all duration-300`}
                            />
                          );
                        })}
                      </div>
                    </div>
                  );
                })()}

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  {stages.map((stage) => {
                    const stageDeals = deals.filter((d) => d.stage === stage.id);
                    const stageValue = stageDeals.reduce((s, d) => s + d.value, 0);
                    return (
                      <div
                        key={stage.id}
                        className="p-3 rounded-[var(--cl-radius-md)] border border-cl-border bg-cl-bg/40"
                      >
                        <p className="text-xs font-medium text-cl-text-secondary truncate">{stage.label}</p>
                        <p className="text-lg font-semibold text-cl-text-primary mt-0.5 tabular-nums">
                          {stageDeals.length}
                        </p>
                        <p className="text-xs text-cl-text-secondary mt-0.5 tabular-nums">
                          {formatCurrency(stageValue)}
                        </p>
                      </div>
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
              </CardTitle>
              <CardDescription>Open CRM tasks ordered by due date.</CardDescription>
            </div>
            <Link href={ROUTES.CRM.TASKS} className="text-xs font-medium text-cl-primary-deep hover:underline">
              All tasks
            </Link>
          </CardHeader>
          <CardContent>
            {upcomingTasks.length === 0 ? (
              <p className="text-sm text-cl-text-secondary py-4">No pending follow-up tasks.</p>
            ) : (
              <ul className="divide-y divide-cl-border">
                {upcomingTasks.map((t) => (
                  <li key={t.id} className="py-2.5 flex items-center justify-between gap-2 text-sm">
                    <span className="truncate font-medium text-cl-text-primary">{t.title}</span>
                    <Badge variant={t.priority === 'urgent' || t.priority === 'high' ? 'warning' : 'default'}>
                      {t.dueDate}
                    </Badge>
                  </li>
                ))}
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
            {interactions.length === 0 ? (
              <p className="text-sm text-cl-text-secondary py-4">No interactions recorded yet.</p>
            ) : (
              <ul className="divide-y divide-cl-border">
                {interactions.map((i) => (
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
