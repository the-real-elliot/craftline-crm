import type {
  BackendEndpointConfig,
  BackendRuntimeStatus,
  SparkAuditItem,
} from '../types/platform-modules.ts';
import { API_ENDPOINT_DOCS } from '../api-management/api-key-core.ts';

const FORBIDDEN_SECRET_PATTERNS = [
  /ghp_[A-Za-z0-9]{20,}/,
  /github_pat_[A-Za-z0-9_]{20,}/,
  /AIza[0-9A-Za-z\-_]{20,}/,
  /-----BEGIN [A-Z ]*PRIVATE KEY-----/,
  /\bre_[A-Za-z0-9_]{18,}/,
  /\bcl_live_[0-9a-f]{24,}/i,
  /^Bearer\s+\S+/i,
];

export function detectForbiddenSecretInConfig(value: string): boolean {
  const clean = value.trim();
  if (!clean) return false;
  return FORBIDDEN_SECRET_PATTERNS.some((re) => re.test(clean));
}

export function sanitizePublicVarsMap(
  input: Record<string, string>
): { valid: boolean; cleaned: Record<string, string>; blockedKey?: string } {
  const cleaned: Record<string, string> = {};
  for (const [rawKey, rawVal] of Object.entries(input).slice(0, 20)) {
    const key = rawKey.trim().toUpperCase().replace(/[^A-Z0-9_]/g, '_').slice(0, 48);
    if (!key) continue;
    if (/(SECRET|PRIVATE|PASSWORD|TOKEN|API_KEY|SIGNING_KEY)/i.test(key)) {
      return { valid: false, cleaned: {}, blockedKey: key };
    }
    const val = String(rawVal ?? '').trim().slice(0, 200);
    if (detectForbiddenSecretInConfig(val)) {
      return { valid: false, cleaned: {}, blockedKey: key };
    }
    cleaned[key] = val;
  }
  return { valid: true, cleaned };
}

export interface DefaultEndpointSeed {
  endpointKey: string;
  method: 'GET' | 'POST';
  path: string;
  description: string;
  requiredScope: BackendEndpointConfig['requiredScope'];
  backingEntity: string;
  sparkStatus: BackendEndpointConfig['sparkStatus'];
}

export const DEFAULT_BACKEND_ENDPOINTS: DefaultEndpointSeed[] = [
  {
    endpointKey: 'v1-health',
    method: 'GET',
    path: '/v1/health',
    description: 'Platform Edge Gateway health & Spark compatibility status probe.',
    requiredScope: 'health_check',
    backingEntity: 'workers/platform-gateway',
    sparkStatus: 'live_analytics_gateway',
  },
  {
    endpointKey: 'v1-analytics-collect',
    method: 'POST',
    path: '/v1/analytics/collect',
    description: 'Privacy-safe Web Analytics ingestion endpoint writing daily/hourly aggregates.',
    requiredScope: 'public_collect',
    backingEntity: 'organizations/{orgId}/analyticsDaily',
    sparkStatus: 'live_analytics_gateway',
  },
  ...API_ENDPOINT_DOCS.map((doc) => ({
    endpointKey: doc.endpointKey,
    method: doc.method,
    path: doc.path,
    description: doc.description,
    requiredScope: doc.requiredScope,
    backingEntity: doc.title,
    sparkStatus: doc.sparkStatus,
  })),
];

export interface ServiceStatusCard {
  id: string;
  name: string;
  layer: 'Firebase Client (Spark)' | 'Cloudflare Free Worker' | 'Blaze-Only (Unavailable on Spark)';
  status: BackendRuntimeStatus;
  endpointUrl: string | null;
  sparkCompatible: boolean;
  details: string;
}

