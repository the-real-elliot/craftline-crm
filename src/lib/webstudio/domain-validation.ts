import type {
  DnsStatus,
  DomainLifecycleStatus,
  HostingInfrastructureConfig,
  OwnershipStatus,
  SslStatus,
} from '../types/webstudio-domain.ts';

export const RESERVED_CRAFTLINE_SUBDOMAINS = new Set([
  'www',
  'app',
  'api',
  'admin',
  'auth',
  'billing',
  'cdn',
  'cloud',
  'crm',
  'dashboard',
  'docs',
  'erp',
  'ftp',
  'imap',
  'localhost',
  'mail',
  'ns',
  'ns1',
  'ns2',
  'pop',
  'smtp',
  'ssl',
  'staging',
  'static',
  'assets',
  'status',
  'studio',
  'support',
  'webmail',
  'webstudio',
]);

const DNS_LABEL_REGEX = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;
const VALID_TLD_REGEX = /^[a-z]{2,63}$/;
const IPV4_OR_IPV6_REGEX = /^(?:\d{1,3}\.){3}\d{1,3}$|:/;

export function normalizeHostname(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, '')
    .split('/')[0]
    .split('?')[0]
    .split('#')[0]
    .split(':')[0]
    .replace(/\.+$/, '');
}

export function normalizeSubdomainSlug(rawName: string): string {
  const cleaned = rawName
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 48)
    .replace(/-+$/, '');

  if (!cleaned || cleaned.length < 2) return 'site';
  if (RESERVED_CRAFTLINE_SUBDOMAINS.has(cleaned)) return `${cleaned}-site`;
  return cleaned;
}

export interface SubdomainValidationResult {
  valid: boolean;
  fqdn: string;
  subdomainLabel: string;
  isNested: boolean;
  error?: string;
}

/**
 * Validates either `{slug}` / `{slug}.craftline.site` or nested `shop.{slug}.craftline.site`.
 */
export function validateCraftlineSubdomain(
  rawInput: string,
  rootDomain = 'craftline.site'
): SubdomainValidationResult {
  const cleanRoot = normalizeHostname(rootDomain) || 'craftline.site';
  const normalized = normalizeHostname(rawInput);
  if (!normalized) {
    return { valid: false, fqdn: '', subdomainLabel: '', isNested: false, error: 'Subdomain is required.' };
  }

  let subPart = normalized;
  const rootSuffix = `.${cleanRoot}`;
  if (normalized === cleanRoot) {
    return {
      valid: false,
      fqdn: '',
      subdomainLabel: '',
      isNested: false,
      error: `Cannot claim root platform domain ${cleanRoot}. Enter a subdomain label.`,
    };
  }
  if (normalized.endsWith(rootSuffix)) {
    subPart = normalized.slice(0, normalized.length - rootSuffix.length);
  } else if (normalized.includes('.')) {
    // Nested subdomain input like "shop.acme" (2 labels) is allowed, 3+ dots suggests external custom domain
    const maybeLabels = normalized.split('.');
    if (maybeLabels.length > 2) {
      return {
        valid: false,
        fqdn: '',
        subdomainLabel: '',
        isNested: false,
        error: `Use Custom Domain mode for external domains, or enter up to two subdomain levels under .${cleanRoot}.`,
      };
    }
  }

  const labels = subPart.split('.').filter(Boolean);
  if (labels.length === 0 || labels.length > 2) {
    return {
      valid: false,
      fqdn: '',
      subdomainLabel: '',
      isNested: false,
      error: 'Enter 1 subdomain label (e.g. acme) or 2 nested labels (e.g. shop.acme).',
    };
  }

  for (const label of labels) {
    if (label.length < 2 || !DNS_LABEL_REGEX.test(label)) {
      return {
        valid: false,
        fqdn: '',
        subdomainLabel: '',
        isNested: false,
        error: 'Subdomain labels must be 2–63 lowercase letters, numbers, or hyphens.',
      };
    }
  }

  const topOwnedLabel = labels[labels.length - 1];
  if (RESERVED_CRAFTLINE_SUBDOMAINS.has(topOwnedLabel) || RESERVED_CRAFTLINE_SUBDOMAINS.has(labels[0])) {
    return {
      valid: false,
      fqdn: '',
      subdomainLabel: '',
      isNested: false,
      error: `"${subPart}" uses a reserved platform subdomain name.`,
    };
  }

  const fqdn = `${labels.join('.')}.${cleanRoot}`;
  if (fqdn.length > 253) {
    return { valid: false, fqdn: '', subdomainLabel: '', isNested: false, error: 'Domain exceeds 253 characters.' };
  }

  return {
    valid: true,
    fqdn,
    subdomainLabel: labels.join('.'),
    isNested: labels.length === 2,
  };
}

