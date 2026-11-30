'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  Activity,
  AlertCircle,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Copy,
  Download,
  ExternalLink,
  Globe,
  Layers,
  Lock,
  Plus,
  RefreshCw,
  Search,
  Server,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { PlatformShell } from '@/components/layout/platform-shell';
import { useTabStageTransition } from '@/components/layout/route-transition';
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
import { getWorkspaceBackendConfig } from '@/lib/services/backend-service';
import { getWorkspaceWebStudioAssets } from '@/lib/services/webstudio-assets-service';
import { getWorkspaceWebStudioProjects } from '@/lib/services/webstudio-service';
import {
  addCustomDomain,
  claimCraftlineSubdomain,
  ensureDefaultWebsiteSubdomain,
  getDomainVerificationLogs,
  getWorkspaceDomains,
  getWorkspaceSitePublications,
  inspectPublicDnsRecords,
  removeWebsiteDomain,
  setPrimaryWebsiteDomain,
  verifyDomainConnection,
  type DnsInspectorRecordType,
} from '@/lib/services/webstudio-domains-service';
import type { BackendEnvironmentConfig } from '@/lib/types/platform-modules';
import type { WebStudioProject } from '@/lib/types/webstudio';
import type {
  DomainLifecycleStatus,
  SslStatus,
  WebStudioDomain,
  WebStudioDomainVerification,
  WebStudioSitePublication,
} from '@/lib/types/webstudio-domain';
import { formatDateTime, formatRelativeTime } from '@/lib/utils/format';
import {
  normalizeSubdomainSlug,
  validateCraftlineSubdomain,
  validateCustomDomain,
} from '@/lib/webstudio/domain-validation';
import {
  buildRequiredDnsRecords,
  getHostingInfrastructureConfig,
} from '@/lib/webstudio/hosting-infra';
import { snapshotFromProject } from '@/lib/webstudio/project-serializer';
import { exportWebsiteBundle } from '@/lib/webstudio/website-exporter';

type HostingTab = 'overview' | 'sites' | 'domains' | 'ssl';

const TABS: { id: HostingTab; label: string; icon: typeof Server }[] = [
  { id: 'overview', label: 'Overview', icon: Server },
  { id: 'sites', label: 'Hosted Sites', icon: Layers },
  { id: 'domains', label: 'Domains & Routing', icon: Globe },
  { id: 'ssl', label: 'SSL & DNS Inspector', icon: ShieldCheck },
];

const DNS_RECORD_TYPES: { value: DnsInspectorRecordType; label: string }[] = [
  { value: 'A', label: 'A (IPv4 Address)' },
  { value: 'AAAA', label: 'AAAA (IPv6 Address)' },
  { value: 'CNAME', label: 'CNAME (Canonical Alias)' },
  { value: 'TXT', label: 'TXT (Verification & SPF)' },
  { value: 'MX', label: 'MX (Mail Routing)' },
  { value: 'NS', label: 'NS (Nameservers)' },
  { value: 'CAA', label: 'CAA (Certificate Authority)' },
];

function statusBadgeConfig(status: DomainLifecycleStatus): {
  label: string;
  variant: BadgeVariant;
} {
  switch (status) {
    case 'connected':
      return { label: 'Connected', variant: 'success' };
    case 'ownership_verification_pending':
      return { label: 'Verify Ownership', variant: 'warning' };
    case 'dns_configuration_pending':
      return { label: 'DNS Pending', variant: 'warning' };
    case 'ssl_provisioning_pending':
      return { label: 'SSL Pending', variant: 'primary' };
    case 'error':
      return { label: 'DNS Issue', variant: 'error' };
    case 'domain_added':
    default:
      return { label: 'Configured', variant: 'default' };
  }
}

function sslBadgeConfig(ssl: SslStatus): { label: string; variant: BadgeVariant } {
  switch (ssl) {
    case 'active':
      return { label: 'TLS Active', variant: 'success' };
    case 'pending':
      return { label: 'Provisioning', variant: 'primary' };
    case 'error':
      return { label: 'TLS Error', variant: 'error' };
    case 'not_provisioned':
    default:
      return { label: 'Not Provisioned', variant: 'default' };
  }
}

function parseHostingTab(raw: string | null): HostingTab {
  if (raw === 'sites' || raw === 'domains' || raw === 'ssl') return raw;
  return 'overview';
}

