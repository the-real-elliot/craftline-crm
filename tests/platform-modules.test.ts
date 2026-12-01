import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  aggregateDailyBuckets,
  buildDemoAnalyticsSummary,
  enumerateIsoDates,
  getDateRangeBounds,
  parseDeviceAndBrowserCategory,
  sanitizeTrackerEventPayload,
} from '../src/lib/analytics/analytics-core.ts';
import {
  API_ENDPOINT_DOCS,
  evaluateRateLimitWindow,
  generateApiKeyMaterial,
  hashApiKeySecret,
  isApiKeyExpired,
  keyHasScope,
  redactHeadersForLog,
} from '../src/lib/api-management/api-key-core.ts';
import {
  SPARK_COMPATIBILITY_AUDIT,
  buildBackendServiceMatrix,
  detectForbiddenSecretInConfig,
  sanitizePublicVarsMap,
} from '../src/lib/backend/spark-audit.ts';
import gatewayWorker from '../workers/platform-gateway/src/index.ts';
import {
  handleAnalyticsCollect,
  handleScopedApiRequest,
} from '../workers/platform-gateway/src/lib/gateway-core.ts';
import type { AnalyticsDailyAggregate } from '../src/lib/types/platform-modules.ts';

function makeDaily(overrides: Partial<AnalyticsDailyAggregate> = {}): AnalyticsDailyAggregate {
  return {
    id: 'site-1_2026-11-28',
    organizationId: 'org-1',
    workspaceId: 'ws-1',
    websiteId: 'site-1',
    websiteName: 'Acme Marketing',
    date: '2026-11-28',
    pageViews: 100,
    sessions: 60,
    bounces: 20,
    totalDurationMs: 360000,
    conversions: 4,
    uniqueVisitorHashes: ['v_a', 'v_b', 'v_c'],
    estimatedUniqueVisitors: 50,
    pages: { '/': 60, '/pricing': 40 },
    referrers: { 'google.com': 35, Direct: 25 },
    sources: { 'Organic Search': 35, Direct: 25 },
    devices: { desktop: 45, mobile: 15 },
    browsers: { Chrome: 40, Safari: 20 },
    countries: { US: 30, IN: 30 },
    conversionEvents: { waitlist_signup: 4 },
    updatedAt: new Date(0),
    ...overrides,
  };
}

