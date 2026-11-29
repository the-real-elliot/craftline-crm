'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  Cpu,
  Database,
  Lock,
  Plus,
  RefreshCw,
  Save,
  Server,
  ShieldAlert,
  ShieldCheck,
  Sliders,
  Terminal,
  Trash2,
} from 'lucide-react';
import { PlatformShell } from '@/components/layout/platform-shell';
import { Badge, type BadgeVariant } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { ErrorState } from '@/components/feedback/error-state';
import { LoadingScreen } from '@/components/feedback/loading-screen';
import { useToast } from '@/components/feedback/toast';
import { useAuth } from '@/lib/hooks/use-auth';
import { usePermissions } from '@/lib/hooks/use-permissions';
import { useWorkspace } from '@/lib/hooks/use-workspace';
import { getFirebaseConfigStatus } from '@/lib/firebase/config';
import {
  DEFAULT_BACKEND_ENDPOINTS,
  buildBackendServiceMatrix,
  type ServiceStatusCard,
} from '@/lib/backend/spark-audit';
import { getWorkspaceApiLogs } from '@/lib/services/api-management-service';
import {
  ensureDefaultBackendEndpoints,
  getWorkspaceBackendConfig,
  getWorkspaceBackendDiagnostics,
  getWorkspaceBackendEndpoints,
  runLiveBackendDiagnostics,
  saveWorkspaceBackendConfig,
  toggleBackendEndpoint,
} from '@/lib/services/backend-service';
import type {
  ApiLogRecord,
  BackendDiagnosticEntry,
  BackendEndpointConfig,
  BackendEnvironmentLabel,
  BackendRuntimeStatus,
} from '@/lib/types/platform-modules';

type BackendTab = 'overview' | 'endpoints' | 'workers' | 'env' | 'diagnostics';

function getRuntimeStatusBadge(
  status: BackendRuntimeStatus
): { label: string; variant: BadgeVariant } {
  if (status === 'operational_local') return { label: 'Operational', variant: 'success' };
  if (status === 'configured') return { label: 'Configured', variant: 'primary' };
  if (status === 'unavailable_on_spark') return { label: 'Unavailable', variant: 'error' };
  return { label: 'Not Configured', variant: 'warning' };
}

function presentServiceCard(svc: ServiceStatusCard): {
  name: string;
  layer: string;
  details: string;
} {
  switch (svc.id) {
    case 'firebase-auth':
      return {
        name: 'Workspace Authentication',
        layer: 'Identity & Access',
        details: svc.status === 'operational_local'
          ? 'Email/password sign-in and verified session access control active.'
          : 'Authentication configuration missing.',
      };
    case 'cloud-firestore':
      return {
        name: 'Workspace Data Store',
        layer: 'Database',
        details: svc.status === 'operational_local'
          ? 'Connected with organization and workspace tenant isolation.'
          : 'Database configuration missing.',
      };
    case 'platform-gateway-worker':
      return {
        name: 'API & Analytics Gateway',
        layer: 'Integration Service',
        details: svc.endpointUrl
          ? 'Configured gateway handling API requests and analytics event collection.'
          : 'Set your Gateway Base URL in Environment Config to enable HTTP API endpoints and live site analytics.',
      };
    case 'invitation-worker':
      return {
        name: 'Invitation Email Dispatcher',
        layer: 'Notifications',
        details: svc.endpointUrl
          ? 'External email delivery integration configured for team invitations.'
          : 'Optional email dispatcher URL not configured; invite links remain copyable directly.',
      };
    case 'domain-router-worker':
      return {
        name: 'Website Domain Router & DNS',
        layer: 'Domains',
        details: svc.endpointUrl
          ? 'Custom domain DNS verification and routing endpoint active.'
          : 'Uses standard DNS lookups for domain ownership checks.',
      };
    default:
      return { name: svc.name, layer: svc.layer, details: svc.details };
  }
}