export interface CustomDomainValidationResult {
  valid: boolean;
  fqdn: string;
  rootDomain: string;
  isApex: boolean;
  verificationRecordName: string;
  error?: string;
}

/**
 * Validates customer-owned domains such as `acme.com`, `www.acme.com`, or `shop.acme.com`.
 */
export function validateCustomDomain(
  rawInput: string,
  platformRootDomain = 'craftline.site'
): CustomDomainValidationResult {
  const cleanRoot = normalizeHostname(platformRootDomain) || 'craftline.site';
  const fqdn = normalizeHostname(rawInput);

  if (!fqdn) {
    return {
      valid: false,
      fqdn: '',
      rootDomain: '',
      isApex: false,
      verificationRecordName: '',
      error: 'Domain name is required.',
    };
  }

  if (fqdn.length > 253) {
    return {
      valid: false,
      fqdn: '',
      rootDomain: '',
      isApex: false,
      verificationRecordName: '',
      error: 'Domain exceeds maximum 253 characters.',
    };
  }

  if (fqdn.includes('*') || IPV4_OR_IPV6_REGEX.test(fqdn)) {
    return {
      valid: false,
      fqdn: '',
      rootDomain: '',
      isApex: false,
      verificationRecordName: '',
      error: 'Enter a valid domain name without IP addresses or wildcards.',
    };
  }

  if (
    fqdn === 'localhost' ||
    fqdn.endsWith('.localhost') ||
    fqdn.endsWith('.local') ||
    fqdn.endsWith('.internal')
  ) {
    return {
      valid: false,
      fqdn: '',
      rootDomain: '',
      isApex: false,
      verificationRecordName: '',
      error: 'Local or internal hostnames cannot be connected as public custom domains.',
    };
  }

  if (fqdn === cleanRoot || fqdn.endsWith(`.${cleanRoot}`)) {
    return {
      valid: false,
      fqdn: '',
      rootDomain: '',
      isApex: false,
      verificationRecordName: '',
      error: `Use the Craftline Subdomain form for *.${cleanRoot} domains.`,
    };
  }

  const labels = fqdn.split('.');
  if (labels.length < 2 || labels.length > 5) {
    return {
      valid: false,
      fqdn: '',
      rootDomain: '',
      isApex: false,
      verificationRecordName: '',
      error: 'Enter a valid domain such as acme.com, www.acme.com, or shop.acme.com.',
    };
  }

  for (const label of labels) {
    if (!DNS_LABEL_REGEX.test(label)) {
      return {
        valid: false,
        fqdn: '',
        rootDomain: '',
        isApex: false,
        verificationRecordName: '',
        error: `Invalid domain label "${label}". Use lowercase letters, numbers, and hyphens only.`,
      };
    }
  }

  const tld = labels[labels.length - 1];
  if (!VALID_TLD_REGEX.test(tld)) {
    return {
      valid: false,
      fqdn: '',
      rootDomain: '',
      isApex: false,
      verificationRecordName: '',
      error: 'Domain must end with a valid top-level domain.',
    };
  }

  const rootDomain = `${labels[labels.length - 2]}.${tld}`;
  return {
    valid: true,
    fqdn,
    rootDomain,
    isApex: labels.length === 2,
    verificationRecordName: `_craftline-verify.${fqdn}`,
  };
}

export function generateOwnershipToken(): string {
  if (typeof globalThis.crypto !== 'undefined' && typeof globalThis.crypto.randomUUID === 'function') {
    return `cl-verify-${globalThis.crypto.randomUUID().replace(/-/g, '').slice(0, 24)}`;
  }
  const rand = Math.random().toString(36).slice(2) + Date.now().toString(36);
  return `cl-verify-${rand.slice(0, 24)}`;
}

