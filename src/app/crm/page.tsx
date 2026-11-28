'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  Activity,
  Award,
  Briefcase,
  Building2,
  CalendarDays,
  CheckSquare,
  LifeBuoy,
  TrendingUp,
  UserCheck,
  Users,
} from 'lucide-react';
import { CrmModuleGuard } from '@/components/crm/crm-module-guard';
import { CrmSubnav } from '@/components/crm/crm-subnav';
import { useCrmData } from '@/components/crm/crm-data-context';
import {
  DonutBreakdownChart,
  MonthlyRevenueChart,
  PipelineFunnelChart,
} from '@/components/crm/crm-charts';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Select } from '@/components/ui/select';
import { ErrorState } from '@/components/feedback/error-state';
import { LoadingScreen } from '@/components/feedback/loading-screen';
import { useAuth } from '@/lib/hooks/use-auth';
import { useWorkspace } from '@/lib/hooks/use-workspace';
import { ROUTES } from '@/lib/constants/routes';
import {
  calculateWeightedDealValue,
  formatCrmCurrency,
  getStageProbability,
  getTodayYmd,
  isTaskOverdue,
  isTicketSlaBreached,
  type DealStage,
} from '@/lib/types/crm';
import { formatDateTime, formatRelativeTime } from '@/lib/utils/format';

const STAGE_COLORS: Record<DealStage, string> = {
  new: '#818cf8',
  contacted: '#6366f1',
  qualified: '#4f46e5',
  proposal: '#3b82f6',
  negotiation: '#0ea5e9',
  won: '#16a34a',
  lost: '#ef4444',
};

const SOURCE_COLORS = [
  '#433bff',
  '#0ea5e9',
  '#16a34a',
  '#d97706',
  '#8b5cf6',
  '#ec4899',
  '#64748b',
];

