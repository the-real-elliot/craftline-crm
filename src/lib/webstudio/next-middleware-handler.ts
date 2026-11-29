import { buildSiteRewriteUrl } from './domain-routing.ts';

export interface NextRequestLike {
  headers: { get(name: string): string | null };
  nextUrl: { pathname: string };
}

export interface MiddlewareRouteDecision {
  action: 'next' | 'rewrite';
  destination?: string;
  host?: string;
}

const INTERNAL_ASSET_PREFIXES = ['/_next/', '/images/', '/favicon.ico', '/api/'];

/**
 * Pure Next.js Edge Middleware helper ready for dynamic/SSR deployments.
 * NOTE: While `next.config.ts` uses `output: "export"` for Spark static hosting,
 * live hostname routing is executed at the Cloudflare edge router (`workers/domain-router`)
 * and resolved safely inside `/site`.
 */
export function resolveNextMiddlewareRouting(
  req: NextRequestLike,
  platformRootDomain = process.env.NEXT_PUBLIC_WEBSTUDIO_ROOT_DOMAIN ?? 'craftline.site'
): MiddlewareRouteDecision {
  const pathname = req.nextUrl.pathname;
  if (INTERNAL_ASSET_PREFIXES.some((prefix) => pathname.startsWith(prefix))) {
    return { action: 'next' };
  }

  const forwardedHost = req.headers.get('x-forwarded-host');
  const rawHost = forwardedHost ?? req.headers.get('host') ?? '';
  const decision = buildSiteRewriteUrl(rawHost, pathname, platformRootDomain);

  if (decision.target === 'platform') {
    return { action: 'next' };
  }

  return {
    action: 'rewrite',
    destination: decision.rewritePath,
    host: decision.host,
  };
}
