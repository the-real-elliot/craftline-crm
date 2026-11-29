import type { ApiScopeId } from '../types/platform-modules.ts';

export interface ApiScopeDefinition {
  id: ApiScopeId;
  label: string;
  description: string;
  backingModule: 'CRM' | 'Website Studio' | 'ERP Inventory Foundation';
}

export const API_SCOPE_DEFINITIONS: ApiScopeDefinition[] = [
  {
    id: 'customers:read',
    label: 'customers:read',
    description: 'Read CRM customer contacts & company accounts.',
    backingModule: 'CRM',
  },
  {
    id: 'customers:write',
    label: 'customers:write',
    description: 'Create customer contact records in CRM.',
    backingModule: 'CRM',
  },
  {
    id: 'contacts:read',
    label: 'contacts:read',
    description: 'List CRM contacts for the workspace.',
    backingModule: 'CRM',
  },
  {
    id: 'contacts:write',
    label: 'contacts:write',
    description: 'Create new CRM contacts.',
    backingModule: 'CRM',
  },
  {
    id: 'accounts:read',
    label: 'accounts:read',
    description: 'List B2B CRM accounts.',
    backingModule: 'CRM',
  },
  {
    id: 'leads:read',
    label: 'leads:read',
    description: 'List qualified and open CRM sales leads.',
    backingModule: 'CRM',
  },
  {
    id: 'leads:write',
    label: 'leads:write',
    description: 'Create inbound CRM leads via external webhooks or forms.',
    backingModule: 'CRM',
  },
  {
    id: 'deals:read',
    label: 'deals:read',
    description: 'Read pipeline deals and stage values.',
    backingModule: 'CRM',
  },
  {
    id: 'deals:write',
    label: 'deals:write',
    description: 'Create pipeline deals.',
    backingModule: 'CRM',
  },
  {
    id: 'orders:read',
    label: 'orders:read',
    description: 'Read closed-won order deals backed by CRM Deals.',
    backingModule: 'CRM',
  },
  {
    id: 'orders:write',
    label: 'orders:write',
    description: 'Record order deals in CRM Deals.',
    backingModule: 'CRM',
  },
  {
    id: 'tickets:read',
    label: 'tickets:read',
    description: 'List support cases & SLA status.',
    backingModule: 'CRM',
  },
  {
    id: 'tickets:write',
    label: 'tickets:write',
    description: 'Open support cases for customers.',
    backingModule: 'CRM',
  },
  {
    id: 'tasks:read',
    label: 'tasks:read',
    description: 'Read workspace CRM tasks.',
    backingModule: 'CRM',
  },
  {
    id: 'websites:read',
    label: 'websites:read',
    description: 'List Website Studio projects & domain summaries.',
    backingModule: 'Website Studio',
  },
  {
    id: 'products:read',
    label: 'products:read',
    description: 'Reserved scope for upcoming ERP Catalog & Products module (returns 501 until active).',
    backingModule: 'ERP Inventory Foundation',
  },
  {
    id: 'products:write',
    label: 'products:write',
    description: 'Reserved write scope for upcoming ERP Products module.',
    backingModule: 'ERP Inventory Foundation',
  },
  {
    id: 'inventory:read',
    label: 'inventory:read',
    description: 'Reserved scope for upcoming ERP Warehouse Inventory module.',
    backingModule: 'ERP Inventory Foundation',
  },
];

export interface ApiEndpointDocItem {
  endpointKey: string;
  method: 'GET' | 'POST';
  path: string;
  title: string;
  description: string;
  requiredScope: ApiScopeId;
  sparkStatus: 'live_crm_backed' | 'foundation_pending_erp_module';
  queryParams?: string;
  requestBodyExample?: string;
  responseExample: string;
}

