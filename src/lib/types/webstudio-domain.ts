export type DomainKind = 'subdomain' | 'custom';

export type DomainLifecycleStatus =
  | 'domain_added'
  | 'ownership_verification_pending'
  | 'dns_configuration_pending'
  | 'dns_verifying'
  | 'ssl_provisioning_pending'
  | 'connected'
  | 'error';

export type OwnershipStatus = 'pending' | 'verified' | 'failed';

export type DnsStatus = 'pending' | 'configured' | 'mismatch' | 'not_configured';

export type SslStatus = 'not_provisioned' | 'pending' | 'active' | 'error';

export type DomainCheckType = 'ownership_txt' | 'dns_records' | 'ssl_status';

export type DomainCheckResult = 'passed' | 'pending' | 'failed' | 'infra_unconfigured';

export interface HostingInfrastructureConfig {
  rootDomain: string;
  aRecords: string[];
  cnameTarget: string | null;
  verifierWorkerUrl: string | null;
  subdomainRoutingActive: boolean;
  sslProvisioningEnabled: boolean;
  isConfigured: boolean;
}

export interface DnsRecordSpec {
  id: string;
  purpose: 'ownership' | 'routing';
  type: 'A' | 'CNAME' | 'TXT';
  name: string;
  fqdn: string;
  value: string;
  ttl: string;
  status: 'verified' | 'pending' | 'unconfigured' | 'mismatch';
  note: string;
}

export interface WebStudioDomain {
  id: string; // Equals normalized domain FQDN for atomic uniqueness
  organizationId: string;
  workspaceId: string;
  websiteId: string;
  websiteName: string;
  domain: string;
  kind: DomainKind;
  subdomainLabel: string | null;
  rootDomain: string;
  isPrimary: boolean;
  status: DomainLifecycleStatus;
  ownershipStatus: OwnershipStatus;
  dnsStatus: DnsStatus;
  sslStatus: SslStatus;
  verificationRecordName: string;
  verificationToken: string;
  expectedDnsTarget: string;
  expectedARecords: string[];
  lastCheckedAt: Date | null;
  lastError: string;
  verifiedAt: Date | null;
  createdBy: string;
  updatedBy: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface WebStudioDomainVerification {
  id: string;
  domainId: string;
  domain: string;
  organizationId: string;
  workspaceId: string;
  websiteId: string;
  checkType: DomainCheckType;
  result: DomainCheckResult;
  observedRecords: string[];
  message: string;
  checkedBy: string;
  checkedAt: Date;
}

export type SitePublicationStatus = 'draft_only' | 'infra_pending' | 'ready';

export interface WebStudioSitePublication {
  id: string; // Equals websiteId
  websiteId: string;
  organizationId: string;
  workspaceId: string;
  websiteName: string;
  siteSlug: string;
  defaultSubdomain: string;
  primaryDomain: string;
  publicationStatus: SitePublicationStatus;
  pageCount: number;
  lastSyncedAt: Date;
  updatedBy: string;
  createdAt: Date;
  updatedAt: Date;
}
