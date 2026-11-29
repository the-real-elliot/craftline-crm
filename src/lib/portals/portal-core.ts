import type { FinanceInvoice, ErpOrder } from '../types/finance.ts';
import type {
  ExternalPortalRole,
  PortalDocument,
  PortalPurchaseOrder,
  PortalQuotation,
} from '../types/portals.ts';
import { roundMoney } from '../finance/accounting-core.ts';

export const SPARK_MAX_INLINE_DOC_BYTES = 480_000;

export function normalizePortalSlug(raw: string): string {
  return (
    raw
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 60) || 'portal'
  );
}

export function buildExternalPortalInviteUrl(params: {
  baseUrl: string;
  workspaceId: string;
  inviteId: string;
  rawToken: string;
}): string {
  const cleanBase = params.baseUrl.trim().replace(/\/+$/, '');
  const query = new URLSearchParams({
    ws: params.workspaceId,
    invite: params.inviteId,
    token: params.rawToken,
  });
  return `${cleanBase}/portal/login?${query.toString()}`;
}

export async function sha256Hex(raw: string): Promise<string> {
  const digest = await globalThis.crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(raw.trim())
  );
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export async function generatePortalInvitationToken(): Promise<{
  rawToken: string;
  tokenHash: string;
  inviteTokenPreview: string;
}> {
  const bytes = new Uint8Array(24);
  globalThis.crypto.getRandomValues(bytes);
  const rawToken =
    'clp_' +
    Array.from(bytes)
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  const tokenHash = await sha256Hex(rawToken);
  return {
    rawToken,
    tokenHash,
    inviteTokenPreview: rawToken.slice(0, 12),
  };
}

export function validateSparkDocumentPayload(params: {
  fileDataOrUrl: string;
  sizeBytes: number;
  mimeType: string;
}): { valid: boolean; error?: string } {
  const val = params.fileDataOrUrl.trim();
  if (!val) {
    return { valid: false, error: 'Document file or secure HTTPS URL is required.' };
  }
  if (/^https?:\/\//i.test(val)) {
    if (val.includes('storage.googleapis.com') && val.includes('public')) {
      return { valid: false, error: 'Unrestricted public cloud storage buckets are disabled.' };
    }
    if (val.length > 500) {
      return { valid: false, error: 'Document URL exceeds 500 characters.' };
    }
    return { valid: true };
  }
  if (!val.startsWith('data:')) {
    return { valid: false, error: 'Document must be a validated Data URL or HTTPS link.' };
  }
  if (val.length > SPARK_MAX_INLINE_DOC_BYTES || params.sizeBytes > SPARK_MAX_INLINE_DOC_BYTES) {
    return {
      valid: false,
      error:
        'Firebase Cloud Storage requires Blaze plan. On Spark Free plan, inline portal/receipt files are capped at 480 KB (compress file or attach a restricted HTTPS link).',
    };
  }
  if (
    !/^(application\/pdf|image\/(png|jpeg|jpg|webp)|text\/(plain|csv))/i.test(params.mimeType)
  ) {
    return {
      valid: false,
      error: 'Only PDF, PNG, JPG, WebP, CSV, or TXT documents are permitted.',
    };
  }
  return { valid: true };
}

export function calculateQuoteOrPoTotals(
  items: Array<{ quantity: number; unitPriceOrCost: number; gstRate: number }>
): { subtotal: number; taxTotal: number; totalAmount: number } {
  let subtotal = 0;
  let taxTotal = 0;
  for (const item of items) {
    const lineSub = roundMoney(Math.max(0, item.quantity) * Math.max(0, item.unitPriceOrCost));
    const lineTax = roundMoney((lineSub * Math.max(0, Math.min(item.gstRate, 50))) / 100);
    subtotal = roundMoney(subtotal + lineSub);
    taxTotal = roundMoney(taxTotal + lineTax);
  }
  return {
    subtotal,
    taxTotal,
    totalAmount: roundMoney(subtotal + taxTotal),
  };
}

