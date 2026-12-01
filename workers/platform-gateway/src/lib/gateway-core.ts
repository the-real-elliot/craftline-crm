import {
  sanitizeTrackerEventPayload,
} from '../../../../src/lib/analytics/analytics-core.ts';
import {
  evaluateRateLimitWindow,
  hashApiKeySecret,
  isApiKeyExpired,
  keyHasScope,
} from '../../../../src/lib/api-management/api-key-core.ts';
import {
  buildInvoicePostingLines,
  buildPaymentPostingLines,
  calculateInvoiceTotals,
  containsSensitivePaymentCredentials,
  roundMoney,
  validateBalancedJournalLines,
  validateGstin,
} from '../../../../src/lib/finance/accounting-core.ts';
import { sha256Hex } from '../../../../src/lib/portals/portal-core.ts';
import type { ApiScopeId } from '../../../../src/lib/types/platform-modules.ts';

export interface PlatformGatewayEnv {
  FIREBASE_PROJECT_ID?: string;
  FIREBASE_SERVICE_ACCOUNT_EMAIL?: string;
  FIREBASE_SERVICE_ACCOUNT_PRIVATE_KEY?: string;
  FIRESTORE_ACCESS_TOKEN?: string;
  ALLOWED_ORIGINS?: string;
  ANALYTICS_RETENTION_DAYS?: string;
  PUBLIC_WEBSITE_ID?: string;
  PUBLIC_ORGANIZATION_ID?: string;
  PUBLIC_WORKSPACE_ID?: string;
}

export interface VerifiedFirebaseCaller {
  uid: string;
  email: string;
}

export interface GatewayDeps {
  fetchFn?: typeof fetch;
  nowFn?: () => number;
  uuidFn?: () => string;
  verifyTokenFn?: (idToken: string, projectId: string) => Promise<VerifiedFirebaseCaller | null>;
}

const isolateBuckets = new Map<string, { windowKey: string; count: number }>();

export function buildGatewayCorsHeaders(
  origin: string | null,
  allowedOriginsCsv?: string,
  allowAnyPublic = false
): Record<string, string> {
  const headers: Record<string, string> = {
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-API-Key',
    Vary: 'Origin',
  };
  if (allowAnyPublic) {
    headers['Access-Control-Allow-Origin'] = origin || '*';
    return headers;
  }
  if (!origin || !allowedOriginsCsv) return headers;
  const allowed = allowedOriginsCsv
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  if (allowed.includes(origin)) {
    headers['Access-Control-Allow-Origin'] = origin;
  }
  return headers;
}

export function jsonGatewayResponse(
  status: number,
  body: Record<string, unknown>,
  corsHeaders: Record<string, string>,
  extraHeaders: Record<string, string> = {}
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json',
      ...corsHeaders,
      ...extraHeaders,
    },
  });
}

function readStr(fields: Record<string, unknown>, key: string): string {
  const entry = fields[key] as { stringValue?: string } | undefined;
  return typeof entry?.stringValue === 'string' ? entry.stringValue : '';
}

function readNum(fields: Record<string, unknown>, key: string): number {
  const entry = fields[key] as { integerValue?: string; doubleValue?: number } | undefined;
  if (entry?.integerValue !== undefined) return Number(entry.integerValue);
  if (entry?.doubleValue !== undefined) return Number(entry.doubleValue);
  return 0;
}

function readBool(fields: Record<string, unknown>, key: string): boolean {
  const entry = fields[key] as { booleanValue?: boolean } | undefined;
  return entry?.booleanValue === true;
}

function readTimestamp(fields: Record<string, unknown>, key: string): Date | null {
  const entry = fields[key] as { timestampValue?: string } | undefined;
  if (!entry?.timestampValue) return null;
  const d = new Date(entry.timestampValue);
  return Number.isNaN(d.getTime()) ? null : d;
}

function readStringArray(fields: Record<string, unknown>, key: string): string[] {
  const entry = fields[key] as { arrayValue?: { values?: Array<{ stringValue?: string }> } } | undefined;
  return (entry?.arrayValue?.values ?? []).map((v) => v.stringValue ?? '').filter(Boolean);
}

function mapKeyForCounter(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9_.:/-]/g, '_').slice(0, 64) || 'unknown';
}

function formatTransformFieldPath(parentField: string, rawKey: string): string {
  const safeKey = mapKeyForCounter(rawKey);
  return /^[A-Za-z_][A-Za-z0-9_]*$/.test(safeKey)
    ? `${parentField}.${safeKey}`
    : `${parentField}.\`${safeKey}\``;
}

function fsBaseUrl(projectId: string): string {
  return `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(projectId)}/databases/(default)/documents`;
}

