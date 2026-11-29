import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Timestamp,
} from 'firebase/firestore';
import { COLLECTIONS, requireFirebaseDb } from '@/lib/firebase/firestore';
import type {
  ChartOfAccount,
  ErpCatalogItem,
  ErpOrder,
  ExpenseCategory,
  ExpenseStatus,
  FinanceAuditLog,
  FinanceCreditNote,
  FinanceExpense,
  FinanceInvoice,
  FinancePayment,
  FinanceSettings,
  InvoiceStatus,
  JournalEntry,
  JournalLine,
  PaymentMethod,
  TaxMode,
} from '@/lib/types/finance';
import {
  DEFAULT_CHART_OF_ACCOUNTS,
  accountIdFor,
  buildCreditNotePostingLines,
  buildExpensePostingLines,
  buildInvoicePostingLines,
  buildPaymentPostingLines,
  buildReversalJournalLines,
  calculateInvoiceTotals,
  containsSensitivePaymentCredentials,
  roundMoney,
  validateBalancedJournalLines,
  validateGstin,
} from '@/lib/finance/accounting-core';
import { validateSparkDocumentPayload } from '@/lib/portals/portal-core';
import { AppError } from '@/lib/utils/errors';

function toDate(value: unknown): Date {
  if (
    value &&
    typeof value === 'object' &&
    'toDate' in value &&
    typeof (value as Timestamp).toDate === 'function'
  ) {
    return (value as Timestamp).toDate();
  }
  return value instanceof Date ? value : new Date();
}

function toNullableDate(value: unknown): Date | null {
  if (!value) return null;
  if (
    typeof value === 'object' &&
    'toDate' in value &&
    typeof (value as Timestamp).toDate === 'function'
  ) {
    return (value as Timestamp).toDate();
  }
  return value instanceof Date ? value : null;
}

function sanitizeDocIdPart(raw: string): string {
  return raw.replace(/[^A-Za-z0-9_-]/g, '_').slice(0, 96) || 'ref';
}

function mapSettings(id: string, data: Record<string, unknown>): FinanceSettings {
  return {
    id,
    organizationId: String(data.organizationId ?? ''),
    workspaceId: String(data.workspaceId ?? id),
    currency: String(data.currency ?? 'INR'),
    countryCode: String(data.countryCode ?? 'IN'),
    stateCode: String(data.stateCode ?? 'KA'),
    gstin: String(data.gstin ?? ''),
    defaultTaxMode: data.defaultTaxMode === 'inclusive' ? 'inclusive' : 'exclusive',
    defaultGstRate: Number(data.defaultGstRate ?? 18),
    invoicePrefix: String(data.invoicePrefix ?? 'INV'),
    fiscalYearStartMonth: Number(data.fiscalYearStartMonth ?? 4),
    brandTagline: String(data.brandTagline ?? ''),
    paymentInstructions: String(data.paymentInstructions ?? ''),
    updatedBy: String(data.updatedBy ?? ''),
    updatedAt: toDate(data.updatedAt),
  };
}

function mapAccount(id: string, data: Record<string, unknown>): ChartOfAccount {
  return {
    id,
    organizationId: String(data.organizationId ?? ''),
    workspaceId: String(data.workspaceId ?? ''),
    code: String(data.code ?? ''),
    name: String(data.name ?? ''),
    accountType: (data.accountType as ChartOfAccount['accountType']) ?? 'asset',
    category: String(data.category ?? 'General'),
    openingBalance: Number(data.openingBalance ?? 0),
    isSystem: Boolean(data.isSystem),
    isActive: data.isActive !== false,
    createdBy: String(data.createdBy ?? ''),
    createdAt: toDate(data.createdAt),
    updatedAt: toDate(data.updatedAt),
  };
}

function mapJournal(id: string, data: Record<string, unknown>): JournalEntry {
  return {
    id,
    organizationId: String(data.organizationId ?? ''),
    workspaceId: String(data.workspaceId ?? ''),
    entryNumber: String(data.entryNumber ?? id),
    entryDate: String(data.entryDate ?? ''),
    description: String(data.description ?? ''),
    status: (data.status as JournalEntry['status']) ?? 'posted',
    sourceType: (data.sourceType as JournalEntry['sourceType']) ?? 'manual',
    sourceId: String(data.sourceId ?? ''),
    idempotencyKey: String(data.idempotencyKey ?? id),
    reversalOfEntryId:
      typeof data.reversalOfEntryId === 'string' ? data.reversalOfEntryId : null,
    reversedByEntryId:
      typeof data.reversedByEntryId === 'string' ? data.reversedByEntryId : null,
    lines: Array.isArray(data.lines) ? (data.lines as JournalLine[]) : [],
    totalDebit: Number(data.totalDebit ?? 0),
    totalCredit: Number(data.totalCredit ?? 0),
    createdBy: String(data.createdBy ?? ''),
    postedBy: typeof data.postedBy === 'string' ? data.postedBy : null,
    postedAt: toNullableDate(data.postedAt),
    createdAt: toDate(data.createdAt),
    updatedAt: toDate(data.updatedAt),
  };
}

function mapInvoice(id: string, data: Record<string, unknown>): FinanceInvoice {
  return {
    id,
    organizationId: String(data.organizationId ?? ''),
    workspaceId: String(data.workspaceId ?? ''),
    invoiceNumber: String(data.invoiceNumber ?? id),
    customerId: String(data.customerId ?? ''),
    customerName: String(data.customerName ?? ''),
    customerEmail: String(data.customerEmail ?? ''),
    customerGstin: String(data.customerGstin ?? ''),
    customerStateCode: String(data.customerStateCode ?? ''),
    workspaceStateCode: String(data.workspaceStateCode ?? ''),
    status: (data.status as InvoiceStatus) ?? 'draft',
    issueDate: String(data.issueDate ?? ''),
    dueDate: String(data.dueDate ?? ''),
    paymentTerms: String(data.paymentTerms ?? 'Net 15'),
    taxMode: data.taxMode === 'inclusive' ? 'inclusive' : 'exclusive',
    currency: String(data.currency ?? 'INR'),
    lineItems: Array.isArray(data.lineItems) ? data.lineItems : [],
    subtotal: Number(data.subtotal ?? 0),
    discountTotal: Number(data.discountTotal ?? 0),
    taxableTotal: Number(data.taxableTotal ?? 0),
    cgstTotal: Number(data.cgstTotal ?? 0),
    sgstTotal: Number(data.sgstTotal ?? 0),
    igstTotal: Number(data.igstTotal ?? 0),
    taxTotal: Number(data.taxTotal ?? 0),
    totalAmount: Number(data.totalAmount ?? 0),
    paidAmount: Number(data.paidAmount ?? 0),
    balanceDue: Number(data.balanceDue ?? 0),
    recurringEnabled: Boolean(data.recurringEnabled),
    recurringFrequency:
      data.recurringFrequency === 'weekly' ||
      data.recurringFrequency === 'monthly' ||
      data.recurringFrequency === 'quarterly'
        ? data.recurringFrequency
        : 'none',
    nextRecurringDate: String(data.nextRecurringDate ?? ''),
    deliveryStatus:
      data.deliveryStatus === 'worker_sent' || data.deliveryStatus === 'manual_link_shared'
        ? data.deliveryStatus
        : 'not_sent',
    portalVisible: data.portalVisible !== false,
    notes: String(data.notes ?? ''),
    sourceOrderId: typeof data.sourceOrderId === 'string' ? data.sourceOrderId : null,
    journalEntryId: typeof data.journalEntryId === 'string' ? data.journalEntryId : null,
    createdBy: String(data.createdBy ?? ''),
    updatedBy: String(data.updatedBy ?? ''),
    createdAt: toDate(data.createdAt),
    updatedAt: toDate(data.updatedAt),
  };
}

