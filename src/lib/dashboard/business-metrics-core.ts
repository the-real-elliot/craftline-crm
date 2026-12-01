import type { CrmActivity, CrmContact, CrmDeal } from '@/lib/types/crm';
import type { ErpOrder, FinanceExpense, FinanceInvoice } from '@/lib/types/finance';

export type BusinessMetricId =
  | 'revenue'
  | 'expenses'
  | 'orders'
  | 'customers'
  | 'sales_activity';

export type ChartGranularity = 'hourly' | 'daily' | 'weekly' | 'monthly';

export type DateRangePreset = 'today' | '7d' | '30d' | '90d' | '12m' | 'custom';

export interface BusinessDateRange {
  preset: DateRangePreset;
  startDate: string; // YYYY-MM-DD in resolved timezone
  endDate: string;   // YYYY-MM-DD in resolved timezone
}

export interface BusinessMetricDefinition {
  id: BusinessMetricId;
  label: string;
  shortLabel: string;
  unit: 'currency' | 'count';
  requiredModule: 'erp' | 'crm';
  description: string;
}

export interface BusinessMetricPoint {
  key: string;
  label: string;
  tooltipLabel: string;
  value: number;
  previousValue: number | null;
  count: number;
  meta?: string;
}

export interface BusinessMetricSeriesResult {
  metric: BusinessMetricId;
  granularity: ChartGranularity;
  timezone: string;
  range: {
    startDate: string;
    endDate: string;
    prevStartDate: string;
    prevEndDate: string;
  };
  totalValue: number;
  previousTotalValue: number | null;
  deltaPercent: number | null;
  totalCount: number;
  hasData: boolean;
  hourlySufficient: boolean;
  hourlyNote: string | null;
  points: BusinessMetricPoint[];
}

export interface DashboardMetricsDataset {
  invoices: Array<
    Pick<FinanceInvoice, 'id' | 'status' | 'issueDate' | 'totalAmount' | 'paidAmount' | 'createdAt'>
  >;
  expenses: Array<
    Pick<FinanceExpense, 'id' | 'status' | 'expenseDate' | 'totalAmount' | 'createdAt'>
  >;
  orders: Array<Pick<ErpOrder, 'id' | 'status' | 'totalAmount' | 'createdAt'>>;
  contacts: Array<Pick<CrmContact, 'id' | 'status' | 'createdAt'>>;
  deals: Array<Pick<CrmDeal, 'id' | 'status' | 'value' | 'createdAt'>>;
  crmActivities: Array<Pick<CrmActivity, 'id' | 'activityType' | 'occurredAt' | 'createdAt'>>;
}

export const BUSINESS_METRIC_DEFINITIONS: readonly BusinessMetricDefinition[] = [
  {
    id: 'revenue',
    label: 'Invoiced Revenue',
    shortLabel: 'Revenue',
    unit: 'currency',
    requiredModule: 'erp',
    description: 'Issued invoices (excluding drafts and cancelled invoices)',
  },
  {
    id: 'expenses',
    label: 'Operating Expenses',
    shortLabel: 'Expenses',
    unit: 'currency',
    requiredModule: 'erp',
    description: 'Recorded expenses (excluding rejected entries)',
  },
  {
    id: 'orders',
    label: 'Orders',
    shortLabel: 'Orders',
    unit: 'count',
    requiredModule: 'erp',
    description: 'Confirmed and pending ERP orders (excluding cancelled)',
  },
  {
    id: 'customers',
    label: 'New Customers',
    shortLabel: 'Customers',
    unit: 'count',
    requiredModule: 'crm',
    description: 'CRM contacts added during the selected window',
  },
  {
    id: 'sales_activity',
    label: 'Sales Activity',
    shortLabel: 'Sales Activity',
    unit: 'count',
    requiredModule: 'crm',
    description: 'Logged CRM interactions combined with newly created deals',
  },
];

export function getAvailableBusinessMetrics(
  activeModuleIds: Iterable<string>
): BusinessMetricDefinition[] {
  const active = new Set(activeModuleIds);
  return BUSINESS_METRIC_DEFINITIONS.filter((def) => active.has(def.requiredModule));
}

export function resolveSafeTimezone(timezone?: string): string {
  const candidate =
    timezone ||
    (typeof Intl !== 'undefined'
      ? Intl.DateTimeFormat().resolvedOptions().timeZone
      : 'UTC') ||
    'UTC';
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: candidate }).format(new Date(0));
    return candidate;
  } catch {
    return 'UTC';
  }
}