async function getAccessToken(env: PlatformGatewayEnv, fetchFn: typeof fetch): Promise<string | null> {
  if (env.FIRESTORE_ACCESS_TOKEN) return env.FIRESTORE_ACCESS_TOKEN;
  if (!env.FIREBASE_SERVICE_ACCOUNT_EMAIL || !env.FIREBASE_SERVICE_ACCOUNT_PRIVATE_KEY) {
    return null;
  }
  const pem = env.FIREBASE_SERVICE_ACCOUNT_PRIVATE_KEY.replace(/\\n/g, '\n');
  const b64Body = pem
    .replace('-----BEGIN PRIVATE KEY-----', '')
    .replace('-----END PRIVATE KEY-----', '')
    .replace(/\s+/g, '');
  const keyBytes = Uint8Array.from(atob(b64Body), (c) => c.charCodeAt(0));
  const cryptoKey = await crypto.subtle.importKey(
    'pkcs8',
    keyBytes.buffer,
    { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
    false,
    ['sign']
  );

  const nowSec = Math.floor(Date.now() / 1000);
  const enc = (obj: Record<string, unknown>) =>
    btoa(JSON.stringify(obj)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const unsigned = `${enc({ alg: 'RS256', typ: 'JWT' })}.${enc({
    iss: env.FIREBASE_SERVICE_ACCOUNT_EMAIL,
    scope: 'https://www.googleapis.com/auth/datastore',
    aud: 'https://oauth2.googleapis.com/token',
    iat: nowSec,
    exp: nowSec + 3600,
  })}`;

  const sig = await crypto.subtle.sign(
    'RSASSA-PKCS1-v1_5',
    cryptoKey,
    new TextEncoder().encode(unsigned)
  );
  const sigB64 = btoa(String.fromCharCode(...new Uint8Array(sig)))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');

  const resp = await fetchFn('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: `grant_type=urn%3Aietf%3Aparams%3Aoauth%3Agrant-type%3Ajwt-bearer&assertion=${unsigned}.${sigB64}`,
  });
  if (!resp.ok) return null;
  const data = (await resp.json()) as { access_token?: string };
  return data.access_token ?? null;
}

async function fetchFsDoc(
  projectId: string,
  docPath: string,
  token: string,
  fetchFn: typeof fetch
): Promise<{ name: string; fields: Record<string, unknown> } | null> {
  const resp = await fetchFn(`${fsBaseUrl(projectId)}/${docPath}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!resp.ok) return null;
  const json = (await resp.json()) as { name?: string; fields?: Record<string, unknown> };
  if (!json.fields) return null;
  return { name: json.name ?? docPath, fields: json.fields };
}

async function runFsWhereQuery(
  projectId: string,
  collectionId: string,
  field: string,
  value: string,
  maxItems: number,
  token: string,
  fetchFn: typeof fetch
): Promise<Array<{ id: string; fields: Record<string, unknown> }>> {
  const resp = await fetchFn(`${fsBaseUrl(projectId)}:runQuery`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      structuredQuery: {
        from: [{ collectionId }],
        where: {
          fieldFilter: {
            field: { fieldPath: field },
            op: 'EQUAL',
            value: { stringValue: value },
          },
        },
        limit: maxItems,
      },
    }),
  });
  if (!resp.ok) return [];
  const rows = (await resp.json()) as Array<{ document?: { name: string; fields: Record<string, unknown> } }>;
  return rows
    .filter((r) => Boolean(r.document?.fields))
    .map((r) => ({
      id: r.document!.name.split('/').pop() ?? '',
      fields: r.document!.fields,
    }));
}

export async function handleAnalyticsCollect(
  request: Request,
  env: PlatformGatewayEnv,
  corsHeaders: Record<string, string>,
  deps: GatewayDeps = {}
): Promise<Response> {
  const fetchFn = deps.fetchFn ?? fetch;
  const nowMs = (deps.nowFn ?? Date.now)();
  const uuidFn = deps.uuidFn ?? (() => crypto.randomUUID());

  if (!env.FIREBASE_PROJECT_ID) {
    return jsonGatewayResponse(
      503,
      { ok: false, error: 'Gateway Firebase configuration missing.' },
      corsHeaders
    );
  }

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return jsonGatewayResponse(400, { ok: false, error: 'Invalid JSON payload.' }, corsHeaders);
  }

  const headerUa = request.headers.get('user-agent') ?? '';
  const bodyObj = body && typeof body === 'object' && !Array.isArray(body) ? body : null;
  const sanitized = bodyObj
    ? sanitizeTrackerEventPayload({
        ...bodyObj,
        userAgent:
          typeof bodyObj.userAgent === 'string' && bodyObj.userAgent.trim()
            ? bodyObj.userAgent
            : headerUa,
      })
    : null;
  if (!sanitized) {
    return jsonGatewayResponse(400, { ok: false, error: 'Invalid websiteId or event payload.' }, corsHeaders);
  }

  const token = await getAccessToken(env, fetchFn);
  if (!token) {
    return jsonGatewayResponse(503, { ok: false, error: 'Service credentials unavailable.' }, corsHeaders);
  }

  const publicSiteId = (env.PUBLIC_WEBSITE_ID ?? '').trim() || 'craftline-site';
  const configuredPublicOrg = (env.PUBLIC_ORGANIZATION_ID ?? '').trim();
  const configuredPublicWs = (env.PUBLIC_WORKSPACE_ID ?? '').trim();

  let organizationId = '';
  let workspaceId = '';
  let websiteName = sanitized.websiteId;

  if (sanitized.websiteId === publicSiteId && configuredPublicOrg && configuredPublicWs) {
    organizationId = configuredPublicOrg;
    workspaceId = configuredPublicWs;
    websiteName = 'Craftline Website (craftline.site)';
  } else {
    // Derive organizationId & workspaceId strictly from registered WebStudio project
    const projectDoc = await fetchFsDoc(
      env.FIREBASE_PROJECT_ID,
      `webstudioProjects/${encodeURIComponent(sanitized.websiteId)}`,
      token,
      fetchFn
    );
    if (!projectDoc) {
      return jsonGatewayResponse(404, { ok: false, error: 'Registered site not found.' }, corsHeaders);
    }
    organizationId = readStr(projectDoc.fields, 'organizationId');
    workspaceId = readStr(projectDoc.fields, 'workspaceId');
    websiteName = readStr(projectDoc.fields, 'name') || sanitized.websiteId;
  }

  if (!organizationId || !workspaceId) {
    return jsonGatewayResponse(403, { ok: false, error: 'Tenant ownership incomplete.' }, corsHeaders);
  }

  const nowDate = new Date(nowMs);
  const dateKey = nowDate.toISOString().slice(0, 10);
  const hourKey = nowDate.toISOString().slice(0, 13);
  const retentionDays = Math.min(Math.max(Number(env.ANALYTICS_RETENTION_DAYS ?? 30), 7), 365);
  const expiresIso = new Date(nowMs + retentionDays * 86_400_000).toISOString();
  const nowIso = nowDate.toISOString();
  const country = (request.headers.get('cf-ipcountry') ?? 'XX').toUpperCase().slice(0, 8) || 'XX';

  const dailyId = `${sanitized.websiteId}_${dateKey}`;
  const hourlyId = `${sanitized.websiteId}_${hourKey}`;
  const eventId = sanitized.clientEventId
    ? `${sanitized.websiteId}_${sanitized.clientEventId}`.slice(0, 120)
    : uuidFn().replace(/-/g, '').slice(0, 24);

  const dailyPath = `projects/${env.FIREBASE_PROJECT_ID}/databases/(default)/documents/organizations/${organizationId}/analyticsDaily/${dailyId}`;
  const hourlyPath = `projects/${env.FIREBASE_PROJECT_ID}/databases/(default)/documents/organizations/${organizationId}/analyticsHourly/${hourlyId}`;
  const eventPath = `projects/${env.FIREBASE_PROJECT_ID}/databases/(default)/documents/organizations/${organizationId}/analyticsEvents/${eventId}`;

  const incPageViews = sanitized.eventType === 'pageview' ? 1 : 0;
  const incSessions = sanitized.isNewSession ? 1 : 0;
  const incBounces = sanitized.isBounce ? 1 : 0;
  const incConversions = sanitized.eventType === 'conversion' ? 1 : 0;
  const incUnique = sanitized.isNewVisitor ? 1 : 0;

  const dailyTransforms: Array<Record<string, unknown>> = [
    { fieldPath: 'pageViews', increment: { integerValue: String(incPageViews) } },
    { fieldPath: 'sessions', increment: { integerValue: String(incSessions) } },
    { fieldPath: 'bounces', increment: { integerValue: String(incBounces) } },
    { fieldPath: 'totalDurationMs', increment: { integerValue: String(sanitized.durationMs) } },
    { fieldPath: 'conversions', increment: { integerValue: String(incConversions) } },
    { fieldPath: 'estimatedUniqueVisitors', increment: { integerValue: String(incUnique) } },
    {
      fieldPath: 'uniqueVisitorHashes',
      appendMissingElements: { values: [{ stringValue: sanitized.visitorHash }] },
    },
  ];
  if (incPageViews > 0) {
    dailyTransforms.push({
      fieldPath: formatTransformFieldPath('pages', sanitized.path),
      increment: { integerValue: '1' },
    });
  }
  if (sanitized.isNewSession) {
    dailyTransforms.push({
      fieldPath: formatTransformFieldPath('referrers', sanitized.referrerHost),
      increment: { integerValue: '1' },
    });
    dailyTransforms.push({
      fieldPath: formatTransformFieldPath('sources', sanitized.source),
      increment: { integerValue: '1' },
    });
    dailyTransforms.push({
      fieldPath: formatTransformFieldPath('devices', sanitized.deviceType),
      increment: { integerValue: '1' },
    });
    dailyTransforms.push({
      fieldPath: formatTransformFieldPath('browsers', sanitized.browser),
      increment: { integerValue: '1' },
    });
    dailyTransforms.push({
      fieldPath: formatTransformFieldPath('countries', country),
      increment: { integerValue: '1' },
    });
  }
  if (incConversions > 0) {
    dailyTransforms.push({
      fieldPath: formatTransformFieldPath('conversionEvents', sanitized.eventName),
      increment: { integerValue: '1' },
    });
  }

  const eventWrite: Record<string, unknown> = {
    update: {
      name: eventPath,
      fields: {
        organizationId: { stringValue: organizationId },
        workspaceId: { stringValue: workspaceId },
        websiteId: { stringValue: sanitized.websiteId },
        eventType: { stringValue: sanitized.eventType },
        eventName: { stringValue: sanitized.eventName },
        path: { stringValue: sanitized.path },
        referrerHost: { stringValue: sanitized.referrerHost },
        source: { stringValue: sanitized.source },
        deviceType: { stringValue: sanitized.deviceType },
        browser: { stringValue: sanitized.browser },
        country: { stringValue: country },
        sessionId: { stringValue: sanitized.sessionId },
        visitorHash: { stringValue: sanitized.visitorHash },
        durationMs: { integerValue: String(sanitized.durationMs) },
        occurredAt: { timestampValue: nowIso },
        expiresAt: { timestampValue: expiresIso },
      },
    },
  };
  if (sanitized.clientEventId) {
    eventWrite.currentDocument = { exists: false };
  }

  const commitResp = await fetchFn(`${fsBaseUrl(env.FIREBASE_PROJECT_ID)}:commit`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      writes: [
        {
          update: {
            name: dailyPath,
            fields: {
              organizationId: { stringValue: organizationId },
              workspaceId: { stringValue: workspaceId },
              websiteId: { stringValue: sanitized.websiteId },
              websiteName: { stringValue: websiteName },
              date: { stringValue: dateKey },
              updatedAt: { timestampValue: nowIso },
            },
          },
          updateMask: {
            fieldPaths: ['organizationId', 'workspaceId', 'websiteId', 'websiteName', 'date', 'updatedAt'],
          },
          updateTransforms: dailyTransforms,
        },
        {
          update: {
            name: hourlyPath,
            fields: {
              organizationId: { stringValue: organizationId },
              workspaceId: { stringValue: workspaceId },
              websiteId: { stringValue: sanitized.websiteId },
              hourBucket: { stringValue: hourKey },
              updatedAt: { timestampValue: nowIso },
            },
          },
          updateMask: {
            fieldPaths: ['organizationId', 'workspaceId', 'websiteId', 'hourBucket', 'updatedAt'],
          },
          updateTransforms: [
            { fieldPath: 'pageViews', increment: { integerValue: String(incPageViews) } },
            { fieldPath: 'sessions', increment: { integerValue: String(incSessions) } },
            { fieldPath: 'conversions', increment: { integerValue: String(incConversions) } },
          ],
        },
        eventWrite,
      ],
    }),
  });

  if (!commitResp.ok) {
    if (sanitized.clientEventId && commitResp.status === 409) {
      return jsonGatewayResponse(
        200,
        { ok: true, deduplicated: true, bucket: dateKey },
        corsHeaders
      );
    }
    const errText = await commitResp.text().catch(() => '');
    if (sanitized.clientEventId && errText.includes('ALREADY_EXISTS')) {
      return jsonGatewayResponse(
        200,
        { ok: true, deduplicated: true, bucket: dateKey },
        corsHeaders
      );
    }
    return jsonGatewayResponse(502, { ok: false, error: 'Failed to store analytics event.' }, corsHeaders);
  }

  return jsonGatewayResponse(202, { ok: true, bucket: dateKey }, corsHeaders);
}

interface EndpointRouteConfig {
  endpointKey: string;
  requiredScope: ApiScopeId;
  collection: string;
  notImplemented?: boolean;
}

const ROUTE_MAP: Record<string, EndpointRouteConfig> = {
  'GET:/v1/customers': { endpointKey: 'v1-customers-list', requiredScope: 'customers:read', collection: 'crmContacts' },
  'POST:/v1/customers': { endpointKey: 'v1-customers-create', requiredScope: 'customers:write', collection: 'crmContacts' },
  'GET:/v1/contacts': { endpointKey: 'v1-customers-list', requiredScope: 'contacts:read', collection: 'crmContacts' },
  'GET:/v1/accounts': { endpointKey: 'v1-accounts-list', requiredScope: 'accounts:read', collection: 'crmAccounts' },
  'GET:/v1/leads': { endpointKey: 'v1-leads-list', requiredScope: 'leads:read', collection: 'crmLeads' },
  'POST:/v1/leads': { endpointKey: 'v1-leads-create', requiredScope: 'leads:write', collection: 'crmLeads' },
  'GET:/v1/orders': { endpointKey: 'v1-orders-list', requiredScope: 'orders:read', collection: 'crmDeals' },
  'GET:/v1/deals': { endpointKey: 'v1-orders-list', requiredScope: 'deals:read', collection: 'crmDeals' },
  'GET:/v1/tickets': { endpointKey: 'v1-tickets-list', requiredScope: 'tickets:read', collection: 'crmTickets' },
  'GET:/v1/websites': { endpointKey: 'v1-websites-list', requiredScope: 'websites:read', collection: 'webstudioProjects' },
  'GET:/v1/products': { endpointKey: 'v1-products-foundation', requiredScope: 'products:read', collection: '', notImplemented: true },
  'GET:/v1/inventory': { endpointKey: 'v1-inventory-foundation', requiredScope: 'inventory:read', collection: '', notImplemented: true },
};

async function writeSanitizedApiLog(params: {
  projectId: string;
  token: string;
  fetchFn: typeof fetch;
  uuidFn: () => string;
  organizationId: string;
  workspaceId: string;
  apiKeyId: string;
  keyPrefix: string;
  endpoint: string;
  method: string;
  statusCode: number;
  responseTimeMs: number;
  rateLimited: boolean;
  errorCode: string;
  nowIso: string;
}): Promise<void> {
  const logId = params.uuidFn().replace(/-/g, '').slice(0, 24);
  await params
    .fetchFn(
      `${fsBaseUrl(params.projectId)}/apiLogs/${encodeURIComponent(logId)}`,
      {
        method: 'PATCH',
        headers: {
          Authorization: `Bearer ${params.token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          fields: {
            organizationId: { stringValue: params.organizationId },
            workspaceId: { stringValue: params.workspaceId },
            apiKeyId: { stringValue: params.apiKeyId },
            keyPrefix: { stringValue: params.keyPrefix },
            endpoint: { stringValue: params.endpoint.slice(0, 120) },
            method: { stringValue: params.method },
            statusCode: { integerValue: String(params.statusCode) },
            responseTimeMs: { integerValue: String(Math.max(0, Math.round(params.responseTimeMs))) },
            rateLimited: { booleanValue: params.rateLimited },
            errorCode: { stringValue: params.errorCode.slice(0, 80) },
            timestamp: { timestampValue: params.nowIso },
          },
        }),
      }
    )
    .catch(() => {});
}

