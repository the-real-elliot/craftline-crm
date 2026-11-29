import type {
  ChartOfAccount,
  ExpenseCategory,
  FinanceAccountType,
  FinanceDateFilterPreset,
  FinanceExpense,
  FinanceInvoice,
  FinancePayment,
  FinanceStatementSummary,
  InvoiceLineItem,
  JournalEntry,
  JournalLine,
  LedgerAccountBalance,
  TaxMode,
} from '../types/finance.ts';

export function roundMoney(val: number): number {
  if (!Number.isFinite(val)) return 0;
  return Math.round((val + Number.EPSILON) * 100) / 100;
}

export function formatMoney(amount: number, currency = 'INR'): string {
  const safe = roundMoney(amount);
  try {
    return new Intl.NumberFormat(currency === 'INR' ? 'en-IN' : 'en-US', {
      style: 'currency',
      currency,
      maximumFractionDigits: 2,
    }).format(safe);
  } catch {
    return `${currency} ${safe.toFixed(2)}`;
  }
}

export const DEFAULT_CHART_OF_ACCOUNTS: Array<{
  code: string;
  name: string;
  accountType: FinanceAccountType;
  category: string;
}> = [
  { code: '1000', name: 'Cash & Bank', accountType: 'asset', category: 'Current Asset' },
  { code: '1100', name: 'Accounts Receivable', accountType: 'asset', category: 'Current Asset' },
  { code: '1200', name: 'GST Input Tax Credit', accountType: 'asset', category: 'Tax Asset' },
  { code: '1300', name: 'Inventory Stock', accountType: 'asset', category: 'Current Asset' },
  { code: '2000', name: 'Accounts Payable', accountType: 'liability', category: 'Current Liability' },
  { code: '2100', name: 'GST Output Payable', accountType: 'liability', category: 'Tax Liability' },
  { code: '2200', name: 'Refunds & Customer Credits', accountType: 'liability', category: 'Current Liability' },
  { code: '3000', name: 'Owner Equity', accountType: 'equity', category: 'Equity' },
  { code: '3100', name: 'Retained Earnings', accountType: 'equity', category: 'Equity' },
  { code: '4000', name: 'Sales Revenue', accountType: 'revenue', category: 'Operating Revenue' },
  { code: '4100', name: 'Service Revenue', accountType: 'revenue', category: 'Operating Revenue' },
  { code: '5000', name: 'Cost of Goods Sold', accountType: 'expense', category: 'Direct Cost' },
  { code: '5100', name: 'Rent & Facilities', accountType: 'expense', category: 'Operating Expense' },
  { code: '5200', name: 'Salaries & Payroll', accountType: 'expense', category: 'Operating Expense' },
  { code: '5300', name: 'Marketing & Growth', accountType: 'expense', category: 'Operating Expense' },
  { code: '5400', name: 'Software & Cloud', accountType: 'expense', category: 'Operating Expense' },
  { code: '5500', name: 'Travel & Conveyance', accountType: 'expense', category: 'Operating Expense' },
  { code: '5600', name: 'Equipment & Hardware', accountType: 'expense', category: 'Operating Expense' },
  { code: '5700', name: 'Utilities & Telecom', accountType: 'expense', category: 'Operating Expense' },
  { code: '5800', name: 'Office Supplies', accountType: 'expense', category: 'Operating Expense' },
  { code: '5900', name: 'Other Expenses', accountType: 'expense', category: 'Operating Expense' },
];

export const EXPENSE_CATEGORY_TO_CODE: Record<ExpenseCategory, string> = {
  rent: '5100',
  salaries: '5200',
  marketing: '5300',
  software: '5400',
  travel: '5500',
  equipment: '5600',
  utilities: '5700',
  office_supplies: '5800',
  other: '5900',
};

const GSTIN_REGEX = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/;

export function validateGstin(rawGstin: string): { valid: boolean; normalized: string; error?: string } {
  const normalized = rawGstin.trim().toUpperCase();
  if (!normalized) return { valid: true, normalized: '' };
  if (!GSTIN_REGEX.test(normalized)) {
    return {
      valid: false,
      normalized,
      error: 'Enter a valid 15-character Indian GSTIN (e.g. 29ABCDE1234F1Z5) or leave blank.',
    };
  }
  return { valid: true, normalized };
}