/**
 * Pure domain verification state machine. Strictly refuses `connected` unless ownership,
 * configured hosting DNS routing, and SSL provisioning are all confirmed.
 */
export function evaluateDomainLifecycleState(input: {
  kind: 'subdomain' | 'custom';
  txtVerified: boolean;
  dnsMatched: boolean;
  dnsMismatchDetected: boolean;
  sslActive: boolean;
  infra: HostingInfrastructureConfig;
}): {
  status: DomainLifecycleStatus;
  ownershipStatus: OwnershipStatus;
  dnsStatus: DnsStatus;
  sslStatus: SslStatus;
  summary: string;
} {
  if (input.kind === 'subdomain') {
    if (!input.infra.subdomainRoutingActive || !input.infra.isConfigured) {
      return {
        status: 'dns_configuration_pending',
        ownershipStatus: 'verified',
        dnsStatus: 'not_configured',
        sslStatus: 'not_provisioned',
        summary: `Subdomain reserved for your workspace; wildcard *.${input.infra.rootDomain} DNS routing & edge SSL infrastructure are not provisioned yet.`,
      };
    }
    if (!input.dnsMatched) {
      return {
        status: input.dnsMismatchDetected ? 'error' : 'dns_verifying',
        ownershipStatus: 'verified',
        dnsStatus: input.dnsMismatchDetected ? 'mismatch' : 'pending',
        sslStatus: 'pending',
        summary: input.dnsMismatchDetected
          ? 'Subdomain DNS does not match configured edge target.'
          : 'Waiting for platform subdomain DNS propagation.',
      };
    }
    if (!input.sslActive || !input.infra.sslProvisioningEnabled) {
      return {
        status: 'ssl_provisioning_pending',
        ownershipStatus: 'verified',
        dnsStatus: 'configured',
        sslStatus: 'pending',
        summary: 'DNS configured; SSL certificate provisioning is pending edge activation.',
      };
    }
    return {
      status: 'connected',
      ownershipStatus: 'verified',
      dnsStatus: 'configured',
      sslStatus: 'active',
      summary: 'Subdomain DNS and SSL certificate are verified and active.',
    };
  }

  // Custom Domain checks
  if (!input.txtVerified) {
    return {
      status: 'ownership_verification_pending',
      ownershipStatus: 'pending',
      dnsStatus: input.infra.isConfigured ? 'pending' : 'not_configured',
      sslStatus: 'not_provisioned',
      summary: 'TXT ownership verification record not yet detected in public DNS.',
    };
  }

  if (!input.infra.isConfigured) {
    return {
      status: 'dns_configuration_pending',
      ownershipStatus: 'verified',
      dnsStatus: 'not_configured',
      sslStatus: 'not_provisioned',
      summary:
        'Ownership TXT record verified. Hosting infrastructure A/CNAME DNS targets are not configured yet, so routing verification and SSL cannot complete.',
    };
  }

  if (!input.dnsMatched) {
    return {
      status: input.dnsMismatchDetected ? 'error' : 'dns_configuration_pending',
      ownershipStatus: 'verified',
      dnsStatus: input.dnsMismatchDetected ? 'mismatch' : 'pending',
      sslStatus: 'not_provisioned',
      summary: input.dnsMismatchDetected
        ? 'Ownership verified, but public DNS A/CNAME records point to a different target.'
        : 'Ownership verified. Waiting for A/CNAME DNS records to propagate to configured hosting target.',
    };
  }

  if (!input.infra.sslProvisioningEnabled || !input.sslActive) {
    return {
      status: 'ssl_provisioning_pending',
      ownershipStatus: 'verified',
      dnsStatus: 'configured',
      sslStatus: 'pending',
      summary: 'Ownership and DNS routing verified. Waiting for automated SSL certificate issuance.',
    };
  }

  return {
    status: 'connected',
    ownershipStatus: 'verified',
    dnsStatus: 'configured',
    sslStatus: 'active',
    summary: 'Custom domain ownership, DNS routing, and SSL are verified and connected.',
  };
}
