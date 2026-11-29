export type AnalyticsRangePreset = 'today' | 'yesterday' | '7d' | '30d' | '90d' | 'custom';

export interface AnalyticsDailyAggregate {
  id: string; // `${websiteId}_${YYYY-MM-DD}` under `organizations/{orgId}/analyticsDaily`
  organizationId: string;
  workspaceId: string;
  websiteId: string;
  websiteName: string;
  date: string; // YYYY-MM-DD (UTC)
  pageViews: number;
  sessions: number;
  bounces: number;
  totalDurationMs: number;
  conversions: number;
  uniqueVisitorHashes: string[]; // Bounded daily set up to 400 hashes for exact Spark-safe estimation
  estimatedUniqueVisitors: number;
  pages: Record<string, number>;
  referrers: Record<string, number>;
  sources: Record<string, number>;
  devices: Record<string, number>;
  browsers: Record<string, number>;
  countries: Record<string, number>;
  conversionEvents: Record<string, number>;
  updatedAt: Date;
}

export interface AnalyticsHourlyAggregate {
  id: string; // `${websiteId}_${YYYY-MM-DDTHH}`
  organizationId: string;
  workspaceId: string;
  websiteId: string;
  hourBucket: string; // YYYY-MM-DDTHH (UTC)
  pageViews: number;
  sessions: number;
  conversions: number;
  updatedAt: Date;
}

export interface AnalyticsEventRecord {
  id: string;
  organizationId: string;
  workspaceId: string;
  websiteId: string;
  eventType: 'pageview' | 'custom' | 'conversion' | 'session_end';
  eventName: string;
  path: string;
  referrerHost: string;
  source: string;
  deviceType: 'desktop' | 'tablet' | 'mobile' | 'unknown';
  browser: string;
  country: string;
  sessionId: string;
  visitorHash: string;
  durationMs: number;
  occurredAt: Date;
  expiresAt: Date;
}

export interface AnalyticsBreakdownItem {
  label: string;
  count: number;
  percent: number;
}

export interface AnalyticsTrendPoint {
  date: string;
  pageViews: number;
  visitors: number;
  sessions: number;
  conversions: number;
}

export interface AnalyticsSummaryMetrics {
  totalVisitors: number;
  uniqueVisitors: number;
  pageViews: number;
  sessions: number;
  bounceRatePercent: number;
  avgSessionDurationSec: number;
  conversions: number;
  previousPeriodComparison: {
    pageViewsDeltaPct: number | null;
    visitorsDeltaPct: number | null;
    sessionsDeltaPct: number | null;
    conversionsDeltaPct: number | null;
  };
  trendSeries: AnalyticsTrendPoint[];
  topPages: AnalyticsBreakdownItem[];
  trafficSources: AnalyticsBreakdownItem[];
  referrers: AnalyticsBreakdownItem[];
  devices: AnalyticsBreakdownItem[];
  browsers: AnalyticsBreakdownItem[];
  countries: AnalyticsBreakdownItem[];
  conversionBreakdown: AnalyticsBreakdownItem[];
  isDemo: boolean;
}

export type ApiScopeId =
  | 'customers:read'
  | 'customers:write'
  | 'contacts:read'
  | 'contacts:write'
  | 'accounts:read'
  | 'leads:read'
  | 'leads:write'
  | 'deals:read'
  | 'deals:write'
  | 'tickets:read'
  | 'tickets:write'
  | 'tasks:read'
  | 'websites:read'
  | 'orders:read'
  | 'orders:write'
  | 'products:read'
  | 'products:write'
  | 'inventory:read';

export type ApiKeyStatus = 'active' | 'revoked' | 'expired';

export interface ApiKeyRecord {
  id: string;
  organizationId: string;
  workspaceId: string;
  name: string;
  description: string;
  keyPrefix: string; // e.g. cl_live_a1b2...wxyz
  keyHashSha256: string; // Hex SHA-256 hash — raw secret is NEVER stored
  scopes: ApiScopeId[];
  status: ApiKeyStatus;
  rateLimitPerMinute: number;
  expiresAt: Date | null;
  lastUsedAt: Date | null;
  totalRequests: number;
  rotatedFromKeyId: string | null;
  revokedAt: Date | null;
  revokedBy: string | null;
  createdBy: string;
  updatedBy: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface ApiLogRecord {
  id: string;
  organizationId: string;
  workspaceId: string;
  apiKeyId: string;
  keyPrefix: string;
  endpoint: string;
  method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  statusCode: number;
  responseTimeMs: number;
  rateLimited: boolean;
  errorCode: string;
  timestamp: Date;
}

export type BackendEnvironmentLabel = 'development' | 'staging' | 'production';

export type BackendRuntimeStatus =
  | 'operational_local'
  | 'configured'
  | 'not_configured'
  | 'unavailable_on_spark';

export interface BackendEndpointConfig {
  id: string; // `${workspaceId}_${endpointKey}`
  endpointKey: string;
  organizationId: string;
  workspaceId: string;
  method: 'GET' | 'POST' | 'PUT' | 'DELETE';
  path: string;
  description: string;
  requiredScope: ApiScopeId | 'public_collect' | 'health_check';
  backingEntity: string;
  sparkStatus: 'live_crm_backed' | 'live_analytics_gateway' | 'foundation_pending_erp_module';
  enabled: boolean;
  totalCalls: number;
  errorCount: number;
  lastError: string;
  updatedBy: string;
  updatedAt: Date;
}

export interface BackendEnvironmentConfig {
  id: string; // workspaceId
  organizationId: string;
  workspaceId: string;
  environmentLabel: BackendEnvironmentLabel;
  gatewayBaseUrl: string;
  analyticsRetentionDays: number;
  defaultConsentRequired: boolean;
  publicVars: Record<string, string>;
  integrationSettings: {
    invitationWorkerConfigured: boolean;
    domainRouterConfigured: boolean;
    platformGatewayConfigured: boolean;
  };
  updatedBy: string;
  updatedAt: Date;
}

export interface BackendDiagnosticEntry {
  id: string;
  organizationId: string;
  workspaceId: string;
  serviceName: string;
  status: 'healthy' | 'degraded' | 'unavailable';
  latencyMs: number;
  summary: string;
  checkedBy: string;
  checkedAt: Date;
}

export interface SparkAuditItem {
  id: string;
  area:
    | 'Web Analytics'
    | 'API Management'
    | 'Backend Management'
    | 'Core Platform'
    | 'WebStudio & Domains'
    | 'Finance & Accounting'
    | 'Finance & Portals Storage'
    | 'Business Portals';
  capability: string;
  serviceUsed: string;
  availableOnSpark: boolean | 'partial';
  sparkLimits: string;
  requiresExternalHosting: boolean;
  requiresPaidInfrastructure: boolean;
  implementationState: 'fully_functional' | 'spark_mvp_limited' | 'external_free_worker_required' | 'blocked_requires_blaze';
  notes: string;
}