export async function handleScopedApiRequest(
  request: Request,
  env: PlatformGatewayEnv,
  corsHeaders: Record<string, string>,
  deps: GatewayDeps = {}
): Promise<Response> {
  const fetchFn = deps.fetchFn ?? fetch;
  const nowFn = deps.nowFn ?? Date.now;
  const uuidFn = deps.uuidFn ?? (() => crypto.randomUUID());
  const startedMs = nowFn();
  const url = new URL(request.url);
  const routeKey = `${request.method.toUpperCase()}:${url.pathname}`;
  const route = ROUTE_MAP[routeKey];

  if (!route) {
    return jsonGatewayResponse(404, { ok: false, error: 'Unknown API endpoint.' }, corsHeaders);
  }

  if (!env.FIREBASE_PROJECT_ID) {
    return jsonGatewayResponse(503, { ok: false, error: 'Gateway backend unconfigured.' }, corsHeaders);
  }

  const authHeader = request.headers.get('authorization') ?? '';
  const xApiKey = request.headers.get('x-api-key') ?? '';
  const rawSecret = authHeader.toLowerCase().startsWith('bearer ')
    ? authHeader.slice(7).trim()
    : xApiKey.trim();

  if (!rawSecret || !rawSecret.startsWith('cl_live_')) {
    return jsonGatewayResponse(
      401,
      { ok: false, code: 'api/missing-key', error: 'Provide a valid Bearer or X-API-Key token.' },
      corsHeaders
    );
  }

  const token = await getAccessToken(env, fetchFn);
  if (!token) {
    return jsonGatewayResponse(503, { ok: false, error: 'Gateway auth backend unavailable.' }, corsHeaders);
  }

  const keyHash = await hashApiKeySecret(rawSecret);
  const matchingKeys = await runFsWhereQuery(
    env.FIREBASE_PROJECT_ID,
    'apiKeys',
    'keyHashSha256',
    keyHash,
    1,
    token,
    fetchFn
  );

  if (matchingKeys.length === 0) {
    return jsonGatewayResponse(401, { ok: false, code: 'api/invalid-key', error: 'Invalid API key.' }, corsHeaders);
  }

  const keyDoc = matchingKeys[0];
  const organizationId = readStr(keyDoc.fields, 'organizationId');
  const workspaceId = readStr(keyDoc.fields, 'workspaceId');
  const keyPrefix = readStr(keyDoc.fields, 'keyPrefix');
  const status = readStr(keyDoc.fields, 'status');
  const expiresAt = readTimestamp(keyDoc.fields, 'expiresAt');
  const scopes = readStringArray(keyDoc.fields, 'scopes');
  const limitPerMinute = readNum(keyDoc.fields, 'rateLimitPerMinute') || 60;
  const nowIso = new Date(nowFn()).toISOString();

  const finalize = async (
    statusCode: number,
    payload: Record<string, unknown>,
    rateLimited = false,
    errorCode = '',
    extraHeaders: Record<string, string> = {}
  ) => {
    await writeSanitizedApiLog({
      projectId: env.FIREBASE_PROJECT_ID!,
      token,
      fetchFn,
      uuidFn,
      organizationId,
      workspaceId,
      apiKeyId: keyDoc.id,
      keyPrefix,
      endpoint: url.pathname,
      method: request.method.toUpperCase(),
      statusCode,
      responseTimeMs: nowFn() - startedMs,
      rateLimited,
      errorCode,
      nowIso,
    });
    return jsonGatewayResponse(statusCode, payload, corsHeaders, extraHeaders);
  };

  if (status !== 'active' || isApiKeyExpired(expiresAt, new Date(nowFn()))) {
    return finalize(401, { ok: false, code: 'api/key-inactive', error: 'API key is revoked or expired.' }, false, 'key_inactive');
  }

  if (!keyHasScope(scopes, route.requiredScope)) {
    return finalize(
      403,
      { ok: false, code: 'api/insufficient-scope', error: `Missing required scope: ${route.requiredScope}` },
      false,
      'insufficient_scope'
    );
  }

  // Respect Backend Endpoint toggle if configured
  const endpointToggleDoc = await fetchFsDoc(
    env.FIREBASE_PROJECT_ID,
    `backendEndpoints/${encodeURIComponent(`${workspaceId}_${route.endpointKey}`)}`,
    token,
    fetchFn
  );
  if (endpointToggleDoc && readBool(endpointToggleDoc.fields, 'enabled') === false) {
    return finalize(
      403,
      { ok: false, code: 'backend/endpoint-disabled', error: `Endpoint ${url.pathname} is disabled in Backend Management.` },
      false,
      'endpoint_disabled'
    );
  }

  // Layer 1: In-isolate burst check (zero Firestore writes)
  const windowKey = new Date(nowFn()).toISOString().slice(0, 16); // YYYY-MM-DDTHH:MM
  const localBucket = isolateBuckets.get(keyDoc.id) ?? { windowKey, count: 0 };
  const localEval = evaluateRateLimitWindow({
    existingWindowKey: localBucket.windowKey,
    currentWindowKey: windowKey,
    existingCount: localBucket.count,
    limitPerMinute,
  });
  if (!localEval.allowed) {
    return finalize(
      429,
      { ok: false, code: 'api/rate-limited', error: 'Rate limit exceeded. Retry next minute.' },
      true,
      'rate_limited',
      { 'Retry-After': '60', 'X-RateLimit-Remaining': '0' }
    );
  }
  isolateBuckets.set(keyDoc.id, { windowKey, count: localEval.nextCount });

  // Layer 2: Spark MVP Firestore counter check
  const fsRateDoc = await fetchFsDoc(
    env.FIREBASE_PROJECT_ID,
    `apiRateLimits/${encodeURIComponent(keyDoc.id)}`,
    token,
    fetchFn
  );
  const fsEval = evaluateRateLimitWindow({
    existingWindowKey: fsRateDoc ? readStr(fsRateDoc.fields, 'windowKey') : windowKey,
    currentWindowKey: windowKey,
    existingCount: fsRateDoc ? readNum(fsRateDoc.fields, 'count') : 0,
    limitPerMinute,
  });
  if (!fsEval.allowed) {
    return finalize(
      429,
      { ok: false, code: 'api/rate-limited', error: 'Workspace minute rate quota exceeded.' },
      true,
      'rate_limited_firestore',
      { 'Retry-After': '60', 'X-RateLimit-Remaining': '0' }
    );
  }

  await fetchFn(
    `${fsBaseUrl(env.FIREBASE_PROJECT_ID)}/apiRateLimits/${encodeURIComponent(keyDoc.id)}`,
    {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fields: {
          organizationId: { stringValue: organizationId },
          workspaceId: { stringValue: workspaceId },
          apiKeyId: { stringValue: keyDoc.id },
          windowKey: { stringValue: windowKey },
          count: { integerValue: String(fsEval.nextCount) },
          updatedAt: { timestampValue: nowIso },
        },
      }),
    }
  ).catch(() => {});

  if (route.notImplemented) {
    return finalize(
      501,
      {
        ok: false,
        code: 'erp/module_not_enabled',
        error: `${url.pathname} requires ERP Products/Inventory modules which are not released on this workspace yet.`,
      },
      false,
      'module_not_implemented'
    );
  }

  // Update key usage count atomically without storing secrets
  await fetchFn(`${fsBaseUrl(env.FIREBASE_PROJECT_ID)}:commit`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      writes: [
        {
          update: {
            name: `projects/${env.FIREBASE_PROJECT_ID}/databases/(default)/documents/apiKeys/${keyDoc.id}`,
            fields: { lastUsedAt: { timestampValue: nowIso } },
          },
          updateMask: { fieldPaths: ['lastUsedAt'] },
          updateTransforms: [{ fieldPath: 'totalRequests', increment: { integerValue: '1' } }],
        },
      ],
    }),
  }).catch(() => {});

  const limitParam = Math.min(Math.max(Number(url.searchParams.get('limit') ?? 25), 1), 50);

  if (request.method.toUpperCase() === 'GET') {
    const docs = await runFsWhereQuery(
      env.FIREBASE_PROJECT_ID,
      route.collection,
      'workspaceId',
      workspaceId,
      limitParam,
      token,
      fetchFn
    );
    const items = docs.map((d) => ({
      id: d.id,
      name: readStr(d.fields, 'fullName') || readStr(d.fields, 'name') || readStr(d.fields, 'title') || readStr(d.fields, 'subject'),
      email: readStr(d.fields, 'email') || undefined,
      status: readStr(d.fields, 'status') || undefined,
      stage: readStr(d.fields, 'stage') || undefined,
      pageCount: readNum(d.fields, 'pageCount') || undefined,
    }));
    return finalize(
      200,
      { ok: true, workspaceId, endpoint: url.pathname, count: items.length, items },
      false,
      '',
      { 'X-RateLimit-Remaining': String(fsEval.remaining) }
    );
  }

  // Handle validated POST writes (customers/contacts or leads)
  let postBody: Record<string, unknown>;
  try {
    postBody = (await request.json()) as Record<string, unknown>;
  } catch {
    return finalize(400, { ok: false, error: 'Invalid JSON request body.' }, false, 'invalid_json');
  }

  const fullName = typeof postBody.fullName === 'string' ? postBody.fullName.trim().slice(0, 120) : '';
  if (fullName.length < 2) {
    return finalize(400, { ok: false, error: 'fullName must be at least 2 characters.' }, false, 'validation_error');
  }
  const email = typeof postBody.email === 'string' ? postBody.email.trim().toLowerCase().slice(0, 140) : '';
  const company = typeof postBody.company === 'string' ? postBody.company.trim().slice(0, 120) : '';
  const newId = uuidFn().replace(/-/g, '').slice(0, 22);

  const fields: Record<string, unknown> = {
    organizationId: { stringValue: organizationId },
    workspaceId: { stringValue: workspaceId },
    fullName: { stringValue: fullName },
    email: { stringValue: email },
    phone: { stringValue: '' },
    company: { stringValue: company },
    source: { stringValue: 'website' },
    notes: { stringValue: '' },
    createdBy: { stringValue: `api_key:${keyDoc.id}` },
    createdAt: { timestampValue: nowIso },
    updatedAt: { timestampValue: nowIso },
  };
  if (route.collection === 'crmLeads') {
    fields.status = { stringValue: 'new' };
    fields.rating = { stringValue: 'warm' };
    fields.estimatedValue = {
      doubleValue: typeof postBody.estimatedValue === 'number' ? Math.max(0, postBody.estimatedValue) : 0,
    };
    fields.jobTitle = { stringValue: '' };
  } else {
    fields.status = { stringValue: 'active' };
    fields.accountName = { stringValue: company };
    fields.department = { stringValue: '' };
    fields.linkedinUrl = { stringValue: '' };
    fields.jobTitle = { stringValue: '' };
    fields.tags = { arrayValue: { values: [] } };
  }

  const createResp = await fetchFn(
    `${fsBaseUrl(env.FIREBASE_PROJECT_ID)}/${route.collection}/${encodeURIComponent(newId)}`,
    {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ fields }),
    }
  );
  if (!createResp.ok) {
    return finalize(502, { ok: false, error: 'Failed to create ERP record.' }, false, 'firestore_write_failed');
  }

  return finalize(
    201,
    { ok: true, id: newId, fullName, status: route.collection === 'crmLeads' ? 'new' : 'active' },
    false,
    '',
    { 'X-RateLimit-Remaining': String(fsEval.remaining) }
  );
}

