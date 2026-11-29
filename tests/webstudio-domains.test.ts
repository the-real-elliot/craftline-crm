import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  evaluateDomainLifecycleState,
  generateOwnershipToken,
  normalizeHostname,
  normalizeSubdomainSlug,
  validateCraftlineSubdomain,
  validateCustomDomain,
} from '../src/lib/webstudio/domain-validation.ts';
import {
  buildRequiredDnsRecords,
  getHostingInfrastructureConfig,
} from '../src/lib/webstudio/hosting-infra.ts';
import {
  buildSiteRewriteUrl,
  classifyIncomingHost,
  evaluateSiteResolution,
} from '../src/lib/webstudio/domain-routing.ts';
import { resolveNextMiddlewareRouting } from '../src/lib/webstudio/next-middleware-handler.ts';
import routerWorker from '../workers/domain-router/src/index.ts';
import type { WebStudioDomain, WebStudioSitePublication } from '../src/lib/types/webstudio-domain.ts';

function makeDomain(overrides: Partial<WebStudioDomain> = {}): WebStudioDomain {
  return {
    id: 'www.acme.com',
    organizationId: 'org-a',
    workspaceId: 'ws-a',
    websiteId: 'site-a',
    websiteName: 'Acme Store',
    domain: 'www.acme.com',
    kind: 'custom',
    subdomainLabel: null,
    rootDomain: 'acme.com',
    isPrimary: false,
    status: 'connected',
    ownershipStatus: 'verified',
    dnsStatus: 'configured',
    sslStatus: 'active',
    verificationRecordName: '_craftline-verify.www.acme.com',
    verificationToken: 'cl-verify-abc123def45678901234',
    expectedDnsTarget: 'edge.craftline.site',
    expectedARecords: [],
    lastCheckedAt: new Date(0),
    lastError: '',
    verifiedAt: new Date(0),
    createdBy: 'uid-1',
    updatedBy: 'uid-1',
    createdAt: new Date(0),
    updatedAt: new Date(0),
    ...overrides,
  };
}

function makePublication(overrides: Partial<WebStudioSitePublication> = {}): WebStudioSitePublication {
  return {
    id: 'site-a',
    websiteId: 'site-a',
    organizationId: 'org-a',
    workspaceId: 'ws-a',
    websiteName: 'Acme Store',
    siteSlug: 'acme-store',
    defaultSubdomain: 'acme-store.craftline.site',
    primaryDomain: 'www.acme.com',
    publicationStatus: 'ready',
    pageCount: 3,
    lastSyncedAt: new Date(0),
    updatedBy: 'uid-1',
    createdAt: new Date(0),
    updatedAt: new Date(0),
    ...overrides,
  };
}

