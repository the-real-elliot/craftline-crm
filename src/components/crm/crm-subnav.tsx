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
      className="inline-flex items-center gap-1 p-1 rounded-[var(--cl-radius-md)] bg-cl-bg/80 border border-cl-border overflow-x-auto max-w-full"
    >
      {CRM_TABS.map((tab) => {
        const active = pathname === tab.href;
        return (
          <Link
            key={tab.href}
            href={tab.href}
            aria-current={active ? 'page' : undefined}
            className={`h-8 px-3.5 inline-flex items-center rounded-[var(--cl-radius-sm)] text-sm whitespace-nowrap transition-[background-color,color,border-color,box-shadow] duration-150 ease-out ${
              active
                ? 'bg-cl-surface text-cl-text-primary font-medium shadow-cl-sm border border-cl-border/80'
                : 'text-cl-text-secondary hover:text-cl-text-primary hover:bg-cl-surface/60'
            }`}
          >
            {tab.label}
          </Link>
        );
      })}
    </nav>
  );
}
