'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ROUTES } from '@/lib/constants/routes';

const CRM_TABS = [
  { href: ROUTES.CRM.ROOT, label: 'Dashboard' },
  { href: ROUTES.CRM.CONTACTS, label: 'Contacts' },
  { href: ROUTES.CRM.LEADS, label: 'Leads' },
  { href: ROUTES.CRM.PIPELINE, label: 'Pipeline' },
  { href: ROUTES.CRM.DEALS, label: 'Deals' },
  { href: ROUTES.CRM.TASKS, label: 'Tasks' },
];

export function CrmSubnav() {
  const pathname = usePathname();

  return (
    <nav
      aria-label="CRM sections"
      className="flex items-center gap-1 border-b border-cl-border pb-3 overflow-x-auto"
    >
      {CRM_TABS.map((tab) => {
        const active = pathname === tab.href;
        return (
          <Link
            key={tab.href}
            href={tab.href}
            className={`h-8 px-3 inline-flex items-center rounded-[var(--cl-radius-md)] text-sm whitespace-nowrap transition-colors ${
              active
                ? 'bg-cl-primary-10 text-cl-primary-deep font-medium'
                : 'text-cl-text-secondary hover:text-cl-text-primary hover:bg-cl-primary-10/40'
            }`}
          >
            {tab.label}
          </Link>
        );
      })}
    </nav>
  );
}
