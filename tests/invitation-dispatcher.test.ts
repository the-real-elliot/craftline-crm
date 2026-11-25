import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  base64UrlEncode,
  buildInvitationEmailContent,
  clearWorkerCachesForTests,
  decodeFirestoreDocument,
  encodeFirestoreValue,
  evaluateEmailDispatchEligibility,
  handleSendInvitationRequest,
  resolveAllowedOrigin,
  type WorkerEnv,
} from '../workers/invitation-dispatcher/src/lib/invitation-dispatch-core.ts';

function toBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

async function generateRsaFixture() {
  const keyPair = await crypto.subtle.generateKey(
    {
      name: 'RSASSA-PKCS1-v1_5',
      modulusLength: 2048,
      publicExponent: new Uint8Array([1, 0, 1]),
      hash: 'SHA-256',
    },
    true,
    ['sign', 'verify']
  );

  const publicJwk = (await crypto.subtle.exportKey('jwk', keyPair.publicKey)) as JsonWebKey & {
    kid?: string;
    alg?: string;
    use?: string;
  };
  publicJwk.kid = 'test-firebase-kid-1';
  publicJwk.alg = 'RS256';
  publicJwk.use = 'sig';

  const pkcs8 = new Uint8Array(await crypto.subtle.exportKey('pkcs8', keyPair.privateKey));
  const pem = `-----BEGIN PRIVATE KEY-----\n${toBase64(pkcs8)}\n-----END PRIVATE KEY-----`;

  return { keyPair, publicJwk, pem };
}

async function signJwt(
  privateKey: CryptoKey,
  header: Record<string, unknown>,
  payload: Record<string, unknown>
): Promise<string> {
  const h = base64UrlEncode(JSON.stringify(header));
  const p = base64UrlEncode(JSON.stringify(payload));
  const input = new TextEncoder().encode(`${h}.${p}`);
  const sig = new Uint8Array(
    await crypto.subtle.sign('RSASSA-PKCS1-v1_5', privateKey, input)
  );
  return `${h}.${p}.${base64UrlEncode(sig)}`;
}

function makeEnv(pem: string, overrides: Partial<WorkerEnv> = {}): WorkerEnv {
  return {
    FIREBASE_PROJECT_ID: 'craftline-65861',
    APP_BASE_URL: 'https://craftline.site',
    ALLOWED_ORIGINS: 'https://craftline.site,https://craftline-65861.web.app',
    RESEND_FROM_EMAIL: 'Craftline Invitations <invitations@craftline.site>',
    STALE_LOCK_MS: '120000',
    FIREBASE_SERVICE_ACCOUNT_EMAIL: 'dispatcher@craftline-65861.iam.gserviceaccount.com',
    FIREBASE_SERVICE_ACCOUNT_PRIVATE_KEY: pem,
    RESEND_API_KEY: 're_test_secret_key_do_not_expose',
    ...overrides,
  };
}

