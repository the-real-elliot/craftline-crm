'use client';

import { useMemo, useState } from 'react';
import { Award, BarChart3, LifeBuoy, TrendingUp, Users } from 'lucide-react';
import { CrmModuleGuard } from '@/components/crm/crm-module-guard';
import { CrmSubnav } from '@/components/crm/crm-subnav';
import { useCrmData } from '@/components/crm/crm-data-context';
import {
  DonutBreakdownChart,
  MonthlyRevenueChart,
  PipelineFunnelChart,
} from '@/components/crm/crm-charts';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Select } from '@/components/ui/select';
import { DocumentsButton } from '@/components/ui/documents-button';
import { ErrorState } from '@/components/feedback/error-state';
import { LoadingScreen } from '@/components/feedback/loading-screen';
import {
  calculateWeightedDealValue,
  formatCrmCurrency,
  getStageProbability,
  isTicketSlaBreached,
  type DealStage,
} from '@/lib/types/crm';
import { downloadCsvFile } from '@/lib/utils/csv';

const STAGE_COLORS: Record<DealStage, string> = {
  new: '#818cf8',
  contacted: '#6366f1',
  qualified: '#4f46e5',
  proposal: '#3b82f6',
  negotiation: '#0ea5e9',
  won: '#16a34a',
  lost: '#ef4444',
};

const PALETTE = ['#433bff', '#0ea5e9', '#16a34a', '#d97706', '#8b5cf6', '#ef4444'];

