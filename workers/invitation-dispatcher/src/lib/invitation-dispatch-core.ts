export type Role = 'owner' | 'admin' | 'manager' | 'member' | 'viewer';

export type InvitationEmailStatus =
  | 'pending_delivery'
  | 'sending'
  | 'sent'
  | 'failed';

export interface WorkerEnv {
  FIREBASE_PROJECT_ID: string;
  APP_BASE_URL?: string;
  ALLOWED_ORIGINS?: string;
  RESEND_FROM_EMAIL?: string;
  STALE_LOCK_MS?: string | number;
  FIREBASE_SERVICE_ACCOUNT_EMAIL: string;
  FIREBASE_SERVICE_ACCOUNT_PRIVATE_KEY: string;
  RESEND_API_KEY: string;
}

export interface DecodedFirebaseUser {
  uid: string;
  email: string | null;
  emailVerified: boolean;
}

export interface FirestoreDocumentResult<T extends Record<string, unknown> = Record<string, unknown>> {
  id: string;
  updateTime: string;
  data: T;
}

export interface EmailDispatchEligibility {
  action: 'acquire_lock' | 'skip_already_sent' | 'skip_in_progress';
  emailStatus: InvitationEmailStatus;
  reclaimedStaleLock?: boolean;
}

export interface DispatchDependencies {
  fetchFn?: typeof fetch;
  nowFn?: () => number;
  randomUuidFn?: () => string;
}

export const DEFAULT_STALE_LOCK_MS = 120_000;

const ROLE_HIERARCHY: Record<Role, number> = {
  owner: 5,
  admin: 4,
  manager: 3,
  member: 2,
  viewer: 1,
};

const FIREBASE_JWK_URL =
  'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com';
const OAUTH_TOKEN_URL = 'https://oauth2.googleapis.com/token';
const RESEND_EMAILS_URL = 'https://api.resend.com/emails';

interface JwkCacheEntry {
  keysByKid: Map<string, JsonWebKey>;
  expiresAtMs: number;
}

interface AccessTokenCacheEntry {
  token: string;
  expiresAtMs: number;
}

let cachedJwks: JwkCacheEntry | null = null;
const cachedAccessTokens = new Map<string, AccessTokenCacheEntry>();

export function clearWorkerCachesForTests(): void {
  cachedJwks = null;
  cachedAccessTokens.clear();
}

export function normalizeInviteEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function sanitizeInvitationId(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 128 || !/^[A-Za-z0-9_-]+$/.test(trimmed)) {
    return null;
  }
  return trimmed;
}

export function isRole(value: unknown): value is Role {
  return (
    value === 'owner' ||
    value === 'admin' ||
    value === 'manager' ||
    value === 'member' ||
    value === 'viewer'
  );
}

export function canActorInviteRole(
  actorRole: unknown,
  targetRole: unknown
): boolean {
  if (!isRole(actorRole) || !isRole(targetRole)) return false;
  if (targetRole === 'owner') return false;
  if (actorRole !== 'owner' && actorRole !== 'admin' && actorRole !== 'manager') {
    return false;
  }
  return ROLE_HIERARCHY[actorRole] > ROLE_HIERARCHY[targetRole];
}

export function parseStaleLockMs(raw: unknown): number {
  if (typeof raw === 'number' && Number.isFinite(raw) && raw >= 5_000) {
    return raw;
  }
  if (typeof raw === 'string') {
    const parsed = Number(raw);
    if (Number.isFinite(parsed) && parsed >= 5_000) {
      return parsed;
    }
  }
  return DEFAULT_STALE_LOCK_MS;
}

export function resolveAllowedOrigin(
  requestOrigin: string | null,
  allowedOriginsCsv?: string
): string | null {
  if (!requestOrigin) return null;
  const normalizedRequestOrigin = requestOrigin.trim().replace(/\/+$/, '');
  const allowedList = (
    allowedOriginsCsv ||
    'https://craftline.site,https://craftline-64762.web.app,https://craftline-64762.firebaseapp.com'
  )
    .split(',')
    .map((entry) => entry.trim().replace(/\/+$/, ''))
    .filter(Boolean);

  return allowedList.includes(normalizedRequestOrigin)
    ? normalizedRequestOrigin
    : null;
}

export function buildCorsHeaders(
  requestOrigin: string | null,
  allowedOriginsCsv?: string
): Headers {
  const headers = new Headers({
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    Vary: 'Origin',
  });
  const matched = resolveAllowedOrigin(requestOrigin, allowedOriginsCsv);
  if (matched) {
    headers.set('Access-Control-Allow-Origin', matched);
    headers.set('Access-Control-Allow-Methods', 'POST, OPTIONS');
    headers.set('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    headers.set('Access-Control-Max-Age', '86400');
  }
  return headers;
}

export function jsonResponse(
  status: number,
  body: Record<string, unknown>,
  corsHeaders: Headers
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: corsHeaders,
  });
}