export function BackendConsole() {
  const { user } = useAuth();
  const { currentOrganization, currentWorkspace } = useWorkspace();
  const { can } = usePermissions();
  const { addToast } = useToast();

  const workspaceId = currentWorkspace?.id ?? '';
  const organizationId = currentOrganization?.id ?? currentWorkspace?.organizationId ?? '';
  const actorId = user?.uid ?? '';
  const canManageBackend = can('modules:configure');

  const [tab, setTab] = useState<BackendTab>('overview');
  const [endpoints, setEndpoints] = useState<BackendEndpointConfig[]>([]);
  const [diagnostics, setDiagnostics] = useState<BackendDiagnosticEntry[]>([]);
  const [recentErrors, setRecentErrors] = useState<ApiLogRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [rulesNotice, setRulesNotice] = useState<string | null>(null);

  // Environment Config form state
  const [envLabel, setEnvLabel] = useState<BackendEnvironmentLabel>('development');
  const [gatewayBaseUrl, setGatewayBaseUrl] = useState('');
  const [retentionDays, setRetentionDays] = useState('30');
  const [consentDefault, setConsentDefault] = useState(false);
  const [publicVarRows, setPublicVarRows] = useState<Array<{ key: string; value: string }>>([]);
  const [savingConfig, setSavingConfig] = useState(false);
  const [runningDiag, setRunningDiag] = useState(false);
  const [togglingId, setTogglingId] = useState<string | null>(null);

  const fbStatus = useMemo(() => getFirebaseConfigStatus(), []);

  const serviceMatrix = useMemo(
    () =>
      buildBackendServiceMatrix({
        firebaseConfigured: fbStatus.configured,
        firebaseProjectId: fbStatus.projectId,
        gatewayWorkerUrl:
          gatewayBaseUrl.trim() || process.env.NEXT_PUBLIC_PLATFORM_GATEWAY_URL?.trim() || null,
        invitationWorkerUrl: process.env.NEXT_PUBLIC_INVITATION_WORKER_URL?.trim() || null,
        domainRouterUrl: process.env.NEXT_PUBLIC_WEBSTUDIO_DOMAIN_VERIFIER_URL?.trim() || null,
      }),
    [fbStatus, gatewayBaseUrl]
  );

  const fetchBackendBundle = useCallback(async () => {
    if (!workspaceId || !organizationId) return null;
    const [rawEndpoints, cfg, diagList, apiLogs] = await Promise.all([
      getWorkspaceBackendEndpoints(workspaceId),
      getWorkspaceBackendConfig(workspaceId).catch(() => null),
      getWorkspaceBackendDiagnostics(workspaceId).catch(() => [] as BackendDiagnosticEntry[]),
      getWorkspaceApiLogs(workspaceId, 80).catch(() => [] as ApiLogRecord[]),
    ]);

    let finalEndpoints = rawEndpoints;
    if (canManageBackend && actorId && rawEndpoints.length < 10) {
      finalEndpoints = await ensureDefaultBackendEndpoints({
        organizationId,
        workspaceId,
        existing: rawEndpoints,
        actorId,
      }).catch(() => rawEndpoints);
    }

    return { finalEndpoints, cfg, diagList, apiLogs };
  }, [workspaceId, organizationId, actorId, canManageBackend]);

  const refreshAll = useCallback(async () => {
    if (!workspaceId || !organizationId) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetchBackendBundle();
      if (res) {
        setEndpoints(res.finalEndpoints);
        setDiagnostics(res.diagList);
        setRecentErrors(res.apiLogs.filter((l) => l.statusCode >= 400));
        setRulesNotice(null);
        if (res.cfg) {
          setEnvLabel(res.cfg.environmentLabel);
          setGatewayBaseUrl(res.cfg.gatewayBaseUrl);
          setRetentionDays(String(res.cfg.analyticsRetentionDays));
          setConsentDefault(res.cfg.defaultConsentRequired);
          setPublicVarRows(
            Object.entries(res.cfg.publicVars).map(([key, value]) => ({ key, value }))
          );
        }
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to load Backend Management.';
      if (msg.toLowerCase().includes('permission') || msg.toLowerCase().includes('insufficient')) {
        setRulesNotice(
          'Backend configuration edits require administrator permissions in this workspace. Service status and endpoint specs remain available.'
        );
        setEndpoints(
          DEFAULT_BACKEND_ENDPOINTS.map((seed) => ({
            id: `${workspaceId}_${seed.endpointKey}`,
            endpointKey: seed.endpointKey,
            organizationId,
            workspaceId,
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
            updatedBy: actorId,
            updatedAt: new Date(),
          }))
        );
        setError(null);
      } else {
        setError(msg);
      }
    } finally {
      setLoading(false);
    }
  }, [workspaceId, organizationId, actorId, fetchBackendBundle]);

  useEffect(() => {
    if (!workspaceId || !organizationId) return;
    let active = true;
    fetchBackendBundle()
      .then((res) => {
        if (!active || !res) return;
        setEndpoints(res.finalEndpoints);
        setDiagnostics(res.diagList);
        setRecentErrors(res.apiLogs.filter((l) => l.statusCode >= 400));
        setRulesNotice(null);
        if (res.cfg) {
          setEnvLabel(res.cfg.environmentLabel);
          setGatewayBaseUrl(res.cfg.gatewayBaseUrl);
          setRetentionDays(String(res.cfg.analyticsRetentionDays));
          setConsentDefault(res.cfg.defaultConsentRequired);
          setPublicVarRows(
            Object.entries(res.cfg.publicVars).map(([key, value]) => ({ key, value }))
          );
        }
        setError(null);
        setLoading(false);
      })
      .catch((err) => {
        if (!active) return;
        const msg = err instanceof Error ? err.message : 'Unable to load Backend Management.';
        if (msg.toLowerCase().includes('permission') || msg.toLowerCase().includes('insufficient')) {
          setRulesNotice(
            'Backend configuration edits require administrator permissions in this workspace. Service status and endpoint specs remain available.'
          );
          setEndpoints(
            DEFAULT_BACKEND_ENDPOINTS.map((seed) => ({
              id: `${workspaceId}_${seed.endpointKey}`,
              endpointKey: seed.endpointKey,
              organizationId,
              workspaceId,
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
              updatedBy: actorId,
              updatedAt: new Date(),
            }))
          );
          setError(null);
        } else {
          setError(msg);
        }
        setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [workspaceId, organizationId, actorId, fetchBackendBundle]);

  const handleToggleEndpoint = async (ep: BackendEndpointConfig) => {
    if (!actorId) return;
    setTogglingId(ep.id);
    try {
      await toggleBackendEndpoint({
        endpointId: ep.id,
        enabled: !ep.enabled,
        actorId,
      });
      setEndpoints((prev) =>
        prev.map((item) => (item.id === ep.id ? { ...item, enabled: !ep.enabled } : item))
      );
      addToast('success', `${ep.method} ${ep.path} ${!ep.enabled ? 'enabled' : 'disabled'}.`);
    } catch (err) {
      addToast('error', err instanceof Error ? err.message : 'Unable to update endpoint state.');
    } finally {
      setTogglingId(null);
    }
  };

  const handleSaveConfig = async () => {
    if (!organizationId || !workspaceId || !actorId) return;
    setSavingConfig(true);
    try {
      const varsMap: Record<string, string> = {};
      for (const row of publicVarRows) {
        if (row.key.trim()) {
          varsMap[row.key.trim()] = row.value;
        }
      }
      await saveWorkspaceBackendConfig({
        organizationId,
        workspaceId,
        environmentLabel: envLabel,
        gatewayBaseUrl,
        analyticsRetentionDays: Number(retentionDays) || 30,
        defaultConsentRequired: consentDefault,
        publicVars: varsMap,
        actorId,
      });
      addToast('success', 'Environment configuration saved.');
    } catch (err) {
      addToast('error', err instanceof Error ? err.message : 'Unable to save configuration.');
    } finally {
      setSavingConfig(false);
    }
  };

  const handleRunDiagnostics = async () => {
    if (!organizationId || !workspaceId || !actorId) return;
    setRunningDiag(true);
    try {
      const results = await runLiveBackendDiagnostics({
        organizationId,
        workspaceId,
        gatewayBaseUrl,
        actorId,
        persistLog: canManageBackend && !rulesNotice,
      });
      setDiagnostics((prev) => [...results, ...prev].slice(0, 40));
      addToast('success', 'Health checks completed across workspace services.');
    } catch (err) {
      addToast('error', err instanceof Error ? err.message : 'Diagnostics failed.');
    } finally {
      setRunningDiag(false);
    }
  };

  if (loading) {
    return (
      <PlatformShell>
        <LoadingScreen message="Loading Backend Management…" />
      </PlatformShell>
    );
  }

  if (error) {
    return (
      <PlatformShell>
        <ErrorState
          title="Unable to Load Backend Management"
          message={error}
          onRetry={() => void refreshAll()}
        />
      </PlatformShell>
    );
  }

  const enabledEndpointsCount = endpoints.filter((e) => e.enabled).length;

  return (
    <PlatformShell>
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-6 overflow-x-hidden">
        {/* Header */}
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="space-y-1">
            <h1 className="text-2xl font-bold tracking-tight text-cl-text-primary">
              Backend Management
            </h1>
            <p className="text-sm text-cl-text-secondary">
              Manage workspace API routes, integration endpoints, environment configuration, and
              service health checks.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="secondary"
              size="sm"
              icon={<Activity className="h-3.5 w-3.5" />}
              loading={runningDiag}
              onClick={() => void handleRunDiagnostics()}
            >
              Run Health Checks
            </Button>
            <Button
              variant="outline"
              size="sm"
              icon={<RefreshCw className="h-3.5 w-3.5" />}
              onClick={() => void refreshAll()}
            >
              Refresh
            </Button>
          </div>
        </div>

        {rulesNotice && (
          <Card padding="sm" className="border-cl-warning/45 bg-cl-warning-10/30">
            <div className="flex items-start gap-2.5 text-xs text-cl-text-primary">
              <ShieldAlert className="h-4 w-4 text-cl-warning shrink-0 mt-0.5" />
              <span>{rulesNotice}</span>
            </div>
          </Card>
        )}

        {/* Summary Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <Card padding="sm">
            <div className="text-xs text-cl-text-secondary flex items-center gap-1.5">
              <Database className="h-3.5 w-3.5 text-cl-success" />
              Workspace Data Store
            </div>
            <div className="text-lg font-bold text-cl-text-primary mt-1">
              {fbStatus.configured ? 'Connected' : 'Unconfigured'}
            </div>
            <div className="text-[11px] text-cl-text-secondary capitalize">
              Environment: {envLabel}
            </div>
          </Card>

          <Card padding="sm">
            <div className="text-xs text-cl-text-secondary flex items-center gap-1.5">
              <ShieldCheck className="h-3.5 w-3.5 text-cl-primary-deep" />
              Authentication
            </div>
            <div className="text-lg font-bold text-cl-text-primary mt-1">
              {user ? 'Active Session' : 'Signed Out'}
            </div>
            <div className="text-[11px] text-cl-text-secondary">
              Workspace Access Enforced
            </div>
          </Card>

          <Card padding="sm">
            <div className="text-xs text-cl-text-secondary flex items-center gap-1.5">
              <Server className="h-3.5 w-3.5 text-cl-primary-deep" />
              Registered Endpoints
            </div>
            <div className="text-lg font-bold text-cl-text-primary mt-1">
              {enabledEndpointsCount} / {endpoints.length} Active
            </div>
            <div className="text-[11px] text-cl-text-secondary">
              Configurable per workspace
            </div>
          </Card>

          <Card padding="sm">
            <div className="text-xs text-cl-text-secondary flex items-center gap-1.5">
              <ShieldAlert className="h-3.5 w-3.5 text-cl-warning" />
              Recent Gateway Errors
            </div>
            <div className="text-lg font-bold text-cl-text-primary mt-1">
              {recentErrors.length}
            </div>
            <div className="text-[11px] text-cl-text-secondary">
              HTTP status ≥ 400
            </div>
          </Card>
        </div>

        {/* Sub-Navigation */}
        <div className="flex flex-wrap items-center gap-1.5 border-b border-cl-border pb-2">
          {(
            [
              { id: 'overview', label: 'Services Overview', icon: Server },
              { id: 'endpoints', label: `API Endpoints (${endpoints.length})`, icon: Terminal },
              { id: 'workers', label: 'Integration Services', icon: Cpu },
              { id: 'env', label: 'Environment Config', icon: Sliders },
              { id: 'diagnostics', label: 'Logs & Diagnostics', icon: Activity },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`inline-flex items-center gap-1.5 h-8 px-3 rounded-md text-xs font-medium cursor-pointer transition-colors ${
                  tab === item.id
                    ? 'bg-cl-primary-10 text-cl-primary-deep'
                    : 'text-cl-text-secondary hover:text-cl-text-primary'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {item.label}
              </button>
            );
          })}
        </div>

        {/* Tab: Overview */}
        {tab === 'overview' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {serviceMatrix
              .filter((svc) => svc.status !== 'unavailable_on_spark')
              .map((svc) => {
                const badge = getRuntimeStatusBadge(svc.status);
                const view = presentServiceCard(svc);
                return (
                  <Card key={svc.id} padding="md" className="space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="text-sm font-semibold text-cl-text-primary">{view.name}</div>
                        <div className="text-[11px] text-cl-text-secondary">{view.layer}</div>
                      </div>
                      <Badge variant={badge.variant}>{badge.label}</Badge>
                    </div>
                    <p className="text-xs text-cl-text-secondary leading-relaxed">{view.details}</p>
                    {svc.endpointUrl && (
                      <div className="font-mono text-[11px] bg-cl-bg px-2.5 py-1.5 rounded border border-cl-border truncate">
                        {svc.endpointUrl}
                      </div>
                    )}
                  </Card>
                );
              })}
          </div>
        )}

        {/* Tab: Endpoints */}
        {tab === 'endpoints' && (
          <Card>
            <CardHeader>
              <CardTitle>Registered Workspace API Endpoints</CardTitle>
              <CardDescription>
                Inspect supported routes, required permission scopes, and enable/disable endpoint
                execution without exposing unsafe browser code execution.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-cl-border text-cl-text-secondary">
                    <tr>
                      <th className="py-2 pr-3 font-medium">Endpoint</th>
                      <th className="py-2 px-3 font-medium">Backing Service</th>
                      <th className="py-2 px-3 font-medium">Scope</th>
                      <th className="py-2 px-3 font-medium">Calls / Errs</th>
                      <th className="py-2 px-3 font-medium">Status</th>
                      {canManageBackend && <th className="py-2 pl-3 font-medium">Control</th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-cl-border">
                    {endpoints.map((ep) => (
                      <tr key={ep.id} className="align-top">
                        <td className="py-3 pr-3">
                          <div className="flex items-center gap-2 font-mono font-semibold text-cl-text-primary">
                            <Badge variant="outline">{ep.method}</Badge>
                            {ep.path}
                          </div>
                          <p className="text-[11px] text-cl-text-secondary mt-1 max-w-md">
                            {ep.description}
                          </p>
                        </td>
                        <td className="py-3 px-3 text-cl-text-secondary">{ep.backingEntity}</td>
                        <td className="py-3 px-3 font-mono text-cl-primary-deep">
                          {ep.requiredScope}
                        </td>
                        <td className="py-3 px-3 font-mono text-cl-text-secondary">
                          {ep.totalCalls} / {ep.errorCount}
                        </td>
                        <td className="py-3 px-3">
                          <Badge variant={ep.enabled ? 'success' : 'error'}>
                            {ep.enabled ? 'Enabled' : 'Disabled'}
                          </Badge>
                        </td>
                        {canManageBackend && (
                          <td className="py-3 pl-3">
                            <Button
                              size="sm"
                              variant={ep.enabled ? 'outline' : 'secondary'}
                              loading={togglingId === ep.id}
                              disabled={Boolean(rulesNotice)}
                              onClick={() => void handleToggleEndpoint(ep)}
                            >
                              {ep.enabled ? 'Disable' : 'Enable'}
                            </Button>
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>
        )}

        {/* Tab: Integration Services */}
        {tab === 'workers' && (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {serviceMatrix
              .filter((s) => s.layer === 'Cloudflare Free Worker')
              .map((worker) => {
                const badge = getRuntimeStatusBadge(worker.status);
                const view = presentServiceCard(worker);
                return (
                  <Card key={worker.id} padding="md" className="space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="font-semibold text-sm text-cl-text-primary">
                        {view.name}
                      </div>
                      <Badge variant={badge.variant}>{badge.label}</Badge>
                    </div>
                    <p className="text-xs text-cl-text-secondary">{view.details}</p>
                    <div className="font-mono text-[11px] bg-cl-bg px-2.5 py-2 rounded border border-cl-border break-all">
                      {worker.endpointUrl ?? 'Not configured'}
                    </div>
                  </Card>
                );
              })}
          </div>
        )}

        {/* Tab: Environment Config */}
        {tab === 'env' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <Card className="lg:col-span-7 space-y-4">
              <CardHeader>
                <CardTitle>Workspace Environment &amp; Integration Configuration</CardTitle>
                <CardDescription>
                  Stores public configuration values and integration URLs only. Sensitive keys and
                  credentials are automatically blocked.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <Select
                    label="Environment Label"
                    value={envLabel}
                    disabled={!canManageBackend}
                    onChange={(e) => setEnvLabel(e.target.value as BackendEnvironmentLabel)}
                    options={[
                      { value: 'development', label: 'Development' },
                      { value: 'staging', label: 'Staging' },
                      { value: 'production', label: 'Production' },
                    ]}
                  />
                  <Input
                    label="Analytics Event Retention (Days)"
                    type="number"
                    min={7}
                    max={365}
                    disabled={!canManageBackend}
                    value={retentionDays}
                    onChange={(e) => setRetentionDays(e.target.value)}
                  />
                </div>

                <Input
                  label="Platform Gateway Worker Base URL (Public)"
                  placeholder="https://craftline-platform-gateway.your-subdomain.workers.dev"
                  disabled={!canManageBackend}
                  value={gatewayBaseUrl}
                  onChange={(e) => setGatewayBaseUrl(e.target.value)}
                  hint="Overrides NEXT_PUBLIC_PLATFORM_GATEWAY_URL for this workspace."
                />

                <label className="flex items-center gap-2 text-xs text-cl-text-primary cursor-pointer">
                  <input
                    type="checkbox"
                    disabled={!canManageBackend}
                    checked={consentDefault}
                    onChange={(e) => setConsentDefault(e.target.checked)}
                  />
                  Require explicit cookie/analytics consent by default for new site embeds
                </label>

                <div className="space-y-2 pt-2 border-t border-cl-border">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-cl-text-primary">
                      Public Key-Value Variables
                    </span>
                    {canManageBackend && (
                      <Button
                        size="sm"
                        variant="outline"
                        icon={<Plus className="h-3.5 w-3.5" />}
                        onClick={() =>
                          setPublicVarRows((prev) => [...prev, { key: '', value: '' }])
                        }
                      >
                        Add Variable
                      </Button>
                    )}
                  </div>
                  {publicVarRows.length === 0 ? (
                    <p className="text-xs text-cl-text-secondary">
                      No custom public environment variables configured.
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {publicVarRows.map((row, idx) => (
                        <div key={idx} className="flex items-center gap-2">
                          <input
                            type="text"
                            placeholder="PUBLIC_VAR_KEY"
                            disabled={!canManageBackend}
                            value={row.key}
                            onChange={(e) =>
                              setPublicVarRows((prev) =>
                                prev.map((r, i) => (i === idx ? { ...r, key: e.target.value } : r))
                              )
                            }
                            className="h-8 flex-1 rounded border border-cl-border bg-cl-bg px-2.5 text-xs font-mono"
                          />
                          <input
                            type="text"
                            placeholder="Public value"
                            disabled={!canManageBackend}
                            value={row.value}
                            onChange={(e) =>
                              setPublicVarRows((prev) =>
                                prev.map((r, i) => (i === idx ? { ...r, value: e.target.value } : r))
                              )
                            }
                            className="h-8 flex-1 rounded border border-cl-border bg-cl-bg px-2.5 text-xs"
                          />
                          {canManageBackend && (
                            <button
                              type="button"
                              onClick={() =>
                                setPublicVarRows((prev) => prev.filter((_, i) => i !== idx))
                              }
                              className="p-1.5 rounded text-cl-error hover:bg-cl-error-10 cursor-pointer"
                              aria-label="Remove variable"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {canManageBackend && (
                  <div className="flex justify-end pt-2">
                    <Button
                      variant="primary"
                      icon={<Save className="h-4 w-4" />}
                      loading={savingConfig}
                      disabled={Boolean(rulesNotice)}
                      onClick={() => void handleSaveConfig()}
                    >
                      Save Public Config
                    </Button>
                  </div>
                )}
              </CardContent>
            </Card>

            <Card className="lg:col-span-5 space-y-3">
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <Lock className="h-4 w-4 text-cl-warning" />
                  Credential Security Policy
                </CardTitle>
                <CardDescription>
                  Keep private credentials and service tokens out of browser configuration fields.
                </CardDescription>
              </CardHeader>
              <CardContent className="text-xs text-cl-text-secondary leading-relaxed">
                Store API gateway URLs and non-sensitive settings here. Private server secrets must
                be configured securely on the server side only.
              </CardContent>
            </Card>
          </div>
        )}

        {/* Tab: Logs & Diagnostics */}
        {tab === 'diagnostics' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <Card>
              <CardHeader>
                <div className="flex items-center justify-between">
                  <CardTitle className="text-base">Health Check History</CardTitle>
                  <Button
                    size="sm"
                    variant="outline"
                    loading={runningDiag}
                    onClick={() => void handleRunDiagnostics()}
                  >
                    Run Checks
                  </Button>
                </div>
                <CardDescription>
                  Timed connectivity checks across workspace services and configured endpoints.
                </CardDescription>
              </CardHeader>
              <CardContent>
                {diagnostics.length === 0 ? (
                  <p className="text-xs text-cl-text-secondary py-4 text-center">
                    Click &ldquo;Run Checks&rdquo; to inspect service health.
                  </p>
                ) : (
                  <div className="divide-y divide-cl-border max-h-96 overflow-y-auto text-xs">
                    {diagnostics.map((d) => (
                      <div key={d.id} className="py-2.5 space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-cl-text-primary">
                            {d.serviceName}
                          </span>
                          <Badge
                            variant={
                              d.status === 'healthy'
                                ? 'success'
                                : d.status === 'degraded'
                                  ? 'warning'
                                  : 'default'
                            }
                          >
                            {d.status} ({d.latencyMs}ms)
                          </Badge>
                        </div>
                        <p className="text-cl-text-secondary">{d.summary}</p>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-base">Recent Sanitized Request Failures</CardTitle>
                <CardDescription>
                  HTTP 4xx/5xx gateway responses (stack traces & auth credentials omitted).
                </CardDescription>
              </CardHeader>
              <CardContent>
                {recentErrors.length === 0 ? (
                  <p className="text-xs text-cl-text-secondary py-4 text-center">
                    No failed API gateway requests recorded.
                  </p>
                ) : (
                  <div className="divide-y divide-cl-border max-h-96 overflow-y-auto text-xs">
                    {recentErrors.map((err) => (
                      <div key={err.id} className="py-2.5 flex items-center justify-between gap-2">
                        <div>
                          <div className="font-mono font-semibold text-cl-text-primary">
                            {err.method} {err.endpoint}
                          </div>
                          <div className="text-cl-text-secondary">
                            Code: {err.errorCode || 'http_error'} • Key: {err.keyPrefix}
                          </div>
                        </div>
                        <Badge variant="error">HTTP {err.statusCode}</Badge>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        )}

      </div>
    </PlatformShell>
  );
}