export const API_ENDPOINT_DOCS: ApiEndpointDocItem[] = [
  {
    endpointKey: 'v1-customers-list',
    method: 'GET',
    path: '/v1/customers',
    title: 'List Customers',
    description: 'Returns workspace CRM contacts scoped strictly to the API key organization & workspace.',
    requiredScope: 'customers:read',
    sparkStatus: 'live_crm_backed',
    queryParams: '?limit=25',
    responseExample: JSON.stringify(
      {
        ok: true,
        items: [
          {
            id: 'cnt_01',
            fullName: 'Ada Lovelace',
            email: 'ada@example.com',
            company: 'Analytical Engines Ltd',
            status: 'active',
          },
        ],
      },
      null,
      2
    ),
  },
  {
    endpointKey: 'v1-customers-create',
    method: 'POST',
    path: '/v1/customers',
    title: 'Create Customer Contact',
    description: 'Creates a validated contact in crmContacts under the key workspace.',
    requiredScope: 'customers:write',
    sparkStatus: 'live_crm_backed',
    requestBodyExample: JSON.stringify(
      {
        fullName: 'Grace Hopper',
        email: 'grace@example.com',
        company: 'Compiler Systems',
        source: 'website',
      },
      null,
      2
    ),
    responseExample: JSON.stringify(
      { ok: true, id: 'cnt_02', fullName: 'Grace Hopper', status: 'active' },
      null,
      2
    ),
  },
  {
    endpointKey: 'v1-leads-list',
    method: 'GET',
    path: '/v1/leads',
    title: 'List Leads',
    description: 'Lists workspace CRM leads with status and rating.',
    requiredScope: 'leads:read',
    sparkStatus: 'live_crm_backed',
    queryParams: '?limit=25',
    responseExample: JSON.stringify(
      { ok: true, items: [{ id: 'lead_01', fullName: 'Alan Turing', status: 'qualified', rating: 'hot' }] },
      null,
      2
    ),
  },
  {
    endpointKey: 'v1-leads-create',
    method: 'POST',
    path: '/v1/leads',
    title: 'Create Inbound Lead',
    description: 'Creates a validated lead in crmLeads from external websites or integrations.',
    requiredScope: 'leads:write',
    sparkStatus: 'live_crm_backed',
    requestBodyExample: JSON.stringify(
      { fullName: 'Margaret Hamilton', email: 'margaret@example.com', company: 'Apollo Guidance', estimatedValue: 18500 },
      null,
      2
    ),
    responseExample: JSON.stringify({ ok: true, id: 'lead_02', status: 'new' }, null, 2),
  },
  {
    endpointKey: 'v1-accounts-list',
    method: 'GET',
    path: '/v1/accounts',
    title: 'List Accounts',
    description: 'Reads B2B accounts in crmAccounts.',
    requiredScope: 'accounts:read',
    sparkStatus: 'live_crm_backed',
    responseExample: JSON.stringify(
      { ok: true, items: [{ id: 'acc_01', name: 'Acme Logistics', accountTier: 'mid_market', status: 'customer' }] },
      null,
      2
    ),
  },
  {
    endpointKey: 'v1-orders-list',
    method: 'GET',
    path: '/v1/orders',
    title: 'List Orders & Deals',
    description: 'Lists CRM deals/orders (`crmDeals`) for the key workspace.',
    requiredScope: 'orders:read',
    sparkStatus: 'live_crm_backed',
    responseExample: JSON.stringify(
      { ok: true, items: [{ id: 'deal_01', title: 'Enterprise Annual Plan', value: 12000, stage: 'won', status: 'won' }] },
      null,
      2
    ),
  },
  {
    endpointKey: 'v1-tickets-list',
    method: 'GET',
    path: '/v1/tickets',
    title: 'List Support Cases',
    description: 'Reads workspace support cases (`crmTickets`).',
    requiredScope: 'tickets:read',
    sparkStatus: 'live_crm_backed',
    responseExample: JSON.stringify(
      { ok: true, items: [{ id: 'tkt_01', ticketNumber: 'TCK-104', subject: 'Custom Domain DNS help', status: 'open' }] },
      null,
      2
    ),
  },
  {
    endpointKey: 'v1-websites-list',
    method: 'GET',
    path: '/v1/websites',
    title: 'List Website Studio Sites',
    description: 'Lists website project metadata (`webstudioProjects` without heavy JSON snapshots).',
    requiredScope: 'websites:read',
    sparkStatus: 'live_crm_backed',
    responseExample: JSON.stringify(
      { ok: true, items: [{ id: 'site_01', name: 'FocusFlow Waitlist', pageCount: 3 }] },
      null,
      2
    ),
  },
  {
    endpointKey: 'v1-products-foundation',
    method: 'GET',
    path: '/v1/products',
    title: 'List Products (Foundation)',
    description: 'Reserved endpoint until the Craftline ERP Products/Inventory module is released. Returns structured HTTP 501 notice rather than mock data.',
    requiredScope: 'products:read',
    sparkStatus: 'foundation_pending_erp_module',
    responseExample: JSON.stringify(
      { ok: false, code: 'erp/module_not_enabled', error: 'Products catalog module is not implemented yet on this workspace.' },
      null,
      2
    ),
  },
  {
    endpointKey: 'v1-inventory-foundation',
    method: 'GET',
    path: '/v1/inventory',
    title: 'List Inventory (Foundation)',
    description: 'Reserved endpoint until ERP Inventory launches. Returns HTTP 501 rather than simulated stock counts.',
    requiredScope: 'inventory:read',
    sparkStatus: 'foundation_pending_erp_module',
    responseExample: JSON.stringify(
      { ok: false, code: 'erp/module_not_enabled', error: 'Inventory module is not implemented yet on this workspace.' },
      null,
      2
    ),
  },
];

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export async function hashApiKeySecret(rawSecret: string): Promise<string> {
  const encoded = new TextEncoder().encode(rawSecret.trim());
  const digest = await globalThis.crypto.subtle.digest('SHA-256', encoded);
  return bytesToHex(new Uint8Array(digest));
}