export function base64UrlDecode(input: string): Uint8Array {
  const padded = input.replace(/-/g, '+').replace(/_/g, '/');
  const padLength = (4 - (padded.length % 4)) % 4;
  const base64 = padded + '='.repeat(padLength);
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export function base64UrlEncode(input: Uint8Array | string): string {
  const bytes =
    typeof input === 'string' ? new TextEncoder().encode(input) : input;
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary)
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
}

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return copy.buffer;
}

function decodeJwtSegmentJson<T>(segment: string): T {
  const decoded = new TextDecoder().decode(base64UrlDecode(segment));
  return JSON.parse(decoded) as T;
}

function parseMaxAgeSeconds(cacheControl: string | null): number {
  if (!cacheControl) return 300;
  const match = cacheControl.match(/max-age=(\d+)/i);
  if (!match) return 300;
  const sec = Number(match[1]);
  return Number.isFinite(sec) && sec > 0 ? Math.min(sec, 3600) : 300;
}

async function getFirebasePublicJwk(
  kid: string,
  fetchFn: typeof fetch,
  nowMs: number
): Promise<JsonWebKey | null> {
  if (cachedJwks && cachedJwks.expiresAtMs > nowMs) {
    const hit = cachedJwks.keysByKid.get(kid);
    if (hit) return hit;
  }

  const res = await fetchFn(FIREBASE_JWK_URL);
  if (!res.ok) {
    throw new Error(`Unable to fetch Firebase verification keys (${res.status}).`);
  }
  const payload = (await res.json()) as { keys?: Array<JsonWebKey & { kid?: string }> };
  const keysByKid = new Map<string, JsonWebKey>();
  for (const key of payload.keys ?? []) {
    if (key.kid) {
      keysByKid.set(key.kid, key);
    }
  }
  const maxAgeSec = parseMaxAgeSeconds(res.headers.get('cache-control'));
  cachedJwks = {
    keysByKid,
    expiresAtMs: nowMs + maxAgeSec * 1000,
  };
  return keysByKid.get(kid) ?? null;
}

