import {
  buildGatewayCorsHeaders,
  handleAnalyticsCollect,
  handleFinanceErpCheckout,
  handleFinanceInvoiceVerifyPost,
  handleFinancePaymentPost,
  handlePortalAcceptInvitation,
  handleScopedApiRequest,
  jsonGatewayResponse,
  type PlatformGatewayEnv,
} from './lib/gateway-core.ts';

const worker = {
  async fetch(request: Request, env: PlatformGatewayEnv): Promise<Response> {
    const url = new URL(request.url);
    const isCollect = url.pathname === '/v1/analytics/collect';
    const corsHeaders = buildGatewayCorsHeaders(
      request.headers.get('origin'),
      env.ALLOWED_ORIGINS,
      isCollect || url.pathname.startsWith('/v1/')
    );

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: corsHeaders });
    }

    if (request.method === 'GET' && (url.pathname === '/health' || url.pathname === '/v1/health')) {
      return jsonGatewayResponse(
        200,
        {
          ok: true,
          service: 'craftline-platform-gateway',
          sparkMode: true,
          firestoreConfigured: Boolean(env.FIREBASE_PROJECT_ID),
          timestamp: new Date().toISOString(),
        },
        corsHeaders
      );
    }

    if (request.method === 'POST' && isCollect) {
      return handleAnalyticsCollect(request, env, corsHeaders);
    }

    if (request.method === 'POST' && url.pathname === '/v1/finance/invoice-verify-post') {
      return handleFinanceInvoiceVerifyPost(request, env, corsHeaders);
    }

    if (request.method === 'POST' && url.pathname === '/v1/finance/payment-post') {
      return handleFinancePaymentPost(request, env, corsHeaders);
    }

    if (request.method === 'POST' && url.pathname === '/v1/finance/erp-checkout') {
      return handleFinanceErpCheckout(request, env, corsHeaders);
    }

    if (request.method === 'POST' && url.pathname === '/v1/portals/accept-invitation') {
      return handlePortalAcceptInvitation(request, env, corsHeaders);
    }

    if (url.pathname.startsWith('/v1/')) {
      return handleScopedApiRequest(request, env, corsHeaders);
    }

    return jsonGatewayResponse(404, { ok: false, error: 'Route not found.' }, corsHeaders);
  },
};

export default worker;