describe('Module 1 — Web Analytics Core & First-Party Tracker', () => {
  it('sanitizes tracker payloads and strips PII, query tokens, and sensitive fields', () => {
    const clean = sanitizeTrackerEventPayload({
      websiteId: 'site_1234',
      eventType: 'custom',
      eventName: 'checkout click',
      path: '/pricing?token=secret123#section',
      referrer: 'https://www.google.com/search?q=craftline',
      deviceType: 'desktop',
      browser: 'Chrome',
      sessionId: 's_abc123456',
      visitorHash: 'v_xyz789012',
      durationMs: 14500,
      isNewSession: true,
      properties: {
        plan: 'pro',
        password: 'leaked-password',
        email: 'user@example.com',
        userNote: 'contact me at user@example.com',
        cardNumber: '4111111111111111',
      },
    });

    assert.ok(clean);
    assert.equal(clean.path, '/pricing');
    assert.equal(clean.referrerHost, 'google.com');
    assert.equal(clean.source, 'Organic Search');
    assert.equal(clean.properties.plan, 'pro');
    assert.equal(clean.properties.password, undefined);
    assert.equal(clean.properties.email, undefined);
    assert.equal(clean.properties.userNote, undefined);
    assert.equal(clean.properties.cardNumber, undefined);

    assert.equal(sanitizeTrackerEventPayload({ websiteId: '../bad' }), null);
  });

  it('aggregates daily buckets with comparison deltas without mutating demo isolation', () => {
    const bounds = getDateRangeBounds('7d', undefined, undefined, new Date('2026-11-29T12:00:00Z'));
    assert.equal(bounds.endDate, '2026-11-29');
    assert.equal(bounds.startDate, '2026-11-23');
    const axis = enumerateIsoDates(bounds.startDate, bounds.endDate);
    assert.equal(axis.length, 7);

    const summary = aggregateDailyBuckets({
      currentBuckets: [
        makeDaily({ date: '2026-11-28', pageViews: 120, sessions: 80, estimatedUniqueVisitors: 60 }),
        makeDaily({ date: '2026-11-29', pageViews: 80, sessions: 40, estimatedUniqueVisitors: 30 }),
      ],
      previousBuckets: [
        makeDaily({ date: '2026-11-21', pageViews: 100, sessions: 60, estimatedUniqueVisitors: 45 }),
      ],
      dateAxis: axis,
    });

    assert.equal(summary.isDemo, false);
    assert.equal(summary.pageViews, 200);
    assert.equal(summary.sessions, 120);
    assert.equal(summary.previousPeriodComparison.pageViewsDeltaPct, 100);
    assert.equal(summary.topPages[0].label, '/');

    const demo = buildDemoAnalyticsSummary(axis);
    assert.equal(demo.isDemo, true);
    assert.ok(demo.pageViews > 0);
  });

  it('ships lightweight static public/craftline.js respecting privacy, consent & DNT', () => {
    const trackerPath = path.join(process.cwd(), 'public', 'craftline.js');
    const src = fs.readFileSync(trackerPath, 'utf8');
    assert.ok(src.length < 10_000);
    assert.ok(src.includes('data-site-id'));
    assert.ok(src.includes('data-respect-dnt'));
    assert.ok(src.includes('data-consent-required'));
    assert.ok(src.includes('sendBeacon'));
    assert.ok(src.includes('pushState'));
  });
});

describe('Module 2 — API Management Security, Scopes & Rate Limiting', () => {
  it('generates cryptographic secrets cleanly and hashes without storing raw key', async () => {
    const mat = await generateApiKeyMaterial();
    assert.ok(mat.rawKeyOnce.startsWith('cl_live_'));
    assert.ok(mat.rawKeyOnce.length >= 40);
    assert.equal(mat.keyHashSha256.length, 64);
    assert.notEqual(mat.keyPrefix, mat.rawKeyOnce);
    assert.equal(await hashApiKeySecret(mat.rawKeyOnce), mat.keyHashSha256);
  });

  it('enforces scopes, expiration, header redaction, and Spark fixed-window rate limits', () => {
    assert.equal(keyHasScope(['contacts:read'], 'customers:read'), true);
    assert.equal(keyHasScope(['leads:read'], 'leads:write'), false);
    assert.equal(API_ENDPOINT_DOCS.some((d) => d.path === '/v1/customers'), true);

    assert.equal(isApiKeyExpired(new Date('2020-01-01T00:00:00Z'), new Date('2026-01-01T00:00:00Z')), true);
    assert.equal(isApiKeyExpired(null), false);

    const redacted = redactHeadersForLog({
      Authorization: 'Bearer cl_live_secret',
      'X-API-Key': 'cl_live_secret',
      'Content-Type': 'application/json',
    });
    assert.equal(redacted.Authorization, '[REDACTED]');
    assert.equal(redacted['X-API-Key'], '[REDACTED]');
    assert.equal(redacted['Content-Type'], 'application/json');

    const w1 = evaluateRateLimitWindow({
      existingWindowKey: '2026-11-29T10:00',
      currentWindowKey: '2026-11-29T10:00',
      existingCount: 60,
      limitPerMinute: 60,
    });
    assert.equal(w1.allowed, false);

    const wReset = evaluateRateLimitWindow({
      existingWindowKey: '2026-11-29T09:59',
      currentWindowKey: '2026-11-29T10:00',
      existingCount: 60,
      limitPerMinute: 60,
    });
    assert.equal(wReset.allowed, true);
    assert.equal(wReset.nextCount, 1);
  });
});