export function containsSensitivePaymentCredentials(text: string): boolean {
  const digitsOnly = text.replace(/[\s-]/g, '');
  if (/\b\d{13,19}\b/.test(digitsOnly)) return true; // PAN / credit card pattern
  if (/\bcvv\b|\bcvc\b|\bpin\s*[:=]/i.test(text)) return true;
  return false;
}

export function validateBalancedJournalLines(lines: JournalLine[]): {
  valid: boolean;
  totalDebit: number;
  totalCredit: number;
  error?: string;
} {
  if (!Array.isArray(lines) || lines.length < 2 || lines.length > 30) {
    return { valid: false, totalDebit: 0, totalCredit: 0, error: 'A journal entry requires 2 to 30 lines.' };
  }
  let totalDebit = 0;
  let totalCredit = 0;
  for (const line of lines) {
    if (!line.accountId || !line.accountCode) {
      return { valid: false, totalDebit: 0, totalCredit: 0, error: 'Every journal line must specify an account.' };
    }
    const dr = roundMoney(line.debit);
    const cr = roundMoney(line.credit);
    if (dr < 0 || cr < 0) {
      return { valid: false, totalDebit: 0, totalCredit: 0, error: 'Debit and credit amounts must be non-negative.' };
    }
    if ((dr > 0 && cr > 0) || (dr === 0 && cr === 0)) {
      return { valid: false, totalDebit: 0, totalCredit: 0, error: 'Each line must have either a debit or a credit amount.' };
    }
    totalDebit = roundMoney(totalDebit + dr);
    totalCredit = roundMoney(totalCredit + cr);
  }
  if (totalDebit <= 0) {
    return { valid: false, totalDebit, totalCredit, error: 'Journal entry total must be greater than zero.' };
  }
  if (Math.abs(totalDebit - totalCredit) >= 0.01) {
    return {
      valid: false,
      totalDebit,
      totalCredit,
      error: `Journal entry is unbalanced (Debit ${totalDebit.toFixed(2)} != Credit ${totalCredit.toFixed(2)}).`,
    };
  }
  return { valid: true, totalDebit, totalCredit };
}

export function buildReversalJournalLines(lines: JournalLine[]): JournalLine[] {
  return lines.map((line) => ({
    ...line,
    debit: roundMoney(line.credit),
    credit: roundMoney(line.debit),
    memo: line.memo ? `Reversal: ${line.memo}`.slice(0, 140) : 'Reversal entry',
  }));
}

export function calculateInvoiceLineItem(input: {
  id: string;
  catalogItemId?: string | null;
  description: string;
  hsnSacCode?: string;
  quantity: number;
  unitPrice: number;
  discountPercent?: number;
  gstRate?: number;
  taxMode: TaxMode;
  workspaceStateCode: string;
  customerStateCode: string;
}): InvoiceLineItem {
  const qty = Math.max(0, roundMoney(input.quantity));
  const price = Math.max(0, roundMoney(input.unitPrice));
  const discountPct = Math.min(Math.max(input.discountPercent ?? 0, 0), 100);
  const gstRate = Math.min(Math.max(input.gstRate ?? 0, 0), 50);

  const gross = roundMoney(qty * price);
  const discountedGross = roundMoney(gross * (1 - discountPct / 100));

  let taxableAmount = discountedGross;
  let taxAmount = 0;

  if (input.taxMode === 'inclusive' && gstRate > 0) {
    taxableAmount = roundMoney(discountedGross / (1 + gstRate / 100));
    taxAmount = roundMoney(discountedGross - taxableAmount);
  } else {
    taxableAmount = discountedGross;
    taxAmount = roundMoney((taxableAmount * gstRate) / 100);
  }

  const wsState = input.workspaceStateCode.trim().toUpperCase();
  const custState = input.customerStateCode.trim().toUpperCase();
  const isInterState = Boolean(wsState && custState && wsState !== custState);

  const cgst = isInterState ? 0 : roundMoney(taxAmount / 2);
  const sgst = isInterState ? 0 : roundMoney(taxAmount - cgst);
  const igst = isInterState ? taxAmount : 0;
  const lineTotal = roundMoney(taxableAmount + cgst + sgst + igst);

  return {
    id: input.id,
    catalogItemId: input.catalogItemId ?? null,
    description: input.description.trim().slice(0, 200),
    hsnSacCode: (input.hsnSacCode ?? '').trim().slice(0, 16),
    quantity: qty,
    unitPrice: price,
    discountPercent: discountPct,
    gstRate,
    taxableAmount,
    cgst,
    sgst,
    igst,
    lineTotal,
  };
}

