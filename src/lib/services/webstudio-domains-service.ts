import {
  collection,
  deleteDoc,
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
import type { WebStudioProject } from '@/lib/types/webstudio';
import type {
  DomainCheckResult,
  DomainCheckType,
  DomainLifecycleStatus,
  WebStudioDomain,
  WebStudioDomainVerification,
  WebStudioSitePublication,
} from '@/lib/types/webstudio-domain';
import { getHostingInfrastructureConfig } from '@/lib/webstudio/hosting-infra';
import {
  evaluateDomainLifecycleState,
  generateOwnershipToken,
  normalizeSubdomainSlug,
  validateCraftlineSubdomain,
  validateCustomDomain,
} from '@/lib/webstudio/domain-validation';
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

function mapDomain(id: string, data: Record<string, unknown>): WebStudioDomain {
  return {
    id,
    organizationId: String(data.organizationId ?? ''),
    workspaceId: String(data.workspaceId ?? ''),
    websiteId: String(data.websiteId ?? ''),
    websiteName: String(data.websiteName ?? ''),
    domain: String(data.domain ?? id),
    kind: data.kind === 'custom' ? 'custom' : 'subdomain',
    subdomainLabel: typeof data.subdomainLabel === 'string' ? data.subdomainLabel : null,
    rootDomain: String(data.rootDomain ?? 'craftline.site'),
    isPrimary: Boolean(data.isPrimary),
    status: (data.status as DomainLifecycleStatus) ?? 'domain_added',
    ownershipStatus:
      data.ownershipStatus === 'verified' || data.ownershipStatus === 'failed'
        ? data.ownershipStatus
        : 'pending',
    dnsStatus:
      data.dnsStatus === 'configured' ||
      data.dnsStatus === 'mismatch' ||
      data.dnsStatus === 'not_configured'
        ? data.dnsStatus
        : 'pending',
    sslStatus:
      data.sslStatus === 'active' || data.sslStatus === 'pending' || data.sslStatus === 'error'
        ? data.sslStatus
        : 'not_provisioned',
    verificationRecordName: String(data.verificationRecordName ?? ''),
    verificationToken: String(data.verificationToken ?? ''),
    expectedDnsTarget: String(data.expectedDnsTarget ?? ''),
    expectedARecords: Array.isArray(data.expectedARecords)
      ? data.expectedARecords.map(String)
      : [],
    lastCheckedAt: toNullableDate(data.lastCheckedAt),
    lastError: String(data.lastError ?? ''),
    verifiedAt: toNullableDate(data.verifiedAt),
    createdBy: String(data.createdBy ?? ''),
    updatedBy: String(data.updatedBy ?? ''),
    createdAt: toDate(data.createdAt),
    updatedAt: toDate(data.updatedAt),
  };
}

function mapVerification(id: string, data: Record<string, unknown>): WebStudioDomainVerification {
  return {
    id,
    domainId: String(data.domainId ?? ''),
    domain: String(data.domain ?? ''),
    organizationId: String(data.organizationId ?? ''),
    workspaceId: String(data.workspaceId ?? ''),
    websiteId: String(data.websiteId ?? ''),
    checkType: (data.checkType as DomainCheckType) ?? 'ownership_txt',
    result: (data.result as DomainCheckResult) ?? 'pending',
    observedRecords: Array.isArray(data.observedRecords)
      ? data.observedRecords.map(String)
      : [],
    message: String(data.message ?? ''),
    checkedBy: String(data.checkedBy ?? ''),
    checkedAt: toDate(data.checkedAt),
  };
}

function mapPublication(id: string, data: Record<string, unknown>): WebStudioSitePublication {
  return {
    id,
    websiteId: String(data.websiteId ?? id),
    organizationId: String(data.organizationId ?? ''),
    workspaceId: String(data.workspaceId ?? ''),
    websiteName: String(data.websiteName ?? ''),
    siteSlug: String(data.siteSlug ?? ''),
    defaultSubdomain: String(data.defaultSubdomain ?? ''),
    primaryDomain: String(data.primaryDomain ?? ''),
    publicationStatus:
      data.publicationStatus === 'ready' || data.publicationStatus === 'draft_only'
        ? data.publicationStatus
        : 'infra_pending',
    pageCount: typeof data.pageCount === 'number' ? data.pageCount : 1,
    lastSyncedAt: toDate(data.lastSyncedAt),
    updatedBy: String(data.updatedBy ?? ''),
    createdAt: toDate(data.createdAt),
    updatedAt: toDate(data.updatedAt),
  };
}

/**
 * Checks whether a deterministic domain document ID is unclaimed across all organizations.
 * A permission-denied response on getDoc means another tenant already owns that domain doc ID.
 */
async function assertDomainAvailable(fqdn: string): Promise<boolean> {
  const db = requireFirebaseDb();
  try {
    const existing = await getDoc(doc(db, COLLECTIONS.WEBSTUDIO_DOMAINS, fqdn));
    return !existing.exists();
  } catch (err) {
    const code = (err as { code?: string })?.code ?? '';
    if (code.includes('permission-denied')) {
      return false;
    }
    throw err;
  }
}

export async function getWorkspaceDomains(
  workspaceId: string,
  maxItems = 100
): Promise<WebStudioDomain[]> {
  const db = requireFirebaseDb();
  const q = query(
    collection(db, COLLECTIONS.WEBSTUDIO_DOMAINS),
    where('workspaceId', '==', workspaceId),
    limit(maxItems)
  );
  const snap = await getDocs(q);
  return snap.docs
    .map((d) => mapDomain(d.id, d.data()))
    .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
}

export async function getWorkspaceSitePublications(
  workspaceId: string,
  maxItems = 100
): Promise<WebStudioSitePublication[]> {
  const db = requireFirebaseDb();
  const q = query(
    collection(db, COLLECTIONS.WEBSTUDIO_SITE_PUBLICATIONS),
    where('workspaceId', '==', workspaceId),
    limit(maxItems)
  );
  const snap = await getDocs(q);
  return snap.docs
    .map((d) => mapPublication(d.id, d.data()))
    .sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime());
}