export function canExternalUserAccessDocument(params: {
  doc: PortalDocument;
  uid: string;
  role: ExternalPortalRole;
  linkedEntityId: string;
  now?: Date;
}): boolean {
  const { doc, uid, role, linkedEntityId, now = new Date() } = params;
  if (doc.expiresAt && doc.expiresAt.getTime() <= now.getTime()) {
    return false;
  }
  if (doc.uploadedBy === uid) return true;
  if (doc.assignedUserId) {
    return doc.assignedUserId === uid;
  }
  if (doc.assignedEntityId) {
    return doc.assignedEntityId === linkedEntityId && (doc.targetRole === 'all_portal' || doc.targetRole === role);
  }
  return doc.targetRole === 'all_portal' || doc.targetRole === role;
}

/**
 * Strips internal-only fields before surfacing invoices in Client Portal.
 */
export function filterInvoicesForClient(params: {
  invoices: FinanceInvoice[];
  linkedEntityId: string;
  clientEmail: string;
}): Array<
  Pick<
    FinanceInvoice,
    | 'id'
    | 'invoiceNumber'
    | 'issueDate'
    | 'dueDate'
    | 'status'
    | 'currency'
    | 'lineItems'
    | 'subtotal'
    | 'taxableTotal'
    | 'taxTotal'
    | 'cgstTotal'
    | 'sgstTotal'
    | 'igstTotal'
    | 'totalAmount'
    | 'paidAmount'
    | 'balanceDue'
    | 'notes'
    | 'customerName'
    | 'customerEmail'
    | 'customerGstin'
  >
> {
  const normEmail = params.clientEmail.trim().toLowerCase();
  return params.invoices
    .filter(
      (inv) =>
        inv.portalVisible &&
        inv.status !== 'draft' &&
        (inv.customerId === params.linkedEntityId ||
          (Boolean(normEmail) && inv.customerEmail.trim().toLowerCase() === normEmail))
    )
    .map((inv) => ({
      id: inv.id,
      invoiceNumber: inv.invoiceNumber,
      issueDate: inv.issueDate,
      dueDate: inv.dueDate,
      status: inv.status,
      currency: inv.currency,
      lineItems: inv.lineItems,
      subtotal: inv.subtotal,
      taxableTotal: inv.taxableTotal ?? roundMoney(inv.totalAmount - inv.taxTotal),
      taxTotal: inv.taxTotal,
      cgstTotal: inv.cgstTotal,
      sgstTotal: inv.sgstTotal,
      igstTotal: inv.igstTotal,
      totalAmount: inv.totalAmount,
      paidAmount: inv.paidAmount,
      balanceDue: inv.balanceDue,
      notes: inv.notes,
      customerName: inv.customerName,
      customerEmail: inv.customerEmail,
      customerGstin: inv.customerGstin,
    }));
}

export function filterQuotationsForClient(
  quotes: PortalQuotation[],
  linkedEntityId: string,
  clientEmail: string
): PortalQuotation[] {
  const normEmail = clientEmail.trim().toLowerCase();
  return quotes.filter(
    (q) =>
      q.status !== 'draft' &&
      (q.customerId === linkedEntityId ||
        (Boolean(normEmail) && q.customerEmail.trim().toLowerCase() === normEmail))
  );
}

export function filterOrdersForClient(
  orders: ErpOrder[],
  linkedEntityId: string,
  clientEmail: string
): ErpOrder[] {
  const normEmail = clientEmail.trim().toLowerCase();
  return orders.filter(
    (o) =>
      o.customerId === linkedEntityId ||
      (Boolean(normEmail) && o.customerEmail.trim().toLowerCase() === normEmail)
  );
}

export function filterPurchaseOrdersForVendor(
  pos: PortalPurchaseOrder[],
  linkedEntityId: string,
  vendorEmail: string
): PortalPurchaseOrder[] {
  const normEmail = vendorEmail.trim().toLowerCase();
  return pos.filter(
    (po) =>
      po.vendorId === linkedEntityId ||
      (Boolean(normEmail) && po.vendorEmail.trim().toLowerCase() === normEmail)
  );
}