describe('WebStudio Subdomain & Custom Domain Validation', () => {
  it('normalizes hostnames and generates safe slugs without reserved collisions', () => {
    assert.equal(normalizeHostname('https://WWW.Acme.COM:8443/shop?x=1#top'), 'www.acme.com');
    assert.equal(normalizeSubdomainSlug('  Acme Coffee Roasters! '), 'acme-coffee-roasters');
    assert.equal(normalizeSubdomainSlug('Admin'), 'admin-site');
    assert.equal(normalizeSubdomainSlug('x'), 'site');
  });

  it('validates single and nested *.craftline.site subdomains and rejects reserved labels', () => {
    const single = validateCraftlineSubdomain('acme', 'craftline.site');
    assert.equal(single.valid, true);
    assert.equal(single.fqdn, 'acme.craftline.site');
    assert.equal(single.isNested, false);

    const nested = validateCraftlineSubdomain('shop.acme.craftline.site', 'craftline.site');
    assert.equal(nested.valid, true);
    assert.equal(nested.fqdn, 'shop.acme.craftline.site');
    assert.equal(nested.isNested, true);

    assert.equal(validateCraftlineSubdomain('admin', 'craftline.site').valid, false);
    assert.equal(validateCraftlineSubdomain('crm.acme', 'craftline.site').valid, false);
    assert.equal(validateCraftlineSubdomain('craftline.site', 'craftline.site').valid, false);
    assert.equal(validateCraftlineSubdomain('a.b.c', 'craftline.site').valid, false);
  });

  it('validates customer-owned domains and blocks IPs, wildcards, internal hosts, and platform domain', () => {
    const apex = validateCustomDomain('https://Acme.com/');
    assert.equal(apex.valid, true);
    assert.equal(apex.fqdn, 'acme.com');
    assert.equal(apex.isApex, true);
    assert.equal(apex.verificationRecordName, '_craftline-verify.acme.com');

    const sub = validateCustomDomain('shop.acme.com');
    assert.equal(sub.valid, true);
    assert.equal(sub.fqdn, 'shop.acme.com');
    assert.equal(sub.rootDomain, 'acme.com');
    assert.equal(sub.isApex, false);

    assert.equal(validateCustomDomain('192.168.1.1').valid, false);
    assert.equal(validateCustomDomain('*.acme.com').valid, false);
    assert.equal(validateCustomDomain('localhost').valid, false);
    assert.equal(validateCustomDomain('app.internal').valid, false);
    assert.equal(validateCustomDomain('foo.craftline.site', 'craftline.site').valid, false);
  });

  it('generates distinct TXT ownership verification tokens', () => {
    const a = generateOwnershipToken();
    const b = generateOwnershipToken();
    assert.ok(a.startsWith('cl-verify-'));
    assert.notEqual(a, b);
  });
});

