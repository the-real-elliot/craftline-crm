'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  Activity,
  BarChart3,
  Check,
  Code2,
  Copy,
  Eye,
  FlaskConical,
  Globe,
  MousePointerClick,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Trash2,
  TrendingDown,
  TrendingUp,
  Users,
} from 'lucide-react';
import { PlatformShell } from '@/components/layout/platform-shell';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog } from '@/components/ui/dialog';
import { Select } from '@/components/ui/select';
import { ErrorState } from '@/components/feedback/error-state';
import { LoadingScreen } from '@/components/feedback/loading-screen';
import { useToast } from '@/components/feedback/toast';
import { usePermissions } from '@/lib/hooks/use-permissions';
import { useWorkspace } from '@/lib/hooks/use-workspace';
import { ROUTES } from '@/lib/constants/routes';
import {
  buildDemoAnalyticsSummary,
  enumerateIsoDates,
  getDateRangeBounds,
} from '@/lib/analytics/analytics-core';
import {
  fetchWorkspaceAnalyticsSummary,
  purgeExpiredAnalyticsEvents,
} from '@/lib/services/analytics-service';
import { getWorkspaceBackendConfig } from '@/lib/services/backend-service';
import { getWorkspaceWebStudioProjects } from '@/lib/services/webstudio-service';
import type { WebStudioProject } from '@/lib/types/webstudio';
import type {
  AnalyticsBreakdownItem,
  AnalyticsHourlyAggregate,
  AnalyticsRangePreset,
  AnalyticsSummaryMetrics,
  AnalyticsTrendPoint,
} from '@/lib/types/platform-modules';

type ChartMetric = 'pageViews' | 'visitors' | 'sessions' | 'conversions';

function formatDuration(sec: number): string {
  if (sec < 60) return `${sec}s`;
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}m ${s}s`;
}

function DeltaPill({ delta }: { delta: number | null }) {
  if (delta === null) {
    return <span className="text-[11px] text-cl-text-secondary">No prior baseline</span>;
  }
  const positive = delta >= 0;
  return (
    <span
      className={`inline-flex items-center gap-0.5 text-[11px] font-medium ${
        positive ? 'text-cl-success' : 'text-cl-error'
      }`}
    >
      {positive ? <TrendingUp className="h-3 w-3" /> : <TrendingDown className="h-3 w-3" />}
      {positive ? `+${delta}%` : `${delta}%`} vs prior
    </span>
  );
}

function BreakdownCard({
  title,
  items,
  emptyLabel,
}: {
  title: string;
  items: AnalyticsBreakdownItem[];
  emptyLabel: string;
}) {
  return (
    <Card padding="md" className="flex flex-col">
      <CardHeader>
        <CardTitle className="text-sm">{title}</CardTitle>
      </CardHeader>
      <CardContent className="flex-1">
        {items.length === 0 ? (
          <p className="text-xs text-cl-text-secondary py-4 text-center">{emptyLabel}</p>
        ) : (
          <div className="space-y-2.5">
            {items.map((item) => (
              <div key={item.label} className="space-y-1">
                <div className="flex items-center justify-between text-xs gap-2">
                  <span className="font-medium text-cl-text-primary truncate">{item.label}</span>
                  <span className="text-cl-text-secondary shrink-0 tabular-nums">
                    {item.count.toLocaleString()} ({item.percent}%)
                  </span>
                </div>
                <div className="h-1.5 w-full rounded-full bg-cl-border/40 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-cl-primary-deep transition-all duration-300"
                    style={{ width: `${Math.max(4, Math.min(100, item.percent))}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function TrendChart({
  series,
  metric,
}: {
  series: AnalyticsTrendPoint[];
  metric: ChartMetric;
}) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const values = series.map((pt) => pt[metric]);
  const maxVal = Math.max(1, ...values);

  return (
    <div className="space-y-2">
      <div className="h-52 flex items-end gap-1.5 pt-6 pb-2 border-b border-cl-border relative">
        {series.map((pt, idx) => {
          const val = pt[metric];
          const heightPct = Math.max(val > 0 ? 6 : 2, Math.round((val / maxVal) * 100));
          const isHovered = hoveredIdx === idx;
          return (
            <div
              key={pt.date}
              className="flex-1 h-full flex flex-col justify-end items-center group relative"
              onMouseEnter={() => setHoveredIdx(idx)}
              onMouseLeave={() => setHoveredIdx(null)}
            >
              {isHovered && (
                <div className="absolute -top-2 z-10 px-2 py-1 rounded bg-cl-text-primary text-white text-[11px] font-medium whitespace-nowrap shadow-md pointer-events-none">
                  {pt.date}: {val.toLocaleString()}
                </div>
              )}
              <div
                className={`w-full max-w-[34px] rounded-t-md transition-all duration-200 ${
                  val > 0
                    ? isHovered
                      ? 'bg-cl-primary-hover'
                      : 'bg-cl-primary-deep/85'
                    : 'bg-cl-border/50'
                }`}
                style={{ height: `${heightPct}%` }}
              />
            </div>
          );
        })}
      </div>
      <div className="flex items-center justify-between text-[11px] text-cl-text-secondary">
        <span>{series[0]?.date ?? ''}</span>
        <span>{series[Math.floor(series.length / 2)]?.date ?? ''}</span>
        <span>{series[series.length - 1]?.date ?? ''}</span>
      </div>
    </div>
  );
}