export function buildBackendServiceMatrix(env: {
  firebaseConfigured: boolean;
  firebaseProjectId: string | null;
  gatewayWorkerUrl: string | null;
  invitationWorkerUrl: string | null;
  domainRouterUrl: string | null;
}): ServiceStatusCard[] {
  return [
    {
      id: 'firebase-auth',
      name: 'Firebase Authentication',
      layer: 'Firebase Client (Spark)',
      status: env.firebaseConfigured ? 'operational_local' : 'not_configured',
      endpointUrl: env.firebaseProjectId ? `https://${env.firebaseProjectId}.firebaseapp.com` : null,
      sparkCompatible: true,
      details: env.firebaseConfigured
        ? `Connected to project ${env.firebaseProjectId} (Email/Password + verified sessions).`
        : 'Firebase client config missing in environment variables.',
    },
    {
      id: 'cloud-firestore',
      name: 'Cloud Firestore (Spark Database)',
      layer: 'Firebase Client (Spark)',
      status: env.firebaseConfigured ? 'operational_local' : 'not_configured',
      endpointUrl: env.firebaseProjectId ? `firestore.googleapis.com (${env.firebaseProjectId})` : null,
      sparkCompatible: true,
      details:
        '50,000 reads/day, 20,000 writes/day, 20,000 deletes/day, 1 GiB storage. Automated Firestore TTL requires Blaze.',
    },
    {
      id: 'platform-gateway-worker',
      name: 'Platform Gateway & Analytics Worker',
      layer: 'Cloudflare Free Worker',
      status: env.gatewayWorkerUrl ? 'configured' : 'not_configured',
      endpointUrl: env.gatewayWorkerUrl,
      sparkCompatible: true,
      details: env.gatewayWorkerUrl
        ? 'Cloudflare Workers Free Plan (100k req/day) handles /v1/analytics/collect and SHA-256 verified API endpoints.'
        : 'Set NEXT_PUBLIC_PLATFORM_GATEWAY_URL after deploying workers/platform-gateway on Cloudflare Workers Free tier.',
    },
    {
      id: 'invitation-worker',
      name: 'Invitation Email Dispatcher Worker',
      layer: 'Cloudflare Free Worker',
      status: env.invitationWorkerUrl ? 'configured' : 'not_configured',
      endpointUrl: env.invitationWorkerUrl,
      sparkCompatible: true,
      details: env.invitationWorkerUrl
        ? 'External Worker handles invitation dispatch without Firebase Cloud Functions.'
        : 'Optional NEXT_PUBLIC_INVITATION_WORKER_URL not set.',
    },
    {
      id: 'domain-router-worker',
      name: 'WebStudio Domain Router & DNS Verifier',
      layer: 'Cloudflare Free Worker',
      status: env.domainRouterUrl ? 'configured' : 'not_configured',
      endpointUrl: env.domainRouterUrl,
      sparkCompatible: true,
      details: env.domainRouterUrl
        ? 'Verifies DNS TXT/A/CNAME records and routes tenant hosts cleanly.'
        : 'Falls back cleanly to public Google DNS-over-HTTPS when NEXT_PUBLIC_WEBSTUDIO_DOMAIN_VERIFIER_URL is unset.',
    },
    {
      id: 'firebase-cloud-functions',
      name: 'Firebase Cloud Functions & Scheduled Cron',
      layer: 'Blaze-Only (Unavailable on Spark)',
      status: 'unavailable_on_spark',
      endpointUrl: null,
      sparkCompatible: false,
      details:
        'Requires Blaze billing plan on Firebase. Craftline uses Cloudflare Workers Free Plan + manual Spark-safe retention cleanup instead.',
    },
    {
      id: 'firebase-app-hosting',
      name: 'Firebase App Hosting (Next.js SSR Runtime)',
      layer: 'Blaze-Only (Unavailable on Spark)',
      status: 'unavailable_on_spark',
      endpointUrl: null,
      sparkCompatible: false,
      details:
        'Requires Blaze Cloud Run billing. Craftline builds Next.js cleanly with output="export" for Spark static Hosting (10 GiB storage, 360 MB/day).',
    },
  ];
}

