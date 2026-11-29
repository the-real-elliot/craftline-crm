import {
  collection,
  doc,
  getDoc,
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
import { getFirebaseConfigStatus } from '@/lib/firebase/config';
import type {
  BackendDiagnosticEntry,
  BackendEndpointConfig,
  BackendEnvironmentConfig,
  BackendEnvironmentLabel,
} from '@/lib/types/platform-modules';
import {
  DEFAULT_BACKEND_ENDPOINTS,
  detectForbiddenSecretInConfig,
  sanitizePublicVarsMap,
} from '@/lib/backend/spark-audit';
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

function mapEndpoint(id: string, data: Record<string, unknown>): BackendEndpointConfig {
  const m = String(data.method ?? 'GET').toUpperCase();
  const method: BackendEndpointConfig['method'] =
    m === 'POST' || m === 'PUT' || m === 'DELETE' ? m : 'GET';
  return {
    id,
    endpointKey: String(data.endpointKey ?? ''),
    organizationId: String(data.organizationId ?? ''),
    workspaceId: String(data.workspaceId ?? ''),
    method,
    path: String(data.path ?? ''),
    description: String(data.description ?? ''),
    requiredScope: String(data.requiredScope ?? 'health_check') as BackendEndpointConfig['requiredScope'],
    backingEntity: String(data.backingEntity ?? ''),
    sparkStatus:
      data.sparkStatus === 'live_crm_backed' || data.sparkStatus === 'foundation_pending_erp_module'
        ? data.sparkStatus
        : 'live_analytics_gateway',
    enabled: data.enabled !== false,
    totalCalls: Number(data.totalCalls ?? 0),
    errorCount: Number(data.errorCount ?? 0),
    lastError: String(data.lastError ?? ''),
    updatedBy: String(data.updatedBy ?? ''),
    updatedAt: toDate(data.updatedAt),
  };
}

function mapConfig(id: string, data: Record<string, unknown>): BackendEnvironmentConfig {
  const envRaw = String(data.environmentLabel ?? 'development');
  const environmentLabel: BackendEnvironmentLabel =
    envRaw === 'production' || envRaw === 'staging' ? envRaw : 'development';
  const rawPublic =
    data.publicVars && typeof data.publicVars === 'object'
      ? (data.publicVars as Record<string, unknown>)
      : {};
  const publicVars: Record<string, string> = {};
  for (const [k, v] of Object.entries(rawPublic)) {
    publicVars[k] = String(v ?? '');
  }
  const intRaw =
    data.integrationSettings && typeof data.integrationSettings === 'object'
      ? (data.integrationSettings as Record<string, unknown>)
      : {};
  return {
    id,
    organizationId: String(data.organizationId ?? ''),
    workspaceId: String(data.workspaceId ?? id),
    environmentLabel,
    gatewayBaseUrl: String(data.gatewayBaseUrl ?? ''),
    analyticsRetentionDays: Number(data.analyticsRetentionDays ?? 30),
    defaultConsentRequired: data.defaultConsentRequired === true,
    publicVars,
    integrationSettings: {
      invitationWorkerConfigured: Boolean(intRaw.invitationWorkerConfigured),
      domainRouterConfigured: Boolean(intRaw.domainRouterConfigured),
      platformGatewayConfigured: Boolean(intRaw.platformGatewayConfigured),
    },
    updatedBy: String(data.updatedBy ?? ''),
    updatedAt: toDate(data.updatedAt),
  };
}

function mapDiagnostic(id: string, data: Record<string, unknown>): BackendDiagnosticEntry {
  return {
    id,
    organizationId: String(data.organizationId ?? ''),
    workspaceId: String(data.workspaceId ?? ''),
    serviceName: String(data.serviceName ?? ''),
    status:
      data.status === 'healthy' || data.status === 'degraded' ? data.status : 'unavailable',
    latencyMs: Number(data.latencyMs ?? 0),
    summary: String(data.summary ?? ''),
    checkedBy: String(data.checkedBy ?? ''),
    checkedAt: toDate(data.checkedAt),
  };
}

export async function getWorkspaceBackendEndpoints(
  workspaceId: string
): Promise<BackendEndpointConfig[]> {
  const db = requireFirebaseDb();
  const snap = await getDocs(
    query(
      collection(db, COLLECTIONS.BACKEND_ENDPOINTS),
      where('workspaceId', '==', workspaceId),
      limit(60)
    )
  );
  return snap.docs
    .map((d) => mapEndpoint(d.id, d.data()))
    .sort((a, b) => a.path.localeCompare(b.path));
}

export async function ensureDefaultBackendEndpoints(params: {
  organizationId: string;
  workspaceId: string;
  existing: BackendEndpointConfig[];
  actorId: string;
}): Promise<BackendEndpointConfig[]> {
  const existingKeys = new Set(params.existing.map((e) => e.endpointKey));
  const missing = DEFAULT_BACKEND_ENDPOINTS.filter((seed) => !existingKeys.has(seed.endpointKey));
  if (missing.length === 0) return params.existing;

  const db = requireFirebaseDb();
  const batch = writeBatch(db);
  const now = new Date();
  const created: BackendEndpointConfig[] = [];

  for (const seed of missing) {
    const id = `${params.workspaceId}_${seed.endpointKey}`;
    const ref = doc(db, COLLECTIONS.BACKEND_ENDPOINTS, id);
    const payload = {
      endpointKey: seed.endpointKey,
      organizationId: params.organizationId,
      workspaceId: params.workspaceId,
      method: seed.method,
      path: seed.path,
      description: seed.description,
      requiredScope: seed.requiredScope,
      backingEntity: seed.backingEntity,
      sparkStatus: seed.sparkStatus,
      enabled: true,
      totalCalls: 0,
      errorCount: 0,
      lastError: '',
      updatedBy: params.actorId,
      updatedAt: serverTimestamp(),
    };
    batch.set(ref, payload);
    created.push({
      id,
      ...payload,
      updatedAt: now,
    });
  }

  await batch.commit();
  return [...params.existing, ...created].sort((a, b) => a.path.localeCompare(b.path));
}

export async function toggleBackendEndpoint(params: {
  endpointId: string;
  enabled: boolean;
  actorId: string;
}): Promise<void> {
  const db = requireFirebaseDb();
  await updateDoc(doc(db, COLLECTIONS.BACKEND_ENDPOINTS, params.endpointId), {
    enabled: params.enabled,
    updatedBy: params.actorId,
    updatedAt: serverTimestamp(),
  });
}

export async function getWorkspaceBackendConfig(
  workspaceId: string
): Promise<BackendEnvironmentConfig | null> {
  const db = requireFirebaseDb();
  const snap = await getDoc(doc(db, COLLECTIONS.BACKEND_CONFIGS, workspaceId));
  if (!snap.exists()) return null;
  return mapConfig(snap.id, snap.data());
}

export async function saveWorkspaceBackendConfig(params: {
  organizationId: string;
  workspaceId: string;
  environmentLabel: BackendEnvironmentLabel;
  gatewayBaseUrl: string;
  analyticsRetentionDays: number;
  defaultConsentRequired: boolean;
  publicVars: Record<string, string>;
  actorId: string;
}): Promise<BackendEnvironmentConfig> {
  const cleanGateway = params.gatewayBaseUrl.trim().replace(/\/+$/, '');
  if (cleanGateway && !/^https?:\/\/.+/i.test(cleanGateway)) {
    throw new AppError('Gateway base URL must start with http:// or https://.', 'backend/invalid-url', 400);
  }
  if (detectForbiddenSecretInConfig(cleanGateway)) {
    throw new AppError('Never store tokens or credentials in Gateway URL.', 'backend/secret-forbidden', 400);
  }
  const san = sanitizePublicVarsMap(params.publicVars);
  if (!san.valid) {
    throw new AppError(
      `Public config cannot store private or secret key "${san.blockedKey ?? 'secret'}". Set private secrets only in Cloudflare Wrangler or hosting provider env.`,
      'backend/secret-forbidden',
      400
    );
  }

  const retention = Math.min(Math.max(Math.round(params.analyticsRetentionDays || 30), 7), 365);
  const db = requireFirebaseDb();
  const ref = doc(db, COLLECTIONS.BACKEND_CONFIGS, params.workspaceId);

  const payload = {
    organizationId: params.organizationId,
    workspaceId: params.workspaceId,
    environmentLabel: params.environmentLabel,
    gatewayBaseUrl: cleanGateway.slice(0, 200),
    analyticsRetentionDays: retention,
    defaultConsentRequired: params.defaultConsentRequired,
    publicVars: san.cleaned,
    integrationSettings: {
      invitationWorkerConfigured: Boolean(process.env.NEXT_PUBLIC_INVITATION_WORKER_URL?.trim()),
      domainRouterConfigured: Boolean(process.env.NEXT_PUBLIC_WEBSTUDIO_DOMAIN_VERIFIER_URL?.trim()),
      platformGatewayConfigured: Boolean(cleanGateway || process.env.NEXT_PUBLIC_PLATFORM_GATEWAY_URL?.trim()),
    },
    updatedBy: params.actorId,
    updatedAt: serverTimestamp(),
  };

  await setDoc(ref, payload);
  return {
    id: params.workspaceId,
    ...payload,
    updatedAt: new Date(),
  };
}

export async function getWorkspaceBackendDiagnostics(
  workspaceId: string
): Promise<BackendDiagnosticEntry[]> {
  const db = requireFirebaseDb();
  const snap = await getDocs(
    query(
      collection(db, COLLECTIONS.BACKEND_DIAGNOSTICS),
      where('workspaceId', '==', workspaceId),
      limit(40)
    )
  );
  return snap.docs
    .map((d) => mapDiagnostic(d.id, d.data()))
    .sort((a, b) => b.checkedAt.getTime() - a.checkedAt.getTime());
}

async function probeWorkerHealth(
  serviceName: string,
  baseUrl: string | null
): Promise<{ serviceName: string; status: BackendDiagnosticEntry['status']; latencyMs: number; summary: string }> {
  if (!baseUrl) {
    return {
      serviceName,
      status: 'unavailable',
      latencyMs: 0,
      summary: 'Worker URL not configured in environment.',
    };
  }
  const t0 = performance.now();
  try {
    const resp = await fetch(`${baseUrl.replace(/\/+$/, '')}/health`, { method: 'GET' });
    const latencyMs = Math.round(performance.now() - t0);
    if (!resp.ok) {
      return {
        serviceName,
        status: 'degraded',
        latencyMs,
        summary: `Health probe returned HTTP ${resp.status}.`,
      };
    }
    return {
      serviceName,
      status: 'healthy',
      latencyMs,
      summary: `HTTP ${resp.status} OK in ${latencyMs} ms.`,
    };
  } catch {
    return {
      serviceName,
      status: 'unavailable',
      latencyMs: Math.round(performance.now() - t0),
      summary: 'Network unreachable or CORS blocked during health probe.',
    };
  }
}

export async function runLiveBackendDiagnostics(params: {
  organizationId: string;
  workspaceId: string;
  gatewayBaseUrl: string;
  actorId: string;
  persistLog?: boolean;
}): Promise<BackendDiagnosticEntry[]> {
  const db = requireFirebaseDb();
  const fbStatus = getFirebaseConfigStatus();

  const fsStart = performance.now();
  let fsOk = false;
  try {
    await getDoc(doc(db, COLLECTIONS.WORKSPACE_MODULES, `${params.workspaceId}_backend`));
    fsOk = true;
  } catch {
    fsOk = false;
  }
  const fsLatency = Math.round(performance.now() - fsStart);

  const gatewayUrl =
    params.gatewayBaseUrl.trim() ||
    process.env.NEXT_PUBLIC_PLATFORM_GATEWAY_URL?.trim() ||
    null;
  const inviteUrl = process.env.NEXT_PUBLIC_INVITATION_WORKER_URL?.trim() || null;
  const domainUrl = process.env.NEXT_PUBLIC_WEBSTUDIO_DOMAIN_VERIFIER_URL?.trim() || null;

  const [gwProbe, invProbe, domProbe] = await Promise.all([
    probeWorkerHealth('Platform Gateway Worker', gatewayUrl),
    probeWorkerHealth('Invitation Dispatcher Worker', inviteUrl),
    probeWorkerHealth('Domain Router Worker', domainUrl),
  ]);

  const rawProbes: Array<{
    serviceName: string;
    status: BackendDiagnosticEntry['status'];
    latencyMs: number;
    summary: string;
  }> = [
    {
      serviceName: 'Cloud Firestore (Spark)',
      status: fsOk ? 'healthy' : 'degraded',
      latencyMs: fsLatency,
      summary: fsOk
        ? `Authenticated workspace query succeeded in ${fsLatency} ms.`
        : 'Unable to read workspace module state.',
    },
    {
      serviceName: 'Firebase Auth',
      status: fbStatus.configured ? 'healthy' : 'unavailable',
      latencyMs: 0,
      summary: fbStatus.configured
        ? `Project ${fbStatus.projectId} Auth configured cleanly.`
        : 'Firebase project configuration missing.',
    },
    gwProbe,
    invProbe,
    domProbe,
  ];

  const now = new Date();
  const entries: BackendDiagnosticEntry[] = [];
  const batch = params.persistLog ? writeBatch(db) : null;

  for (const probe of rawProbes) {
    const ref = doc(collection(db, COLLECTIONS.BACKEND_DIAGNOSTICS));
    const entry: BackendDiagnosticEntry = {
      id: ref.id,
      organizationId: params.organizationId,
      workspaceId: params.workspaceId,
      serviceName: probe.serviceName,
      status: probe.status,
      latencyMs: probe.latencyMs,
      summary: probe.summary.slice(0, 300),
      checkedBy: params.actorId,
      checkedAt: now,
    };
    entries.push(entry);
    if (batch) {
      batch.set(ref, {
        organizationId: params.organizationId,
        workspaceId: params.workspaceId,
        serviceName: entry.serviceName,
        status: entry.status,
        latencyMs: entry.latencyMs,
        summary: entry.summary,
        checkedBy: params.actorId,
        checkedAt: serverTimestamp(),
      });
    }
  }

  if (batch) {
    await batch.commit().catch(() => {});
  }

  return entries;
}
