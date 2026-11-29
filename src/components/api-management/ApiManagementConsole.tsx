'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  BookOpen,
  Check,
  Copy,
  KeyRound,
  Plus,
  RefreshCw,
  RotateCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Terminal,
  Trash2,
} from 'lucide-react';
import { PlatformShell } from '@/components/layout/platform-shell';
import { Badge, type BadgeVariant } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { EmptyState } from '@/components/feedback/empty-state';
import { ErrorState } from '@/components/feedback/error-state';
import { LoadingScreen } from '@/components/feedback/loading-screen';
import { useToast } from '@/components/feedback/toast';
import { useAuth } from '@/lib/hooks/use-auth';
import { usePermissions } from '@/lib/hooks/use-permissions';
import { useWorkspace } from '@/lib/hooks/use-workspace';
import { ROUTES } from '@/lib/constants/routes';
import {
  API_ENDPOINT_DOCS,
  API_SCOPE_DEFINITIONS,
  type ApiEndpointDocItem,
} from '@/lib/api-management/api-key-core';
import {
  createWorkspaceApiKey,
  getWorkspaceApiKeys,
  getWorkspaceApiLogs,
  revokeWorkspaceApiKey,
  rotateWorkspaceApiKey,
} from '@/lib/services/api-management-service';
import { getWorkspaceBackendConfig } from '@/lib/services/backend-service';
import type { ApiKeyRecord, ApiLogRecord, ApiScopeId } from '@/lib/types/platform-modules';

type ApiTab = 'keys' | 'docs' | 'logs';

function getKeyStatusBadge(status: ApiKeyRecord['status']): { label: string; variant: BadgeVariant } {
  if (status === 'active') return { label: 'Active', variant: 'success' };
  if (status === 'expired') return { label: 'Expired', variant: 'warning' };
  return { label: 'Revoked', variant: 'error' };
}

function getHttpStatusBadge(code: number): BadgeVariant {
  if (code >= 200 && code < 300) return 'success';
  if (code === 429) return 'warning';
  if (code >= 400) return 'error';
  return 'default';
}

