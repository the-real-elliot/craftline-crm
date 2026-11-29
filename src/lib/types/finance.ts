export type FinanceAccountType = 'asset' | 'liability' | 'equity' | 'revenue' | 'expense';

export type FinanceDateFilterPreset =
  | 'today'
  | 'this_week'
  | 'this_month'
  | 'prev_month'
  | 'this_quarter'
  | 'this_year'
  | 'custom';

export type InvoiceStatus =
  | 'draft'
  | 'sent'
  | 'viewed'
  | 'partially_paid'
  | 'paid'
  | 'overdue'
  | 'cancelled';

export type ExpenseCategory =
  | 'rent'
  | 'salaries'
  | 'marketing'
  | 'software'
  | 'travel'
  | 'equipment'
  | 'utilities'
  | 'office_supplies'
  | 'other';

export type ExpenseStatus = 'pending_approval' | 'approved' | 'rejected' | 'paid';

export type PaymentMethod = 'cash' | 'bank_transfer' | 'upi' | 'card' | 'other';

export type PaymentDirection = 'inbound' | 'outbound' | 'refund';

export type TaxMode = 'exclusive' | 'inclusive';

export interface FinanceSettings {
  id: string; // workspaceId
  organizationId: string;
  workspaceId: string;
  currency: string;
  countryCode: string; // e.g. IN, US, GB
  stateCode: string; // e.g. KA, MH for intra vs inter-state IGST
  gstin: string;
  defaultTaxMode: TaxMode;
  defaultGstRate: number;
  invoicePrefix: string;
  fiscalYearStartMonth: number;
  brandTagline: string;
  paymentInstructions: string;
  updatedBy: string;
  updatedAt: Date;
}

