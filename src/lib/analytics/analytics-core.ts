import type {
  AnalyticsBreakdownItem,
  AnalyticsDailyAggregate,
  AnalyticsRangePreset,
  AnalyticsSummaryMetrics,
  AnalyticsTrendPoint,
} from '../types/platform-modules.ts';

const FORBIDDEN_PROP_KEY_REGEX =
  /(pass(word|wd)?|secret|token|auth|jwt|bearer|api[_-]?key|card|cc|cvv|cvc|iban|ssn|tax[_-]?id|email|phone|mobile|address)/i;

export function toIsoUtcDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export function stripQueryAndHash(rawPath: string): string {
  const trimmed = (rawPath || '/').trim();
  const base = trimmed.split('?')[0].split('#')[0] || '/';
  return (base.startsWith('/') ? base : `/${base}`).slice(0, 240);
}

export function normalizeReferrerHost(rawReferrer: string): string {
  const clean = rawReferrer.trim();
  if (!clean) return 'Direct';
  try {
    const parsed = new URL(clean.startsWith('http') ? clean : `https://${clean}`);
    return parsed.hostname.toLowerCase().replace(/^www\./, '').slice(0, 120) || 'Direct';
  } catch {
    return 'Direct';
  }
}

export function classifyTrafficSource(referrerHost: string, utmSource?: string): string {
  const cleanUtm = (utmSource ?? '').trim().toLowerCase().slice(0, 40);
  if (cleanUtm) return cleanUtm;
  if (!referrerHost || referrerHost === 'Direct') return 'Direct';
  if (/google\.|bing\.com|duckduckgo\.com|yahoo\.com|search\.yahoo/i.test(referrerHost)) {
    return 'Organic Search';
  }
  if (/facebook\.com|instagram\.com|linkedin\.com|t\.co|x\.com|twitter\.com|reddit\.com|youtube\.com/i.test(referrerHost)) {
    return 'Social';
  }
  return 'Referral';
}

export function sanitizeAnalyticsProperties(
  rawProps: Record<string, unknown> | undefined
): Record<string, string | number | boolean> {
  if (!rawProps || typeof rawProps !== 'object') return {};
  const clean: Record<string, string | number | boolean> = {};
  let count = 0;
  for (const [k, v] of Object.entries(rawProps)) {
    if (count >= 10) break;
    const key = k.trim().slice(0, 48);
    if (!key || FORBIDDEN_PROP_KEY_REGEX.test(key)) continue;
    if (typeof v === 'string') {
      if (/@/.test(v) || /\b\d{13,19}\b/.test(v)) continue; // Avoid accidental email/card values
      clean[key] = v.trim().slice(0, 120);
      count++;
    } else if (typeof v === 'number' && Number.isFinite(v)) {
      clean[key] = v;
      count++;
    } else if (typeof v === 'boolean') {
      clean[key] = v;
      count++;
    }
  }
  return clean;
}

export interface SanitizedTrackerEvent {
  websiteId: string;
  eventType: 'pageview' | 'custom' | 'conversion' | 'session_end';
  eventName: string;
  path: string;
  referrerHost: string;
  source: string;
  deviceType: 'desktop' | 'tablet' | 'mobile' | 'unknown';
  browser: string;
  sessionId: string;
  visitorHash: string;
  clientEventId: string | null;
  durationMs: number;
  isNewSession: boolean;
  isNewVisitor: boolean;
  isBounce: boolean;
  properties: Record<string, string | number | boolean>;
}

/**
 * Derives coarse device and browser categories from a User-Agent string without fingerprinting.
 */
