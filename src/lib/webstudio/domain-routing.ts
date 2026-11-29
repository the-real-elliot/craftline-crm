import type { WebStudioDomain, WebStudioSitePublication } from '../types/webstudio-domain.ts';
import { normalizeHostname } from './domain-validation.ts';

export type HostClassification =
  | {
      kind: 'platform';
      normalizedHost: string;
    }
  | {
      kind: 'subdomain';
      normalizedHost: string;
      subdomainLabel: string;
      rootDomain: string;
    }
  | {
      kind: 'custom_domain';
      normalizedHost: string;
    };

const PLATFORM_EXACT_HOSTS = new Set([
  'localhost',
  '127.0.0.1',
  '[::1]',
]);

const PLATFORM_SUBDOMAIN_LABELS = new Set([
  'www',
  'app',
  'admin',
  'api',
  'crm',
  'auth',
  'docs',
  'studio',
  'webstudio',
]);

/**
 * Classifies an incoming request hostname into either Craftline's main application
 * or a customer website host (managed subdomain vs custom domain).
 */
export function classifyIncomingHost(
  rawHost: string,
  platformRootDomain = 'craftline.site'
): HostClassification {
  const host = normalizeHostname(rawHost);
  const root = normalizeHostname(platformRootDomain) || 'craftline.site';

  if (
    !host ||
    PLATFORM_EXACT_HOSTS.has(host) ||
    host === root ||
    host.endsWith('.web.app') ||
    host.endsWith('.firebaseapp.com') ||
    host.endsWith('.workers.dev')
  ) {
    return { kind: 'platform', normalizedHost: host || root };
  }

  const rootSuffix = `.${root}`;
  if (host.endsWith(rootSuffix)) {
    const labelPart = host.slice(0, host.length - rootSuffix.length);
    if (!labelPart || PLATFORM_SUBDOMAIN_LABELS.has(labelPart)) {
      return { kind: 'platform', normalizedHost: host };
    }
    return {
      kind: 'subdomain',
      normalizedHost: host,
      subdomainLabel: labelPart,
      rootDomain: root,
    };
  }

  return {
    kind: 'custom_domain',
    normalizedHost: host,
  };
}

export interface SiteRouteResolution {
  allowed: boolean;
  httpStatus: 200 | 403 | 404 | 503;
  reason?:
    | 'domain_not_found'
    | 'domain_not_verified'
    | 'dns_or_ssl_pending'
    | 'tenant_isolation_violation'
    | 'site_not_published';
  message: string;
  websiteId?: string;
  organizationId?: string;
  workspaceId?: string;
  pageSlug?: string;
}

/**
 * Enforces multi-tenant isolation & domain verification before serving any customer site.
 * Strictly blocks unverified domains and cross-tenant mismatches.
 */
export function evaluateSiteResolution(params: {
  domainRecord: WebStudioDomain | null;
  publication: WebStudioSitePublication | null;
  pathname?: string;
  allowSubdomainDraftPreview?: boolean;
}): SiteRouteResolution {
  const { domainRecord, publication, pathname = '/', allowSubdomainDraftPreview = false } = params;

  if (!domainRecord || !publication) {
    return {
      allowed: false,
      httpStatus: 404,
      reason: 'domain_not_found',
      message: 'No website is connected to this hostname.',
    };
  }

  // Strict multi-tenant isolation invariant
  if (
    domainRecord.organizationId !== publication.organizationId ||
    domainRecord.workspaceId !== publication.workspaceId ||
    domainRecord.websiteId !== publication.websiteId
  ) {
    return {
      allowed: false,
      httpStatus: 403,
      reason: 'tenant_isolation_violation',
      message: 'Cross-organization domain resolution blocked.',
    };
  }

  // Never serve unverified custom domains
  if (domainRecord.kind === 'custom' && domainRecord.ownershipStatus !== 'verified') {
    return {
      allowed: false,
      httpStatus: 403,
      reason: 'domain_not_verified',
      message: 'Domain ownership verification is still pending.',
    };
  }

  const isConnected = domainRecord.status === 'connected';
  if (!isConnected && !(allowSubdomainDraftPreview && domainRecord.kind === 'subdomain')) {
    return {
      allowed: false,
      httpStatus: 503,
      reason: 'dns_or_ssl_pending',
      message: `Domain status is "${domainRecord.status}". Public DNS & SSL provisioning must complete before serving live traffic.`,
    };
  }

  if (publication.publicationStatus !== 'ready') {
    return {
      allowed: false,
      httpStatus: 404,
      reason: 'site_not_published',
      message: 'This website has not been published to public hosting infrastructure yet.',
    };
  }

  const cleanPath = pathname === '/' ? '/' : pathname.replace(/^\/+|\/+$/g, '');
  return {
    allowed: true,
    httpStatus: 200,
    message: 'Resolved verified website target.',
    websiteId: publication.websiteId,
    organizationId: publication.organizationId,
    workspaceId: publication.workspaceId,
    pageSlug: cleanPath,
  };
}

/**
 * Generates the isolated internal Next.js site route (`/site?host=...&path=...`)
 * for middleware/edge rewriting so Craftline app routes stay logically isolated.
 */
export function buildSiteRewriteUrl(
  rawHost: string,
  pathname = '/',
  platformRootDomain = 'craftline.site'
): { target: 'platform' } | { target: 'site'; rewritePath: string; host: string } {
  const classified = classifyIncomingHost(rawHost, platformRootDomain);
  if (classified.kind === 'platform') {
    return { target: 'platform' };
  }
  const cleanPath = pathname.startsWith('/') ? pathname : `/${pathname}`;
  const params = new URLSearchParams({
    host: classified.normalizedHost,
    path: cleanPath,
  });
  return {
    target: 'site',
    host: classified.normalizedHost,
    rewritePath: `/site?${params.toString()}`,
  };
}
