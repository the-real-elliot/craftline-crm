import Link from 'next/link';
import { Layers, ShieldCheck, Building2, Blocks, Check } from 'lucide-react';
import { ROUTES } from '@/lib/constants/routes';
import { MODULE_REGISTRY } from '@/lib/constants/modules';
import { ThemedBackground } from '@/components/ui/themed-background';
import { ThemeToggle } from '@/components/ui/theme-toggle';
import { ProductPreview } from '@/components/landing/product-preview';

const FOUNDATION_PILLARS = [
  {
    icon: Building2,
    title: 'Multi-tenant workspaces',
    description:
      'Isolate organizations and workspaces with strict membership boundaries and deterministic access rules',
  },
  {
    icon: Blocks,
    title: 'Modular activation',
    description:
      'Enable only the business applications your team needs inside one unified operating shell',
  },
  {
    icon: ShieldCheck,
    title: 'Five-role access control',
    description:
      'Owner, Admin, Manager, Member, and Viewer permissions enforced at the database layer',
  },
];

export default function HomePage() {
  return (
    <div className="min-h-screen flex flex-col bg-cl-bg text-cl-text-primary">
      <div className="sticky top-3 z-20 px-4 sm:px-6 w-full">
        <header className="max-w-6xl mx-auto h-14 rounded-2xl cl-liquid-glass px-3 sm:px-5 flex items-center justify-between gap-2 sm:gap-3">
          <Link
            href={ROUTES.HOME}
            className="flex items-center gap-2 font-semibold text-cl-text-primary shrink-0"
          >
            <span className="h-7 w-7 rounded-[var(--cl-radius-md)] bg-cl-primary-deep flex items-center justify-center text-white shadow-cl-sm">
              <Layers className="h-4 w-4" aria-hidden="true" />
            </span>
            <span className="tracking-[-0.01em] text-sm sm:text-base">CRAFTLINE</span>
          </Link>

          <nav className="flex items-center gap-1.5 sm:gap-3 shrink-0" aria-label="Primary">
            <ThemeToggle className="hidden sm:inline-flex" />
            <Link
              href={ROUTES.LOGIN}
              className="text-xs sm:text-sm font-medium text-cl-text-secondary hover:text-cl-text-primary transition-colors px-1 sm:px-1.5 whitespace-nowrap"
            >
              Sign in
            </Link>
            <Link
              href={ROUTES.REGISTER}
              className="h-8 px-2.5 sm:px-3.5 inline-flex items-center justify-center text-xs sm:text-sm font-medium bg-cl-primary-deep text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.20),0_1px_2px_rgba(23,37,54,0.14)] hover:bg-cl-primary-hover active:scale-[0.97] rounded-xl transition-[background-color,transform] duration-100 ease-out whitespace-nowrap"
            >
              Create account
            </Link>
          </nav>
        </header>
      </div>

      <main className="flex-1">
        {/* Asymmetric Hero with Real Product Preview */}
        <section className="relative overflow-hidden border-b border-cl-border">
          <ThemedBackground variant="horizon" opacityClass="opacity-25" />
          <div className="relative z-10 max-w-6xl mx-auto px-4 sm:px-6 py-16 sm:py-24 grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
            <div className="lg:col-span-6">
              <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-full border border-cl-border bg-cl-surface/80 text-xs font-medium text-cl-text-secondary mb-4 shadow-cl-sm">
                <span className="h-1.5 w-1.5 rounded-full bg-cl-primary-deep" aria-hidden="true" />
                Unified Operating Platform
              </div>
              <h1 className="text-3xl sm:text-4xl font-semibold tracking-[-0.025em] text-cl-text-primary leading-[1.12]">
                The unified operating platform for growing businesses
              </h1>
              <p className="mt-4 text-base text-cl-text-secondary leading-relaxed max-w-xl">
                Bring organizations, workspaces, team permissions, and CRM operations together in
                one cohesive system. Activate only the modules your business requires.
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-3">
                <Link
                  href={ROUTES.REGISTER}
                  className="h-10 px-5 inline-flex items-center justify-center text-sm font-medium bg-cl-primary-deep text-white hover:bg-cl-primary-hover active:scale-[0.97] rounded-[var(--cl-radius-md)] transition-[background-color,transform] duration-100 ease-out"
                >
                  Create an account
                </Link>
                <Link
                  href={ROUTES.LOGIN}
                  className="h-10 px-5 inline-flex items-center justify-center text-sm font-medium border border-cl-border bg-cl-surface text-cl-text-primary hover:bg-cl-primary-10 active:scale-[0.97] rounded-[var(--cl-radius-md)] transition-[background-color,transform] duration-100 ease-out"
                >
                  Sign in to workspace
                </Link>
              </div>
            </div>

            <div className="lg:col-span-6">
              <ProductPreview />
            </div>
          </div>
        </section>

        {/* Platform Foundation & Module Architecture */}
        <section
          aria-label="Platform architecture"
          className="max-w-6xl mx-auto px-4 sm:px-6 py-16 grid grid-cols-1 lg:grid-cols-12 gap-8"
        >
          <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-1 gap-4">
            {FOUNDATION_PILLARS.map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.title}
                  className="bg-cl-surface border border-cl-border rounded-[var(--cl-radius-lg)] p-5 shadow-cl-sm hover:border-cl-primary/40 hover:shadow-cl-md transition-[border-color,box-shadow] duration-150 flex items-start gap-4"
                >
                  <div className="h-9 w-9 rounded-[var(--cl-radius-md)] bg-cl-primary-10 flex items-center justify-center shrink-0">
                    <Icon className="h-4 w-4 text-cl-primary-deep" aria-hidden="true" />
                  </div>
                  <div>
                    <h2 className="text-sm font-semibold text-cl-text-primary">{item.title}</h2>
                    <p className="mt-1 text-sm text-cl-text-secondary leading-relaxed">
                      {item.description}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="lg:col-span-5 bg-cl-surface border border-cl-border rounded-[var(--cl-radius-lg)] p-5 shadow-cl-sm flex flex-col justify-between">
            <div>
              <div className="flex items-baseline justify-between pb-3 border-b border-cl-border">
                <h2 className="text-sm font-semibold text-cl-text-primary">Module ecosystem</h2>
                <span className="font-mono text-xs text-cl-text-secondary tabular-nums">
                  {MODULE_REGISTRY.length} modules
                </span>
              </div>
              <ul className="divide-y divide-cl-border mt-1">
                {MODULE_REGISTRY.map((mod) => {
                  const available = mod.status === 'available';
                  return (
                    <li
                      key={mod.id}
                      className="py-2.5 flex items-center justify-between gap-3 text-sm"
                    >
                      <span className="font-medium text-cl-text-primary">{mod.name}</span>
                      {available ? (
                        <span className="inline-flex items-center gap-1 text-xs font-medium text-cl-success">
                          <Check className="h-3.5 w-3.5" aria-hidden="true" />
                          Available
                        </span>
                      ) : (
                        <span className="text-xs text-cl-text-secondary">Coming soon</span>
                      )}
                    </li>
                  );
                })}
              </ul>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-cl-border bg-cl-surface">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-12 flex items-center justify-between text-xs text-cl-text-secondary">
          <span>Craftline Business Operating Ecosystem</span>
          <span>Core Platform & CRM</span>
        </div>
      </footer>
    </div>
  );
}
