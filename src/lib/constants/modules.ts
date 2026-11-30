import type { ModuleDefinition } from '../types/module';
import { ROUTES } from './routes.ts';

export const MODULE_REGISTRY: ModuleDefinition[] = [
  {
    id: 'crm',
    name: 'CRM',
    description: 'Customer relationship management, contacts, deals, and pipeline tracking.',
    icon: 'Users',
    status: 'available',
    category: 'Sales',
    dependencies: [],
    requiredRole: 'admin',
    baseHref: ROUTES.CRM.ROOT,
    navItems: [
      { label: 'Sales Console', href: ROUTES.CRM.ROOT },
      { label: 'Leads', href: ROUTES.CRM.LEADS },
      { label: 'Accounts', href: ROUTES.CRM.ACCOUNTS },
      { label: 'Contacts', href: ROUTES.CRM.CONTACTS },
      { label: 'Pipeline', href: ROUTES.CRM.PIPELINE },
      { label: 'Deals', href: ROUTES.CRM.DEALS },
      { label: 'Tasks', href: ROUTES.CRM.TASKS },
      { label: 'Calendar', href: ROUTES.CRM.CALENDAR },
      { label: 'Support Cases', href: ROUTES.CRM.SUPPORT },
      { label: 'Activities & Audit', href: ROUTES.CRM.ACTIVITIES },
      { label: 'Reports', href: ROUTES.CRM.REPORTS },
      { label: 'Team & Roles', href: ROUTES.CRM.TEAM },
      { label: 'CRM Settings', href: ROUTES.CRM.SETTINGS },
    ],
  },
  {
    id: 'erp',
    name: 'Finance & Accounting',
    description: 'Double-entry ledger, GST/tax invoicing, expense approvals, payments, ERP orders, and financial statements.',
    icon: 'ReceiptText',
    status: 'available',
    category: 'Finance',
    dependencies: [],
    requiredRole: 'admin',
    baseHref: ROUTES.FINANCE.ROOT,
    navItems: [
      { label: 'Finance Workspace', href: ROUTES.FINANCE.ROOT },
    ],
  },
  {
    id: 'portals',
    name: 'Business Portals',
    description: 'Isolated client & vendor portals for invoices, quotations, purchase orders, shared files, and support threads.',
    icon: 'Globe',
    status: 'available',
    category: 'Communication',
    dependencies: [],
    requiredRole: 'admin',
    baseHref: ROUTES.PORTALS.ROOT,
    navItems: [
      { label: 'Portal Management', href: ROUTES.PORTALS.ROOT },
      { label: 'External Portal Login', href: ROUTES.PORTALS.EXTERNAL },
    ],
  },
  {
    id: 'website-studio',
    name: 'Website Studio',
    description:
      'Visual website builder with freeform & responsive canvas, sections, templates, components, and multi-page HTML/CSS export.',
    icon: 'Layout',
    status: 'available',
    category: 'Marketing',
    dependencies: [],
    requiredRole: 'admin',
    baseHref: ROUTES.WEBSTUDIO.ROOT,
    navItems: [
      { label: 'WebStudio Projects', href: ROUTES.WEBSTUDIO.ROOT },
      { label: 'Domains', href: ROUTES.WEBSTUDIO.DOMAINS },
    ],
  },
  {
    id: 'web-analytics',
    name: 'Web Analytics',
    description: 'First-party privacy-safe traffic analytics, page performance, sessions, and conversion tracking.',
    icon: 'BarChart3',
    status: 'available',
    category: 'Analytics',
    dependencies: ['website-studio'],
    requiredRole: 'admin',
    baseHref: ROUTES.ANALYTICS.ROOT,
    navItems: [
      { label: 'Overview & Reports', href: ROUTES.ANALYTICS.ROOT },
    ],
  },
  {
    id: 'hosting',
    name: 'Hosting',
    description: 'Web hosting management, domain configuration, and SSL certificates.',
    icon: 'Server',
    status: 'available',
    category: 'Infrastructure',
    dependencies: [],
    requiredRole: 'owner',
    baseHref: ROUTES.HOSTING.ROOT,
    navItems: [
      { label: 'Hosting Overview', href: ROUTES.HOSTING.ROOT },
      { label: 'Domains & Routing', href: `${ROUTES.HOSTING.ROOT}?tab=domains` },
      { label: 'SSL & DNS Inspector', href: `${ROUTES.HOSTING.ROOT}?tab=ssl` },
    ],
  },
  {
    id: 'backend',
    name: 'Backend Management',
    description: 'Service endpoints, API configuration, environment settings, and system health diagnostics.',
    icon: 'Database',
    status: 'available',
    category: 'Infrastructure',
    dependencies: [],
    requiredRole: 'owner',
    baseHref: ROUTES.BACKEND.ROOT,
    navItems: [
      { label: 'Control Panel', href: ROUTES.BACKEND.ROOT },
    ],
  },
  {
    id: 'api-management',
    name: 'API Management',
    description: 'Scoped API keys, usage quotas, documentation, and request activity logs.',
    icon: 'Webhook',
    status: 'available',
    category: 'Infrastructure',
    dependencies: ['backend'],
    requiredRole: 'owner',
    baseHref: ROUTES.API_MANAGEMENT.ROOT,
    navItems: [
      { label: 'API Console', href: ROUTES.API_MANAGEMENT.ROOT },
    ],
  },
];

export function getModuleById(id: string): ModuleDefinition | undefined {
  return MODULE_REGISTRY.find(m => m.id === id);
}

export function getAvailableModules(): ModuleDefinition[] {
  return MODULE_REGISTRY.filter(m => m.status === 'available');
}

export function getModulesByCategory(): Record<string, ModuleDefinition[]> {
  return MODULE_REGISTRY.reduce<Record<string, ModuleDefinition[]>>((acc, mod) => {
    if (!acc[mod.category]) acc[mod.category] = [];
    acc[mod.category].push(mod);
    return acc;
  }, {});
}
