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
    description: 'Financial ledger, invoicing, expenses, and accounting operations.',
    icon: 'ReceiptText',
    status: 'coming_soon',
    category: 'Finance',
    dependencies: [],
    requiredRole: 'admin',
  },
  {
    id: 'portals',
    name: 'Business Portals',
    description: 'Client and vendor portals for external collaboration.',
    icon: 'Globe',
    status: 'coming_soon',
    category: 'Communication',
    dependencies: [],
    requiredRole: 'admin',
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
    description: 'Traffic analysis, user behavior tracking, and conversion insights.',
    icon: 'BarChart3',
    status: 'coming_soon',
    category: 'Analytics',
    dependencies: ['website-studio'],
    requiredRole: 'admin',
  },
  {
    id: 'hosting',
    name: 'Hosting',
    description: 'Web hosting management, domain configuration, and SSL certificates.',
    icon: 'Server',
    status: 'coming_soon',
    category: 'Infrastructure',
    dependencies: [],
    requiredRole: 'owner',
  },
  {
    id: 'backend',
    name: 'Backend Management',
    description: 'API endpoints, serverless functions, and backend services.',
    icon: 'Database',
    status: 'coming_soon',
    category: 'Infrastructure',
    dependencies: [],
    requiredRole: 'owner',
  },
  {
    id: 'api-management',
    name: 'API Management',
    description: 'API gateway, documentation, rate limiting, and key management.',
    icon: 'Webhook',
    status: 'coming_soon',
    category: 'Infrastructure',
    dependencies: ['backend'],
    requiredRole: 'owner',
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