export async function verifyFirebaseIdToken(
  token: string,
  projectId: string,
  fetchFn: typeof fetch = fetch,
  nowMs: number = Date.now()
): Promise<DecodedFirebaseUser> {
  const parts = token.split('.');
  if (parts.length !== 3) {
    throw new Error('Malformed authentication token.');
  }
  const [headerB64, payloadB64, signatureB64] = parts;
  const header = decodeJwtSegmentJson<{ alg?: string; kid?: string }>(headerB64);
  if (header.alg !== 'RS256' || typeof header.kid !== 'string' || !header.kid) {
    throw new Error('Unsupported authentication token header.');
  }

  const payload = decodeJwtSegmentJson<{
    aud?: string;
    iss?: string;
    sub?: string;
    exp?: number;
    iat?: number;
    auth_time?: number;
    email?: string;
    email_verified?: boolean;
  }>(payloadB64);

  const nowSec = Math.floor(nowMs / 1000);
  const expectedIssuer = `https://securetoken.google.com/${projectId}`;

  if (payload.aud !== projectId || payload.iss !== expectedIssuer) {
    throw new Error('Authentication token does not match this project.');
  }
  if (typeof payload.sub !== 'string' || !payload.sub || payload.sub.length > 128) {
    throw new Error('Authentication token missing subject.');
  }
  if (typeof payload.exp !== 'number' || payload.exp <= nowSec) {
    throw new Error('Authentication token has expired.');
  }
  if (typeof payload.iat !== 'number' || payload.iat > nowSec + 300) {
    throw new Error('Authentication token issue time is invalid.');
  }
  if (typeof payload.auth_time === 'number' && payload.auth_time > nowSec + 300) {
    throw new Error('Authentication token auth_time is invalid.');
  }

  const jwk = await getFirebasePublicJwk(header.kid, fetchFn, nowMs);
  if (!jwk) {
    throw new Error('Unknown authentication signing key.');
  }

  const publicKey = await crypto.subtle.importKey(
    'jwk',
    jwk,
    { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
    false,
    ['verify']
  );

  const signingInput = new TextEncoder().encode(`${headerB64}.${payloadB64}`);
  const signatureBytes = base64UrlDecode(signatureB64);

  const verified = await crypto.subtle.verify(
    'RSASSA-PKCS1-v1_5',
    publicKey,
    toArrayBuffer(signatureBytes),
    toArrayBuffer(signingInput)
  );
  if (!verified) {
    throw new Error('Authentication token signature verification failed.');
  }

  return {
    uid: payload.sub,
    email: typeof payload.email === 'string' ? normalizeInviteEmail(payload.email) : null,
    emailVerified: payload.email_verified === true,
  };
}

export async function importPkcs8PrivateKey(pem: string): Promise<CryptoKey> {
  const normalizedPem = pem
    .replace(/\\n/g, '\n')
    .replace(/-----BEGIN PRIVATE KEY-----/g, '')
    .replace(/-----END PRIVATE KEY-----/g, '')
    .replace(/\s+/g, '');

  const binary = atob(normalizedPem);
  const der = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    der[i] = binary.charCodeAt(i);
  }

  return crypto.subtle.importKey(
    'pkcs8',
    toArrayBuffer(der),
    { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
    false,
    ['sign']
  );
}

export async function createServiceAccountAccessToken(
  env: Pick<
    WorkerEnv,
    'FIREBASE_PROJECT_ID' | 'FIREBASE_SERVICE_ACCOUNT_EMAIL' | 'FIREBASE_SERVICE_ACCOUNT_PRIVATE_KEY'
  >,
  fetchFn: typeof fetch = fetch,
  nowMs: number = Date.now()
): Promise<string> {
  const cacheKey = `${env.FIREBASE_PROJECT_ID}:${env.FIREBASE_SERVICE_ACCOUNT_EMAIL}`;
  const cached = cachedAccessTokens.get(cacheKey);
  if (cached && cached.expiresAtMs - 60_000 > nowMs) {
    return cached.token;
  }

  const nowSec = Math.floor(nowMs / 1000);
  const header = base64UrlEncode(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const claims = base64UrlEncode(
    JSON.stringify({
      iss: env.FIREBASE_SERVICE_ACCOUNT_EMAIL,
      sub: env.FIREBASE_SERVICE_ACCOUNT_EMAIL,
      aud: OAUTH_TOKEN_URL,
      scope:
        'https://www.googleapis.com/auth/datastore https://www.googleapis.com/auth/identitytoolkit',
      iat: nowSec,
      exp: nowSec + 3600,
    })
  );

  const signingInput = new TextEncoder().encode(`${header}.${claims}`);
  const privateKey = await importPkcs8PrivateKey(
    env.FIREBASE_SERVICE_ACCOUNT_PRIVATE_KEY
  );
  const signature = await crypto.subtle.sign(
    'RSASSA-PKCS1-v1_5',
    privateKey,
    toArrayBuffer(signingInput)
  );
  const assertion = `${header}.${claims}.${base64UrlEncode(new Uint8Array(signature))}`;

  const tokenRes = await fetchFn(OAUTH_TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion,
    }).toString(),
  });

  if (!tokenRes.ok) {
    throw new Error(`Unable to obtain service access token (${tokenRes.status}).`);
  }

  const tokenData = (await tokenRes.json()) as {
    access_token?: string;
    expires_in?: number;
  };
  if (!tokenData.access_token) {
    throw new Error('OAuth token response missing access_token.');
  }

  const expiresInSec =
    typeof tokenData.expires_in === 'number' && tokenData.expires_in > 60
      ? tokenData.expires_in
      : 3600;
  cachedAccessTokens.set(cacheKey, {
    token: tokenData.access_token,
    expiresAtMs: nowMs + expiresInSec * 1000,
  });

  return tokenData.access_token;
}

export type FirestoreFieldValue =
  | { nullValue: null }
  | { booleanValue: boolean }
  | { integerValue: string }
  | { doubleValue: number }
  | { timestampValue: string }
  | { stringValue: string }
  | { arrayValue: { values?: FirestoreFieldValue[] } }
  | { mapValue: { fields?: Record<string, FirestoreFieldValue> } };

export function decodeFirestoreValue(value: FirestoreFieldValue): unknown {
  if ('nullValue' in value) return null;
  if ('booleanValue' in value) return value.booleanValue;
  if ('integerValue' in value) return Number(value.integerValue);
  if ('doubleValue' in value) return value.doubleValue;
  if ('timestampValue' in value) return new Date(value.timestampValue);
  if ('stringValue' in value) return value.stringValue;
  if ('arrayValue' in value) {
    return (value.arrayValue.values ?? []).map(decodeFirestoreValue);
  }
  if ('mapValue' in value) {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value.mapValue.fields ?? {})) {
      out[k] = decodeFirestoreValue(v);
    }
    return out;
  }
  return undefined;
}