export function AnalyticsDashboard() {
  const { currentOrganization, currentWorkspace } = useWorkspace();
  const { can } = usePermissions();
  const { addToast } = useToast();

  const workspaceId = currentWorkspace?.id ?? '';
  const organizationId = currentOrganization?.id ?? currentWorkspace?.organizationId ?? '';
  const canManage = can('modules:configure');

  const [projects, setProjects] = useState<WebStudioProject[]>([]);
  const [selectedSiteId, setSelectedSiteId] = useState<string>('all');
  const [preset, setPreset] = useState<AnalyticsRangePreset>('7d');
  const [customStart, setCustomStart] = useState('');
  const [customEnd, setCustomEnd] = useState('');
  const [chartMetric, setChartMetric] = useState<ChartMetric>('pageViews');
  const [demoMode, setDemoMode] = useState(false);

  const [liveSummary, setLiveSummary] = useState<AnalyticsSummaryMetrics | null>(null);
  const [hourlyBuckets, setHourlyBuckets] = useState<AnalyticsHourlyAggregate[]>([]);
  const [gatewayUrl, setGatewayUrl] = useState<string>('');
  const [retentionDays, setRetentionDays] = useState(30);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [snippetOpen, setSnippetOpen] = useState(false);
  const [consentRequiredFlag, setConsentRequiredFlag] = useState(false);
  const [respectDntFlag, setRespectDntFlag] = useState(true);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [purging, setPurging] = useState(false);

  const loadAnalyticsBundle = useCallback(async () => {
    if (!workspaceId || !organizationId) return null;
    const [projList, backendCfg, analyticsRes] = await Promise.all([
      getWorkspaceWebStudioProjects(workspaceId).catch(() => [] as WebStudioProject[]),
      getWorkspaceBackendConfig(workspaceId).catch(() => null),
      fetchWorkspaceAnalyticsSummary({
        organizationId,
        workspaceId,
        websiteId: selectedSiteId,
        preset,
        customStart,
        customEnd,
      }),
    ]);
    return { projList, backendCfg, analyticsRes };
  }, [workspaceId, organizationId, selectedSiteId, preset, customStart, customEnd]);

  const refreshData = useCallback(async () => {
    if (!workspaceId || !organizationId) return;
    setLoading(true);
    setError(null);
    try {
      const res = await loadAnalyticsBundle();
      if (res) {
        setProjects(res.projList);
        setGatewayUrl(
          res.backendCfg?.gatewayBaseUrl ||
            process.env.NEXT_PUBLIC_PLATFORM_GATEWAY_URL?.trim() ||
            ''
        );
        setRetentionDays(res.backendCfg?.analyticsRetentionDays ?? 30);
        setLiveSummary(res.analyticsRes.summary);
        setHourlyBuckets(res.analyticsRes.hourlyBuckets);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to load Web Analytics.';
      setError(
        msg.toLowerCase().includes('permission') || msg.toLowerCase().includes('insufficient')
          ? 'Firestore denied access to organization analytics collections. Local rules in firestore.rules must be deployed (or tested on Firebase Emulators) when authorized.'
          : msg
      );
    } finally {
      setLoading(false);
    }
  }, [workspaceId, organizationId, loadAnalyticsBundle]);

  useEffect(() => {
    if (!workspaceId || !organizationId) return;
    let active = true;
    loadAnalyticsBundle()
      .then((res) => {
        if (!active || !res) return;
        setProjects(res.projList);
        setGatewayUrl(
          res.backendCfg?.gatewayBaseUrl ||
            process.env.NEXT_PUBLIC_PLATFORM_GATEWAY_URL?.trim() ||
            ''
        );
        setRetentionDays(res.backendCfg?.analyticsRetentionDays ?? 30);
        setLiveSummary(res.analyticsRes.summary);
        setHourlyBuckets(res.analyticsRes.hourlyBuckets);
        setError(null);
        setLoading(false);
      })
      .catch((err) => {
        if (!active) return;
        const msg = err instanceof Error ? err.message : 'Unable to load Web Analytics.';
        setError(
          msg.toLowerCase().includes('permission') || msg.toLowerCase().includes('insufficient')
            ? 'Firestore denied access to organization analytics collections. Local rules in firestore.rules must be deployed (or tested on Firebase Emulators) when authorized.'
            : msg
        );
        setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [workspaceId, organizationId, loadAnalyticsBundle]);

  const displayedSummary = useMemo(() => {
    if (demoMode) {
      const bounds = getDateRangeBounds(preset, customStart, customEnd);
      return buildDemoAnalyticsSummary(enumerateIsoDates(bounds.startDate, bounds.endDate));
    }
    return liveSummary;
  }, [demoMode, liveSummary, preset, customStart, customEnd]);

  const targetSiteForSnippet = useMemo(() => {
    if (selectedSiteId !== 'all') {
      return projects.find((p) => p.id === selectedSiteId) ?? projects[0] ?? null;
    }
    return projects[0] ?? null;
  }, [selectedSiteId, projects]);

  const scriptSnippet = useMemo(() => {
    const siteToken = targetSiteForSnippet?.id ?? 'YOUR_WEBSITE_ID';
    const scriptOrigin =
      typeof window !== 'undefined' ? window.location.origin : 'https://craftline.site';
    const collectTarget = gatewayUrl
      ? `${gatewayUrl.replace(/\/+$/, '')}/v1/analytics/collect`
      : 'https://YOUR-CLOUDFLARE-GATEWAY.workers.dev/v1/analytics/collect';
    return `<script\n  src="${scriptOrigin}/craftline.js"\n  data-site-id="${siteToken}"\n  data-endpoint="${collectTarget}"${respectDntFlag ? '\n  data-respect-dnt="true"' : ''}${consentRequiredFlag ? '\n  data-consent-required="true"' : ''}\n  defer>\n</script>`;
  }, [targetSiteForSnippet, gatewayUrl, respectDntFlag, consentRequiredFlag]);

  const handleCopy = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey((c) => (c === key ? null : c)), 1800);
      addToast('success', 'Copied to clipboard.');
    } catch {
      addToast('error', 'Unable to access clipboard.');
    }
  };

  const handleRetentionPurge = async () => {
    if (!organizationId || !workspaceId) return;
    setPurging(true);
    try {
      const res = await purgeExpiredAnalyticsEvents({
        organizationId,
        workspaceId,
        retentionDays,
      });
      addToast(
        'success',
        `Retention cleanup scanned ${res.scannedCount} event docs and deleted ${res.deletedCount} expired entries.`
      );
    } catch (err) {
      addToast(
        'error',
        err instanceof Error ? err.message : 'Unable to execute retention cleanup.'
      );
    } finally {
      setPurging(false);
    }
  };

  if (loading && !demoMode) {
    return (
      <PlatformShell>
        <LoadingScreen message="Loading Web Analytics aggregates…" />
      </PlatformShell>
    );
  }

  if (error && !demoMode) {
    return (
      <PlatformShell>
        <div className="max-w-4xl mx-auto p-6 space-y-4">
          <ErrorState title="Unable to Load Analytics" message={error} onRetry={() => void refreshData()} />
          <div className="flex justify-center">
            <Button
              variant="secondary"
              icon={<FlaskConical className="h-4 w-4" />}
              onClick={() => setDemoMode(true)}
            >
              Open Demo Preview Mode (In-Memory Sample)
            </Button>
          </div>
        </div>
      </PlatformShell>
    );
  }

  const metrics = displayedSummary;

  return (
    <PlatformShell>
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-6 overflow-x-hidden">
        {/* Header */}
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2.5 flex-wrap">
              <h1 className="text-2xl font-bold tracking-tight text-cl-text-primary">
                Web Analytics
              </h1>
              <Badge variant="primary">First-Party • Spark Optimized</Badge>
              {demoMode && <Badge variant="warning">DEMO PREVIEW DATA</Badge>}
            </div>
            <p className="text-sm text-cl-text-secondary">
              Privacy-safe aggregate analytics for Website Studio properties without scanning raw
              event streams.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant={demoMode ? 'primary' : 'outline'}
              size="sm"
              icon={<FlaskConical className="h-3.5 w-3.5" />}
              onClick={() => setDemoMode((prev) => !prev)}
            >
              {demoMode ? 'Exit Demo Mode' : 'Demo Preview'}
            </Button>
            <Button
              variant="outline"
              size="sm"
              icon={<Code2 className="h-3.5 w-3.5" />}
              onClick={() => setSnippetOpen(true)}
            >
              Tracking Script
            </Button>
            {canManage && !demoMode && (
              <Button
                variant="outline"
                size="sm"
                icon={<Trash2 className="h-3.5 w-3.5" />}
                loading={purging}
                onClick={() => void handleRetentionPurge()}
              >
                Purge Expired (&gt;{retentionDays}d)
              </Button>
            )}
            <Button
              variant="outline"
              size="sm"
              icon={<RefreshCw className="h-3.5 w-3.5" />}
              onClick={() => void refreshData()}
            >
              Refresh
            </Button>
          </div>
        </div>

        {/* Demo Mode Explicit Banner */}
        {demoMode && (
          <Card padding="sm" className="border-cl-warning/50 bg-cl-warning-10/35">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
              <div className="flex items-start sm:items-center gap-2 text-cl-text-primary">
                <FlaskConical className="h-4 w-4 text-cl-warning shrink-0 mt-0.5 sm:mt-0" />
                <span>
                  <strong>Explicit Demo Environment:</strong> Displaying simulated in-memory traffic
                  metrics for previewing charts and breakdowns. Live Firestore production aggregates
                  are never altered by Demo Mode.
                </span>
              </div>
              <Button
                size="sm"
                variant="outline"
                className="shrink-0 whitespace-nowrap self-start sm:self-auto"
                onClick={() => setDemoMode(false)}
              >
                Return to Live Data
              </Button>
            </div>
          </Card>
        )}

        {/* Gateway Configuration Notice (only when live & unconfigured) */}
        {!demoMode && !gatewayUrl && (
          <Card padding="sm" className="border-cl-primary/35 bg-cl-primary-10/25">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
              <div className="flex items-start gap-2 text-cl-text-secondary">
                <ShieldCheck className="h-4 w-4 text-cl-primary-deep shrink-0 mt-0.5" />
                <span>
                  <strong className="text-cl-text-primary">Ingestion Worker Not Configured Yet:</strong>{' '}
                  Analytics dashboard queries live Spark aggregates in{' '}
                  <code>organizations/{organizationId}/analyticsDaily</code>. To ingest live beacons
                  from public websites without Firebase Blaze Cloud Functions, deploy{' '}
                  <code>workers/platform-gateway</code> on Cloudflare Workers Free tier and save its
                  URL in{' '}
                  <Link href={ROUTES.BACKEND.ROOT} className="text-cl-primary-deep underline">
                    Backend Management
                  </Link>
                  .
                </span>
              </div>
              <Button
                size="sm"
                variant="secondary"
                className="shrink-0 whitespace-nowrap self-start sm:self-auto"
                onClick={() => setSnippetOpen(true)}
              >
                Get Tracker Script
              </Button>
            </div>
          </Card>
        )}

        {/* Filter Toolbar */}
        <Card padding="sm">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: 'today', label: 'Today' },
                  { id: 'yesterday', label: 'Yesterday' },
                  { id: '7d', label: 'Last 7d' },
                  { id: '30d', label: 'Last 30d' },
                  { id: '90d', label: 'Last 90d' },
                  { id: 'custom', label: 'Custom' },
                ] as const
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setPreset(item.id)}
                  className={`h-8 px-3 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                    preset === item.id
                      ? 'bg-cl-primary-deep text-white'
                      : 'bg-cl-bg text-cl-text-secondary hover:text-cl-text-primary border border-cl-border'
                  }`}
                >
                  {item.label}
                </button>
              ))}
              {preset === 'custom' && (
                <div className="flex items-center gap-1.5 ml-1">
                  <input
                    type="date"
                    aria-label="Start date"
                    value={customStart}
                    onChange={(e) => setCustomStart(e.target.value)}
                    className="h-8 rounded-md border border-cl-border bg-cl-surface px-2 text-xs"
                  />
                  <span className="text-xs text-cl-text-secondary">to</span>
                  <input
                    type="date"
                    aria-label="End date"
                    value={customEnd}
                    onChange={(e) => setCustomEnd(e.target.value)}
                    className="h-8 rounded-md border border-cl-border bg-cl-surface px-2 text-xs"
                  />
                </div>
              )}
            </div>

            <div className="w-full lg:w-64">
              <Select
                aria-label="Filter analytics by website"
                value={selectedSiteId}
                onChange={(e) => setSelectedSiteId(e.target.value)}
                options={[
                  { value: 'all', label: `All Websites (${projects.length})` },
                  ...projects.map((p) => ({ value: p.id, label: p.name })),
                ]}
              />
            </div>
          </div>
        </Card>

        {/* KPI Cards */}
        {metrics && (
          <>
            <div className="grid grid-cols-2 md:grid-cols-4 xl:grid-cols-7 gap-3">
              <Card padding="sm">
                <div className="text-xs text-cl-text-secondary flex items-center gap-1">
                  <Users className="h-3.5 w-3.5 text-cl-primary-deep" /> Total Visitors
                </div>
                <div className="text-xl font-bold text-cl-text-primary mt-1">
                  {metrics.totalVisitors.toLocaleString()}
                </div>
                <DeltaPill delta={metrics.previousPeriodComparison.visitorsDeltaPct} />
              </Card>

              <Card padding="sm">
                <div className="text-xs text-cl-text-secondary flex items-center gap-1">
                  <Sparkles className="h-3.5 w-3.5 text-cl-primary-deep" /> Unique Visitors
                </div>
                <div className="text-xl font-bold text-cl-text-primary mt-1">
                  {metrics.uniqueVisitors.toLocaleString()}
                </div>
                <span className="text-[11px] text-cl-text-secondary">No fingerprinting</span>
              </Card>

              <Card padding="sm">
                <div className="text-xs text-cl-text-secondary flex items-center gap-1">
                  <Eye className="h-3.5 w-3.5 text-cl-primary-deep" /> Page Views
                </div>
                <div className="text-xl font-bold text-cl-text-primary mt-1">
                  {metrics.pageViews.toLocaleString()}
                </div>
                <DeltaPill delta={metrics.previousPeriodComparison.pageViewsDeltaPct} />
              </Card>

              <Card padding="sm">
                <div className="text-xs text-cl-text-secondary flex items-center gap-1">
                  <Activity className="h-3.5 w-3.5 text-cl-primary-deep" /> Sessions
                </div>
                <div className="text-xl font-bold text-cl-text-primary mt-1">
                  {metrics.sessions.toLocaleString()}
                </div>
                <DeltaPill delta={metrics.previousPeriodComparison.sessionsDeltaPct} />
              </Card>

              <Card padding="sm">
                <div className="text-xs text-cl-text-secondary">Bounce Rate</div>
                <div className="text-xl font-bold text-cl-text-primary mt-1">
                  {metrics.bounceRatePercent}%
                </div>
                <span className="text-[11px] text-cl-text-secondary">Single-page exits</span>
              </Card>

              <Card padding="sm">
                <div className="text-xs text-cl-text-secondary">Avg Session</div>
                <div className="text-xl font-bold text-cl-text-primary mt-1">
                  {formatDuration(metrics.avgSessionDurationSec)}
                </div>
                <span className="text-[11px] text-cl-text-secondary">Active time</span>
              </Card>

              <Card padding="sm">
                <div className="text-xs text-cl-text-secondary flex items-center gap-1">
                  <MousePointerClick className="h-3.5 w-3.5 text-cl-success" /> Conversions
                </div>
                <div className="text-xl font-bold text-cl-text-primary mt-1">
                  {metrics.conversions.toLocaleString()}
                </div>
                <DeltaPill delta={metrics.previousPeriodComparison.conversionsDeltaPct} />
              </Card>
            </div>

            {/* Interactive Trend Chart */}
            <Card>
              <CardHeader>
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <CardTitle className="flex items-center gap-2">
                      <BarChart3 className="h-4 w-4 text-cl-primary-deep" />
                      Traffic Trend
                    </CardTitle>
                    <CardDescription>
                      Daily aggregated totals from precomputed Spark summary documents.
                    </CardDescription>
                  </div>
                  <div className="flex items-center gap-1">
                    {(
                      [
                        { id: 'pageViews', label: 'Page Views' },
                        { id: 'visitors', label: 'Visitors' },
                        { id: 'sessions', label: 'Sessions' },
                        { id: 'conversions', label: 'Conversions' },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setChartMetric(opt.id)}
                        className={`px-2.5 py-1 rounded text-xs font-medium cursor-pointer ${
                          chartMetric === opt.id
                            ? 'bg-cl-primary-10 text-cl-primary-deep'
                            : 'text-cl-text-secondary hover:text-cl-text-primary'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
              </CardHeader>
              <CardContent>
                <TrendChart series={metrics.trendSeries} metric={chartMetric} />
              </CardContent>
            </Card>

            {/* 6 Breakdown Panels + Conversion Events */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              <BreakdownCard
                title="Top Performing Pages"
                items={metrics.topPages}
                emptyLabel="No pageview events recorded yet for this range."
              />
              <BreakdownCard
                title="Traffic Sources"
                items={metrics.trafficSources}
                emptyLabel="No source data recorded yet."
              />
              <BreakdownCard
                title="Referrers"
                items={metrics.referrers}
                emptyLabel="No referrer hostnames recorded yet."
              />
              <BreakdownCard
                title="Devices"
                items={metrics.devices}
                emptyLabel="No device telemetry recorded yet."
              />
              <BreakdownCard
                title="Browsers"
                items={metrics.browsers}
                emptyLabel="No browser telemetry recorded yet."
              />
              <BreakdownCard
                title="Countries (Edge CF-IPCountry)"
                items={metrics.countries}
                emptyLabel="Country breakdown populates via Edge Gateway CF-IPCountry header."
              />
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <BreakdownCard
                title="Conversion Events"
                items={metrics.conversionBreakdown}
                emptyLabel="Use window.craftlineAnalytics.conversion('signup') on your site to track conversions."
              />

              <Card>
                <CardHeader>
                  <CardTitle className="text-sm flex items-center gap-2">
                    <Globe className="h-4 w-4 text-cl-primary-deep" />
                    Recent Hourly Pulse (Live Buckets)
                  </CardTitle>
                  <CardDescription>
                    Compact hourly rollups (`analyticsHourly`) capped at latest 24 hours.
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  {hourlyBuckets.length === 0 ? (
                    <p className="text-xs text-cl-text-secondary py-4 text-center">
                      No live hourly beacons received yet. Embed <code>/craftline.js</code> and
                      configure the Platform Gateway Worker to stream real-time traffic.
                    </p>
                  ) : (
                    <div className="divide-y divide-cl-border max-h-56 overflow-y-auto text-xs">
                      {hourlyBuckets.map((h) => (
                        <div key={h.id} className="py-2 flex items-center justify-between">
                          <span className="font-mono text-cl-text-primary">{h.hourBucket}:00 UTC</span>
                          <span className="text-cl-text-secondary">
                            {h.pageViews} views • {h.sessions} sessions • {h.conversions} conv
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>
            </div>
          </>
        )}
      </div>

      {/* Tracker Embed Snippet Dialog */}
      <Dialog
        open={snippetOpen}
        onClose={() => setSnippetOpen(false)}
        title="Install First-Party Craftline Tracker"
        description="Lightweight (<6 KB), asynchronous, privacy-conscious script with SPA & Next.js navigation support."
        maxWidth="lg"
      >
        <div className="space-y-4">
          <div className="flex flex-wrap gap-4 text-xs">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={respectDntFlag}
                onChange={(e) => setRespectDntFlag(e.target.checked)}
              />
              Respect Do-Not-Track (`data-respect-dnt`)
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={consentRequiredFlag}
                onChange={(e) => setConsentRequiredFlag(e.target.checked)}
              />
              Require explicit consent before tracking
            </label>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs font-medium text-cl-text-primary">
              <span>HTML &lt;head&gt; Snippet</span>
              <button
                type="button"
                onClick={() => void handleCopy('script-tag', scriptSnippet)}
                className="inline-flex items-center gap-1 text-cl-primary-deep hover:underline cursor-pointer"
              >
                {copiedKey === 'script-tag' ? (
                  <>
                    <Check className="h-3.5 w-3.5" /> Copied
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" /> Copy Script
                  </>
                )}
              </button>
            </div>
            <pre className="p-3 rounded-lg bg-cl-bg border border-cl-border text-[11px] font-mono overflow-x-auto text-cl-text-primary">
              {scriptSnippet}
            </pre>
          </div>

          <div className="space-y-1.5 text-xs text-cl-text-secondary">
            <div className="font-medium text-cl-text-primary">Privacy & Custom Events API</div>
            <p>
              Automatically avoids passwords, credit cards, emails, and internal ERP paths without
              browser fingerprinting. Track goals via:
            </p>
            <pre className="p-2.5 rounded-lg bg-cl-bg border border-cl-border text-[11px] font-mono overflow-x-auto text-cl-text-primary">
              {`window.craftlineAnalytics.conversion('waitlist_signup');\nwindow.craftlineAnalytics.track('cta_click', { section: 'hero' });\nwindow.craftlineAnalytics.setConsent(true);`}
            </pre>
          </div>
        </div>
      </Dialog>
    </PlatformShell>
  );
}