function mapCreditNote(id: string, data: Record<string, unknown>): FinanceCreditNote {
  return {
    id,
    organizationId: String(data.organizationId ?? ''),
    workspaceId: String(data.workspaceId ?? ''),
    creditNoteNumber: String(data.creditNoteNumber ?? id),
    invoiceId: String(data.invoiceId ?? ''),
    invoiceNumber: String(data.invoiceNumber ?? ''),
    customerId: String(data.customerId ?? ''),
    customerName: String(data.customerName ?? ''),
    reason: String(data.reason ?? ''),
    issueDate: String(data.issueDate ?? ''),
    subtotal: Number(data.subtotal ?? 0),
    taxTotal: Number(data.taxTotal ?? 0),
    totalAmount: Number(data.totalAmount ?? 0),
    status: (data.status as FinanceCreditNote['status']) ?? 'applied',
    journalEntryId: typeof data.journalEntryId === 'string' ? data.journalEntryId : null,
    createdBy: String(data.createdBy ?? ''),
    createdAt: toDate(data.createdAt),
  };
}

function mapExpense(id: string, data: Record<string, unknown>): FinanceExpense {
  return {
    id,
    organizationId: String(data.organizationId ?? ''),
    workspaceId: String(data.workspaceId ?? ''),
    expenseNumber: String(data.expenseNumber ?? id),
    category: (data.category as ExpenseCategory) ?? 'other',
    description: String(data.description ?? ''),
    vendorId: String(data.vendorId ?? ''),
    vendorName: String(data.vendorName ?? ''),
    amount: Number(data.amount ?? 0),
    gstRate: Number(data.gstRate ?? 0),
    taxAmount: Number(data.taxAmount ?? 0),
    totalAmount: Number(data.totalAmount ?? 0),
    expenseDate: String(data.expenseDate ?? ''),
    paymentMethod: (data.paymentMethod as PaymentMethod) ?? 'bank_transfer',
    hsnSacCode: String(data.hsnSacCode ?? ''),
    receiptName: String(data.receiptName ?? ''),
    receiptDataOrUrl: String(data.receiptDataOrUrl ?? ''),
    notes: String(data.notes ?? ''),
    status: (data.status as ExpenseStatus) ?? 'pending_approval',
    approvedBy: typeof data.approvedBy === 'string' ? data.approvedBy : null,
    approvedAt: toNullableDate(data.approvedAt),
    journalEntryId: typeof data.journalEntryId === 'string' ? data.journalEntryId : null,
    createdBy: String(data.createdBy ?? ''),
    updatedBy: String(data.updatedBy ?? ''),
    createdAt: toDate(data.createdAt),
    updatedAt: toDate(data.updatedAt),
  };
}

function mapPayment(id: string, data: Record<string, unknown>): FinancePayment {
  return {
    id,
    organizationId: String(data.organizationId ?? ''),
    workspaceId: String(data.workspaceId ?? ''),
    paymentNumber: String(data.paymentNumber ?? id),
    direction: (data.direction as FinancePayment['direction']) ?? 'inbound',
    entityType: data.entityType === 'vendor' ? 'vendor' : 'customer',
    entityId: String(data.entityId ?? ''),
    entityName: String(data.entityName ?? ''),
    invoiceId: typeof data.invoiceId === 'string' ? data.invoiceId : null,
    expenseId: typeof data.expenseId === 'string' ? data.expenseId : null,
    poId: typeof data.poId === 'string' ? data.poId : null,
    amount: Number(data.amount ?? 0),
    paymentDate: String(data.paymentDate ?? ''),
    paymentMethod: (data.paymentMethod as PaymentMethod) ?? 'bank_transfer',
    referenceNumber: String(data.referenceNumber ?? ''),
    status: (data.status as FinancePayment['status']) ?? 'recorded',
    verificationSource:
      data.verificationSource === 'external_gateway_verified'
        ? 'external_gateway_verified'
        : 'manual_finance_record',
    idempotencyKey: String(data.idempotencyKey ?? id),
    notes: String(data.notes ?? ''),
    journalEntryId: typeof data.journalEntryId === 'string' ? data.journalEntryId : null,
    createdBy: String(data.createdBy ?? ''),
    createdAt: toDate(data.createdAt),
  };
}

function mapCatalogItem(id: string, data: Record<string, unknown>): ErpCatalogItem {
  return {
    id,
    organizationId: String(data.organizationId ?? ''),
    workspaceId: String(data.workspaceId ?? ''),
    sku: String(data.sku ?? ''),
    name: String(data.name ?? ''),
    kind: data.kind === 'service' ? 'service' : 'product',
    hsnSacCode: String(data.hsnSacCode ?? ''),
    unitPrice: Number(data.unitPrice ?? 0),
    gstRate: Number(data.gstRate ?? 18),
    stockQuantity: Number(data.stockQuantity ?? 0),
    isActive: data.isActive !== false,
    createdBy: String(data.createdBy ?? ''),
    createdAt: toDate(data.createdAt),
    updatedAt: toDate(data.updatedAt),
  };
}

function mapOrder(id: string, data: Record<string, unknown>): ErpOrder {
  return {
    id,
    organizationId: String(data.organizationId ?? ''),
    workspaceId: String(data.workspaceId ?? ''),
    orderNumber: String(data.orderNumber ?? id),
    source: (data.source as ErpOrder['source']) ?? 'manual_erp',
    sourceRefId: typeof data.sourceRefId === 'string' ? data.sourceRefId : null,
    customerId: String(data.customerId ?? ''),
    customerName: String(data.customerName ?? ''),
    customerEmail: String(data.customerEmail ?? ''),
    items: Array.isArray(data.items) ? data.items : [],
    subtotal: Number(data.subtotal ?? 0),
    taxTotal: Number(data.taxTotal ?? 0),
    totalAmount: Number(data.totalAmount ?? 0),
    status: (data.status as ErpOrder['status']) ?? 'confirmed',
    paymentStatus: (data.paymentStatus as ErpOrder['paymentStatus']) ?? 'unpaid',
    invoiceId: typeof data.invoiceId === 'string' ? data.invoiceId : null,
    idempotencyKey: String(data.idempotencyKey ?? id),
    createdBy: String(data.createdBy ?? ''),
    createdAt: toDate(data.createdAt),
    updatedAt: toDate(data.updatedAt),
  };
}

function mapAuditLog(id: string, data: Record<string, unknown>): FinanceAuditLog {
  return {
    id,
    organizationId: String(data.organizationId ?? ''),
    workspaceId: String(data.workspaceId ?? ''),
    action: String(data.action ?? ''),
    entityType: String(data.entityType ?? ''),
    entityId: String(data.entityId ?? ''),
    summary: String(data.summary ?? ''),
    actorId: String(data.actorId ?? ''),
    timestamp: toDate(data.timestamp),
  };
}

async function queryWorkspaceDocs<T>(
  collectionName: string,
  workspaceId: string,
  mapper: (id: string, data: Record<string, unknown>) => T,
  maxItems = 200
): Promise<T[]> {
  const db = requireFirebaseDb();
  const snap = await getDocs(
    query(collection(db, collectionName), where('workspaceId', '==', workspaceId), limit(maxItems))
  );
  return snap.docs.map((d) => mapper(d.id, d.data()));
}

export async function getFinanceWorkspaceBundle(workspaceId: string): Promise<{
  settings: FinanceSettings | null;
  accounts: ChartOfAccount[];
  journals: JournalEntry[];
  invoices: FinanceInvoice[];
  creditNotes: FinanceCreditNote[];
  expenses: FinanceExpense[];
  payments: FinancePayment[];
  catalog: ErpCatalogItem[];
  orders: ErpOrder[];
  auditLogs: FinanceAuditLog[];
}> {
  const db = requireFirebaseDb();
  const [
    settingsSnap,
    accounts,
    journals,
    invoices,
    creditNotes,
    expenses,
    payments,
    catalog,
    orders,
    auditLogs,
  ] = await Promise.all([
    getDoc(doc(db, COLLECTIONS.FINANCE_SETTINGS, workspaceId)),
    queryWorkspaceDocs(COLLECTIONS.CHART_OF_ACCOUNTS, workspaceId, mapAccount, 150),
    queryWorkspaceDocs(COLLECTIONS.JOURNAL_ENTRIES, workspaceId, mapJournal, 300),
    queryWorkspaceDocs(COLLECTIONS.FINANCE_INVOICES, workspaceId, mapInvoice, 200),
    queryWorkspaceDocs(COLLECTIONS.FINANCE_CREDIT_NOTES, workspaceId, mapCreditNote, 100),
    queryWorkspaceDocs(COLLECTIONS.FINANCE_EXPENSES, workspaceId, mapExpense, 200),
    queryWorkspaceDocs(COLLECTIONS.FINANCE_PAYMENTS, workspaceId, mapPayment, 250),
    queryWorkspaceDocs(COLLECTIONS.ERP_CATALOG_ITEMS, workspaceId, mapCatalogItem, 150),
    queryWorkspaceDocs(COLLECTIONS.ERP_ORDERS, workspaceId, mapOrder, 150),
    queryWorkspaceDocs(COLLECTIONS.FINANCE_AUDIT_LOGS, workspaceId, mapAuditLog, 80),
  ]);

  return {
    settings: settingsSnap.exists() ? mapSettings(settingsSnap.id, settingsSnap.data()) : null,
    accounts: accounts.sort((a, b) => a.code.localeCompare(b.code)),
    journals: journals.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime()),
    invoices: invoices.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime()),
    creditNotes: creditNotes.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime()),
    expenses: expenses.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime()),
    payments: payments.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime()),
    catalog: catalog.sort((a, b) => a.name.localeCompare(b.name)),
    orders: orders.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime()),
    auditLogs: auditLogs.sort((a, b) => b.timestamp.getTime() - a.timestamp.getTime()),
  };
}