export function encodeFirestoreValue(val: unknown): FirestoreFieldValue {
  if (val === null || val === undefined) {
    return { nullValue: null };
  }
  if (typeof val === 'boolean') {
    return { booleanValue: val };
  }
  if (typeof val === 'number') {
    if (Number.isInteger(val)) {
      return { integerValue: String(val) };
    }
    return { doubleValue: val };
  }
  if (val instanceof Date) {
    return { timestampValue: val.toISOString() };
  }
  if (typeof val === 'string') {
    return { stringValue: val };
  }
  if (Array.isArray(val)) {
    return { arrayValue: { values: val.map(encodeFirestoreValue) } };
  }
  if (typeof val === 'object') {
    const fields: Record<string, FirestoreFieldValue> = {};
    for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
      if (v !== undefined) {
        fields[k] = encodeFirestoreValue(v);
      }
    }
    return { mapValue: { fields } };
  }
  return { stringValue: String(val) };
}

export function decodeFirestoreDocument<T extends Record<string, unknown>>(rawDoc: {
  name: string;
  updateTime?: string;
  fields?: Record<string, FirestoreFieldValue>;
}): FirestoreDocumentResult<T> {
  const id = rawDoc.name.split('/').pop() ?? '';
  const data: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(rawDoc.fields ?? {})) {
    data[k] = decodeFirestoreValue(v);
  }
  return {
    id,
    updateTime: rawDoc.updateTime ?? '',
    data: data as T,
  };
}

function firestoreDocBaseUrl(
  projectId: string,
  collectionPath: string,
  docId?: string
): string {
  const base = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(projectId)}/databases/(default)/documents/${collectionPath}`;
  return docId ? `${base}/${encodeURIComponent(docId)}` : base;
}

export async function firestoreGetDocument<T extends Record<string, unknown>>(
  projectId: string,
  accessToken: string,
  collectionPath: string,
  docId: string,
  fetchFn: typeof fetch = fetch
): Promise<FirestoreDocumentResult<T> | null> {
  const res = await fetchFn(firestoreDocBaseUrl(projectId, collectionPath, docId), {
    method: 'GET',
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (res.status === 404) return null;
  if (!res.ok) {
    throw new Error(`Firestore read failed (${res.status}).`);
  }
  const docJson = (await res.json()) as {
    name: string;
    updateTime?: string;
    fields?: Record<string, FirestoreFieldValue>;
  };
  return decodeFirestoreDocument<T>(docJson);
}

export async function firestorePatchDocument(
  projectId: string,
  accessToken: string,
  collectionPath: string,
  docId: string,
  fieldsData: Record<string, unknown>,
  options: { updateTime?: string },
  fetchFn: typeof fetch = fetch
): Promise<{ ok: true; document: FirestoreDocumentResult } | { ok: false; conflict: boolean; status: number }> {
  const params = new URLSearchParams();
  const fields: Record<string, FirestoreFieldValue> = {};
  for (const [key, value] of Object.entries(fieldsData)) {
    if (value !== undefined) {
      params.append('updateMask.fieldPaths', key);
      fields[key] = encodeFirestoreValue(value);
    }
  }
  if (options.updateTime) {
    params.set('currentDocument.updateTime', options.updateTime);
  }

  const url = `${firestoreDocBaseUrl(projectId, collectionPath, docId)}?${params.toString()}`;
  const res = await fetchFn(url, {
    method: 'PATCH',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ fields }),
  });

  if (res.status === 409 || res.status === 400) {
    return { ok: false, conflict: true, status: res.status };
  }
  if (!res.ok) {
    return { ok: false, conflict: false, status: res.status };
  }

  const updated = (await res.json()) as {
    name: string;
    updateTime?: string;
    fields?: Record<string, FirestoreFieldValue>;
  };
  return { ok: true, document: decodeFirestoreDocument(updated) };
}

export async function firestoreCreateDocumentIfAbsent(
  projectId: string,
  accessToken: string,
  collectionPath: string,
  docId: string,
  fieldsData: Record<string, unknown>,
  fetchFn: typeof fetch = fetch
): Promise<'created' | 'already_exists'> {
  const url = `${firestoreDocBaseUrl(projectId, collectionPath)}?documentId=${encodeURIComponent(docId)}`;
  const fields: Record<string, FirestoreFieldValue> = {};
  for (const [key, value] of Object.entries(fieldsData)) {
    if (value !== undefined) {
      fields[key] = encodeFirestoreValue(value);
    }
  }

  const res = await fetchFn(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ fields }),
  });

  if (res.status === 409) {
    return 'already_exists';
  }
  if (!res.ok) {
    throw new Error(`Firestore create failed (${res.status}).`);
  }
  return 'created';
}

export async function lookupFirebaseUserByEmail(
  projectId: string,
  accessToken: string,
  email: string,
  fetchFn: typeof fetch = fetch
): Promise<{ uid: string } | null> {
  const url = `https://identitytoolkit.googleapis.com/v1/projects/${encodeURIComponent(projectId)}/accounts:lookup`;
  const res = await fetchFn(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ email: [normalizeInviteEmail(email)] }),
  });

  if (!res.ok) {
    throw new Error(`Identity lookup failed (${res.status}).`);
  }
  const payload = (await res.json()) as {
    users?: Array<{ localId?: string; email?: string; disabled?: boolean }>;
  };
  const match = payload.users?.find(
    (user) => Boolean(user.localId) && user.disabled !== true
  );
  return match?.localId ? { uid: match.localId } : null;
}

