import {
  collection,
  doc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Timestamp,
} from 'firebase/firestore';
import { COLLECTIONS, requireFirebaseDb } from '@/lib/firebase/firestore';
import type { ApiKeyRecord, ApiLogRecord, ApiScopeId } from '@/lib/types/platform-modules';
import { generateApiKeyMaterial, isApiKeyExpired } from '@/lib/api-management/api-key-core';
import { AppError } from '@/lib/utils/errors';

function toDate(value: unknown): Date {
  if (
    value &&
    typeof value === 'object' &&
    'toDate' in value &&
    typeof (value as Timestamp).toDate === 'function'
  ) {
    return (value as Timestamp).toDate();
  }
  return value instanceof Date ? value : new Date();
}

function toNullableDate(value: unknown): Date | null {
  if (!value) return null;
  if (
    typeof value === 'object' &&
    'toDate' in value &&
    typeof (value as Timestamp).toDate === 'function'
  ) {
    return (value as Timestamp).toDate();
  }
  return value instanceof Date ? value : null;
}

function mapApiKey(id: string, data: Record<string, unknown>): ApiKeyRecord {
  const expiresAt = toNullableDate(data.expiresAt);
  const rawStatus = String(data.status ?? 'active');
  const status: ApiKeyRecord['status'] =
    rawStatus === 'revoked'
      ? 'revoked'
      : isApiKeyExpired(expiresAt)
        ? 'expired'
        : 'active';

  return {
    id,
    organizationId: String(data.organizationId ?? ''),
    workspaceId: String(data.workspaceId ?? ''),
    name: String(data.name ?? 'Unnamed Key'),
    description: String(data.description ?? ''),
    keyPrefix: String(data.keyPrefix ?? ''),
    keyHashSha256: String(data.keyHashSha256 ?? ''),
    scopes: Array.isArray(data.scopes) ? (data.scopes.map(String) as ApiScopeId[]) : [],
    status,
    rateLimitPerMinute: Number(data.rateLimitPerMinute ?? 60),
    expiresAt,
    lastUsedAt: toNullableDate(data.lastUsedAt),
    totalRequests: Number(data.totalRequests ?? 0),
    rotatedFromKeyId: typeof data.rotatedFromKeyId === 'string' ? data.rotatedFromKeyId : null,
    revokedAt: toNullableDate(data.revokedAt),
    revokedBy: typeof data.revokedBy === 'string' ? data.revokedBy : null,
    createdBy: String(data.createdBy ?? ''),
    updatedBy: String(data.updatedBy ?? ''),
    createdAt: toDate(data.createdAt),
    updatedAt: toDate(data.updatedAt),
  };
}

function mapApiLog(id: string, data: Record<string, unknown>): ApiLogRecord {
  const m = String(data.method ?? 'GET').toUpperCase();
  const method: ApiLogRecord['method'] =
    m === 'POST' || m === 'PUT' || m === 'PATCH' || m === 'DELETE' ? m : 'GET';

  return {
    id,
    organizationId: String(data.organizationId ?? ''),
    workspaceId: String(data.workspaceId ?? ''),
    apiKeyId: String(data.apiKeyId ?? ''),
    keyPrefix: String(data.keyPrefix ?? ''),
    endpoint: String(data.endpoint ?? ''),
    method,
    statusCode: Number(data.statusCode ?? 200),
    responseTimeMs: Number(data.responseTimeMs ?? 0),
    rateLimited: Boolean(data.rateLimited),
    errorCode: String(data.errorCode ?? ''),
    timestamp: toDate(data.timestamp),
  };
}

export async function getWorkspaceApiKeys(
  workspaceId: string,
  maxItems = 100
): Promise<ApiKeyRecord[]> {
  const db = requireFirebaseDb();
  const snap = await getDocs(
    query(
      collection(db, COLLECTIONS.API_KEYS),
      where('workspaceId', '==', workspaceId),
      limit(maxItems)
    )
  );
  return snap.docs
    .map((d) => mapApiKey(d.id, d.data()))
    .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
}