export interface ChartOfAccount {
  id: string; // `${workspaceId}_${code}`
  organizationId: string;
  workspaceId: string;
  code: string;
  name: string;
  accountType: FinanceAccountType;
  category: string;
  openingBalance: number;
  isSystem: boolean;
  isActive: boolean;
  createdBy: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface JournalLine {
  accountId: string;
  accountCode: string;
  accountName: string;
  accountType: FinanceAccountType;
  debit: number;
  credit: number;
  memo: string;
}

export type JournalEntryStatus = 'draft' | 'posted' | 'reversed';

export type JournalSourceType =
  | 'manual'
  | 'invoice'
  | 'payment'
  | 'expense'
  | 'credit_note'
  | 'erp_order'
  | 'reversal';

export interface JournalEntry {
  id: string;
  organizationId: string;
  workspaceId: string;
  entryNumber: string;
  entryDate: string; // YYYY-MM-DD
  description: string;
  status: JournalEntryStatus;
  sourceType: JournalSourceType;
  sourceId: string;
  idempotencyKey: string;
  reversalOfEntryId: string | null;
  reversedByEntryId: string | null;
  lines: JournalLine[];
  totalDebit: number;
  totalCredit: number;
  createdBy: string;
  postedBy: string | null;
  postedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface InvoiceLineItem {
  id: string;
  catalogItemId?: string | null;
  description: string;
  hsnSacCode: string;
  quantity: number;
  unitPrice: number;
  discountPercent: number;
  gstRate: number;
  taxableAmount: number;
  cgst: number;
  sgst: number;
  igst: number;
  lineTotal: number;
}

export interface FinanceInvoice {
  id: string;
  organizationId: string;
  workspaceId: string;
  invoiceNumber: string;
  customerId: string; // Link to crmContacts/crmAccounts/portalUsers linkedEntityId
  customerName: string;
  customerEmail: string;
  customerGstin: string;
  customerStateCode: string;
  workspaceStateCode: string;
  status: InvoiceStatus;
  issueDate: string; // YYYY-MM-DD
  dueDate: string; // YYYY-MM-DD
  paymentTerms: string;
  taxMode: TaxMode;
  currency: string;
  lineItems: InvoiceLineItem[];
  subtotal: number;
  discountTotal: number;
  taxableTotal: number;
  cgstTotal: number;
  sgstTotal: number;
  igstTotal: number;
  taxTotal: number;
  totalAmount: number;
  paidAmount: number;
  balanceDue: number;
  recurringEnabled: boolean;
  recurringFrequency: 'none' | 'weekly' | 'monthly' | 'quarterly';
  nextRecurringDate: string;
  deliveryStatus: 'not_sent' | 'manual_link_shared' | 'worker_sent';
  portalVisible: boolean;
  notes: string;
  sourceOrderId: string | null;
  journalEntryId: string | null;
  createdBy: string;
  updatedBy: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface FinanceCreditNote {
  id: string;
  organizationId: string;
  workspaceId: string;
  creditNoteNumber: string;
  invoiceId: string;
  invoiceNumber: string;
  customerId: string;
  customerName: string;
  reason: string;
  issueDate: string;
  subtotal: number;
  taxTotal: number;
  totalAmount: number;
  status: 'draft' | 'issued' | 'applied';
  journalEntryId: string | null;
  createdBy: string;
  createdAt: Date;
}

export interface FinanceExpense {
  id: string;
  organizationId: string;
  workspaceId: string;
  expenseNumber: string;
  category: ExpenseCategory;
  description: string;
  vendorId: string;
  vendorName: string;
  amount: number;
  gstRate: number;
  taxAmount: number;
  totalAmount: number;
  expenseDate: string; // YYYY-MM-DD
  paymentMethod: PaymentMethod;
  hsnSacCode: string;
  receiptName: string;
  receiptDataOrUrl: string; // <= 480 KB compressed receipt data URL or https URL (Spark-safe)
  notes: string;
  status: ExpenseStatus;
  approvedBy: string | null;
  approvedAt: Date | null;
  journalEntryId: string | null;
  createdBy: string;
  updatedBy: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface FinancePayment {
  id: string;
  organizationId: string;
  workspaceId: string;
  paymentNumber: string;
  direction: PaymentDirection;
  entityType: 'customer' | 'vendor';
  entityId: string;
  entityName: string;
  invoiceId: string | null;
  expenseId: string | null;
  poId: string | null;
  amount: number;
  paymentDate: string; // YYYY-MM-DD
  paymentMethod: PaymentMethod;
  referenceNumber: string; // UTR / Transaction ID (NEVER card number or CVV)
  status: 'recorded' | 'verified' | 'refunded';
  verificationSource: 'manual_finance_record' | 'external_gateway_verified';
  idempotencyKey: string;
  notes: string;
  journalEntryId: string | null;
  createdBy: string;
  createdAt: Date;
}

export interface FinanceAuditLog {
  id: string;
  organizationId: string;
  workspaceId: string;
  action: string;
  entityType: string;
  entityId: string;
  summary: string;
  actorId: string;
  timestamp: Date;
}

export interface ErpCatalogItem {
  id: string;
  organizationId: string;
  workspaceId: string;
  sku: string;
  name: string;
  kind: 'product' | 'service';
  hsnSacCode: string;
  unitPrice: number;
  gstRate: number;
  stockQuantity: number;
  isActive: boolean;
  createdBy: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface ErpOrder {
  id: string;
  organizationId: string;
  workspaceId: string;
  orderNumber: string;
  source: 'crm_deal' | 'webstudio_checkout' | 'manual_erp';
  sourceRefId: string | null;
  customerId: string;
  customerName: string;
  customerEmail: string;
  items: Array<{
    catalogItemId: string;
    sku: string;
    name: string;
    quantity: number;
    unitPrice: number;
    gstRate: number;
  }>;
  subtotal: number;
  taxTotal: number;
  totalAmount: number;
  status: 'pending' | 'confirmed' | 'fulfilled' | 'cancelled';
  paymentStatus: 'unpaid' | 'partially_paid' | 'paid';
  invoiceId: string | null;
  idempotencyKey: string;
  createdBy: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface LedgerAccountBalance {
  accountId: string;
  code: string;
  name: string;
  accountType: FinanceAccountType;
  category: string;
  openingBalance: number;
  debitTotal: number;
  creditTotal: number;
  closingBalance: number; // Signed natural balance (+ for normal side)
}

export interface FinanceStatementSummary {
  totalRevenue: number;
  totalExpenses: number;
  netProfit: number;
  totalAssets: number;
  totalLiabilities: number;
  totalEquity: number;
  cashAndBankBalance: number;
  outstandingReceivables: number;
  outstandingPayables: number;
  overdueInvoiceTotal: number;
  overdueInvoiceCount: number;
  gstOutputTax: number;
  gstInputCredit: number;
  netGstPayable: number;
  monthlySeries: Array<{
    month: string;
    revenue: number;
    expenses: number;
    netProfit: number;
    cashIn: number;
    cashOut: number;
  }>;
  expenseByCategory: Array<{ category: string; amount: number; percent: number }>;
  revenueByCustomer: Array<{ customerName: string; amount: number; percent: number }>;
  trialBalanceRows: LedgerAccountBalance[];
  trialBalanceTotalDebit: number;
  trialBalanceTotalCredit: number;
  isTrialBalanced: boolean;
}
