'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Copy,
  ExternalLink,
  Globe,
  History,
  Info,
  Lock,
  Plus,
  RefreshCw,
  Server,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Star,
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
import { getWorkspaceWebStudioProjects } from '@/lib/services/webstudio-service';
import {
  addCustomDomain,
  claimCraftlineSubdomain,
  ensureDefaultWebsiteSubdomain,
  getDomainVerificationLogs,
  getWorkspaceDomains,
  getWorkspaceSitePublications,
  removeWebsiteDomain,
  setPrimaryWebsiteDomain,
  verifyDomainConnection,
} from '@/lib/services/webstudio-domains-service';
import { buildRequiredDnsRecords, getHostingInfrastructureConfig } from '@/lib/webstudio/hosting-infra';
import {
  normalizeSubdomainSlug,
  validateCraftlineSubdomain,
  validateCustomDomain,
} from '@/lib/webstudio/domain-validation';
import type { WebStudioProject } from '@/lib/types/webstudio';
import type {
  DnsRecordSpec,
  DnsStatus,
  DomainLifecycleStatus,
  OwnershipStatus,
  SslStatus,
  WebStudioDomain,
  WebStudioDomainVerification,
  WebStudioSitePublication,
} from '@/lib/types/webstudio-domain';

const LIFECYCLE_STEPS: Array<{ key: DomainLifecycleStatus; label: string }> = [
  { key: 'domain_added', label: 'Added' },
  { key: 'ownership_verification_pending', label: 'Ownership TXT' },
  { key: 'dns_configuration_pending', label: 'DNS Setup' },
  { key: 'dns_verifying', label: 'DNS Verifying' },
  { key: 'ssl_provisioning_pending', label: 'SSL Provisioning' },
  { key: 'connected', label: 'Connected' },
];

const STATUS_META: Record<DomainLifecycleStatus, { label: string; variant: BadgeVariant }> = {
  domain_added: { label: 'Domain Added', variant: 'default' },
  ownership_verification_pending: { label: 'Ownership Verification Pending', variant: 'warning' },
  dns_configuration_pending: { label: 'DNS Configuration Pending', variant: 'warning' },
  dns_verifying: { label: 'Verifying DNS', variant: 'primary' },
  ssl_provisioning_pending: { label: 'SSL Provisioning Pending', variant: 'primary' },
  connected: { label: 'Connected', variant: 'success' },
  error: { label: 'Action Required', variant: 'error' },
};

function getStepIndex(status: DomainLifecycleStatus): number {
  if (status === 'error') return 2;
  const idx = LIFECYCLE_STEPS.findIndex((s) => s.key === status);
  return idx >= 0 ? idx : 0;
}

function getOwnershipBadge(status: OwnershipStatus): { label: string; variant: BadgeVariant } {
  if (status === 'verified') return { label: 'Verified', variant: 'success' };
  if (status === 'failed') return { label: 'Failed', variant: 'error' };
  return { label: 'Pending TXT', variant: 'warning' };
}

function getDnsBadge(status: DnsStatus): { label: string; variant: BadgeVariant } {
  if (status === 'configured') return { label: 'Configured', variant: 'success' };
  if (status === 'mismatch') return { label: 'Record Mismatch', variant: 'error' };
  if (status === 'not_configured') return { label: 'Target Pending', variant: 'default' };
  return { label: 'Propagation Pending', variant: 'warning' };
}

function getSslBadge(status: SslStatus): { label: string; variant: BadgeVariant } {
  if (status === 'active') return { label: 'Active TLS', variant: 'success' };
  if (status === 'pending') return { label: 'Provisioning Pending', variant: 'warning' };
  if (status === 'error') return { label: 'SSL Error', variant: 'error' };
  return { label: 'Not Provisioned', variant: 'default' };
}

function getRecordBadge(status: DnsRecordSpec['status']): { label: string; variant: BadgeVariant } {
  if (status === 'verified') return { label: 'Verified', variant: 'success' };
  if (status === 'mismatch') return { label: 'Mismatch', variant: 'error' };
  if (status === 'unconfigured') return { label: 'Infra Pending', variant: 'default' };
  return { label: 'Required', variant: 'warning' };
}

