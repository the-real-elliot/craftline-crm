import Link from 'next/link';
import { ROUTES } from '@/lib/constants/routes';
import { BrandLogo } from '@/components/ui/brand-logo';

export function PublicFooter() {
  return (
    <footer className="bg-cl-surface border-t border-cl-border">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-12 grid grid-cols-1 md:grid-cols-12 gap-8">
        <div className="md:col-span-5 flex flex-col gap-3">
          <Link
            href={ROUTES.HOME}
            className="inline-flex items-center gap-2.5 font-semibold text-cl-text-primary w-fit"
          >
            <BrandLogo className="h-7 w-7" />
            <span className="tracking-[-0.015em] text-base">Craftline</span>
          </Link>
          <p className="text-sm text-cl-text-secondary max-w-sm leading-relaxed">
            Multi-tenant modular business operating platform uniting isolated workspaces, five-role
            access control, and CRM operations.
          </p>
        </div>

        <div className="md:col-span-7 grid grid-cols-2 sm:grid-cols-3 gap-6 text-sm">
          <div className="flex flex-col gap-2.5">
            <p className="text-xs font-semibold text-cl-text-primary">Platform</p>
            <a
              href="#showcase"
              className="text-cl-text-secondary hover:text-cl-text-primary transition-colors"
            >
              Interactive Preview
            </a>
            <a
              href="#architecture"
              className="text-cl-text-secondary hover:text-cl-text-primary transition-colors"
            >
              Tenant Architecture
            </a>
            <a
              href="#permissions"
              className="text-cl-text-secondary hover:text-cl-text-primary transition-colors"
            >
              Access Control
            </a>
            <a
              href="#modules"
              className="text-cl-text-secondary hover:text-cl-text-primary transition-colors"
            >
              Module Registry
            </a>
          </div>

          <div className="flex flex-col gap-2.5">
            <p className="text-xs font-semibold text-cl-text-primary">Core Capabilities</p>
            <span className="text-cl-text-secondary">Organization Isolation</span>
            <span className="text-cl-text-secondary">CRM Pipeline &amp; Deals</span>
            <span className="text-cl-text-secondary">Contacts &amp; Leads</span>
            <span className="text-cl-text-secondary">Workspace Switching</span>
          </div>

          <div className="flex flex-col gap-2.5">
            <p className="text-xs font-semibold text-cl-text-primary">Access</p>
            <Link
              href={ROUTES.LOGIN}
              className="text-cl-text-secondary hover:text-cl-text-primary transition-colors"
            >
              Sign in
            </Link>
            <Link
              href={ROUTES.REGISTER}
              className="text-cl-text-secondary hover:text-cl-text-primary transition-colors"
            >
              Create account
            </Link>
            <Link
              href={ROUTES.FORGOT_PASSWORD}
              className="text-cl-text-secondary hover:text-cl-text-primary transition-colors"
            >
              Reset password
            </Link>
          </div>
        </div>
      </div>

      <div className="border-t border-cl-border">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 text-xs text-cl-text-secondary">
          <span>Craftline Business Operating Platform</span>
          <span className="font-mono">Next.js · Firebase Auth · Cloud Firestore</span>
        </div>
      </div>
    </footer>
  );
}