export function HostingConsole() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const activeTab = parseHostingTab(searchParams.get('tab'));
  const tabStageRef = useRef<HTMLDivElement>(null);

  useTabStageTransition(tabStageRef, activeTab);

  const { user } = useAuth();
  const { currentOrganization, currentWorkspace, workspaceModules } = useWorkspace();
  const { can } = usePermissions();
  const { addToast } = useToast();

  const workspaceId = currentWorkspace?.id ?? '';
  const organizationId = currentOrganization?.id ?? '';
  const canManage = can('modules:configure');
  const infra = useMemo(() => getHostingInfrastructureConfig(), []);

  const webStudioActive = useMemo(
    () => workspaceModules.some((m) => m.moduleId === 'website-studio' && m.isActive),
    [workspaceModules]
  );

  const [projects, setProjects] = useState<WebStudioProject[]>([]);
  const [domains, setDomains] = useState<WebStudioDomain[]>([]);
  const [publications, setPublications] = useState<WebStudioSitePublication[]>([]);
  const [logs, setLogs] = useState<WebStudioDomainVerification[]>([]);
  const [backendConfig, setBackendConfig] = useState<BackendEnvironmentConfig | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  // Site / Domain action states
  const [selectedSiteId, setSelectedSiteId] = useState<string>('');
  const [subdomainInput, setSubdomainInput] = useState('');
  const [makeSubdomainPrimary, setMakeSubdomainPrimary] = useState(false);
  const [claimingSubdomain, setClaimingSubdomain] = useState(false);

  const [customDomainInput, setCustomDomainInput] = useState('');
  const [addingCustom, setAddingCustom] = useState(false);

  const [provisioningSiteId, setProvisioningSiteId] = useState<string | null>(null);
  const [exportingSiteId, setExportingSiteId] = useState<string | null>(null);
  const [verifyingDomainId, setVerifyingDomainId] = useState<string | null>(null);
  const [primaryingDomainId, setPrimaryingDomainId] = useState<string | null>(null);
  const [expandedDnsId, setExpandedDnsId] = useState<string | null>(null);
  const [domainToDelete, setDomainToDelete] = useState<WebStudioDomain | null>(null);
  const [deletingDomain, setDeletingDomain] = useState(false);
  const [copiedValue, setCopiedValue] = useState<string | null>(null);

  // SSL & DNS Inspector state
  const [inspectorHost, setInspectorHost] = useState('');
  const [inspectorType, setInspectorType] = useState<DnsInspectorRecordType>('A');
  const [inspectingDns, setInspectingDns] = useState(false);
  const [dnsResult, setDnsResult] = useState<{
    hostname: string;
    recordType: DnsInspectorRecordType;
    records: Array<{ value: string; ttl: number | null }>;
    resolver: string;
    checkedAt: Date;
  } | null>(null);

  const setActiveTab = useCallback(
    (tab: HostingTab) => {
      const target = tab === 'overview' ? ROUTES.HOSTING.ROOT : `${ROUTES.HOSTING.ROOT}?tab=${tab}`;
      router.push(target);
    },
    [router]
  );

  const fetchHostingBundle = useCallback(async (wsId: string) => {
    const [projList, domList, pubList, logList, backendCfg] = await Promise.all([
      getWorkspaceWebStudioProjects(wsId).catch(() => [] as WebStudioProject[]),
      getWorkspaceDomains(wsId),
      getWorkspaceSitePublications(wsId),
      getDomainVerificationLogs(wsId, undefined, 40).catch(
        () => [] as WebStudioDomainVerification[]
      ),
      getWorkspaceBackendConfig(wsId).catch(() => null),
    ]);
    return { projList, domList, pubList, logList, backendCfg };
  }, []);

  const applyHostingBundle = useCallback(
    (bundle: Awaited<ReturnType<typeof fetchHostingBundle>>) => {
      setProjects(bundle.projList);
      setDomains(bundle.domList);
      setPublications(bundle.pubList);
      setLogs(bundle.logList);
      setBackendConfig(bundle.backendCfg);
      setSelectedSiteId((prev) => {
        if (prev && bundle.projList.some((p) => p.id === prev)) return prev;
        return bundle.projList[0]?.id ?? '';
      });
      setInspectorHost((prev) => prev || bundle.domList[0]?.domain || '');
    },
    []
  );

  const loadHostingData = useCallback(
    async (quiet = false) => {
      if (!workspaceId) return;
      if (quiet) setRefreshing(true);
      else setLoading(true);
      setError(null);

      try {
        const bundle = await fetchHostingBundle(workspaceId);
        applyHostingBundle(bundle);
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Unable to load Hosting configuration.';
        setError(msg);
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [workspaceId, fetchHostingBundle, applyHostingBundle]
  );

  useEffect(() => {
    if (!workspaceId) return;
    let active = true;
    Promise.resolve()
      .then(() => {
        if (!active) return null;
        setLoading(true);
        setError(null);
        return fetchHostingBundle(workspaceId);
      })
      .then((bundle) => {
        if (!active || !bundle) return;
        applyHostingBundle(bundle);
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Unable to load Hosting configuration.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [workspaceId, fetchHostingBundle, applyHostingBundle]);

  const publicationMap = useMemo(() => {
    const map = new Map<string, WebStudioSitePublication>();
    for (const p of publications) {
      map.set(p.websiteId, p);
    }
    return map;
  }, [publications]);

  const domainsBySite = useMemo(() => {
    const map = new Map<string, WebStudioDomain[]>();
    for (const d of domains) {
      const existing = map.get(d.websiteId) ?? [];
      existing.push(d);
      map.set(d.websiteId, existing);
    }
    return map;
  }, [domains]);

  const selectedWebsite = useMemo(
    () => projects.find((p) => p.id === selectedSiteId) ?? projects[0] ?? null,
    [projects, selectedSiteId]
  );

  const selectedWebsiteDomains = useMemo(
    () => (selectedWebsite ? domainsBySite.get(selectedWebsite.id) ?? [] : domains),
    [selectedWebsite, domainsBySite, domains]
  );

  const stats = useMemo(() => {
    const activeSslCount = domains.filter((d) => d.sslStatus === 'active').length;
    const connectedCount = domains.filter((d) => d.status === 'connected').length;
    const customCount = domains.filter((d) => d.kind === 'custom').length;
    const subdomainCount = domains.filter((d) => d.kind === 'subdomain').length;
    return {
      siteCount: projects.length,
      publishedCount: publications.length,
      domainCount: domains.length,
      customCount,
      subdomainCount,
      connectedCount,
      activeSslCount,
      auditCount: logs.length,
    };
  }, [projects.length, publications.length, domains, logs.length]);

  const subdomainPreview = useMemo(() => {
    const slug = normalizeSubdomainSlug(subdomainInput || selectedWebsite?.name || 'my-site');
    return `${slug}.${infra.rootDomain}`;
  }, [subdomainInput, selectedWebsite, infra.rootDomain]);

  async function handleCopy(label: string, value: string) {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedValue(value);
      addToast('success', `${label} copied to clipboard.`);
      setTimeout(() => {
        setCopiedValue((prev) => (prev === value ? null : prev));
      }, 2200);
    } catch {
      addToast('error', 'Unable to copy to clipboard.');
    }
  }

  async function handleProvisionDefaultRoute(project: WebStudioProject) {
    if (!user?.uid || !organizationId || !workspaceId) return;
    setProvisioningSiteId(project.id);
    try {
      const res = await ensureDefaultWebsiteSubdomain({
        organizationId,
        workspaceId,
        website: project,
        actorId: user.uid,
      });
      addToast('success', `Default route ready: ${res.domain.domain}`);
      await loadHostingData(true);
    } catch (err) {
      addToast('error', err instanceof Error ? err.message : 'Unable to provision site route.');
    } finally {
      setProvisioningSiteId(null);
    }
  }

  async function handleDownloadStaticZip(project: WebStudioProject) {
    if (!workspaceId) return;
    setExportingSiteId(project.id);
    try {
      const assets = await getWorkspaceWebStudioAssets(workspaceId).catch(() => []);
      const bundle = await exportWebsiteBundle(
        snapshotFromProject(project),
        project.name,
        assets
      );
      const blob = new Blob([new Uint8Array(bundle.zipBytes)], { type: 'application/zip' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${normalizeSubdomainSlug(project.name) || 'craftline-site'}-bundle.zip`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      addToast('success', `Static bundle downloaded for "${project.name}".`);
    } catch (err) {
      addToast('error', err instanceof Error ? err.message : 'Unable to export website bundle.');
    } finally {
      setExportingSiteId(null);
    }
  }

  async function handleClaimSubdomain(e: React.FormEvent) {
    e.preventDefault();
    if (!user?.uid || !organizationId || !workspaceId || !selectedWebsite) return;
    const validation = validateCraftlineSubdomain(subdomainInput, infra.rootDomain);
    if (!validation.valid) {
      addToast('error', validation.error ?? 'Invalid subdomain label.');
      return;
    }

    setClaimingSubdomain(true);
    try {
      const created = await claimCraftlineSubdomain({
        organizationId,
        workspaceId,
        websiteId: selectedWebsite.id,
        websiteName: selectedWebsite.name,
        subdomainInput,
        makePrimary: makeSubdomainPrimary,
        actorId: user.uid,
      });
      addToast('success', `Subdomain registered: ${created.domain}`);
      setSubdomainInput('');
      setMakeSubdomainPrimary(false);
      await loadHostingData(true);
    } catch (err) {
      addToast('error', err instanceof Error ? err.message : 'Failed to claim subdomain.');
    } finally {
      setClaimingSubdomain(false);
    }
  }

  async function handleAddCustomDomain(e: React.FormEvent) {
    e.preventDefault();
    if (!user?.uid || !organizationId || !workspaceId || !selectedWebsite) return;
    const validation = validateCustomDomain(customDomainInput, infra.rootDomain);
    if (!validation.valid) {
      addToast('error', validation.error ?? 'Enter a valid custom domain.');
      return;
    }

    setAddingCustom(true);
    try {
      const created = await addCustomDomain({
        organizationId,
        workspaceId,
        websiteId: selectedWebsite.id,
        websiteName: selectedWebsite.name,
        rawDomain: customDomainInput,
        actorId: user.uid,
      });
      addToast('success', `Added ${created.domain}. Configure the DNS records below to verify.`);
      setCustomDomainInput('');
      setExpandedDnsId(created.id);
      await loadHostingData(true);
    } catch (err) {
      addToast('error', err instanceof Error ? err.message : 'Failed to add custom domain.');
    } finally {
      setAddingCustom(false);
    }
  }

  async function handleVerifyDomain(domainRecord: WebStudioDomain) {
    if (!user?.uid) return;
    setVerifyingDomainId(domainRecord.id);
    try {
      const res = await verifyDomainConnection({ domainRecord, actorId: user.uid });
      setDomains((prev) => prev.map((d) => (d.id === res.updated.id ? res.updated : d)));
      setLogs((prev) => [res.log, ...prev].slice(0, 40));
      addToast(
        res.updated.status === 'connected' ? 'success' : 'info',
        res.log.message || `Verification check completed for ${domainRecord.domain}.`
      );
    } catch (err) {
      addToast('error', err instanceof Error ? err.message : 'DNS verification check failed.');
    } finally {
      setVerifyingDomainId(null);
    }
  }

  async function handleMakePrimary(domainRecord: WebStudioDomain) {
    if (!user?.uid || !workspaceId) return;
    setPrimaryingDomainId(domainRecord.id);
    try {
      await setPrimaryWebsiteDomain({
        workspaceId,
        websiteId: domainRecord.websiteId,
        targetDomain: domainRecord,
        actorId: user.uid,
      });
      addToast('success', `${domainRecord.domain} is now the primary domain.`);
      await loadHostingData(true);
    } catch (err) {
      addToast('error', err instanceof Error ? err.message : 'Unable to update primary domain.');
    } finally {
      setPrimaryingDomainId(null);
    }
  }

  async function handleConfirmRemoveDomain() {
    if (!domainToDelete) return;
    setDeletingDomain(true);
    try {
      const siblingDomains = domains.filter((d) => d.websiteId === domainToDelete.websiteId);
      await removeWebsiteDomain({
        domainRecord: domainToDelete,
        allWebsiteDomains: siblingDomains,
      });
      addToast('success', `Removed ${domainToDelete.domain}.`);
      setDomainToDelete(null);
      await loadHostingData(true);
    } catch (err) {
      addToast('error', err instanceof Error ? err.message : 'Unable to remove domain.');
    } finally {
      setDeletingDomain(false);
    }
  }

  async function handleInspectDns(e?: React.FormEvent) {
    if (e) e.preventDefault();
    setInspectingDns(true);
    try {
      const result = await inspectPublicDnsRecords(inspectorHost, inspectorType);
      setDnsResult({
        ...result,
        checkedAt: new Date(),
      });
    } catch (err) {
      addToast('error', err instanceof Error ? err.message : 'Unable to query DNS records.');
    } finally {
      setInspectingDns(false);
    }
  }

  function resolveHostedUrl(projectId: string, siteDomains: WebStudioDomain[]): string {
    const primary = siteDomains.find((d) => d.isPrimary) ?? siteDomains[0];
    if (primary && primary.status === 'connected') {
      return `https://${primary.domain}`;
    }
    return `${ROUTES.WEBSTUDIO.SITE}?siteId=${encodeURIComponent(projectId)}`;
  }

  if (loading) {
    return (
      <PlatformShell>
        <LoadingScreen message="Loading Craftline Hosting…" />
      </PlatformShell>
    );
  }

  if (error) {
    return (
      <PlatformShell>
        <ErrorState message={error} onRetry={() => void loadHostingData(false)} />
      </PlatformShell>
    );
  }

  return (
    <PlatformShell>
      <div className="space-y-6">
        {/* Page Header */}
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2.5 flex-wrap">
              <div className="h-9 w-9 rounded-[var(--cl-radius-md)] bg-cl-primary-solid text-white flex items-center justify-center shrink-0">
                <Server className="h-4 w-4" aria-hidden="true" />
              </div>
              <h1 className="text-2xl font-semibold tracking-tight text-cl-text-primary">
                Hosting &amp; Edge Routing
              </h1>
              <Badge variant={infra.isConfigured ? 'success' : 'primary'}>
                {infra.isConfigured ? 'Edge Routing Active' : 'Direct Routing Ready'}
              </Badge>
            </div>
            <p className="text-sm text-cl-text-secondary">
              Manage hosted websites, custom domains, DNS records, and TLS/SSL readiness for{' '}
              <span className="font-medium text-cl-text-primary">
                {currentWorkspace?.name ?? 'this workspace'}
              </span>
              .
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              loading={refreshing}
              icon={<RefreshCw className="h-3.5 w-3.5" />}
              onClick={() => void loadHostingData(true)}
            >
              Refresh
            </Button>
            {webStudioActive ? (
              <Link href={ROUTES.WEBSTUDIO.ROOT}>
                <Button variant="primary" size="sm" icon={<ExternalLink className="h-3.5 w-3.5" />}>
                  Open Website Studio
                </Button>
              </Link>
            ) : (
              <Link href={ROUTES.MODULES}>
                <Button variant="primary" size="sm" icon={<Sparkles className="h-3.5 w-3.5" />}>
                  Manage Modules
                </Button>
              </Link>
            )}
          </div>
        </div>

        {/* Navigation Tabs */}
        <div
          className="cl-tab-bar flex flex-wrap items-center gap-1.5 border-b border-cl-border pb-3"
          role="tablist"
          aria-label="Hosting workspace views"
        >
          {TABS.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveTab(tab.id)}
                className={`cl-tab-item inline-flex items-center gap-2 px-3.5 py-2 rounded-[var(--cl-radius-md)] text-sm font-medium transition-colors cursor-pointer ${
                  active
                    ? 'cl-tab-item-active bg-cl-primary-solid text-white'
                    : 'text-cl-text-secondary hover:text-cl-text-primary hover:bg-cl-primary-10/60'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        <div ref={tabStageRef} className="cl-tab-stage">
        {/* OVERVIEW TAB */}
        {activeTab === 'overview' && (
          <div className="space-y-6">
            {/* Summary Metrics */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <Card padding="md">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-xs font-medium text-cl-text-secondary uppercase tracking-wider">
                      Hosted Sites
                    </p>
                    <p className="text-2xl font-bold text-cl-text-primary mt-1">
                      {stats.siteCount}
                    </p>
                    <p className="text-xs text-cl-text-secondary mt-1">
                      {stats.publishedCount} active publication{stats.publishedCount === 1 ? '' : 's'}
                    </p>
                  </div>
                  <div className="h-9 w-9 rounded-[var(--cl-radius-md)] bg-cl-primary-10 text-cl-primary-deep flex items-center justify-center shrink-0">
                    <Layers className="h-4 w-4" aria-hidden="true" />
                  </div>
                </div>
              </Card>

              <Card padding="md">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-xs font-medium text-cl-text-secondary uppercase tracking-wider">
                      Assigned Domains
                    </p>
                    <p className="text-2xl font-bold text-cl-text-primary mt-1">
                      {stats.domainCount}
                    </p>
                    <p className="text-xs text-cl-text-secondary mt-1">
                      {stats.subdomainCount} subdomain{stats.subdomainCount === 1 ? '' : 's'} &middot;{' '}
                      {stats.customCount} custom
                    </p>
                  </div>
                  <div className="h-9 w-9 rounded-[var(--cl-radius-md)] bg-cl-primary-10 text-cl-primary-deep flex items-center justify-center shrink-0">
                    <Globe className="h-4 w-4" aria-hidden="true" />
                  </div>
                </div>
              </Card>

              <Card padding="md">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-xs font-medium text-cl-text-secondary uppercase tracking-wider">
                      TLS Certificates
                    </p>
                    <p className="text-2xl font-bold text-cl-text-primary mt-1">
                      {stats.activeSslCount}
                    </p>
                    <p className="text-xs text-cl-text-secondary mt-1">
                      {stats.connectedCount} domain{stats.connectedCount === 1 ? '' : 's'} live with HTTPS
                    </p>
                  </div>
                  <div className="h-9 w-9 rounded-[var(--cl-radius-md)] bg-cl-success-10 text-cl-success flex items-center justify-center shrink-0">
                    <Lock className="h-4 w-4" aria-hidden="true" />
                  </div>
                </div>
              </Card>

              <Card padding="md">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-xs font-medium text-cl-text-secondary uppercase tracking-wider">
                      DNS Verification Runs
                    </p>
                    <p className="text-2xl font-bold text-cl-text-primary mt-1">
                      {stats.auditCount}
                    </p>
                    <p className="text-xs text-cl-text-secondary mt-1">
                      {logs[0] ? `Last check ${formatRelativeTime(logs[0].checkedAt)}` : 'No checks run yet'}
                    </p>
                  </div>
                  <div className="h-9 w-9 rounded-[var(--cl-radius-md)] bg-cl-primary-10 text-cl-primary-deep flex items-center justify-center shrink-0">
                    <Activity className="h-4 w-4" aria-hidden="true" />
                  </div>
                </div>
              </Card>
            </div>

            {/* Infrastructure Target & Workspace Websites */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              <Card padding="md" className="lg:col-span-2">
                <CardHeader className="flex flex-row items-center justify-between gap-2">
                  <div>
                    <CardTitle>Active Hosted Sites</CardTitle>
                    <CardDescription>
                      Live site endpoints, primary domains, and standalone bundle downloads.
                    </CardDescription>
                  </div>
                  <Button variant="outline" size="sm" onClick={() => setActiveTab('sites')}>
                    View All
                  </Button>
                </CardHeader>
                <CardContent>
                  {projects.length === 0 ? (
                    <EmptyState
                      icon={Layers}
                      title="No websites created yet"
                      description={
                        webStudioActive
                          ? 'Create and publish a site in Website Studio to manage its domains and hosting here.'
                          : 'Enable Website Studio in Modules to design and host websites for this workspace.'
                      }
                      actionLabel={webStudioActive ? 'Go to Website Studio' : 'Open Module Manager'}
                      onAction={() =>
                        router.push(webStudioActive ? ROUTES.WEBSTUDIO.ROOT : ROUTES.MODULES)
                      }
                    />
                  ) : (
                    <div className="divide-y divide-cl-border">
                      {projects.slice(0, 6).map((project) => {
                        const siteDomains = domainsBySite.get(project.id) ?? [];
                        const primaryDomain = siteDomains.find((d) => d.isPrimary) ?? siteDomains[0];
                        const liveHref = resolveHostedUrl(project.id, siteDomains);
                        const isExternal = liveHref.startsWith('https://');
                        return (
                          <div
                            key={project.id}
                            className="py-3.5 first:pt-0 last:pb-0 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                          >
                            <div className="min-w-0 space-y-1">
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="text-sm font-semibold text-cl-text-primary truncate">
                                  {project.name}
                                </span>
                                <Badge variant={primaryDomain?.status === 'connected' ? 'success' : 'primary'}>
                                  {project.pages.length} page{project.pages.length === 1 ? '' : 's'}
                                </Badge>
                              </div>
                              <p className="text-xs text-cl-text-secondary truncate">
                                {primaryDomain ? (
                                  <>
                                    Primary host:{' '}
                                    <span className="font-mono text-cl-text-primary">
                                      {primaryDomain.domain}
                                    </span>
                                  </>
                                ) : (
                                  'Direct preview route active — claim a subdomain anytime'
                                )}
                              </p>
                            </div>

                            <div className="flex flex-wrap items-center gap-2 shrink-0">
                              {!primaryDomain && canManage && (
                                <Button
                                  variant="outline"
                                  size="sm"
                                  loading={provisioningSiteId === project.id}
                                  onClick={() => void handleProvisionDefaultRoute(project)}
                                >
                                  Provision Subdomain
                                </Button>
                              )}
                              <Button
                                variant="outline"
                                size="sm"
                                loading={exportingSiteId === project.id}
                                icon={<Download className="h-3.5 w-3.5" />}
                                onClick={() => void handleDownloadStaticZip(project)}
                              >
                                Export ZIP
                              </Button>
                              <a
                                href={liveHref}
                                target={isExternal ? '_blank' : '_self'}
                                rel={isExternal ? 'noopener noreferrer' : undefined}
                                className="inline-flex items-center gap-1.5 h-8 px-3 rounded-[var(--cl-radius-md)] bg-cl-primary-solid text-white hover:bg-cl-primary-solid-hover text-sm font-medium transition-colors"
                              >
                                <span>Visit</span>
                                <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                              </a>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </CardContent>
              </Card>

              <Card padding="md">
                <CardHeader>
                  <CardTitle>Edge Routing Targets</CardTitle>
                  <CardDescription>
                    Network targets assigned for workspace websites and custom domains.
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-3.5 text-sm">
                  <div className="p-3 rounded-[var(--cl-radius-md)] bg-cl-bg border border-cl-border space-y-1">
                    <p className="text-xs font-medium text-cl-text-secondary">
                      Default Workspace Subdomain Root
                    </p>
                    <p className="font-mono text-xs font-semibold text-cl-text-primary break-all">
                      *.{infra.rootDomain}
                    </p>
                  </div>

                  <div className="p-3 rounded-[var(--cl-radius-md)] bg-cl-bg border border-cl-border space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-medium text-cl-text-secondary">Edge CNAME Target</p>
                      {infra.cnameTarget && (
                        <button
                          type="button"
                          onClick={() => void handleCopy('CNAME target', infra.cnameTarget!)}
                          className="text-xs text-cl-primary-deep hover:underline inline-flex items-center gap-1 cursor-pointer"
                        >
                          {copiedValue === infra.cnameTarget ? (
                            <Check className="h-3 w-3" />
                          ) : (
                            <Copy className="h-3 w-3" />
                          )}
                          Copy
                        </button>
                      )}
                    </div>
                    <p className="font-mono text-xs text-cl-text-primary break-all">
                      {infra.cnameTarget ?? 'Direct Craftline Preview Routing'}
                    </p>
                  </div>

                  {infra.aRecords.length > 0 && (
                    <div className="p-3 rounded-[var(--cl-radius-md)] bg-cl-bg border border-cl-border space-y-1">
                      <p className="text-xs font-medium text-cl-text-secondary">
                        Apex A Records (IPv4)
                      </p>
                      <div className="space-y-1">
                        {infra.aRecords.map((ip) => (
                          <div key={ip} className="flex items-center justify-between gap-2">
                            <code className="text-xs font-mono text-cl-text-primary">{ip}</code>
                            <button
                              type="button"
                              onClick={() => void handleCopy('IPv4 address', ip)}
                              className="text-xs text-cl-primary-deep hover:underline cursor-pointer"
                            >
                              Copy
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {backendConfig?.gatewayBaseUrl && (
                    <div className="p-3 rounded-[var(--cl-radius-md)] bg-cl-bg border border-cl-border space-y-1">
                      <p className="text-xs font-medium text-cl-text-secondary">
                        Connected API Gateway
                      </p>
                      <p className="font-mono text-xs text-cl-text-primary break-all">
                        {backendConfig.gatewayBaseUrl}
                      </p>
                    </div>
                  )}

                  <div className="pt-1 flex flex-col gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      className="w-full"
                      onClick={() => setActiveTab('domains')}
                    >
                      Configure Custom Domain
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="w-full"
                      onClick={() => setActiveTab('ssl')}
                    >
                      Open SSL &amp; DNS Inspector
                    </Button>
                  </div>
                </CardContent>
              </Card>
            </div>

            {/* Recent DNS Checks */}
            <Card padding="md">
              <CardHeader className="flex flex-row items-center justify-between gap-2">
                <div>
                  <CardTitle>Recent Domain &amp; SSL Checks</CardTitle>
                  <CardDescription>
                    Verification checks recorded across domains in this workspace.
                  </CardDescription>
                </div>
                <Button variant="outline" size="sm" onClick={() => setActiveTab('ssl')}>
                  Inspect DNS
                </Button>
              </CardHeader>
              <CardContent>
                {logs.length === 0 ? (
                  <p className="text-sm text-cl-text-secondary py-6 text-center">
                    No verification checks have been executed yet. Add a custom domain or run a DNS
                    check in Domains &amp; Routing.
                  </p>
                ) : (
                  <div className="divide-y divide-cl-border">
                    {logs.slice(0, 6).map((entry) => (
                      <div
                        key={entry.id}
                        className="py-2.5 first:pt-0 last:pb-0 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-sm"
                      >
                        <div className="min-w-0 space-y-0.5">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-mono text-xs font-semibold text-cl-text-primary">
                              {entry.domain}
                            </span>
                            <Badge
                              variant={
                                entry.result === 'passed'
                                  ? 'success'
                                  : entry.result === 'failed'
                                    ? 'error'
                                    : 'warning'
                              }
                            >
                              {entry.result}
                            </Badge>
                            <span className="text-xs text-cl-text-secondary">
                              {entry.checkType}
                            </span>
                          </div>
                          <p className="text-xs text-cl-text-secondary truncate">{entry.message}</p>
                        </div>
                        <span className="text-xs text-cl-text-secondary shrink-0">
                          {formatDateTime(entry.checkedAt)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        )}

        {/* HOSTED SITES TAB */}
        {activeTab === 'sites' && (
          <div className="space-y-4">
            {projects.length === 0 ? (
              <Card padding="lg">
                <EmptyState
                  icon={Layers}
                  title="No hosted websites in this workspace"
                  description={
                    webStudioActive
                      ? 'Create a website in Website Studio to host pages, attach domains, or export static bundles.'
                      : 'Website Studio is not active yet. Activate Website Studio from Modules to create hosted sites.'
                  }
                  actionLabel={webStudioActive ? 'Open Website Studio' : 'Open Modules'}
                  onAction={() =>
                    router.push(webStudioActive ? ROUTES.WEBSTUDIO.ROOT : ROUTES.MODULES)
                  }
                />
              </Card>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {projects.map((project) => {
                  const siteDomains = domainsBySite.get(project.id) ?? [];
                  const pub = publicationMap.get(project.id);
                  const liveHref = resolveHostedUrl(project.id, siteDomains);
                  const isExternal = liveHref.startsWith('https://');
                  return (
                    <Card key={project.id} padding="md" className="flex flex-col justify-between gap-4">
                      <div className="space-y-3">
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <h3 className="text-base font-semibold text-cl-text-primary truncate">
                              {project.name}
                            </h3>
                            <p className="text-xs text-cl-text-secondary mt-0.5 line-clamp-2">
                              {project.description || 'Craftline hosted website project.'}
                            </p>
                          </div>
                          <Badge variant={pub?.publicationStatus === 'ready' ? 'success' : 'primary'}>
                            {pub?.publicationStatus === 'ready' ? 'Live' : 'Ready'}
                          </Badge>
                        </div>

                        <div className="grid grid-cols-3 gap-2 p-2.5 rounded-[var(--cl-radius-md)] bg-cl-bg border border-cl-border text-xs">
                          <div>
                            <p className="text-cl-text-secondary">Pages</p>
                            <p className="font-semibold text-cl-text-primary mt-0.5">
                              {project.pages.length}
                            </p>
                          </div>
                          <div>
                            <p className="text-cl-text-secondary">Domains</p>
                            <p className="font-semibold text-cl-text-primary mt-0.5">
                              {siteDomains.length}
                            </p>
                          </div>
                          <div>
                            <p className="text-cl-text-secondary">Updated</p>
                            <p className="font-semibold text-cl-text-primary mt-0.5">
                              {formatRelativeTime(project.updatedAt)}
                            </p>
                          </div>
                        </div>

                        <div className="space-y-1">
                          <p className="text-xs font-medium text-cl-text-secondary">
                            Assigned Routes
                          </p>
                          {siteDomains.length === 0 ? (
                            <p className="text-xs text-cl-text-secondary">
                              Preview URL: <code className="font-mono">{liveHref}</code>
                            </p>
                          ) : (
                            <div className="flex flex-wrap gap-1.5">
                              {siteDomains.map((dom) => (
                                <Badge
                                  key={dom.id}
                                  variant={dom.isPrimary ? 'primary' : 'outline'}
                                  className="font-mono text-[11px]"
                                >
                                  {dom.domain}
                                </Badge>
                              ))}
                            </div>
                          )}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-cl-border">
                        <a
                          href={liveHref}
                          target={isExternal ? '_blank' : '_self'}
                          rel={isExternal ? 'noopener noreferrer' : undefined}
                          className="inline-flex items-center gap-1.5 h-8 px-3 rounded-[var(--cl-radius-md)] bg-cl-primary-solid text-white hover:bg-cl-primary-solid-hover text-sm font-medium transition-colors"
                        >
                          <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Open Site</span>
                        </a>
                        <Button
                          variant="outline"
                          size="sm"
                          loading={exportingSiteId === project.id}
                          icon={<Download className="h-3.5 w-3.5" />}
                          onClick={() => void handleDownloadStaticZip(project)}
                        >
                          Static Bundle
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => {
                            setSelectedSiteId(project.id);
                            setActiveTab('domains');
                          }}
                        >
                          Domains
                        </Button>
                        {siteDomains.length === 0 && canManage && (
                          <Button
                            variant="outline"
                            size="sm"
                            loading={provisioningSiteId === project.id}
                            onClick={() => void handleProvisionDefaultRoute(project)}
                          >
                            Provision Route
                          </Button>
                        )}
                      </div>
                    </Card>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* DOMAINS & ROUTING TAB */}
        {activeTab === 'domains' && (
          <div className="space-y-6">
            {projects.length === 0 ? (
              <Card padding="lg">
                <EmptyState
                  icon={Globe}
                  title="Select or create a website first"
                  description={
                    webStudioActive
                      ? 'Domains attach directly to Website Studio projects. Create your first website to claim a subdomain or link a custom domain.'
                      : 'Enable Website Studio in Modules to build websites before connecting custom domains.'
                  }
                  actionLabel={webStudioActive ? 'Go to Website Studio' : 'Open Module Manager'}
                  onAction={() =>
                    router.push(webStudioActive ? ROUTES.WEBSTUDIO.ROOT : ROUTES.MODULES)
                  }
                />
              </Card>
            ) : (
              <>
                <Card padding="md">
                  <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
                    <div className="w-full sm:max-w-xs">
                      <Select
                        label="Target Website"
                        value={selectedWebsite?.id ?? ''}
                        onChange={(e) => setSelectedSiteId(e.target.value)}
                        options={projects.map((p) => ({
                          value: p.id,
                          label: `${p.name} (${domainsBySite.get(p.id)?.length ?? 0} domains)`,
                        }))}
                      />
                    </div>
                    {selectedWebsite && (
                      <div className="flex flex-wrap items-center gap-2 text-xs text-cl-text-secondary">
                        <span>
                          Direct Preview Route:{' '}
                          <code className="font-mono text-cl-text-primary">
                            /site?siteId={selectedWebsite.id}
                          </code>
                        </span>
                      </div>
                    )}
                  </div>
                </Card>

                {canManage && selectedWebsite && (
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                    {/* Claim Subdomain */}
                    <Card padding="md">
                      <CardHeader>
                        <CardTitle>Claim Craftline Subdomain</CardTitle>
                        <CardDescription>
                          Reserve a managed address under <span className="font-mono">*.{infra.rootDomain}</span>.
                        </CardDescription>
                      </CardHeader>
                      <CardContent>
                        <form onSubmit={(e) => void handleClaimSubdomain(e)} className="space-y-4">
                          <Input
                            label="Subdomain Label"
                            placeholder={normalizeSubdomainSlug(selectedWebsite.name) || 'my-brand'}
                            value={subdomainInput}
                            onChange={(e) => setSubdomainInput(e.target.value)}
                            hint={`Full hostname: ${subdomainPreview}`}
                          />
                          <label className="flex items-center gap-2 text-sm text-cl-text-primary cursor-pointer">
                            <input
                              type="checkbox"
                              checked={makeSubdomainPrimary}
                              onChange={(e) => setMakeSubdomainPrimary(e.target.checked)}
                              className="h-4 w-4 rounded border-cl-border"
                            />
                            <span>Set as primary domain for {selectedWebsite.name}</span>
                          </label>
                          <Button
                            type="submit"
                            variant="primary"
                            size="sm"
                            loading={claimingSubdomain}
                            icon={<Plus className="h-3.5 w-3.5" />}
                          >
                            Claim Subdomain
                          </Button>
                        </form>
                      </CardContent>
                    </Card>

                    {/* Connect Custom Domain */}
                    <Card padding="md">
                      <CardHeader>
                        <CardTitle>Connect Custom Domain</CardTitle>
                        <CardDescription>
                          Attach your own domain and verify DNS ownership records.
                        </CardDescription>
                      </CardHeader>
                      <CardContent>
                        <form onSubmit={(e) => void handleAddCustomDomain(e)} className="space-y-4">
                          <Input
                            label="Domain Name"
                            placeholder="www.yourdomain.com"
                            value={customDomainInput}
                            onChange={(e) => setCustomDomainInput(e.target.value)}
                            hint="Enter an apex domain (example.com) or subdomain (www.example.com)."
                          />
                          <div className="pt-1">
                            <Button
                              type="submit"
                              variant="primary"
                              size="sm"
                              loading={addingCustom}
                              icon={<Globe className="h-3.5 w-3.5" />}
                            >
                              Add Custom Domain
                            </Button>
                          </div>
                        </form>
                      </CardContent>
                    </Card>
                  </div>
                )}

                {/* Configured Domains List */}
                <Card padding="md">
                  <CardHeader>
                    <CardTitle>
                      Configured Domains{' '}
                      {selectedWebsite ? `for ${selectedWebsite.name}` : ''}
                    </CardTitle>
                    <CardDescription>
                      Inspect required DNS records, verify ownership, or promote a primary host.
                    </CardDescription>
                  </CardHeader>
                  <CardContent>
                    {selectedWebsiteDomains.length === 0 ? (
                      <EmptyState
                        icon={Globe}
                        title="No domains linked to this website"
                        description="Claim a Craftline subdomain or attach a custom domain above."
                        actionLabel={canManage ? 'Provision Default Subdomain' : undefined}
                        onAction={
                          canManage && selectedWebsite
                            ? () => void handleProvisionDefaultRoute(selectedWebsite)
                            : undefined
                        }
                      />
                    ) : (
                      <div className="space-y-3">
                        {selectedWebsiteDomains.map((dom) => {
                          const lifecycle = statusBadgeConfig(dom.status);
                          const ssl = sslBadgeConfig(dom.sslStatus);
                          const isExpanded = expandedDnsId === dom.id;
                          const dnsPlan = buildRequiredDnsRecords(dom, infra);
                          const onlyDefaultSub =
                            dom.kind === 'subdomain' &&
                            selectedWebsiteDomains.filter((d) => d.kind === 'subdomain').length <= 1;

                          return (
                            <div
                              key={dom.id}
                              className="rounded-[var(--cl-radius-lg)] border border-cl-border bg-cl-bg p-4 space-y-3"
                            >
                              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                                <div className="min-w-0 space-y-1">
                                  <div className="flex items-center gap-2 flex-wrap">
                                    <span className="font-mono text-sm font-semibold text-cl-text-primary break-all">
                                      {dom.domain}
                                    </span>
                                    <Badge variant={dom.kind === 'custom' ? 'primary' : 'outline'}>
                                      {dom.kind === 'custom' ? 'Custom' : 'Subdomain'}
                                    </Badge>
                                    {dom.isPrimary && <Badge variant="success">Primary</Badge>}
                                    <Badge variant={lifecycle.variant}>{lifecycle.label}</Badge>
                                    <Badge variant={ssl.variant}>{ssl.label}</Badge>
                                  </div>
                                  <p className="text-xs text-cl-text-secondary">
                                    {dom.lastError
                                      ? dom.lastError
                                      : dom.verifiedAt
                                        ? `Ownership verified ${formatRelativeTime(dom.verifiedAt)}`
                                        : 'Awaiting initial DNS verification'}
                                  </p>
                                </div>

                                <div className="flex flex-wrap items-center gap-2 shrink-0">
                                  <Button
                                    variant="outline"
                                    size="sm"
                                    icon={
                                      isExpanded ? (
                                        <ChevronUp className="h-3.5 w-3.5" />
                                      ) : (
                                        <ChevronDown className="h-3.5 w-3.5" />
                                      )
                                    }
                                    onClick={() =>
                                      setExpandedDnsId((prev) => (prev === dom.id ? null : dom.id))
                                    }
                                  >
                                    DNS Records
                                  </Button>

                                  {canManage && (
                                    <>
                                      <Button
                                        variant="outline"
                                        size="sm"
                                        loading={verifyingDomainId === dom.id}
                                        icon={<RefreshCw className="h-3.5 w-3.5" />}
                                        onClick={() => void handleVerifyDomain(dom)}
                                      >
                                        Verify Now
                                      </Button>
                                      {!dom.isPrimary && (
                                        <Button
                                          variant="outline"
                                          size="sm"
                                          loading={primaryingDomainId === dom.id}
                                          disabled={
                                            dom.kind === 'custom' &&
                                            dom.ownershipStatus !== 'verified'
                                          }
                                          onClick={() => void handleMakePrimary(dom)}
                                        >
                                          Make Primary
                                        </Button>
                                      )}
                                      <Button
                                        variant="ghost"
                                        size="sm"
                                        disabled={onlyDefaultSub || (dom.isPrimary && selectedWebsiteDomains.length > 1)}
                                        aria-label={`Remove ${dom.domain}`}
                                        icon={<Trash2 className="h-3.5 w-3.5 text-cl-error" />}
                                        onClick={() => setDomainToDelete(dom)}
                                      >
                                        Remove
                                      </Button>
                                    </>
                                  )}
                                </div>
                              </div>

                              {isExpanded && (
                                <div className="pt-3 border-t border-cl-border space-y-2.5">
                                  <p className="text-xs font-medium text-cl-text-primary">
                                    Required DNS Records
                                  </p>
                                  <div className="overflow-x-auto">
                                    <table className="w-full text-left text-xs border-collapse">
                                      <thead>
                                        <tr className="border-b border-cl-border text-cl-text-secondary">
                                          <th className="py-2 pr-3 font-medium">Type</th>
                                          <th className="py-2 pr-3 font-medium">Host / Name</th>
                                          <th className="py-2 pr-3 font-medium">Target / Value</th>
                                          <th className="py-2 pr-3 font-medium">Status</th>
                                          <th className="py-2 text-right font-medium">Copy</th>
                                        </tr>
                                      </thead>
                                      <tbody className="divide-y divide-cl-border">
                                        {dnsPlan.records.map((rec) => (
                                          <tr key={`${rec.type}-${rec.name}-${rec.value}`}>
                                            <td className="py-2 pr-3 font-mono font-semibold text-cl-primary-deep">
                                              {rec.type}
                                            </td>
                                            <td className="py-2 pr-3 font-mono text-cl-text-primary break-all">
                                              {rec.name}
                                            </td>
                                            <td className="py-2 pr-3 font-mono text-cl-text-primary break-all max-w-xs">
                                              {rec.value}
                                            </td>
                                            <td className="py-2 pr-3 text-cl-text-secondary">
                                              {rec.status}
                                            </td>
                                            <td className="py-2 text-right">
                                              <button
                                                type="button"
                                                onClick={() => void handleCopy(rec.type, rec.value)}
                                                className="inline-flex items-center gap-1 text-cl-primary-deep hover:underline cursor-pointer"
                                              >
                                                <Copy className="h-3 w-3" />
                                                <span>Copy</span>
                                              </button>
                                            </td>
                                          </tr>
                                        ))}
                                      </tbody>
                                    </table>
                                  </div>
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </CardContent>
                </Card>
              </>
            )}
          </div>
        )}

        {/* SSL & DNS INSPECTOR TAB */}
        {activeTab === 'ssl' && (
          <div className="space-y-6">
            {/* Certificate Posture */}
            <Card padding="md">
              <CardHeader>
                <CardTitle>SSL / TLS Certificate Status</CardTitle>
                <CardDescription>
                  Certificate provisioning and verification posture across every domain in{' '}
                  {currentWorkspace?.name ?? 'this workspace'}.
                </CardDescription>
              </CardHeader>
              <CardContent>
                {domains.length === 0 ? (
                  <EmptyState
                    icon={ShieldAlert}
                    title="No domains configured yet"
                    description="Add a Craftline subdomain or custom domain to inspect TLS status and DNS propagation."
                    actionLabel="Go to Domains & Routing"
                    onAction={() => setActiveTab('domains')}
                  />
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm border-collapse">
                      <thead>
                        <tr className="border-b border-cl-border text-xs text-cl-text-secondary">
                          <th className="py-2.5 pr-4 font-medium">Domain</th>
                          <th className="py-2.5 pr-4 font-medium">Website</th>
                          <th className="py-2.5 pr-4 font-medium">Ownership</th>
                          <th className="py-2.5 pr-4 font-medium">DNS Routing</th>
                          <th className="py-2.5 pr-4 font-medium">TLS / SSL</th>
                          <th className="py-2.5 pr-4 font-medium">Last Check</th>
                          {canManage && <th className="py-2.5 text-right font-medium">Action</th>}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-cl-border">
                        {domains.map((dom) => {
                          const ssl = sslBadgeConfig(dom.sslStatus);
                          return (
                            <tr key={dom.id}>
                              <td className="py-3 pr-4 font-mono text-xs font-semibold text-cl-text-primary">
                                {dom.domain}
                              </td>
                              <td className="py-3 pr-4 text-xs text-cl-text-secondary">
                                {dom.websiteName || dom.websiteId}
                              </td>
                              <td className="py-3 pr-4">
                                <Badge
                                  variant={
                                    dom.ownershipStatus === 'verified'
                                      ? 'success'
                                      : dom.ownershipStatus === 'failed'
                                        ? 'error'
                                        : 'warning'
                                  }
                                >
                                  {dom.ownershipStatus}
                                </Badge>
                              </td>
                              <td className="py-3 pr-4">
                                <Badge
                                  variant={
                                    dom.dnsStatus === 'configured'
                                      ? 'success'
                                      : dom.dnsStatus === 'mismatch'
                                        ? 'error'
                                        : 'default'
                                  }
                                >
                                  {dom.dnsStatus}
                                </Badge>
                              </td>
                              <td className="py-3 pr-4">
                                <Badge variant={ssl.variant}>{ssl.label}</Badge>
                              </td>
                              <td className="py-3 pr-4 text-xs text-cl-text-secondary">
                                {dom.lastCheckedAt ? formatRelativeTime(dom.lastCheckedAt) : 'Pending'}
                              </td>
                              {canManage && (
                                <td className="py-3 text-right">
                                  <Button
                                    variant="outline"
                                    size="sm"
                                    loading={verifyingDomainId === dom.id}
                                    onClick={() => void handleVerifyDomain(dom)}
                                  >
                                    Check Now
                                  </Button>
                                </td>
                              )}
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Live Public DNS Inspector */}
            <Card padding="md">
              <CardHeader>
                <CardTitle>Live DNS Lookup Inspector</CardTitle>
                <CardDescription>
                  Query live public DNS records for any domain or verification TXT host.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <form
                  onSubmit={(e) => void handleInspectDns(e)}
                  className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end"
                >
                  <div className="md:col-span-6">
                    <Input
                      label="Hostname / Domain"
                      placeholder="example.com or _craftline-verify.example.com"
                      value={inspectorHost}
                      onChange={(e) => setInspectorHost(e.target.value)}
                    />
                  </div>
                  <div className="md:col-span-3">
                    <Select
                      label="Record Type"
                      value={inspectorType}
                      onChange={(e) => setInspectorType(e.target.value as DnsInspectorRecordType)}
                      options={DNS_RECORD_TYPES}
                    />
                  </div>
                  <div className="md:col-span-3">
                    <Button
                      type="submit"
                      variant="primary"
                      size="md"
                      className="w-full"
                      loading={inspectingDns}
                      icon={<Search className="h-4 w-4" />}
                    >
                      Lookup Records
                    </Button>
                  </div>
                </form>

                {domains.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5 text-xs">
                    <span className="text-cl-text-secondary mr-1">Workspace domains:</span>
                    {domains.slice(0, 8).map((dom) => (
                      <button
                        key={dom.id}
                        type="button"
                        onClick={() => {
                          setInspectorHost(dom.domain);
                        }}
                        className="px-2 py-1 rounded-[var(--cl-radius-sm)] border border-cl-border bg-cl-bg text-cl-text-primary hover:border-cl-primary font-mono cursor-pointer transition-colors"
                      >
                        {dom.domain}
                      </button>
                    ))}
                  </div>
                )}

                {dnsResult && (
                  <div className="rounded-[var(--cl-radius-md)] border border-cl-border bg-cl-bg p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-2">
                        {dnsResult.records.length > 0 ? (
                          <CheckCircle2 className="h-4 w-4 text-cl-success shrink-0" />
                        ) : (
                          <AlertCircle className="h-4 w-4 text-cl-warning shrink-0" />
                        )}
                        <span className="font-mono font-semibold text-cl-text-primary">
                          {dnsResult.hostname} ({dnsResult.recordType})
                        </span>
                      </div>
                      <span className="text-cl-text-secondary">
                        {dnsResult.resolver} &middot; {formatDateTime(dnsResult.checkedAt)}
                      </span>
                    </div>

                    {dnsResult.records.length === 0 ? (
                      <p className="text-xs text-cl-text-secondary">
                        No {dnsResult.recordType} records were returned for {dnsResult.hostname}.
                      </p>
                    ) : (
                      <div className="divide-y divide-cl-border">
                        {dnsResult.records.map((rec, idx) => (
                          <div
                            key={`${rec.value}-${idx}`}
                            className="py-2 first:pt-0 last:pb-0 flex items-center justify-between gap-3 text-xs"
                          >
                            <code className="font-mono text-cl-text-primary break-all">
                              {rec.value}
                            </code>
                            <div className="flex items-center gap-3 shrink-0">
                              {rec.ttl !== null && (
                                <span className="text-cl-text-secondary">TTL {rec.ttl}s</span>
                              )}
                              <button
                                type="button"
                                onClick={() => void handleCopy(dnsResult.recordType, rec.value)}
                                className="text-cl-primary-deep hover:underline inline-flex items-center gap-1 cursor-pointer"
                              >
                                <Copy className="h-3 w-3" />
                                <span>Copy</span>
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Full Verification Audit Log */}
            <Card padding="md">
              <CardHeader>
                <CardTitle>Verification Audit History</CardTitle>
                <CardDescription>
                  Immutable log of ownership, DNS, and TLS checks run for workspace domains.
                </CardDescription>
              </CardHeader>
              <CardContent>
                {logs.length === 0 ? (
                  <p className="text-sm text-cl-text-secondary py-6 text-center">
                    No domain verification events recorded yet.
                  </p>
                ) : (
                  <div className="divide-y divide-cl-border">
                    {logs.map((entry) => (
                      <div
                        key={entry.id}
                        className="py-3 first:pt-0 last:pb-0 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                      >
                        <div className="space-y-1 min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <Shield className="h-3.5 w-3.5 text-cl-primary-deep shrink-0" />
                            <span className="font-mono font-semibold text-cl-text-primary">
                              {entry.domain}
                            </span>
                            <Badge
                              variant={
                                entry.result === 'passed'
                                  ? 'success'
                                  : entry.result === 'failed'
                                    ? 'error'
                                    : 'warning'
                              }
                            >
                              {entry.result}
                            </Badge>
                            <span className="text-cl-text-secondary">{entry.checkType}</span>
                          </div>
                          <p className="text-cl-text-secondary">{entry.message}</p>
                        </div>
                        <div className="flex items-center gap-1.5 text-cl-text-secondary shrink-0">
                          <Clock className="h-3.5 w-3.5" />
                          <span>{formatDateTime(entry.checkedAt)}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        )}
        </div>

        {/* Delete Domain Confirmation Dialog */}
        <Dialog
          open={Boolean(domainToDelete)}
          onClose={() => {
            if (!deletingDomain) setDomainToDelete(null);
          }}
          title="Remove domain"
          description="Detaches this domain record from the workspace site. Public routing for this hostname stops immediately."
        >
          {domainToDelete && (
            <div className="space-y-4">
              <div className="p-3 rounded-[var(--cl-radius-md)] border border-cl-border bg-cl-bg text-sm">
                <p className="font-mono font-semibold text-cl-text-primary">
                  {domainToDelete.domain}
                </p>
                <p className="text-xs text-cl-text-secondary mt-1">
                  Website: {domainToDelete.websiteName || domainToDelete.websiteId}
                </p>
              </div>
              <div className="flex items-center justify-end gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={deletingDomain}
                  onClick={() => setDomainToDelete(null)}
                >
                  Cancel
                </Button>
                <Button
                  variant="danger"
                  size="sm"
                  loading={deletingDomain}
                  onClick={() => void handleConfirmRemoveDomain()}
                >
                  Remove Domain
                </Button>
              </div>
            </div>
          )}
        </Dialog>
      </div>
    </PlatformShell>
  );
}