export function ApiManagementConsole() {
  const { user } = useAuth();
  const { currentOrganization, currentWorkspace } = useWorkspace();
  const { can } = usePermissions();
  const { addToast } = useToast();

  const workspaceId = currentWorkspace?.id ?? '';
  const organizationId = currentOrganization?.id ?? currentWorkspace?.organizationId ?? '';
  const actorId = user?.uid ?? '';
  const canManageKeys = can('modules:configure');

  const [activeTab, setActiveTab] = useState<ApiTab>('keys');
  const [keys, setKeys] = useState<ApiKeyRecord[]>([]);
  const [logs, setLogs] = useState<ApiLogRecord[]>([]);
  const [gatewayUrl, setGatewayUrl] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [rulesNotice, setRulesNotice] = useState<string | null>(null);

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'revoked' | 'expired'>('all');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Key Creation & One-Time Secret Reveal state
  const [createOpen, setCreateOpen] = useState(false);
  const [newKeyName, setNewKeyName] = useState('');
  const [newKeyDesc, setNewKeyDesc] = useState('');
  const [newRateLimit, setNewRateLimit] = useState('60');
  const [expiryDays, setExpiryDays] = useState('90');
  const [selectedScopes, setSelectedScopes] = useState<ApiScopeId[]>([
    'customers:read',
    'leads:read',
  ]);
  const [creatingKey, setCreatingKey] = useState(false);
  const [revealedSecretOnce, setRevealedSecretOnce] = useState<{
    name: string;
    rawKeyOnce: string;
  } | null>(null);

  const [rotatingId, setRotatingId] = useState<string | null>(null);
  const [revokeTarget, setRevokeTarget] = useState<ApiKeyRecord | null>(null);
  const [revoking, setRevoking] = useState(false);

  const [selectedDocEndpoint, setSelectedDocEndpoint] = useState<ApiEndpointDocItem>(
    API_ENDPOINT_DOCS[0]
  );

  const fetchBundle = useCallback(async () => {
    if (!workspaceId) return null;
    const [keyList, logList, backendCfg] = await Promise.all([
      getWorkspaceApiKeys(workspaceId),
      getWorkspaceApiLogs(workspaceId).catch(() => [] as ApiLogRecord[]),
      getWorkspaceBackendConfig(workspaceId).catch(() => null),
    ]);
    return { keyList, logList, backendCfg };
  }, [workspaceId]);

  const refreshData = useCallback(async () => {
    if (!workspaceId) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetchBundle();
      if (res) {
        setKeys(res.keyList);
        setLogs(res.logList);
        setGatewayUrl(
          res.backendCfg?.gatewayBaseUrl ||
            process.env.NEXT_PUBLIC_PLATFORM_GATEWAY_URL?.trim() ||
            ''
        );
        setRulesNotice(null);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to load API Management data.';
      if (msg.toLowerCase().includes('permission') || msg.toLowerCase().includes('insufficient')) {
        setRulesNotice(
          'Live Firestore apiKeys rules in firestore.rules are local-only (not deployed yet). Key generation and logs are disabled until rules deploy or Emulators run; Interactive API Documentation & Rate Limit Specs remain available.'
        );
        setActiveTab('docs');
        setError(null);
      } else {
        setError(msg);
      }
    } finally {
      setLoading(false);
    }
  }, [workspaceId, fetchBundle]);

  useEffect(() => {
    if (!workspaceId) return;
    let active = true;
    fetchBundle()
      .then((res) => {
        if (!active || !res) return;
        setKeys(res.keyList);
        setLogs(res.logList);
        setGatewayUrl(
          res.backendCfg?.gatewayBaseUrl ||
            process.env.NEXT_PUBLIC_PLATFORM_GATEWAY_URL?.trim() ||
            ''
        );
        setRulesNotice(null);
        setError(null);
        setLoading(false);
      })
      .catch((err) => {
        if (!active) return;
        const msg = err instanceof Error ? err.message : 'Unable to load API Management data.';
        if (msg.toLowerCase().includes('permission') || msg.toLowerCase().includes('insufficient')) {
          setRulesNotice(
            'Live Firestore apiKeys rules in firestore.rules are local-only (not deployed yet). Key generation and logs are disabled until rules deploy or Emulators run; Interactive API Documentation & Rate Limit Specs remain available.'
          );
          setActiveTab('docs');
          setError(null);
        } else {
          setError(msg);
        }
        setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [workspaceId, fetchBundle]);

  const metrics = useMemo(() => {
    const active = keys.filter((k) => k.status === 'active').length;
    const revoked = keys.filter((k) => k.status !== 'active').length;
    const totalRequests = keys.reduce((s, k) => s + k.totalRequests, 0);
    const todayPrefix = new Date().toISOString().slice(0, 10);
    const reqToday = logs.filter((l) => l.timestamp.toISOString().slice(0, 10) === todayPrefix).length;
    const errorCount = logs.filter((l) => l.statusCode >= 400).length;
    const errorRate = logs.length > 0 ? Math.round((errorCount / logs.length) * 1000) / 10 : 0;
    return { total: keys.length, active, revoked, totalRequests, reqToday, errorCount, errorRate };
  }, [keys, logs]);

  const filteredKeys = useMemo(() => {
    const q = search.trim().toLowerCase();
    return keys.filter((k) => {
      const matchStatus = statusFilter === 'all' || k.status === statusFilter;
      const matchSearch =
        !q ||
        k.name.toLowerCase().includes(q) ||
        k.keyPrefix.toLowerCase().includes(q) ||
        k.scopes.some((s) => s.toLowerCase().includes(q));
      return matchStatus && matchSearch;
    });
  }, [keys, search, statusFilter]);

  const handleCopy = async (key: string, val: string) => {
    try {
      await navigator.clipboard.writeText(val);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey((c) => (c === key ? null : c)), 1800);
      addToast('success', 'Copied to clipboard.');
    } catch {
      addToast('error', 'Unable to copy to clipboard.');
    }
  };

  const toggleScope = (scopeId: ApiScopeId) => {
    setSelectedScopes((prev) =>
      prev.includes(scopeId) ? prev.filter((s) => s !== scopeId) : [...prev, scopeId]
    );
  };

  const handleCreateKey = async () => {
    if (!workspaceId || !organizationId || !actorId) return;
    setCreatingKey(true);
    try {
      const daysNum = Number(expiryDays);
      const expiresAt =
        daysNum > 0 ? new Date(Date.now() + daysNum * 86_400_000) : null;
      const { record, rawKeyOnce } = await createWorkspaceApiKey({
        organizationId,
        workspaceId,
        name: newKeyName,
        description: newKeyDesc,
        scopes: selectedScopes,
        rateLimitPerMinute: Number(newRateLimit) || 60,
        expiresAt,
        actorId,
      });
      setKeys((prev) => [record, ...prev]);
      setCreateOpen(false);
      setNewKeyName('');
      setNewKeyDesc('');
      setRevealedSecretOnce({ name: record.name, rawKeyOnce });
      addToast('success', `Generated API key "${record.name}" (SHA-256 hash stored).`);
    } catch (err) {
      addToast('error', err instanceof Error ? err.message : 'Unable to generate API key.');
    } finally {
      setCreatingKey(false);
    }
  };

  const handleRotateKey = async (existing: ApiKeyRecord) => {
    if (!actorId) return;
    setRotatingId(existing.id);
    try {
      const { record, rawKeyOnce } = await rotateWorkspaceApiKey({ existing, actorId });
      setKeys((prev) => [
        record,
        ...prev.map((k) => (k.id === existing.id ? { ...k, status: 'revoked' as const } : k)),
      ]);
      setRevealedSecretOnce({ name: `${record.name} (Rotated)`, rawKeyOnce });
      addToast('success', `Rotated key "${existing.name}" and revoked previous digest.`);
    } catch (err) {
      addToast('error', err instanceof Error ? err.message : 'Failed to rotate API key.');
    } finally {
      setRotatingId(null);
    }
  };

  const handleConfirmRevoke = async () => {
    if (!revokeTarget || !actorId) return;
    setRevoking(true);
    try {
      await revokeWorkspaceApiKey({ keyId: revokeTarget.id, actorId });
      setKeys((prev) =>
        prev.map((k) =>
          k.id === revokeTarget.id ? { ...k, status: 'revoked' as const, revokedAt: new Date() } : k
        )
      );
      addToast('success', `Revoked API key "${revokeTarget.name}".`);
      setRevokeTarget(null);
    } catch (err) {
      addToast('error', err instanceof Error ? err.message : 'Unable to revoke API key.');
    } finally {
      setRevoking(false);
    }
  };

  const effectiveBaseUrl = gatewayUrl || 'https://YOUR-PLATFORM-GATEWAY.workers.dev';
  const curlSnippet = `curl -X ${selectedDocEndpoint.method} "${effectiveBaseUrl}${selectedDocEndpoint.path}${selectedDocEndpoint.queryParams ?? ''}" \\\n  -H "Authorization: Bearer cl_live_YOUR_API_SECRET" \\\n  -H "Content-Type: application/json"${
    selectedDocEndpoint.requestBodyExample
      ? ` \\\n  -d '${selectedDocEndpoint.requestBodyExample.replace(/\n\s*/g, ' ')}'`
      : ''
  }`;

  if (loading) {
    return (
      <PlatformShell>
        <LoadingScreen message="Loading API keys and request telemetry…" />
      </PlatformShell>
    );
  }

  if (error) {
    return (
      <PlatformShell>
        <ErrorState title="Unable to Load API Management" message={error} onRetry={() => void refreshData()} />
      </PlatformShell>
    );
  }

  return (
    <PlatformShell>
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-6 overflow-x-hidden">
        {/* Header */}
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2.5 flex-wrap">
              <h1 className="text-2xl font-bold tracking-tight text-cl-text-primary">
                API Management
              </h1>
              <Badge variant="primary">SHA-256 Hashed Keys • Spark Gateway</Badge>
            </div>
            <p className="text-sm text-cl-text-secondary">
              Issue cryptographically random API keys with scoped ERP permissions, verify requests
              server-side, and inspect sanitized telemetry.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              icon={<RefreshCw className="h-3.5 w-3.5" />}
              onClick={() => void refreshData()}
            >
              Refresh
            </Button>
            {canManageKeys && (
              <Button
                variant="primary"
                size="sm"
                icon={<Plus className="h-3.5 w-3.5" />}
                disabled={Boolean(rulesNotice)}
                title={rulesNotice ? 'Deploy local firestore.rules to manage live API keys' : undefined}
                onClick={() => setCreateOpen(true)}
              >
                Generate API Key
              </Button>
            )}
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

        {/* One-time Secret Reveal Banner (ONLY in memory right after create/rotate) */}
        {revealedSecretOnce && (
          <Card padding="md" className="border-cl-warning bg-cl-warning-10/35 space-y-3">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-2.5">
                <ShieldAlert className="h-5 w-5 text-cl-warning shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <div className="text-sm font-bold text-cl-text-primary">
                    Save Your Secret API Key Now — {revealedSecretOnce.name}
                  </div>
                  <p className="text-xs text-cl-text-secondary">
                    For security, Craftline stores only a cryptographic SHA-256 hash and NEVER saves
                    raw secrets in Firestore. Once you dismiss this notice, the full key cannot be
                    retrieved again.
                  </p>
                </div>
              </div>
              <Button
                size="sm"
                variant="outline"
                onClick={() => setRevealedSecretOnce(null)}
              >
                I Have Saved It
              </Button>
            </div>
            <div className="flex items-center justify-between gap-2 bg-cl-surface border border-cl-border rounded-lg px-3 py-2 font-mono text-xs break-all">
              <span>{revealedSecretOnce.rawKeyOnce}</span>
              <Button
                size="sm"
                variant="secondary"
                icon={
                  copiedKey === 'once-secret' ? (
                    <Check className="h-3.5 w-3.5" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )
                }
                onClick={() => void handleCopy('once-secret', revealedSecretOnce.rawKeyOnce)}
              >
                Copy Secret
              </Button>
            </div>
          </Card>
        )}

        {/* KPI Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
          <Card padding="sm">
            <div className="text-xs text-cl-text-secondary">Total Keys</div>
            <div className="text-2xl font-bold text-cl-text-primary mt-1">{metrics.total}</div>
          </Card>
          <Card padding="sm">
            <div className="text-xs text-cl-text-secondary">Active Keys</div>
            <div className="text-2xl font-bold text-cl-success mt-1">{metrics.active}</div>
          </Card>
          <Card padding="sm">
            <div className="text-xs text-cl-text-secondary">Revoked / Expired</div>
            <div className="text-2xl font-bold text-cl-text-primary mt-1">{metrics.revoked}</div>
          </Card>
          <Card padding="sm">
            <div className="text-xs text-cl-text-secondary">API Usage / Today</div>
            <div className="text-2xl font-bold text-cl-text-primary mt-1">
              {metrics.totalRequests.toLocaleString()}
              <span className="text-xs font-normal text-cl-text-secondary ml-1.5">
                ({metrics.reqToday} today)
              </span>
            </div>
          </Card>
          <Card padding="sm">
            <div className="text-xs text-cl-text-secondary">Recent Error Rate</div>
            <div className="text-2xl font-bold text-cl-text-primary mt-1">
              {metrics.errorRate}%
              <span className="text-xs font-normal text-cl-text-secondary ml-1.5">
                ({metrics.errorCount} errs)
              </span>
            </div>
          </Card>
        </div>

        {/* Navigation Tabs */}
        <div className="flex items-center gap-2 border-b border-cl-border pb-2">
          {(
            [
              { id: 'keys', label: 'API Keys', icon: KeyRound },
              { id: 'docs', label: 'Interactive Docs & Rate Limits', icon: BookOpen },
              { id: 'logs', label: `Sanitized Request Logs (${logs.length})`, icon: Terminal },
            ] as const
          ).map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveTab(t.id)}
                className={`inline-flex items-center gap-1.5 h-8 px-3 rounded-md text-xs font-medium cursor-pointer transition-colors ${
                  activeTab === t.id
                    ? 'bg-cl-primary-10 text-cl-primary-deep'
                    : 'text-cl-text-secondary hover:text-cl-text-primary'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {t.label}
              </button>
            );
          })}
        </div>

        {/* Tab 1: Keys */}
        {activeTab === 'keys' && (
          <div className="space-y-4">
            <div className="flex flex-col sm:flex-row gap-3">
              <div className="relative flex-1 max-w-md">
                <Search className="h-4 w-4 text-cl-text-secondary absolute left-3 top-2.5" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search by key name, prefix, or scope…"
                  className="h-9 w-full rounded-[var(--cl-radius-md)] border border-cl-border bg-cl-surface pl-9 pr-3 text-sm"
                />
              </div>
              <div className="w-full sm:w-48">
                <Select
                  aria-label="Filter API keys by status"
                  value={statusFilter}
                  onChange={(e) =>
                    setStatusFilter(e.target.value as 'all' | 'active' | 'revoked' | 'expired')
                  }
                  options={[
                    { value: 'all', label: 'All Key States' },
                    { value: 'active', label: 'Active Only' },
                    { value: 'revoked', label: 'Revoked Only' },
                    { value: 'expired', label: 'Expired Only' },
                  ]}
                />
              </div>
            </div>

            {filteredKeys.length === 0 ? (
              <Card>
                <EmptyState
                  icon={KeyRound}
                  title="No API keys match your filter"
                  description="Generate a scoped SHA-256 hashed API key to authenticate external integrations against your workspace CRM & WebStudio endpoints."
                  actionLabel={canManageKeys ? 'Generate API Key' : undefined}
                  onAction={canManageKeys ? () => setCreateOpen(true) : undefined}
                />
              </Card>
            ) : (
              <div className="space-y-3">
                {filteredKeys.map((k) => {
                  const badge = getKeyStatusBadge(k.status);
                  return (
                    <Card key={k.id} padding="md" className="space-y-3">
                      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                        <div className="space-y-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-semibold text-cl-text-primary">{k.name}</span>
                            <code className="px-2 py-0.5 rounded bg-cl-bg border border-cl-border font-mono text-xs text-cl-text-primary">
                              {k.keyPrefix}
                            </code>
                            <Badge variant={badge.variant}>{badge.label}</Badge>
                            <Badge variant="outline">{k.rateLimitPerMinute} req/min</Badge>
                          </div>
                          {k.description && (
                            <p className="text-xs text-cl-text-secondary">{k.description}</p>
                          )}
                          <div className="flex flex-wrap gap-1.5 pt-1">
                            {k.scopes.map((s) => (
                              <span
                                key={s}
                                className="px-2 py-0.5 rounded bg-cl-primary-10/60 text-cl-primary-deep font-mono text-[11px]"
                              >
                                {s}
                              </span>
                            ))}
                          </div>
                        </div>

                        {canManageKeys && k.status === 'active' && (
                          <div className="flex items-center gap-2 shrink-0">
                            <Button
                              size="sm"
                              variant="outline"
                              icon={<RotateCw className="h-3.5 w-3.5" />}
                              loading={rotatingId === k.id}
                              onClick={() => void handleRotateKey(k)}
                            >
                              Rotate
                            </Button>
                            <Button
                              size="sm"
                              variant="ghost"
                              className="text-cl-error hover:bg-cl-error-10 hover:text-cl-error"
                              icon={<Trash2 className="h-3.5 w-3.5" />}
                              onClick={() => setRevokeTarget(k)}
                            >
                              Revoke
                            </Button>
                          </div>
                        )}
                      </div>

                      <div className="pt-2 border-t border-cl-border flex flex-wrap gap-x-5 gap-y-1 text-[11px] text-cl-text-secondary">
                        <span>Total calls: {k.totalRequests.toLocaleString()}</span>
                        <span>
                          Created: {k.createdAt.toLocaleDateString()}
                        </span>
                        <span>
                          Expires: {k.expiresAt ? k.expiresAt.toLocaleDateString() : 'Never'}
                        </span>
                        <span>
                          Last used:{' '}
                          {k.lastUsedAt ? k.lastUsedAt.toLocaleString() : 'Never used yet'}
                        </span>
                      </div>
                    </Card>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Tab 2: Interactive Docs & Spark Rate Limiting */}
        {activeTab === 'docs' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <div className="lg:col-span-5 space-y-3">
              <Card padding="sm" className="space-y-2">
                <div className="text-xs font-semibold uppercase tracking-wider text-cl-text-secondary">
                  Base Gateway URL & Auth
                </div>
                <div className="font-mono text-xs bg-cl-bg p-2.5 rounded border border-cl-border break-all">
                  {effectiveBaseUrl}
                </div>
                {!gatewayUrl && (
                  <p className="text-[11px] text-cl-warning">
                    Deploy <code>workers/platform-gateway</code> free on Cloudflare and configure it in{' '}
                    <Link href={ROUTES.BACKEND.ROOT} className="underline font-medium">
                      Backend Management
                    </Link>{' '}
                    to activate HTTP calls.
                  </p>
                )}
                <div className="text-[11px] text-cl-text-secondary">
                  Send header <code>Authorization: Bearer cl_live_...</code> or{' '}
                  <code>X-API-Key: cl_live_...</code>. Keys are hashed with SHA-256 and verified
                  strictly server-side by the gateway.
                </div>
              </Card>

              <Card padding="sm" className="space-y-1.5">
                <div className="text-xs font-semibold uppercase tracking-wider text-cl-text-secondary mb-1">
                  Available Endpoints ({API_ENDPOINT_DOCS.length})
                </div>
                <div className="space-y-1 max-h-96 overflow-y-auto">
                  {API_ENDPOINT_DOCS.map((ep) => (
                    <button
                      key={ep.endpointKey}
                      type="button"
                      onClick={() => setSelectedDocEndpoint(ep)}
                      className={`w-full text-left px-2.5 py-2 rounded-lg text-xs flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                        selectedDocEndpoint.endpointKey === ep.endpointKey
                          ? 'bg-cl-primary-10 text-cl-primary-deep font-semibold'
                          : 'hover:bg-cl-bg text-cl-text-primary'
                      }`}
                    >
                      <span className="flex items-center gap-2 truncate">
                        <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-cl-border/45">
                          {ep.method}
                        </span>
                        <span className="font-mono truncate">{ep.path}</span>
                      </span>
                      <Badge
                        variant={
                          ep.sparkStatus === 'live_crm_backed' ? 'success' : 'default'
                        }
                      >
                        {ep.sparkStatus === 'live_crm_backed' ? 'CRM Live' : '501 Planned'}
                      </Badge>
                    </button>
                  ))}
                </div>
              </Card>

              <Card padding="sm" className="border-cl-warning/40 bg-cl-warning-10/25 space-y-1.5 text-xs">
                <div className="font-semibold text-cl-text-primary flex items-center gap-1.5">
                  <ShieldCheck className="h-4 w-4 text-cl-warning" />
                  Spark Rate Limiting Architecture (MVP)
                </div>
                <p className="text-cl-text-secondary leading-relaxed">
                  The free gateway enforces a two-stage limiter: (1) zero-write in-memory Cloudflare
                  isolate burst limit, plus (2) a fixed-minute Firestore <code>apiRateLimits</code>{' '}
                  document check (~1 write/sec contention ceiling on Spark). High-concurrency
                  distributed rate limiting in production recommends Cloudflare Rate Limiting or
                  Redis/Upstash.
                </p>
              </Card>
            </div>

            <div className="lg:col-span-7 space-y-4">
              <Card>
                <CardHeader>
                  <div className="flex items-center justify-between flex-wrap gap-2">
                    <div className="flex items-center gap-2">
                      <Badge variant="primary">{selectedDocEndpoint.method}</Badge>
                      <code className="font-mono text-sm font-bold text-cl-text-primary">
                        {selectedDocEndpoint.path}
                      </code>
                    </div>
                    <Badge variant="outline">Scope: {selectedDocEndpoint.requiredScope}</Badge>
                  </div>
                  <CardDescription>{selectedDocEndpoint.description}</CardDescription>
                </CardHeader>
                <CardContent className="space-y-4 text-xs">
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between font-medium text-cl-text-primary">
                      <span>Copyable Request Example</span>
                      <button
                        type="button"
                        onClick={() => void handleCopy('curl-ex', curlSnippet)}
                        className="inline-flex items-center gap-1 text-cl-primary-deep hover:underline cursor-pointer"
                      >
                        {copiedKey === 'curl-ex' ? (
                          <>
                            <Check className="h-3.5 w-3.5" /> Copied
                          </>
                        ) : (
                          <>
                            <Copy className="h-3.5 w-3.5" /> Copy curl
                          </>
                        )}
                      </button>
                    </div>
                    <pre className="p-3 rounded-lg bg-cl-bg border border-cl-border font-mono text-[11px] overflow-x-auto">
                      {curlSnippet}
                    </pre>
                  </div>

                  {selectedDocEndpoint.requestBodyExample && (
                    <div className="space-y-1">
                      <div className="font-medium text-cl-text-primary">Request Body (JSON)</div>
                      <pre className="p-3 rounded-lg bg-cl-bg border border-cl-border font-mono text-[11px] overflow-x-auto">
                        {selectedDocEndpoint.requestBodyExample}
                      </pre>
                    </div>
                  )}

                  <div className="space-y-1">
                    <div className="font-medium text-cl-text-primary">JSON Response Example</div>
                    <pre className="p-3 rounded-lg bg-cl-bg border border-cl-border font-mono text-[11px] overflow-x-auto">
                      {selectedDocEndpoint.responseExample}
                    </pre>
                  </div>

                  <div className="space-y-1">
                    <div className="font-medium text-cl-text-primary">Standard Error Codes</div>
                    <div className="grid grid-cols-2 gap-1.5 text-[11px] text-cl-text-secondary">
                      <div><code>401</code> Missing, invalid, or revoked API key</div>
                      <div><code>403</code> Insufficient permission scope or disabled route</div>
                      <div><code>429</code> Per-key minute rate limit exceeded</div>
                      <div><code>501</code> Reserved ERP module (e.g. Products/Inventory)</div>
                    </div>
                  </div>
                </CardContent>
              </Card>
            </div>
          </div>
        )}

        {/* Tab 3: Sanitized Request Logs */}
        {activeTab === 'logs' && (
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Sanitized API Request Logs</CardTitle>
              <CardDescription>
                Captures endpoint, HTTP status, latency, and masked key prefix only. Authorization
                headers, raw secrets, and sensitive payloads are strictly excluded.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {logs.length === 0 ? (
                <p className="text-sm text-cl-text-secondary py-6 text-center">
                  No API gateway requests logged yet.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-cl-border text-cl-text-secondary">
                      <tr>
                        <th className="py-2 pr-3 font-medium">Method / Endpoint</th>
                        <th className="py-2 px-3 font-medium">Status</th>
                        <th className="py-2 px-3 font-medium">Latency</th>
                        <th className="py-2 px-3 font-medium">Key Prefix</th>
                        <th className="py-2 px-3 font-medium">Error Code</th>
                        <th className="py-2 pl-3 font-medium">Timestamp</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-cl-border">
                      {logs.map((log) => (
                        <tr key={log.id}>
                          <td className="py-2.5 pr-3 font-mono">
                            <span className="font-semibold mr-1.5">{log.method}</span>
                            {log.endpoint}
                          </td>
                          <td className="py-2.5 px-3">
                            <Badge variant={getHttpStatusBadge(log.statusCode)}>
                              {log.statusCode}
                            </Badge>
                          </td>
                          <td className="py-2.5 px-3 font-mono text-cl-text-secondary">
                            {log.responseTimeMs} ms
                          </td>
                          <td className="py-2.5 px-3 font-mono text-cl-text-secondary">
                            {log.keyPrefix}
                          </td>
                          <td className="py-2.5 px-3 font-mono text-cl-text-secondary">
                            {log.errorCode || '—'}
                          </td>
                          <td className="py-2.5 pl-3 text-cl-text-secondary">
                            {log.timestamp.toLocaleString()}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>
        )}
      </div>

      {/* Generate API Key Dialog */}
      <Dialog
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Generate Scoped API Key"
        description="Generates a cryptographically random secret client-side and saves only its SHA-256 hash."
        maxWidth="lg"
      >
        <div className="space-y-4">
          <Input
            label="Key Name"
            placeholder="e.g. Storefront Lead Sync"
            value={newKeyName}
            onChange={(e) => setNewKeyName(e.target.value)}
          />
          <Input
            label="Description"
            placeholder="What integration or service uses this key?"
            value={newKeyDesc}
            onChange={(e) => setNewKeyDesc(e.target.value)}
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input
              label="Rate Limit (requests / minute)"
              type="number"
              min={1}
              max={1000}
              value={newRateLimit}
              onChange={(e) => setNewRateLimit(e.target.value)}
            />
            <Select
              label="Expiration"
              value={expiryDays}
              onChange={(e) => setExpiryDays(e.target.value)}
              options={[
                { value: '30', label: '30 days' },
                { value: '90', label: '90 days' },
                { value: '365', label: '1 year' },
                { value: '0', label: 'No expiration' },
              ]}
            />
          </div>

          <div className="space-y-1.5">
            <div className="text-sm font-medium text-cl-text-primary">Permission Scopes</div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-52 overflow-y-auto p-2 rounded-lg border border-cl-border bg-cl-bg">
              {API_SCOPE_DEFINITIONS.map((sc) => (
                <label
                  key={sc.id}
                  className="flex items-start gap-2 text-xs p-1.5 rounded hover:bg-cl-surface cursor-pointer"
                >
                  <input
                    type="checkbox"
                    checked={selectedScopes.includes(sc.id)}
                    onChange={() => toggleScope(sc.id)}
                    className="mt-0.5"
                  />
                  <div>
                    <div className="font-mono font-semibold text-cl-text-primary">{sc.label}</div>
                    <div className="text-[11px] text-cl-text-secondary">{sc.description}</div>
                  </div>
                </label>
              ))}
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="primary"
              loading={creatingKey}
              disabled={!newKeyName.trim() || selectedScopes.length === 0}
              onClick={() => void handleCreateKey()}
            >
              Generate Secret Key
            </Button>
          </div>
        </div>
      </Dialog>

      {/* Revoke Confirmation Dialog */}
      <Dialog
        open={Boolean(revokeTarget)}
        onClose={() => setRevokeTarget(null)}
        title="Revoke API Key"
        description={
          revokeTarget
            ? `Immediately block "${revokeTarget.name}" (${revokeTarget.keyPrefix})?`
            : undefined
        }
      >
        <div className="space-y-4">
          <div className="rounded-lg border border-cl-error/40 bg-cl-error-10/30 p-3 text-xs text-cl-text-secondary flex items-start gap-2">
            <AlertTriangle className="h-4 w-4 text-cl-error shrink-0 mt-0.5" />
            <span>
              Revoking an API key immediately rejects any future gateway requests carrying that
              credential. This action cannot be undone.
            </span>
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setRevokeTarget(null)}>
              Cancel
            </Button>
            <Button variant="danger" loading={revoking} onClick={() => void handleConfirmRevoke()}>
              Revoke Key
            </Button>
          </div>
        </div>
      </Dialog>
    </PlatformShell>
  );
}
