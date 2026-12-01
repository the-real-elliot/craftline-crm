'use client';

import { useEffect, useId, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  Activity,
  BarChart3,
  Clock,
  DollarSign,
  Receipt,
  ShoppingCart,
  TrendingDown,
  TrendingUp,
  Users,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { EmptyState } from '@/components/feedback/empty-state';
import { ROUTES } from '@/lib/constants/routes';
import {
  buildBusinessMetricSeries,
  getAvailableBusinessMetrics,
  getDefaultGranularityForPreset,
  getPreviousPeriodRange,
  resolvePresetDateRange,
  resolveSafeTimezone,
  type BusinessMetricId,
  type BusinessMetricPoint,
  type ChartGranularity,
  type DashboardMetricsDataset,
  type DateRangePreset,
} from '@/lib/dashboard/business-metrics-core';
import {
  EMPTY_DASHBOARD_DATASET,
  getWorkspacePreferredCurrency,
  subscribeToDashboardMetricData,
} from '@/lib/services/dashboard-metrics-service';

interface BusinessPerformanceCardProps {
  workspaceId?: string;
  workspaceName?: string;
  activeModuleIds: string[];
  canManageModules?: boolean;
}

const PRESET_OPTIONS: Array<{ id: DateRangePreset; label: string }> = [
  { id: 'today', label: 'Today' },
  { id: '7d', label: '7D' },
  { id: '30d', label: '30D' },
  { id: '90d', label: '90D' },
  { id: '12m', label: '12M' },
  { id: 'custom', label: 'Custom' },
];

const GRANULARITY_OPTIONS: Array<{ id: ChartGranularity; label: string }> = [
  { id: 'hourly', label: 'Hourly' },
  { id: 'daily', label: 'Daily' },
  { id: 'weekly', label: 'Weekly' },
  { id: 'monthly', label: 'Monthly' },
];

const METRIC_ICONS: Record<BusinessMetricId, typeof DollarSign> = {
  revenue: DollarSign,
  expenses: Receipt,
  orders: ShoppingCart,
  customers: Users,
  sales_activity: Activity,
};

function formatMetricValue(
  value: number,
  unit: 'currency' | 'count',
  currency: string,
  compact = false
): string {
  const safe = Number.isFinite(value) ? value : 0;
  if (unit === 'currency') {
    try {
      return new Intl.NumberFormat('en-US', {
        style: 'currency',
        currency,
        notation: compact && Math.abs(safe) >= 10000 ? 'compact' : 'standard',
        maximumFractionDigits: compact ? 1 : safe % 1 === 0 ? 0 : 2,
      }).format(safe);
    } catch {
      return `${currency} ${safe.toLocaleString('en-US')}`;
    }
  }
  return new Intl.NumberFormat('en-US', {
    notation: compact && Math.abs(safe) >= 10000 ? 'compact' : 'standard',
    maximumFractionDigits: 0,
  }).format(safe);
}

export function BusinessPerformanceCard({
  workspaceId,
  workspaceName,
  activeModuleIds,
  canManageModules = false,
}: BusinessPerformanceCardProps) {
  const gradientId = useId().replace(/:/g, '');
  const timezone = useMemo(() => resolveSafeTimezone(), []);
  const availableMetrics = useMemo(
    () => getAvailableBusinessMetrics(activeModuleIds),
    [activeModuleIds]
  );

  const [selectedMetricState, setSelectedMetricState] = useState<BusinessMetricId>('revenue');
  const activeMetric = useMemo(() => {
    const match = availableMetrics.find((m) => m.id === selectedMetricState);
    return match ?? availableMetrics[0] ?? null;
  }, [availableMetrics, selectedMetricState]);

  const [preset, setPreset] = useState<DateRangePreset>('30d');
  const [customRange, setCustomRange] = useState<{ startDate: string; endDate: string }>(() => {
    const fallback = resolvePresetDateRange('30d', new Date(), timezone);
    return { startDate: fallback.startDate, endDate: fallback.endDate };
  });
  const [granularityOverride, setGranularityOverride] = useState<ChartGranularity | null>(null);
  const [showPrevious, setShowPrevious] = useState(true);
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const dateRange = useMemo(
    () => resolvePresetDateRange(preset, new Date(), timezone, customRange),
    [preset, timezone, customRange]
  );

  const activeGranularity = useMemo(
    () =>
      granularityOverride ??
      getDefaultGranularityForPreset(preset, dateRange.startDate, dateRange.endDate),
    [granularityOverride, preset, dateRange.startDate, dateRange.endDate]
  );

  const previousPeriod = useMemo(
    () => getPreviousPeriodRange(dateRange.startDate, dateRange.endDate),
    [dateRange.startDate, dateRange.endDate]
  );

  const [currency, setCurrency] = useState<string>('USD');
  const [dataset, setDataset] = useState<DashboardMetricsDataset>(EMPTY_DASHBOARD_DATASET);
  const [loadedSubscriptionKey, setLoadedSubscriptionKey] = useState<string | null>(null);
  const [errorSubscription, setErrorSubscription] = useState<{
    key: string;
    message: string;
  } | null>(null);

  const subscriptionKey =
    workspaceId && activeMetric
      ? `${workspaceId}:${activeMetric.id}:${previousPeriod.prevStartDate}:${activeModuleIds.join(',')}`
      : 'idle';

  useEffect(() => {
    if (!workspaceId || activeModuleIds.length === 0) return;
    let active = true;
    getWorkspacePreferredCurrency(workspaceId, activeModuleIds).then((cur) => {
      if (active && cur) {
        setCurrency(cur);
      }
    });
    return () => {
      active = false;
    };
  }, [workspaceId, activeModuleIds]);

  useEffect(() => {
    if (!workspaceId || !activeMetric) return;
    const activeKey = `${workspaceId}:${activeMetric.id}:${previousPeriod.prevStartDate}:${activeModuleIds.join(',')}`;

    const unsubscribe = subscribeToDashboardMetricData({
      workspaceId,
      metric: activeMetric.id,
      activeModuleIds,
      prevStartDate: previousPeriod.prevStartDate,
      onData: (partial) => {
        setDataset((prev) => ({ ...prev, ...partial }));
        setLoadedSubscriptionKey(activeKey);
        setErrorSubscription((prevErr) => (prevErr?.key === activeKey ? null : prevErr));
      },
      onError: (err) => {
        setLoadedSubscriptionKey(activeKey);
        setErrorSubscription({ key: activeKey, message: err.message });
      },
    });

    return () => {
      unsubscribe();
    };
  }, [workspaceId, activeMetric, activeModuleIds, previousPeriod.prevStartDate]);

  const isLoading =
    subscriptionKey !== 'idle' && loadedSubscriptionKey !== subscriptionKey;
  const activeError =
    errorSubscription?.key === subscriptionKey ? errorSubscription.message : null;

  const series = useMemo(() => {
    if (!activeMetric) return null;
    return buildBusinessMetricSeries({
      metric: activeMetric.id,
      granularity: activeGranularity,
      dateRange,
      dataset,
      timezone,
    });
  }, [activeMetric, activeGranularity, dateRange, dataset, timezone]);

  const points = series?.points ?? [];
  const activeHoverPoint: BusinessMetricPoint | null =
    hoveredIdx !== null && points[hoveredIdx] ? points[hoveredIdx] : null;

  if (availableMetrics.length === 0) {
    return (
      <Card padding="lg">
        <CardHeader>
          <CardTitle>Business Performance</CardTitle>
          <CardDescription>
            Live workspace metrics appear automatically when ERP or CRM modules are active.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col items-center">
          <EmptyState
            icon={BarChart3}
            title="No analytics data sources enabled"
            description={
              workspaceName
                ? `Enable Finance & ERP or CRM in ${workspaceName} to track live revenue, expenses, orders, customers, and sales activity.`
                : 'Enable Finance & ERP or CRM to track live workspace metrics.'
            }
          />
          {canManageModules && (
            <Link href={ROUTES.MODULES} className="-mt-6 mb-4">
              <Button variant="outline" size="sm">
                Enable modules
              </Button>
            </Link>
          )}
        </CardContent>
      </Card>
    );
  }

  // SVG chart coordinate math
  const svgW = 720;
  const svgH = 224;
  const padL = 54;
  const padR = 16;
  const padT = 16;
  const padB = 28;
  const plotW = svgW - padL - padR;
  const plotH = svgH - padT - padB;

  const maxDataVal = Math.max(
    1,
    ...points.map((p) =>
      Math.max(p.value, showPrevious && p.previousValue !== null ? p.previousValue : 0)
    )
  );
  // Round ceiling cleanly so Y-axis scale reads naturally
  const yCeiling = maxDataVal <= 4 ? 4 : Math.ceil(maxDataVal * 1.12);

  const xForIdx = (idx: number) => {
    if (points.length <= 1) return padL + plotW / 2;
    return padL + (idx / (points.length - 1)) * plotW;
  };
  const yForVal = (val: number) =>
    padT + plotH - Math.min(1, Math.max(0, val / yCeiling)) * plotH;

  const currentLinePath = points
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${xForIdx(i).toFixed(1)} ${yForVal(p.value).toFixed(1)}`)
    .join(' ');
  const currentAreaPath =
    points.length > 0
      ? `${currentLinePath} L ${xForIdx(points.length - 1).toFixed(1)} ${(padT + plotH).toFixed(1)} L ${xForIdx(0).toFixed(1)} ${(padT + plotH).toFixed(1)} Z`
      : '';

  const hasPreviousSeries =
    showPrevious && series?.previousTotalValue !== null && points.some((p) => p.previousValue !== null);
  const previousLinePath = hasPreviousSeries
    ? points
        .map((p, i) => {
          const pv = p.previousValue ?? 0;
          return `${i === 0 ? 'M' : 'L'} ${xForIdx(i).toFixed(1)} ${yForVal(pv).toFixed(1)}`;
        })
        .join(' ')
    : '';

  const xTickStep = Math.max(1, Math.ceil(points.length / 6));
  const yTicks = [0, yCeiling / 2, yCeiling];

  const todayMaxYmd = resolvePresetDateRange('today', new Date(), timezone).endDate;
  const unit = activeMetric?.unit ?? 'count';
  const ActiveMetricIcon = activeMetric ? METRIC_ICONS[activeMetric.id] : BarChart3;

  return (
    <Card padding="lg">
      <CardHeader className="space-y-4 pb-4">
        <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
          <div className="space-y-1 min-w-0">
            <div className="flex items-center gap-2">
              <CardTitle>Business Performance</CardTitle>
              <span className="inline-flex items-center gap-1 rounded-[var(--cl-radius-sm)] border border-cl-border bg-cl-bg px-2 py-0.5 text-[11px] font-medium text-cl-text-secondary">
                <Clock className="h-3 w-3" aria-hidden="true" />
                {timezone}
              </span>
            </div>
            <CardDescription>{activeMetric?.description}</CardDescription>
          </div>

          {/* Date Range Presets */}
          <div className="flex flex-wrap items-center gap-1 rounded-[var(--cl-radius-md)] border border-cl-border bg-cl-bg p-1 self-start">
            {PRESET_OPTIONS.map((opt) => {
              const selected = preset === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    setPreset(opt.id);
                    setGranularityOverride(null);
                    setHoveredIdx(null);
                  }}
                  aria-pressed={selected}
                  className={`px-2.5 py-1 text-xs font-medium rounded-[var(--cl-radius-sm)] transition-colors cursor-pointer ${
                    selected
                      ? 'bg-cl-surface text-cl-text-primary shadow-cl-sm border border-cl-border/80'
                      : 'text-cl-text-secondary hover:text-cl-text-primary'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Custom date inputs when Custom range is active */}
        {preset === 'custom' && (
          <div className="flex flex-wrap items-center gap-3 rounded-[var(--cl-radius-md)] border border-cl-border bg-cl-bg/70 px-3 py-2 text-xs">
            <label className="flex items-center gap-2 text-cl-text-secondary">
              <span>From</span>
              <input
                type="date"
                value={customRange.startDate}
                max={customRange.endDate || todayMaxYmd}
                onChange={(e) => {
                  const val = e.target.value;
                  if (val) setCustomRange((prev) => ({ ...prev, startDate: val }));
                }}
                className="rounded-[var(--cl-radius-sm)] border border-cl-border bg-cl-surface px-2 py-1 text-xs text-cl-text-primary"
              />
            </label>
            <label className="flex items-center gap-2 text-cl-text-secondary">
              <span>To</span>
              <input
                type="date"
                value={customRange.endDate}
                min={customRange.startDate}
                max={todayMaxYmd}
                onChange={(e) => {
                  const val = e.target.value;
                  if (val) setCustomRange((prev) => ({ ...prev, endDate: val }));
                }}
                className="rounded-[var(--cl-radius-sm)] border border-cl-border bg-cl-surface px-2 py-1 text-xs text-cl-text-primary"
              />
            </label>
          </div>
        )}

        {/* Metric Tabs + Granularity Switcher */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
          <div className="flex flex-wrap items-center gap-1.5" role="tablist" aria-label="Business metrics">
            {availableMetrics.map((m) => {
              const Icon = METRIC_ICONS[m.id];
              const selected = activeMetric?.id === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => {
                    setSelectedMetricState(m.id);
                    setHoveredIdx(null);
                  }}
                  className={`inline-flex items-center gap-1.5 rounded-[var(--cl-radius-md)] border px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                    selected
                      ? 'border-cl-primary bg-cl-primary-10 text-cl-primary-deep'
                      : 'border-cl-border bg-cl-surface text-cl-text-secondary hover:text-cl-text-primary hover:bg-cl-bg'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{m.shortLabel}</span>
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-1.5 self-start sm:self-auto">
            {series?.previousTotalValue !== null && (
              <button
                type="button"
                onClick={() => setShowPrevious((prev) => !prev)}
                aria-pressed={showPrevious}
                className={`inline-flex items-center gap-1.5 rounded-[var(--cl-radius-sm)] border px-2 py-1 text-[11px] font-medium transition-colors cursor-pointer ${
                  showPrevious
                    ? 'border-cl-border bg-cl-surface text-cl-text-primary'
                    : 'border-transparent text-cl-text-secondary hover:text-cl-text-primary'
                }`}
              >
                <span
                  className="inline-block w-3 border-t-2 border-dashed border-cl-text-muted"
                  aria-hidden="true"
                />
                <span>Prior period</span>
              </button>
            )}

            <div className="flex items-center rounded-[var(--cl-radius-sm)] border border-cl-border bg-cl-bg p-0.5">
              {GRANULARITY_OPTIONS.map((g) => {
                const selected = activeGranularity === g.id;
                return (
                  <button
                    key={g.id}
                    type="button"
                    onClick={() => {
                      setGranularityOverride(g.id);
                      setHoveredIdx(null);
                    }}
                    aria-pressed={selected}
                    className={`px-2 py-1 text-[11px] font-medium rounded-[var(--cl-radius-sm)] transition-colors cursor-pointer ${
                      selected
                        ? 'bg-cl-surface text-cl-text-primary shadow-cl-sm'
                        : 'text-cl-text-secondary hover:text-cl-text-primary'
                    }`}
                  >
                    {g.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </CardHeader>

      <CardContent className="space-y-4">
        {/* Metric Headline & Comparison Summary */}
        <div className="flex flex-wrap items-baseline justify-between gap-4">
          <div className="flex items-baseline gap-3">
            <span className="h-8 w-8 rounded-[var(--cl-radius-md)] bg-cl-primary-10 text-cl-primary-deep inline-flex items-center justify-center self-center">
              <ActiveMetricIcon className="h-4 w-4" aria-hidden="true" />
            </span>
            <div>
              <div className="flex items-baseline gap-2.5 flex-wrap">
                <span className="text-2xl font-semibold tracking-tight text-cl-text-primary tabular-nums">
                  {isLoading
                    ? '—'
                    : formatMetricValue(series?.totalValue ?? 0, unit, currency)}
                </span>
                {!isLoading && series && series.deltaPercent !== null && (
                  <span
                    className={`inline-flex items-center gap-1 text-xs font-medium tabular-nums ${
                      series.deltaPercent >= 0 ? 'text-cl-success' : 'text-cl-error'
                    }`}
                  >
                    {series.deltaPercent >= 0 ? (
                      <TrendingUp className="h-3.5 w-3.5" aria-hidden="true" />
                    ) : (
                      <TrendingDown className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                    {series.deltaPercent > 0 ? '+' : ''}
                    {series.deltaPercent}% vs prior period
                  </span>
                )}
              </div>
              <p className="text-xs text-cl-text-secondary mt-0.5 tabular-nums">
                {series?.range.startDate === series?.range.endDate
                  ? series?.range.startDate
                  : `${series?.range.startDate ?? ''} to ${series?.range.endDate ?? ''}`}
                {!isLoading && series ? ` · ${series.totalCount} record${series.totalCount === 1 ? '' : 's'}` : ''}
                {!isLoading && series && series.previousTotalValue !== null
                  ? ` · Prior: ${formatMetricValue(series.previousTotalValue, unit, currency)}`
                  : ''}
              </p>
            </div>
          </div>

          {activeHoverPoint && (
            <div className="rounded-[var(--cl-radius-md)] border border-cl-border bg-cl-bg px-3 py-1.5 text-xs">
              <p className="font-medium text-cl-text-primary">{activeHoverPoint.tooltipLabel}</p>
              <p className="text-cl-text-secondary tabular-nums">
                {formatMetricValue(activeHoverPoint.value, unit, currency)}
                {activeHoverPoint.meta ? ` · ${activeHoverPoint.meta}` : ''}
                {activeHoverPoint.previousValue !== null
                  ? ` · Prior: ${formatMetricValue(activeHoverPoint.previousValue, unit, currency)}`
                  : ''}
              </p>
            </div>
          )}
        </div>

        {series?.hourlyNote && (
          <p className="text-xs text-cl-text-secondary rounded-[var(--cl-radius-sm)] border border-cl-border bg-cl-bg px-3 py-2">
            {series.hourlyNote}
          </p>
        )}

        {/* Interactive Chart Area */}
        {activeError ? (
          <div className="rounded-[var(--cl-radius-md)] border border-cl-border bg-cl-bg px-4 py-8 text-center">
            <p className="text-sm font-medium text-cl-text-primary">Unable to load metric records</p>
            <p className="text-xs text-cl-text-secondary mt-1">{activeError}</p>
          </div>
        ) : isLoading ? (
          <div className="h-56 rounded-[var(--cl-radius-md)] border border-cl-border bg-cl-bg/60 animate-pulse flex items-center justify-center">
            <span className="text-xs text-cl-text-secondary">Loading live records…</span>
          </div>
        ) : !series?.hasData ? (
          <EmptyState
            icon={BarChart3}
            title={`No ${activeMetric?.shortLabel.toLowerCase() ?? 'records'} in this range`}
            description={`No recorded ${activeMetric?.label.toLowerCase() ?? 'entries'} matched ${dateRange.startDate} to ${dateRange.endDate}. Select another date range or create records in the module.`}
          />
        ) : (
          <div className="relative select-none" onMouseLeave={() => setHoveredIdx(null)}>
            <svg
              viewBox={`0 0 ${svgW} ${svgH}`}
              role="img"
              aria-label={`${activeMetric?.label ?? 'Business metric'} ${activeGranularity} chart`}
              className="cl-chart-svg w-full h-56 overflow-visible"
            >
              <defs>
                <linearGradient id={`area-${gradientId}`} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="var(--cl-primary)" stopOpacity="0.22" />
                  <stop offset="100%" stopColor="var(--cl-primary)" stopOpacity="0.01" />
                </linearGradient>
              </defs>

              {/* Y-Axis gridlines & labels */}
              {yTicks.map((tick, idx) => {
                const y = yForVal(tick);
                return (
                  <g key={idx}>
                    <line
                      x1={padL}
                      x2={svgW - padR}
                      y1={y}
                      y2={y}
                      stroke="var(--cl-border)"
                      strokeDasharray={idx === 0 ? undefined : '3 3'}
                      strokeWidth="1"
                    />
                    <text
                      x={padL - 8}
                      y={y + 3.5}
                      textAnchor="end"
                      fill="var(--cl-text-muted)"
                      fontSize="10"
                    >
                      {formatMetricValue(tick, unit, currency, true)}
                    </text>
                  </g>
                );
              })}

              {/* Previous period baseline line (only when real prior records exist) */}
              {previousLinePath && (
                <path
                  d={previousLinePath}
                  fill="none"
                  stroke="var(--cl-text-muted)"
                  strokeWidth="1.5"
                  strokeDasharray="4 4"
                  opacity="0.7"
                />
              )}

              {/* Area fill + primary line */}
              {currentAreaPath && (
                <path d={currentAreaPath} fill={`url(#area-${gradientId})`} className="cl-chart-area" />
              )}
              {currentLinePath && (
                <path
                  d={currentLinePath}
                  fill="none"
                  stroke="var(--cl-primary)"
                  strokeWidth="2.25"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="cl-chart-line"
                />
              )}

              {/* Hovered vertical guide & marker */}
              {hoveredIdx !== null && points[hoveredIdx] && (
                <g>
                  <line
                    x1={xForIdx(hoveredIdx)}
                    x2={xForIdx(hoveredIdx)}
                    y1={padT}
                    y2={padT + plotH}
                    stroke="var(--cl-primary)"
                    strokeOpacity="0.35"
                    strokeDasharray="3 3"
                  />
                  {hasPreviousSeries && points[hoveredIdx].previousValue !== null && (
                    <circle
                      cx={xForIdx(hoveredIdx)}
                      cy={yForVal(points[hoveredIdx].previousValue ?? 0)}
                      r="3.5"
                      fill="var(--cl-surface)"
                      stroke="var(--cl-text-muted)"
                      strokeWidth="1.75"
                    />
                  )}
                  <circle
                    cx={xForIdx(hoveredIdx)}
                    cy={yForVal(points[hoveredIdx].value)}
                    r="4.5"
                    fill="var(--cl-primary)"
                    stroke="var(--cl-surface)"
                    strokeWidth="2"
                  />
                </g>
              )}

              {/* Visible point dots for sparse/medium series or single-point ranges */}
              {points.length <= 36 &&
                points.map((p, i) =>
                  (p.value > 0 || points.length === 1) && hoveredIdx !== i ? (
                    <circle
                      key={`pt-${p.key}`}
                      cx={xForIdx(i)}
                      cy={yForVal(p.value)}
                      r="2.5"
                      fill="var(--cl-primary)"
                    />
                  ) : null
                )}

              {/* X-Axis labels */}
              {points.map((p, i) => {
                if (i % xTickStep !== 0 && i !== points.length - 1) return null;
                return (
                  <text
                    key={`lbl-${p.key}`}
                    x={xForIdx(i)}
                    y={svgH - 6}
                    textAnchor={
                      i === 0 ? 'start' : i === points.length - 1 ? 'end' : 'middle'
                    }
                    fill="var(--cl-text-muted)"
                    fontSize="10"
                  >
                    {p.label}
                  </text>
                );
              })}

              {/* Interactive keyboard & hover hit bands */}
              {points.map((p, i) => {
                const bandW = points.length <= 1 ? plotW : plotW / points.length;
                const centerX = xForIdx(i);
                const bandX =
                  points.length <= 1
                    ? padL
                    : Math.max(padL, Math.min(svgW - padR - bandW, centerX - bandW / 2));
                return (
                  <rect
                    key={`hit-${p.key}`}
                    x={bandX}
                    y={padT}
                    width={Math.max(4, bandW)}
                    height={plotH}
                    fill="transparent"
                    tabIndex={0}
                    aria-label={`${p.tooltipLabel}: ${formatMetricValue(p.value, unit, currency)}`}
                    onMouseEnter={() => setHoveredIdx(i)}
                    onFocus={() => setHoveredIdx(i)}
                    onBlur={() => setHoveredIdx(null)}
                    className="outline-none cursor-crosshair"
                  />
                );
              })}
            </svg>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