export const SPARK_COMPATIBILITY_AUDIT: SparkAuditItem[] = [
  {
    id: 'audit-auth',
    area: 'Core Platform',
    capability: 'Multi-Tenant Auth & RBAC',
    serviceUsed: 'Firebase Auth + Firestore Rules',
    availableOnSpark: true,
    sparkLimits: '50k MAU free; rules limits 10 get()/exists() per evaluation',
    requiresExternalHosting: false,
    requiresPaidInfrastructure: false,
    implementationState: 'fully_functional',
    notes: 'Enforces organization/workspace isolation & roles directly in firestore.rules.',
  },
  {
    id: 'audit-hosting',
    area: 'Core Platform',
    capability: 'Static Web App Frontend (Craftline ERP + WebStudio)',
    serviceUsed: 'Firebase Hosting (output: "export")',
    availableOnSpark: true,
    sparkLimits: '10 GiB storage, 360 MB/day (~10 GiB/mo) bandwidth',
    requiresExternalHosting: false,
    requiresPaidInfrastructure: false,
    implementationState: 'fully_functional',
    notes: 'No Next.js SSR / App Hosting billing required.',
  },
  {
    id: 'audit-analytics-dashboard',
    area: 'Web Analytics',
    capability: 'Aggregated Traffic Dashboard & Demo Preview',
    serviceUsed: 'Firestore Daily/Hourly Aggregates (analyticsDaily, analyticsHourly)',
    availableOnSpark: true,
    sparkLimits: '1–90 reads per dashboard load (under 50k reads/day limit)',
    requiresExternalHosting: false,
    requiresPaidInfrastructure: false,
    implementationState: 'fully_functional',
    notes: 'Avoids scanning thousands of raw events; supports manual Spark-safe retention purge (no Blaze TTL/cron needed).',
  },
  {
    id: 'audit-analytics-ingestion',
    area: 'Web Analytics',
    capability: 'First-Party Public Beacon Ingestion (/craftline.js -> /v1/analytics/collect)',
    serviceUsed: 'Static /craftline.js + Cloudflare Worker (workers/platform-gateway)',
    availableOnSpark: 'partial',
    sparkLimits: '20k Firestore writes/day; Cloudflare Free 100k req/day; CF-IPCountry included free',
    requiresExternalHosting: true,
    requiresPaidInfrastructure: false,
    implementationState: 'external_free_worker_required',
    notes: 'Server-side validation prevents client metric tampering; deploy workers/platform-gateway free on Cloudflare to collect live external site traffic.',
  },
  {
    id: 'audit-api-keys',
    area: 'API Management',
    capability: 'Cryptographic API Key Hashing, Rotation, Scopes & Interactive Docs',
    serviceUsed: 'Web Crypto SHA-256 + Firestore apiKeys metadata',
    availableOnSpark: true,
    sparkLimits: 'Only SHA-256 hash & prefix stored in Firestore (never raw secret)',
    requiresExternalHosting: false,
    requiresPaidInfrastructure: false,
    implementationState: 'fully_functional',
    notes: 'Full secret is revealed once in memory upon generation/rotation.',
  },
  {
    id: 'audit-api-gateway-ratelimit',
    area: 'API Management',
    capability: 'Server-Side API Verification, ERP REST Endpoints & Rate Limiting',
    serviceUsed: 'Cloudflare Worker + Firestore apiRateLimits & apiLogs MVP',
    availableOnSpark: 'partial',
    sparkLimits: 'Single-doc Firestore counter ~1 write/sec contention ceiling; 20k writes/day',
    requiresExternalHosting: true,
    requiresPaidInfrastructure: false,
    implementationState: 'spark_mvp_limited',
    notes: 'Distributed high-RPS rate limiting in production recommends external Redis/Upstash or Cloudflare Rate Limiting.',
  },
  {
    id: 'audit-backend-control',
    area: 'Backend Management',
    capability: 'Endpoint Toggle Registry, Public Config, Diagnostics & Spark Audit',
    serviceUsed: 'Firestore backendEndpoints, backendConfigs, backendDiagnostics',
    availableOnSpark: true,
    sparkLimits: 'No private secrets stored in Firestore; config-only',
    requiresExternalHosting: false,
    requiresPaidInfrastructure: false,
    implementationState: 'fully_functional',
    notes: 'Explicitly rejects secret patterns (ghp_, AIza, private keys); private secrets live only in Wrangler/hosting provider env.',
  },
  {
    id: 'audit-cloud-functions',
    area: 'Backend Management',
    capability: 'Firebase Cloud Functions & Scheduled Retention Jobs',
    serviceUsed: 'Google Cloud Functions (Not Used)',
    availableOnSpark: false,
    sparkLimits: 'Blocked cleanly on Spark without Blaze billing',
    requiresExternalHosting: true,
    requiresPaidInfrastructure: true,
    implementationState: 'blocked_requires_blaze',
    notes: 'Deliberately excluded to protect Spark Free Plan compliance.',
  },
  {
    id: 'audit-domains',
    area: 'WebStudio & Domains',
    capability: 'Subdomains, Custom Domain TXT Verification & Edge Host Routing',
    serviceUsed: 'Firestore webstudioDomains + public DoH / workers/domain-router',
    availableOnSpark: 'partial',
    sparkLimits: 'Wildcard DNS & custom-hostname SSL require external edge routing config',
    requiresExternalHosting: true,
    requiresPaidInfrastructure: false,
    implementationState: 'external_free_worker_required',
    notes: 'Atomic uniqueness & ownership verification work directly on Spark.',
  },
  {
    id: 'audit-finance-ledger',
    area: 'Finance & Accounting',
    capability: 'Double-Entry Ledger, Invoicing, Expenses, Payments & Financial Statements',
    serviceUsed: 'Firestore Transactional Ledger (chartOfAccounts, journalEntries, financeInvoices, financeExpenses, financePayments)',
    availableOnSpark: true,
    sparkLimits: 'Balanced debit=credit invariant, immutable posted journals with reversals, and manual_finance_record labels',
    requiresExternalHosting: false,
    requiresPaidInfrastructure: false,
    implementationState: 'fully_functional',
    notes: 'Zero paid accounting APIs; statutory GSTR portal filing & bank feed sync require external infrastructure.',
  },
  {
    id: 'audit-finance-storage',
    area: 'Finance & Portals Storage',
    capability: 'Expense Receipts & Portal Document Attachments (<= 480 KB Inline or HTTPS Links)',
    serviceUsed: 'Firestore Compressed Inline Data URLs / Validated HTTPS Links (Firebase Storage Excluded)',
    availableOnSpark: true,
    sparkLimits: 'Firebase Cloud Storage requires Blaze plan; Spark inline docs capped at 480 KB (image compression built-in)',
    requiresExternalHosting: false,
    requiresPaidInfrastructure: false,
    implementationState: 'fully_functional',
    notes: 'For large multi-megabyte attachments, attach external restricted R2/S3 HTTPS URLs.',
  },
  {
    id: 'audit-business-portals',
    area: 'Business Portals',
    capability: 'Isolated Client & Vendor Portals, SHA-256 Invites, Quotes, POs & Threads',
    serviceUsed: 'Firebase Auth + /portal & /portal/login + Firestore portalUsers / portalInvitations / portalQuotations / portalPurchaseOrders',
    availableOnSpark: true,
    sparkLimits: 'Invite emails default to manual_link sharing unless external free invitation worker is configured',
    requiresExternalHosting: false,
    requiresPaidInfrastructure: false,
    implementationState: 'fully_functional',
    notes: 'External client/vendor identities strictly separated from internal Craftline ERP workspaces.',
  },
];
