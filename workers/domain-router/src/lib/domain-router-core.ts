import { classifyIncomingHost, evaluateSiteResolution } from '../../../../src/lib/webstudio/domain-routing.ts';
import { normalizeHostname } from '../../../../src/lib/webstudio/domain-validation.ts';
import type { WebStudioDomain, WebStudioSitePublication } from '../../../../src/lib/types/webstudio-domain.ts';

export interface DomainRouterEnv {
  FIREBASE_PROJECT_ID?: string;
  PLATFORM_ROOT_DOMAIN?: string;
  PLATFORM_ORIGIN?: string;
  ALLOWED_ORIGINS?: string;
  FIRESTORE_ACCESS_TOKEN?: string;
}

export function buildDomainCorsHeaders(
  origin: string | null,
  allowedCsv?: string
): Record<string, string> {
  const headers: Record<string, string> = {
    'Access-Control-Allow-Methods': 'GET, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    Vary: 'Origin',
  };
  if (!origin || !allowedCsv) return headers;
  const allowed = allowedCsv
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  if (allowed.includes(origin)) {
    headers['Access-Control-Allow-Origin'] = origin;
  }
  return headers;
}

export function jsonRouterResponse(
  status: number,
  body: Record<string, unknown>,
  corsHeaders: Record<string, string>
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json',
      ...corsHeaders,
    },
  });
}

function readFsString(fields: Record<string, unknown>, key: string): string {
  const entry = fields[key] as { stringValue?: string } | undefined;
  return typeof entry?.stringValue === 'string' ? entry.stringValue : '';
}

function readFsBool(fields: Record<string, unknown>, key: string): boolean {
  const entry = fields[key] as { booleanValue?: boolean } | undefined;
  return entry?.booleanValue === true;
}

function readFsInt(fields: Record<string, unknown>, key: string): number {
  const entry = fields[key] as { integerValue?: string } | undefined;
  return entry?.integerValue ? Number(entry.integerValue) : 0;
}

function readFsArray(fields: Record<string, unknown>, key: string): string[] {
  const entry = fields[key] as { arrayValue?: { values?: Array<{ stringValue?: string }> } } | undefined;
  const vals = entry?.arrayValue?.values ?? [];
  return vals.map((v) => v.stringValue ?? '').filter(Boolean);
}