describe('Module 3 — Backend Management, Secret Guards & Spark Audit', () => {
  it('blocks accidental secret patterns and sensitive keys in public env config', () => {
    const samplePat = ['ghp', '1234567890abcdefghij123456'].join('_');
    const sampleFbKey = ['AIza', 'SyA12345678901234567890123456'].join('');
    assert.equal(detectForbiddenSecretInConfig(samplePat), true);
    assert.equal(detectForbiddenSecretInConfig(sampleFbKey), true);
    assert.equal(detectForbiddenSecretInConfig('https://gateway.craftline.site'), false);

    const blockedKey = sanitizePublicVarsMap({ API_SECRET_KEY: 'abc' });
    assert.equal(blockedKey.valid, false);

    const blockedVal = sanitizePublicVarsMap({ ENDPOINT_URL: 'Bearer tok123' });
    assert.equal(blockedVal.valid, false);

    const clean = sanitizePublicVarsMap({ site_mode: 'public', cdn_region: 'auto' });
    assert.equal(clean.valid, true);
    assert.equal(clean.cleaned.SITE_MODE, 'public');
  });

  it('accurately separates operational, external free worker, and Blaze-only services in Spark audit', () => {
    const matrix = buildBackendServiceMatrix({
      firebaseConfigured: true,
      firebaseProjectId: 'craftline-64762',
      gatewayWorkerUrl: null,
      invitationWorkerUrl: null,
      domainRouterUrl: null,
    });
    assert.equal(matrix.find((s) => s.id === 'firebase-cloud-functions')?.status, 'unavailable_on_spark');
    assert.equal(matrix.find((s) => s.id === 'platform-gateway-worker')?.status, 'not_configured');
    assert.equal(matrix.find((s) => s.id === 'cloud-firestore')?.status, 'operational_local');
    assert.ok(SPARK_COMPATIBILITY_AUDIT.length >= 8);
  });
});