describe('Invitation Dispatcher Core Helpers', () => {
  it('validates CORS origins strictly without wildcard reflection', () => {
    assert.equal(
      resolveAllowedOrigin('https://craftline.site/', 'https://craftline.site'),
      'https://craftline.site'
    );
    assert.equal(
      resolveAllowedOrigin('https://evil.example.com', 'https://craftline.site'),
      null
    );
    assert.equal(resolveAllowedOrigin(null, 'https://craftline.site'), null);
  });

  it('roundtrips Firestore REST values accurately', () => {
    const now = new Date('2026-11-25T12:00:00.000Z');
    const decoded = decodeFirestoreDocument({
      name: 'projects/p/databases/(default)/documents/invitations/inv_1',
      updateTime: '2026-11-25T12:00:00.000000Z',
      fields: {
        email: encodeFirestoreValue('alice@craftline.site') as never,
        emailDeliveryAttemptCount: encodeFirestoreValue(2) as never,
        createdAt: encodeFirestoreValue(now) as never,
        emailError: encodeFirestoreValue(null) as never,
        active: encodeFirestoreValue(true) as never,
      },
    });
    assert.equal(decoded.id, 'inv_1');
    assert.equal(decoded.updateTime, '2026-11-25T12:00:00.000000Z');
    assert.equal(decoded.data.email, 'alice@craftline.site');
    assert.equal(decoded.data.emailDeliveryAttemptCount, 2);
    assert.equal((decoded.data.createdAt as Date).toISOString(), now.toISOString());
    assert.equal(decoded.data.emailError, null);
    assert.equal(decoded.data.active, true);
  });

  it('evaluates delivery eligibility and stale sending locks deterministically', () => {
    const nowMs = Date.parse('2026-11-25T12:05:00.000Z');

    assert.deepEqual(
      evaluateEmailDispatchEligibility(
        { emailStatus: 'sent', emailMessageId: 're_msg_1' },
        nowMs
      ),
      { action: 'skip_already_sent', emailStatus: 'sent' }
    );

    assert.deepEqual(
      evaluateEmailDispatchEligibility(
        {
          emailStatus: 'sending',
          emailSendingStartedAt: new Date(nowMs - 45_000),
        },
        nowMs
      ),
      { action: 'skip_in_progress', emailStatus: 'sending' }
    );

    assert.deepEqual(
      evaluateEmailDispatchEligibility(
        {
          emailStatus: 'sending',
          emailSendingStartedAt: new Date(nowMs - 120_000),
        },
        nowMs
      ),
      { action: 'acquire_lock', emailStatus: 'sending', reclaimedStaleLock: true }
    );

    assert.deepEqual(
      evaluateEmailDispatchEligibility({ emailStatus: 'failed' }, nowMs),
      { action: 'acquire_lock', emailStatus: 'failed' }
    );
  });

  it('escapes HTML metadata safely in invitation emails', () => {
    const email = buildInvitationEmailContent({
      workspaceName: 'Acme <Ops>',
      organizationName: 'Acme & Co',
      invitedByName: 'Alice "Admin"',
      role: 'manager',
      expiresAt: new Date('2026-12-02T00:00:00.000Z'),
      acceptUrl: 'https://craftline.site/login?invite=inv_abc123',
    });
    assert.ok(email.html.includes('Acme &lt;Ops&gt;'));
    assert.ok(email.html.includes('Alice &quot;Admin&quot;'));
    assert.ok(email.html.includes('https://craftline.site/login?invite=inv_abc123'));
    assert.ok(email.text.includes('https://craftline.site/login?invite=inv_abc123'));
  });
});