export function formatMaskedKeyPrefix(rawSecret: string): string {
  const clean = rawSecret.trim();
  if (clean.length <= 16) return `${clean.slice(0, 8)}...`;
  return `${clean.slice(0, 14)}...${clean.slice(-4)}`;
}

/**
 * Generates a 256-bit cryptographically random API secret and its SHA-256 digest.
 * Raw secret MUST only be returned once to the caller UI and NEVER stored in Firestore.
 */
export async function generateApiKeyMaterial(): Promise<{
  rawKeyOnce: string;
  keyPrefix: string;
  keyHashSha256: string;
}> {
  const randomBytes = new Uint8Array(24);
  globalThis.crypto.getRandomValues(randomBytes);
  const rawKeyOnce = `cl_live_${bytesToHex(randomBytes)}`;
  const keyHashSha256 = await hashApiKeySecret(rawKeyOnce);
  const keyPrefix = formatMaskedKeyPrefix(rawKeyOnce);
  return { rawKeyOnce, keyPrefix, keyHashSha256 };
}

export function isApiKeyExpired(expiresAt: Date | null, now = new Date()): boolean {
  if (!expiresAt) return false;
  return expiresAt.getTime() <= now.getTime();
}

export function keyHasScope(
  keyScopes: readonly string[],
  requiredScope: ApiScopeId
): boolean {
  if (keyScopes.includes(requiredScope)) return true;
  // Backward-friendly Customer alias
  if (requiredScope === 'customers:read' && keyScopes.includes('contacts:read')) return true;
  if (requiredScope === 'customers:write' && keyScopes.includes('contacts:write')) return true;
  if (requiredScope === 'orders:read' && keyScopes.includes('deals:read')) return true;
  if (requiredScope === 'orders:write' && keyScopes.includes('deals:write')) return true;
  return false;
}

const SENSITIVE_HEADER_KEYS = new Set([
  'authorization',
  'x-api-key',
  'cookie',
  'set-cookie',
  'proxy-authorization',
]);

export function redactHeadersForLog(
  headers: Record<string, string>
): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(headers)) {
    const lower = k.toLowerCase();
    out[k] = SENSITIVE_HEADER_KEYS.has(lower) ? '[REDACTED]' : v.slice(0, 200);
  }
  return out;
}

/**
 * Pure evaluator for fixed-minute-window Spark rate limit counters.
 */
export function evaluateRateLimitWindow(params: {
  existingWindowKey: string;
  currentWindowKey: string;
  existingCount: number;
  limitPerMinute: number;
}): { allowed: boolean; nextCount: number; remaining: number } {
  const limit = Math.max(1, Math.min(params.limitPerMinute, 1000));
  const activeCount =
    params.existingWindowKey === params.currentWindowKey ? Math.max(0, params.existingCount) : 0;
  if (activeCount >= limit) {
    return { allowed: false, nextCount: activeCount, remaining: 0 };
  }
  const nextCount = activeCount + 1;
  return { allowed: true, nextCount, remaining: Math.max(0, limit - nextCount) };
}