export function parseDeviceAndBrowserCategory(userAgent: string): {
  deviceType: SanitizedTrackerEvent['deviceType'];
  browser: string;
} {
  const ua = String(userAgent || '');
  if (!ua.trim()) {
    return { deviceType: 'unknown', browser: 'Other' };
  }

  let deviceType: SanitizedTrackerEvent['deviceType'] = 'unknown';
  if (/Tablet|iPad|PlayBook|Silk|Android(?!.*Mobile)/i.test(ua)) {
    deviceType = 'tablet';
  } else if (/Mobi|iPhone|iPod|Android.*Mobile|Windows Phone|BlackBerry/i.test(ua)) {
    deviceType = 'mobile';
  } else if (/Windows|Macintosh|Mac OS X|Linux|CrOS|X11/i.test(ua)) {
    deviceType = 'desktop';
  }

  let browser = 'Other';
  if (/EdgA?\/|Edge\//i.test(ua)) {
    browser = 'Edge';
  } else if (/OPR\/|Opera\//i.test(ua)) {
    browser = 'Opera';
  } else if (/Chrome\/|CriOS\//i.test(ua)) {
    browser = 'Chrome';
  } else if (/Firefox\/|FxiOS\//i.test(ua)) {
    browser = 'Firefox';
  } else if (/Safari\//i.test(ua)) {
    browser = 'Safari';
  }

  return { deviceType, browser };
}

export function sanitizeTrackerEventPayload(raw: Record<string, unknown>): SanitizedTrackerEvent | null {
  const websiteId = typeof raw.websiteId === 'string' ? raw.websiteId.trim().slice(0, 128) : '';
  if (!websiteId || !/^[A-Za-z0-9_-]{4,128}$/.test(websiteId)) return null;

  const rawType = raw.eventType;
  const eventType: SanitizedTrackerEvent['eventType'] =
    rawType === 'custom' || rawType === 'conversion' || rawType === 'session_end'
      ? rawType
      : 'pageview';

  const eventNameRaw = typeof raw.eventName === 'string' ? raw.eventName.trim() : eventType;
  const eventName = (eventNameRaw || eventType).replace(/[^a-zA-Z0-9_.:-]/g, '_').slice(0, 64);

  const path = stripQueryAndHash(typeof raw.path === 'string' ? raw.path : '/');
  const referrerHost = normalizeReferrerHost(typeof raw.referrer === 'string' ? raw.referrer : '');
  const source = classifyTrafficSource(
    referrerHost,
    typeof raw.utmSource === 'string' ? raw.utmSource : undefined
  );

  const parsedUa = parseDeviceAndBrowserCategory(
    typeof raw.userAgent === 'string' ? raw.userAgent : ''
  );

  const rawDevice = raw.deviceType;
  const deviceType: SanitizedTrackerEvent['deviceType'] =
    rawDevice === 'desktop' || rawDevice === 'tablet' || rawDevice === 'mobile'
      ? rawDevice
      : parsedUa.deviceType;

  const browserRaw = typeof raw.browser === 'string' ? raw.browser.trim() : '';
  const browser = (browserRaw || parsedUa.browser || 'Other').slice(0, 40);

  const sessionIdRaw = typeof raw.sessionId === 'string' ? raw.sessionId.trim() : '';
  const visitorHashRaw =
    typeof raw.visitorHash === 'string' && raw.visitorHash.trim()
      ? raw.visitorHash.trim()
      : typeof raw.visitorId === 'string'
        ? raw.visitorId.trim()
        : '';
  const clientEventIdRaw = typeof raw.clientEventId === 'string' ? raw.clientEventId.trim() : '';
  const sessionId = /^[A-Za-z0-9_-]{6,64}$/.test(sessionIdRaw) ? sessionIdRaw : 'anon-session';
  const visitorHash = /^[A-Za-z0-9_-]{6,64}$/.test(visitorHashRaw) ? visitorHashRaw : sessionId;
  const clientEventId = /^[A-Za-z0-9_-]{6,64}$/.test(clientEventIdRaw) ? clientEventIdRaw : null;

  const durationRaw = typeof raw.durationMs === 'number' && Number.isFinite(raw.durationMs)
    ? raw.durationMs
    : 0;
  const durationMs = Math.max(0, Math.min(Math.round(durationRaw), 3_600_000));
  const isNewSession = raw.isNewSession === true;
  const isNewVisitor =
    raw.isNewVisitor === true || (raw.isNewVisitor === undefined && isNewSession);

  return {
    websiteId,
    eventType,
    eventName,
    path,
    referrerHost,
    source,
    deviceType,
    browser,
    sessionId,
    visitorHash,
    clientEventId,
    durationMs,
    isNewSession,
    isNewVisitor,
    isBounce: raw.isBounce === true,
    properties: sanitizeAnalyticsProperties(
      raw.properties && typeof raw.properties === 'object'
        ? (raw.properties as Record<string, unknown>)
        : undefined
    ),
  };
}