export async function getDomainVerificationLogs(
  workspaceId: string,
  domainId?: string,
  maxItems = 30
): Promise<WebStudioDomainVerification[]> {
  const db = requireFirebaseDb();
  const q = query(
    collection(db, COLLECTIONS.WEBSTUDIO_DOMAIN_VERIFICATIONS),
    where('workspaceId', '==', workspaceId),
    limit(Math.max(maxItems * 2, 60))
  );
  const snap = await getDocs(q);
  return snap.docs
    .map((d) => mapVerification(d.id, d.data()))
    .filter((entry) => (!domainId ? true : entry.domainId === domainId))
    .sort((a, b) => b.checkedAt.getTime() - a.checkedAt.getTime())
    .slice(0, maxItems);
}

/**
 * Ensures a website has its default `{slug}.craftline.site` subdomain and publication metadata.
 */
export async function ensureDefaultWebsiteSubdomain(params: {
  organizationId: string;
  workspaceId: string;
  website: WebStudioProject;
  actorId: string;
}): Promise<{ domain: WebStudioDomain; publication: WebStudioSitePublication }> {
  const db = requireFirebaseDb();
  const infra = getHostingInfrastructureConfig();
  const { organizationId, workspaceId, website, actorId } = params;

  const existingDomainsSnap = await getDocs(
    query(
      collection(db, COLLECTIONS.WEBSTUDIO_DOMAINS),
      where('workspaceId', '==', workspaceId),
      where('websiteId', '==', website.id),
      limit(20)
    )
  );
  const existingDomains = existingDomainsSnap.docs.map((d) => mapDomain(d.id, d.data()));
  const existingSubdomain = existingDomains.find((d) => d.kind === 'subdomain');

  const pubRef = doc(db, COLLECTIONS.WEBSTUDIO_SITE_PUBLICATIONS, website.id);
  const pubSnap = await getDoc(pubRef);

  if (existingSubdomain && pubSnap.exists()) {
    return {
      domain: existingSubdomain,
      publication: mapPublication(pubSnap.id, pubSnap.data()),
    };
  }

  let chosenSub = existingSubdomain;
  let chosenSlug = existingSubdomain?.subdomainLabel ?? normalizeSubdomainSlug(website.name);

  if (!chosenSub) {
    let candidateSlug = chosenSlug;
    let candidateFqdn = `${candidateSlug}.${infra.rootDomain}`;
    const free = await assertDomainAvailable(candidateFqdn);
    if (!free) {
      const suffix = website.id.replace(/[^a-z0-9]/gi, '').toLowerCase().slice(-4) || 'site';
      candidateSlug = `${candidateSlug.slice(0, 42)}-${suffix}`;
      candidateFqdn = `${candidateSlug}.${infra.rootDomain}`;
      const freeWithSuffix = await assertDomainAvailable(candidateFqdn);
      if (!freeWithSuffix) {
        throw new AppError(
          `Unable to reserve a unique default subdomain for "${website.name}".`,
          'webstudio/domain-collision',
          409
        );
      }
    }

    const lifecycle = evaluateDomainLifecycleState({
      kind: 'subdomain',
      txtVerified: true,
      dnsMatched: infra.subdomainRoutingActive && infra.isConfigured,
      dnsMismatchDetected: false,
      sslActive: infra.sslProvisioningEnabled && infra.subdomainRoutingActive,
      infra,
    });

    const isPrimary = existingDomains.every((d) => !d.isPrimary);
    const domainRef = doc(db, COLLECTIONS.WEBSTUDIO_DOMAINS, candidateFqdn);
    const domainPayload = {
      organizationId,
      workspaceId,
      websiteId: website.id,
      websiteName: website.name,
      domain: candidateFqdn,
      kind: 'subdomain' as const,
      subdomainLabel: candidateSlug,
      rootDomain: infra.rootDomain,
      isPrimary,
      status: lifecycle.status,
      ownershipStatus: lifecycle.ownershipStatus,
      dnsStatus: lifecycle.dnsStatus,
      sslStatus: lifecycle.sslStatus,
      verificationRecordName: `_craftline-verify.${candidateFqdn}`,
      verificationToken: generateOwnershipToken(),
      expectedDnsTarget: infra.cnameTarget ?? '',
      expectedARecords: infra.aRecords,
      lastCheckedAt: serverTimestamp(),
      lastError: infra.subdomainRoutingActive ? '' : lifecycle.summary,
      verifiedAt: serverTimestamp(),
      createdBy: actorId,
      updatedBy: actorId,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await setDoc(domainRef, domainPayload);
    const now = new Date();
    chosenSlug = candidateSlug;
    chosenSub = {
      id: candidateFqdn,
      ...domainPayload,
      lastCheckedAt: now,
      verifiedAt: now,
      createdAt: now,
      updatedAt: now,
    };
  }

  if (pubSnap.exists()) {
    return {
      domain: chosenSub,
      publication: mapPublication(pubSnap.id, pubSnap.data()),
    };
  }

  const primary = existingDomains.find((d) => d.isPrimary)?.domain ?? chosenSub.domain;
  const pubPayload = {
    websiteId: website.id,
    organizationId,
    workspaceId,
    websiteName: website.name,
    siteSlug: chosenSlug,
    defaultSubdomain: chosenSub.domain,
    primaryDomain: primary,
    publicationStatus: infra.subdomainRoutingActive && infra.isConfigured ? ('ready' as const) : ('infra_pending' as const),
    pageCount: website.pages.length,
    lastSyncedAt: serverTimestamp(),
    updatedBy: actorId,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  await setDoc(pubRef, pubPayload);
  const now = new Date();
  return {
    domain: chosenSub,
    publication: {
      id: website.id,
      ...pubPayload,
      lastSyncedAt: now,
      createdAt: now,
      updatedAt: now,
    },
  };
}

export async function claimCraftlineSubdomain(params: {
  organizationId: string;
  workspaceId: string;
  websiteId: string;
  websiteName: string;
  subdomainInput: string;
  makePrimary?: boolean;
  actorId: string;
}): Promise<WebStudioDomain> {
  const infra = getHostingInfrastructureConfig();
  const check = validateCraftlineSubdomain(params.subdomainInput, infra.rootDomain);
  if (!check.valid) {
    throw new AppError(check.error ?? 'Invalid subdomain.', 'webstudio/invalid-subdomain', 400);
  }

  const available = await assertDomainAvailable(check.fqdn);
  if (!available) {
    throw new AppError(
      `"${check.fqdn}" is already claimed by another website or organization.`,
      'webstudio/domain-taken',
      409
    );
  }

  const lifecycle = evaluateDomainLifecycleState({
    kind: 'subdomain',
    txtVerified: true,
    dnsMatched: infra.subdomainRoutingActive && infra.isConfigured,
    dnsMismatchDetected: false,
    sslActive: infra.sslProvisioningEnabled && infra.subdomainRoutingActive,
    infra,
  });

  const db = requireFirebaseDb();
  const domainRef = doc(db, COLLECTIONS.WEBSTUDIO_DOMAINS, check.fqdn);
  const payload = {
    organizationId: params.organizationId,
    workspaceId: params.workspaceId,
    websiteId: params.websiteId,
    websiteName: params.websiteName,
    domain: check.fqdn,
    kind: 'subdomain' as const,
    subdomainLabel: check.subdomainLabel,
    rootDomain: infra.rootDomain,
    isPrimary: Boolean(params.makePrimary),
    status: lifecycle.status,
    ownershipStatus: lifecycle.ownershipStatus,
    dnsStatus: lifecycle.dnsStatus,
    sslStatus: lifecycle.sslStatus,
    verificationRecordName: `_craftline-verify.${check.fqdn}`,
    verificationToken: generateOwnershipToken(),
    expectedDnsTarget: infra.cnameTarget ?? '',
    expectedARecords: infra.aRecords,
    lastCheckedAt: serverTimestamp(),
    lastError: infra.subdomainRoutingActive ? '' : lifecycle.summary,
    verifiedAt: serverTimestamp(),
    createdBy: params.actorId,
    updatedBy: params.actorId,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (params.makePrimary) {
    const siteDomainsSnap = await getDocs(
      query(
        collection(db, COLLECTIONS.WEBSTUDIO_DOMAINS),
        where('workspaceId', '==', params.workspaceId),
        where('websiteId', '==', params.websiteId),
        limit(25)
      )
    );
    const batch = writeBatch(db);
    for (const d of siteDomainsSnap.docs) {
      if (d.data().isPrimary) {
        batch.update(d.ref, {
          isPrimary: false,
          updatedBy: params.actorId,
          updatedAt: serverTimestamp(),
        });
      }
    }
    const pubRef = doc(db, COLLECTIONS.WEBSTUDIO_SITE_PUBLICATIONS, params.websiteId);
    const pubSnap = await getDoc(pubRef);
    batch.set(domainRef, payload);
    if (pubSnap.exists()) {
      batch.update(pubRef, {
        primaryDomain: check.fqdn,
        updatedBy: params.actorId,
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } else {
    await setDoc(domainRef, payload);
  }

  const now = new Date();
  return {
    id: check.fqdn,
    ...payload,
    lastCheckedAt: now,
    verifiedAt: now,
    createdAt: now,
    updatedAt: now,
  };
}

export async function addCustomDomain(params: {
  organizationId: string;
  workspaceId: string;
  websiteId: string;
  websiteName: string;
  rawDomain: string;
  actorId: string;
}): Promise<WebStudioDomain> {
  const infra = getHostingInfrastructureConfig();
  const check = validateCustomDomain(params.rawDomain, infra.rootDomain);
  if (!check.valid) {
    throw new AppError(check.error ?? 'Invalid custom domain.', 'webstudio/invalid-domain', 400);
  }

  const available = await assertDomainAvailable(check.fqdn);
  if (!available) {
    throw new AppError(
      `"${check.fqdn}" is already registered to another site. Ownership takeover is blocked.`,
      'webstudio/domain-taken',
      409
    );
  }

  const db = requireFirebaseDb();
  const domainRef = doc(db, COLLECTIONS.WEBSTUDIO_DOMAINS, check.fqdn);
  const payload = {
    organizationId: params.organizationId,
    workspaceId: params.workspaceId,
    websiteId: params.websiteId,
    websiteName: params.websiteName,
    domain: check.fqdn,
    kind: 'custom' as const,
    subdomainLabel: null,
    rootDomain: check.rootDomain,
    isPrimary: false,
    status: 'ownership_verification_pending' as const,
    ownershipStatus: 'pending' as const,
    dnsStatus: infra.isConfigured ? ('pending' as const) : ('not_configured' as const),
    sslStatus: 'not_provisioned' as const,
    verificationRecordName: check.verificationRecordName,
    verificationToken: generateOwnershipToken(),
    expectedDnsTarget: infra.cnameTarget ?? '',
    expectedARecords: infra.aRecords,
    lastCheckedAt: null,
    lastError: '',
    verifiedAt: null,
    createdBy: params.actorId,
    updatedBy: params.actorId,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  await setDoc(domainRef, payload);
  const now = new Date();
  return {
    id: check.fqdn,
    ...payload,
    createdAt: now,
    updatedAt: now,
  };
}

async function queryPublicDns(
  name: string,
  type: 'TXT' | 'CNAME' | 'A',
  verifierWorkerUrl: string | null
): Promise<string[]> {
  if (verifierWorkerUrl) {
    const resp = await fetch(
      `${verifierWorkerUrl}/verify-dns?name=${encodeURIComponent(name)}&type=${type}`,
      { method: 'GET' }
    );
    if (resp.ok) {
      const json = (await resp.json()) as { records?: string[] };
      if (Array.isArray(json.records)) return json.records;
    }
  }

  // Public DNS-over-HTTPS fallback (Google Public DNS JSON API)
  const resp = await fetch(
    `https://dns.google/resolve?name=${encodeURIComponent(name)}&type=${type}`,
    { headers: { Accept: 'application/dns-json' } }
  );
  if (!resp.ok) return [];
  const data = (await resp.json()) as { Answer?: Array<{ data?: string }> };
  if (!Array.isArray(data.Answer)) return [];
  return data.Answer.map((ans) =>
    String(ans.data ?? '')
      .replace(/^"+|"+$/g, '')
      .replace(/\.+$/, '')
      .trim()
  ).filter(Boolean);
}

export type DnsInspectorRecordType = 'A' | 'AAAA' | 'CNAME' | 'TXT' | 'MX' | 'NS' | 'CAA';

export async function inspectPublicDnsRecords(
  hostname: string,
  recordType: DnsInspectorRecordType
): Promise<{
  hostname: string;
  recordType: DnsInspectorRecordType;
  records: Array<{ value: string; ttl: number | null }>;
  resolver: string;
}> {
  const cleanHost = hostname
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, '')
    .split('/')[0]
    .split(':')[0]
    .replace(/\.+$/, '');
  if (!cleanHost) {
    throw new AppError('Enter a valid domain or hostname to inspect.', 'hosting/invalid-host', 400);
  }

  const infra = getHostingInfrastructureConfig();
  if (infra.verifierWorkerUrl && (recordType === 'TXT' || recordType === 'CNAME' || recordType === 'A')) {
    try {
      const resp = await fetch(
        `${infra.verifierWorkerUrl}/verify-dns?name=${encodeURIComponent(cleanHost)}&type=${recordType}`,
        { method: 'GET' }
      );
      if (resp.ok) {
        const json = (await resp.json()) as { records?: string[] };
        if (Array.isArray(json.records)) {
          return {
            hostname: cleanHost,
            recordType,
            records: json.records.map((value) => ({ value, ttl: null })),
            resolver: 'Edge DNS Verifier',
          };
        }
      }
    } catch {
      // Fall back cleanly to Google Public DNS-over-HTTPS
    }
  }

  const resp = await fetch(
    `https://dns.google/resolve?name=${encodeURIComponent(cleanHost)}&type=${recordType}`,
    { headers: { Accept: 'application/dns-json' } }
  );
  if (!resp.ok) {
    throw new AppError('DNS lookup service returned an error response.', 'hosting/dns-lookup-failed', 502);
  }
  const data = (await resp.json()) as {
    Answer?: Array<{ data?: string; TTL?: number }>;
  };
  const records = Array.isArray(data.Answer)
    ? data.Answer.map((ans) => ({
        value: String(ans.data ?? '')
          .replace(/^"+|"+$/g, '')
          .replace(/\.+$/, '')
          .trim(),
        ttl: typeof ans.TTL === 'number' ? ans.TTL : null,
      })).filter((r) => Boolean(r.value))
    : [];

  return {
    hostname: cleanHost,
    recordType,
    records,
    resolver: 'Public DNS-over-HTTPS',
  };
}

/**
 * Runs live DNS verification checks (TXT ownership + configured A/CNAME targets) and logs
 * an immutable audit record in `webstudioDomainVerifications`.
 */
export async function verifyDomainConnection(params: {
  domainRecord: WebStudioDomain;
  actorId: string;
}): Promise<{ updated: WebStudioDomain; log: WebStudioDomainVerification }> {
  const { domainRecord, actorId } = params;
  const infra = getHostingInfrastructureConfig();
  const db = requireFirebaseDb();

  let txtVerified = domainRecord.kind === 'subdomain';
  let observedRecords: string[] = [];
  let dnsMatched = false;
  let dnsMismatchDetected = false;
  let checkType: DomainCheckType = domainRecord.kind === 'custom' ? 'ownership_txt' : 'dns_records';
  let checkResult: DomainCheckResult = 'pending';

  if (domainRecord.kind === 'custom') {
    const txtAnswers = await queryPublicDns(
      domainRecord.verificationRecordName,
      'TXT',
      infra.verifierWorkerUrl
    ).catch((): string[] => []);
    observedRecords = txtAnswers;
    txtVerified = txtAnswers.some((v) => v.includes(domainRecord.verificationToken));
  }

  if (txtVerified && infra.isConfigured) {
    checkType = 'dns_records';
    const isApex = domainRecord.domain.split('.').length === 2;
    if (domainRecord.kind === 'custom' && isApex && infra.aRecords.length > 0) {
      const aAnswers = await queryPublicDns(domainRecord.domain, 'A', infra.verifierWorkerUrl).catch(
        (): string[] => []
      );
      observedRecords = aAnswers;
      dnsMatched = infra.aRecords.some((ip) => aAnswers.includes(ip));
      dnsMismatchDetected = !dnsMatched && aAnswers.length > 0;
    } else if (infra.cnameTarget) {
      const cnameAnswers = await queryPublicDns(
        domainRecord.domain,
        'CNAME',
        infra.verifierWorkerUrl
      ).catch((): string[] => []);
      observedRecords = cnameAnswers;
      dnsMatched = cnameAnswers.some(
        (ans) => ans.toLowerCase() === infra.cnameTarget!.toLowerCase()
      );
      dnsMismatchDetected = !dnsMatched && cnameAnswers.length > 0;
    }
  }

  const nextState = evaluateDomainLifecycleState({
    kind: domainRecord.kind,
    txtVerified,
    dnsMatched,
    dnsMismatchDetected,
    sslActive: false, // SSL provisioning requires live hosting CA issuance
    infra,
  });

  if (nextState.status === 'connected') {
    checkResult = 'passed';
  } else if (!infra.isConfigured && txtVerified) {
    checkResult = 'infra_unconfigured';
  } else if (nextState.status === 'error') {
    checkResult = 'failed';
  } else {
    checkResult = 'pending';
  }

  const domainUpdate: Record<string, unknown> = {
    status: nextState.status,
    ownershipStatus: nextState.ownershipStatus,
    dnsStatus: nextState.dnsStatus,
    sslStatus: nextState.sslStatus,
    expectedDnsTarget: infra.cnameTarget ?? domainRecord.expectedDnsTarget,
    expectedARecords: infra.aRecords.length > 0 ? infra.aRecords : domainRecord.expectedARecords,
    lastCheckedAt: serverTimestamp(),
    lastError: nextState.status === 'connected' ? '' : nextState.summary,
    updatedBy: actorId,
    updatedAt: serverTimestamp(),
  };

  if (nextState.ownershipStatus === 'verified' && !domainRecord.verifiedAt) {
    domainUpdate.verifiedAt = serverTimestamp();
  }

  await updateDoc(doc(db, COLLECTIONS.WEBSTUDIO_DOMAINS, domainRecord.id), domainUpdate);

  const verRef = doc(collection(db, COLLECTIONS.WEBSTUDIO_DOMAIN_VERIFICATIONS));
  const logPayload = {
    domainId: domainRecord.id,
    domain: domainRecord.domain,
    organizationId: domainRecord.organizationId,
    workspaceId: domainRecord.workspaceId,
    websiteId: domainRecord.websiteId,
    checkType,
    result: checkResult,
    observedRecords: observedRecords.slice(0, 10),
    message: nextState.summary.slice(0, 400),
    checkedBy: actorId,
    checkedAt: serverTimestamp(),
  };
  await setDoc(verRef, logPayload);

  const now = new Date();
  return {
    updated: {
      ...domainRecord,
      status: nextState.status,
      ownershipStatus: nextState.ownershipStatus,
      dnsStatus: nextState.dnsStatus,
      sslStatus: nextState.sslStatus,
      lastCheckedAt: now,
      lastError: nextState.status === 'connected' ? '' : nextState.summary,
      verifiedAt:
        nextState.ownershipStatus === 'verified' ? (domainRecord.verifiedAt ?? now) : null,
      updatedBy: actorId,
      updatedAt: now,
    },
    log: {
      id: verRef.id,
      ...logPayload,
      checkedAt: now,
    },
  };
}

export async function setPrimaryWebsiteDomain(params: {
  workspaceId: string;
  websiteId: string;
  targetDomain: WebStudioDomain;
  actorId: string;
}): Promise<void> {
  const { workspaceId, websiteId, targetDomain, actorId } = params;

  if (targetDomain.kind === 'custom' && targetDomain.ownershipStatus !== 'verified') {
    throw new AppError(
      'Custom domains must pass ownership verification before becoming the primary domain.',
      'webstudio/unverified-primary',
      400
    );
  }

  const db = requireFirebaseDb();
  const snap = await getDocs(
    query(
      collection(db, COLLECTIONS.WEBSTUDIO_DOMAINS),
      where('workspaceId', '==', workspaceId),
      where('websiteId', '==', websiteId),
      limit(30)
    )
  );

  const batch = writeBatch(db);
  for (const d of snap.docs) {
    const shouldBePrimary = d.id === targetDomain.id;
    if (Boolean(d.data().isPrimary) !== shouldBePrimary) {
      batch.update(d.ref, {
        isPrimary: shouldBePrimary,
        updatedBy: actorId,
        updatedAt: serverTimestamp(),
      });
    }
  }
  const pubRef = doc(db, COLLECTIONS.WEBSTUDIO_SITE_PUBLICATIONS, websiteId);
  const pubSnap = await getDoc(pubRef);
  if (pubSnap.exists()) {
    batch.update(pubRef, {
      primaryDomain: targetDomain.domain,
      updatedBy: actorId,
      updatedAt: serverTimestamp(),
    });
  }
  await batch.commit();
}

export async function removeWebsiteDomain(params: {
  domainRecord: WebStudioDomain;
  allWebsiteDomains: WebStudioDomain[];
}): Promise<void> {
  const { domainRecord, allWebsiteDomains } = params;
  if (domainRecord.isPrimary && allWebsiteDomains.length > 1) {
    throw new AppError(
      'Select a different primary domain before removing the current primary domain.',
      'webstudio/cannot-remove-primary',
      400
    );
  }
  if (domainRecord.kind === 'subdomain' && allWebsiteDomains.filter((d) => d.kind === 'subdomain').length <= 1) {
    throw new AppError(
      'Each website retains a default Craftline subdomain. Add another subdomain before removing this one.',
      'webstudio/default-subdomain-required',
      400
    );
  }
  const db = requireFirebaseDb();
  await deleteDoc(doc(db, COLLECTIONS.WEBSTUDIO_DOMAINS, domainRecord.id));
}

export async function resolveDomainAndPublicationByHost(rawHost: string): Promise<{
  domainRecord: WebStudioDomain | null;
  publication: WebStudioSitePublication | null;
  accessRestricted: boolean;
}> {
  const cleanHost = rawHost.trim().toLowerCase().split(':')[0].replace(/\.+$/, '');
  if (!cleanHost) {
    return { domainRecord: null, publication: null, accessRestricted: false };
  }
  const db = requireFirebaseDb();
  try {
    const domainSnap = await getDoc(doc(db, COLLECTIONS.WEBSTUDIO_DOMAINS, cleanHost));
    if (!domainSnap.exists()) {
      return { domainRecord: null, publication: null, accessRestricted: false };
    }
    const domainRecord = mapDomain(domainSnap.id, domainSnap.data());
    const pubSnap = await getDoc(
      doc(db, COLLECTIONS.WEBSTUDIO_SITE_PUBLICATIONS, domainRecord.websiteId)
    );
    const publication = pubSnap.exists() ? mapPublication(pubSnap.id, pubSnap.data()) : null;
    return { domainRecord, publication, accessRestricted: false };
  } catch (err) {
    const code = (err as { code?: string })?.code ?? '';
    if (code.includes('permission-denied')) {
      return { domainRecord: null, publication: null, accessRestricted: true };
    }
    throw err;
  }
}