function base64UrlDecodeBytes(segment: string): Uint8Array {
  const padded = segment.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (segment.length % 4)) % 4);
  const bin = atob(padded);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) {
    out[i] = bin.charCodeAt(i);
  }
  return out;
}

export async function verifyFirebaseUserToken(
  authHeader: string | null,
  projectId: string,
  deps: GatewayDeps = {}
): Promise<VerifiedFirebaseCaller | null> {
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  const idToken = authHeader.slice(7).trim();
  if (!idToken) return null;
  if (deps.verifyTokenFn) {
    return deps.verifyTokenFn(idToken, projectId);
  }

  const parts = idToken.split('.');
  if (parts.length !== 3) return null;
  const [rawHeader, rawPayload, rawSig] = parts;

  try {
    const header = JSON.parse(new TextDecoder().decode(base64UrlDecodeBytes(rawHeader))) as {
      alg?: string;
      kid?: string;
    };
    const payload = JSON.parse(new TextDecoder().decode(base64UrlDecodeBytes(rawPayload))) as {
      iss?: string;
      aud?: string;
      sub?: string;
      email?: string;
      exp?: number;
    };
    const nowSec = Math.floor((deps.nowFn ?? Date.now)() / 1000);
    if (
      header.alg !== 'RS256' ||
      !header.kid ||
      payload.aud !== projectId ||
      payload.iss !== `https://securetoken.google.com/${projectId}` ||
      !payload.sub ||
      typeof payload.exp !== 'number' ||
      payload.exp <= nowSec
    ) {
      return null;
    }

    const fetchFn = deps.fetchFn ?? fetch;
    const jwkResp = await fetchFn(
      'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com'
    );
    if (!jwkResp.ok) return null;
    const jwkSet = (await jwkResp.json()) as { keys?: Array<JsonWebKey & { kid?: string }> };
    const jwk = (jwkSet.keys ?? []).find((k) => k.kid === header.kid);
    if (!jwk) return null;

    const cryptoKey = await crypto.subtle.importKey(
      'jwk',
      jwk,
      { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
      false,
      ['verify']
    );
    const sigBytes = base64UrlDecodeBytes(rawSig);
    const sigBuffer = new ArrayBuffer(sigBytes.byteLength);
    new Uint8Array(sigBuffer).set(sigBytes);
    const signedBytes = new TextEncoder().encode(`${rawHeader}.${rawPayload}`);
    const valid = await crypto.subtle.verify('RSASSA-PKCS1-v1_5', cryptoKey, sigBuffer, signedBytes);
    if (!valid) return null;

    return {
      uid: payload.sub,
      email: typeof payload.email === 'string' ? payload.email.trim().toLowerCase() : '',
    };
  } catch {
    return null;
  }
}

async function authorizeWorkspaceCaller(params: {
  request: Request;
  workspaceId: string;
  allowedRoles: string[];
  env: PlatformGatewayEnv;
  fetchFn: typeof fetch;
  deps: GatewayDeps;
}): Promise<{ ok: true; caller: VerifiedFirebaseCaller; serviceToken: string; organizationId: string } | { ok: false; status: number; error: string }> {
  if (!params.env.FIREBASE_PROJECT_ID) {
    return { ok: false, status: 503, error: 'Gateway Firebase configuration missing.' };
  }
  const caller = await verifyFirebaseUserToken(
    params.request.headers.get('authorization'),
    params.env.FIREBASE_PROJECT_ID,
    params.deps
  );
  if (!caller) {
    return { ok: false, status: 401, error: 'Valid Firebase Bearer ID token required.' };
  }
  const serviceToken = await getAccessToken(params.env, params.fetchFn);
  if (!serviceToken) {
    return { ok: false, status: 503, error: 'Service credentials unavailable.' };
  }
  const memberDoc = await fetchFsDoc(
    params.env.FIREBASE_PROJECT_ID,
    `workspaceMembers/${encodeURIComponent(`${params.workspaceId}_${caller.uid}`)}`,
    serviceToken,
    params.fetchFn
  );
  if (!memberDoc) {
    return { ok: false, status: 403, error: 'Caller is not a workspace member.' };
  }
  const status = readStr(memberDoc.fields, 'status');
  const role = readStr(memberDoc.fields, 'role');
  const organizationId = readStr(memberDoc.fields, 'organizationId');
  if (status !== 'active' || !params.allowedRoles.includes(role) || !organizationId) {
    return { ok: false, status: 403, error: 'Insufficient workspace permissions.' };
  }
  return { ok: true, caller, serviceToken, organizationId };
}

export async function handleFinanceInvoiceVerifyPost(
  request: Request,
  env: PlatformGatewayEnv,
  corsHeaders: Record<string, string>,
  deps: GatewayDeps = {}
): Promise<Response> {
  const fetchFn = deps.fetchFn ?? fetch;
  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return jsonGatewayResponse(400, { ok: false, error: 'Invalid JSON payload.' }, corsHeaders);
  }

  const workspaceId = typeof body.workspaceId === 'string' ? body.workspaceId.trim() : '';
  if (!workspaceId) {
    return jsonGatewayResponse(400, { ok: false, error: 'workspaceId is required.' }, corsHeaders);
  }
  const auth = await authorizeWorkspaceCaller({
    request,
    workspaceId,
    allowedRoles: ['owner', 'admin', 'manager', 'member'],
    env,
    fetchFn,
    deps,
  });
  if (!auth.ok) {
    return jsonGatewayResponse(auth.status, { ok: false, error: auth.error }, corsHeaders);
  }

  const customerGstin = typeof body.customerGstin === 'string' ? body.customerGstin : '';
  const gstCheck = validateGstin(customerGstin);
  if (!gstCheck.valid) {
    return jsonGatewayResponse(400, { ok: false, error: gstCheck.error ?? 'Invalid GSTIN.' }, corsHeaders);
  }

  const rawItems = Array.isArray(body.rawItems) ? body.rawItems : [];
  if (rawItems.length === 0) {
    return jsonGatewayResponse(400, { ok: false, error: 'At least one invoice line item is required.' }, corsHeaders);
  }

  const normalizedItems = rawItems.slice(0, 50).map((it, idx) => {
    const obj = (it ?? {}) as Record<string, unknown>;
    return {
      id: typeof obj.id === 'string' ? obj.id : `line-${idx + 1}`,
      catalogItemId: typeof obj.catalogItemId === 'string' ? obj.catalogItemId : null,
      description: String(obj.description ?? '').slice(0, 160),
      hsnSacCode: String(obj.hsnSacCode ?? '').slice(0, 24),
      quantity: Number(obj.quantity ?? 0),
      unitPrice: Number(obj.unitPrice ?? 0),
      discountPercent: Number(obj.discountPercent ?? 0),
      gstRate: Number(obj.gstRate ?? 0),
    };
  });

  const totals = calculateInvoiceTotals({
    rawItems: normalizedItems,
    taxMode: body.taxMode === 'inclusive' ? 'inclusive' : 'exclusive',
    workspaceStateCode: String(body.workspaceStateCode ?? 'KA'),
    customerStateCode: String(body.customerStateCode ?? 'KA'),
  });

  const invoiceNumber = String(body.invoiceNumber ?? `INV-${Date.now().toString(36).toUpperCase()}`);
  const journalLines = buildInvoicePostingLines({
    workspaceId,
    invoiceNumber,
    taxableTotal: totals.taxableTotal,
    taxTotal: totals.taxTotal,
    totalAmount: totals.totalAmount,
  });
  const balanced = validateBalancedJournalLines(journalLines);
  if (!balanced.valid) {
    return jsonGatewayResponse(400, { ok: false, error: balanced.error ?? 'Unbalanced posting.' }, corsHeaders);
  }

  return jsonGatewayResponse(
    200,
    {
      ok: true,
      workspaceId,
      organizationId: auth.organizationId,
      verifiedByUid: auth.caller.uid,
      invoiceNumber,
      totals,
      journalLines,
      sparkMode: true,
    },
    corsHeaders
  );
}