export async function initializeFinanceChartAndSettings(params: {
  organizationId: string;
  workspaceId: string;
  actorId: string;
}): Promise<void> {
  const db = requireFirebaseDb();
  const batch = writeBatch(db);

  const settingsRef = doc(db, COLLECTIONS.FINANCE_SETTINGS, params.workspaceId);
  const settingsSnap = await getDoc(settingsRef);
  if (!settingsSnap.exists()) {
    batch.set(settingsRef, {
      organizationId: params.organizationId,
      workspaceId: params.workspaceId,
      currency: 'INR',
      countryCode: 'IN',
      stateCode: 'KA',
      gstin: '',
      defaultTaxMode: 'exclusive',
      defaultGstRate: 18,
      invoicePrefix: 'INV',
      fiscalYearStartMonth: 4,
      brandTagline: 'Powered by Craftline Finance',
      paymentInstructions: 'Pay via Bank Transfer or UPI and share UTR reference.',
      updatedBy: params.actorId,
      updatedAt: serverTimestamp(),
    });
  }

  for (const def of DEFAULT_CHART_OF_ACCOUNTS) {
    const accRef = doc(db, COLLECTIONS.CHART_OF_ACCOUNTS, accountIdFor(params.workspaceId, def.code));
    batch.set(
      accRef,
      {
        organizationId: params.organizationId,
        workspaceId: params.workspaceId,
        code: def.code,
        name: def.name,
        accountType: def.accountType,
        category: def.category,
        openingBalance: 0,
        isSystem: true,
        isActive: true,
        createdBy: params.actorId,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
  }

  await batch.commit();
}

export async function saveFinanceSettings(params: {
  organizationId: string;
  workspaceId: string;
  currency: string;
  countryCode: string;
  stateCode: string;
  gstin: string;
  defaultTaxMode: TaxMode;
  defaultGstRate: number;
  invoicePrefix: string;
  brandTagline: string;
  paymentInstructions: string;
  actorId: string;
}): Promise<FinanceSettings> {
  const gstCheck = validateGstin(params.gstin);
  if (!gstCheck.valid) {
    throw new AppError(gstCheck.error ?? 'Invalid GSTIN.', 'finance/invalid-gstin', 400);
  }
  const db = requireFirebaseDb();
  const ref = doc(db, COLLECTIONS.FINANCE_SETTINGS, params.workspaceId);
  const payload = {
    organizationId: params.organizationId,
    workspaceId: params.workspaceId,
    currency: params.currency.trim().toUpperCase().slice(0, 6) || 'INR',
    countryCode: params.countryCode.trim().toUpperCase().slice(0, 4) || 'IN',
    stateCode: params.stateCode.trim().toUpperCase().slice(0, 6) || 'KA',
    gstin: gstCheck.normalized,
    defaultTaxMode: params.defaultTaxMode,
    defaultGstRate: Math.min(Math.max(Number(params.defaultGstRate || 0), 0), 50),
    invoicePrefix: params.invoicePrefix.trim().toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 12) || 'INV',
    fiscalYearStartMonth: 4,
    brandTagline: params.brandTagline.trim().slice(0, 140),
    paymentInstructions: params.paymentInstructions.trim().slice(0, 400),
    updatedBy: params.actorId,
    updatedAt: serverTimestamp(),
  };
  await setDoc(ref, payload);
  return { id: params.workspaceId, ...payload, updatedAt: new Date() };
}

export async function createChartAccount(params: {
  organizationId: string;
  workspaceId: string;
  code: string;
  name: string;
  accountType: ChartOfAccount['accountType'];
  category: string;
  openingBalance: number;
  actorId: string;
}): Promise<ChartOfAccount> {
  const code = params.code.trim().replace(/[^A-Za-z0-9]/g, '').slice(0, 16);
  const name = params.name.trim().slice(0, 100);
  if (!code || name.length < 2) {
    throw new AppError('Account code and name are required.', 'finance/invalid-account', 400);
  }
  const db = requireFirebaseDb();
  const id = accountIdFor(params.workspaceId, code);
  const ref = doc(db, COLLECTIONS.CHART_OF_ACCOUNTS, id);
  const existing = await getDoc(ref);
  if (existing.exists()) {
    throw new AppError(`Account code ${code} already exists.`, 'finance/duplicate-account', 409);
  }
  const payload = {
    organizationId: params.organizationId,
    workspaceId: params.workspaceId,
    code,
    name,
    accountType: params.accountType,
    category: params.category.trim().slice(0, 60) || 'General',
    openingBalance: roundMoney(params.openingBalance),
    isSystem: false,
    isActive: true,
    createdBy: params.actorId,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  await setDoc(ref, payload);
  const now = new Date();
  return { id, ...payload, createdAt: now, updatedAt: now };
}

export async function createManualJournalEntry(params: {
  organizationId: string;
  workspaceId: string;
  entryDate: string;
  description: string;
  status: 'draft' | 'posted';
  lines: JournalLine[];
  actorId: string;
}): Promise<JournalEntry> {
  const check = validateBalancedJournalLines(params.lines);
  if (params.status === 'posted' && !check.valid) {
    throw new AppError(check.error ?? 'Journal entry must balance.', 'finance/unbalanced-journal', 400);
  }
  const desc = params.description.trim().slice(0, 240);
  if (!desc) throw new AppError('Journal description is required.', 'finance/invalid-journal', 400);

  const db = requireFirebaseDb();
  const ref = doc(collection(db, COLLECTIONS.JOURNAL_ENTRIES));
  const auditRef = doc(collection(db, COLLECTIONS.FINANCE_AUDIT_LOGS));
  const entryNumber = `JE-${Date.now().toString(36).toUpperCase()}`;

  const totalDebit = check.valid
    ? check.totalDebit
    : roundMoney(params.lines.reduce((s, l) => s + roundMoney(l.debit), 0));
  const totalCredit = check.valid
    ? check.totalCredit
    : roundMoney(params.lines.reduce((s, l) => s + roundMoney(l.credit), 0));

  const payload = {
    organizationId: params.organizationId,
    workspaceId: params.workspaceId,
    entryNumber,
    entryDate: params.entryDate,
    description: desc,
    status: params.status,
    sourceType: 'manual' as const,
    sourceId: ref.id,
    idempotencyKey: `manual_${ref.id}`,
    reversalOfEntryId: null,
    reversedByEntryId: null,
    lines: params.lines,
    totalDebit,
    totalCredit,
    createdBy: params.actorId,
    postedBy: params.status === 'posted' ? params.actorId : null,
    postedAt: params.status === 'posted' ? serverTimestamp() : null,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  await runTransaction(db, async (tx) => {
    tx.set(ref, payload);
    tx.set(auditRef, {
      organizationId: params.organizationId,
      workspaceId: params.workspaceId,
      action: params.status === 'posted' ? 'journal.posted' : 'journal.draft_created',
      entityType: 'journalEntry',
      entityId: ref.id,
      summary: `${entryNumber}: ${desc} (${totalDebit.toFixed(2)})`,
      actorId: params.actorId,
      timestamp: serverTimestamp(),
    });
  });

  const now = new Date();
  return {
    id: ref.id,
    ...payload,
    postedAt: params.status === 'posted' ? now : null,
    createdAt: now,
    updatedAt: now,
  };
}

export async function postDraftJournalEntry(params: {
  entry: JournalEntry;
  actorId: string;
}): Promise<JournalEntry> {
  if (params.entry.status !== 'draft') {
    throw new AppError('Only draft journal entries can be posted.', 'finance/already-posted', 400);
  }
  const check = validateBalancedJournalLines(params.entry.lines);
  if (!check.valid) {
    throw new AppError(check.error ?? 'Journal entry must balance before posting.', 'finance/unbalanced-journal', 400);
  }
  const db = requireFirebaseDb();
  const ref = doc(db, COLLECTIONS.JOURNAL_ENTRIES, params.entry.id);
  const auditRef = doc(collection(db, COLLECTIONS.FINANCE_AUDIT_LOGS));

  await runTransaction(db, async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists()) throw new AppError('Journal entry not found.', 'finance/not-found', 404);
    if (snap.data().status !== 'draft') {
      throw new AppError('Posted journal entries are immutable.', 'finance/immutable-journal', 409);
    }
    tx.update(ref, {
      status: 'posted',
      totalDebit: check.totalDebit,
      totalCredit: check.totalCredit,
      postedBy: params.actorId,
      postedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    tx.set(auditRef, {
      organizationId: params.entry.organizationId,
      workspaceId: params.entry.workspaceId,
      action: 'journal.posted',
      entityType: 'journalEntry',
      entityId: params.entry.id,
      summary: `Posted draft ${params.entry.entryNumber}`,
      actorId: params.actorId,
      timestamp: serverTimestamp(),
    });
  });

  const now = new Date();
  return {
    ...params.entry,
    status: 'posted',
    totalDebit: check.totalDebit,
    totalCredit: check.totalCredit,
    postedBy: params.actorId,
    postedAt: now,
    updatedAt: now,
  };
}

export async function reversePostedJournalEntry(params: {
  entry: JournalEntry;
  reason: string;
  actorId: string;
}): Promise<{ reversal: JournalEntry }> {
  if (params.entry.status !== 'posted' || params.entry.reversedByEntryId) {
    throw new AppError('Only un-reversed posted journal entries can be reversed.', 'finance/cannot-reverse', 400);
  }
  const db = requireFirebaseDb();
  const revId = `je_rev_${sanitizeDocIdPart(params.entry.id)}`;
  const origRef = doc(db, COLLECTIONS.JOURNAL_ENTRIES, params.entry.id);
  const revRef = doc(db, COLLECTIONS.JOURNAL_ENTRIES, revId);
  const auditRef = doc(collection(db, COLLECTIONS.FINANCE_AUDIT_LOGS));
  const revLines = buildReversalJournalLines(params.entry.lines);
  const check = validateBalancedJournalLines(revLines);
  if (!check.valid) throw new AppError('Unable to construct balanced reversal.', 'finance/unbalanced-journal', 400);

  const entryNumber = `${params.entry.entryNumber}-REV`;
  const today = new Date().toISOString().slice(0, 10);
  const description = `Reversal of ${params.entry.entryNumber}: ${params.reason.trim() || 'Correction'}`.slice(0, 240);

  await runTransaction(db, async (tx) => {
    const [origSnap, revSnap] = await Promise.all([tx.get(origRef), tx.get(revRef)]);
    if (!origSnap.exists()) throw new AppError('Original entry missing.', 'finance/not-found', 404);
    if (origSnap.data().status !== 'posted' || origSnap.data().reversedByEntryId || revSnap.exists()) {
      throw new AppError('This journal entry has already been reversed.', 'finance/duplicate-reversal', 409);
    }
    tx.set(revRef, {
      organizationId: params.entry.organizationId,
      workspaceId: params.entry.workspaceId,
      entryNumber,
      entryDate: today,
      description,
      status: 'posted',
      sourceType: 'reversal',
      sourceId: params.entry.id,
      idempotencyKey: revId,
      reversalOfEntryId: params.entry.id,
      reversedByEntryId: null,
      lines: revLines,
      totalDebit: check.totalDebit,
      totalCredit: check.totalCredit,
      createdBy: params.actorId,
      postedBy: params.actorId,
      postedAt: serverTimestamp(),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    tx.update(origRef, {
      status: 'reversed',
      reversedByEntryId: revId,
      updatedAt: serverTimestamp(),
    });
    tx.set(auditRef, {
      organizationId: params.entry.organizationId,
      workspaceId: params.entry.workspaceId,
      action: 'journal.reversed',
      entityType: 'journalEntry',
      entityId: params.entry.id,
      summary: `${description} -> ${revId}`,
      actorId: params.actorId,
      timestamp: serverTimestamp(),
    });
  });

  const now = new Date();
  return {
    reversal: {
      id: revId,
      organizationId: params.entry.organizationId,
      workspaceId: params.entry.workspaceId,
      entryNumber,
      entryDate: today,
      description,
      status: 'posted',
      sourceType: 'reversal',
      sourceId: params.entry.id,
      idempotencyKey: revId,
      reversalOfEntryId: params.entry.id,
      reversedByEntryId: null,
      lines: revLines,
      totalDebit: check.totalDebit,
      totalCredit: check.totalCredit,
      createdBy: params.actorId,
      postedBy: params.actorId,
      postedAt: now,
      createdAt: now,
      updatedAt: now,
    },
  };
}

export async function saveOrIssueInvoice(params: {
  existingId?: string;
  organizationId: string;
  workspaceId: string;
  invoiceNumber: string;
  customerId: string;
  customerName: string;
  customerEmail: string;
  customerGstin: string;
  customerStateCode: string;
  workspaceStateCode: string;
  status: 'draft' | 'sent';
  issueDate: string;
  dueDate: string;
  paymentTerms: string;
  taxMode: TaxMode;
  currency: string;
  rawItems: Array<{
    id: string;
    catalogItemId?: string | null;
    description: string;
    hsnSacCode?: string;
    quantity: number;
    unitPrice: number;
    discountPercent?: number;
    gstRate?: number;
  }>;
  recurringEnabled: boolean;
  recurringFrequency: 'none' | 'weekly' | 'monthly' | 'quarterly';
  nextRecurringDate: string;
  portalVisible: boolean;
  notes: string;
  sourceOrderId?: string | null;
  actorId: string;
}): Promise<FinanceInvoice> {
  if (params.rawItems.length === 0) {
    throw new AppError('Invoice requires at least one line item.', 'finance/empty-invoice', 400);
  }
  const gstCheck = validateGstin(params.customerGstin);
  if (!gstCheck.valid) {
    throw new AppError(gstCheck.error ?? 'Invalid customer GSTIN.', 'finance/invalid-gstin', 400);
  }
  const totals = calculateInvoiceTotals({
    rawItems: params.rawItems,
    taxMode: params.taxMode,
    workspaceStateCode: params.workspaceStateCode,
    customerStateCode: params.customerStateCode,
  });
  if (totals.totalAmount <= 0) {
    throw new AppError('Invoice total must be greater than zero.', 'finance/zero-invoice', 400);
  }

  const db = requireFirebaseDb();
  const invRef = params.existingId
    ? doc(db, COLLECTIONS.FINANCE_INVOICES, params.existingId)
    : doc(collection(db, COLLECTIONS.FINANCE_INVOICES));

  const jeId = `je_inv_${invRef.id}`;
  const jeRef = doc(db, COLLECTIONS.JOURNAL_ENTRIES, jeId);
  const auditRef = doc(collection(db, COLLECTIONS.FINANCE_AUDIT_LOGS));

  await runTransaction(db, async (tx) => {
    const existingSnap = await tx.get(invRef);
    const existingJeSnap = params.status === 'sent' ? await tx.get(jeRef) : null;
    if (existingSnap.exists() && existingSnap.data().status !== 'draft') {
      throw new AppError('Issued invoices cannot be edited directly; issue a credit note or reversal.', 'finance/immutable-invoice', 409);
    }

    let attachedJeId: string | null = existingSnap.exists()
      ? (existingSnap.data().journalEntryId ?? null)
      : null;

    if (params.status === 'sent' && !existingJeSnap?.exists()) {
      const jeLines = buildInvoicePostingLines({
        workspaceId: params.workspaceId,
        invoiceNumber: params.invoiceNumber,
        taxableTotal: totals.taxableTotal,
        taxTotal: totals.taxTotal,
        totalAmount: totals.totalAmount,
      });
      const check = validateBalancedJournalLines(jeLines);
      if (!check.valid) throw new AppError(check.error ?? 'Unbalanced invoice posting.', 'finance/unbalanced-journal', 500);
      attachedJeId = jeId;
      tx.set(jeRef, {
        organizationId: params.organizationId,
        workspaceId: params.workspaceId,
        entryNumber: `JE-${params.invoiceNumber}`,
        entryDate: params.issueDate,
        description: `Invoice ${params.invoiceNumber} — ${params.customerName}`,
        status: 'posted',
        sourceType: 'invoice',
        sourceId: invRef.id,
        idempotencyKey: jeId,
        reversalOfEntryId: null,
        reversedByEntryId: null,
        lines: jeLines,
        totalDebit: check.totalDebit,
        totalCredit: check.totalCredit,
        createdBy: params.actorId,
        postedBy: params.actorId,
        postedAt: serverTimestamp(),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    const baseFields = {
      organizationId: params.organizationId,
      workspaceId: params.workspaceId,
      invoiceNumber: params.invoiceNumber.trim().slice(0, 40),
      customerId: params.customerId.trim() || 'walkin',
      customerName: params.customerName.trim().slice(0, 120),
      customerEmail: params.customerEmail.trim().toLowerCase().slice(0, 140),
      customerGstin: gstCheck.normalized,
      customerStateCode: params.customerStateCode.trim().toUpperCase().slice(0, 6),
      workspaceStateCode: params.workspaceStateCode.trim().toUpperCase().slice(0, 6),
      status: params.status,
      issueDate: params.issueDate,
      dueDate: params.dueDate,
      paymentTerms: params.paymentTerms.trim().slice(0, 60),
      taxMode: params.taxMode,
      currency: params.currency,
      lineItems: totals.lineItems,
      subtotal: totals.subtotal,
      discountTotal: totals.discountTotal,
      taxableTotal: totals.taxableTotal,
      cgstTotal: totals.cgstTotal,
      sgstTotal: totals.sgstTotal,
      igstTotal: totals.igstTotal,
      taxTotal: totals.taxTotal,
      totalAmount: totals.totalAmount,
      paidAmount: 0,
      balanceDue: totals.totalAmount,
      recurringEnabled: params.recurringEnabled,
      recurringFrequency: params.recurringFrequency,
      nextRecurringDate: params.nextRecurringDate,
      deliveryStatus: params.status === 'sent' ? 'manual_link_shared' : 'not_sent',
      portalVisible: params.portalVisible,
      notes: params.notes.trim().slice(0, 500),
      sourceOrderId: params.sourceOrderId ?? null,
      journalEntryId: attachedJeId,
      updatedBy: params.actorId,
      updatedAt: serverTimestamp(),
    };

    if (existingSnap.exists()) {
      tx.update(invRef, baseFields);
    } else {
      tx.set(invRef, {
        ...baseFields,
        createdBy: params.actorId,
        createdAt: serverTimestamp(),
      });
    }

    tx.set(auditRef, {
      organizationId: params.organizationId,
      workspaceId: params.workspaceId,
      action: params.status === 'sent' ? 'invoice.issued' : 'invoice.draft_saved',
      entityType: 'invoice',
      entityId: invRef.id,
      summary: `Invoice ${params.invoiceNumber} (${totals.totalAmount.toFixed(2)})`,
      actorId: params.actorId,
      timestamp: serverTimestamp(),
    });
  });

  const now = new Date();
  return {
    id: invRef.id,
    organizationId: params.organizationId,
    workspaceId: params.workspaceId,
    invoiceNumber: params.invoiceNumber,
    customerId: params.customerId || 'walkin',
    customerName: params.customerName,
    customerEmail: params.customerEmail.toLowerCase(),
    customerGstin: gstCheck.normalized,
    customerStateCode: params.customerStateCode,
    workspaceStateCode: params.workspaceStateCode,
    status: params.status,
    issueDate: params.issueDate,
    dueDate: params.dueDate,
    paymentTerms: params.paymentTerms,
    taxMode: params.taxMode,
    currency: params.currency,
    lineItems: totals.lineItems,
    subtotal: totals.subtotal,
    discountTotal: totals.discountTotal,
    taxableTotal: totals.taxableTotal,
    cgstTotal: totals.cgstTotal,
    sgstTotal: totals.sgstTotal,
    igstTotal: totals.igstTotal,
    taxTotal: totals.taxTotal,
    totalAmount: totals.totalAmount,
    paidAmount: 0,
    balanceDue: totals.totalAmount,
    recurringEnabled: params.recurringEnabled,
    recurringFrequency: params.recurringFrequency,
    nextRecurringDate: params.nextRecurringDate,
    deliveryStatus: params.status === 'sent' ? 'manual_link_shared' : 'not_sent',
    portalVisible: params.portalVisible,
    notes: params.notes,
    sourceOrderId: params.sourceOrderId ?? null,
    journalEntryId: params.status === 'sent' ? jeId : null,
    createdBy: params.actorId,
    updatedBy: params.actorId,
    createdAt: now,
    updatedAt: now,
  };
}

export async function issueCreditNoteForInvoice(params: {
  organizationId: string;
  workspaceId: string;
  invoice: FinanceInvoice;
  subtotal: number;
  taxTotal: number;
  reason: string;
  actorId: string;
}): Promise<FinanceCreditNote> {
  const subtotal = roundMoney(params.subtotal);
  const taxTotal = roundMoney(params.taxTotal);
  const totalAmount = roundMoney(subtotal + taxTotal);
  if (totalAmount <= 0 || totalAmount > roundMoney(params.invoice.balanceDue) + 0.005) {
    throw new AppError(
      'Credit note total must be positive and cannot exceed remaining invoice balance.',
      'finance/invalid-credit-note',
      400
    );
  }

  const db = requireFirebaseDb();
  const cnRef = doc(collection(db, COLLECTIONS.FINANCE_CREDIT_NOTES));
  const invRef = doc(db, COLLECTIONS.FINANCE_INVOICES, params.invoice.id);
  const jeId = `je_cn_${cnRef.id}`;
  const jeRef = doc(db, COLLECTIONS.JOURNAL_ENTRIES, jeId);
  const auditRef = doc(collection(db, COLLECTIONS.FINANCE_AUDIT_LOGS));
  const cnNum = `CN-${Date.now().toString(36).toUpperCase()}`;
  const today = new Date().toISOString().slice(0, 10);

  const jeLines = buildCreditNotePostingLines({
    workspaceId: params.workspaceId,
    creditNoteNumber: cnNum,
    subtotal,
    taxTotal,
    totalAmount,
  });
  const check = validateBalancedJournalLines(jeLines);
  if (!check.valid) throw new AppError(check.error ?? 'Unbalanced credit note.', 'finance/unbalanced-journal', 500);

  await runTransaction(db, async (tx) => {
    const invSnap = await tx.get(invRef);
    if (!invSnap.exists()) throw new AppError('Invoice not found.', 'finance/not-found', 404);
    const liveBalance = Number(invSnap.data().balanceDue ?? 0);
    if (totalAmount > liveBalance + 0.005) {
      throw new AppError('Credit note exceeds current invoice balance.', 'finance/balance-exceeded', 409);
    }
    const nextBalance = Math.max(0, roundMoney(liveBalance - totalAmount));
    const nextPaid = roundMoney(Number(invSnap.data().paidAmount ?? 0));
    tx.update(invRef, {
      balanceDue: nextBalance,
      status: nextBalance === 0 ? 'paid' : nextPaid > 0 ? 'partially_paid' : invSnap.data().status,
      updatedBy: params.actorId,
      updatedAt: serverTimestamp(),
    });
    tx.set(cnRef, {
      organizationId: params.organizationId,
      workspaceId: params.workspaceId,
      creditNoteNumber: cnNum,
      invoiceId: params.invoice.id,
      invoiceNumber: params.invoice.invoiceNumber,
      customerId: params.invoice.customerId,
      customerName: params.invoice.customerName,
      reason: params.reason.trim().slice(0, 300),
      issueDate: today,
      subtotal,
      taxTotal,
      totalAmount,
      status: 'applied',
      journalEntryId: jeId,
      createdBy: params.actorId,
      createdAt: serverTimestamp(),
    });
    tx.set(jeRef, {
      organizationId: params.organizationId,
      workspaceId: params.workspaceId,
      entryNumber: `JE-${cnNum}`,
      entryDate: today,
      description: `Credit Note ${cnNum} against ${params.invoice.invoiceNumber}`,
      status: 'posted',
      sourceType: 'credit_note',
      sourceId: cnRef.id,
      idempotencyKey: jeId,
      reversalOfEntryId: null,
      reversedByEntryId: null,
      lines: jeLines,
      totalDebit: check.totalDebit,
      totalCredit: check.totalCredit,
      createdBy: params.actorId,
      postedBy: params.actorId,
      postedAt: serverTimestamp(),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    tx.set(auditRef, {
      organizationId: params.organizationId,
      workspaceId: params.workspaceId,
      action: 'credit_note.applied',
      entityType: 'creditNote',
      entityId: cnRef.id,
      summary: `${cnNum} applied (${totalAmount.toFixed(2)})`,
      actorId: params.actorId,
      timestamp: serverTimestamp(),
    });
  });

  return {
    id: cnRef.id,
    organizationId: params.organizationId,
    workspaceId: params.workspaceId,
    creditNoteNumber: cnNum,
    invoiceId: params.invoice.id,
    invoiceNumber: params.invoice.invoiceNumber,
    customerId: params.invoice.customerId,
    customerName: params.invoice.customerName,
    reason: params.reason.trim(),
    issueDate: today,
    subtotal,
    taxTotal,
    totalAmount,
    status: 'applied',
    journalEntryId: jeId,
    createdBy: params.actorId,
    createdAt: new Date(),
  };
}

export async function recordPaymentTransaction(params: {
  organizationId: string;
  workspaceId: string;
  direction: FinancePayment['direction'];
  entityType: 'customer' | 'vendor';
  entityId: string;
  entityName: string;
  invoiceId?: string | null;
  expenseId?: string | null;
  poId?: string | null;
  amount: number;
  paymentDate: string;
  paymentMethod: PaymentMethod;
  referenceNumber: string;
  idempotencyKey: string;
  notes: string;
  actorId: string;
}): Promise<FinancePayment> {
  const amt = roundMoney(params.amount);
  if (amt <= 0) {
    throw new AppError('Payment amount must be positive.', 'finance/invalid-amount', 400);
  }
  if (
    containsSensitivePaymentCredentials(params.referenceNumber) ||
    containsSensitivePaymentCredentials(params.notes)
  ) {
    throw new AppError(
      'Never store card numbers, CVVs, or banking credentials in reference or note fields.',
      'finance/sensitive-credential-blocked',
      400
    );
  }

  const db = requireFirebaseDb();
  const safeKey = sanitizeDocIdPart(params.idempotencyKey || `${Date.now()}_${amt}`);
  const payId = `pay_${params.workspaceId}_${safeKey}`;
  const payRef = doc(db, COLLECTIONS.FINANCE_PAYMENTS, payId);
  const jeId = `je_${payId}`;
  const jeRef = doc(db, COLLECTIONS.JOURNAL_ENTRIES, jeId);
  const auditRef = doc(collection(db, COLLECTIONS.FINANCE_AUDIT_LOGS));
  const payNum = `PAY-${safeKey.slice(0, 8).toUpperCase()}`;

  const jeLines = buildPaymentPostingLines({
    workspaceId: params.workspaceId,
    direction: params.direction,
    entityType: params.entityType,
    paymentNumber: payNum,
    amount: amt,
  });
  const check = validateBalancedJournalLines(jeLines);
  if (!check.valid) throw new AppError('Unbalanced payment journal.', 'finance/unbalanced-journal', 500);

  await runTransaction(db, async (tx) => {
    const existingPay = await tx.get(payRef);
    if (existingPay.exists()) {
      throw new AppError(
        'Duplicate payment prevented (matching idempotency key already recorded).',
        'finance/duplicate-payment',
        409
      );
    }

    if (params.invoiceId && params.direction === 'inbound') {
      const invRef = doc(db, COLLECTIONS.FINANCE_INVOICES, params.invoiceId);
      const invSnap = await tx.get(invRef);
      if (!invSnap.exists()) throw new AppError('Linked invoice not found.', 'finance/not-found', 404);
      const invData = invSnap.data();
      if (invData.status === 'cancelled' || invData.status === 'draft') {
        throw new AppError('Cannot allocate payment to a draft or cancelled invoice.', 'finance/invalid-invoice-status', 400);
      }
      const liveBalance = Number(invData.balanceDue ?? 0);
      if (amt > liveBalance + 0.005) {
        throw new AppError(
          `Payment (${amt.toFixed(2)}) exceeds outstanding invoice balance (${liveBalance.toFixed(2)}).`,
          'finance/overpayment-blocked',
          400
        );
      }
      const nextPaid = roundMoney(Number(invData.paidAmount ?? 0) + amt);
      const nextBalance = Math.max(0, roundMoney(Number(invData.totalAmount ?? 0) - nextPaid));
      tx.update(invRef, {
        paidAmount: nextPaid,
        balanceDue: nextBalance,
        status: nextBalance === 0 ? 'paid' : 'partially_paid',
        updatedBy: params.actorId,
        updatedAt: serverTimestamp(),
      });
    }

    if (params.expenseId && params.direction === 'outbound') {
      const expRef = doc(db, COLLECTIONS.FINANCE_EXPENSES, params.expenseId);
      const expSnap = await tx.get(expRef);
      if (expSnap.exists()) {
        tx.update(expRef, {
          status: 'paid',
          updatedBy: params.actorId,
          updatedAt: serverTimestamp(),
        });
      }
    }

    tx.set(payRef, {
      organizationId: params.organizationId,
      workspaceId: params.workspaceId,
      paymentNumber: payNum,
      direction: params.direction,
      entityType: params.entityType,
      entityId: params.entityId || 'general',
      entityName: params.entityName.trim().slice(0, 120),
      invoiceId: params.invoiceId ?? null,
      expenseId: params.expenseId ?? null,
      poId: params.poId ?? null,
      amount: amt,
      paymentDate: params.paymentDate,
      paymentMethod: params.paymentMethod,
      referenceNumber: params.referenceNumber.trim().slice(0, 100),
      status: params.direction === 'refund' ? 'refunded' : 'recorded',
      verificationSource: 'manual_finance_record',
      idempotencyKey: safeKey,
      notes: params.notes.trim().slice(0, 300),
      journalEntryId: jeId,
      createdBy: params.actorId,
      createdAt: serverTimestamp(),
    });

    tx.set(jeRef, {
      organizationId: params.organizationId,
      workspaceId: params.workspaceId,
      entryNumber: `JE-${payNum}`,
      entryDate: params.paymentDate,
      description: `${params.direction === 'refund' ? 'Refund' : 'Payment'} ${payNum} — ${params.entityName}`,
      status: 'posted',
      sourceType: 'payment',
      sourceId: payId,
      idempotencyKey: jeId,
      reversalOfEntryId: null,
      reversedByEntryId: null,
      lines: jeLines,
      totalDebit: check.totalDebit,
      totalCredit: check.totalCredit,
      createdBy: params.actorId,
      postedBy: params.actorId,
      postedAt: serverTimestamp(),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    tx.set(auditRef, {
      organizationId: params.organizationId,
      workspaceId: params.workspaceId,
      action: 'payment.recorded',
      entityType: 'payment',
      entityId: payId,
      summary: `${payNum} (${amt.toFixed(2)}) for ${params.entityName}`,
      actorId: params.actorId,
      timestamp: serverTimestamp(),
    });
  });

  return {
    id: payId,
    organizationId: params.organizationId,
    workspaceId: params.workspaceId,
    paymentNumber: payNum,
    direction: params.direction,
    entityType: params.entityType,
    entityId: params.entityId || 'general',
    entityName: params.entityName,
    invoiceId: params.invoiceId ?? null,
    expenseId: params.expenseId ?? null,
    poId: params.poId ?? null,
    amount: amt,
    paymentDate: params.paymentDate,
    paymentMethod: params.paymentMethod,
    referenceNumber: params.referenceNumber,
    status: params.direction === 'refund' ? 'refunded' : 'recorded',
    verificationSource: 'manual_finance_record',
    idempotencyKey: safeKey,
    notes: params.notes,
    journalEntryId: jeId,
    createdBy: params.actorId,
    createdAt: new Date(),
  };
}

export async function createExpenseEntry(params: {
  organizationId: string;
  workspaceId: string;
  category: ExpenseCategory;
  description: string;
  vendorId: string;
  vendorName: string;
  amount: number;
  gstRate: number;
  expenseDate: string;
  paymentMethod: PaymentMethod;
  hsnSacCode: string;
  receiptName: string;
  receiptDataOrUrl: string;
  receiptMimeType: string;
  receiptSizeBytes: number;
  notes: string;
  actorId: string;
}): Promise<FinanceExpense> {
  const baseAmt = roundMoney(params.amount);
  if (baseAmt <= 0) throw new AppError('Expense amount must be positive.', 'finance/invalid-expense', 400);

  if (params.receiptDataOrUrl.trim()) {
    const check = validateSparkDocumentPayload({
      fileDataOrUrl: params.receiptDataOrUrl,
      mimeType: params.receiptMimeType || 'application/pdf',
      sizeBytes: params.receiptSizeBytes,
    });
    if (!check.valid) throw new AppError(check.error ?? 'Invalid receipt file.', 'finance/invalid-receipt', 400);
  }

  const gstRate = Math.min(Math.max(Number(params.gstRate || 0), 0), 50);
  const taxAmount = roundMoney((baseAmt * gstRate) / 100);
  const totalAmount = roundMoney(baseAmt + taxAmount);

  const db = requireFirebaseDb();
  const ref = doc(collection(db, COLLECTIONS.FINANCE_EXPENSES));
  const expenseNumber = `EXP-${Date.now().toString(36).toUpperCase()}`;

  const payload = {
    organizationId: params.organizationId,
    workspaceId: params.workspaceId,
    expenseNumber,
    category: params.category,
    description: params.description.trim().slice(0, 240),
    vendorId: params.vendorId.trim() || 'general_vendor',
    vendorName: params.vendorName.trim().slice(0, 120) || 'Vendor',
    amount: baseAmt,
    gstRate,
    taxAmount,
    totalAmount,
    expenseDate: params.expenseDate,
    paymentMethod: params.paymentMethod,
    hsnSacCode: params.hsnSacCode.trim().slice(0, 16),
    receiptName: params.receiptName.trim().slice(0, 120),
    receiptDataOrUrl: params.receiptDataOrUrl.trim(),
    notes: params.notes.trim().slice(0, 400),
    status: 'pending_approval' as const,
    approvedBy: null,
    approvedAt: null,
    journalEntryId: null,
    createdBy: params.actorId,
    updatedBy: params.actorId,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  await setDoc(ref, payload);
  const now = new Date();
  return { id: ref.id, ...payload, createdAt: now, updatedAt: now };
}

export async function transitionExpenseStatus(params: {
  expense: FinanceExpense;
  nextStatus: 'approved' | 'rejected' | 'paid';
  actorId: string;
}): Promise<FinanceExpense> {
  const db = requireFirebaseDb();
  const expRef = doc(db, COLLECTIONS.FINANCE_EXPENSES, params.expense.id);
  const jeId = `je_exp_${params.expense.id}`;
  const jeRef = doc(db, COLLECTIONS.JOURNAL_ENTRIES, jeId);
  const auditRef = doc(collection(db, COLLECTIONS.FINANCE_AUDIT_LOGS));

  await runTransaction(db, async (tx) => {
    const [expSnap, jeSnap] = await Promise.all([tx.get(expRef), tx.get(jeRef)]);
    if (!expSnap.exists()) throw new AppError('Expense not found.', 'finance/not-found', 404);

    let attachedJeId: string | null = expSnap.data().journalEntryId ?? null;
    if ((params.nextStatus === 'approved' || params.nextStatus === 'paid') && !jeSnap.exists()) {
      const lines = buildExpensePostingLines({
        workspaceId: params.expense.workspaceId,
        expenseNumber: params.expense.expenseNumber,
        category: params.expense.category,
        baseAmount: params.expense.amount,
        taxAmount: params.expense.taxAmount,
        totalAmount: params.expense.totalAmount,
        settledImmediate: params.nextStatus === 'paid',
      });
      const check = validateBalancedJournalLines(lines);
      if (!check.valid) throw new AppError('Unbalanced expense posting.', 'finance/unbalanced-journal', 500);
      attachedJeId = jeId;
      tx.set(jeRef, {
        organizationId: params.expense.organizationId,
        workspaceId: params.expense.workspaceId,
        entryNumber: `JE-${params.expense.expenseNumber}`,
        entryDate: params.expense.expenseDate,
        description: `Expense ${params.expense.expenseNumber} — ${params.expense.vendorName}`,
        status: 'posted',
        sourceType: 'expense',
        sourceId: params.expense.id,
        idempotencyKey: jeId,
        reversalOfEntryId: null,
        reversedByEntryId: null,
        lines,
        totalDebit: check.totalDebit,
        totalCredit: check.totalCredit,
        createdBy: params.actorId,
        postedBy: params.actorId,
        postedAt: serverTimestamp(),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    tx.update(expRef, {
      status: params.nextStatus,
      approvedBy: params.nextStatus !== 'rejected' ? params.actorId : null,
      approvedAt: params.nextStatus !== 'rejected' ? serverTimestamp() : null,
      journalEntryId: attachedJeId,
      updatedBy: params.actorId,
      updatedAt: serverTimestamp(),
    });

    tx.set(auditRef, {
      organizationId: params.expense.organizationId,
      workspaceId: params.expense.workspaceId,
      action: `expense.${params.nextStatus}`,
      entityType: 'expense',
      entityId: params.expense.id,
      summary: `${params.expense.expenseNumber} -> ${params.nextStatus}`,
      actorId: params.actorId,
      timestamp: serverTimestamp(),
    });
  });

  return {
    ...params.expense,
    status: params.nextStatus,
    approvedBy: params.nextStatus !== 'rejected' ? params.actorId : null,
    approvedAt: params.nextStatus !== 'rejected' ? new Date() : null,
    journalEntryId: params.nextStatus === 'rejected' ? params.expense.journalEntryId : jeId,
    updatedAt: new Date(),
  };
}

export async function createErpCatalogItem(params: {
  organizationId: string;
  workspaceId: string;
  sku: string;
  name: string;
  kind: 'product' | 'service';
  hsnSacCode: string;
  unitPrice: number;
  gstRate: number;
  stockQuantity: number;
  actorId: string;
}): Promise<ErpCatalogItem> {
  const db = requireFirebaseDb();
  const ref = doc(collection(db, COLLECTIONS.ERP_CATALOG_ITEMS));
  const payload = {
    organizationId: params.organizationId,
    workspaceId: params.workspaceId,
    sku: params.sku.trim().toUpperCase().slice(0, 32) || `SKU-${Date.now().toString(36).toUpperCase()}`,
    name: params.name.trim().slice(0, 120),
    kind: params.kind,
    hsnSacCode: params.hsnSacCode.trim().slice(0, 16),
    unitPrice: roundMoney(params.unitPrice),
    gstRate: Math.min(Math.max(Number(params.gstRate || 0), 0), 50),
    stockQuantity: Math.max(0, Math.round(params.stockQuantity)),
    isActive: true,
    createdBy: params.actorId,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  await setDoc(ref, payload);
  const now = new Date();
  return { id: ref.id, ...payload, createdAt: now, updatedAt: now };
}

/**
 * End-to-end idempotent ERP Order -> Inventory decrement -> Issued Invoice -> Balanced Ledger Entry.
 */
export async function recordErpOrderCheckout(params: {
  organizationId: string;
  workspaceId: string;
  source: ErpOrder['source'];
  sourceRefId: string | null;
  customerId: string;
  customerName: string;
  customerEmail: string;
  customerStateCode: string;
  workspaceStateCode: string;
  currency: string;
  items: Array<{ catalogItemId: string; quantity: number }>;
  idempotencyKey: string;
  actorId: string;
}): Promise<{ order: ErpOrder; invoice: FinanceInvoice }> {
  const db = requireFirebaseDb();
  const safeKey = sanitizeDocIdPart(params.idempotencyKey);
  const orderId = `ord_${params.workspaceId}_${safeKey}`;
  const orderRef = doc(db, COLLECTIONS.ERP_ORDERS, orderId);
  const invId = `inv_${orderId}`;
  const invRef = doc(db, COLLECTIONS.FINANCE_INVOICES, invId);
  const jeId = `je_${invId}`;
  const jeRef = doc(db, COLLECTIONS.JOURNAL_ENTRIES, jeId);
  const auditRef = doc(collection(db, COLLECTIONS.FINANCE_AUDIT_LOGS));

  const today = new Date().toISOString().slice(0, 10);
  const due = new Date(Date.now() + 15 * 86_400_000).toISOString().slice(0, 10);
  const orderNumber = `ORD-${safeKey.slice(0, 8).toUpperCase()}`;
  const invoiceNumber = `INV-${safeKey.slice(0, 8).toUpperCase()}`;

  let resultInvoice!: FinanceInvoice;
  let resultOrder!: ErpOrder;

  await runTransaction(db, async (tx) => {
    const existingOrder = await tx.get(orderRef);
    if (existingOrder.exists()) {
      throw new AppError('Order already posted for this idempotency key.', 'erp/duplicate-order', 409);
    }

    const catalogDocs: Array<{
      ref: ReturnType<typeof doc>;
      item: ErpCatalogItem;
      qty: number;
    }> = [];

    for (const line of params.items) {
      const catRef = doc(db, COLLECTIONS.ERP_CATALOG_ITEMS, line.catalogItemId);
      const catSnap = await tx.get(catRef);
      if (!catSnap.exists()) throw new AppError('Catalog item not found.', 'erp/item-not-found', 404);
      const item = mapCatalogItem(catSnap.id, catSnap.data() as Record<string, unknown>);
      const qty = Math.max(1, Math.round(line.quantity));
      if (item.kind === 'product' && item.stockQuantity < qty) {
        throw new AppError(
          `Insufficient inventory for ${item.name} (${item.stockQuantity} left).`,
          'erp/insufficient-stock',
          409
        );
      }
      catalogDocs.push({ ref: catRef, item, qty });
    }

    const totals = calculateInvoiceTotals({
      rawItems: catalogDocs.map((c, idx) => ({
        id: `line-${idx + 1}`,
        catalogItemId: c.item.id,
        description: c.item.name,
        hsnSacCode: c.item.hsnSacCode,
        quantity: c.qty,
        unitPrice: c.item.unitPrice,
        gstRate: c.item.gstRate,
      })),
      taxMode: 'exclusive',
      workspaceStateCode: params.workspaceStateCode,
      customerStateCode: params.customerStateCode,
    });

    for (const c of catalogDocs) {
      if (c.item.kind === 'product') {
        tx.update(c.ref, {
          stockQuantity: c.item.stockQuantity - c.qty,
          updatedAt: serverTimestamp(),
        });
      }
    }

    const jeLines = buildInvoicePostingLines({
      workspaceId: params.workspaceId,
      invoiceNumber,
      taxableTotal: totals.taxableTotal,
      taxTotal: totals.taxTotal,
      totalAmount: totals.totalAmount,
    });
    const check = validateBalancedJournalLines(jeLines);
    if (!check.valid) throw new AppError('Unbalanced ERP invoice posting.', 'finance/unbalanced-journal', 500);

    tx.set(jeRef, {
      organizationId: params.organizationId,
      workspaceId: params.workspaceId,
      entryNumber: `JE-${invoiceNumber}`,
      entryDate: today,
      description: `ERP Order ${orderNumber} -> Invoice ${invoiceNumber}`,
      status: 'posted',
      sourceType: 'erp_order',
      sourceId: orderId,
      idempotencyKey: jeId,
      reversalOfEntryId: null,
      reversedByEntryId: null,
      lines: jeLines,
      totalDebit: check.totalDebit,
      totalCredit: check.totalCredit,
      createdBy: params.actorId,
      postedBy: params.actorId,
      postedAt: serverTimestamp(),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    const invPayload = {
      organizationId: params.organizationId,
      workspaceId: params.workspaceId,
      invoiceNumber,
      customerId: params.customerId || 'walkin',
      customerName: params.customerName,
      customerEmail: params.customerEmail.toLowerCase(),
      customerGstin: '',
      customerStateCode: params.customerStateCode,
      workspaceStateCode: params.workspaceStateCode,
      status: 'sent' as const,
      issueDate: today,
      dueDate: due,
      paymentTerms: 'Net 15',
      taxMode: 'exclusive' as const,
      currency: params.currency,
      lineItems: totals.lineItems,
      subtotal: totals.subtotal,
      discountTotal: totals.discountTotal,
      taxableTotal: totals.taxableTotal,
      cgstTotal: totals.cgstTotal,
      sgstTotal: totals.sgstTotal,
      igstTotal: totals.igstTotal,
      taxTotal: totals.taxTotal,
      totalAmount: totals.totalAmount,
      paidAmount: 0,
      balanceDue: totals.totalAmount,
      recurringEnabled: false,
      recurringFrequency: 'none' as const,
      nextRecurringDate: '',
      deliveryStatus: 'manual_link_shared' as const,
      portalVisible: true,
      notes: `Generated from ERP Order ${orderNumber}`,
      sourceOrderId: orderId,
      journalEntryId: jeId,
      createdBy: params.actorId,
      updatedBy: params.actorId,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    tx.set(invRef, invPayload);

    const orderItems = catalogDocs.map((c) => ({
      catalogItemId: c.item.id,
      sku: c.item.sku,
      name: c.item.name,
      quantity: c.qty,
      unitPrice: c.item.unitPrice,
      gstRate: c.item.gstRate,
    }));

    const orderPayload = {
      organizationId: params.organizationId,
      workspaceId: params.workspaceId,
      orderNumber,
      source: params.source,
      sourceRefId: params.sourceRefId,
      customerId: params.customerId || 'walkin',
      customerName: params.customerName,
      customerEmail: params.customerEmail.toLowerCase(),
      items: orderItems,
      subtotal: totals.taxableTotal,
      taxTotal: totals.taxTotal,
      totalAmount: totals.totalAmount,
      status: 'confirmed' as const,
      paymentStatus: 'unpaid' as const,
      invoiceId: invId,
      idempotencyKey: safeKey,
      createdBy: params.actorId,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    tx.set(orderRef, orderPayload);

    tx.set(auditRef, {
      organizationId: params.organizationId,
      workspaceId: params.workspaceId,
      action: 'erp.order_invoiced',
      entityType: 'erpOrder',
      entityId: orderId,
      summary: `${orderNumber} -> ${invoiceNumber} (${totals.totalAmount.toFixed(2)})`,
      actorId: params.actorId,
      timestamp: serverTimestamp(),
    });

    const now = new Date();
    resultInvoice = { id: invId, ...invPayload, createdAt: now, updatedAt: now };
    resultOrder = { id: orderId, ...orderPayload, createdAt: now, updatedAt: now };
  });

  return { order: resultOrder, invoice: resultInvoice };
}

export async function updateInvoiceStatus(params: {
  invoiceId: string;
  nextStatus: 'viewed' | 'overdue' | 'cancelled';
  actorId: string;
}): Promise<void> {
  const db = requireFirebaseDb();
  await updateDoc(doc(db, COLLECTIONS.FINANCE_INVOICES, params.invoiceId), {
    status: params.nextStatus,
    updatedBy: params.actorId,
    updatedAt: serverTimestamp(),
  });
}