export function calculateInvoiceTotals(params: {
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
  taxMode: TaxMode;
  workspaceStateCode: string;
  customerStateCode: string;
}) {
  const lineItems = params.rawItems.map((item) =>
    calculateInvoiceLineItem({
      ...item,
      taxMode: params.taxMode,
      workspaceStateCode: params.workspaceStateCode,
      customerStateCode: params.customerStateCode,
    })
  );

  let subtotal = 0;
  let discountTotal = 0;
  let taxableTotal = 0;
  let cgstTotal = 0;
  let sgstTotal = 0;
  let igstTotal = 0;
  let totalAmount = 0;

  for (const line of lineItems) {
    const rawGross = roundMoney(line.quantity * line.unitPrice);
    const netBeforeTaxOrDisc = roundMoney(rawGross * (1 - line.discountPercent / 100));
    subtotal = roundMoney(subtotal + rawGross);
    discountTotal = roundMoney(discountTotal + roundMoney(rawGross - netBeforeTaxOrDisc));
    taxableTotal = roundMoney(taxableTotal + line.taxableAmount);
    cgstTotal = roundMoney(cgstTotal + line.cgst);
    sgstTotal = roundMoney(sgstTotal + line.sgst);
    igstTotal = roundMoney(igstTotal + line.igst);
    totalAmount = roundMoney(totalAmount + line.lineTotal);
  }

  const taxTotal = roundMoney(cgstTotal + sgstTotal + igstTotal);
  return {
    lineItems,
    subtotal,
    discountTotal,
    taxableTotal,
    cgstTotal,
    sgstTotal,
    igstTotal,
    taxTotal,
    totalAmount,
  };
}

export function accountIdFor(workspaceId: string, code: string): string {
  return `${workspaceId}_${code}`;
}

export function buildInvoicePostingLines(params: {
  workspaceId: string;
  invoiceNumber: string;
  taxableTotal: number;
  taxTotal: number;
  totalAmount: number;
}): JournalLine[] {
  const lines: JournalLine[] = [
    {
      accountId: accountIdFor(params.workspaceId, '1100'),
      accountCode: '1100',
      accountName: 'Accounts Receivable',
      accountType: 'asset',
      debit: roundMoney(params.totalAmount),
      credit: 0,
      memo: `Invoice ${params.invoiceNumber}`,
    },
    {
      accountId: accountIdFor(params.workspaceId, '4000'),
      accountCode: '4000',
      accountName: 'Sales Revenue',
      accountType: 'revenue',
      debit: 0,
      credit: roundMoney(params.taxableTotal),
      memo: `Revenue for ${params.invoiceNumber}`,
    },
  ];
  if (roundMoney(params.taxTotal) > 0) {
    lines.push({
      accountId: accountIdFor(params.workspaceId, '2100'),
      accountCode: '2100',
      accountName: 'GST Output Payable',
      accountType: 'liability',
      debit: 0,
      credit: roundMoney(params.taxTotal),
      memo: `GST Output for ${params.invoiceNumber}`,
    });
  }
  return lines;
}