export function evaluateEmailDispatchEligibility(
  invitation: {
    emailStatus?: unknown;
    emailMessageId?: unknown;
    emailSendingStartedAt?: unknown;
    emailLastAttemptAt?: unknown;
  },
  nowMs: number,
  staleLockMs: number = DEFAULT_STALE_LOCK_MS
): EmailDispatchEligibility {
  const status = invitation.emailStatus;
  if (status === 'sent' && typeof invitation.emailMessageId === 'string' && invitation.emailMessageId) {
    return { action: 'skip_already_sent', emailStatus: 'sent' };
  }

  if (status === 'sending') {
    const startedRaw =
      invitation.emailSendingStartedAt instanceof Date
        ? invitation.emailSendingStartedAt
        : invitation.emailLastAttemptAt instanceof Date
          ? invitation.emailLastAttemptAt
          : null;
    if (startedRaw && nowMs - startedRaw.getTime() < staleLockMs) {
      return { action: 'skip_in_progress', emailStatus: 'sending' };
    }
    return {
      action: 'acquire_lock',
      emailStatus: 'sending',
      reclaimedStaleLock: true,
    };
  }

  return {
    action: 'acquire_lock',
    emailStatus: status === 'failed' ? 'failed' : 'pending_delivery',
  };
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function buildInvitationEmailContent(params: {
  workspaceName: string;
  organizationName: string;
  invitedByName: string;
  role: string;
  expiresAt: Date;
  acceptUrl: string;
}): { subject: string; html: string; text: string } {
  const workspace = escapeHtml(params.workspaceName);
  const organization = escapeHtml(params.organizationName);
  const inviter = escapeHtml(params.invitedByName);
  const role = escapeHtml(params.role);
  const acceptHref = escapeHtml(params.acceptUrl);
  const expiresLabel = params.expiresAt.toISOString().slice(0, 10);

  const subject = `You're invited to join ${params.workspaceName} on Craftline`;

  const text = [
    `You've been invited to join ${params.workspaceName} (${params.organizationName}) on Craftline.`,
    ``,
    `Invited by: ${params.invitedByName}`,
    `Assigned role: ${params.role}`,
    `Expires: ${expiresLabel} (UTC)`,
    ``,
    `Open your invitation:`,
    params.acceptUrl,
    ``,
    `To accept access, sign in or create an account using the invited email address and verify your email.`,
  ].join('\n');

  const html = [
    '<!DOCTYPE html>',
    '<html lang="en"><body style="font-family:-apple-system,BlinkMacSystemFont,Segoe UI,Roboto,sans-serif;background:#f6f7fb;color:#141721;margin:0;padding:32px 16px;">',
    '<div style="max-width:560px;margin:0 auto;background:#ffffff;border:1px solid #e4e7ef;border-radius:12px;padding:32px;">',
    '<p style="margin:0 0 8px;font-size:12px;font-weight:600;letter-spacing:0.06em;text-transform:uppercase;color:#3d5afe;">Craftline Workspace Invitation</p>',
    `<h1 style="margin:0 0 16px;font-size:22px;line-height:1.3;color:#141721;">Join ${workspace}</h1>`,
    `<p style="margin:0 0 16px;font-size:15px;line-height:1.6;color:#3b4254;"><strong>${inviter}</strong> invited you to collaborate in <strong>${workspace}</strong> (${organization}) with the role of <strong style="text-transform:capitalize;">${role}</strong>.</p>`,
    `<p style="margin:0 0 24px;"><a href="${acceptHref}" style="display:inline-block;background:#3d5afe;color:#ffffff;text-decoration:none;font-weight:600;font-size:14px;padding:12px 20px;border-radius:8px;">Open invitation</a></p>`,
    `<p style="margin:0 0 12px;font-size:13px;line-height:1.5;color:#5c6478;">Sign in or create a Craftline account using the email address that received this message, then verify your email to accept.</p>`,
    `<p style="margin:0;font-size:12px;color:#788196;">This invitation expires on ${expiresLabel} (UTC). If you weren&apos;t expecting this invite, you can safely ignore this email.</p>`,
    '</div></body></html>',
  ].join('');

  return { subject, html, text };
}

function sanitizeResendError(status: number, bodyText: string): string {
  const cleaned = bodyText.replace(/\s+/g, ' ').trim().slice(0, 220);
  if (!cleaned) return `Email provider returned HTTP ${status}.`;
  return `Email provider rejected request (${status}): ${cleaned}`;
}

export async function handleSendInvitationRequest(
  request: Request,
  env: WorkerEnv,
  deps: DispatchDependencies = {}
): Promise<Response> {
  const fetchFn = deps.fetchFn ?? fetch;
  const nowFn = deps.nowFn ?? Date.now;
  const randomUuidFn = deps.randomUuidFn ?? (() => crypto.randomUUID());

  const origin = request.headers.get('origin');
  const corsHeaders = buildCorsHeaders(origin, env.ALLOWED_ORIGINS);

  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: corsHeaders });
  }

  if (request.method !== 'POST') {
    return jsonResponse(
      405,
      { ok: false, error: 'Method not allowed.' },
      corsHeaders
    );
  }

  if (
    !env.FIREBASE_PROJECT_ID ||
    !env.FIREBASE_SERVICE_ACCOUNT_EMAIL ||
    !env.FIREBASE_SERVICE_ACCOUNT_PRIVATE_KEY
  ) {
    return jsonResponse(
      500,
      { ok: false, error: 'Invitation dispatcher is missing Firebase credentials.' },
      corsHeaders
    );
  }

  const authHeader = request.headers.get('authorization') ?? '';
  const bearerMatch = authHeader.match(/^Bearer\s+(.+)$/i);
  if (!bearerMatch?.[1]) {
    return jsonResponse(
      401,
      { ok: false, error: 'Authentication token is required.' },
      corsHeaders
    );
  }

  let body: { invitationId?: unknown } | null = null;
  try {
    body = (await request.json()) as { invitationId?: unknown };
  } catch {
    return jsonResponse(
      400,
      { ok: false, error: 'Request body must be valid JSON.' },
      corsHeaders
    );
  }

  const invitationId = sanitizeInvitationId(body?.invitationId);
  if (!invitationId) {
    return jsonResponse(
      400,
      { ok: false, error: 'Invalid invitation identifier.' },
      corsHeaders
    );
  }

  const nowMs = nowFn();

  let caller: DecodedFirebaseUser;
  try {
    caller = await verifyFirebaseIdToken(
      bearerMatch[1].trim(),
      env.FIREBASE_PROJECT_ID,
      fetchFn,
      nowMs
    );
  } catch {
    return jsonResponse(
      401,
      { ok: false, error: 'Invalid or expired authentication token.' },
      corsHeaders
    );
  }

  if (!caller.emailVerified) {
    return jsonResponse(
      403,
      { ok: false, error: 'Verified email address required to dispatch invitations.' },
      corsHeaders
    );
  }

  let accessToken: string;
  try {
    accessToken = await createServiceAccountAccessToken(env, fetchFn, nowMs);
  } catch {
    return jsonResponse(
      500,
      { ok: false, error: 'Unable to authenticate backend dispatcher service.' },
      corsHeaders
    );
  }

  const invitationDoc = await firestoreGetDocument<{
    email?: string;
    workspaceId?: string;
    organizationId?: string;
    workspaceName?: string;
    organizationName?: string;
    role?: string;
    invitedBy?: string;
    invitedByName?: string;
    status?: string;
    expiresAt?: Date;
    emailStatus?: InvitationEmailStatus;
    emailDeliveryAttemptCount?: number;
    emailMessageId?: string;
    emailSendingStartedAt?: Date;
    emailLastAttemptAt?: Date;
  }>(env.FIREBASE_PROJECT_ID, accessToken, 'invitations', invitationId, fetchFn);

  if (!invitationDoc) {
    return jsonResponse(
      404,
      { ok: false, error: 'Invitation not found.' },
      corsHeaders
    );
  }

  const inv = invitationDoc.data;
  const workspaceId = typeof inv.workspaceId === 'string' ? inv.workspaceId : '';
  const organizationId =
    typeof inv.organizationId === 'string' ? inv.organizationId : '';
  const recipientEmail =
    typeof inv.email === 'string' ? normalizeInviteEmail(inv.email) : '';
  const workspaceName =
    typeof inv.workspaceName === 'string' && inv.workspaceName
      ? inv.workspaceName
      : 'Workspace';
  const organizationName =
    typeof inv.organizationName === 'string' && inv.organizationName
      ? inv.organizationName
      : 'Organization';
  const invitedByName =
    typeof inv.invitedByName === 'string' && inv.invitedByName
      ? inv.invitedByName
      : 'Workspace administrator';
  const invitedRole = isRole(inv.role) ? inv.role : null;
  const expiresAt = inv.expiresAt instanceof Date ? inv.expiresAt : null;

  if (!workspaceId || !organizationId || !recipientEmail || !invitedRole || !expiresAt) {
    return jsonResponse(
      409,
      { ok: false, error: 'Invitation metadata is incomplete.' },
      corsHeaders
    );
  }

  if (inv.status !== 'pending') {
    return jsonResponse(
      409,
      {
        ok: false,
        emailStatus: inv.emailStatus ?? 'pending_delivery',
        error: `Invitation is ${String(inv.status)} and can no longer be dispatched.`,
      },
      corsHeaders
    );
  }

  if (expiresAt.getTime() <= nowMs) {
    return jsonResponse(
      409,
      {
        ok: false,
        emailStatus: inv.emailStatus ?? 'pending_delivery',
        error: 'Invitation has expired and can no longer be dispatched.',
      },
      corsHeaders
    );
  }

  const memberDocId = `${workspaceId}_${caller.uid}`;
  const callerMember = await firestoreGetDocument<{
    userId?: string;
    workspaceId?: string;
    role?: string;
  }>(
    env.FIREBASE_PROJECT_ID,
    accessToken,
    'workspaceMembers',
    memberDocId,
    fetchFn
  );

  if (
    !callerMember ||
    callerMember.data.userId !== caller.uid ||
    callerMember.data.workspaceId !== workspaceId ||
    !canActorInviteRole(callerMember.data.role, invitedRole)
  ) {
    return jsonResponse(
      403,
      { ok: false, error: 'Insufficient workspace permissions for this invitation.' },
      corsHeaders
    );
  }

  // Requirement 1 & 4: Create deterministic in-app notification for existing user
  // completely independently of Resend delivery, without disclosing lookup results to caller.
  try {
    const existingUser = await lookupFirebaseUserByEmail(
      env.FIREBASE_PROJECT_ID,
      accessToken,
      recipientEmail,
      fetchFn
    );
    if (existingUser) {
      const notificationId = `invite_${invitationId}_${existingUser.uid}`;
      await firestoreCreateDocumentIfAbsent(
        env.FIREBASE_PROJECT_ID,
        accessToken,
        'notifications',
        notificationId,
        {
          userId: existingUser.uid,
          workspaceId,
          organizationId,
          type: 'invitation',
          title: 'Workspace invitation',
          message: `${invitedByName} invited you to join ${workspaceName} as ${invitedRole}.`,
          isRead: false,
          actionUrl: `/notifications?invite=${encodeURIComponent(invitationId)}`,
          invitationId,
          invitedWorkspaceName: workspaceName,
          invitedOrganizationName: organizationName,
          invitedRole,
          inviterName: invitedByName,
          createdAt: new Date(nowMs),
        },
        fetchFn
      );
    }
  } catch {
    // Non-fatal: failure to mirror in-app notification never blocks email dispatch,
    // and existing users still recover invitations via /notifications & login flows.
  }

  const staleLockMs = parseStaleLockMs(env.STALE_LOCK_MS);
  const eligibility = evaluateEmailDispatchEligibility(inv, nowMs, staleLockMs);

  if (eligibility.action === 'skip_already_sent') {
    return jsonResponse(
      200,
      {
        ok: true,
        alreadySent: true,
        emailStatus: 'sent',
        message: 'Invitation notifications processed.',
      },
      corsHeaders
    );
  }

  if (eligibility.action === 'skip_in_progress') {
    return jsonResponse(
      202,
      {
        ok: false,
        inProgress: true,
        emailStatus: 'sending',
        message: 'Invitation email delivery is already in progress.',
      },
      corsHeaders
    );
  }

  if (!env.RESEND_API_KEY) {
    await firestorePatchDocument(
      env.FIREBASE_PROJECT_ID,
      accessToken,
      'invitations',
      invitationId,
      {
        emailDeliveryMode: 'worker_resend',
        emailStatus: 'failed',
        emailLastAttemptAt: new Date(nowMs),
        emailSendingStartedAt: null,
        emailError: 'Email provider credentials are not configured on dispatcher.',
      },
      { updateTime: invitationDoc.updateTime },
      fetchFn
    ).catch(() => null);

    return jsonResponse(
      503,
      {
        ok: false,
        emailStatus: 'failed',
        message:
          'Automated email credentials are not configured yet. Copy and share the invitation link manually.',
      },
      corsHeaders
    );
  }

  const nextAttemptCount =
    typeof inv.emailDeliveryAttemptCount === 'number' &&
    Number.isFinite(inv.emailDeliveryAttemptCount)
      ? inv.emailDeliveryAttemptCount + 1
      : 1;
  const attemptId = randomUuidFn();

  const lockResult = await firestorePatchDocument(
    env.FIREBASE_PROJECT_ID,
    accessToken,
    'invitations',
    invitationId,
    {
      emailDeliveryMode: 'worker_resend',
      emailStatus: 'sending',
      emailDeliveryAttemptCount: nextAttemptCount,
      emailProvider: 'resend',
      emailLastAttemptAt: new Date(nowMs),
      emailSendingStartedAt: new Date(nowMs),
      emailAttemptId: attemptId,
      emailError: null,
    },
    { updateTime: invitationDoc.updateTime },
    fetchFn
  );

  if (!lockResult.ok) {
    if (lockResult.conflict) {
      return jsonResponse(
        202,
        {
          ok: false,
          inProgress: true,
          emailStatus: 'sending',
          message: 'Another delivery attempt is already in progress.',
        },
        corsHeaders
      );
    }
    return jsonResponse(
      500,
      {
        ok: false,
        emailStatus: inv.emailStatus ?? 'pending_delivery',
        message: 'Unable to lock invitation for delivery.',
      },
      corsHeaders
    );
  }

  const appBaseUrl = (env.APP_BASE_URL || 'https://craftline.site')
    .trim()
    .replace(/\/+$/, '');
  const acceptUrl = `${appBaseUrl}/login?invite=${encodeURIComponent(invitationId)}`;
  const emailContent = buildInvitationEmailContent({
    workspaceName,
    organizationName,
    invitedByName,
    role: invitedRole,
    expiresAt,
    acceptUrl,
  });

  try {
    const resendRes = await fetchFn(RESEND_EMAILS_URL, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${env.RESEND_API_KEY}`,
        'Content-Type': 'application/json',
        'Idempotency-Key': `craftline-invite-${invitationId}-attempt-${nextAttemptCount}`,
      },
      body: JSON.stringify({
        from:
          env.RESEND_FROM_EMAIL ||
          'Craftline Invitations <invitations@craftline.site>',
        to: [recipientEmail],
        subject: emailContent.subject,
        html: emailContent.html,
        text: emailContent.text,
      }),
    });

    const finishedNowMs = nowFn();

    if (resendRes.ok) {
      const resendData = (await resendRes.json().catch(() => null)) as {
        id?: string;
      } | null;
      const messageId =
        resendData && typeof resendData.id === 'string' && resendData.id
          ? resendData.id
          : `resend_${attemptId}`;

      await firestorePatchDocument(
        env.FIREBASE_PROJECT_ID,
        accessToken,
        'invitations',
        invitationId,
        {
          emailDeliveryMode: 'worker_resend',
          emailStatus: 'sent',
          emailProvider: 'resend',
          emailMessageId: messageId,
          emailSentAt: new Date(finishedNowMs),
          emailSendingStartedAt: null,
          emailError: null,
        },
        { updateTime: lockResult.document.updateTime },
        fetchFn
      );

      return jsonResponse(
        200,
        {
          ok: true,
          emailStatus: 'sent',
          message: 'Invitation notifications processed.',
        },
        corsHeaders
      );
    }

    const errorBody = await resendRes.text().catch(() => '');
    const safeError = sanitizeResendError(resendRes.status, errorBody);

    await firestorePatchDocument(
      env.FIREBASE_PROJECT_ID,
      accessToken,
      'invitations',
      invitationId,
      {
        emailStatus: 'failed',
        emailSendingStartedAt: null,
        emailError: safeError,
      },
      { updateTime: lockResult.document.updateTime },
      fetchFn
    );

    return jsonResponse(
      502,
      {
        ok: false,
        emailStatus: 'failed',
        message:
          'Unable to deliver invitation email right now. You can retry delivery or share the invitation link.',
      },
      corsHeaders
    );
  } catch {
    await firestorePatchDocument(
      env.FIREBASE_PROJECT_ID,
      accessToken,
      'invitations',
      invitationId,
      {
        emailStatus: 'failed',
        emailSendingStartedAt: null,
        emailError: 'Network error while reaching email provider.',
      },
      { updateTime: lockResult.document.updateTime },
      fetchFn
    ).catch(() => null);

    return jsonResponse(
      502,
      {
        ok: false,
        emailStatus: 'failed',
        message:
          'Unable to deliver invitation email right now. You can retry delivery or share the invitation link.',
      },
      corsHeaders
    );
  }
}