export function getDateRangeBounds(
  preset: AnalyticsRangePreset,
  customStart?: string,
  customEnd?: string,
  now = new Date()
): { startDate: string; endDate: string; prevStartDate: string; prevEndDate: string } {
  const todayUtc = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));

  const addDays = (d: Date, delta: number) => {
    const copy = new Date(d);
    copy.setUTCDate(copy.getUTCDate() + delta);
    return copy;
  };

  let start = todayUtc;
  let end = todayUtc;

  if (preset === 'yesterday') {
    start = addDays(todayUtc, -1);
    end = addDays(todayUtc, -1);
  } else if (preset === '7d') {
    start = addDays(todayUtc, -6);
  } else if (preset === '30d') {
    start = addDays(todayUtc, -29);
  } else if (preset === '90d') {
    start = addDays(todayUtc, -89);
  } else if (preset === 'custom' && customStart && customEnd) {
    const parsedStart = new Date(`${customStart}T00:00:00Z`);
    const parsedEnd = new Date(`${customEnd}T00:00:00Z`);
    if (!Number.isNaN(parsedStart.getTime()) && !Number.isNaN(parsedEnd.getTime())) {
      start = parsedStart <= parsedEnd ? parsedStart : parsedEnd;
      end = parsedStart <= parsedEnd ? parsedEnd : parsedStart;
    }
  }

  const daySpan = Math.max(1, Math.round((end.getTime() - start.getTime()) / 86_400_000) + 1);
  const prevEnd = addDays(start, -1);
  const prevStart = addDays(prevEnd, -(daySpan - 1));

  return {
    startDate: toIsoUtcDate(start),
    endDate: toIsoUtcDate(end),
    prevStartDate: toIsoUtcDate(prevStart),
    prevEndDate: toIsoUtcDate(prevEnd),
  };
}

export function enumerateIsoDates(startDate: string, endDate: string, maxDays = 95): string[] {
  const start = new Date(`${startDate}T00:00:00Z`);
  const end = new Date(`${endDate}T00:00:00Z`);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || start > end) return [];
  const dates: string[] = [];
  const cursor = new Date(start);
  while (cursor <= end && dates.length < maxDays) {
    dates.push(toIsoUtcDate(cursor));
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }
  return dates;
}

function mergeCounterMaps(target: Record<string, number>, incoming: Record<string, number>) {
  for (const [key, val] of Object.entries(incoming)) {
    if (typeof val === 'number' && val > 0) {
      target[key] = (target[key] ?? 0) + val;
    }
  }
}

function toBreakdownList(map: Record<string, number>, maxItems = 10): AnalyticsBreakdownItem[] {
  const entries = Object.entries(map).filter(([, count]) => count > 0);
  const total = entries.reduce((sum, [, count]) => sum + count, 0);
  return entries
    .sort((a, b) => b[1] - a[1])
    .slice(0, maxItems)
    .map(([label, count]) => ({
      label,
      count,
      percent: total > 0 ? Math.round((count / total) * 1000) / 10 : 0,
    }));
}

export function computeDeltaPercent(current: number, previous: number): number | null {
  if (previous <= 0) return current > 0 ? 100 : null;
  return Math.round(((current - previous) / previous) * 1000) / 10;
}