export function buildPaymentPostingLines(params: {
  workspaceId: string;
  direction: 'inbound' | 'outbound' | 'refund';
  entityType: 'customer' | 'vendor';
  paymentNumber: string;
  amount: number;
}): JournalLine[] {
  const amt = roundMoney(params.amount);
  if (params.direction === 'refund') {
    return [
      {
        accountId: accountIdFor(params.workspaceId, '2200'),
        accountCode: '2200',
        accountName: 'Refunds & Customer Credits',
        accountType: 'liability',
        debit: amt,
        credit: 0,
        memo: `Refund ${params.paymentNumber}`,
      },
      {
        accountId: accountIdFor(params.workspaceId, '1000'),
        accountCode: '1000',
        accountName: 'Cash & Bank',
        accountType: 'asset',
        debit: 0,
        credit: amt,
        memo: `Refund payout ${params.paymentNumber}`,
      },
    ];
  }
  if (params.direction === 'outbound' || params.entityType === 'vendor') {
    return [
      {
        accountId: accountIdFor(params.workspaceId, '2000'),
        accountCode: '2000',
        accountName: 'Accounts Payable',
        accountType: 'liability',
        debit: amt,
        credit: 0,
        memo: `Vendor payment ${params.paymentNumber}`,
      },
      {
        accountId: accountIdFor(params.workspaceId, '1000'),
        accountCode: '1000',
        accountName: 'Cash & Bank',
        accountType: 'asset',
        debit: 0,
        credit: amt,
        memo: `Vendor settlement ${params.paymentNumber}`,
      },
    ];
  }
  return [
    {
      accountId: accountIdFor(params.workspaceId, '1000'),
      accountCode: '1000',
      accountName: 'Cash & Bank',
      accountType: 'asset',
      debit: amt,
      credit: 0,
      memo: `Payment received ${params.paymentNumber}`,
    },
    {
      accountId: accountIdFor(params.workspaceId, '1100'),
      accountCode: '1100',
      accountName: 'Accounts Receivable',
      accountType: 'asset',
      debit: 0,
      credit: amt,
      memo: `Receivable settlement ${params.paymentNumber}`,
    },
  ];
}

export function buildExpensePostingLines(params: {
  workspaceId: string;
  expenseNumber: string;
  category: ExpenseCategory;
  baseAmount: number;
  taxAmount: number;
  totalAmount: number;
  settledImmediate: boolean;
}): JournalLine[] {
  const code = EXPENSE_CATEGORY_TO_CODE[params.category] ?? '5900';
  const def = DEFAULT_CHART_OF_ACCOUNTS.find((a) => a.code === code) ?? {
    code: '5900',
    name: 'Other Expenses',
    accountType: 'expense' as const,
  };
  const lines: JournalLine[] = [
    {
      accountId: accountIdFor(params.workspaceId, def.code),
      accountCode: def.code,
      accountName: def.name,
      accountType: 'expense',
      debit: roundMoney(params.baseAmount),
      credit: 0,
      memo: `Expense ${params.expenseNumber}`,
    },
  ];
  if (roundMoney(params.taxAmount) > 0) {
    lines.push({
      accountId: accountIdFor(params.workspaceId, '1200'),
      accountCode: '1200',
      accountName: 'GST Input Tax Credit',
      accountType: 'asset',
      debit: roundMoney(params.taxAmount),
      credit: 0,
      memo: `GST ITC for ${params.expenseNumber}`,
    });
  }
  lines.push({
    accountId: accountIdFor(params.workspaceId, params.settledImmediate ? '1000' : '2000'),
    accountCode: params.settledImmediate ? '1000' : '2000',
    accountName: params.settledImmediate ? 'Cash & Bank' : 'Accounts Payable',
    accountType: params.settledImmediate ? 'asset' : 'liability',
    debit: 0,
    credit: roundMoney(params.totalAmount),
    memo: params.settledImmediate
      ? `Paid ${params.expenseNumber}`
      : `Payable accrued for ${params.expenseNumber}`,
  });
  return lines;
}

export function buildCreditNotePostingLines(params: {
  workspaceId: string;
  creditNoteNumber: string;
  subtotal: number;
  taxTotal: number;
  totalAmount: number;
}): JournalLine[] {
  const lines: JournalLine[] = [
    {
      accountId: accountIdFor(params.workspaceId, '4000'),
      accountCode: '4000',
      accountName: 'Sales Revenue',
      accountType: 'revenue',
      debit: roundMoney(params.subtotal),
      credit: 0,
      memo: `Credit Note ${params.creditNoteNumber}`,
    },
  ];
  if (roundMoney(params.taxTotal) > 0) {
    lines.push({
      accountId: accountIdFor(params.workspaceId, '2100'),
      accountCode: '2100',
      accountName: 'GST Output Payable',
      accountType: 'liability',
      debit: roundMoney(params.taxTotal),
      credit: 0,
      memo: `GST reversal ${params.creditNoteNumber}`,
    });
  }
  lines.push({
    accountId: accountIdFor(params.workspaceId, '1100'),
    accountCode: '1100',
    accountName: 'Accounts Receivable',
    accountType: 'asset',
    debit: 0,
    credit: roundMoney(params.totalAmount),
    memo: `Credit applied ${params.creditNoteNumber}`,
  });
  return lines;
}

