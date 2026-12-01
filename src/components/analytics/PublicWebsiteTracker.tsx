'use client';

import { useEffect, useMemo, useRef } from 'react';
import { usePathname } from 'next/navigation';
import {
  PUBLIC_SITE_WEBSITE_ID,
  createTrackerDedupeCache,
  isAnalyticsTrackingOptedOut,
  isInternalAppRoute,
  normalizeTrackPath,
  resolveAnalyticsCollectEndpoint,
  scrubAnalyticsProperties,
  type TrackerDedupeCache,
} from '@/lib/analytics/public-tracker-core';

interface CraftlineAnalyticsGlobal {
  track: (eventName: string, properties?: Record<string, unknown>) => void;
  trackConversion: (eventName?: string, properties?: Record<string, unknown>) => void;
  optOut: () => void;
  grantConsent: () => void;
}

declare global {
  interface Window {
    craftlineAnalytics?: CraftlineAnalyticsGlobal;
  }
}

const OPT_OUT_KEY = 'craftline_analytics_opt_out';
const CONSENT_KEY = 'craftline_analytics_consent';

function randomHex(bytes: number): string {
  const arr = new Uint8Array(bytes);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(arr);
  } else {
    for (let i = 0; i < bytes; i++) arr[i] = Math.floor(Math.random() * 256);
  }
  return Array.from(arr, (b) => b.toString(16).padStart(2, '0')).join('');
}

function getOptOutStatus(): boolean {
  if (typeof window === 'undefined') return true;
  let optOutFlag: string | null = null;
  let consentGranted: string | null = null;
  try {
    optOutFlag = window.localStorage.getItem(OPT_OUT_KEY);
    consentGranted = window.localStorage.getItem(CONSENT_KEY);
  } catch {
    // Storage restricted; continue with cookieless session ID unless DNT is enabled.
  }
  return isAnalyticsTrackingOptedOut({
    doNotTrack: window.navigator?.doNotTrack,
    optOutFlag,
    requireExplicitConsent: false,
    consentGranted,
  });
}

interface TrackerRuntimeState {
  dedupe: TrackerDedupeCache;
  lastTrackedPath: string | null;
  initialReferrerSent: boolean;
  sessionClaimed: boolean;
  sessionStartMs: number;
  sentSessionEnd: boolean;
  ephemeralSessionId: string | null;
}

function getVisitorState(websiteId: string): { visitorId: string; isNewVisitor: boolean } {
  const today = new Date().toISOString().slice(0, 10);
  const vidKey = `cl_vid_${websiteId}`;
  const dayKey = `cl_vday_${websiteId}`;
  try {
    const savedDay = window.localStorage.getItem(dayKey);
    const savedId = window.localStorage.getItem(vidKey);
    if (savedId && savedDay === today) {
      return { visitorId: savedId, isNewVisitor: false };
    }
    const freshId = `v_${randomHex(12)}`;
    window.localStorage.setItem(dayKey, today);
    window.localStorage.setItem(vidKey, freshId);
    return { visitorId: freshId, isNewVisitor: true };
  } catch {
    return { visitorId: `v_${randomHex(12)}`, isNewVisitor: true };
  }
}

function getSessionState(
  websiteId: string,
  runtime: TrackerRuntimeState
): { sessionId: string; isNewSession: boolean } {
  const sidKey = `cl_sid_${websiteId}`;
  let sid = runtime.ephemeralSessionId;
  let isNewSession = false;
  try {
    sid = window.sessionStorage.getItem(sidKey);
    if (!sid) {
      sid = `s_${randomHex(12)}`;
      window.sessionStorage.setItem(sidKey, sid);
      isNewSession = true;
    }
  } catch {
    if (!sid) {
      sid = `s_${randomHex(12)}`;
      runtime.ephemeralSessionId = sid;
      isNewSession = true;
    }
  }
  if (runtime.sessionClaimed) {
    isNewSession = false;
  } else if (isNewSession) {
    runtime.sessionClaimed = true;
  }
  return { sessionId: sid, isNewSession };
}

function emitPublicAnalyticsEvent(params: {
  endpoint: string;
  websiteId: string;
  runtime: TrackerRuntimeState;
  eventType: 'pageview' | 'custom' | 'conversion' | 'session_end';
  eventName: string;
  rawPath: string;
  props?: Record<string, unknown>;
  durationMs?: number;
}) {
  if (getOptOutStatus()) return;
  const normalizedPath = normalizeTrackPath(params.rawPath);
  if (isInternalAppRoute(normalizedPath)) return;

  const sig = `${params.eventType}:${params.eventName}:${normalizedPath}`;
  if (params.eventType !== 'session_end' && !params.runtime.dedupe.shouldSend(sig, Date.now())) {
    return;
  }

  const sessionState = getSessionState(params.websiteId, params.runtime);
  const visitorState = getVisitorState(params.websiteId);

  let referrer = '';
  if (params.eventType === 'pageview' && !params.runtime.initialReferrerSent) {
    referrer = document.referrer || '';
    params.runtime.initialReferrerSent = true;
  }

  const duration =
    typeof params.durationMs === 'number' && Number.isFinite(params.durationMs)
      ? Math.max(0, Math.round(params.durationMs))
      : 0;

  const body = JSON.stringify({
    websiteId: params.websiteId,
    eventType: params.eventType,
    eventName: params.eventName.slice(0, 64),
    clientEventId: `ev_${randomHex(10)}`,
    path: normalizedPath,
    referrer,
    sessionId: sessionState.sessionId,
    visitorId: visitorState.visitorId,
    isNewSession: sessionState.isNewSession,
    isNewVisitor: visitorState.isNewVisitor,
    userAgent: window.navigator?.userAgent || '',
    durationMs: duration,
    properties: scrubAnalyticsProperties(params.props),
  });

  if (
    params.eventType === 'session_end' &&
    typeof window.navigator?.sendBeacon === 'function'
  ) {
    try {
      const blob = new Blob([body], { type: 'application/json' });
      if (window.navigator.sendBeacon(params.endpoint, blob)) return;
    } catch {
      // Fall through to keepalive fetch
    }
  }

  window
    .fetch(params.endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body,
      keepalive: true,
      credentials: 'omit',
    })
    .catch(() => {});
}

