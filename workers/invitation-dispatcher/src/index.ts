import {
  buildCorsHeaders,
  handleSendInvitationRequest,
  jsonResponse,
  type WorkerEnv,
} from './lib/invitation-dispatch-core.ts';

const worker = {
  async fetch(request: Request, env: WorkerEnv): Promise<Response> {
    const url = new URL(request.url);
    const corsHeaders = buildCorsHeaders(
      request.headers.get('origin'),
      env.ALLOWED_ORIGINS
    );

    if (request.method === 'GET' && url.pathname === '/health') {
      return jsonResponse(200, { ok: true, service: 'craftline-invitation-dispatcher' }, corsHeaders);
    }

    if (url.pathname === '/send-invitation') {
      return handleSendInvitationRequest(request, env);
    }

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: corsHeaders });
    }

    return jsonResponse(404, { ok: false, error: 'Route not found.' }, corsHeaders);
  },
};

export default worker;