export async function handleFinancePaymentPost(
  request: Request,
  env: PlatformGatewayEnv,
  corsHeaders: Record<string, string>,
  deps: GatewayDeps = {}
): Promise<Response> {
  const fetchFn = deps.fetchFn ?? fetch;
  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return jsonGatewayResponse(400, { ok: false, error: 'Invalid JSON payload.' }, corsHeaders);
  }

  const workspaceId = typeof body.workspaceId === 'string' ? body.workspaceId.trim() : '';
  const idempotencyKey = typeof body.idempotencyKey === 'string' ? body.idempotencyKey.trim() : '';
  const amount = roundMoney(Number(body.amount ?? 0));
  const refNum = String(body.referenceNumber ?? '');
  const notes = String(body.notes ?? '');

  if (!workspaceId || !idempotencyKey || amount <= 0) {
    return jsonGatewayResponse(400, { ok: false, error: 'workspaceId, idempotencyKey, and positive amount are required.' }, corsHeaders);
  }
  if (containsSensitivePaymentCredentials(refNum) || containsSensitivePaymentCredentials(notes)) {
    return jsonGatewayResponse(
      400,
      { ok: false, error: 'Card PAN/CVV/PIN credentials are strictly prohibited.' },
      corsHeaders
    );
  }

  const auth = await authorizeWorkspaceCaller({
    request,
    workspaceId,
    allowedRoles: ['owner', 'admin', 'manager', 'member'],
    env,
    fetchFn,
    deps,
  });
  if (!auth.ok) {
    return jsonGatewayResponse(auth.status, { ok: false, error: auth.error }, corsHeaders);
  }

  const direction = body.direction === 'outbound' || body.direction === 'refund' ? body.direction : 'inbound';
  const entityType = direction === 'outbound' ? 'vendor' : 'customer';
  const safeKey = idempotencyKey.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 48);
  const payId = `pay_${workspaceId}_${safeKey}`;
  const payNum = `PAY-${safeKey.slice(0, 8).toUpperCase()}`;

  const existing = await fetchFsDoc(
    env.FIREBASE_PROJECT_ID!,
    `financePayments/${encodeURIComponent(payId)}`,
    auth.serviceToken,
    fetchFn
  );
  if (existing) {
    return jsonGatewayResponse(409, { ok: false, error: 'Idempotency key already committed.', payId }, corsHeaders);
  }

  const journalLines = buildPaymentPostingLines({
    workspaceId,
    direction,
    entityType,
    paymentNumber: payNum,
    amount,
  });

  return jsonGatewayResponse(
    200,
    {
      ok: true,
      payId,
      paymentNumber: payNum,
      verificationSource: 'manual_finance_record',
      amount,
      direction,
      journalLines,
    },
    corsHeaders
  );
}

