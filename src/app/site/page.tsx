'use client';

import { Suspense, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { AlertTriangle, Globe, Lock, ShieldAlert, ShieldCheck } from 'lucide-react';
import { ROUTES } from '@/lib/constants/routes';
import { getWebStudioProjectById } from '@/lib/services/webstudio-service';
import { resolveDomainAndPublicationByHost } from '@/lib/services/webstudio-domains-service';
import { classifyIncomingHost, evaluateSiteResolution } from '@/lib/webstudio/domain-routing';
import { getHostingInfrastructureConfig } from '@/lib/webstudio/hosting-infra';
import { snapshotFromProject } from '@/lib/webstudio/project-serializer';
import { buildPreviewPageHtml } from '@/lib/webstudio/website-exporter';
import type { SiteRouteResolution } from '@/lib/webstudio/domain-routing';
import type { WebStudioDomain, WebStudioSitePublication } from '@/lib/types/webstudio-domain';

interface ResolvedSiteState {
  host: string;
  pathname: string;
  resolution: SiteRouteResolution | null;
  domainRecord: WebStudioDomain | null;
  publication: WebStudioSitePublication | null;
  renderedHtml: string | null;
  accessRestricted: boolean;
  error: string | null;
}

function IsolatedSiteRouterInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const infra = useMemo(() => getHostingInfrastructureConfig(), []);

  const queryHost = (searchParams.get('host') ?? '').trim();
  const queryPath = (searchParams.get('path') ?? '/').trim() || '/';
  const [browserHost, setBrowserHost] = useState('');
  const [hostTestInput, setHostTestInput] = useState(queryHost);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const h = window.location.hostname;
      Promise.resolve().then(() => setBrowserHost(h));
    }
  }, []);

  const effectiveHost = queryHost || browserHost;
  const classification = useMemo(
    () => (effectiveHost ? classifyIncomingHost(effectiveHost, infra.rootDomain) : null),
    [effectiveHost, infra.rootDomain]
  );

  const [state, setState] = useState<ResolvedSiteState | null>(null);

  useEffect(() => {
    if (!classification || classification.kind === 'platform') return;
    let active = true;
    resolveDomainAndPublicationByHost(classification.normalizedHost)
      .then(async ({ domainRecord, publication, accessRestricted }) => {
        if (!active) return;
        if (accessRestricted) {
          setState({
            host: classification.normalizedHost,
            pathname: queryPath,
            resolution: null,
            domainRecord: null,
            publication: null,
            renderedHtml: null,
            accessRestricted: true,
            error: null,
          });
          return;
        }
        const resolution = evaluateSiteResolution({
          domainRecord,
          publication,
          pathname: queryPath,
        });
        let renderedHtml: string | null = null;
        if (resolution.allowed && resolution.websiteId) {
          const project = await getWebStudioProjectById(resolution.websiteId).catch(() => null);
          if (project) {
            const snapshot = snapshotFromProject(project);
            const matchedPage =
              snapshot.pages.find(
                (p) =>
                  p.slug === resolution.pageSlug ||
                  (resolution.pageSlug === '/' && (p.isHome || p.slug === '/'))
              ) ?? snapshot.pages[0];
            if (matchedPage) {
              renderedHtml = buildPreviewPageHtml(snapshot, matchedPage.id);
            }
          }
        }
        if (!active) return;
        setState({
          host: classification.normalizedHost,
          pathname: queryPath,
          resolution,
          domainRecord,
          publication,
          renderedHtml,
          accessRestricted: false,
          error: null,
        });
      })
      .catch((err) => {
        if (!active) return;
        setState({
          host: classification.normalizedHost,
          pathname: queryPath,
          resolution: null,
          domainRecord: null,
          publication: null,
          renderedHtml: null,
          accessRestricted: false,
          error: err instanceof Error ? err.message : 'Unable to resolve hostname.',
        });
      });

    return () => {
      active = false;
    };
  }, [classification, queryPath]);

  if (!classification || classification.kind === 'platform') {
    return (
      <main className="min-h-screen bg-cl-bg text-cl-text-primary flex items-center justify-center p-6">
        <div className="max-w-lg w-full bg-cl-surface border border-cl-border rounded-2xl shadow-cl-sm p-6 space-y-4">
          <div className="flex items-center gap-2.5">
            <div className="h-9 w-9 rounded-lg bg-cl-primary-10 text-cl-primary-deep flex items-center justify-center">
              <Globe className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-lg font-bold">Craftline Isolated Site Router</h1>
              <p className="text-xs text-cl-text-secondary">
                Customer websites are rendered exclusively from verified hostnames, isolated from
                Craftline ERP & CRM routes.
              </p>
            </div>
          </div>

          <form
            className="flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              const clean = hostTestInput.trim();
              if (!clean) return;
              router.push(`${ROUTES.WEBSTUDIO.SITE}?host=${encodeURIComponent(clean)}`);
            }}
          >
            <input
              type="text"
              value={hostTestInput}
              onChange={(e) => setHostTestInput(e.target.value)}
              placeholder={`e.g. acme.${infra.rootDomain} or www.acme.com`}
              className="flex-1 h-9 rounded-lg border border-cl-border bg-cl-bg px-3 text-sm"
            />
            <button
              type="submit"
              className="h-9 px-4 rounded-lg bg-cl-primary-deep text-white text-sm font-medium cursor-pointer"
            >
              Resolve Host
            </button>
          </form>

          <div className="text-xs text-cl-text-secondary space-y-1 border-t border-cl-border pt-3">
            <div>
              Detected host: <code className="font-mono text-cl-text-primary">{effectiveHost || 'localhost'}</code>{' '}
              (classified as <strong>platform</strong>)
            </div>
            <div>
              Edge middleware rewrite template: <code className="font-mono">/site?host=&lt;hostname&gt;&amp;path=&lt;path&gt;</code>
            </div>
          </div>

          <div className="pt-1">
            <Link
              href={ROUTES.WEBSTUDIO.DOMAINS}
              className="text-xs font-medium text-cl-primary-deep hover:underline"
            >
              Return to Website Studio → Domains
            </Link>
          </div>
        </div>
      </main>
    );
  }

  const loadingHost = !state || state.host !== classification.normalizedHost;
  if (loadingHost) {
    return (
      <main className="min-h-screen bg-cl-bg flex items-center justify-center p-6 text-sm text-cl-text-secondary">
        Resolving isolated website host {classification.normalizedHost}…
      </main>
    );
  }

  if (state.renderedHtml && state.resolution?.allowed) {
    return (
      <iframe
        title={`${state.publication?.websiteName ?? state.host} (${state.host})`}
        srcDoc={state.renderedHtml}
        className="w-screen h-screen border-0 block bg-white"
        sandbox="allow-scripts allow-forms allow-popups"
      />
    );
  }

  return (
    <main className="min-h-screen bg-cl-bg text-cl-text-primary flex items-center justify-center p-6">
      <div className="max-w-lg w-full bg-cl-surface border border-cl-border rounded-2xl shadow-cl-sm p-6 space-y-4">
        <div className="flex items-start gap-3">
          <div className="h-10 w-10 rounded-xl bg-cl-warning-10 text-cl-warning flex items-center justify-center shrink-0">
            {state.accessRestricted || state.resolution?.httpStatus === 403 ? (
              <ShieldAlert className="h-5 w-5 text-cl-error" />
            ) : (
              <AlertTriangle className="h-5 w-5" />
            )}
          </div>
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <span className="inline-flex px-2 py-0.5 rounded-full text-xs font-mono font-semibold bg-cl-border/40">
                HTTP {state.accessRestricted ? 403 : (state.resolution?.httpStatus ?? 500)}
              </span>
              <h1 className="text-base font-bold font-mono">{state.host}</h1>
            </div>
            <p className="text-sm text-cl-text-secondary">
              {state.accessRestricted
                ? 'Public unauthenticated reads are locked down by Firestore Security Rules. Live custom-domain traffic must route through the deployed Edge Hostname Router (workers/domain-router) with verified server credentials, or be previewed while signed in as a workspace member.'
                : state.error
                  ? state.error
                  : state.resolution?.message}
            </p>
          </div>
        </div>

        {state.domainRecord && (
          <div className="rounded-xl border border-cl-border bg-cl-bg p-3 text-xs space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-cl-text-secondary">Domain Kind</span>
              <span className="font-medium capitalize">{state.domainRecord.kind}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-cl-text-secondary">Lifecycle Status</span>
              <span className="font-mono font-medium">{state.domainRecord.status}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-cl-text-secondary flex items-center gap-1">
                <ShieldCheck className="h-3.5 w-3.5" /> Ownership
              </span>
              <span className="font-medium">{state.domainRecord.ownershipStatus}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-cl-text-secondary flex items-center gap-1">
                <Lock className="h-3.5 w-3.5" /> SSL Status
              </span>
              <span className="font-medium">{state.domainRecord.sslStatus}</span>
            </div>
          </div>
        )}

        <div className="flex items-center justify-between pt-2 border-t border-cl-border text-xs">
          <span className="text-cl-text-secondary">
            Zero cross-organization data exposed.
          </span>
          <Link
            href={ROUTES.WEBSTUDIO.DOMAINS}
            className="font-medium text-cl-primary-deep hover:underline"
          >
            Open Domains Console →
          </Link>
        </div>
      </div>
    </main>
  );
}

export default function IsolatedSitePage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-cl-bg flex items-center justify-center p-6 text-sm text-cl-text-secondary">
          Initializing isolated site router…
        </div>
      }
    >
      <IsolatedSiteRouterInner />
    </Suspense>
  );
}
