import {
  buildDomainCorsHeaders,
  handleDnsLookupRequest,
  handleIncomingHostRequest,
  jsonRouterResponse,
  type DomainRouterEnv,
} from './lib/domain-router-core.ts';

const worker = {
  async fetch(request: Request, env: DomainRouterEnv): Promise<Response> {
    const url = new URL(request.url);
    const corsHeaders = buildDomainCorsHeaders(
      request.headers.get('origin'),
      env.ALLOWED_ORIGINS
    );

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: corsHeaders });
    }

    if (request.method === 'GET' && url.pathname === '/health') {
      return jsonRouterResponse(
        200,
        { ok: true, service: 'craftline-domain-router' },
        corsHeaders
      );
    }

    if (request.method === 'GET' && url.pathname === '/verify-dns') {
      return handleDnsLookupRequest(request, corsHeaders);
    }

    return handleIncomingHostRequest(request, env, corsHeaders);
  },
};

export default worker;