describe('Platform Edge Gateway Worker (Spark Free Tier)', () => {
  it('responds cleanly on /health and rejects missing/invalid API keys without leaking data', async () => {
    const healthResp = await gatewayWorker.fetch(new Request('https://gw.craftline.site/health'), {
      FIREBASE_PROJECT_ID: 'craftline-64762',
    });
    assert.equal(healthResp.status, 200);
    const json = (await healthResp.json()) as { ok: boolean; sparkMode: boolean };
    assert.equal(json.sparkMode, true);

    const unauthResp = await handleScopedApiRequest(
      new Request('https://gw.craftline.site/v1/customers'),
      { FIREBASE_PROJECT_ID: 'craftline-64762' },
      {}
    );
    assert.equal(unauthResp.status, 401);
  });

  it('verifies hashed API keys, blocks wrong scopes, and serves workspace-isolated ERP data', async () => {
    const mat = await generateApiKeyMaterial();
    const writes: string[] = [];

    const mockFetch: typeof fetch = async (input) => {
      const url = String(input);
      if (url.endsWith(':runQuery')) {
        // Distinguish apiKeys query vs crmContacts query cleanly via call order
        if (!writes.includes('queriedKey')) {
          writes.push('queriedKey');
          return new Response(
            JSON.stringify([
              {
                document: {
                  name: 'projects/p/databases/(default)/documents/apiKeys/key_1',
                  fields: {
                    organizationId: { stringValue: 'org_a' },
                    workspaceId: { stringValue: 'ws_a' },
                    keyPrefix: { stringValue: mat.keyPrefix },
                    keyHashSha256: { stringValue: mat.keyHashSha256 },
                    status: { stringValue: 'active' },
                    scopes: { arrayValue: { values: [{ stringValue: 'customers:read' }] } },
                    rateLimitPerMinute: { integerValue: '60' },
                  },
                },
              },
            ]),
            { status: 200 }
          );
        }
        return new Response(
          JSON.stringify([
            {
              document: {
                name: 'projects/p/databases/(default)/documents/crmContacts/cnt_1',
                fields: {
                  fullName: { stringValue: 'Alice TenantA' },
                  email: { stringValue: 'alice@tenanta.com' },
                  status: { stringValue: 'active' },
                },
              },
            },
          ]),
          { status: 200 }
        );
      }
      if (url.includes('backendEndpoints/') || url.includes('apiRateLimits/')) {
        return new Response(JSON.stringify({}), { status: 404 });
      }
      writes.push(url);
      return new Response(JSON.stringify({ ok: true }), { status: 200 });
    };

    const okResp = await handleScopedApiRequest(
      new Request('https://gw.craftline.site/v1/customers', {
        headers: { Authorization: `Bearer ${mat.rawKeyOnce}` },
      }),
      { FIREBASE_PROJECT_ID: 'craftline-64762', FIRESTORE_ACCESS_TOKEN: 'tok' },
      {},
      { fetchFn: mockFetch, uuidFn: () => 'log-uuid-1234567890abcdef' }
    );
    assert.equal(okResp.status, 200);
    const okJson = (await okResp.json()) as { workspaceId: string; items: Array<{ name: string }> };
    assert.equal(okJson.workspaceId, 'ws_a');
    assert.equal(okJson.items[0].name, 'Alice TenantA');

    // Wrong scope should return 403
    writes.length = 0;
    const forbiddenResp = await handleScopedApiRequest(
      new Request('https://gw.craftline.site/v1/leads', {
        method: 'POST',
        headers: { Authorization: `Bearer ${mat.rawKeyOnce}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ fullName: 'Bob' }),
      }),
      { FIREBASE_PROJECT_ID: 'craftline-64762', FIRESTORE_ACCESS_TOKEN: 'tok' },
      {},
      { fetchFn: mockFetch, uuidFn: () => 'log-uuid-2234567890abcdef' }
    );
    assert.equal(forbiddenResp.status, 403);
  });

  it('collects analytics events using server-resolved website project tenant ownership', async () => {
    let commitPayload = '';
    const mockFetch: typeof fetch = async (input, init) => {
      const url = String(input);
      if (url.includes('webstudioProjects/site_123')) {
        return new Response(
          JSON.stringify({
            name: 'projects/p/databases/(default)/documents/webstudioProjects/site_123',
            fields: {
              organizationId: { stringValue: 'org_real' },
              workspaceId: { stringValue: 'ws_real' },
              name: { stringValue: 'FocusFlow' },
            },
          }),
          { status: 200 }
        );
      }
      if (url.endsWith(':commit')) {
        commitPayload = String(init?.body ?? '');
        return new Response(JSON.stringify({ writeResults: [] }), { status: 200 });
      }
      return new Response('{}', { status: 404 });
    };

    const resp = await handleAnalyticsCollect(
      new Request('https://gw.craftline.site/v1/analytics/collect', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'cf-ipcountry': 'US' },
        body: JSON.stringify({
          websiteId: 'site_123',
          organizationId: 'org_SPOOFED_IGNORED',
          eventType: 'pageview',
          path: '/pricing',
          sessionId: 's_12345678',
          visitorHash: 'v_12345678',
          isNewSession: true,
        }),
      }),
      { FIREBASE_PROJECT_ID: 'craftline-64762', FIRESTORE_ACCESS_TOKEN: 'tok' },
      {},
      { fetchFn: mockFetch, uuidFn: () => 'ev-uuid-1234567890abcdef' }
    );
    assert.equal(resp.status, 202);
    assert.ok(commitPayload.includes('organizations/org_real/analyticsDaily/site_123_'));
    assert.ok(!commitPayload.includes('org_SPOOFED_IGNORED'));
    assert.ok(commitPayload.includes('pages.`/pricing`'));
  });

  it('parses UA categories safely, routes public craftline-site via env, counts session dimensions once, and deduplicates clientEventId', async () => {
    const parsed = parseDeviceAndBrowserCategory(
      'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1'
    );
    assert.deepEqual(parsed, { deviceType: 'mobile', browser: 'Safari' });

    const sanitizedFollowup = sanitizeTrackerEventPayload({
      websiteId: 'craftline-site',
      eventType: 'pageview',
      path: '/pricing?utm_source=test',
      referrer: 'https://google.com/search?q=crm',
      visitorId: 'v_daily_abc123',
      sessionId: 's_sess_xyz789',
      clientEventId: 'ev_unique_001',
      isNewSession: false,
      isNewVisitor: false,
      userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120.0.0.0 Safari/537.36',
    });
    assert.ok(sanitizedFollowup);
    assert.equal(sanitizedFollowup.visitorHash, 'v_daily_abc123');
    assert.equal(sanitizedFollowup.deviceType, 'desktop');
    assert.equal(sanitizedFollowup.browser, 'Chrome');
    assert.equal(sanitizedFollowup.isNewVisitor, false);
    assert.equal(sanitizedFollowup.clientEventId, 'ev_unique_001');

    const commitBodies: string[] = [];
    let attempt = 0;
    const mockFetch: typeof fetch = async (input, init) => {
      const url = String(input);
      if (url.endsWith(':commit')) {
        attempt += 1;
        commitBodies.push(String(init?.body ?? ''));
        if (attempt === 1) {
          return new Response(JSON.stringify({ writeResults: [] }), { status: 200 });
        }
        return new Response(JSON.stringify({ error: { status: 'ALREADY_EXISTS' } }), { status: 409 });
      }
      return new Response('{}', { status: 404 });
    };

    const reqInit: RequestInit = {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'cf-ipcountry': 'IN' },
      body: JSON.stringify({
        websiteId: 'craftline-site',
        eventType: 'pageview',
        path: '/features.html',
        referrer: 'https://google.com/search',
        visitorId: 'v_daily_abc123',
        sessionId: 's_sess_xyz789',
        clientEventId: 'ev_unique_001',
        isNewSession: false,
        isNewVisitor: false,
      }),
    };

    const env = {
      FIREBASE_PROJECT_ID: 'craftline-64762',
      FIRESTORE_ACCESS_TOKEN: 'tok',
      PUBLIC_ORGANIZATION_ID: 'org_public',
      PUBLIC_WORKSPACE_ID: 'ws_public',
    };

    const first = await handleAnalyticsCollect(
      new Request('https://gw.craftline.site/v1/analytics/collect', reqInit),
      env,
      {},
      { fetchFn: mockFetch }
    );
    assert.equal(first.status, 202);
    const parsedCommit = JSON.parse(commitBodies[0] ?? '{}') as {
      writes: Array<{ updateTransforms?: Array<{ fieldPath: string; increment?: { integerValue: string } }>; currentDocument?: { exists: boolean } }>;
    };
    const dailyTransforms = parsedCommit.writes[0]?.updateTransforms ?? [];
    assert.ok(dailyTransforms.some((t) => t.fieldPath === 'pages.`/features.html`'));
    assert.ok(!dailyTransforms.some((t) => t.fieldPath.startsWith('devices.')));
    assert.equal(
      dailyTransforms.find((t) => t.fieldPath === 'estimatedUniqueVisitors')?.increment?.integerValue,
      '0'
    );
    assert.equal(parsedCommit.writes[2]?.currentDocument?.exists, false);

    // Duplicate retry with same clientEventId triggers atomic precondition deduplication
    const second = await handleAnalyticsCollect(
      new Request('https://gw.craftline.site/v1/analytics/collect', reqInit),
      env,
      {},
      { fetchFn: mockFetch }
    );
    assert.equal(second.status, 200);
    const secondJson = (await second.json()) as { deduplicated?: boolean };
    assert.equal(secondJson.deduplicated, true);
  });
});