export function getFinanceDateRange(
  preset: FinanceDateFilterPreset,
  customStart?: string,
  customEnd?: string,
  now = new Date()
): { startDate: string; endDate: string } {
  const y = now.getUTCFullYear();
  const m = now.getUTCMonth();
  const d = now.getUTCDate();
  const fmt = (dt: Date) => dt.toISOString().slice(0, 10);
  const today = new Date(Date.UTC(y, m, d));

  if (preset === 'today') {
    const s = fmt(today);
    return { startDate: s, endDate: s };
  }
  if (preset === 'this_week') {
    const dow = today.getUTCDay();
    const start = new Date(today);
    start.setUTCDate(today.getUTCDate() - dow);
    return { startDate: fmt(start), endDate: fmt(today) };
  }
  if (preset === 'this_month') {
    return { startDate: fmt(new Date(Date.UTC(y, m, 1))), endDate: fmt(today) };
  }
  if (preset === 'prev_month') {
    const firstPrev = new Date(Date.UTC(y, m - 1, 1));
    const lastPrev = new Date(Date.UTC(y, m, 0));
    return { startDate: fmt(firstPrev), endDate: fmt(lastPrev) };
  }
  if (preset === 'this_quarter') {
    const qStartMonth = Math.floor(m / 3) * 3;
    return { startDate: fmt(new Date(Date.UTC(y, qStartMonth, 1))), endDate: fmt(today) };
  }
  if (preset === 'this_year') {
    return { startDate: fmt(new Date(Date.UTC(y, 0, 1))), endDate: fmt(today) };
  }
  if (customStart && customEnd) {
    return customStart <= customEnd
      ? { startDate: customStart, endDate: customEnd }
      : { startDate: customEnd, endDate: customStart };
  }
  return { startDate: fmt(new Date(Date.UTC(y, 0, 1))), endDate: fmt(today) };
}

/**
 * Reconciles P&L, Balance Sheet, Cash Flow, Trial Balance & GST tax directly from real posted ledger entries
 * + invoices/expenses/payments (zero fabricated numbers).
 */