export async function getWorkspaceApiLogs(
  workspaceId: string,
  maxItems = 100
): Promise<ApiLogRecord[]> {
  const db = requireFirebaseDb();
  const snap = await getDocs(
    query(
      collection(db, COLLECTIONS.API_LOGS),
      where('workspaceId', '==', workspaceId),
      limit(maxItems)
    )
  );
  return snap.docs
    .map((d) => mapApiLog(d.id, d.data()))
    .sort((a, b) => b.timestamp.getTime() - a.timestamp.getTime());
}

export async function createWorkspaceApiKey(params: {
  organizationId: string;
  workspaceId: string;
  name: string;
  description: string;
  scopes: ApiScopeId[];
  rateLimitPerMinute: number;
  expiresAt: Date | null;
  actorId: string;
}): Promise<{ record: ApiKeyRecord; rawKeyOnce: string }> {
  const cleanName = params.name.trim();
  if (cleanName.length < 2 || cleanName.length > 80) {
    throw new AppError('API key name must be between 2 and 80 characters.', 'api/invalid-name', 400);
  }
  if (params.scopes.length === 0) {
    throw new AppError('Select at least one API permission scope.', 'api/empty-scopes', 400);
  }

  const { rawKeyOnce, keyPrefix, keyHashSha256 } = await generateApiKeyMaterial();
  const db = requireFirebaseDb();
  const ref = doc(collection(db, COLLECTIONS.API_KEYS));
  const rate = Math.min(Math.max(Math.round(params.rateLimitPerMinute || 60), 1), 1000);

  const payload = {
    organizationId: params.organizationId,
    workspaceId: params.workspaceId,
    name: cleanName,
    description: params.description.trim().slice(0, 300),
    keyPrefix,
    keyHashSha256,
    scopes: Array.from(new Set(params.scopes)).slice(0, 20),
    status: 'active' as const,
    rateLimitPerMinute: rate,
    expiresAt: params.expiresAt ?? null,
    lastUsedAt: null,
    totalRequests: 0,
    rotatedFromKeyId: null,
    revokedAt: null,
    revokedBy: null,
    createdBy: params.actorId,
    updatedBy: params.actorId,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  await setDoc(ref, payload);
  const now = new Date();
  return {
    rawKeyOnce,
    record: {
      id: ref.id,
      ...payload,
      createdAt: now,
      updatedAt: now,
    },
  };
}

export async function rotateWorkspaceApiKey(params: {
  existing: ApiKeyRecord;
  actorId: string;
}): Promise<{ record: ApiKeyRecord; rawKeyOnce: string }> {
  const { existing, actorId } = params;
  const { rawKeyOnce, keyPrefix, keyHashSha256 } = await generateApiKeyMaterial();
  const db = requireFirebaseDb();

  const newRef = doc(collection(db, COLLECTIONS.API_KEYS));
  const oldRef = doc(db, COLLECTIONS.API_KEYS, existing.id);
  const batch = writeBatch(db);

  const newPayload = {
    organizationId: existing.organizationId,
    workspaceId: existing.workspaceId,
    name: existing.name,
    description: existing.description,
    keyPrefix,
    keyHashSha256,
    scopes: existing.scopes,
    status: 'active' as const,
    rateLimitPerMinute: existing.rateLimitPerMinute,
    expiresAt: existing.expiresAt ?? null,
    lastUsedAt: null,
    totalRequests: 0,
    rotatedFromKeyId: existing.id,
    revokedAt: null,
    revokedBy: null,
    createdBy: actorId,
    updatedBy: actorId,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  batch.set(newRef, newPayload);
  batch.update(oldRef, {
    status: 'revoked',
    revokedAt: serverTimestamp(),
    revokedBy: actorId,
    updatedBy: actorId,
    updatedAt: serverTimestamp(),
  });
  await batch.commit();

  const now = new Date();
  return {
    rawKeyOnce,
    record: {
      id: newRef.id,
      ...newPayload,
      createdAt: now,
      updatedAt: now,
    },
  };
}

export async function revokeWorkspaceApiKey(params: {
  keyId: string;
  actorId: string;
}): Promise<void> {
  const db = requireFirebaseDb();
  await updateDoc(doc(db, COLLECTIONS.API_KEYS, params.keyId), {
    status: 'revoked',
    revokedAt: serverTimestamp(),
    revokedBy: params.actorId,
    updatedBy: params.actorId,
    updatedAt: serverTimestamp(),
  });
}
