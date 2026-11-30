'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ROUTES } from '@/lib/constants/routes';

const CRM_QUICK_TABS = [
  { href: ROUTES.CRM.ROOT, label: 'Console' },
  { href: ROUTES.CRM.LEADS, label: 'Leads' },
  { href: ROUTES.CRM.ACCOUNTS, label: 'Accounts' },
  { href: ROUTES.CRM.CONTACTS, label: 'Contacts' },
  { href: ROUTES.CRM.PIPELINE, label: 'Pipeline' },
  { href: ROUTES.CRM.DEALS, label: 'Deals' },
  { href: ROUTES.CRM.SUPPORT, label: 'Cases' },
  { href: ROUTES.CRM.TASKS, label: 'Tasks' },
  { href: ROUTES.CRM.CALENDAR, label: 'Calendar' },
  { href: ROUTES.CRM.REPORTS, label: 'Reports' },
];

export function CrmSubnav() {
  const pathname = usePathname();

  return (
    <nav
      aria-label="CRM quick navigation"
      className="cl-chrome-pill lg:hidden inline-flex items-center gap-1 p-1 rounded-full bg-cl-surface border border-cl-border shadow-cl-sm overflow-x-auto max-w-full [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden"
    >
      {CRM_QUICK_TABS.map((tab) => {
        const active = pathname === tab.href;
        return (
          <Link
            key={tab.href}
            href={tab.href}
            aria-current={active ? 'page' : undefined}
            className={`inline-flex items-center justify-center h-8 px-3 rounded-full text-xs font-medium whitespace-nowrap transition-colors ${
              active
                ? 'bg-cl-primary-solid text-white'
                : 'text-cl-text-secondary hover:text-cl-text-primary'
            }`}
          >
            {tab.label}
          </Link>
        );
      })}
    </nav>
  );
}