export function computeFinanceStatements(params: {
  accounts: ChartOfAccount[];
  journalEntries: JournalEntry[];
  invoices: FinanceInvoice[];
  expenses: FinanceExpense[];
  payments: FinancePayment[];
  startDate: string;
  endDate: string;
  todayStr?: string;
}): FinanceStatementSummary {
  const todayStr = params.todayStr ?? new Date().toISOString().slice(0, 10);

  const ledgerByCode = new Map<string, LedgerAccountBalance>();
  for (const acc of params.accounts) {
    ledgerByCode.set(acc.code, {
      accountId: acc.id,
      code: acc.code,
      name: acc.name,
      accountType: acc.accountType,
      category: acc.category,
      openingBalance: roundMoney(acc.openingBalance),
      debitTotal: 0,
      creditTotal: 0,
      closingBalance: roundMoney(acc.openingBalance),
    });
  }

  // Only posted entries affect balances & reports (draft and reversed keep original audit trail without double counting)
  const postedInRange = params.journalEntries.filter(
    (je) =>
      (je.status === 'posted' || je.status === 'reversed') &&
      je.entryDate >= params.startDate &&
      je.entryDate <= params.endDate
  );

  // For balance sheet / cumulative trial balance, post all posted entries up to endDate
  const postedUpToEnd = params.journalEntries.filter(
    (je) => (je.status === 'posted' || je.status === 'reversed') && je.entryDate <= params.endDate
  );

  for (const je of postedUpToEnd) {
    for (const line of je.lines) {
      const existing = ledgerByCode.get(line.accountCode) ?? {
        accountId: line.accountId,
        code: line.accountCode,
        name: line.accountName,
        accountType: line.accountType,
        category: 'General',
        openingBalance: 0,
        debitTotal: 0,
        creditTotal: 0,
        closingBalance: 0,
      };
      existing.debitTotal = roundMoney(existing.debitTotal + roundMoney(line.debit));
      existing.creditTotal = roundMoney(existing.creditTotal + roundMoney(line.credit));
      const isDebitNormal =
        existing.accountType === 'asset' || existing.accountType === 'expense';
      existing.closingBalance = roundMoney(
        existing.openingBalance +
          (isDebitNormal
            ? existing.debitTotal - existing.creditTotal
            : existing.creditTotal - existing.debitTotal)
      );
      ledgerByCode.set(line.accountCode, existing);
    }
  }

  let periodRevenue = 0;
  let periodExpenses = 0;
  let gstOutputTax = 0;
  let gstInputCredit = 0;
  const monthMap = new Map<
    string,
    { revenue: number; expenses: number; cashIn: number; cashOut: number }
  >();

  for (const je of postedInRange) {
    const mKey = je.entryDate.slice(0, 7);
    const mEntry = monthMap.get(mKey) ?? { revenue: 0, expenses: 0, cashIn: 0, cashOut: 0 };
    for (const line of je.lines) {
      if (line.accountType === 'revenue') {
        const net = roundMoney(line.credit - line.debit);
        periodRevenue = roundMoney(periodRevenue + net);
        mEntry.revenue = roundMoney(mEntry.revenue + net);
      } else if (line.accountType === 'expense') {
        const net = roundMoney(line.debit - line.credit);
        periodExpenses = roundMoney(periodExpenses + net);
        mEntry.expenses = roundMoney(mEntry.expenses + net);
      }
      if (line.accountCode === '2100') {
        gstOutputTax = roundMoney(gstOutputTax + roundMoney(line.credit - line.debit));
      }
      if (line.accountCode === '1200') {
        gstInputCredit = roundMoney(gstInputCredit + roundMoney(line.debit - line.credit));
      }
      if (line.accountCode === '1000') {
        mEntry.cashIn = roundMoney(mEntry.cashIn + roundMoney(line.debit));
        mEntry.cashOut = roundMoney(mEntry.cashOut + roundMoney(line.credit));
      }
    }
    monthMap.set(mKey, mEntry);
  }

  const trialBalanceRows = Array.from(ledgerByCode.values()).sort((a, b) =>
    a.code.localeCompare(b.code)
  );
  let totalAssets = 0;
  let totalLiabilities = 0;
  let totalEquity = 0;
  let cashAndBankBalance = 0;
  let tbDebit = 0;
  let tbCredit = 0;

  for (const row of trialBalanceRows) {
    const isDebitNormal = row.accountType === 'asset' || row.accountType === 'expense';
    const netDr = roundMoney(
      row.debitTotal + (isDebitNormal ? Math.max(0, row.openingBalance) : 0)
    );
    const netCr = roundMoney(
      row.creditTotal + (!isDebitNormal ? Math.max(0, row.openingBalance) : 0)
    );
    tbDebit = roundMoney(tbDebit + netDr);
    tbCredit = roundMoney(tbCredit + netCr);

    if (row.accountType === 'asset') totalAssets = roundMoney(totalAssets + row.closingBalance);
    if (row.accountType === 'liability')
      totalLiabilities = roundMoney(totalLiabilities + row.closingBalance);
    if (row.accountType === 'equity') totalEquity = roundMoney(totalEquity + row.closingBalance);
    if (row.code === '1000') cashAndBankBalance = row.closingBalance;
  }

  const openInvoices = params.invoices.filter((inv) => inv.status !== 'cancelled');
  const outstandingReceivables = roundMoney(
    openInvoices.reduce((s, inv) => s + Math.max(0, roundMoney(inv.balanceDue)), 0)
  );
  const overdueInvoices = openInvoices.filter(
    (inv) => inv.balanceDue > 0 && (inv.status === 'overdue' || inv.dueDate < todayStr)
  );
  const overdueInvoiceTotal = roundMoney(
    overdueInvoices.reduce((s, inv) => s + roundMoney(inv.balanceDue), 0)
  );

  const unpaidExpenses = params.expenses.filter((exp) => exp.status === 'approved');
  const outstandingPayables = roundMoney(
    unpaidExpenses.reduce((s, exp) => s + roundMoney(exp.totalAmount), 0)
  );

  // Breakdown charts
  const expByCatMap = new Map<string, number>();
  for (const exp of params.expenses.filter(
    (e) =>
      (e.status === 'approved' || e.status === 'paid') &&
      e.expenseDate >= params.startDate &&
      e.expenseDate <= params.endDate
  )) {
    expByCatMap.set(
      exp.category,
      roundMoney((expByCatMap.get(exp.category) ?? 0) + exp.totalAmount)
    );
  }
  const expTotalForPct = Array.from(expByCatMap.values()).reduce((s, v) => s + v, 0);
  const expenseByCategory = Array.from(expByCatMap.entries())
    .sort((a, b) => b[1] - a[1])
    .map(([category, amount]) => ({
      category,
      amount,
      percent: expTotalForPct > 0 ? Math.round((amount / expTotalForPct) * 1000) / 10 : 0,
    }));

  const revByCustMap = new Map<string, number>();
  for (const inv of openInvoices.filter(
    (i) => i.status !== 'draft' && i.issueDate >= params.startDate && i.issueDate <= params.endDate
  )) {
    const label = inv.customerName || 'Customer';
    revByCustMap.set(label, roundMoney((revByCustMap.get(label) ?? 0) + inv.totalAmount));
  }
  const revTotalForPct = Array.from(revByCustMap.values()).reduce((s, v) => s + v, 0);
  const revenueByCustomer = Array.from(revByCustMap.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 8)
    .map(([customerName, amount]) => ({
      customerName,
      amount,
      percent: revTotalForPct > 0 ? Math.round((amount / revTotalForPct) * 1000) / 10 : 0,
    }));

  const monthlySeries = Array.from(monthMap.entries())
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([month, val]) => ({
      month,
      revenue: val.revenue,
      expenses: val.expenses,
      netProfit: roundMoney(val.revenue - val.expenses),
      cashIn: val.cashIn,
      cashOut: val.cashOut,
    }));

  return {
    totalRevenue: periodRevenue,
    totalExpenses: periodExpenses,
    netProfit: roundMoney(periodRevenue - periodExpenses),
    totalAssets,
    totalLiabilities,
    totalEquity,
    cashAndBankBalance,
    outstandingReceivables,
    outstandingPayables,
    overdueInvoiceTotal,
    overdueInvoiceCount: overdueInvoices.length,
    gstOutputTax,
    gstInputCredit,
    netGstPayable: roundMoney(gstOutputTax - gstInputCredit),
    monthlySeries,
    expenseByCategory,
    revenueByCustomer,
    trialBalanceRows,
    trialBalanceTotalDebit: tbDebit,
    trialBalanceTotalCredit: tbCredit,
    isTrialBalanced: Math.abs(tbDebit - tbCredit) < 0.01,
  };
}

