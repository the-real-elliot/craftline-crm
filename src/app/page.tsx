import Link from 'next/link';
import { Layers, ShieldCheck, Building2, Blocks } from 'lucide-react';
import { ROUTES } from '@/lib/constants/routes';
import { ThemedBackground } from '@/components/ui/themed-background';

const CORE_CAPABILITIES = [
  {
    icon: Building2,
    title: 'Multi-tenant workspaces',
    description:
      'Isolate organizations and workspaces with strict membership boundaries and role-based access control.',
  },
  {
    icon: Blocks,
    title: 'Modular activation',
    description:
      'Enable only the business applications your team needs, from CRM to operations, in a single shell.',
  },
  {
    icon: ShieldCheck,
    title: 'Role-based security',
    description:
      'Five-tier permission model enforced at the database layer across organizations, workspaces, and records.',
  },
];

export default function HomePage() {
  return (
    <div className="min-h-screen flex flex-col bg-cl-bg text-cl-text-primary">
      <header className="border-b border-cl-border bg-cl-surface">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between">
          <Link href={ROUTES.HOME} className="flex items-center gap-2.5 font-semibold text-cl-text-primary">
            <span className="h-7 w-7 rounded-[var(--cl-radius-md)] bg-cl-primary flex items-center justify-center text-white">
              <Layers className="h-4 w-4" aria-hidden="true" />
            </span>
            <span className="tracking-tight text-base">CRAFTLINE</span>
          </Link>

          <nav className="flex items-center gap-3" aria-label="Primary">
            <Link
              href={ROUTES.LOGIN}
              className="h-8 px-3 inline-flex items-center justify-center text-sm font-medium text-cl-text-secondary hover:text-cl-text-primary rounded-[var(--cl-radius-md)] transition-colors"
            >
              Sign in
            </Link>
            <Link
              href={ROUTES.REGISTER}
              className="h-8 px-3.5 inline-flex items-center justify-center text-sm font-medium bg-cl-primary text-white hover:bg-cl-primary-hover rounded-[var(--cl-radius-md)] transition-colors"
            >
              Get started
            </Link>
          </nav>
        </div>
      </header>

      <main className="relative flex-1 flex flex-col justify-center overflow-hidden">
        <ThemedBackground variant="horizon" opacityClass="opacity-25" />
        <div className="relative z-10 max-w-6xl mx-auto w-full px-4 sm:px-6 py-16 sm:py-24">
          <div className="max-w-2xl">
            <h1 className="text-3xl sm:text-4xl font-semibold tracking-tight text-cl-text-primary leading-tight">
              The unified operating platform for growing businesses.
            </h1>
            <p className="mt-4 text-base sm:text-lg text-cl-text-secondary leading-relaxed">
              Bring your teams, workspaces, and business modules together under one cohesive system.
              Activate the capabilities you need as your organization scales.
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-3">
              <Link
                href={ROUTES.REGISTER}
                className="h-10 px-5 inline-flex items-center justify-center text-sm font-medium bg-cl-primary-deep text-white hover:bg-cl-primary-hover rounded-[var(--cl-radius-md)] transition-colors"
              >
                Create an account
              </Link>
              <Link
                href={ROUTES.LOGIN}
                className="h-10 px-5 inline-flex items-center justify-center text-sm font-medium border border-cl-border bg-cl-surface text-cl-text-primary hover:bg-cl-primary-10 rounded-[var(--cl-radius-md)] transition-colors"
              >
                Sign in to workspace
              </Link>
            </div>
          </div>

          <section
            aria-label="Platform foundation"
            className="mt-16 pt-12 border-t border-cl-border grid grid-cols-1 md:grid-cols-3 gap-6"
          >
            {CORE_CAPABILITIES.map(item => {
              const Icon = item.icon;
              return (
                <div
                  key={item.title}
                  className="bg-cl-surface border border-cl-border rounded-[var(--cl-radius-lg)] p-5 shadow-cl-sm"
                >
                  <div className="h-9 w-9 rounded-[var(--cl-radius-md)] bg-cl-primary-10 flex items-center justify-center mb-3.5">
                    <Icon className="h-5 w-5 text-cl-primary-deep" aria-hidden="true" />
                  </div>
                  <h2 className="text-sm font-semibold text-cl-text-primary">{item.title}</h2>
                  <p className="mt-1.5 text-sm text-cl-text-secondary leading-relaxed">
                    {item.description}
                  </p>
                </div>
              );
            })}
          </section>
        </div>
      </main>

      <footer className="border-t border-cl-border bg-cl-surface">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-12 flex items-center justify-between text-xs text-cl-text-secondary">
          <span>Craftline Business Operating Ecosystem</span>
          <span>Core Platform Foundation</span>
        </div>
      </footer>
    </div>
  );
}