export function aggregateDailyBuckets(params: {
  currentBuckets: AnalyticsDailyAggregate[];
  previousBuckets?: AnalyticsDailyAggregate[];
  dateAxis: string[];
}): AnalyticsSummaryMetrics {
  const { currentBuckets, previousBuckets = [], dateAxis } = params;

  const byDate = new Map<string, AnalyticsDailyAggregate[]>();
  for (const d of dateAxis) byDate.set(d, []);
  for (const b of currentBuckets) {
    const arr = byDate.get(b.date) ?? [];
    arr.push(b);
    byDate.set(b.date, arr);
  }

  let pageViews = 0;
  let sessions = 0;
  let bounces = 0;
  let totalDurationMs = 0;
  let conversions = 0;
  let sumEstimatedVisitors = 0;
  const uniqueHashes = new Set<string>();

  const pages: Record<string, number> = {};
  const referrers: Record<string, number> = {};
  const sources: Record<string, number> = {};
  const devices: Record<string, number> = {};
  const browsers: Record<string, number> = {};
  const countries: Record<string, number> = {};
  const conversionEvents: Record<string, number> = {};

  for (const b of currentBuckets) {
    pageViews += b.pageViews;
    sessions += b.sessions;
    bounces += b.bounces;
    totalDurationMs += b.totalDurationMs;
    conversions += b.conversions;
    sumEstimatedVisitors += b.estimatedUniqueVisitors;
    for (const h of b.uniqueVisitorHashes) uniqueHashes.add(h);
    mergeCounterMaps(pages, b.pages);
    mergeCounterMaps(referrers, b.referrers);
    mergeCounterMaps(sources, b.sources);
    mergeCounterMaps(devices, b.devices);
    mergeCounterMaps(browsers, b.browsers);
    mergeCounterMaps(countries, b.countries);
    mergeCounterMaps(conversionEvents, b.conversionEvents);
  }

  const trendSeries: AnalyticsTrendPoint[] = dateAxis.map((date) => {
    const docs = byDate.get(date) ?? [];
    const dayHashes = new Set<string>();
    let dayViews = 0;
    let daySessions = 0;
    let dayConversions = 0;
    let dayEst = 0;
    for (const doc of docs) {
      dayViews += doc.pageViews;
      daySessions += doc.sessions;
      dayConversions += doc.conversions;
      dayEst += doc.estimatedUniqueVisitors;
      for (const h of doc.uniqueVisitorHashes) dayHashes.add(h);
    }
    return {
      date,
      pageViews: dayViews,
      visitors: dayHashes.size > 0 ? Math.max(dayHashes.size, dayEst) : dayEst,
      sessions: daySessions,
      conversions: dayConversions,
    };
  });

  const uniqueVisitors =
    uniqueHashes.size > 0
      ? Math.max(uniqueHashes.size, sumEstimatedVisitors > 400 ? sumEstimatedVisitors : uniqueHashes.size)
      : sumEstimatedVisitors;
  const totalVisitors = Math.max(sumEstimatedVisitors, uniqueVisitors);

  const prevViews = previousBuckets.reduce((s, b) => s + b.pageViews, 0);
  const prevSessions = previousBuckets.reduce((s, b) => s + b.sessions, 0);
  const prevConversions = previousBuckets.reduce((s, b) => s + b.conversions, 0);
  const prevVisitors = previousBuckets.reduce((s, b) => s + b.estimatedUniqueVisitors, 0);

  return {
    totalVisitors,
    uniqueVisitors,
    pageViews,
    sessions,
    bounceRatePercent: sessions > 0 ? Math.min(100, Math.round((bounces / sessions) * 1000) / 10) : 0,
    avgSessionDurationSec: sessions > 0 ? Math.round(totalDurationMs / sessions / 1000) : 0,
    conversions,
    previousPeriodComparison: {
      pageViewsDeltaPct: computeDeltaPercent(pageViews, prevViews),
      visitorsDeltaPct: computeDeltaPercent(uniqueVisitors, prevVisitors),
      sessionsDeltaPct: computeDeltaPercent(sessions, prevSessions),
      conversionsDeltaPct: computeDeltaPercent(conversions, prevConversions),
    },
    trendSeries,
    topPages: toBreakdownList(pages),
    trafficSources: toBreakdownList(sources),
    referrers: toBreakdownList(referrers),
    devices: toBreakdownList(devices),
    browsers: toBreakdownList(browsers),
    countries: toBreakdownList(countries),
    conversionBreakdown: toBreakdownList(conversionEvents),
    isDemo: false,
  };
}

/**
 * Strictly isolated in-memory demo preview dataset — NEVER stored into Firestore.
 */