export async function handleFinanceErpCheckout(
  request: Request,
  env: PlatformGatewayEnv,
  corsHeaders: Record<string, string>,
  deps: GatewayDeps = {}
): Promise<Response> {
  const fetchFn = deps.fetchFn ?? fetch;
  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return jsonGatewayResponse(400, { ok: false, error: 'Invalid JSON payload.' }, corsHeaders);
  }

  const workspaceId = typeof body.workspaceId === 'string' ? body.workspaceId.trim() : '';
  const items = Array.isArray(body.items) ? body.items : [];
  if (!workspaceId || items.length === 0) {
    return jsonGatewayResponse(400, { ok: false, error: 'workspaceId and non-empty items are required.' }, corsHeaders);
  }

  const auth = await authorizeWorkspaceCaller({
    request,
    workspaceId,
    allowedRoles: ['owner', 'admin', 'manager', 'member'],
    env,
    fetchFn,
    deps,
  });
  if (!auth.ok) {
    return jsonGatewayResponse(auth.status, { ok: false, error: auth.error }, corsHeaders);
  }

  const resolvedRaw: Array<{
    id: string;
    catalogItemId: string;
    description: string;
    hsnSacCode: string;
    quantity: number;
    unitPrice: number;
    gstRate: number;
  }> = [];

  for (let i = 0; i < items.length; i += 1) {
    const reqItem = (items[i] ?? {}) as Record<string, unknown>;
    const catalogItemId = String(reqItem.catalogItemId ?? '').trim();
    const qty = Math.max(1, Math.round(Number(reqItem.quantity ?? 1)));
    const catDoc = await fetchFsDoc(
      env.FIREBASE_PROJECT_ID!,
      `erpCatalogItems/${encodeURIComponent(catalogItemId)}`,
      auth.serviceToken,
      fetchFn
    );
    if (!catDoc || readStr(catDoc.fields, 'workspaceId') !== workspaceId) {
      return jsonGatewayResponse(404, { ok: false, error: `Catalog item ${catalogItemId} not found in workspace.` }, corsHeaders);
    }
    const kind = readStr(catDoc.fields, 'kind');
    const stock = readNum(catDoc.fields, 'stockQuantity');
    if (kind !== 'service' && stock < qty) {
      return jsonGatewayResponse(409, { ok: false, error: `Insufficient stock for ${readStr(catDoc.fields, 'name')}.` }, corsHeaders);
    }
    resolvedRaw.push({
      id: `erp-${i + 1}`,
      catalogItemId,
      description: `${readStr(catDoc.fields, 'name')} (${readStr(catDoc.fields, 'sku')})`,
      hsnSacCode: readStr(catDoc.fields, 'hsnSacCode') || '9983',
      quantity: qty,
      unitPrice: readNum(catDoc.fields, 'unitPrice'),
      gstRate: readNum(catDoc.fields, 'gstRate'),
    });
  }

  const totals = calculateInvoiceTotals({
    rawItems: resolvedRaw,
    taxMode: 'exclusive',
    workspaceStateCode: String(body.workspaceStateCode ?? 'KA'),
    customerStateCode: String(body.customerStateCode ?? 'KA'),
  });

  return jsonGatewayResponse(
    200,
    {
      ok: true,
      workspaceId,
      organizationId: auth.organizationId,
      items: resolvedRaw,
      totals,
    },
    corsHeaders
  );
}