export function PublicWebsiteTracker() {
  const pathname = usePathname() || '/';
  const websiteId =
    (process.env.NEXT_PUBLIC_SITE_WEBSITE_ID ?? PUBLIC_SITE_WEBSITE_ID).trim() ||
    PUBLIC_SITE_WEBSITE_ID;
  const endpoint = useMemo(
    () => resolveAnalyticsCollectEndpoint(process.env.NEXT_PUBLIC_PLATFORM_GATEWAY_URL),
    []
  );

  const runtimeRef = useRef<TrackerRuntimeState>({
    dedupe: createTrackerDedupeCache(2000),
    lastTrackedPath: null,
    initialReferrerSent: false,
    sessionClaimed: false,
    sessionStartMs: 0,
    sentSessionEnd: false,
    ephemeralSessionId: null,
  });

  useEffect(() => {
    runtimeRef.current.sessionStartMs = Date.now();
  }, []);

  useEffect(() => {
    if (!endpoint || typeof window === 'undefined') return;
    const runtime = runtimeRef.current;

    window.craftlineAnalytics = {
      track: (eventName, properties) => {
        if (typeof eventName === 'string' && eventName.trim()) {
          emitPublicAnalyticsEvent({
            endpoint,
            websiteId,
            runtime,
            eventType: 'custom',
            eventName: eventName.trim(),
            rawPath: window.location.pathname || '/',
            props: properties,
          });
        }
      },
      trackConversion: (eventName = 'conversion', properties) => {
        emitPublicAnalyticsEvent({
          endpoint,
          websiteId,
          runtime,
          eventType: 'conversion',
          eventName: eventName.trim() || 'conversion',
          rawPath: window.location.pathname || '/',
          props: properties,
        });
      },
      optOut: () => {
        try {
          window.localStorage.setItem(OPT_OUT_KEY, '1');
          window.localStorage.removeItem(`cl_vid_${websiteId}`);
          window.localStorage.removeItem(`cl_vday_${websiteId}`);
        } catch {}
      },
      grantConsent: () => {
        try {
          window.localStorage.removeItem(OPT_OUT_KEY);
          window.localStorage.setItem(CONSENT_KEY, 'granted');
        } catch {}
      },
    };

    const handleConversionClick = (event: MouseEvent) => {
      const target = event.target;
      if (!(target instanceof Element)) return;
      const trigger = target.closest('[data-analytics-conversion], [data-craftline-conversion]');
      if (!trigger) return;
      const convName =
        trigger.getAttribute('data-analytics-conversion') ||
        trigger.getAttribute('data-craftline-conversion') ||
        '';
      if (!convName.trim()) return;
      emitPublicAnalyticsEvent({
        endpoint,
        websiteId,
        runtime,
        eventType: 'conversion',
        eventName: convName.trim(),
        rawPath: window.location.pathname || '/',
        props: {
          target: (trigger.getAttribute('href') || trigger.tagName || '').slice(0, 80),
        },
      });
    };

    const handleSessionEnd = () => {
      if (runtime.sentSessionEnd || getOptOutStatus()) return;
      const currentPath = window.location.pathname || '/';
      if (isInternalAppRoute(currentPath)) return;
      runtime.sentSessionEnd = true;
      const start = runtime.sessionStartMs || Date.now();
      emitPublicAnalyticsEvent({
        endpoint,
        websiteId,
        runtime,
        eventType: 'session_end',
        eventName: 'session_end',
        rawPath: currentPath,
        durationMs: Math.max(0, Date.now() - start),
      });
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') handleSessionEnd();
    };

    document.addEventListener('click', handleConversionClick, true);
    window.addEventListener('pagehide', handleSessionEnd);
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      document.removeEventListener('click', handleConversionClick, true);
      window.removeEventListener('pagehide', handleSessionEnd);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [endpoint, websiteId]);

  useEffect(() => {
    if (!endpoint || typeof window === 'undefined') return;
    const runtime = runtimeRef.current;
    const normalized = normalizeTrackPath(pathname);
    if (runtime.lastTrackedPath === normalized) return;
    runtime.lastTrackedPath = normalized;

    emitPublicAnalyticsEvent({
      endpoint,
      websiteId,
      runtime,
      eventType: 'pageview',
      eventName: 'page_view',
      rawPath: normalized,
    });
  }, [endpoint, pathname, websiteId]);

  return null;
}