function escapeCsvCell(val: unknown): string {
  const s = String(val ?? '');
  const neutralized = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  return `"${neutralized.replace(/"/g, '""')}"`;
}

export function buildFinanceCsvExport(headers: string[], rows: unknown[][]): string {
  return [
    headers.map(escapeCsvCell).join(','),
    ...rows.map((r) => r.map(escapeCsvCell).join(',')),
  ].join('\n');
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Generates clean printable / browser Save-as-PDF HTML for invoices without external paid PDF APIs.
 */
export function buildInvoicePrintHtml(
  invoice: Pick<
    FinanceInvoice,
    | 'invoiceNumber'
    | 'issueDate'
    | 'dueDate'
    | 'status'
    | 'currency'
    | 'lineItems'
    | 'subtotal'
    | 'taxableTotal'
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
  >,
  companyName: string,
  companyGstin: string,
  paymentInstructions: string
): string {
  const rowsHtml = invoice.lineItems
    .map(
      (line) => `
      <tr>
        <td>${escapeHtml(line.description)}</td>
        <td>${escapeHtml(line.hsnSacCode || '—')}</td>
        <td style="text-align:right">${line.quantity}</td>
        <td style="text-align:right">${escapeHtml(formatMoney(line.unitPrice, invoice.currency))}</td>
        <td style="text-align:right">${line.gstRate}%</td>
        <td style="text-align:right">${escapeHtml(formatMoney(line.lineTotal, invoice.currency))}</td>
      </tr>`
    )
    .join('');

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<title>Invoice ${escapeHtml(invoice.invoiceNumber)}</title>
<style>
  body { font-family: system-ui, -apple-system, sans-serif; color: #0f172a; margin: 36px; line-height: 1.5; }
  .head { display: flex; justify-content: space-between; border-bottom: 2px solid #e2e8f0; padding-bottom: 16px; margin-bottom: 24px; }
  h1 { margin: 0; font-size: 22px; }
  .meta { font-size: 13px; color: #475569; }
  table { width: 100%; border-collapse: collapse; margin-top: 20px; font-size: 13px; }
  th, td { border-bottom: 1px solid #e2e8f0; padding: 10px 8px; text-align: left; }
  th { background: #f8fafc; font-weight: 600; }
  .totals { margin-top: 20px; margin-left: auto; width: 300px; font-size: 13px; }
  .totals div { display: flex; justify-content: space-between; padding: 4px 0; }
  .totals .grand { font-size: 16px; font-weight: 700; border-top: 2px solid #0f172a; margin-top: 6px; padding-top: 8px; }
</style>
</head>
<body>
  <div class="head">
    <div>
      <h1>${escapeHtml(companyName)}</h1>
      <div class="meta">GSTIN: ${escapeHtml(companyGstin || 'Unregistered')}</div>
    </div>
    <div style="text-align:right">
      <div style="font-size:18px;font-weight:700">TAX INVOICE #${escapeHtml(invoice.invoiceNumber)}</div>
      <div class="meta">Issue: ${escapeHtml(invoice.issueDate)} • Due: ${escapeHtml(invoice.dueDate)}</div>
      <div class="meta">Status: ${escapeHtml(invoice.status.toUpperCase())}</div>
    </div>
  </div>
  <div class="meta">
    <strong>Billed To:</strong> ${escapeHtml(invoice.customerName)} (${escapeHtml(invoice.customerEmail || 'No email')})
    ${invoice.customerGstin ? `<br/>Customer GSTIN: ${escapeHtml(invoice.customerGstin)}` : ''}
  </div>
  <table>
    <thead>
      <tr>
        <th>Description</th><th>HSN/SAC</th><th style="text-align:right">Qty</th><th style="text-align:right">Unit Price</th><th style="text-align:right">GST %</th><th style="text-align:right">Total</th>
      </tr>
    </thead>
    <tbody>${rowsHtml}</tbody>
  </table>
  <div class="totals">
    <div><span>Subtotal</span><span>${escapeHtml(formatMoney(invoice.subtotal, invoice.currency))}</span></div>
    <div><span>Taxable Value</span><span>${escapeHtml(formatMoney(invoice.taxableTotal, invoice.currency))}</span></div>
    ${invoice.cgstTotal > 0 ? `<div><span>CGST</span><span>${escapeHtml(formatMoney(invoice.cgstTotal, invoice.currency))}</span></div>` : ''}
    ${invoice.sgstTotal > 0 ? `<div><span>SGST</span><span>${escapeHtml(formatMoney(invoice.sgstTotal, invoice.currency))}</span></div>` : ''}
    ${invoice.igstTotal > 0 ? `<div><span>IGST</span><span>${escapeHtml(formatMoney(invoice.igstTotal, invoice.currency))}</span></div>` : ''}
    <div class="grand"><span>Total</span><span>${escapeHtml(formatMoney(invoice.totalAmount, invoice.currency))}</span></div>
    <div><span>Paid</span><span>${escapeHtml(formatMoney(invoice.paidAmount, invoice.currency))}</span></div>
    <div><span>Balance Due</span><span>${escapeHtml(formatMoney(invoice.balanceDue, invoice.currency))}</span></div>
  </div>
  ${invoice.notes || paymentInstructions ? `<p class="meta" style="margin-top:28px"><strong>Notes & Payment Terms:</strong><br/>${escapeHtml(invoice.notes || paymentInstructions)}</p>` : ''}
</body>
</html>`;
}