describe('Hosting Infrastructure Config & Anti-Fake-Status State Machine', () => {
  it('never invents IP addresses or CNAME targets when env vars are unset', () => {
    const infra = getHostingInfrastructureConfig({});
    assert.equal(infra.rootDomain, 'craftline.site');
    assert.equal(infra.isConfigured, false);
    assert.deepEqual(infra.aRecords, []);
    assert.equal(infra.cnameTarget, null);
    assert.equal(infra.subdomainRoutingActive, false);
    assert.equal(infra.sslProvisioningEnabled, false);

    const apexRecords = buildRequiredDnsRecords(
      makeDomain({
        domain: 'acme.com',
        expectedDnsTarget: '',
        expectedARecords: [],
        ownershipStatus: 'pending',
        dnsStatus: 'not_configured',
      }),
      infra
    );
    assert.equal(apexRecords.routingTargetConfigured, false);
    const aRec = apexRecords.records.find((r) => r.type === 'A');
    assert.ok(aRec);
    assert.equal(aRec.status, 'unconfigured');
    assert.ok(!/\b\d{1,3}(?:\.\d{1,3}){3}\b/.test(aRec.value));
  });

  it('emits real configured A/CNAME records when hosting infrastructure env is provided', () => {
    const infra = getHostingInfrastructureConfig({
      NEXT_PUBLIC_WEBSTUDIO_ROOT_DOMAIN: 'craftline.site',
      NEXT_PUBLIC_WEBSTUDIO_HOSTING_A_RECORDS: '203.0.113.10, 203.0.113.11',
      NEXT_PUBLIC_WEBSTUDIO_HOSTING_CNAME_TARGET: 'edge.craftline.site',
      NEXT_PUBLIC_WEBSTUDIO_SUBDOMAIN_ROUTING_ACTIVE: 'true',
      NEXT_PUBLIC_WEBSTUDIO_SSL_PROVISIONING_ENABLED: 'true',
    });
    assert.equal(infra.isConfigured, true);

    const subDns = buildRequiredDnsRecords(
      makeDomain({
        domain: 'www.acme.com',
        expectedDnsTarget: 'edge.craftline.site',
        expectedARecords: ['203.0.113.10'],
        ownershipStatus: 'pending',
        dnsStatus: 'pending',
      }),
      infra
    );
    assert.equal(subDns.routingTargetConfigured, true);
    assert.equal(subDns.records.find((r) => r.type === 'TXT')?.name, '_craftline-verify.www');
    assert.equal(subDns.records.find((r) => r.type === 'CNAME')?.value, 'edge.craftline.site');
  });

  it('refuses connected state unless ownership, configured DNS, and SSL are all verified', () => {
    const emptyInfra = getHostingInfrastructureConfig({});
    const subUnconfigured = evaluateDomainLifecycleState({
      kind: 'subdomain',
      txtVerified: true,
      dnsMatched: false,
      dnsMismatchDetected: false,
      sslActive: false,
      infra: emptyInfra,
    });
    assert.equal(subUnconfigured.status, 'dns_configuration_pending');
    assert.equal(subUnconfigured.dnsStatus, 'not_configured');

    const readyInfra = getHostingInfrastructureConfig({
      NEXT_PUBLIC_WEBSTUDIO_HOSTING_A_RECORDS: '203.0.113.10',
      NEXT_PUBLIC_WEBSTUDIO_HOSTING_CNAME_TARGET: 'edge.craftline.site',
      NEXT_PUBLIC_WEBSTUDIO_SUBDOMAIN_ROUTING_ACTIVE: 'true',
      NEXT_PUBLIC_WEBSTUDIO_SSL_PROVISIONING_ENABLED: 'true',
    });

    assert.equal(
      evaluateDomainLifecycleState({
        kind: 'custom',
        txtVerified: false,
        dnsMatched: false,
        dnsMismatchDetected: false,
        sslActive: false,
        infra: readyInfra,
      }).status,
      'ownership_verification_pending'
    );

    assert.equal(
      evaluateDomainLifecycleState({
        kind: 'custom',
        txtVerified: true,
        dnsMatched: false,
        dnsMismatchDetected: true,
        sslActive: false,
        infra: readyInfra,
      }).status,
      'error'
    );

    assert.equal(
      evaluateDomainLifecycleState({
        kind: 'custom',
        txtVerified: true,
        dnsMatched: true,
        dnsMismatchDetected: false,
        sslActive: false,
        infra: readyInfra,
      }).status,
      'ssl_provisioning_pending'
    );

    const liveCustom = evaluateDomainLifecycleState({
      kind: 'custom',
      txtVerified: true,
      dnsMatched: true,
      dnsMismatchDetected: false,
      sslActive: true,
      infra: readyInfra,
    });
    assert.equal(liveCustom.status, 'connected');
    assert.equal(liveCustom.sslStatus, 'active');
  });
});

