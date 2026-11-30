'use client';

import { useRef, type ReactNode } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  Bell,
  Building2,
  Layers,
  Palette,
  Shield,
  User,
  Users,
} from 'lucide-react';
import { PlatformShell } from '@/components/layout/platform-shell';
import { useTabStageTransition } from '@/components/layout/route-transition';
import { ROUTES } from '@/lib/constants/routes';

const SETTINGS_NAV = [
  { href: ROUTES.SETTINGS.PROFILE, label: 'Profile', icon: User },
  { href: ROUTES.SETTINGS.ORGANIZATION, label: 'Organization', icon: Building2 },
  { href: ROUTES.SETTINGS.WORKSPACE, label: 'Workspace', icon: Layers },
  { href: ROUTES.SETTINGS.TEAM, label: 'Team & Roles', icon: Users },
  { href: ROUTES.SETTINGS.SECURITY, label: 'Security', icon: Shield },
  { href: ROUTES.SETTINGS.APPEARANCE, label: 'Appearance', icon: Palette },
  { href: ROUTES.SETTINGS.NOTIFICATIONS, label: 'Notifications', icon: Bell },
];

export default function SettingsLayout({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const panelRef = useRef<HTMLDivElement>(null);

  useTabStageTransition(panelRef, pathname);

  return (
    <PlatformShell>
      <div className="flex flex-col gap-6">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-cl-text-primary">Settings</h1>
          <p className="text-sm text-cl-text-secondary mt-1">
            Manage your account, organization, workspace, and team configuration.
          </p>
        </div>

        <div className="flex flex-col md:flex-row gap-6 items-start">
          <nav
            aria-label="Settings sections"
            className="cl-settings-nav w-full md:w-56 shrink-0 flex md:flex-col gap-1 overflow-x-auto pb-2 md:pb-0"
          >
            {SETTINGS_NAV.map((item) => {
              const Icon = item.icon;
              const active = pathname === item.href;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`cl-nav-link flex items-center gap-2.5 h-8 px-3 rounded-[var(--cl-radius-md)] text-sm whitespace-nowrap transition-colors ${
                    active
                      ? 'cl-nav-link-active bg-cl-primary-10 text-cl-primary-deep font-medium'
                      : 'text-cl-text-secondary hover:bg-cl-primary-10/50 hover:text-cl-text-primary'
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </nav>

          <div ref={panelRef} className="cl-tab-stage flex-1 w-full min-w-0">
            {children}
          </div>
        </div>
      </div>
    </PlatformShell>
  );
}