const YMD_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

export function isValidYmd(value: string): boolean {
  if (!YMD_PATTERN.test(value)) return false;
  const [y, m, d] = value.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return (
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() === m - 1 &&
    dt.getUTCDate() === d
  );
}

export function toZonedParts(
  date: Date,
  timezone: string
): { ymd: string; monthKey: string; hour: number } {
  const safeTz = resolveSafeTimezone(timezone);
  const safeDate = Number.isFinite(date.getTime()) ? date : new Date(0);
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: safeTz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(safeDate);

  const byType: Record<string, string> = {};
  for (const part of parts) {
    byType[part.type] = part.value;
  }
  const year = byType.year ?? '1970';
  const month = byType.month ?? '01';
  const day = byType.day ?? '01';
  const rawHour = Number(byType.hour ?? '0');
  const hour = Number.isFinite(rawHour) ? rawHour % 24 : 0;
  return {
    ymd: `${year}-${month}-${day}`,
    monthKey: `${year}-${month}`,
    hour,
  };
}

export function parseYmdUtc(ymd: string): Date {
  const [y, m, d] = ymd.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
}

export function formatUtcDateYmd(dt: Date): string {
  const y = dt.getUTCFullYear();
  const m = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const d = String(dt.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function addDaysYmd(ymd: string, deltaDays: number): string {
  const dt = parseYmdUtc(ymd);
  dt.setUTCDate(dt.getUTCDate() + deltaDays);
  return formatUtcDateYmd(dt);
}

export function diffDaysInclusive(startYmd: string, endYmd: string): number {
  const start = parseYmdUtc(startYmd).getTime();
  const end = parseYmdUtc(endYmd).getTime();
  return Math.max(1, Math.round((end - start) / 86_400_000) + 1);
}

export function getWeekStartYmd(ymd: string): string {
  const dt = parseYmdUtc(ymd);
  const utcDay = dt.getUTCDay(); // 0=Sun..6=Sat
  const offsetToMonday = utcDay === 0 ? -6 : 1 - utcDay;
  dt.setUTCDate(dt.getUTCDate() + offsetToMonday);
  return formatUtcDateYmd(dt);
}

export function resolvePresetDateRange(
  preset: DateRangePreset,
  now: Date = new Date(),
  timezone?: string,
  custom?: { startDate?: string; endDate?: string }
): BusinessDateRange {
  const tz = resolveSafeTimezone(timezone);
  const { ymd: todayYmd } = toZonedParts(now, tz);

  if (preset === 'today') {
    return { preset, startDate: todayYmd, endDate: todayYmd };
  }
  if (preset === '7d') {
    return { preset, startDate: addDaysYmd(todayYmd, -6), endDate: todayYmd };
  }
  if (preset === '30d') {
    return { preset, startDate: addDaysYmd(todayYmd, -29), endDate: todayYmd };
  }
  if (preset === '90d') {
    return { preset, startDate: addDaysYmd(todayYmd, -89), endDate: todayYmd };
  }
  if (preset === '12m') {
    const [y, m] = todayYmd.split('-').map(Number);
    const startDt = new Date(Date.UTC(y, m - 1 - 11, 1, 12, 0, 0));
    return { preset, startDate: formatUtcDateYmd(startDt), endDate: todayYmd };
  }

  // Custom range
  const rawStart = custom?.startDate && isValidYmd(custom.startDate) ? custom.startDate : addDaysYmd(todayYmd, -29);
  const rawEnd = custom?.endDate && isValidYmd(custom.endDate) ? custom.endDate : todayYmd;
  let startDate = rawStart <= rawEnd ? rawStart : rawEnd;
  const endDate = rawStart <= rawEnd ? rawEnd : rawStart;

  if (diffDaysInclusive(startDate, endDate) > 366) {
    startDate = addDaysYmd(endDate, -365);
  }
  return { preset: 'custom', startDate, endDate };
}

export function getPreviousPeriodRange(startDate: string, endDate: string): {
  prevStartDate: string;
  prevEndDate: string;
} {
  const spanDays = diffDaysInclusive(startDate, endDate);
  const prevEndDate = addDaysYmd(startDate, -1);
  const prevStartDate = addDaysYmd(prevEndDate, -(spanDays - 1));
  return { prevStartDate, prevEndDate };
}

export function getDefaultGranularityForPreset(preset: DateRangePreset, startDate?: string, endDate?: string): ChartGranularity {
  if (preset === 'today') return 'hourly';
  if (preset === '7d' || preset === '30d') return 'daily';
  if (preset === '90d') return 'weekly';
  if (preset === '12m') return 'monthly';
  if (startDate && endDate) {
    const days = diffDaysInclusive(startDate, endDate);
    if (days <= 2) return 'hourly';
    if (days <= 45) return 'daily';
    if (days <= 180) return 'weekly';
    return 'monthly';
  }
  return 'daily';
}

interface NormalizedRecord {
  ymd: string;
  hourKey: string; // YYYY-MM-DDTHH
  value: number;
  count: number;
  dealsCount: number;
  activitiesCount: number;
  hasIntraDayTimestamp: boolean;
}

function buildHourKey(ymd: string, hour: number): string {
  return `${ymd}T${String(hour).padStart(2, '0')}`;
}

function extractRecordsForMetric(
  metric: BusinessMetricId,
  dataset: DashboardMetricsDataset,
  timezone: string
): NormalizedRecord[] {
  const records: NormalizedRecord[] = [];

  if (metric === 'revenue') {
    for (const inv of dataset.invoices) {
      if (inv.status === 'draft' || inv.status === 'cancelled') continue;
      const createdParts = toZonedParts(inv.createdAt, timezone);
      const ymd = isValidYmd(inv.issueDate) ? inv.issueDate : createdParts.ymd;
      const value = Number.isFinite(inv.totalAmount) ? Math.max(0, inv.totalAmount) : 0;
      records.push({
        ymd,
        hourKey: buildHourKey(createdParts.ymd, createdParts.hour),
        value,
        count: 1,
        dealsCount: 0,
        activitiesCount: 0,
        hasIntraDayTimestamp: Number.isFinite(inv.createdAt.getTime()),
      });
    }
    return records;
  }

  if (metric === 'expenses') {
    for (const exp of dataset.expenses) {
      if (exp.status === 'rejected') continue;
      const createdParts = toZonedParts(exp.createdAt, timezone);
      const ymd = isValidYmd(exp.expenseDate) ? exp.expenseDate : createdParts.ymd;
      const value = Number.isFinite(exp.totalAmount) ? Math.max(0, exp.totalAmount) : 0;
      records.push({
        ymd,
        hourKey: buildHourKey(createdParts.ymd, createdParts.hour),
        value,
        count: 1,
        dealsCount: 0,
        activitiesCount: 0,
        hasIntraDayTimestamp: Number.isFinite(exp.createdAt.getTime()),
      });
    }
    return records;
  }

  if (metric === 'orders') {
    for (const order of dataset.orders) {
      if (order.status === 'cancelled') continue;
      const parts = toZonedParts(order.createdAt, timezone);
      records.push({
        ymd: parts.ymd,
        hourKey: buildHourKey(parts.ymd, parts.hour),
        value: 1,
        count: 1,
        dealsCount: 0,
        activitiesCount: 0,
        hasIntraDayTimestamp: true,
      });
    }
    return records;
  }

  if (metric === 'customers') {
    for (const contact of dataset.contacts) {
      const parts = toZonedParts(contact.createdAt, timezone);
      records.push({
        ymd: parts.ymd,
        hourKey: buildHourKey(parts.ymd, parts.hour),
        value: 1,
        count: 1,
        dealsCount: 0,
        activitiesCount: 0,
        hasIntraDayTimestamp: true,
      });
    }
    return records;
  }

  // sales_activity
  for (const deal of dataset.deals) {
    const parts = toZonedParts(deal.createdAt, timezone);
    records.push({
      ymd: parts.ymd,
      hourKey: buildHourKey(parts.ymd, parts.hour),
      value: 1,
      count: 1,
      dealsCount: 1,
      activitiesCount: 0,
      hasIntraDayTimestamp: true,
    });
  }
  for (const activity of dataset.crmActivities) {
    const dt = activity.occurredAt ?? activity.createdAt;
    const parts = toZonedParts(dt, timezone);
    records.push({
      ymd: parts.ymd,
      hourKey: buildHourKey(parts.ymd, parts.hour),
      value: 1,
      count: 1,
      dealsCount: 0,
      activitiesCount: 1,
      hasIntraDayTimestamp: true,
    });
  }
  return records;
}

const MONTH_FORMATTER = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  timeZone: 'UTC',
});

