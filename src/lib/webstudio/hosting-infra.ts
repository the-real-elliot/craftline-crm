import type {
  DnsRecordSpec,
  HostingInfrastructureConfig,
  WebStudioDomain,
} from '../types/webstudio-domain.ts';

const IPV4_REGEX =
  /^(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)(\.(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)){3}$/;
const HOSTNAME_REGEX =
  /^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/i;

export function isValidIpv4(value: string): boolean {
  return IPV4_REGEX.test(value.trim());
}

export function isValidDnsHostname(value: string): boolean {
  return HOSTNAME_REGEX.test(value.trim().replace(/\.+$/, '').toLowerCase());
}

/**
 * Reads hosting DNS and provisioning configuration strictly from environment variables.
 * Never invents fallback IP addresses or DNS targets when unconfigured.
 */
export function getHostingInfrastructureConfig(
  env: Record<string, string | undefined> = typeof process !== 'undefined' ? process.env : {}
): HostingInfrastructureConfig {
  const rawRoot = (env.NEXT_PUBLIC_WEBSTUDIO_ROOT_DOMAIN ?? 'craftline.site')
    .trim()
    .toLowerCase()
    .replace(/\.+$/, '');
  const rootDomain = isValidDnsHostname(rawRoot) ? rawRoot : 'craftline.site';

  const rawARecords = (env.NEXT_PUBLIC_WEBSTUDIO_HOSTING_A_RECORDS ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter((s) => isValidIpv4(s));

  const rawCname = (env.NEXT_PUBLIC_WEBSTUDIO_HOSTING_CNAME_TARGET ?? '')
    .trim()
    .toLowerCase()
    .replace(/\.+$/, '');
  const cnameTarget = rawCname && isValidDnsHostname(rawCname) ? rawCname : null;

  const rawVerifier = (env.NEXT_PUBLIC_WEBSTUDIO_DOMAIN_VERIFIER_URL ?? '').trim();
  const verifierWorkerUrl =
    rawVerifier && /^https?:\/\/.+/i.test(rawVerifier) ? rawVerifier.replace(/\/+$/, '') : null;

  const subdomainRoutingActive = env.NEXT_PUBLIC_WEBSTUDIO_SUBDOMAIN_ROUTING_ACTIVE === 'true';
  const sslProvisioningEnabled = env.NEXT_PUBLIC_WEBSTUDIO_SSL_PROVISIONING_ENABLED === 'true';
  const isConfigured = rawARecords.length > 0 || cnameTarget !== null;

  return {
    rootDomain,
    aRecords: rawARecords,
    cnameTarget,
    verifierWorkerUrl,
    subdomainRoutingActive,
    sslProvisioningEnabled,
    isConfigured,
  };
}

function getRelativeHostName(fqdn: string, rootDomain: string): string {
  if (fqdn === rootDomain) return '@';
  const suffix = `.${rootDomain}`;
  if (fqdn.endsWith(suffix)) {
    return fqdn.slice(0, fqdn.length - suffix.length) || '@';
  }
  return fqdn;
}

/**
 * Computes exact DNS records for a custom domain or Craftline subdomain without inventing targets.
 */
export function buildRequiredDnsRecords(
  domainRecord: Pick<
    WebStudioDomain,
    | 'domain'
    | 'kind'
    | 'rootDomain'
    | 'verificationRecordName'
    | 'verificationToken'
    | 'ownershipStatus'
    | 'dnsStatus'
    | 'expectedDnsTarget'
    | 'expectedARecords'
  >,
  infra: HostingInfrastructureConfig = getHostingInfrastructureConfig()
): {
  records: DnsRecordSpec[];
  routingTargetConfigured: boolean;
} {
  if (domainRecord.kind === 'subdomain') {
    const cnameTarget = domainRecord.expectedDnsTarget || infra.cnameTarget || '';
    const subConfigured = infra.subdomainRoutingActive && Boolean(cnameTarget);
    const records: DnsRecordSpec[] = [
      {
        id: 'subdomain-routing',
        purpose: 'routing',
        type: 'CNAME',
        name: getRelativeHostName(domainRecord.domain, infra.rootDomain),
        fqdn: domainRecord.domain,
        value: cnameTarget || 'Pending platform wildcard DNS configuration',
        ttl: 'Auto',
        status: subConfigured
          ? domainRecord.dnsStatus === 'configured'
            ? 'verified'
            : 'pending'
          : 'unconfigured',
        note: subConfigured
          ? `Managed automatically under *.${infra.rootDomain}.`
          : `Wildcard *.${infra.rootDomain} hosting DNS target is not configured in environment variables yet.`,
      },
    ];
    return { records, routingTargetConfigured: subConfigured };
  }

  const records: DnsRecordSpec[] = [];
  const labelCount = domainRecord.domain.split('.').length;
  const isApex = labelCount === 2;
  const relVerifyHost = getRelativeHostName(
    domainRecord.verificationRecordName,
    domainRecord.rootDomain
  );

  // 1. TXT ownership verification record
  records.push({
    id: 'txt-ownership',
    purpose: 'ownership',
    type: 'TXT',
    name: relVerifyHost,
    fqdn: domainRecord.verificationRecordName,
    value: domainRecord.verificationToken,
    ttl: '300',
    status:
      domainRecord.ownershipStatus === 'verified'
        ? 'verified'
        : domainRecord.ownershipStatus === 'failed'
          ? 'mismatch'
          : 'pending',
    note: 'Proves domain ownership and protects against cross-organization domain hijacking.',
  });

  // 2. Routing A / CNAME records from actual configured infrastructure
  const configuredA =
    domainRecord.expectedARecords.length > 0 ? domainRecord.expectedARecords : infra.aRecords;
  const configuredCname = domainRecord.expectedDnsTarget || infra.cnameTarget || '';
  const routingTargetConfigured = isApex
    ? configuredA.length > 0
    : Boolean(configuredCname) || configuredA.length > 0;

  if (isApex) {
    if (configuredA.length > 0) {
      configuredA.forEach((ip, idx) => {
        records.push({
          id: `a-routing-${idx}`,
          purpose: 'routing',
          type: 'A',
          name: '@',
          fqdn: domainRecord.domain,
          value: ip,
          ttl: '300',
          status:
            domainRecord.dnsStatus === 'configured'
              ? 'verified'
              : domainRecord.dnsStatus === 'mismatch'
                ? 'mismatch'
                : 'pending',
          note: 'Routes root apex traffic to configured Craftline edge/hosting infrastructure.',
        });
      });
    } else {
      records.push({
        id: 'a-routing-unconfigured',
        purpose: 'routing',
        type: 'A',
        name: '@',
        fqdn: domainRecord.domain,
        value: 'Hosting A record not configured yet',
        ttl: '300',
        status: 'unconfigured',
        note: 'Configure NEXT_PUBLIC_WEBSTUDIO_HOSTING_A_RECORDS once hosting edge IPs are provisioned.',
      });
    }
  } else if (configuredCname) {
    records.push({
      id: 'cname-routing',
      purpose: 'routing',
      type: 'CNAME',
      name: getRelativeHostName(domainRecord.domain, domainRecord.rootDomain),
      fqdn: domainRecord.domain,
      value: configuredCname,
      ttl: '300',
      status:
        domainRecord.dnsStatus === 'configured'
          ? 'verified'
          : domainRecord.dnsStatus === 'mismatch'
            ? 'mismatch'
            : 'pending',
      note: 'Routes custom subdomain traffic to the configured hosting target.',
    });
  } else if (configuredA.length > 0) {
    configuredA.forEach((ip, idx) => {
      records.push({
        id: `a-sub-routing-${idx}`,
        purpose: 'routing',
        type: 'A',
        name: getRelativeHostName(domainRecord.domain, domainRecord.rootDomain),
        fqdn: domainRecord.domain,
        value: ip,
        ttl: '300',
        status:
          domainRecord.dnsStatus === 'configured'
            ? 'verified'
            : domainRecord.dnsStatus === 'mismatch'
              ? 'mismatch'
              : 'pending',
        note: 'Routes subdomain traffic to configured edge IP.',
      });
    });
  } else {
    records.push({
      id: 'cname-routing-unconfigured',
      purpose: 'routing',
      type: 'CNAME',
      name: getRelativeHostName(domainRecord.domain, domainRecord.rootDomain),
      fqdn: domainRecord.domain,
      value: 'Hosting CNAME target not configured yet',
      ttl: '300',
      status: 'unconfigured',
      note: 'Configure NEXT_PUBLIC_WEBSTUDIO_HOSTING_CNAME_TARGET once custom domain hosting is provisioned.',
    });
  }

  return { records, routingTargetConfigured };
}