async function fetchFirestoreDoc(
  projectId: string,
  collection: string,
  docId: string,
  accessToken?: string
): Promise<Record<string, unknown> | null> {
  const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    projectId
  )}/databases/(default)/documents/${encodeURIComponent(collection)}/${encodeURIComponent(docId)}`;
  const headers: Record<string, string> = {};
  if (accessToken) headers.Authorization = `Bearer ${accessToken}`;
  const resp = await fetch(url, { headers });
  if (!resp.ok) return null;
  const json = (await resp.json()) as { fields?: Record<string, unknown> };
  return json.fields ?? null;
}

export async function handleDnsLookupRequest(
  request: Request,
  corsHeaders: Record<string, string>
): Promise<Response> {
  const url = new URL(request.url);
  const name = normalizeHostname(url.searchParams.get('name') ?? '');
  const type = (url.searchParams.get('type') ?? 'TXT').toUpperCase();
  if (!name || !['TXT', 'CNAME', 'A'].includes(type)) {
    return jsonRouterResponse(400, { ok: false, error: 'Invalid DNS lookup query.' }, corsHeaders);
  }

  const dohResp = await fetch(
    `https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(name)}&type=${type}`,
    { headers: { Accept: 'application/dns-json' } }
  );
  if (!dohResp.ok) {
    return jsonRouterResponse(502, { ok: false, error: 'DNS resolver unavailable.' }, corsHeaders);
  }

  const json = (await dohResp.json()) as { Answer?: Array<{ data?: string }> };
  const records = (json.Answer ?? [])
    .map((ans) => String(ans.data ?? '').replace(/^"+|"+$/g, '').replace(/\.+$/, '').trim())
    .filter(Boolean);

  return jsonRouterResponse(200, { ok: true, name, type, records }, corsHeaders);
}

export async function handleIncomingHostRequest(
  request: Request,
  env: DomainRouterEnv,
  corsHeaders: Record<string, string>
): Promise<Response> {
  const url = new URL(request.url);
  const hostHeader = request.headers.get('x-forwarded-host') ?? request.headers.get('host') ?? url.hostname;
  const platformRoot = env.PLATFORM_ROOT_DOMAIN ?? 'craftline.site';
  const classification = classifyIncomingHost(hostHeader, platformRoot);

  if (classification.kind === 'platform') {
    const targetOrigin = env.PLATFORM_ORIGIN ?? `https://${platformRoot}`;
    if (!env.PLATFORM_ORIGIN) {
      return jsonRouterResponse(
        200,
        { ok: true, target: 'platform', host: classification.normalizedHost, path: url.pathname },
        corsHeaders
      );
    }
    const upstream = `${targetOrigin}${url.pathname}${url.search}`;
    return fetch(new Request(upstream, request));
  }

  if (!env.FIREBASE_PROJECT_ID || !env.FIRESTORE_ACCESS_TOKEN) {
    return jsonRouterResponse(
      503,
      {
        ok: false,
        error: 'Host routing infrastructure is not configured with server credentials yet.',
        host: classification.normalizedHost,
      },
      corsHeaders
    );
  }

  const domainFields = await fetchFirestoreDoc(
    env.FIREBASE_PROJECT_ID,
    'webstudioDomains',
    classification.normalizedHost,
    env.FIRESTORE_ACCESS_TOKEN
  );

  if (!domainFields) {
    return jsonRouterResponse(
      404,
      { ok: false, error: 'Domain not registered.', host: classification.normalizedHost },
      corsHeaders
    );
  }

  const websiteId = readFsString(domainFields, 'websiteId');
  const pubFields = websiteId
    ? await fetchFirestoreDoc(
        env.FIREBASE_PROJECT_ID,
        'webstudioSitePublications',
        websiteId,
        env.FIRESTORE_ACCESS_TOKEN
      )
    : null;

  const domainRecord: WebStudioDomain = {
    id: classification.normalizedHost,
    organizationId: readFsString(domainFields, 'organizationId'),
    workspaceId: readFsString(domainFields, 'workspaceId'),
    websiteId,
    websiteName: readFsString(domainFields, 'websiteName'),
    domain: classification.normalizedHost,
    kind: readFsString(domainFields, 'kind') === 'custom' ? 'custom' : 'subdomain',
    subdomainLabel: readFsString(domainFields, 'subdomainLabel') || null,
    rootDomain: readFsString(domainFields, 'rootDomain') || platformRoot,
    isPrimary: readFsBool(domainFields, 'isPrimary'),
    status: (readFsString(domainFields, 'status') || 'domain_added') as WebStudioDomain['status'],
    ownershipStatus: (readFsString(domainFields, 'ownershipStatus') || 'pending') as WebStudioDomain['ownershipStatus'],
    dnsStatus: (readFsString(domainFields, 'dnsStatus') || 'pending') as WebStudioDomain['dnsStatus'],
    sslStatus: (readFsString(domainFields, 'sslStatus') || 'not_provisioned') as WebStudioDomain['sslStatus'],
    verificationRecordName: readFsString(domainFields, 'verificationRecordName'),
    verificationToken: readFsString(domainFields, 'verificationToken'),
    expectedDnsTarget: readFsString(domainFields, 'expectedDnsTarget'),
    expectedARecords: readFsArray(domainFields, 'expectedARecords'),
    lastCheckedAt: null,
    lastError: readFsString(domainFields, 'lastError'),
    verifiedAt: null,
    createdBy: readFsString(domainFields, 'createdBy'),
    updatedBy: readFsString(domainFields, 'updatedBy'),
    createdAt: new Date(0),
    updatedAt: new Date(0),
  };

  const publication: WebStudioSitePublication | null = pubFields
    ? {
        id: websiteId,
        websiteId,
        organizationId: readFsString(pubFields, 'organizationId'),
        workspaceId: readFsString(pubFields, 'workspaceId'),
        websiteName: readFsString(pubFields, 'websiteName'),
        siteSlug: readFsString(pubFields, 'siteSlug'),
        defaultSubdomain: readFsString(pubFields, 'defaultSubdomain'),
        primaryDomain: readFsString(pubFields, 'primaryDomain'),
        publicationStatus: (readFsString(pubFields, 'publicationStatus') || 'infra_pending') as WebStudioSitePublication['publicationStatus'],
        pageCount: readFsInt(pubFields, 'pageCount') || 1,
        lastSyncedAt: new Date(0),
        updatedBy: readFsString(pubFields, 'updatedBy'),
        createdAt: new Date(0),
        updatedAt: new Date(0),
      }
    : null;

  const resolution = evaluateSiteResolution({
    domainRecord,
    publication,
    pathname: url.pathname,
  });

  if (!resolution.allowed) {
    return jsonRouterResponse(
      resolution.httpStatus,
      { ok: false, reason: resolution.reason, error: resolution.message },
      corsHeaders
    );
  }

  const origin = env.PLATFORM_ORIGIN ?? `https://${platformRoot}`;
  const siteParams = new URLSearchParams({
    host: classification.normalizedHost,
    path: url.pathname,
  });
  return fetch(new Request(`${origin}/site?${siteParams.toString()}`, request));
}