function ReportsInner() {
  const {
    leads,
    deals,
    tickets,
    tasks,
    meetings,
    members,
    stages,
    crmSettings,
    loading,
    error,
    refreshCrmData,
  } = useCrmData();

  const [dateRange, setDateRange] = useState<'all' | '30d' | '90d' | '365d'>('all');
  const [nowRefMs, setNowRefMs] = useState(() => Date.now());
  const fmtCurrency = (v: number) => formatCrmCurrency(v, crmSettings.currency);

  const cutoffMs = useMemo(() => {
    if (dateRange === 'all') return null;
    const days = dateRange === '30d' ? 30 : dateRange === '90d' ? 90 : 365;
    return nowRefMs - days * 24 * 60 * 60 * 1000;
  }, [dateRange, nowRefMs]);

  const scopedDeals = useMemo(
    () => (cutoffMs ? deals.filter((d) => d.createdAt.getTime() >= cutoffMs) : deals),
    [deals, cutoffMs]
  );
  const scopedLeads = useMemo(
    () => (cutoffMs ? leads.filter((l) => l.createdAt.getTime() >= cutoffMs) : leads),
    [leads, cutoffMs]
  );
  const scopedTickets = useMemo(
    () => (cutoffMs ? tickets.filter((t) => t.createdAt.getTime() >= cutoffMs) : tickets),
    [tickets, cutoffMs]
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

  const revenueSummary = useMemo(() => {
    const won = scopedDeals.filter((d) => d.status === 'won');
    const lost = scopedDeals.filter((d) => d.status === 'lost');
    const open = scopedDeals.filter((d) => d.status === 'open');
    const wonVal = won.reduce((s, d) => s + d.value, 0);
    const openVal = open.reduce((s, d) => s + d.value, 0);
    const weightedVal = open.reduce((s, d) => s + calculateWeightedDealValue(d, stages), 0);
    const avgDeal = won.length > 0 ? Math.round(wonVal / won.length) : 0;
    const winRate =
      won.length + lost.length > 0 ? Math.round((won.length / (won.length + lost.length)) * 100) : 0;
    return { wonCount: won.length, lostCount: lost.length, wonVal, openVal, weightedVal, avgDeal, winRate };
  }, [scopedDeals, stages]);

  const monthlyRevenueData = useMemo(() => {
    const map = new Map<string, { label: string; wonValue: number; openValue: number; sortKey: string }>();
    const base = new Date(nowRefMs);
    for (let offset = -3; offset <= 2; offset++) {
      const d = new Date(base.getFullYear(), base.getMonth() + offset, 1);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      map.set(key, {
        label: d.toLocaleDateString('en-US', { month: 'short', year: '2-digit' }),
        wonValue: 0,
        openValue: 0,
        sortKey: key,
      });
    }
    for (const deal of scopedDeals) {
      const ym =
        deal.expectedCloseDate && /^\d{4}-\d{2}/.test(deal.expectedCloseDate)
          ? deal.expectedCloseDate.slice(0, 7)
          : `${deal.updatedAt.getFullYear()}-${String(deal.updatedAt.getMonth() + 1).padStart(2, '0')}`;
      const b = map.get(ym);
      if (!b) continue;
      if (deal.status === 'won') b.wonValue += deal.value;
      if (deal.status === 'open') b.openValue += deal.value;
    }
    return Array.from(map.values()).sort((a, b) => a.sortKey.localeCompare(b.sortKey));
  }, [scopedDeals, nowRefMs]);

  const leadAttribution = useMemo(() => {
    const bySource = new Map<string, { total: number; qualified: number; converted: number }>();
    for (const l of scopedLeads) {
      const curr = bySource.get(l.source) ?? { total: 0, qualified: 0, converted: 0 };
      curr.total += 1;
      if (l.status === 'qualified') curr.qualified += 1;
      if (l.status === 'converted') curr.converted += 1;
      bySource.set(l.source, curr);
    }
    return Array.from(bySource.entries()).map(([source, stats]) => ({
      source,
      ...stats,
      conversionPct: stats.total > 0 ? Math.round((stats.converted / stats.total) * 100) : 0,
    }));
  }, [scopedLeads]);

  const ticketPrioritySlices = useMemo(() => {
    const counts = new Map<string, number>();
    for (const t of scopedTickets) {
      counts.set(t.priority, (counts.get(t.priority) ?? 0) + 1);
    }
    return Array.from(counts.entries()).map(([label, value], i) => ({
      label,
      value,
      color: PALETTE[i % PALETTE.length],
    }));
  }, [scopedTickets]);

  const ticketSlaSummary = useMemo(() => {
    const resolved = scopedTickets.filter((t) => t.status === 'resolved' || t.status === 'closed');
    const breached = scopedTickets.filter((t) => isTicketSlaBreached(t));
    const avgResHours =
      resolved.length > 0
        ? Math.round(
            resolved.reduce((sum, t) => {
              const end = t.resolvedAt ? t.resolvedAt.getTime() : t.updatedAt.getTime();
              return sum + Math.max(0, end - t.createdAt.getTime());
            }, 0) /
              resolved.length /
              3600_000
          )
        : 0;
    return {
      total: scopedTickets.length,
      resolved: resolved.length,
      breached: breached.length,
      avgResHours,
    };
  }, [scopedTickets]);

  const repPerformance = useMemo(() => {
    return members.map((m) => {
      const repDeals = scopedDeals.filter((d) => d.assignedTo === m.userId);
      const repWon = repDeals.filter((d) => d.status === 'won');
      const repOpen = repDeals.filter((d) => d.status === 'open');
      const repLeads = scopedLeads.filter((l) => l.assignedTo === m.userId);
      const repTasksDone = tasks.filter((t) => t.assignedTo === m.userId && t.completed).length;
      const repMeetings = meetings.filter((mt) => mt.assignedTo === m.userId).length;
      const repTickets = scopedTickets.filter((tk) => tk.assignedTo === m.userId).length;

      return {
        member: m,
        wonValue: repWon.reduce((s, d) => s + d.value, 0),
        openValue: repOpen.reduce((s, d) => s + d.value, 0),
        wonCount: repWon.length,
        leadsCount: repLeads.length,
        tasksDone: repTasksDone,
        meetingsCount: repMeetings,
        ticketsCount: repTickets,
      };
    });
  }, [members, scopedDeals, scopedLeads, tasks, meetings, scopedTickets]);

  function handleExportReport() {
    downloadCsvFile(
      'craftline-crm-rep-report.csv',
      ['Team Member', 'Role', 'Won Revenue', 'Won Deals', 'Open Pipeline', 'Leads', 'Tasks Completed', 'Meetings', 'Support Cases'],
      repPerformance.map((r) => [
        r.member.displayName || r.member.email,
        r.member.role,
        r.wonValue,
        r.wonCount,
        r.openValue,
        r.leadsCount,
        r.tasksDone,
        r.meetingsCount,
        r.ticketsCount,
      ])
    );
  }

  if (loading) {
    return <LoadingScreen message="Calculating CRM analytics…" />;
  }

  if (error) {
    return (
      <div className="flex flex-col gap-6">
        <CrmSubnav />
        <ErrorState
          title="Unable to load reports"
          message={error}
          onRetry={() => void refreshCrmData(true)}
        />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-cl-text-primary">
            Reports & Analytics
          </h1>
          <p className="text-sm text-cl-text-secondary mt-1">
            Real-time pipeline conversion, revenue forecasts, rep leaderboard, and SLA metrics.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div className="w-44">
            <Select
              aria-label="Report date range"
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
          {repPerformance.length > 0 && (
            <DocumentsButton onClick={handleExportReport}>Export CSV</DocumentsButton>
          )}
        </div>
      </div>

      <CrmSubnav />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <Card padding="sm">
          <p className="text-xs text-cl-text-secondary">Closed Won Revenue</p>
          <p className="text-xl font-semibold text-cl-success mt-1 tabular-nums">
            {fmtCurrency(revenueSummary.wonVal)}
          </p>
          <p className="text-xs text-cl-text-secondary mt-1">{revenueSummary.wonCount} deals won</p>
        </Card>
        <Card padding="sm">
          <p className="text-xs text-cl-text-secondary">Win Rate</p>
          <p className="text-xl font-semibold text-cl-text-primary mt-1 tabular-nums">
            {revenueSummary.winRate}%
          </p>
          <p className="text-xs text-cl-text-secondary mt-1">
            {revenueSummary.wonCount} won / {revenueSummary.lostCount} lost
          </p>
        </Card>
        <Card padding="sm">
          <p className="text-xs text-cl-text-secondary">Average Won Deal</p>
          <p className="text-xl font-semibold text-cl-text-primary mt-1 tabular-nums">
            {fmtCurrency(revenueSummary.avgDeal)}
          </p>
          <p className="text-xs text-cl-text-secondary mt-1">
            Weighted open: {fmtCurrency(revenueSummary.weightedVal)}
          </p>
        </Card>
        <Card padding="sm">
          <p className="text-xs text-cl-text-secondary">Support Resolution</p>
          <p className="text-xl font-semibold text-cl-text-primary mt-1 tabular-nums">
            {ticketSlaSummary.avgResHours}h avg
          </p>
          <p className="text-xs text-cl-text-secondary mt-1">
            {ticketSlaSummary.resolved}/{ticketSlaSummary.total} resolved · {ticketSlaSummary.breached} SLA breach
          </p>
        </Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <Card padding="lg" className="lg:col-span-6">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <TrendingUp className="h-4 w-4 text-cl-primary-deep" />
              Sales Funnel & Weighted Value
            </CardTitle>
            <CardDescription>Stage distribution across configured win probabilities.</CardDescription>
          </CardHeader>
          <CardContent>
            <PipelineFunnelChart data={funnelData} formatCurrency={fmtCurrency} />
          </CardContent>
        </Card>

        <Card padding="lg" className="lg:col-span-6">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <BarChart3 className="h-4 w-4 text-cl-primary-deep" />
              Monthly Revenue Forecast
            </CardTitle>
            <CardDescription>Closed Won vs Open pipeline closing timeline.</CardDescription>
          </CardHeader>
          <CardContent>
            <MonthlyRevenueChart data={monthlyRevenueData} formatCurrency={fmtCurrency} />
          </CardContent>
        </Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <Card padding="lg" className="lg:col-span-7">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Users className="h-4 w-4 text-cl-primary-deep" />
              Lead Source Attribution
            </CardTitle>
            <CardDescription>Acquisition channels ranked by lead volume and conversion.</CardDescription>
          </CardHeader>
          <CardContent>
            {leadAttribution.length === 0 ? (
              <p className="text-xs text-cl-text-secondary py-6 text-center">No leads in this date range.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead className="border-b border-cl-border text-xs text-cl-text-secondary">
                    <tr>
                      <th className="py-2 font-medium">Source</th>
                      <th className="py-2 font-medium text-right">Total</th>
                      <th className="py-2 font-medium text-right">Qualified</th>
                      <th className="py-2 font-medium text-right">Converted</th>
                      <th className="py-2 font-medium text-right">Conv. Rate</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-cl-border">
                    {leadAttribution.map((row) => (
                      <tr key={row.source}>
                        <td className="py-2.5 font-medium text-cl-text-primary capitalize">{row.source}</td>
                        <td className="py-2.5 text-right tabular-nums">{row.total}</td>
                        <td className="py-2.5 text-right tabular-nums">{row.qualified}</td>
                        <td className="py-2.5 text-right tabular-nums">{row.converted}</td>
                        <td className="py-2.5 text-right tabular-nums font-medium text-cl-primary-deep">
                          {row.conversionPct}%
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>

        <Card padding="lg" className="lg:col-span-5">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <LifeBuoy className="h-4 w-4 text-cl-warning" />
              Support Case Priority Mix
            </CardTitle>
            <CardDescription>Distribution of customer service cases by urgency.</CardDescription>
          </CardHeader>
          <CardContent>
            <DonutBreakdownChart
              slices={ticketPrioritySlices}
              centerLabel="Total Cases"
              centerValue={scopedTickets.length}
            />
          </CardContent>
        </Card>
      </div>

      {/* Rep Performance Leaderboard */}
      <Card padding="lg">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Award className="h-4 w-4 text-cl-success" />
            Team Performance Leaderboard
          </CardTitle>
          <CardDescription>Pipeline, won revenue, tasks, meetings, and cases per team member.</CardDescription>
        </CardHeader>
        <CardContent>
          {repPerformance.length === 0 ? (
            <p className="text-xs text-cl-text-secondary py-4">No workspace members found.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="border-b border-cl-border text-xs text-cl-text-secondary">
                  <tr>
                    <th className="py-2 font-medium">Team Member</th>
                    <th className="py-2 font-medium">Role</th>
                    <th className="py-2 font-medium text-right">Won Revenue</th>
                    <th className="py-2 font-medium text-right">Open Pipeline</th>
                    <th className="py-2 font-medium text-right">Leads</th>
                    <th className="py-2 font-medium text-right">Tasks Done</th>
                    <th className="py-2 font-medium text-right">Meetings</th>
                    <th className="py-2 font-medium text-right">Cases</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-cl-border">
                  {repPerformance.map((r) => (
                    <tr key={r.member.id}>
                      <td className="py-2.5 font-medium text-cl-text-primary">
                        {r.member.displayName || r.member.email}
                      </td>
                      <td className="py-2.5 text-xs text-cl-text-secondary capitalize">{r.member.role}</td>
                      <td className="py-2.5 text-right font-semibold text-cl-success tabular-nums">
                        {fmtCurrency(r.wonValue)}
                      </td>
                      <td className="py-2.5 text-right tabular-nums">{fmtCurrency(r.openValue)}</td>
                      <td className="py-2.5 text-right tabular-nums">{r.leadsCount}</td>
                      <td className="py-2.5 text-right tabular-nums">{r.tasksDone}</td>
                      <td className="py-2.5 text-right tabular-nums">{r.meetingsCount}</td>
                      <td className="py-2.5 text-right tabular-nums">{r.ticketsCount}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

export default function CrmReportsPage() {
  return (
    <CrmModuleGuard>
      <ReportsInner />
    </CrmModuleGuard>
  );
}
