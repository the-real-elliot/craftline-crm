export const PUBLIC_SITE_WEBSITE_ID = 'craftline-site';

export const INTERNAL_APP_ROUTE_PREFIXES = [
  '/dashboard',
  '/crm',
  '/modules',
  '/settings',
  '/hosting',
  '/analytics',
  '/backend',
  '/api-management',
  '/finance',
  '/portals',
  '/portal',
  '/notifications',
  '/onboarding',
  '/webstudio',
  '/login',
  '/register',
  '/forgot-password',
  '/verify-email',
] as const;

const SENSITIVE_PROP_KEY =
  /(password|passcode|token|secret|cvv|cvc|pan|card|ssn|otp|auth|email|phone|authorization|cookie|session)/i;
const SENSITIVE_EMAIL_VALUE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const SENSITIVE_DIGIT_SEQUENCE = /(?:\d[ -]*?){13,19}/;

/**
 * Normalizes a URL path for analytics aggregation (strips query/hash and trailing slash except '/').
 */
export function normalizeTrackPath(rawPath: string): string {
  const withoutHash = String(rawPath || '/').split('#')[0] ?? '/';
  const withoutQuery = withoutHash.split('?')[0] ?? '/';
  let cleaned = withoutQuery.replace(/\/{2,}/g, '/').trim();
  if (!cleaned.startsWith('/')) {
    cleaned = '/' + cleaned;
  }
  if (cleaned.length > 1 && cleaned.endsWith('/')) {
    cleaned = cleaned.slice(0, -1);
  }
  return cleaned.slice(0, 220) || '/';
}

/**
 * Returns true if the route belongs to internal authenticated Craftline workflows or auth screens,
 * which must never be recorded as public website visitor traffic.
 */
export function isInternalAppRoute(pathname: string): boolean {
  const normalized = normalizeTrackPath(pathname).toLowerCase();
  return INTERNAL_APP_ROUTE_PREFIXES.some(
    (prefix) => normalized === prefix || normalized.startsWith(`${prefix}/`)
  );
}

/**
 * Strips any accidental credentials, emails, tokens, or payment card numbers from event properties.
 */
export function scrubAnalyticsProperties(
  raw: Record<string, unknown> | undefined
): Record<string, string | number | boolean> {
  if (!raw || typeof raw !== 'object') return {};
  const result: Record<string, string | number | boolean> = {};
  let count = 0;

  for (const [key, value] of Object.entries(raw)) {
    if (count >= 8) break;
    const cleanKey = key.trim().slice(0, 48);
    if (!cleanKey || SENSITIVE_PROP_KEY.test(cleanKey)) continue;

    if (typeof value === 'boolean' || (typeof value === 'number' && Number.isFinite(value))) {
      result[cleanKey] = value;
      count += 1;
    } else if (typeof value === 'string') {
      const trimmed = value.trim().slice(0, 120);
      if (
        trimmed &&
        !SENSITIVE_EMAIL_VALUE.test(trimmed) &&
        !SENSITIVE_DIGIT_SEQUENCE.test(trimmed)
      ) {
        result[cleanKey] = trimmed;
        count += 1;
      }
    }
  }
  return result;
}

/**
 * Checks browser privacy signals (Do Not Track and explicit user opt-out/consent state).
 */
export function isAnalyticsTrackingOptedOut(params: {
  doNotTrack?: string | null;
  optOutFlag?: string | null;
  requireExplicitConsent?: boolean;
  consentGranted?: string | null;
}): boolean {
  const dnt = String(params.doNotTrack ?? '').trim().toLowerCase();
  if (dnt === '1' || dnt === 'yes') return true;
  if (params.optOutFlag === '1' || params.optOutFlag === 'denied') return true;
  if (params.requireExplicitConsent && params.consentGranted !== 'granted') {
    return true;
  }
  return false;
}

/**
 * Validates and normalizes the analytics gateway collect endpoint URL.
 * Returns null if no valid collector endpoint is configured.
 */
export function resolveAnalyticsCollectEndpoint(rawGatewayBaseUrl?: string | null): string | null {
  const trimmed = String(rawGatewayBaseUrl ?? '').trim().replace(/\/+$/, '');
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    const isHttps = parsed.protocol === 'https:';
    const isLocalHttp =
      parsed.protocol === 'http:' &&
      (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1');
    if (!isHttps && !isLocalHttp) return null;
    if (trimmed.endsWith('/v1/analytics/collect')) return trimmed;
    return `${parsed.origin}${parsed.pathname.replace(/\/+$/, '')}/v1/analytics/collect`;
  } catch {
    return null;
  }
}

export interface TrackerDedupeCache {
  shouldSend(signature: string, nowMs?: number): boolean;
  reset(): void;
}

/**
 * Time-bounded signature cache preventing duplicate page-view or rapid double-click events
 * across React strict remounts and Next.js client navigation hooks.
 */
export function createTrackerDedupeCache(windowMs: number = 2000): TrackerDedupeCache {
  const recent = new Map<string, number>();
  return {
    shouldSend(signature: string, nowMs: number = Date.now()): boolean {
      const prev = recent.get(signature);
      if (prev !== undefined && nowMs - prev < windowMs) {
        return false;
      }
      recent.set(signature, nowMs);
      if (recent.size > 40) {
        const cutoff = nowMs - windowMs;
        for (const [k, ts] of recent.entries()) {
          if (ts < cutoff) recent.delete(k);
        }
      }
      return true;
    },
    reset(): void {
      recent.clear();
    },
  };
}