describe('Multi-Tenant Domain Routing & Edge Worker', () => {
  it('isolates platform hosts from customer subdomains and custom domains', () => {
    assert.equal(classifyIncomingHost('localhost:3000').kind, 'platform');
    assert.equal(classifyIncomingHost('craftline.site').kind, 'platform');
    assert.equal(classifyIncomingHost('app.craftline.site').kind, 'platform');
    assert.equal(classifyIncomingHost('crm.craftline.site').kind, 'platform');
    assert.equal(classifyIncomingHost('craftline-64762.web.app').kind, 'platform');

    const sub = classifyIncomingHost('store.craftline.site');
    assert.equal(sub.kind, 'subdomain');
    if (sub.kind === 'subdomain') {
      assert.equal(sub.subdomainLabel, 'store');
    }

    const custom = classifyIncomingHost('shop.acme.com');
    assert.equal(custom.kind, 'custom_domain');

    assert.deepEqual(buildSiteRewriteUrl('app.craftline.site', '/crm'), { target: 'platform' });
    assert.deepEqual(buildSiteRewriteUrl('acme.craftline.site', '/pricing'), {
      target: 'site',
      host: 'acme.craftline.site',
      rewritePath: '/site?host=acme.craftline.site&path=%2Fpricing',
    });

    assert.deepEqual(
      resolveNextMiddlewareRouting({
        headers: { get: (k) => (k === 'host' ? 'www.acme.com' : null) },
        nextUrl: { pathname: '/_next/static/chunk.js' },
      }),
      { action: 'next' }
    );
    assert.deepEqual(
      resolveNextMiddlewareRouting({
        headers: { get: (k) => (k === 'x-forwarded-host' ? 'www.acme.com' : null) },
        nextUrl: { pathname: '/about' },
      }),
      {
        action: 'rewrite',
        host: 'www.acme.com',
        destination: '/site?host=www.acme.com&path=%2Fabout',
      }
    );
  });

  it('enforces tenant isolation, unverified-domain blocking, and publication checks', () => {
    const missing = evaluateSiteResolution({ domainRecord: null, publication: null });
    assert.equal(missing.allowed, false);
    assert.equal(missing.httpStatus, 404);

    const crossTenant = evaluateSiteResolution({
      domainRecord: makeDomain({ organizationId: 'org-a' }),
      publication: makePublication({ organizationId: 'org-b' }),
    });
    assert.equal(crossTenant.allowed, false);
    assert.equal(crossTenant.httpStatus, 403);
    assert.equal(crossTenant.reason, 'tenant_isolation_violation');

    const unverified = evaluateSiteResolution({
      domainRecord: makeDomain({ kind: 'custom', ownershipStatus: 'pending', status: 'ownership_verification_pending' }),
      publication: makePublication(),
    });
    assert.equal(unverified.allowed, false);
    assert.equal(unverified.httpStatus, 403);
    assert.equal(unverified.reason, 'domain_not_verified');

    const pendingSsl = evaluateSiteResolution({
      domainRecord: makeDomain({ status: 'ssl_provisioning_pending', sslStatus: 'pending' }),
      publication: makePublication(),
    });
    assert.equal(pendingSsl.allowed, false);
    assert.equal(pendingSsl.httpStatus, 503);

    const draftOnly = evaluateSiteResolution({
      domainRecord: makeDomain(),
      publication: makePublication({ publicationStatus: 'infra_pending' }),
    });
    assert.equal(draftOnly.allowed, false);
    assert.equal(draftOnly.httpStatus, 404);

    const allowed = evaluateSiteResolution({
      domainRecord: makeDomain(),
      publication: makePublication(),
      pathname: '/contact',
    });
    assert.equal(allowed.allowed, true);
    assert.equal(allowed.httpStatus, 200);
    assert.equal(allowed.organizationId, 'org-a');
    assert.equal(allowed.pageSlug, 'contact');
  });

  it('edge router responds cleanly on health, CORS, platform pass-through, and missing creds', async () => {
    const healthResp = await routerWorker.fetch(
      new Request('https://router.craftline.site/health'),
      {}
    );
    assert.equal(healthResp.status, 200);
    const healthJson = (await healthResp.json()) as { ok: boolean; service: string };
    assert.equal(healthJson.service, 'craftline-domain-router');

    const optionsResp = await routerWorker.fetch(
      new Request('https://router.craftline.site/verify-dns', {
        method: 'OPTIONS',
        headers: { origin: 'https://craftline.site' },
      }),
      { ALLOWED_ORIGINS: 'https://craftline.site,http://localhost:3000' }
    );
    assert.equal(optionsResp.status, 204);
    assert.equal(optionsResp.headers.get('Access-Control-Allow-Origin'), 'https://craftline.site');

    const unconfiguredHostResp = await routerWorker.fetch(
      new Request('https://www.acme.com/'),
      {}
    );
    assert.equal(unconfiguredHostResp.status, 503);

    const platformResp = await routerWorker.fetch(
      new Request('https://craftline.site/dashboard'),
      { PLATFORM_ROOT_DOMAIN: 'craftline.site' }
    );
    assert.equal(platformResp.status, 200);
    const platformJson = (await platformResp.json()) as { target: string };
    assert.equal(platformJson.target, 'platform');
  });
});