export async function handlePortalAcceptInvitation(
  request: Request,
  env: PlatformGatewayEnv,
  corsHeaders: Record<string, string>,
  deps: GatewayDeps = {}
): Promise<Response> {
  const fetchFn = deps.fetchFn ?? fetch;
  const nowMs = (deps.nowFn ?? Date.now)();
  if (!env.FIREBASE_PROJECT_ID) {
    return jsonGatewayResponse(503, { ok: false, error: 'Gateway Firebase configuration missing.' }, corsHeaders);
  }

  const caller = await verifyFirebaseUserToken(
    request.headers.get('authorization'),
    env.FIREBASE_PROJECT_ID,
    deps
  );
  if (!caller || !caller.email) {
    return jsonGatewayResponse(401, { ok: false, error: 'Valid Firebase user ID token with verified email is required.' }, corsHeaders);
  }

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return jsonGatewayResponse(400, { ok: false, error: 'Invalid JSON payload.' }, corsHeaders);
  }

  const inviteId = typeof body.inviteId === 'string' ? body.inviteId.trim() : '';
  const rawToken = typeof body.rawToken === 'string' ? body.rawToken.trim() : '';
  if (!inviteId || !rawToken) {
    return jsonGatewayResponse(400, { ok: false, error: 'inviteId and rawToken are required.' }, corsHeaders);
  }

  const serviceToken = await getAccessToken(env, fetchFn);
  if (!serviceToken) {
    return jsonGatewayResponse(503, { ok: false, error: 'Service credentials unavailable.' }, corsHeaders);
  }

  const invDoc = await fetchFsDoc(
    env.FIREBASE_PROJECT_ID,
    `portalInvitations/${encodeURIComponent(inviteId)}`,
    serviceToken,
    fetchFn
  );
  if (!invDoc) {
    return jsonGatewayResponse(404, { ok: false, error: 'Portal invitation not found.' }, corsHeaders);
  }

  const invStatus = readStr(invDoc.fields, 'status');
  const invEmail = readStr(invDoc.fields, 'email').toLowerCase();
  const invTokenHash = readStr(invDoc.fields, 'tokenHash');
  const invRole = readStr(invDoc.fields, 'role');
  const invWs = readStr(invDoc.fields, 'workspaceId');
  const invOrg = readStr(invDoc.fields, 'organizationId');
  const invLinkedId = readStr(invDoc.fields, 'linkedEntityId');
  const expiresAt = readTimestamp(invDoc.fields, 'expiresAt');

  if (invStatus !== 'pending') {
    return jsonGatewayResponse(400, { ok: false, error: `Invitation is ${invStatus}.` }, corsHeaders);
  }
  if (expiresAt && expiresAt.getTime() <= nowMs) {
    return jsonGatewayResponse(400, { ok: false, error: 'Portal invitation expired.' }, corsHeaders);
  }
  const computedHash = await sha256Hex(rawToken);
  if (computedHash !== invTokenHash) {
    return jsonGatewayResponse(403, { ok: false, error: 'Invalid invitation token.' }, corsHeaders);
  }
  if (invEmail !== caller.email) {
    return jsonGatewayResponse(403, { ok: false, error: 'Invitation email does not match caller token email.' }, corsHeaders);
  }

  const userDocId = `${invWs}_${caller.uid}`;
  const nowIso = new Date(nowMs).toISOString();
  const commitResp = await fetchFn(`${fsBaseUrl(env.FIREBASE_PROJECT_ID)}:commit`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${serviceToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      writes: [
        {
          update: {
            name: `projects/${env.FIREBASE_PROJECT_ID}/databases/(default)/documents/portalUsers/${userDocId}`,
            fields: {
              userId: { stringValue: caller.uid },
              organizationId: { stringValue: invOrg },
              workspaceId: { stringValue: invWs },
              role: { stringValue: invRole === 'vendor' ? 'vendor' : 'client' },
              email: { stringValue: caller.email },
              displayName: { stringValue: readStr(invDoc.fields, 'displayName') || caller.email },
              companyName: { stringValue: readStr(invDoc.fields, 'companyName') },
              phone: { stringValue: '' },
              address: { stringValue: '' },
              gstin: { stringValue: '' },
              linkedEntityId: { stringValue: invLinkedId },
              status: { stringValue: 'active' },
              invitationId: { stringValue: inviteId },
              lastLoginAt: { timestampValue: nowIso },
              createdBy: { stringValue: readStr(invDoc.fields, 'invitedBy') },
              createdAt: { timestampValue: nowIso },
              updatedAt: { timestampValue: nowIso },
            },
          },
        },
        {
          update: {
            name: `projects/${env.FIREBASE_PROJECT_ID}/databases/(default)/documents/portalInvitations/${inviteId}`,
            fields: {
              ...invDoc.fields,
              status: { stringValue: 'accepted' },
              acceptedBy: { stringValue: caller.uid },
              updatedAt: { timestampValue: nowIso },
            },
          },
          currentDocument: { exists: true },
        },
      ],
    }),
  });

  if (!commitResp.ok) {
    return jsonGatewayResponse(502, { ok: false, error: 'Failed to commit portal membership.' }, corsHeaders);
  }

  return jsonGatewayResponse(
    200,
    {
      ok: true,
      portalUserDocId: userDocId,
      workspaceId: invWs,
      role: invRole,
      linkedEntityId: invLinkedId,
    },
    corsHeaders
  );
}