function CrmDashboardInner() {
  const { user } = useAuth();
  const { currentWorkspace } = useWorkspace();
  const {
    accounts,
    contacts,
    leads,
    deals,
    tasks,
    meetings,
    tickets,
    crmActivities,
    stages,
    crmSettings,
    loading,
    error,
    refreshCrmData,
  } = useCrmData();

  const [dateRange, setDateRange] = useState<'all' | '30d' | '90d' | '365d'>('all');
  const [ownerScope, setOwnerScope] = useState<'all' | 'mine'>('all');
  const [nowRefMs, setNowRefMs] = useState<number>(() => Date.now());

  const currency = crmSettings.currency;
  const fmtCurrency = (v: number) => formatCrmCurrency(v, currency);
  const currentUid = user?.uid ?? null;

  const cutoffMs = useMemo(() => {
    if (dateRange === 'all') return null;
    const days = dateRange === '30d' ? 30 : dateRange === '90d' ? 90 : 365;
    return nowRefMs - days * 24 * 60 * 60 * 1000;
  }, [dateRange, nowRefMs]);

  const scopedContacts = useMemo(
    () =>
      contacts.filter((c) => {
        if (cutoffMs && c.createdAt.getTime() < cutoffMs) return false;
        if (ownerScope === 'mine' && currentUid && c.assignedTo !== currentUid && c.createdBy !== currentUid)
          return false;
        return true;
      }),
    [contacts, cutoffMs, ownerScope, currentUid]
  );

  const scopedAccounts = useMemo(
    () =>
      accounts.filter((a) => {
        if (cutoffMs && a.createdAt.getTime() < cutoffMs) return false;
        if (ownerScope === 'mine' && currentUid && a.assignedTo !== currentUid && a.createdBy !== currentUid)
          return false;
        return true;
      }),
    [accounts, cutoffMs, ownerScope, currentUid]
  );

  const scopedLeads = useMemo(
    () =>
      leads.filter((l) => {
        if (cutoffMs && l.createdAt.getTime() < cutoffMs) return false;
        if (ownerScope === 'mine' && currentUid && l.assignedTo !== currentUid && l.createdBy !== currentUid)
          return false;
        return true;
      }),
    [leads, cutoffMs, ownerScope, currentUid]
  );

  const scopedDeals = useMemo(
    () =>
      deals.filter((d) => {
        if (cutoffMs && d.createdAt.getTime() < cutoffMs) return false;
        if (ownerScope === 'mine' && currentUid && d.assignedTo !== currentUid && d.createdBy !== currentUid)
          return false;
        return true;
      }),
    [deals, cutoffMs, ownerScope, currentUid]
  );

  const scopedTickets = useMemo(
    () =>
      tickets.filter((t) => {
        if (cutoffMs && t.createdAt.getTime() < cutoffMs) return false;
        if (ownerScope === 'mine' && currentUid && t.assignedTo !== currentUid && t.createdBy !== currentUid)
          return false;
        return true;
      }),
    [tickets, cutoffMs, ownerScope, currentUid]
  );

  const openDeals = useMemo(() => scopedDeals.filter((d) => d.status === 'open'), [scopedDeals]);
  const wonDeals = useMemo(() => scopedDeals.filter((d) => d.status === 'won'), [scopedDeals]);
  const lostDeals = useMemo(() => scopedDeals.filter((d) => d.status === 'lost'), [scopedDeals]);

  const openPipelineValue = useMemo(
    () => openDeals.reduce((sum, d) => sum + d.value, 0),
    [openDeals]
  );
  const weightedPipelineValue = useMemo(
    () => openDeals.reduce((sum, d) => sum + calculateWeightedDealValue(d, stages), 0),
    [openDeals, stages]
  );
  const wonRevenue = useMemo(() => wonDeals.reduce((sum, d) => sum + d.value, 0), [wonDeals]);
  const closedCount = wonDeals.length + lostDeals.length;
  const winRate = closedCount > 0 ? Math.round((wonDeals.length / closedCount) * 100) : 0;

  const convertedLeads = useMemo(
    () => scopedLeads.filter((l) => l.status === 'converted').length,
    [scopedLeads]
  );
  const leadConversionRate =
    scopedLeads.length > 0 ? Math.round((convertedLeads / scopedLeads.length) * 100) : 0;

  const openTickets = useMemo(
    () => scopedTickets.filter((t) => t.status !== 'resolved' && t.status !== 'closed'),
    [scopedTickets]
  );
  const breachedTicketsCount = useMemo(
    () => openTickets.filter((t) => isTicketSlaBreached(t)).length,
    [openTickets]
  );

  const todayYmd = getTodayYmd();
  const openTasks = useMemo(
    () =>
      tasks.filter((t) => {
        if (t.completed) return false;
        if (ownerScope === 'mine' && currentUid && t.assignedTo !== currentUid && t.createdBy !== currentUid)
          return false;
        return true;
      }),
    [tasks, ownerScope, currentUid]
  );
  const overdueTasksCount = useMemo(
    () => openTasks.filter((t) => isTaskOverdue(t, todayYmd)).length,
    [openTasks, todayYmd]
  );

  const upcomingMeetings = useMemo(
    () =>
      meetings
        .filter((m) => m.status === 'scheduled' && m.endAt.getTime() >= nowRefMs - 3600_000)
        .slice(0, 5),
    [meetings, nowRefMs]
  );

  const funnelData = useMemo(
    () =>
      stages.map((s) => {
        const list = scopedDeals.filter((d) => d.stage === s.id);
        return {
          id: s.id,
          label: s.label,
          count: list.length,
          value: list.reduce((sum, d) => sum + d.value, 0),
          weightedValue: list.reduce((sum, d) => sum + calculateWeightedDealValue(d, stages), 0),
          probability: getStageProbability(s.id, stages),
          color: STAGE_COLORS[s.id] ?? '#433bff',
        };
      }),
    [stages, scopedDeals]
  );

  const monthlyRevenueData = useMemo(() => {
    const monthsMap = new Map<string, { label: string; wonValue: number; openValue: number; sortKey: string }>();
    const base = new Date(nowRefMs);
    for (let offset = -2; offset <= 3; offset++) {
      const d = new Date(base.getFullYear(), base.getMonth() + offset, 1);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      const label = d.toLocaleDateString('en-US', { month: 'short', year: '2-digit' });
      monthsMap.set(key, { label, wonValue: 0, openValue: 0, sortKey: key });
    }

    for (const deal of scopedDeals) {
      let ym = '';
      if (deal.expectedCloseDate && /^\d{4}-\d{2}/.test(deal.expectedCloseDate)) {
        ym = deal.expectedCloseDate.slice(0, 7);
      } else {
        const dt = deal.updatedAt;
        ym = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`;
      }
      const bucket = monthsMap.get(ym);
      if (!bucket) continue;
      if (deal.status === 'won') bucket.wonValue += deal.value;
      if (deal.status === 'open') bucket.openValue += deal.value;
    }

    return Array.from(monthsMap.values()).sort((a, b) => a.sortKey.localeCompare(b.sortKey));
  }, [scopedDeals, nowRefMs]);

  const leadSourceSlices = useMemo(() => {
    const counts = new Map<string, number>();
    for (const l of scopedLeads) {
      counts.set(l.source, (counts.get(l.source) ?? 0) + 1);
    }
    return Array.from(counts.entries()).map(([label, value], i) => ({
      label,
      value,
      color: SOURCE_COLORS[i % SOURCE_COLORS.length],
    }));
  }, [scopedLeads]);

  const topAccounts = useMemo(() => {
    const pipelineByAcc = new Map<string, number>();
    for (const d of openDeals) {
      if (d.accountId) {
        pipelineByAcc.set(d.accountId, (pipelineByAcc.get(d.accountId) ?? 0) + d.value);
      }
    }
    return [...scopedAccounts]
      .sort((a, b) => (pipelineByAcc.get(b.id) ?? 0) - (pipelineByAcc.get(a.id) ?? 0))
      .slice(0, 5)
      .map((acc) => ({
        account: acc,
        openValue: pipelineByAcc.get(acc.id) ?? 0,
      }));
  }, [scopedAccounts, openDeals]);

  if (loading) {
    return <LoadingScreen message="Loading Sales & Service Console…" />;
  }

  if (error) {
    return (
      <div className="flex flex-col gap-6">
        <CrmSubnav />
        <ErrorState
          title="Unable to load CRM console"
          message={error}
          onRetry={() => void refreshCrmData(true)}
        />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-cl-text-primary">
            Sales & Service Console
          </h1>
          <p className="text-sm text-cl-text-secondary mt-1">
            Live revenue pipeline, customer accounts, support cases, and team activity for{' '}
            <span className="font-medium text-cl-text-primary">{currentWorkspace?.name}</span>.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="w-40">
            <Select
              aria-label="Record scope"
              value={ownerScope}
              onChange={(e) => setOwnerScope(e.target.value as 'all' | 'mine')}
              options={[
                { value: 'all', label: 'All team records' },
                { value: 'mine', label: 'My records' },
              ]}
            />
          </div>
          <div className="w-40">
            <Select
              aria-label="Date range"
              value={dateRange}
              onChange={(e) => {
                setDateRange(e.target.value as 'all' | '30d' | '90d' | '365d');
                setNowRefMs(Date.now());
              }}
              options={[
                { value: 'all', label: 'All time' },
                { value: '30d', label: 'Last 30 days' },
                { value: '90d', label: 'Last 90 days' },
                { value: '365d', label: 'Last 12 months' },
              ]}
            />
          </div>
        </div>
      </div>

      <CrmSubnav />

      {/* Enterprise KPI Ribbon */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-6 gap-4">
        <Card padding="sm">
          <p className="text-xs text-cl-text-secondary flex items-center gap-1.5">
            <Briefcase className="h-3.5 w-3.5 text-cl-primary-deep" />
            Open Pipeline
          </p>
          <p className="text-xl font-semibold text-cl-text-primary mt-1 tabular-nums">
            {fmtCurrency(openPipelineValue)}
          </p>
          <p className="text-[11px] text-cl-text-secondary mt-1 flex items-center justify-between">
            <span>Weighted: {fmtCurrency(weightedPipelineValue)}</span>
            <Link href={ROUTES.CRM.PIPELINE} className="text-cl-primary-deep hover:underline">
              Board
            </Link>
          </p>
        </Card>

        <Card padding="sm">
          <p className="text-xs text-cl-text-secondary flex items-center gap-1.5">
            <Award className="h-3.5 w-3.5 text-cl-success" />
            Closed Won
          </p>
          <p className="text-xl font-semibold text-cl-text-primary mt-1 tabular-nums">
            {fmtCurrency(wonRevenue)}
          </p>
          <p className="text-[11px] text-cl-text-secondary mt-1 flex items-center justify-between">
            <span>
              {wonDeals.length} won · {winRate}% win rate
            </span>
            <Link href={ROUTES.CRM.DEALS} className="text-cl-primary-deep hover:underline">
              Deals
            </Link>
          </p>
        </Card>

        <Card padding="sm">
          <p className="text-xs text-cl-text-secondary flex items-center gap-1.5">
            <UserCheck className="h-3.5 w-3.5 text-cl-primary-deep" />
            Leads
          </p>
          <p className="text-xl font-semibold text-cl-text-primary mt-1 tabular-nums">
            {scopedLeads.length}
          </p>
          <p className="text-[11px] text-cl-text-secondary mt-1 flex items-center justify-between">
            <span>{leadConversionRate}% converted</span>
            <Link href={ROUTES.CRM.LEADS} className="text-cl-primary-deep hover:underline">
              Queue
            </Link>
          </p>
        </Card>

        <Card padding="sm">
          <p className="text-xs text-cl-text-secondary flex items-center gap-1.5">
            <Building2 className="h-3.5 w-3.5 text-cl-primary-deep" />
            Accounts & Contacts
          </p>
          <p className="text-xl font-semibold text-cl-text-primary mt-1 tabular-nums">
            {scopedAccounts.length} <span className="text-sm font-normal text-cl-text-secondary">/ {scopedContacts.length}</span>
          </p>
          <p className="text-[11px] text-cl-text-secondary mt-1 flex items-center justify-between">
            <span>{scopedAccounts.filter((a) => a.status === 'customer').length} customers</span>
            <Link href={ROUTES.CRM.ACCOUNTS} className="text-cl-primary-deep hover:underline">
              Accounts
            </Link>
          </p>
        </Card>

        <Card padding="sm">
          <p className="text-xs text-cl-text-secondary flex items-center gap-1.5">
            <LifeBuoy className="h-3.5 w-3.5 text-cl-warning" />
            Support Cases
          </p>
          <p className="text-xl font-semibold text-cl-text-primary mt-1 tabular-nums">
            {openTickets.length}
          </p>
          <p className="text-[11px] text-cl-text-secondary mt-1 flex items-center justify-between">
            <span className={breachedTicketsCount > 0 ? 'text-cl-error font-medium' : undefined}>
              {breachedTicketsCount > 0 ? `${breachedTicketsCount} SLA breach` : 'SLA healthy'}
            </span>
            <Link href={ROUTES.CRM.SUPPORT} className="text-cl-primary-deep hover:underline">
              Cases
            </Link>
          </p>
        </Card>

        <Card padding="sm">
          <p className="text-xs text-cl-text-secondary flex items-center gap-1.5">
            <CheckSquare className="h-3.5 w-3.5 text-cl-primary-deep" />
            Tasks & Meetings
          </p>
          <p className="text-xl font-semibold text-cl-text-primary mt-1 tabular-nums">
            {openTasks.length} <span className="text-sm font-normal text-cl-text-secondary">/ {upcomingMeetings.length}</span>
          </p>
          <p className="text-[11px] text-cl-text-secondary mt-1 flex items-center justify-between">
            <span className={overdueTasksCount > 0 ? 'text-cl-error font-medium' : undefined}>
              {overdueTasksCount} overdue
            </span>
            <Link href={ROUTES.CRM.CALENDAR} className="text-cl-primary-deep hover:underline">
              Calendar
            </Link>
          </p>
        </Card>
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <Card padding="lg" className="lg:col-span-6">
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle className="flex items-center gap-2">
                <TrendingUp className="h-4 w-4 text-cl-primary-deep" />
                Pipeline Funnel by Stage
              </CardTitle>
              <CardDescription>Deal counts, total value, and win probability weights.</CardDescription>
            </div>
            <Link href={ROUTES.CRM.REPORTS} className="text-xs font-medium text-cl-primary-deep hover:underline">
              Full reports
            </Link>
          </CardHeader>
          <CardContent>
            <PipelineFunnelChart data={funnelData} formatCurrency={fmtCurrency} />
          </CardContent>
        </Card>

        <Card padding="lg" className="lg:col-span-6">
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle>Revenue & Close Forecast</CardTitle>
              <CardDescription>Closed Won vs Open expected close volume by month.</CardDescription>
            </div>
            <Link href={ROUTES.CRM.DEALS} className="text-xs font-medium text-cl-primary-deep hover:underline">
              All deals
            </Link>
          </CardHeader>
          <CardContent>
            <MonthlyRevenueChart data={monthlyRevenueData} formatCurrency={fmtCurrency} />
          </CardContent>
        </Card>
      </div>

      {/* Workbench Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Key Accounts + Lead Sources */}
        <div className="lg:col-span-4 flex flex-col gap-6">
          <Card padding="lg">
            <CardHeader className="flex flex-row items-center justify-between">
              <div>
                <CardTitle className="text-sm">Key Accounts</CardTitle>
                <CardDescription className="text-xs">Ranked by open pipeline value</CardDescription>
              </div>
              <Link href={ROUTES.CRM.ACCOUNTS} className="text-xs font-medium text-cl-primary-deep hover:underline">
                All
              </Link>
            </CardHeader>
            <CardContent>
              {topAccounts.length === 0 ? (
                <p className="text-xs text-cl-text-secondary py-3">
                  No accounts yet. Create an account or convert a qualified lead.
                </p>
              ) : (
                <ul className="divide-y divide-cl-border">
                  {topAccounts.map(({ account, openValue }) => (
                    <li key={account.id} className="py-2.5 flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <Link
                          href={`${ROUTES.CRM.ACCOUNTS}?id=${account.id}`}
                          className="text-sm font-medium text-cl-text-primary hover:text-cl-primary-deep truncate block"
                        >
                          {account.name}
                        </Link>
                        <p className="text-xs text-cl-text-secondary truncate">
                          {account.industry || account.accountTier} · {account.status}
                        </p>
                      </div>
                      <span className="text-xs font-semibold text-cl-primary-deep tabular-nums shrink-0">
                        {fmtCurrency(openValue)}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>

          <Card padding="lg">
            <CardHeader>
              <CardTitle className="text-sm flex items-center gap-2">
                <Users className="h-4 w-4 text-cl-primary-deep" />
                Lead Source Breakdown
              </CardTitle>
              <CardDescription className="text-xs">
                {convertedLeads} of {scopedLeads.length} leads converted ({leadConversionRate}%)
              </CardDescription>
            </CardHeader>
            <CardContent>
              <DonutBreakdownChart
                slices={leadSourceSlices}
                centerLabel="Total Leads"
                centerValue={scopedLeads.length}
              />
            </CardContent>
          </Card>
        </div>

        {/* Center: Recent CRM Activity Stream */}
        <div className="lg:col-span-4 flex flex-col gap-6">
          <Card padding="lg">
            <CardHeader className="flex flex-row items-center justify-between">
              <div>
                <CardTitle className="text-sm flex items-center gap-2">
                  <Activity className="h-4 w-4 text-cl-primary-deep" />
                  Live CRM Activity
                </CardTitle>
                <CardDescription className="text-xs">Calls, emails, stage changes & updates</CardDescription>
              </div>
              <Link href={ROUTES.CRM.ACTIVITIES} className="text-xs font-medium text-cl-primary-deep hover:underline">
                View all
              </Link>
            </CardHeader>
            <CardContent>
              {crmActivities.length === 0 ? (
                <p className="text-xs text-cl-text-secondary py-4">
                  No CRM activities recorded yet. Interactions and changes appear here in real time.
                </p>
              ) : (
                <ul className="divide-y divide-cl-border">
                  {crmActivities.slice(0, 7).map((act) => (
                    <li key={act.id} className="py-2.5 flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-cl-text-primary truncate">{act.subject}</p>
                        <p className="text-xs text-cl-text-secondary capitalize truncate">
                          {act.activityType.replace('_', ' ')} · {act.entityType}: {act.entityName}
                        </p>
                      </div>
                      <span className="text-[11px] text-cl-text-secondary shrink-0">
                        {formatRelativeTime(act.occurredAt)}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Right: Today's Agenda (Meetings & Tasks) */}
        <div className="lg:col-span-4 flex flex-col gap-6">
          <Card padding="lg">
            <CardHeader className="flex flex-row items-center justify-between">
              <div>
                <CardTitle className="text-sm flex items-center gap-2">
                  <CalendarDays className="h-4 w-4 text-cl-primary-deep" />
                  Upcoming Meetings
                </CardTitle>
                <CardDescription className="text-xs">Scheduled customer & team sessions</CardDescription>
              </div>
              <Link href={ROUTES.CRM.CALENDAR} className="text-xs font-medium text-cl-primary-deep hover:underline">
                Calendar
              </Link>
            </CardHeader>
            <CardContent>
              {upcomingMeetings.length === 0 ? (
                <p className="text-xs text-cl-text-secondary py-3">No upcoming scheduled meetings.</p>
              ) : (
                <ul className="divide-y divide-cl-border">
                  {upcomingMeetings.map((m) => (
                    <li key={m.id} className="py-2.5 flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-cl-text-primary truncate">{m.title}</p>
                        <p className="text-xs text-cl-text-secondary truncate">
                          {m.accountName || m.contactName || m.meetingType.replace('_', ' ')}
                        </p>
                      </div>
                      <Badge variant="primary" className="shrink-0">
                        {formatDateTime(m.startAt)}
                      </Badge>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>

          <Card padding="lg">
            <CardHeader className="flex flex-row items-center justify-between">
              <div>
                <CardTitle className="text-sm flex items-center gap-2">
                  <CheckSquare className="h-4 w-4 text-cl-primary-deep" />
                  Priority Follow-Ups
                  {overdueTasksCount > 0 && <Badge variant="error">{overdueTasksCount} overdue</Badge>}
                </CardTitle>
                <CardDescription className="text-xs">Open tasks ordered by due date</CardDescription>
              </div>
              <Link href={ROUTES.CRM.TASKS} className="text-xs font-medium text-cl-primary-deep hover:underline">
                All tasks
              </Link>
            </CardHeader>
            <CardContent>
              {openTasks.length === 0 ? (
                <p className="text-xs text-cl-text-secondary py-3">No open follow-up tasks.</p>
              ) : (
                <ul className="divide-y divide-cl-border">
                  {openTasks.slice(0, 6).map((t) => {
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
                          className="shrink-0"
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