export function DomainManager() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user } = useAuth();
  const { currentOrganization, currentWorkspace } = useWorkspace();
  const { can } = usePermissions();
  const { addToast } = useToast();

  const workspaceId = currentWorkspace?.id ?? '';
  const organizationId = currentOrganization?.id ?? currentWorkspace?.organizationId ?? '';
  const actorId = user?.uid ?? '';
  const canManageDomains = can('modules:configure');
  const queryWebsiteId = searchParams.get('websiteId') ?? '';

  const infra = useMemo(() => getHostingInfrastructureConfig(), []);

  const [projects, setProjects] = useState<WebStudioProject[]>([]);
  const [domains, setDomains] = useState<WebStudioDomain[]>([]);
  const [publications, setPublications] = useState<WebStudioSitePublication[]>([]);
  const [logs, setLogs] = useState<WebStudioDomainVerification[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedWebsiteId, setSelectedWebsiteId] = useState<string>(queryWebsiteId || 'all');
  const [expandedDnsIds, setExpandedDnsIds] = useState<Record<string, boolean>>({});
  const [verifyingDomainId, setVerifyingDomainId] = useState<string | null>(null);
  const [primaryChangingId, setPrimaryChangingId] = useState<string | null>(null);
  const [provisioningSiteId, setProvisioningSiteId] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Add Custom Domain Wizard state
  const [customModalOpen, setCustomModalOpen] = useState(false);
  const [customTargetSiteId, setCustomTargetSiteId] = useState('');
  const [customDomainInput, setCustomDomainInput] = useState('');
  const [customSubmitting, setCustomSubmitting] = useState(false);
  const [wizardCreatedDomain, setWizardCreatedDomain] = useState<WebStudioDomain | null>(null);

  // Claim Subdomain Dialog state
  const [subdomainModalOpen, setSubdomainModalOpen] = useState(false);
  const [subTargetSiteId, setSubTargetSiteId] = useState('');
  const [subInput, setSubInput] = useState('');
  const [subMakePrimary, setSubMakePrimary] = useState(false);
  const [subSubmitting, setSubSubmitting] = useState(false);

  // Remove Confirmation Dialog state
  const [removeTarget, setRemoveTarget] = useState<WebStudioDomain | null>(null);
  const [removing, setRemoving] = useState(false);

  const autoProvisionAttemptedRef = useRef<Set<string>>(new Set());

  const fetchWorkspaceDomainBundle = useCallback(async () => {
    if (!workspaceId) return null;
    const [projList, domList, pubList, logList] = await Promise.all([
      getWorkspaceWebStudioProjects(workspaceId),
      getWorkspaceDomains(workspaceId),
      getWorkspaceSitePublications(workspaceId).catch(() => [] as WebStudioSitePublication[]),
      getDomainVerificationLogs(workspaceId, undefined, 25).catch(
        () => [] as WebStudioDomainVerification[]
      ),
    ]);

    let mergedDomains = domList;
    let mergedPubs = pubList;

    // Auto-reserve default `{slug}.craftline.site` subdomain for newly discovered sites (managers+)
    if (canManageDomains && organizationId && actorId && projList.length > 0) {
      const missingProjects = projList.filter(
        (proj) =>
          !domList.some((d) => d.websiteId === proj.id && d.kind === 'subdomain') &&
          !autoProvisionAttemptedRef.current.has(proj.id)
      );
      if (missingProjects.length > 0) {
        for (const mp of missingProjects) {
          autoProvisionAttemptedRef.current.add(mp.id);
        }
        const results = await Promise.allSettled(
          missingProjects.map((mp) =>
            ensureDefaultWebsiteSubdomain({
              organizationId,
              workspaceId,
              website: mp,
              actorId,
            })
          )
        );
        const createdDomains: WebStudioDomain[] = [];
        const createdPubs: WebStudioSitePublication[] = [];
        for (const res of results) {
          if (res.status === 'fulfilled') {
            createdDomains.push(res.value.domain);
            createdPubs.push(res.value.publication);
          }
        }
        if (createdDomains.length > 0) {
          mergedDomains = [...createdDomains, ...domList];
        }
        if (createdPubs.length > 0) {
          mergedPubs = [
            ...createdPubs,
            ...pubList.filter((p) => !createdPubs.some((cp) => cp.websiteId === p.websiteId)),
          ];
        }
      }
    }

    return { projList, mergedDomains, mergedPubs, logList };
  }, [workspaceId, organizationId, actorId, canManageDomains]);

  const loadAll = useCallback(async () => {
    if (!workspaceId) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetchWorkspaceDomainBundle();
      if (res) {
        setProjects(res.projList);
        setDomains(res.mergedDomains);
        setPublications(res.mergedPubs);
        setLogs(res.logList);
      }
    } catch (err) {
      const raw = err instanceof Error ? err.message : 'Unable to load Website Studio domains.';
      if (raw.toLowerCase().includes('permission') || raw.toLowerCase().includes('insufficient')) {
        setError(
          'Firestore denied access to webstudioDomains. If testing against live Firebase before deploying updated local rules, run the Firebase Emulator Suite or deploy firestore.rules when authorized.'
        );
      } else {
        setError(raw);
      }
    } finally {
      setLoading(false);
    }
  }, [workspaceId, fetchWorkspaceDomainBundle]);

  useEffect(() => {
    if (!workspaceId) return;
    let active = true;
    fetchWorkspaceDomainBundle()
      .then((res) => {
        if (!active || !res) return;
        setProjects(res.projList);
        setDomains(res.mergedDomains);
        setPublications(res.mergedPubs);
        setLogs(res.logList);
        setError(null);
        setLoading(false);
      })
      .catch((err) => {
        if (!active) return;
        const raw = err instanceof Error ? err.message : 'Unable to load Website Studio domains.';
        if (raw.toLowerCase().includes('permission') || raw.toLowerCase().includes('insufficient')) {
          setError(
            'Firestore denied access to webstudioDomains. If testing against live Firebase before deploying updated local rules, run the Firebase Emulator Suite or deploy firestore.rules when authorized.'
          );
        } else {
          setError(raw);
        }
        setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [workspaceId, fetchWorkspaceDomainBundle]);

  const effectiveSelectedWebsiteId = useMemo(() => {
    if (selectedWebsiteId === 'all') return 'all';
    if (projects.some((p) => p.id === selectedWebsiteId)) return selectedWebsiteId;
    if (queryWebsiteId && projects.some((p) => p.id === queryWebsiteId)) return queryWebsiteId;
    return 'all';
  }, [selectedWebsiteId, queryWebsiteId, projects]);

  const filteredDomains = useMemo(() => {
    const base =
      effectiveSelectedWebsiteId === 'all'
        ? domains
        : domains.filter((d) => d.websiteId === effectiveSelectedWebsiteId);
    return [...base].sort((a, b) => {
      if (a.isPrimary !== b.isPrimary) return a.isPrimary ? -1 : 1;
      if (a.kind !== b.kind) return a.kind === 'custom' ? -1 : 1;
      return b.createdAt.getTime() - a.createdAt.getTime();
    });
  }, [domains, effectiveSelectedWebsiteId]);

  const filteredLogs = useMemo(() => {
    if (effectiveSelectedWebsiteId === 'all') return logs;
    return logs.filter((l) => l.websiteId === effectiveSelectedWebsiteId);
  }, [logs, effectiveSelectedWebsiteId]);

  const metrics = useMemo(() => {
    const connected = filteredDomains.filter((d) => d.status === 'connected').length;
    const pending = filteredDomains.filter(
      (d) => d.status !== 'connected' && d.status !== 'error'
    ).length;
    const sslActive = filteredDomains.filter((d) => d.sslStatus === 'active').length;
    const customCount = filteredDomains.filter((d) => d.kind === 'custom').length;
    const primaryDomain = filteredDomains.find((d) => d.isPrimary)?.domain ?? 'Not assigned';
    return { connected, pending, sslActive, customCount, primaryDomain };
  }, [filteredDomains]);

  const projectsWithoutSubdomain = useMemo(
    () =>
      projects.filter((p) => !domains.some((d) => d.websiteId === p.id && d.kind === 'subdomain')),
    [projects, domains]
  );

  const customValidation = useMemo(() => {
    if (!customDomainInput.trim()) return null;
    return validateCustomDomain(customDomainInput, infra.rootDomain);
  }, [customDomainInput, infra.rootDomain]);

  const subdomainValidation = useMemo(() => {
    if (!subInput.trim()) return null;
    return validateCraftlineSubdomain(subInput, infra.rootDomain);
  }, [subInput, infra.rootDomain]);

  const handleWebsiteFilterChange = (nextId: string) => {
    setSelectedWebsiteId(nextId);
    const href =
      nextId === 'all'
        ? ROUTES.WEBSTUDIO.DOMAINS
        : `${ROUTES.WEBSTUDIO.DOMAINS}?websiteId=${encodeURIComponent(nextId)}`;
    router.replace(href);
  };

  const handleCopy = async (key: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey((curr) => (curr === key ? null : curr)), 1800);
      addToast('success', 'DNS value copied to clipboard.');
    } catch {
      addToast('error', 'Unable to access clipboard in this browser.');
    }
  };

  const handleProvisionDefaultSubdomain = async (website: WebStudioProject) => {
    if (!workspaceId || !organizationId || !actorId) return;
    setProvisioningSiteId(website.id);
    try {
      const { domain, publication } = await ensureDefaultWebsiteSubdomain({
        organizationId,
        workspaceId,
        website,
        actorId,
      });
      setDomains((prev) => [domain, ...prev.filter((d) => d.id !== domain.id)]);
      setPublications((prev) => [publication, ...prev.filter((p) => p.id !== publication.id)]);
      addToast('success', `Reserved ${domain.domain} for ${website.name}.`);
    } catch (err) {
      addToast(
        'error',
        err instanceof Error ? err.message : 'Unable to reserve default subdomain.'
      );
    } finally {
      setProvisioningSiteId(null);
    }
  };

  const openCustomDomainWizard = () => {
    const defaultSite =
      effectiveSelectedWebsiteId !== 'all'
        ? effectiveSelectedWebsiteId
        : (projects[0]?.id ?? '');
    setCustomTargetSiteId(defaultSite);
    setCustomDomainInput('');
    setWizardCreatedDomain(null);
    setCustomModalOpen(true);
  };

  const openSubdomainModal = () => {
    const defaultSite =
      effectiveSelectedWebsiteId !== 'all'
        ? effectiveSelectedWebsiteId
        : (projects[0]?.id ?? '');
    const siteObj = projects.find((p) => p.id === defaultSite);
    setSubTargetSiteId(defaultSite);
    setSubInput(siteObj ? `shop.${normalizeSubdomainSlug(siteObj.name)}` : '');
    setSubMakePrimary(false);
    setSubdomainModalOpen(true);
  };

  const handleAddCustomDomain = async () => {
    if (!workspaceId || !organizationId || !actorId) return;
    const site = projects.find((p) => p.id === customTargetSiteId);
    if (!site) {
      addToast('error', 'Choose which website this domain belongs to.');
      return;
    }
    setCustomSubmitting(true);
    try {
      const created = await addCustomDomain({
        organizationId,
        workspaceId,
        websiteId: site.id,
        websiteName: site.name,
        rawDomain: customDomainInput,
        actorId,
      });
      setDomains((prev) => [created, ...prev]);
      setExpandedDnsIds((prev) => ({ ...prev, [created.id]: true }));
      setWizardCreatedDomain(created);
      addToast(
        'success',
        `Ownership TXT verification generated for ${created.domain}. Add the DNS records to continue.`
      );
    } catch (err) {
      addToast(
        'error',
        err instanceof Error ? err.message : 'Domain registration failed.'
      );
    } finally {
      setCustomSubmitting(false);
    }
  };

  const handleClaimSubdomain = async () => {
    if (!workspaceId || !organizationId || !actorId) return;
    const site = projects.find((p) => p.id === subTargetSiteId);
    if (!site) {
      addToast('error', 'Choose a website for this Craftline subdomain.');
      return;
    }
    setSubSubmitting(true);
    try {
      const created = await claimCraftlineSubdomain({
        organizationId,
        workspaceId,
        websiteId: site.id,
        websiteName: site.name,
        subdomainInput: subInput,
        makePrimary: subMakePrimary,
        actorId,
      });
      setDomains((prev) => [
        created,
        ...prev.map((d) =>
          subMakePrimary && d.websiteId === site.id ? { ...d, isPrimary: false } : d
        ),
      ]);
      setExpandedDnsIds((prev) => ({ ...prev, [created.id]: true }));
      setSubdomainModalOpen(false);
      addToast('success', `${created.domain} is linked to ${site.name}.`);
    } catch (err) {
      addToast(
        'error',
        err instanceof Error ? err.message : 'Subdomain claim failed.'
      );
    } finally {
      setSubSubmitting(false);
    }
  };

  const handleVerifyDomain = async (domainRecord: WebStudioDomain) => {
    if (!actorId) return;
    setVerifyingDomainId(domainRecord.id);
    try {
      const { updated, log } = await verifyDomainConnection({
        domainRecord,
        actorId,
      });
      setDomains((prev) => prev.map((d) => (d.id === updated.id ? updated : d)));
      setLogs((prev) => [log, ...prev]);
      if (wizardCreatedDomain?.id === updated.id) {
        setWizardCreatedDomain(updated);
      }
      setExpandedDnsIds((prev) => ({ ...prev, [updated.id]: true }));

      if (updated.status === 'connected') {
        addToast('success', `${updated.domain} passed ownership, DNS, and SSL checks.`);
      } else {
        addToast('info', log.message);
      }
    } catch (err) {
      addToast('error', err instanceof Error ? err.message : 'DNS lookup error.');
    } finally {
      setVerifyingDomainId(null);
    }
  };

  const handleSetPrimary = async (domainRecord: WebStudioDomain) => {
    if (!workspaceId || !actorId) return;
    setPrimaryChangingId(domainRecord.id);
    try {
      await setPrimaryWebsiteDomain({
        workspaceId,
        websiteId: domainRecord.websiteId,
        targetDomain: domainRecord,
        actorId,
      });
      setDomains((prev) =>
        prev.map((d) =>
          d.websiteId === domainRecord.websiteId
            ? { ...d, isPrimary: d.id === domainRecord.id }
            : d
        )
      );
      setPublications((prev) =>
        prev.map((p) =>
          p.websiteId === domainRecord.websiteId
            ? { ...p, primaryDomain: domainRecord.domain }
            : p
        )
      );
      addToast('success', `${domainRecord.domain} is now the primary host.`);
    } catch (err) {
      addToast('error', err instanceof Error ? err.message : 'Update rejected.');
    } finally {
      setPrimaryChangingId(null);
    }
  };

  const handleConfirmRemove = async () => {
    if (!removeTarget) return;
    setRemoving(true);
    try {
      const siteDomains = domains.filter((d) => d.websiteId === removeTarget.websiteId);
      await removeWebsiteDomain({
        domainRecord: removeTarget,
        allWebsiteDomains: siteDomains,
      });
      setDomains((prev) => prev.filter((d) => d.id !== removeTarget.id));
      addToast('success', `${removeTarget.domain} has been disconnected.`);
      setRemoveTarget(null);
    } catch (err) {
      addToast('error', err instanceof Error ? err.message : 'Removal failed.');
    } finally {
      setRemoving(false);
    }
  };

  if (loading) {
    return (
      <PlatformShell>
        <LoadingScreen message="Loading Website Studio domains and DNS telemetry…" />
      </PlatformShell>
    );
  }

  if (error) {
    return (
      <PlatformShell>
        <ErrorState title="Unable to Load Domains" message={error} onRetry={() => void loadAll()} />
      </PlatformShell>
    );
  }

  return (
    <PlatformShell>
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-6 space-y-6">
        {/* Header Bar */}
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-xs text-cl-text-secondary">
              <Link
                href={ROUTES.WEBSTUDIO.ROOT}
                className="inline-flex items-center gap-1 hover:text-cl-text-primary transition-colors"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Website Studio
              </Link>
              <span>/</span>
              <span className="text-cl-text-primary font-medium">Domains</span>
            </div>
            <div className="flex items-center gap-2.5 flex-wrap">
              <h1 className="text-2xl font-bold tracking-tight text-cl-text-primary">
                Website Domains & Routing
              </h1>
              <Badge variant="primary">Multi-Tenant Isolation</Badge>
            </div>
            <p className="text-sm text-cl-text-secondary">
              Manage default <code className="text-xs px-1 py-0.5 rounded bg-cl-border/40">*.{infra.rootDomain}</code>{' '}
              subdomains, guided custom domain DNS verification, and primary hostname routing.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              icon={<RefreshCw className="h-3.5 w-3.5" />}
              onClick={() => void loadAll()}
            >
              Refresh
            </Button>
            {projects.length > 0 && canManageDomains && (
              <>
                <Button
                  variant="outline"
                  size="sm"
                  icon={<Sparkles className="h-3.5 w-3.5" />}
                  onClick={openSubdomainModal}
                >
                  Claim Subdomain
                </Button>
                <Button
                  variant="primary"
                  size="sm"
                  icon={<Plus className="h-3.5 w-3.5" />}
                  onClick={openCustomDomainWizard}
                >
                  Connect Custom Domain
                </Button>
              </>
            )}
          </div>
        </div>

        {/* Hosting Infrastructure Truthfulness Banner */}
        <Card
          padding="sm"
          className={
            infra.isConfigured && infra.subdomainRoutingActive
              ? 'border-cl-success/40 bg-cl-success-10/30'
              : 'border-cl-warning/40 bg-cl-warning-10/30'
          }
        >
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
            <div className="flex items-start gap-3">
              <div
                className={`mt-0.5 h-8 w-8 rounded-lg flex items-center justify-center shrink-0 ${
                  infra.isConfigured
                    ? 'bg-cl-success-10 text-cl-success'
                    : 'bg-cl-warning-10 text-cl-warning'
                }`}
              >
                <Server className="h-4 w-4" />
              </div>
              <div className="space-y-1 text-sm">
                <div className="font-semibold text-cl-text-primary flex items-center gap-2 flex-wrap">
                  <span>
                    {infra.isConfigured && infra.subdomainRoutingActive
                      ? 'Edge Hosting & Wildcard DNS Active'
                      : 'Infrastructure Targets Pending Configuration'}
                  </span>
                  <Badge variant={infra.sslProvisioningEnabled ? 'success' : 'default'}>
                    {infra.sslProvisioningEnabled ? 'Auto TLS Enabled' : 'TLS Edge Pending'}
                  </Badge>
                </div>
                <p className="text-xs text-cl-text-secondary leading-relaxed">
                  {infra.isConfigured
                    ? `Configured DNS routing target: ${
                        infra.cnameTarget ?? infra.aRecords.join(', ')
                      }. TXT ownership lookups query public DNS-over-HTTPS${
                        infra.verifierWorkerUrl ? ' and your configured Verifier Worker' : ''
                      }.`
                    : `Craftline never fabricates placeholder IP addresses or marks domains "Connected" prematurely. You can reserve unique *.${infra.rootDomain} subdomains, generate anti-takeover TXT ownership records, and run live DNS checks today; A/CNAME routing verification and SSL activation activate once NEXT_PUBLIC_WEBSTUDIO_HOSTING_A_RECORDS or NEXT_PUBLIC_WEBSTUDIO_HOSTING_CNAME_TARGET are configured on your hosting edge.`}
                </p>
              </div>
            </div>
            <Link
              href={ROUTES.WEBSTUDIO.SITE}
              className="shrink-0 inline-flex items-center gap-1.5 text-xs font-medium text-cl-primary-deep hover:underline px-2 py-1"
            >
              Inspect Host Router <ExternalLink className="h-3.5 w-3.5" />
            </Link>
          </div>
        </Card>

        {projects.length === 0 ? (
          <Card>
            <EmptyState
              icon={Globe}
              title="No Website Studio projects yet"
              description="Create your first website in Website Studio to receive an automatic default {slug}.craftline.site subdomain and connect custom domains."
              actionLabel="Go to Website Studio"
              onAction={() => router.push(ROUTES.WEBSTUDIO.ROOT)}
            />
          </Card>
        ) : (
          <>
            {/* Website Filter & KPI Overview */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
              <Card padding="sm" className="lg:col-span-4 flex flex-col justify-between">
                <div className="space-y-2">
                  <div className="text-xs font-semibold uppercase tracking-wider text-cl-text-secondary">
                    Website Scope
                  </div>
                  <Select
                    aria-label="Filter domains by website"
                    value={effectiveSelectedWebsiteId}
                    onChange={(e) => handleWebsiteFilterChange(e.target.value)}
                    options={[
                      { value: 'all', label: `All Websites (${projects.length})` },
                      ...projects.map((p) => ({ value: p.id, label: p.name })),
                    ]}
                  />
                </div>
                {effectiveSelectedWebsiteId !== 'all' && (
                  <div className="mt-3 pt-3 border-t border-cl-border flex items-center justify-between text-xs text-cl-text-secondary">
                    <span>
                      Pub status:{' '}
                      <strong className="text-cl-text-primary">
                        {publications.find((p) => p.websiteId === effectiveSelectedWebsiteId)
                          ?.publicationStatus ?? 'infra_pending'}
                      </strong>
                    </span>
                    <Link
                      href={`${ROUTES.WEBSTUDIO.ROOT}?projectId=${encodeURIComponent(
                        effectiveSelectedWebsiteId
                      )}`}
                      className="text-cl-primary-deep font-medium hover:underline"
                    >
                      Open Editor →
                    </Link>
                  </div>
                )}
              </Card>

              <div className="lg:col-span-8 grid grid-cols-2 sm:grid-cols-4 gap-3">
                <Card padding="sm">
                  <div className="text-xs text-cl-text-secondary flex items-center gap-1.5">
                    <CheckCircle2 className="h-3.5 w-3.5 text-cl-success" />
                    Connected
                  </div>
                  <div className="text-2xl font-bold text-cl-text-primary mt-1">
                    {metrics.connected}
                  </div>
                  <div className="text-[11px] text-cl-text-secondary mt-0.5">
                    {metrics.customCount} custom domain{metrics.customCount === 1 ? '' : 's'}
                  </div>
                </Card>

                <Card padding="sm">
                  <div className="text-xs text-cl-text-secondary flex items-center gap-1.5">
                    <Clock className="h-3.5 w-3.5 text-cl-warning" />
                    Pending Checks
                  </div>
                  <div className="text-2xl font-bold text-cl-text-primary mt-1">
                    {metrics.pending}
                  </div>
                  <div className="text-[11px] text-cl-text-secondary mt-0.5">
                    Verification / DNS / SSL
                  </div>
                </Card>

                <Card padding="sm">
                  <div className="text-xs text-cl-text-secondary flex items-center gap-1.5">
                    <Lock className="h-3.5 w-3.5 text-cl-primary-deep" />
                    Active SSL
                  </div>
                  <div className="text-2xl font-bold text-cl-text-primary mt-1">
                    {metrics.sslActive}
                  </div>
                  <div className="text-[11px] text-cl-text-secondary mt-0.5">
                    of {filteredDomains.length} total host{filteredDomains.length === 1 ? '' : 's'}
                  </div>
                </Card>

                <Card padding="sm">
                  <div className="text-xs text-cl-text-secondary flex items-center gap-1.5">
                    <Star className="h-3.5 w-3.5 text-cl-warning" />
                    Primary Host
                  </div>
                  <div
                    className="text-sm font-semibold text-cl-text-primary mt-1.5 truncate font-mono"
                    title={metrics.primaryDomain}
                  >
                    {metrics.primaryDomain}
                  </div>
                  <div className="text-[11px] text-cl-text-secondary mt-1">
                    Canonical website route
                  </div>
                </Card>
              </div>
            </div>

            {/* Websites missing default subdomain banner */}
            {projectsWithoutSubdomain.length > 0 && canManageDomains && (
              <Card padding="sm" className="border-cl-primary/30 bg-cl-primary-10/30">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="text-sm">
                    <span className="font-semibold text-cl-text-primary">
                      {projectsWithoutSubdomain.length} website
                      {projectsWithoutSubdomain.length === 1 ? '' : 's'} missing default Craftline
                      subdomain:
                    </span>{' '}
                    <span className="text-cl-text-secondary">
                      {projectsWithoutSubdomain.map((p) => p.name).join(', ')}
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {projectsWithoutSubdomain.map((p) => (
                      <Button
                        key={p.id}
                        size="sm"
                        variant="secondary"
                        loading={provisioningSiteId === p.id}
                        onClick={() => void handleProvisionDefaultSubdomain(p)}
                      >
                        Reserve {normalizeSubdomainSlug(p.name)}.{infra.rootDomain}
                      </Button>
                    ))}
                  </div>
                </div>
              </Card>
            )}

            {/* RBAC Read-Only Notice */}
            {!canManageDomains && (
              <Card padding="sm" className="border-cl-border bg-cl-border/15">
                <div className="flex items-center gap-2 text-xs text-cl-text-secondary">
                  <Info className="h-4 w-4 shrink-0 text-cl-primary-deep" />
                  <span>
                    Read-only view: Only workspace <strong>Owners, Admins, or Managers</strong> can
                    claim subdomains, add custom domains, trigger DNS checks, or change primary hosts.
                  </span>
                </div>
              </Card>
            )}

            {/* Domain Cards List */}
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-semibold text-cl-text-primary">
                  Connected & Pending Domains ({filteredDomains.length})
                </h2>
              </div>

              {filteredDomains.length === 0 ? (
                <Card>
                  <EmptyState
                    icon={Globe}
                    title="No domains configured for this selection"
                    description="Reserve a default *.craftline.site subdomain or connect a custom domain like www.acme.com."
                    actionLabel={canManageDomains ? 'Connect Custom Domain' : undefined}
                    onAction={canManageDomains ? openCustomDomainWizard : undefined}
                  />
                </Card>
              ) : (
                <div className="space-y-3">
                  {filteredDomains.map((domain) => {
                    const statusBadge = STATUS_META[domain.status];
                    const ownBadge = getOwnershipBadge(domain.ownershipStatus);
                    const dnsBadge = getDnsBadge(domain.dnsStatus);
                    const sslBadge = getSslBadge(domain.sslStatus);
                    const { records } = buildRequiredDnsRecords(domain, infra);
                    const isExpanded =
                      expandedDnsIds[domain.id] ?? domain.status !== 'connected';
                    const stepIndex = getStepIndex(domain.status);
                    const canBecomePrimary =
                      !domain.isPrimary &&
                      canManageDomains &&
                      (domain.kind === 'subdomain' || domain.ownershipStatus === 'verified');

                    return (
                      <Card key={domain.id} padding="md" className="space-y-4">
                        <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
                          <div className="space-y-2 min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              {domain.kind === 'custom' ? (
                                <Globe className="h-4 w-4 text-cl-primary-deep shrink-0" />
                              ) : (
                                <Sparkles className="h-4 w-4 text-cl-primary-deep shrink-0" />
                              )}
                              <span className="font-mono text-base font-semibold text-cl-text-primary break-all">
                                {domain.domain}
                              </span>
                              {domain.isPrimary && <Badge variant="primary">Primary</Badge>}
                              <Badge variant="outline">
                                {domain.kind === 'custom'
                                  ? 'Custom Domain'
                                  : domain.subdomainLabel?.includes('.')
                                    ? 'Nested Subdomain'
                                    : 'Default Subdomain'}
                              </Badge>
                              <Badge variant={statusBadge.variant}>{statusBadge.label}</Badge>
                            </div>

                            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-cl-text-secondary">
                              <span>
                                Website:{' '}
                                <strong className="text-cl-text-primary">
                                  {domain.websiteName}
                                </strong>
                              </span>
                              <span>
                                Organization ID:{' '}
                                <code className="text-[11px]">{domain.organizationId}</code>
                              </span>
                              {domain.lastCheckedAt && (
                                <span>
                                  Last checked:{' '}
                                  {domain.lastCheckedAt.toLocaleString([], {
                                    month: 'short',
                                    day: 'numeric',
                                    hour: '2-digit',
                                    minute: '2-digit',
                                  })}
                                </span>
                              )}
                            </div>

                            {/* Health Indicators */}
                            <div className="flex flex-wrap items-center gap-3 pt-1">
                              <div className="inline-flex items-center gap-1.5 text-xs">
                                <span className="text-cl-text-secondary">Ownership:</span>
                                <Badge variant={ownBadge.variant}>{ownBadge.label}</Badge>
                              </div>
                              <div className="inline-flex items-center gap-1.5 text-xs">
                                <span className="text-cl-text-secondary">DNS:</span>
                                <Badge variant={dnsBadge.variant}>{dnsBadge.label}</Badge>
                              </div>
                              <div className="inline-flex items-center gap-1.5 text-xs">
                                <span className="text-cl-text-secondary">SSL:</span>
                                <Badge variant={sslBadge.variant}>{sslBadge.label}</Badge>
                              </div>
                            </div>
                          </div>

                          {/* Card Action Controls */}
                          <div className="flex flex-wrap items-center gap-2 shrink-0">
                            {canManageDomains && (
                              <Button
                                size="sm"
                                variant="secondary"
                                icon={<RefreshCw className="h-3.5 w-3.5" />}
                                loading={verifyingDomainId === domain.id}
                                onClick={() => void handleVerifyDomain(domain)}
                              >
                                Verify Now
                              </Button>
                            )}
                            {canManageDomains && !domain.isPrimary && (
                              <Button
                                size="sm"
                                variant="outline"
                                icon={<Star className="h-3.5 w-3.5" />}
                                loading={primaryChangingId === domain.id}
                                disabled={!canBecomePrimary}
                                title={
                                  canBecomePrimary
                                    ? 'Set as canonical website domain'
                                    : 'Custom domains require TXT ownership verification before becoming primary'
                                }
                                onClick={() => void handleSetPrimary(domain)}
                              >
                                Make Primary
                              </Button>
                            )}
                            <Link
                              href={`${ROUTES.WEBSTUDIO.SITE}?host=${encodeURIComponent(domain.domain)}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center justify-center h-8 px-3 text-sm gap-1.5 font-medium rounded-[var(--cl-radius-md)] border border-cl-border bg-cl-surface text-cl-text-primary hover:bg-cl-primary-10/60 transition-colors"
                            >
                              <ExternalLink className="h-3.5 w-3.5" />
                              Test Route
                            </Link>
                            <Button
                              size="sm"
                              variant="ghost"
                              icon={
                                isExpanded ? (
                                  <ChevronUp className="h-3.5 w-3.5" />
                                ) : (
                                  <ChevronDown className="h-3.5 w-3.5" />
                                )
                              }
                              onClick={() =>
                                setExpandedDnsIds((prev) => ({
                                  ...prev,
                                  [domain.id]: !isExpanded,
                                }))
                              }
                            >
                              DNS Setup
                            </Button>
                            {canManageDomains && (
                              <Button
                                size="sm"
                                variant="ghost"
                                className="text-cl-error hover:bg-cl-error-10 hover:text-cl-error"
                                icon={<Trash2 className="h-3.5 w-3.5" />}
                                onClick={() => setRemoveTarget(domain)}
                              >
                                Remove
                              </Button>
                            )}
                          </div>
                        </div>

                        {/* Last Error / Guidance Note */}
                        {domain.lastError && domain.status !== 'connected' && (
                          <div
                            className={`rounded-lg px-3 py-2 text-xs flex items-start gap-2 ${
                              domain.status === 'error'
                                ? 'bg-cl-error-10 text-cl-error'
                                : 'bg-cl-border/35 text-cl-text-secondary'
                            }`}
                          >
                            {domain.status === 'error' ? (
                              <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5" />
                            ) : (
                              <Info className="h-4 w-4 shrink-0 mt-0.5 text-cl-primary-deep" />
                            )}
                            <span>{domain.lastError}</span>
                          </div>
                        )}

                        {/* Expanded DNS & Lifecycle Stepper */}
                        {isExpanded && (
                          <div className="pt-3 border-t border-cl-border space-y-4">
                            {/* Lifecycle Progress Bar */}
                            <div>
                              <div className="text-[11px] font-semibold uppercase tracking-wider text-cl-text-secondary mb-2">
                                Connection Workflow State
                              </div>
                              <div className="grid grid-cols-2 sm:grid-cols-6 gap-2">
                                {LIFECYCLE_STEPS.map((step, idx) => {
                                  const completed =
                                    domain.status === 'connected' || idx < stepIndex;
                                  const current =
                                    domain.status !== 'connected' &&
                                    domain.status !== 'error' &&
                                    idx === stepIndex;
                                  return (
                                    <div
                                      key={step.key}
                                      className={`px-2.5 py-1.5 rounded-md border text-[11px] flex items-center gap-1.5 ${
                                        completed
                                          ? 'border-cl-success/40 bg-cl-success-10/40 text-cl-success font-medium'
                                          : current
                                            ? 'border-cl-primary/50 bg-cl-primary-10 text-cl-primary-deep font-semibold'
                                            : 'border-cl-border bg-cl-bg/60 text-cl-text-secondary'
                                      }`}
                                    >
                                      {completed ? (
                                        <Check className="h-3 w-3 shrink-0" />
                                      ) : (
                                        <span className="text-[10px] font-bold">{idx + 1}.</span>
                                      )}
                                      <span className="truncate">{step.label}</span>
                                    </div>
                                  );
                                })}
                              </div>
                            </div>

                            {/* DNS Records Table */}
                            <div className="space-y-2">
                              <div className="text-[11px] font-semibold uppercase tracking-wider text-cl-text-secondary">
                                Required DNS Records
                              </div>
                              <div className="overflow-x-auto rounded-lg border border-cl-border">
                                <table className="w-full text-left text-xs">
                                  <thead className="bg-cl-bg text-cl-text-secondary border-b border-cl-border">
                                    <tr>
                                      <th className="py-2 px-3 font-medium">Type</th>
                                      <th className="py-2 px-3 font-medium">Name / Host</th>
                                      <th className="py-2 px-3 font-medium">Value / Target</th>
                                      <th className="py-2 px-3 font-medium">TTL</th>
                                      <th className="py-2 px-3 font-medium">Status</th>
                                    </tr>
                                  </thead>
                                  <tbody className="divide-y divide-cl-border">
                                    {records.map((rec) => {
                                      const recBadge = getRecordBadge(rec.status);
                                      const hostKey = `${domain.id}-${rec.id}-host`;
                                      const valKey = `${domain.id}-${rec.id}-val`;
                                      return (
                                        <tr key={rec.id} className="align-top">
                                          <td className="py-2.5 px-3">
                                            <span className="inline-flex px-2 py-0.5 rounded bg-cl-border/45 font-mono font-semibold text-cl-text-primary">
                                              {rec.type}
                                            </span>
                                          </td>
                                          <td className="py-2.5 px-3">
                                            <div className="flex items-center gap-1.5">
                                              <code className="font-mono text-cl-text-primary break-all">
                                                {rec.name}
                                              </code>
                                              <button
                                                type="button"
                                                onClick={() => void handleCopy(hostKey, rec.name)}
                                                className="p-1 rounded hover:bg-cl-border/40 text-cl-text-secondary cursor-pointer"
                                                aria-label={`Copy ${rec.type} host`}
                                              >
                                                {copiedKey === hostKey ? (
                                                  <Check className="h-3 w-3 text-cl-success" />
                                                ) : (
                                                  <Copy className="h-3 w-3" />
                                                )}
                                              </button>
                                            </div>
                                            <div className="text-[11px] text-cl-text-secondary mt-0.5">
                                              FQDN: {rec.fqdn}
                                            </div>
                                          </td>
                                          <td className="py-2.5 px-3">
                                            <div className="flex items-center gap-1.5">
                                              <code className="font-mono text-cl-text-primary break-all max-w-xs">
                                                {rec.value}
                                              </code>
                                              {rec.status !== 'unconfigured' && (
                                                <button
                                                  type="button"
                                                  onClick={() => void handleCopy(valKey, rec.value)}
                                                  className="p-1 rounded hover:bg-cl-border/40 text-cl-text-secondary cursor-pointer"
                                                  aria-label={`Copy ${rec.type} value`}
                                                >
                                                  {copiedKey === valKey ? (
                                                    <Check className="h-3 w-3 text-cl-success" />
                                                  ) : (
                                                    <Copy className="h-3 w-3" />
                                                  )}
                                                </button>
                                              )}
                                            </div>
                                            <div className="text-[11px] text-cl-text-secondary mt-0.5">
                                              {rec.note}
                                            </div>
                                          </td>
                                          <td className="py-2.5 px-3 font-mono text-cl-text-secondary">
                                            {rec.ttl}
                                          </td>
                                          <td className="py-2.5 px-3">
                                            <Badge variant={recBadge.variant}>{recBadge.label}</Badge>
                                          </td>
                                        </tr>
                                      );
                                    })}
                                  </tbody>
                                </table>
                              </div>
                            </div>
                          </div>
                        )}
                      </Card>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Verification & DNS Audit History */}
            <Card>
              <CardHeader>
                <div className="flex items-center gap-2">
                  <History className="h-4 w-4 text-cl-primary-deep" />
                  <CardTitle>Verification & DNS Audit Log</CardTitle>
                </div>
                <CardDescription>
                  Immutable DNS verification checks executed via public DNS-over-HTTPS or your
                  configured Craftline Verifier Worker.
                </CardDescription>
              </CardHeader>
              <CardContent>
                {filteredLogs.length === 0 ? (
                  <p className="text-sm text-cl-text-secondary py-2">
                    No verification checks recorded yet. Click &ldquo;Verify Now&rdquo; on any
                    domain above to inspect live DNS TXT, A, and CNAME records.
                  </p>
                ) : (
                  <div className="divide-y divide-cl-border">
                    {filteredLogs.slice(0, 12).map((log) => (
                      <div
                        key={log.id}
                        className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                      >
                        <div className="space-y-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-mono font-semibold text-cl-text-primary">
                              {log.domain}
                            </span>
                            <Badge variant="outline">{log.checkType}</Badge>
                            <Badge
                              variant={
                                log.result === 'passed'
                                  ? 'success'
                                  : log.result === 'failed'
                                    ? 'error'
                                    : log.result === 'infra_unconfigured'
                                      ? 'default'
                                      : 'warning'
                              }
                            >
                              {log.result}
                            </Badge>
                          </div>
                          <p className="text-cl-text-secondary">{log.message}</p>
                          {log.observedRecords.length > 0 && (
                            <div className="font-mono text-[11px] text-cl-text-secondary">
                              Observed DNS: {log.observedRecords.join(', ')}
                            </div>
                          )}
                        </div>
                        <span className="text-cl-text-secondary shrink-0">
                          {log.checkedAt.toLocaleString()}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </>
        )}
      </div>

      {/* Connect Custom Domain Guided Wizard */}
      <Dialog
        open={customModalOpen}
        onClose={() => setCustomModalOpen(false)}
        title={wizardCreatedDomain ? 'Configure DNS & Ownership' : 'Connect Custom Domain'}
        description={
          wizardCreatedDomain
            ? `Follow these steps at your DNS registrar to verify ownership of ${wizardCreatedDomain.domain}.`
            : 'Attach a domain you own (e.g. acme.com, www.acme.com, or shop.acme.com) to a Craftline website.'
        }
        maxWidth="lg"
      >
        {!wizardCreatedDomain ? (
          <div className="space-y-4">
            <Select
              label="Target Website"
              value={customTargetSiteId}
              onChange={(e) => setCustomTargetSiteId(e.target.value)}
              options={projects.map((p) => ({ value: p.id, label: p.name }))}
            />

            <Input
              label="Domain Name"
              placeholder="e.g. www.acme.com or acme.com"
              value={customDomainInput}
              onChange={(e) => setCustomDomainInput(e.target.value)}
              error={customValidation && !customValidation.valid ? customValidation.error : undefined}
              hint={`Supports root apex domains (acme.com) and subdomains (www.acme.com, shop.acme.com). For *.${infra.rootDomain}, use Claim Subdomain instead.`}
            />

            {customValidation?.valid && (
              <div className="rounded-lg border border-cl-border bg-cl-bg p-3 text-xs space-y-1">
                <div className="flex items-center gap-1.5 font-medium text-cl-text-primary">
                  <ShieldCheck className="h-4 w-4 text-cl-success" />
                  Ready to generate ownership TXT challenge
                </div>
                <div className="text-cl-text-secondary">
                  Verification host:{' '}
                  <code className="font-mono text-cl-text-primary">
                    {customValidation.verificationRecordName}
                  </code>
                </div>
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <Button variant="outline" onClick={() => setCustomModalOpen(false)}>
                Cancel
              </Button>
              <Button
                variant="primary"
                loading={customSubmitting}
                disabled={!customTargetSiteId || !customValidation?.valid}
                onClick={() => void handleAddCustomDomain()}
              >
                Continue to DNS Setup
              </Button>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="rounded-lg border border-cl-border bg-cl-bg p-3 text-xs space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-cl-text-primary">
                  {wizardCreatedDomain.domain}
                </span>
                <Badge variant={STATUS_META[wizardCreatedDomain.status].variant}>
                  {STATUS_META[wizardCreatedDomain.status].label}
                </Badge>
              </div>
              <p className="text-cl-text-secondary">
                1. Add the TXT record below to prove domain ownership (prevents domain hijacking).{' '}
                2. Add A/CNAME routing records once hosting targets are configured.
              </p>
            </div>

            <div className="space-y-2 max-h-64 overflow-y-auto">
              {buildRequiredDnsRecords(wizardCreatedDomain, infra).records.map((rec) => {
                const key = `wiz-${rec.id}`;
                return (
                  <div
                    key={rec.id}
                    className="rounded-lg border border-cl-border p-3 text-xs space-y-1.5"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-mono font-semibold text-cl-text-primary">
                        {rec.type} • Host: {rec.name}
                      </span>
                      <Badge variant={getRecordBadge(rec.status).variant}>
                        {getRecordBadge(rec.status).label}
                      </Badge>
                    </div>
                    <div className="flex items-center justify-between gap-2 bg-cl-bg px-2.5 py-1.5 rounded font-mono text-[11px] break-all">
                      <span>{rec.value}</span>
                      {rec.status !== 'unconfigured' && (
                        <button
                          type="button"
                          onClick={() => void handleCopy(key, rec.value)}
                          className="shrink-0 p-1 rounded hover:bg-cl-border/40 text-cl-text-secondary cursor-pointer"
                          aria-label={`Copy ${rec.type} value`}
                        >
                          {copiedKey === key ? (
                            <Check className="h-3.5 w-3.5 text-cl-success" />
                          ) : (
                            <Copy className="h-3.5 w-3.5" />
                          )}
                        </button>
                      )}
                    </div>
                    <p className="text-[11px] text-cl-text-secondary">{rec.note}</p>
                  </div>
                );
              })}
            </div>

            <div className="flex items-center justify-between gap-2 pt-2">
              <Button variant="outline" onClick={() => setCustomModalOpen(false)}>
                Done for Now
              </Button>
              <Button
                variant="primary"
                icon={<RefreshCw className="h-3.5 w-3.5" />}
                loading={verifyingDomainId === wizardCreatedDomain.id}
                onClick={() => void handleVerifyDomain(wizardCreatedDomain)}
              >
                Verify Ownership & DNS
              </Button>
            </div>
          </div>
        )}
      </Dialog>

      {/* Claim / Nested Craftline Subdomain Dialog */}
      <Dialog
        open={subdomainModalOpen}
        onClose={() => setSubdomainModalOpen(false)}
        title="Claim Craftline Subdomain"
        description={`Reserve a primary slug ({slug}.${infra.rootDomain}) or nested subdomain (shop.{slug}.${infra.rootDomain}).`}
      >
        <div className="space-y-4">
          <Select
            label="Target Website"
            value={subTargetSiteId}
            onChange={(e) => setSubTargetSiteId(e.target.value)}
            options={projects.map((p) => ({ value: p.id, label: p.name }))}
          />

          <Input
            label={`Subdomain under .${infra.rootDomain}`}
            placeholder="e.g. acme or shop.acme"
            value={subInput}
            onChange={(e) => setSubInput(e.target.value)}
            error={
              subdomainValidation && !subdomainValidation.valid
                ? subdomainValidation.error
                : undefined
            }
            hint={
              subdomainValidation?.valid
                ? `Will reserve: ${subdomainValidation.fqdn}`
                : 'Up to 2 subdomain labels (single slug or nested section like shop.acme).'
            }
          />

          <label className="flex items-center gap-2 text-sm text-cl-text-primary cursor-pointer select-none">
            <input
              type="checkbox"
              checked={subMakePrimary}
              onChange={(e) => setSubMakePrimary(e.target.checked)}
              className="rounded border-cl-border"
            />
            Set as primary domain for this website
          </label>

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setSubdomainModalOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="primary"
              loading={subSubmitting}
              disabled={!subTargetSiteId || !subdomainValidation?.valid}
              onClick={() => void handleClaimSubdomain()}
            >
              Claim Subdomain
            </Button>
          </div>
        </div>
      </Dialog>

      {/* Remove Domain Confirmation Dialog */}
      <Dialog
        open={Boolean(removeTarget)}
        onClose={() => setRemoveTarget(null)}
        title="Remove Domain"
        description={
          removeTarget
            ? `Disconnect ${removeTarget.domain} from ${removeTarget.websiteName}?`
            : undefined
        }
      >
        {removeTarget && (
          <div className="space-y-4">
            <div className="rounded-lg border border-cl-warning/40 bg-cl-warning-10/30 p-3 text-xs text-cl-text-secondary flex items-start gap-2">
              <AlertTriangle className="h-4 w-4 text-cl-warning shrink-0 mt-0.5" />
              <span>
                Removing this domain releases its atomic reservation so another site can claim it
                later. Default Craftline subdomains cannot be removed if they are the only
                subdomain for the site, and active primary domains require selecting a new primary
                first.
              </span>
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setRemoveTarget(null)}>
                Cancel
              </Button>
              <Button variant="danger" loading={removing} onClick={() => void handleConfirmRemove()}>
                Remove Domain
              </Button>
            </div>
          </div>
        )}
      </Dialog>
    </PlatformShell>
  );
}