describe('Worker Send-Invitation Security & Recovery Orchestration', () => {
  it('creates independent notification + sends email with zero account-existence leak', async () => {
    clearWorkerCachesForTests();
    const { keyPair, publicJwk, pem } = await generateRsaFixture();
    const nowMs = Date.parse('2026-11-25T12:00:00.000Z');
    const nowSec = Math.floor(nowMs / 1000);

    const callerToken = await signJwt(
      keyPair.privateKey,
      { alg: 'RS256', kid: 'test-firebase-kid-1' },
      {
        aud: 'craftline-65861',
        iss: 'https://securetoken.google.com/craftline-65861',
        sub: 'owner_uid_1',
        email: 'owner@craftline.site',
        email_verified: true,
        iat: nowSec - 10,
        auth_time: nowSec - 10,
        exp: nowSec + 3600,
      }
    );

    const notificationCreates: Array<{ docId: string; body: Record<string, unknown> }> = [];
    const resendCalls: Array<{ idempotencyKey: string | null; body: Record<string, unknown> }> = [];
    let currentUpdateTime = '2026-11-25T11:59:00.000000Z';
    const invitationFields: Record<string, unknown> = {
      email: 'existing@craftline.site',
      workspaceId: 'ws_1',
      organizationId: 'org_1',
      workspaceName: 'Craftline Core',
      organizationName: 'Craftline Inc',
      role: 'member',
      invitedBy: 'owner_uid_1',
      invitedByName: 'Owner One',
      status: 'pending',
      emailStatus: 'pending_delivery',
      emailDeliveryAttemptCount: 0,
      createdAt: new Date(nowMs - 60_000),
      expiresAt: new Date(nowMs + 7 * 86_400_000),
    };

    const mockFetch: typeof fetch = async (input, init) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url.startsWith('https://www.googleapis.com/service_accounts/v1/jwk/')) {
        return new Response(JSON.stringify({ keys: [publicJwk] }), {
          status: 200,
          headers: { 'cache-control': 'max-age=300' },
        });
      }
      if (url === 'https://oauth2.googleapis.com/token') {
        return new Response(
          JSON.stringify({ access_token: 'gcp_test_access_token', expires_in: 3600 }),
          { status: 200 }
        );
      }
      if (url.endsWith('/documents/invitations/inv_existing_1')) {
        return new Response(
          JSON.stringify({
            name: 'projects/craftline-65861/databases/(default)/documents/invitations/inv_existing_1',
            updateTime: currentUpdateTime,
            fields: Object.fromEntries(
              Object.entries(invitationFields).map(([k, v]) => [k, encodeFirestoreValue(v)])
            ),
          }),
          { status: 200 }
        );
      }
      if (url.endsWith('/documents/workspaceMembers/ws_1_owner_uid_1')) {
        return new Response(
          JSON.stringify({
            name: 'projects/craftline-65861/databases/(default)/documents/workspaceMembers/ws_1_owner_uid_1',
            updateTime: '2026-11-25T10:00:00.000000Z',
            fields: {
              userId: encodeFirestoreValue('owner_uid_1'),
              workspaceId: encodeFirestoreValue('ws_1'),
              role: encodeFirestoreValue('owner'),
            },
          }),
          { status: 200 }
        );
      }
      if (url.endsWith('/accounts:lookup')) {
        return new Response(
          JSON.stringify({
            users: [{ localId: 'existing_user_uid_2', email: 'existing@craftline.site' }],
          }),
          { status: 200 }
        );
      }
      if (url.includes('/documents/notifications?documentId=')) {
        const parsed = new URL(url);
        const docId = parsed.searchParams.get('documentId') ?? '';
        const parsedBody = JSON.parse(String(init?.body ?? '{}')) as { fields: Record<string, never> };
        const decoded = decodeFirestoreDocument({ name: `notifications/${docId}`, fields: parsedBody.fields });
        notificationCreates.push({ docId, body: decoded.data });
        return new Response(JSON.stringify({ name: `notifications/${docId}` }), { status: 200 });
      }
      if (url.includes('/documents/invitations/inv_existing_1?')) {
        const parsed = new URL(url);
        const expectedUpdateTime = parsed.searchParams.get('currentDocument.updateTime');
        if (expectedUpdateTime !== currentUpdateTime) {
          return new Response('conflict', { status: 409 });
        }
        const parsedBody = JSON.parse(String(init?.body ?? '{}')) as { fields: Record<string, never> };
        const decoded = decodeFirestoreDocument({ name: 'invitations/inv_existing_1', fields: parsedBody.fields });
        Object.assign(invitationFields, decoded.data);
        currentUpdateTime = `2026-11-25T12:00:0${resendCalls.length + 1}.000000Z`;
        return new Response(
          JSON.stringify({
            name: 'projects/craftline-65861/databases/(default)/documents/invitations/inv_existing_1',
            updateTime: currentUpdateTime,
            fields: parsedBody.fields,
          }),
          { status: 200 }
        );
      }
      if (url === 'https://api.resend.com/emails') {
        const headers = new Headers(init?.headers);
        const body = JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>;
        resendCalls.push({ idempotencyKey: headers.get('Idempotency-Key'), body });
        return new Response(JSON.stringify({ id: 're_email_999' }), { status: 200 });
      }
      throw new Error(`Unexpected fetch URL in test: ${url}`);
    };

    const req = new Request('https://worker.example/send-invitation', {
      method: 'POST',
      headers: {
        Origin: 'https://craftline.site',
        Authorization: `Bearer ${callerToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ invitationId: 'inv_existing_1' }),
    });

    const res = await handleSendInvitationRequest(req, makeEnv(pem), {
      fetchFn: mockFetch,
      nowFn: () => nowMs,
      randomUuidFn: () => 'attempt-uuid-1',
    });

    assert.equal(res.status, 200);
    assert.equal(res.headers.get('access-control-allow-origin'), 'https://craftline.site');
    const json = (await res.json()) as Record<string, unknown>;
    assert.equal(json.ok, true);
    assert.equal(json.emailStatus, 'sent');
    // Requirement 4: never reveal user existence in HTTP response
    assert.equal('inAppNotificationCreated' in json, false);
    assert.equal('userExists' in json, false);
    assert.equal(JSON.stringify(json).includes('existing_user_uid_2'), false);
    assert.equal(JSON.stringify(json).includes('re_test_secret_key'), false);

    // Deterministic in-app notification created
    assert.equal(notificationCreates.length, 1);
    assert.equal(notificationCreates[0].docId, 'invite_inv_existing_1_existing_user_uid_2');
    assert.equal(notificationCreates[0].body.type, 'invitation');
    assert.equal(notificationCreates[0].body.isRead, false);
    assert.equal(notificationCreates[0].body.actionUrl, '/notifications?invite=inv_existing_1');

    // Resend email sent cleanly
    assert.equal(resendCalls.length, 1);
    assert.equal(resendCalls[0].idempotencyKey, 'craftline-invite-inv_existing_1-attempt-1');
    assert.equal(resendCalls[0].body.from, 'Craftline Invitations <invitations@craftline.site>');
    assert.deepEqual(resendCalls[0].body.to, ['existing@craftline.site']);
    assert.equal(invitationFields.emailStatus, 'sent');
    assert.equal(invitationFields.emailMessageId, 're_email_999');
  });

  it('creates in-app notification even when Resend fails, then recovers on retry without leaking user existence', async () => {
    clearWorkerCachesForTests();
    const { keyPair, publicJwk, pem } = await generateRsaFixture();
    const nowMs = Date.parse('2026-11-25T13:00:00.000Z');
    const nowSec = Math.floor(nowMs / 1000);

    const callerToken = await signJwt(
      keyPair.privateKey,
      { alg: 'RS256', kid: 'test-firebase-kid-1' },
      {
        aud: 'craftline-65861',
        iss: 'https://securetoken.google.com/craftline-65861',
        sub: 'admin_uid_1',
        email: 'admin@craftline.site',
        email_verified: true,
        iat: nowSec - 5,
        auth_time: nowSec - 5,
        exp: nowSec + 3600,
      }
    );

    let resendShouldFail = true;
    let notificationDocExists = false;
    let currentUpdateTime = '2026-11-25T12:59:00.000000Z';
    const invitationFields: Record<string, unknown> = {
      email: 'existing@craftline.site',
      workspaceId: 'ws_2',
      organizationId: 'org_2',
      workspaceName: 'Sales Hub',
      organizationName: 'Sales Org',
      role: 'viewer',
      invitedBy: 'admin_uid_1',
      invitedByName: 'Admin',
      status: 'pending',
      emailStatus: 'pending_delivery',
      emailDeliveryAttemptCount: 0,
      createdAt: new Date(nowMs - 60_000),
      expiresAt: new Date(nowMs + 86_400_000),
    };

    const mockFetch: typeof fetch = async (input, init) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url.startsWith('https://www.googleapis.com/service_accounts/v1/jwk/')) {
        return new Response(JSON.stringify({ keys: [publicJwk] }), { status: 200 });
      }
      if (url === 'https://oauth2.googleapis.com/token') {
        return new Response(
          JSON.stringify({ access_token: 'gcp_tok', expires_in: 3600 }),
          { status: 200 }
        );
      }
      if (url.endsWith('/documents/invitations/inv_retry_1')) {
        return new Response(
          JSON.stringify({
            name: 'projects/craftline-65861/databases/(default)/documents/invitations/inv_retry_1',
            updateTime: currentUpdateTime,
            fields: Object.fromEntries(
              Object.entries(invitationFields).map(([k, v]) => [k, encodeFirestoreValue(v)])
            ),
          }),
          { status: 200 }
        );
      }
      if (url.endsWith('/documents/workspaceMembers/ws_2_admin_uid_1')) {
        return new Response(
          JSON.stringify({
            name: 'projects/craftline-65861/databases/(default)/documents/workspaceMembers/ws_2_admin_uid_1',
            updateTime: '2026-11-25T10:00:00.000000Z',
            fields: {
              userId: encodeFirestoreValue('admin_uid_1'),
              workspaceId: encodeFirestoreValue('ws_2'),
              role: encodeFirestoreValue('admin'),
            },
          }),
          { status: 200 }
        );
      }
      if (url.endsWith('/accounts:lookup')) {
        return new Response(
          JSON.stringify({ users: [{ localId: 'existing_uid_99' }] }),
          { status: 200 }
        );
      }
      if (url.includes('/documents/notifications?documentId=')) {
        if (notificationDocExists) {
          return new Response(JSON.stringify({ error: 'ALREADY_EXISTS' }), { status: 409 });
        }
        notificationDocExists = true;
        return new Response(JSON.stringify({ name: 'notifications/created' }), { status: 200 });
      }
      if (url.includes('/documents/invitations/inv_retry_1?')) {
        const parsed = new URL(url);
        if (parsed.searchParams.get('currentDocument.updateTime') !== currentUpdateTime) {
          return new Response('conflict', { status: 409 });
        }
        const parsedBody = JSON.parse(String(init?.body ?? '{}')) as { fields: Record<string, never> };
        const decoded = decodeFirestoreDocument({ name: 'invitations/inv_retry_1', fields: parsedBody.fields });
        Object.assign(invitationFields, decoded.data);
        currentUpdateTime = `t_${Math.random()}`;
        return new Response(
          JSON.stringify({
            name: 'invitations/inv_retry_1',
            updateTime: currentUpdateTime,
            fields: parsedBody.fields,
          }),
          { status: 200 }
        );
      }
      if (url === 'https://api.resend.com/emails') {
        if (resendShouldFail) {
          return new Response('Rate limited by upstream', { status: 500 });
        }
        return new Response(JSON.stringify({ id: 're_retry_success_1' }), { status: 200 });
      }
      throw new Error(`Unexpected URL: ${url}`);
    };

    // Attempt 1: Resend fails, notification STILL exists!
    const res1 = await handleSendInvitationRequest(
      new Request('https://worker.example/send-invitation', {
        method: 'POST',
        headers: { Authorization: `Bearer ${callerToken}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ invitationId: 'inv_retry_1' }),
      }),
      makeEnv(pem),
      { fetchFn: mockFetch, nowFn: () => nowMs, randomUuidFn: () => 'u1' }
    );
    assert.equal(res1.status, 502);
    assert.equal(notificationDocExists, true);
    assert.equal(invitationFields.emailStatus, 'failed');
    assert.equal(invitationFields.emailDeliveryAttemptCount, 1);

    // Attempt 2: Resend succeeds cleanly, existing notification is 409 idempotent no-op
    resendShouldFail = false;
    const res2 = await handleSendInvitationRequest(
      new Request('https://worker.example/send-invitation', {
        method: 'POST',
        headers: { Authorization: `Bearer ${callerToken}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ invitationId: 'inv_retry_1' }),
      }),
      makeEnv(pem),
      { fetchFn: mockFetch, nowFn: () => nowMs + 5000, randomUuidFn: () => 'u2' }
    );
    assert.equal(res2.status, 200);
    assert.equal(invitationFields.emailStatus, 'sent');
    assert.equal(invitationFields.emailDeliveryAttemptCount, 2);
    assert.equal(invitationFields.emailMessageId, 're_retry_success_1');
  });

  it('guards active sending locks (<120s), reclaims stale locks (>=120s), and blocks unauthorized callers', async () => {
    clearWorkerCachesForTests();
    const { keyPair, publicJwk, pem } = await generateRsaFixture();
    const nowMs = Date.parse('2026-11-25T14:00:00.000Z');
    const nowSec = Math.floor(nowMs / 1000);

    const ownerToken = await signJwt(
      keyPair.privateKey,
      { alg: 'RS256', kid: 'test-firebase-kid-1' },
      {
        aud: 'craftline-65861',
        iss: 'https://securetoken.google.com/craftline-65861',
        sub: 'owner_1',
        email: 'owner@craftline.site',
        email_verified: true,
        iat: nowSec - 5,
        auth_time: nowSec - 5,
        exp: nowSec + 3600,
      }
    );

    const unverifiedToken = await signJwt(
      keyPair.privateKey,
      { alg: 'RS256', kid: 'test-firebase-kid-1' },
      {
        aud: 'craftline-65861',
        iss: 'https://securetoken.google.com/craftline-65861',
        sub: 'owner_1',
        email: 'owner@craftline.site',
        email_verified: false,
        iat: nowSec - 5,
        auth_time: nowSec - 5,
        exp: nowSec + 3600,
      }
    );

    let resendCount = 0;
    let currentUpdateTime = 't0';
    let callerRole = 'member';
    const invitationFields: Record<string, unknown> = {
      email: 'newuser@craftline.site',
      workspaceId: 'ws_lock',
      organizationId: 'org_lock',
      workspaceName: 'Ops',
      organizationName: 'Ops Org',
      role: 'member',
      invitedBy: 'owner_1',
      invitedByName: 'Owner',
      status: 'pending',
      emailStatus: 'sending',
      emailDeliveryAttemptCount: 1,
      emailSendingStartedAt: new Date(nowMs - 30_000),
      createdAt: new Date(nowMs - 60_000),
      expiresAt: new Date(nowMs + 86_400_000),
    };

    const mockFetch: typeof fetch = async (input, init) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url.startsWith('https://www.googleapis.com/service_accounts/v1/jwk/')) {
        return new Response(JSON.stringify({ keys: [publicJwk] }), { status: 200 });
      }
      if (url === 'https://oauth2.googleapis.com/token') {
        return new Response(
          JSON.stringify({ access_token: 'gcp_tok', expires_in: 3600 }),
          { status: 200 }
        );
      }
      if (url.endsWith('/documents/invitations/inv_lock_1')) {
        return new Response(
          JSON.stringify({
            name: 'invitations/inv_lock_1',
            updateTime: currentUpdateTime,
            fields: Object.fromEntries(
              Object.entries(invitationFields).map(([k, v]) => [k, encodeFirestoreValue(v)])
            ),
          }),
          { status: 200 }
        );
      }
      if (url.endsWith('/documents/workspaceMembers/ws_lock_owner_1')) {
        return new Response(
          JSON.stringify({
            name: 'workspaceMembers/ws_lock_owner_1',
            fields: {
              userId: encodeFirestoreValue('owner_1'),
              workspaceId: encodeFirestoreValue('ws_lock'),
              role: encodeFirestoreValue(callerRole),
            },
          }),
          { status: 200 }
        );
      }
      if (url.endsWith('/accounts:lookup')) {
        return new Response(JSON.stringify({ users: [] }), { status: 200 });
      }
      if (url.includes('/documents/invitations/inv_lock_1?')) {
        const parsedBody = JSON.parse(String(init?.body ?? '{}')) as { fields: Record<string, never> };
        const decoded = decodeFirestoreDocument({ name: 'invitations/inv_lock_1', fields: parsedBody.fields });
        Object.assign(invitationFields, decoded.data);
        currentUpdateTime = `t_${Math.random()}`;
        return new Response(
          JSON.stringify({ name: 'invitations/inv_lock_1', updateTime: currentUpdateTime, fields: parsedBody.fields }),
          { status: 200 }
        );
      }
      if (url === 'https://api.resend.com/emails') {
        resendCount += 1;
        return new Response(JSON.stringify({ id: 're_stale_recovered' }), { status: 200 });
      }
      throw new Error(`Unexpected URL: ${url}`);
    };

    // 1. Unverified email rejected with 403
    const unverifiedRes = await handleSendInvitationRequest(
      new Request('https://worker.example/send-invitation', {
        method: 'POST',
        headers: { Authorization: `Bearer ${unverifiedToken}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ invitationId: 'inv_lock_1' }),
      }),
      makeEnv(pem),
      { fetchFn: mockFetch, nowFn: () => nowMs }
    );
    assert.equal(unverifiedRes.status, 403);

    // 2. Member role cannot dispatch invitations (403)
    const memberRes = await handleSendInvitationRequest(
      new Request('https://worker.example/send-invitation', {
        method: 'POST',
        headers: { Authorization: `Bearer ${ownerToken}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ invitationId: 'inv_lock_1' }),
      }),
      makeEnv(pem),
      { fetchFn: mockFetch, nowFn: () => nowMs }
    );
    assert.equal(memberRes.status, 403);

    // 3. Owner hits active lock (30s old) -> 202 inProgress, no Resend call
    callerRole = 'owner';
    const activeLockRes = await handleSendInvitationRequest(
      new Request('https://worker.example/send-invitation', {
        method: 'POST',
        headers: { Authorization: `Bearer ${ownerToken}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ invitationId: 'inv_lock_1' }),
      }),
      makeEnv(pem),
      { fetchFn: mockFetch, nowFn: () => nowMs }
    );
    assert.equal(activeLockRes.status, 202);
    assert.equal(resendCount, 0);

    // 4. Stale lock (121s old) -> reclaims lock and sends once
    const staleLockRes = await handleSendInvitationRequest(
      new Request('https://worker.example/send-invitation', {
        method: 'POST',
        headers: { Authorization: `Bearer ${ownerToken}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ invitationId: 'inv_lock_1' }),
      }),
      makeEnv(pem),
      { fetchFn: mockFetch, nowFn: () => nowMs + 91_000, randomUuidFn: () => 'u_stale' }
    );
    assert.equal(staleLockRes.status, 200);
    assert.equal(resendCount, 1);
    assert.equal(invitationFields.emailDeliveryAttemptCount, 2);
    assert.equal(invitationFields.emailStatus, 'sent');
  });
});