export function buildDemoAnalyticsSummary(dateAxis: string[]): AnalyticsSummaryMetrics {
  const effectiveDates =
    dateAxis.length > 0 ? dateAxis : enumerateIsoDates('2026-11-22', '2026-11-29');

  const trendSeries: AnalyticsTrendPoint[] = effectiveDates.map((date, idx) => {
    const wave = Math.round(Math.sin(idx * 0.85) * 42);
    const pageViews = 280 + idx * 18 + wave;
    const visitors = Math.round(pageViews * 0.62);
    const sessions = Math.round(pageViews * 0.72);
    const conversions = Math.max(4, Math.round(sessions * 0.045));
    return { date, pageViews, visitors, sessions, conversions };
  });

  const pageViews = trendSeries.reduce((s, d) => s + d.pageViews, 0);
  const totalVisitors = trendSeries.reduce((s, d) => s + d.visitors, 0);
  const sessions = trendSeries.reduce((s, d) => s + d.sessions, 0);
  const conversions = trendSeries.reduce((s, d) => s + d.conversions, 0);

  return {
    totalVisitors,
    uniqueVisitors: Math.round(totalVisitors * 0.84),
    pageViews,
    sessions,
    bounceRatePercent: 38.4,
    avgSessionDurationSec: 164,
    conversions,
    previousPeriodComparison: {
      pageViewsDeltaPct: 18.6,
      visitorsDeltaPct: 14.2,
      sessionsDeltaPct: 15.9,
      conversionsDeltaPct: 22.5,
    },
    trendSeries,
    topPages: [
      { label: '/', count: Math.round(pageViews * 0.44), percent: 44 },
      { label: '/pricing', count: Math.round(pageViews * 0.21), percent: 21 },
      { label: '/features', count: Math.round(pageViews * 0.16), percent: 16 },
      { label: '/contact', count: Math.round(pageViews * 0.11), percent: 11 },
      { label: '/about', count: Math.round(pageViews * 0.08), percent: 8 },
    ],
    trafficSources: [
      { label: 'Organic Search', count: Math.round(sessions * 0.42), percent: 42 },
      { label: 'Direct', count: Math.round(sessions * 0.31), percent: 31 },
      { label: 'Social', count: Math.round(sessions * 0.17), percent: 17 },
      { label: 'Referral', count: Math.round(sessions * 0.1), percent: 10 },
    ],
    referrers: [
      { label: 'google.com', count: Math.round(sessions * 0.39), percent: 39 },
      { label: 'Direct', count: Math.round(sessions * 0.31), percent: 31 },
      { label: 'linkedin.com', count: Math.round(sessions * 0.13), percent: 13 },
      { label: 'producthunt.com', count: Math.round(sessions * 0.09), percent: 9 },
      { label: 'bing.com', count: Math.round(sessions * 0.08), percent: 8 },
    ],
    devices: [
      { label: 'desktop', count: Math.round(sessions * 0.64), percent: 64 },
      { label: 'mobile', count: Math.round(sessions * 0.31), percent: 31 },
      { label: 'tablet', count: Math.round(sessions * 0.05), percent: 5 },
    ],
    browsers: [
      { label: 'Chrome', count: Math.round(sessions * 0.58), percent: 58 },
      { label: 'Safari', count: Math.round(sessions * 0.24), percent: 24 },
      { label: 'Edge', count: Math.round(sessions * 0.1), percent: 10 },
      { label: 'Firefox', count: Math.round(sessions * 0.08), percent: 8 },
    ],
    countries: [
      { label: 'US', count: Math.round(sessions * 0.41), percent: 41 },
      { label: 'GB', count: Math.round(sessions * 0.18), percent: 18 },
      { label: 'IN', count: Math.round(sessions * 0.16), percent: 16 },
      { label: 'CA', count: Math.round(sessions * 0.13), percent: 13 },
      { label: 'DE', count: Math.round(sessions * 0.12), percent: 12 },
    ],
    conversionBreakdown: [
      { label: 'waitlist_signup', count: Math.round(conversions * 0.56), percent: 56 },
      { label: 'demo_request', count: Math.round(conversions * 0.28), percent: 28 },
      { label: 'pricing_cta', count: Math.round(conversions * 0.16), percent: 16 },
    ],
    isDemo: true,
  };
}