const MONTH_YEAR_FORMATTER = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  year: 'numeric',
  timeZone: 'UTC',
});

function formatDayShort(ymd: string): string {
  const dt = parseYmdUtc(ymd);
  return `${MONTH_FORMATTER.format(dt)} ${dt.getUTCDate()}`;
}

function formatDayFull(ymd: string): string {
  const dt = parseYmdUtc(ymd);
  return `${MONTH_FORMATTER.format(dt)} ${dt.getUTCDate()}, ${dt.getUTCFullYear()}`;
}

function buildBucketKeys(
  startDate: string,
  endDate: string,
  granularity: ChartGranularity
): Array<{ key: string; label: string; tooltipLabel: string }> {
  const buckets: Array<{ key: string; label: string; tooltipLabel: string }> = [];

  if (granularity === 'hourly') {
    // Limit hourly timeline cleanly to at most the trailing 3 days ending at endDate
    const span = diffDaysInclusive(startDate, endDate);
    const effectiveStart = span > 3 ? addDaysYmd(endDate, -2) : startDate;
    const daysCount = diffDaysInclusive(effectiveStart, endDate);

    for (let d = 0; d < daysCount; d++) {
      const ymd = addDaysYmd(effectiveStart, d);
      const dayTag = daysCount === 1 ? '' : `${formatDayShort(ymd)} `;
      for (let h = 0; h < 24; h++) {
        const hh = String(h).padStart(2, '0');
        buckets.push({
          key: `${ymd}T${hh}`,
          label: daysCount === 1 ? `${hh}:00` : h % 6 === 0 ? `${dayTag}${hh}:00` : `${hh}:00`,
          tooltipLabel: `${formatDayFull(ymd)} · ${hh}:00–${hh}:59`,
        });
      }
    }
    return buckets;
  }

  if (granularity === 'daily') {
    const span = diffDaysInclusive(startDate, endDate);
    for (let i = 0; i < span; i++) {
      const ymd = addDaysYmd(startDate, i);
      buckets.push({
        key: ymd,
        label: formatDayShort(ymd),
        tooltipLabel: formatDayFull(ymd),
      });
    }
    return buckets;
  }

  if (granularity === 'weekly') {
    let cursor = getWeekStartYmd(startDate);
    while (cursor <= endDate) {
      const weekEnd = addDaysYmd(cursor, 6);
      buckets.push({
        key: cursor,
        label: `Wk ${formatDayShort(cursor)}`,
        tooltipLabel: `${formatDayShort(cursor)} – ${formatDayFull(weekEnd)}`,
      });
      cursor = addDaysYmd(cursor, 7);
    }
    return buckets;
  }

  // monthly
  const [sy, sm] = startDate.split('-').map(Number);
  const [ey, em] = endDate.split('-').map(Number);
  let curY = sy;
  let curM = sm;
  while (curY < ey || (curY === ey && curM <= em)) {
    const key = `${curY}-${String(curM).padStart(2, '0')}`;
    const dt = new Date(Date.UTC(curY, curM - 1, 1, 12, 0, 0));
    buckets.push({
      key,
      label: MONTH_FORMATTER.format(dt),
      tooltipLabel: MONTH_YEAR_FORMATTER.format(dt),
    });
    curM += 1;
    if (curM > 12) {
      curM = 1;
      curY += 1;
    }
  }
  return buckets;
}

