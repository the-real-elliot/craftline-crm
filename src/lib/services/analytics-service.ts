import {
  collection,
  getDocs,
  limit,
  query,
  where,
  writeBatch,
  type Timestamp,
} from 'firebase/firestore';
import { COLLECTIONS, requireFirebaseDb } from '@/lib/firebase/firestore';
import type {
  AnalyticsDailyAggregate,
  AnalyticsHourlyAggregate,
  AnalyticsRangePreset,
  AnalyticsSummaryMetrics,
} from '@/lib/types/platform-modules';
import {
  aggregateDailyBuckets,
  enumerateIsoDates,
  getDateRangeBounds,
} from '@/lib/analytics/analytics-core';

function toDate(value: unknown): Date {
  if (
    value &&
    typeof value === 'object' &&
    'toDate' in value &&
    typeof (value as Timestamp).toDate === 'function'
  ) {
    return (value as Timestamp).toDate();
  }
  return value instanceof Date ? value : new Date();
}

function toNumMap(raw: unknown): Record<string, number> {
  if (!raw || typeof raw !== 'object') return {};
  const out: Record<string, number> = {};
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (typeof v === 'number' && Number.isFinite(v) && v >= 0) {
      out[k] = v;
    }
  }
  return out;
}

function mapDailyBucket(id: string, data: Record<string, unknown>): AnalyticsDailyAggregate {
  return {
    id,
    organizationId: String(data.organizationId ?? ''),
    workspaceId: String(data.workspaceId ?? ''),
    websiteId: String(data.websiteId ?? ''),
    websiteName: String(data.websiteName ?? ''),
    date: String(data.date ?? ''),
    pageViews: Number(data.pageViews ?? 0),
    sessions: Number(data.sessions ?? 0),
    bounces: Number(data.bounces ?? 0),
    totalDurationMs: Number(data.totalDurationMs ?? 0),
    conversions: Number(data.conversions ?? 0),
    uniqueVisitorHashes: Array.isArray(data.uniqueVisitorHashes)
      ? data.uniqueVisitorHashes.map(String)
      : [],
    estimatedUniqueVisitors: Number(data.estimatedUniqueVisitors ?? 0),
    pages: toNumMap(data.pages),
    referrers: toNumMap(data.referrers),
    sources: toNumMap(data.sources),
    devices: toNumMap(data.devices),
    browsers: toNumMap(data.browsers),
    countries: toNumMap(data.countries),
    conversionEvents: toNumMap(data.conversionEvents),
    updatedAt: toDate(data.updatedAt),
  };
}

function mapHourlyBucket(id: string, data: Record<string, unknown>): AnalyticsHourlyAggregate {
  return {
    id,
    organizationId: String(data.organizationId ?? ''),
    workspaceId: String(data.workspaceId ?? ''),
    websiteId: String(data.websiteId ?? ''),
    hourBucket: String(data.hourBucket ?? ''),
    pageViews: Number(data.pageViews ?? 0),
    sessions: Number(data.sessions ?? 0),
    conversions: Number(data.conversions ?? 0),
    updatedAt: toDate(data.updatedAt),
  };
}

/**
 * Queries bounded daily & hourly aggregates (never scanning thousands of raw events on dashboard load).
 */
export async function fetchWorkspaceAnalyticsSummary(params: {
  organizationId: string;
  workspaceId: string;
  websiteId: string | 'all';
  preset: AnalyticsRangePreset;
  customStart?: string;
  customEnd?: string;
}): Promise<{
  summary: AnalyticsSummaryMetrics;
  hourlyBuckets: AnalyticsHourlyAggregate[];
  bounds: { startDate: string; endDate: string; prevStartDate: string; prevEndDate: string };
}> {
  const db = requireFirebaseDb();
  const bounds = getDateRangeBounds(params.preset, params.customStart, params.customEnd);
  const dateAxis = enumerateIsoDates(bounds.startDate, bounds.endDate);

  const dailyRef = collection(
    db,
    COLLECTIONS.ORGANIZATIONS,
    params.organizationId,
    COLLECTIONS.ANALYTICS_DAILY
  );
  const hourlyRef = collection(
    db,
    COLLECTIONS.ORGANIZATIONS,
    params.organizationId,
    COLLECTIONS.ANALYTICS_HOURLY
  );

  const [dailySnap, hourlySnap] = await Promise.all([
    getDocs(query(dailyRef, where('workspaceId', '==', params.workspaceId), limit(450))),
    getDocs(query(hourlyRef, where('workspaceId', '==', params.workspaceId), limit(72))).catch(
      () => null
    ),
  ]);

  const allBuckets = dailySnap.docs
    .map((d) => mapDailyBucket(d.id, d.data()))
    .filter((b) => params.websiteId === 'all' || b.websiteId === params.websiteId);

  const currentBuckets = allBuckets.filter(
    (b) => b.date >= bounds.startDate && b.date <= bounds.endDate
  );
  const previousBuckets = allBuckets.filter(
    (b) => b.date >= bounds.prevStartDate && b.date <= bounds.prevEndDate
  );

  const hourlyBuckets = (hourlySnap?.docs ?? [])
    .map((d) => mapHourlyBucket(d.id, d.data()))
    .filter((h) => params.websiteId === 'all' || h.websiteId === params.websiteId)
    .sort((a, b) => b.hourBucket.localeCompare(a.hourBucket))
    .slice(0, 24);

  const summary = aggregateDailyBuckets({
    currentBuckets,
    previousBuckets,
    dateAxis,
  });

  return { summary, hourlyBuckets, bounds };
}

/**
 * Spark-compatible manual / client-triggered retention cleanup (replaces paid Blaze TTL / cron jobs).
 * Deletes expired event logs in batches up to 200 documents per trigger.
 */
export async function purgeExpiredAnalyticsEvents(params: {
  organizationId: string;
  workspaceId: string;
  retentionDays: number;
}): Promise<{ deletedCount: number; scannedCount: number }> {
  const db = requireFirebaseDb();
  const eventsRef = collection(
    db,
    COLLECTIONS.ORGANIZATIONS,
    params.organizationId,
    COLLECTIONS.ANALYTICS_EVENTS
  );
  const snap = await getDocs(
    query(eventsRef, where('workspaceId', '==', params.workspaceId), limit(200))
  );

  const cutoffMs = Date.now() - Math.max(1, params.retentionDays) * 86_400_000;
  const nowMs = Date.now();
  const expiredDocs = snap.docs.filter((d) => {
    const data = d.data();
    const exp = data.expiresAt ? toDate(data.expiresAt).getTime() : null;
    const occurred = toDate(data.occurredAt).getTime();
    return (exp !== null && exp <= nowMs) || occurred < cutoffMs;
  });

  if (expiredDocs.length === 0) {
    return { deletedCount: 0, scannedCount: snap.size };
  }

  const batch = writeBatch(db);
  for (const d of expiredDocs) {
    batch.delete(d.ref);
  }
  await batch.commit();

  return { deletedCount: expiredDocs.length, scannedCount: snap.size };
}
