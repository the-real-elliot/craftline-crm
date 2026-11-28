'use client';

import { useMemo } from 'react';

export interface FunnelStageDatum {
  id: string;
  label: string;
  count: number;
  value: number;
  weightedValue: number;
  probability: number;
  color: string;
}

export function PipelineFunnelChart({
  data,
  formatCurrency,
}: {
  data: FunnelStageDatum[];
  formatCurrency: (v: number) => string;
}) {
  const maxVal = useMemo(
    () => Math.max(1, ...data.map((d) => Math.max(d.value, d.count > 0 ? 1 : 0))),
    [data]
  );

  return (
    <div className="flex flex-col gap-3">
      {data.map((stage) => {
        const widthPct =
          stage.value > 0
            ? Math.max(6, Math.round((stage.value / maxVal) * 100))
            : stage.count > 0
              ? 8
              : 0;
        return (
          <div key={stage.id} className="flex flex-col gap-1">
            <div className="flex items-center justify-between text-xs">
              <div className="flex items-center gap-2 min-w-0">
                <span
                  className="h-2.5 w-2.5 rounded-full shrink-0"
                  style={{ backgroundColor: stage.color }}
                />
                <span className="font-medium text-cl-text-primary truncate">{stage.label}</span>
                <span className="text-cl-text-secondary tabular-nums">({stage.count})</span>
              </div>
              <div className="flex items-center gap-2.5 shrink-0 tabular-nums">
                <span className="text-cl-text-secondary">{stage.probability}%</span>
                <span className="font-semibold text-cl-text-primary">
                  {formatCurrency(stage.value)}
                </span>
              </div>
            </div>
            <div className="h-2.5 w-full rounded-full bg-cl-bg border border-cl-border overflow-hidden">
              <div
                className="h-full rounded-full transition-[width] duration-300 ease-out"
                style={{ width: `${widthPct}%`, backgroundColor: stage.color }}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}

export interface MonthlyBarDatum {
  label: string;
  wonValue: number;
  openValue: number;
}

export function MonthlyRevenueChart({
  data,
  formatCurrency,
}: {
  data: MonthlyBarDatum[];
  formatCurrency: (v: number) => string;
}) {
  const maxTotal = useMemo(
    () => Math.max(1, ...data.map((d) => Math.max(d.wonValue, d.openValue))),
    [data]
  );

  if (data.length === 0) {
    return (
      <p className="text-xs text-cl-text-secondary py-6 text-center">
        Add deals with expected close dates or closed-won outcomes to populate monthly revenue trends.
      </p>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-end gap-4 text-xs text-cl-text-secondary">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm bg-cl-success" />
          Closed Won
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm bg-cl-primary" />
          Open Expected
        </span>
      </div>
      <div className="grid grid-cols-6 gap-2 sm:gap-3 items-end h-44 pt-4 border-b border-cl-border pb-2">
        {data.map((d) => {
          const wonH = d.wonValue > 0 ? Math.max(8, Math.round((d.wonValue / maxTotal) * 100)) : 0;
          const openH =
            d.openValue > 0 ? Math.max(8, Math.round((d.openValue / maxTotal) * 100)) : 0;
          return (
            <div key={d.label} className="flex flex-col items-center justify-end h-full gap-1.5">
              <div className="w-full flex-1 flex items-end justify-center gap-1 px-1">
                <div
                  title={`Won (${d.label}): ${formatCurrency(d.wonValue)}`}
                  className="w-3 sm:w-4 rounded-t-sm bg-cl-success transition-[height] duration-300"
                  style={{ height: `${wonH}%` }}
                />
                <div
                  title={`Open (${d.label}): ${formatCurrency(d.openValue)}`}
                  className="w-3 sm:w-4 rounded-t-sm bg-cl-primary/80 transition-[height] duration-300"
                  style={{ height: `${openH}%` }}
                />
              </div>
              <span className="text-[11px] text-cl-text-secondary font-mono truncate max-w-full">
                {d.label}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export interface DonutSlice {
  label: string;
  value: number;
  color: string;
}

export function DonutBreakdownChart({
  slices,
  centerLabel,
  centerValue,
}: {
  slices: DonutSlice[];
  centerLabel: string;
  centerValue: string | number;
}) {
  const total = useMemo(() => slices.reduce((s, x) => s + x.value, 0), [slices]);

  const segments = useMemo(() => {
    const r = 38;
    const c = 2 * Math.PI * r;
    return slices.reduce<
      Array<DonutSlice & { dash: number; gap: number; offset: number }>
    >((acc, s) => {
      const prevDashSum = acc.reduce((sum, item) => sum + item.dash, 0);
      const frac = total > 0 ? s.value / total : 0;
      const dash = frac * c;
      acc.push({ ...s, dash, gap: c - dash, offset: -prevDashSum });
      return acc;
    }, []);
  }, [slices, total]);

  if (total === 0) {
    return <p className="text-xs text-cl-text-secondary py-6 text-center">No records to display yet.</p>;
  }

  return (
    <div className="flex flex-col sm:flex-row items-center gap-5">
      <div className="relative h-32 w-32 shrink-0">
        <svg viewBox="0 0 100 100" className="h-full w-full -rotate-90" role="img" aria-label={centerLabel}>
          <circle
            cx="50"
            cy="50"
            r="38"
            fill="none"
            stroke="currentColor"
            strokeWidth="12"
            className="text-cl-border/40"
          />
          {segments.map((seg) => (
            <circle
              key={seg.label}
              cx="50"
              cy="50"
              r="38"
              fill="none"
              stroke={seg.color}
              strokeWidth="12"
              strokeDasharray={`${seg.dash} ${seg.gap}`}
              strokeDashoffset={seg.offset}
              strokeLinecap="butt"
            />
          ))}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none">
          <span className="text-lg font-semibold text-cl-text-primary tabular-nums leading-none">
            {centerValue}
          </span>
          <span className="text-[10px] text-cl-text-secondary mt-1">{centerLabel}</span>
        </div>
      </div>

      <ul className="flex-1 w-full grid grid-cols-1 gap-1.5 text-xs">
        {slices.map((s) => {
          const pct = total > 0 ? Math.round((s.value / total) * 100) : 0;
          return (
            <li key={s.label} className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-2 min-w-0">
                <span
                  className="h-2.5 w-2.5 rounded-full shrink-0"
                  style={{ backgroundColor: s.color }}
                />
                <span className="text-cl-text-primary truncate capitalize">{s.label}</span>
              </span>
              <span className="text-cl-text-secondary tabular-nums shrink-0">
                {s.value} ({pct}%)
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