function getBucketKeyForRecord(
  record: NormalizedRecord,
  granularity: ChartGranularity
): string {
  if (granularity === 'hourly') return record.hourKey;
  if (granularity === 'daily') return record.ymd;
  if (granularity === 'weekly') return getWeekStartYmd(record.ymd);
  return record.ymd.slice(0, 7);
}

export function buildBusinessMetricSeries(params: {
  metric: BusinessMetricId;
  granularity: ChartGranularity;
  dateRange: BusinessDateRange;
  dataset: DashboardMetricsDataset;
  timezone?: string;
}): BusinessMetricSeriesResult {
  const timezone = resolveSafeTimezone(params.timezone);
  const { startDate, endDate } = params.dateRange;
  const { prevStartDate, prevEndDate } = getPreviousPeriodRange(startDate, endDate);

  const records = extractRecordsForMetric(params.metric, params.dataset, timezone);
  const currentRecords = records.filter((r) => r.ymd >= startDate && r.ymd <= endDate);
  const previousRecords = records.filter((r) => r.ymd >= prevStartDate && r.ymd <= prevEndDate);

  // Determine whether intra-day timestamp fidelity is sufficient for hourly trends
  const spanDays = diffDaysInclusive(startDate, endDate);
  const distinctHourBuckets = new Set(
    currentRecords.filter((r) => r.hasIntraDayTimestamp).map((r) => r.hourKey)
  );
  const hourlySufficient =
    spanDays <= 3 &&
    currentRecords.length >= 2 &&
    distinctHourBuckets.size >= 2;

  let hourlyNote: string | null = null;
  if (params.granularity === 'hourly') {
    if (spanDays > 3) {
      hourlyNote =
        'Hourly view covers up to 3 days. Showing the trailing 72 hours of the selected range.';
    } else if (!hourlySufficient) {
      hourlyNote =
        currentRecords.length === 0
          ? null
          : 'At least 2 timestamped records across different hours are needed for an intra-day trend.';
    }
  }

  const currentBuckets = buildBucketKeys(startDate, endDate, params.granularity);
  const prevBuckets = buildBucketKeys(prevStartDate, prevEndDate, params.granularity);

  const currentAgg = new Map<
    string,
    { value: number; count: number; deals: number; activities: number }
  >();
  for (const r of currentRecords) {
    const key = getBucketKeyForRecord(r, params.granularity);
    const prev = currentAgg.get(key) ?? { value: 0, count: 0, deals: 0, activities: 0 };
    prev.value += r.value;
    prev.count += r.count;
    prev.deals += r.dealsCount;
    prev.activities += r.activitiesCount;
    currentAgg.set(key, prev);
  }

  const hasPreviousData = previousRecords.length > 0;
  const prevAgg = new Map<string, number>();
  if (hasPreviousData) {
    for (const r of previousRecords) {
      const key = getBucketKeyForRecord(r, params.granularity);
      prevAgg.set(key, (prevAgg.get(key) ?? 0) + r.value);
    }
  }

  const points: BusinessMetricPoint[] = currentBuckets.map((bucket, idx) => {
    const agg = currentAgg.get(bucket.key);
    const prevBucket = prevBuckets[idx];
    const previousValue =
      hasPreviousData && prevBucket ? Math.round((prevAgg.get(prevBucket.key) ?? 0) * 100) / 100 : null;

    let meta: string | undefined;
    if (params.metric === 'sales_activity' && agg && (agg.deals > 0 || agg.activities > 0)) {
      meta = `${agg.deals} deal${agg.deals === 1 ? '' : 's'} · ${agg.activities} activit${agg.activities === 1 ? 'y' : 'ies'}`;
    } else if (agg && agg.count > 0 && params.metric !== 'orders' && params.metric !== 'customers') {
      const noun = params.metric === 'revenue' ? 'invoice' : 'expense';
      meta = `${agg.count} ${noun}${agg.count === 1 ? '' : 's'}`;
    }

    return {
      key: bucket.key,
      label: bucket.label,
      tooltipLabel: bucket.tooltipLabel,
      value: Math.round((agg?.value ?? 0) * 100) / 100,
      previousValue,
      count: agg?.count ?? 0,
      meta,
    };
  });

  const totalValue =
    Math.round(currentRecords.reduce((sum, r) => sum + r.value, 0) * 100) / 100;
  const previousTotalValue = hasPreviousData
    ? Math.round(previousRecords.reduce((sum, r) => sum + r.value, 0) * 100) / 100
    : null;
  const deltaPercent =
    previousTotalValue !== null && previousTotalValue > 0
      ? Math.round(((totalValue - previousTotalValue) / previousTotalValue) * 1000) / 10
      : null;

  return {
    metric: params.metric,
    granularity: params.granularity,
    timezone,
    range: {
      startDate,
      endDate,
      prevStartDate,
      prevEndDate,
    },
    totalValue,
    previousTotalValue,
    deltaPercent,
    totalCount: currentRecords.length,
    hasData: currentRecords.length > 0,
    hourlySufficient,
    hourlyNote,
    points,
  };
}
