'use client';

import { useState } from 'react';
import { Download, FileCheck2, Printer, ShieldAlert } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { useToast } from '@/components/feedback/toast';
import {
  buildFinanceCsvExport,
  formatMoney,
  roundMoney,
} from '@/lib/finance/accounting-core';
import { saveFinanceSettings } from '@/lib/services/finance-service';
import type {
  FinanceExpense,
  FinanceInvoice,
  FinancePayment,
  FinanceSettings,
  FinanceStatementSummary,
  JournalEntry,
  TaxMode,
} from '@/lib/types/finance';
import { GST_RATE_OPTIONS } from './FinanceShared';

type ReportKind =
  | 'pnl'
  | 'balance_sheet'
  | 'cash_flow'
  | 'trial_balance'
  | 'general_ledger'
  | 'ar_aging'
  | 'ap_aging'
  | 'gst_tax_summary';

const REPORT_OPTIONS: Array<{ value: ReportKind; label: string }> = [
  { value: 'pnl', label: 'Profit & Loss (P&L)' },
  { value: 'balance_sheet', label: 'Balance Sheet' },
  { value: 'cash_flow', label: 'Cash Flow Statement' },
  { value: 'trial_balance', label: 'Trial Balance' },
  { value: 'general_ledger', label: 'General Ledger Summary' },
  { value: 'ar_aging', label: 'Accounts Receivable Summary' },
  { value: 'ap_aging', label: 'Accounts Payable Summary' },
  { value: 'gst_tax_summary', label: 'GST & Tax Summary' },
];

export function FinanceReportsTab({
  organizationId,
  workspaceId,
  actorId,
  canManage,
  settings,
  summary,
  invoices,
  expenses,
  payments,
  journals,
  startDate,
  endDate,
  onSavedSettings,
}: {
  organizationId: string;
  workspaceId: string;
  actorId: string;
  canManage: boolean;
  settings: FinanceSettings | null;
  summary: FinanceStatementSummary;
  invoices: FinanceInvoice[];
  expenses: FinanceExpense[];
  payments: FinancePayment[];
  journals: JournalEntry[];
  startDate: string;
  endDate: string;
  onSavedSettings: (updated: FinanceSettings) => void;
}) {
  const { addToast } = useToast();
  const [reportKind, setReportKind] = useState<ReportKind>('pnl');
  const [saving, setSaving] = useState(false);

  const [currency, setCurrency] = useState(settings?.currency ?? 'INR');
  const [countryCode, setCountryCode] = useState(settings?.countryCode ?? 'IN');
  const [stateCode, setStateCode] = useState(settings?.stateCode ?? 'KA');
  const [gstin, setGstin] = useState(settings?.gstin ?? '');
  const [defaultTaxMode, setDefaultTaxMode] = useState<TaxMode>(
    settings?.defaultTaxMode ?? 'exclusive'
  );
  const [defaultGstRate, setDefaultGstRate] = useState(String(settings?.defaultGstRate ?? 18));
  const [invoicePrefix, setInvoicePrefix] = useState(settings?.invoicePrefix ?? 'INV');
  const [brandTagline, setBrandTagline] = useState(
    settings?.brandTagline ?? 'Thank you for your business.'
  );
  const [paymentInstructions, setPaymentInstructions] = useState(
    settings?.paymentInstructions ?? ''
  );

  const activeCurrency = settings?.currency ?? currency;

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManage) return;
    setSaving(true);
    try {
      const updated = await saveFinanceSettings({
        organizationId,
        workspaceId,
        currency,
        countryCode,
        stateCode,
        gstin,
        defaultTaxMode,
        defaultGstRate: Number(defaultGstRate),
        invoicePrefix,
        brandTagline,
        paymentInstructions,
        actorId,
      });
      onSavedSettings(updated);
      addToast('success', 'Tax & Finance settings saved.');
    } catch (err) {
      addToast(
        'error',
        err instanceof Error ? err.message : 'Unable to save Finance settings.'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleExportCsv = () => {
    let headers: string[] = [];
    let rows: unknown[][] = [];

    if (reportKind === 'trial_balance') {
      headers = ['Code', 'Account', 'Type', 'Opening', 'Debit', 'Credit', 'Closing'];
      rows = summary.trialBalanceRows.map((r) => [
        r.code,
        r.name,
        r.accountType,
        r.openingBalance,
        r.debitTotal,
        r.creditTotal,
        r.closingBalance,
      ]);
    } else if (reportKind === 'general_ledger') {
      headers = ['Entry #', 'Date', 'Status', 'Source', 'Description', 'Debit', 'Credit'];
      rows = journals.map((j) => [
        j.entryNumber,
        j.entryDate,
        j.status,
        j.sourceType,
        j.description,
        j.totalDebit,
        j.totalCredit,
      ]);
    } else if (reportKind === 'ar_aging') {
      headers = ['Invoice #', 'Customer', 'Issue Date', 'Due Date', 'Status', 'Total', 'Paid', 'Balance'];
      rows = invoices.map((i) => [
        i.invoiceNumber,
        i.customerName,
        i.issueDate,
        i.dueDate,
        i.status,
        i.totalAmount,
        i.paidAmount,
        i.balanceDue,
      ]);
    } else if (reportKind === 'ap_aging') {
      headers = ['Expense #', 'Vendor', 'Category', 'Date', 'Status', 'Base', 'GST', 'Total'];
      rows = expenses.map((ex) => [
        ex.expenseNumber,
        ex.vendorName || 'Direct',
        ex.category,
        ex.expenseDate,
        ex.status,
        ex.amount,
        ex.taxAmount,
        ex.totalAmount,
      ]);
    } else if (reportKind === 'gst_tax_summary') {
      headers = ['Metric', 'Amount'];
      rows = [
        ['Output GST Collected / Billed', summary.gstOutputTax],
        ['Input GST Tax Credit (Approved/Paid Expenses)', summary.gstInputCredit],
        ['Net Estimated GST Liability', summary.netGstPayable],
      ];
    } else {
      headers = ['Statement Line', 'Amount'];
      rows = [
        ['Period', `${startDate} to ${endDate}`],
        ['Total Revenue', summary.totalRevenue],
        ['Total Expenses', summary.totalExpenses],
        ['Net Profit', summary.netProfit],
        ['Total Assets', summary.totalAssets],
        ['Total Liabilities', summary.totalLiabilities],
        ['Total Equity', summary.totalEquity],
        ['Cash & Bank Balance', summary.cashAndBankBalance],
        ['Outstanding Receivables', summary.outstandingReceivables],
        ['Outstanding Payables', summary.outstandingPayables],
      ];
    }

    const csv = buildFinanceCsvExport(headers, rows);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `craftline-${reportKind}-${startDate}-to-${endDate}.csv`;
    link.click();
    URL.revokeObjectURL(url);
    addToast('success', 'CSV report downloaded.');
  };

  return (
    <div className="space-y-6">
      <div className="flex items-start gap-3 rounded-[var(--cl-radius-md)] border border-cl-border bg-cl-surface px-4 py-3 text-xs">
        <ShieldAlert className="h-4 w-4 text-cl-primary-deep shrink-0 mt-0.5" aria-hidden="true" />
        <div className="space-y-0.5">
          <p className="font-semibold text-cl-text-primary">
            Configurable Tax Calculation & Accounting Statements (Spark-Compatible)
          </p>
          <p className="text-cl-text-secondary">
            Craftline computes CGST/SGST (intra-state) vs IGST (inter-state), output/input tax
            credits, and double-entry statements from verified ledger transactions.{' '}
            <strong>
              Statutory e-Filing (GSTR-1 / GSTR-3B / GSTN portal submission) is not automatically
              submitted by Craftline.
            </strong>{' '}
            Export CSV summaries for your CA or GST portal upload.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        <Card padding="md" className="xl:col-span-7">
          <CardHeader className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <CardTitle>Financial Statements & Tax Reports</CardTitle>
              <CardDescription>
                Active Period: {startDate} to {endDate}
              </CardDescription>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="w-56">
                <Select
                  value={reportKind}
                  onChange={(e) => setReportKind(e.target.value as ReportKind)}
                  options={REPORT_OPTIONS}
                  aria-label="Select report"
                />
              </div>
              <Button
                variant="outline"
                size="sm"
                icon={<Download className="h-3.5 w-3.5" />}
                onClick={handleExportCsv}
              >
                CSV
              </Button>
              <Button
                variant="outline"
                size="sm"
                icon={<Printer className="h-3.5 w-3.5" />}
                onClick={() => window.print()}
              >
                Print
              </Button>
            </div>
          </CardHeader>

          <CardContent className="space-y-4">
            {reportKind === 'pnl' && (
              <div className="space-y-3 text-sm">
                <div className="flex justify-between py-2 border-b border-cl-border">
                  <span className="font-medium">Total Operating Revenue</span>
                  <span className="font-semibold tabular-nums">
                    {formatMoney(summary.totalRevenue, activeCurrency)}
                  </span>
                </div>
                <div className="flex justify-between py-2 border-b border-cl-border">
                  <span className="font-medium">Total Operating Expenses</span>
                  <span className="font-semibold tabular-nums text-cl-warning">
                    ({formatMoney(summary.totalExpenses, activeCurrency)})
                  </span>
                </div>
                <div className="flex justify-between py-2.5 rounded-[var(--cl-radius-md)] bg-cl-bg px-3 font-semibold">
                  <span>Net Profit / (Loss)</span>
                  <span
                    className={`tabular-nums ${
                      summary.netProfit >= 0 ? 'text-cl-success' : 'text-cl-error'
                    }`}
                  >
                    {formatMoney(summary.netProfit, activeCurrency)}
                  </span>
                </div>
                {summary.expenseByCategory.length > 0 && (
                  <div className="pt-2 space-y-1.5">
                    <p className="text-xs font-semibold uppercase tracking-wide text-cl-text-secondary">
                      Expense Breakdown
                    </p>
                    {summary.expenseByCategory.map((cat) => (
                      <div key={cat.category} className="flex justify-between text-xs py-1">
                        <span className="capitalize">{cat.category.replace('_', ' ')}</span>
                        <span className="tabular-nums">
                          {formatMoney(cat.amount, activeCurrency)} ({cat.percent}%)
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {reportKind === 'balance_sheet' && (
              <div className="space-y-3 text-sm">
                <div className="flex justify-between py-2 border-b border-cl-border">
                  <span>Total Assets (incl. Cash & Receivables)</span>
                  <span className="font-semibold tabular-nums">
                    {formatMoney(summary.totalAssets, activeCurrency)}
                  </span>
                </div>
                <div className="flex justify-between py-2 border-b border-cl-border">
                  <span>Total Liabilities (Payables & Tax Duties)</span>
                  <span className="font-semibold tabular-nums">
                    {formatMoney(summary.totalLiabilities, activeCurrency)}
                  </span>
                </div>
                <div className="flex justify-between py-2 border-b border-cl-border">
                  <span>Recorded Owner Equity</span>
                  <span className="font-semibold tabular-nums">
                    {formatMoney(summary.totalEquity, activeCurrency)}
                  </span>
                </div>
                <div className="flex justify-between py-2.5 rounded-[var(--cl-radius-md)] bg-cl-bg px-3 font-semibold">
                  <span>Current Period Retained Earnings (Net Profit)</span>
                  <span className="tabular-nums">
                    {formatMoney(summary.netProfit, activeCurrency)}
                  </span>
                </div>
              </div>
            )}

            {reportKind === 'cash_flow' && (
              <div className="space-y-3 text-sm">
                <div className="flex justify-between py-2 border-b border-cl-border">
                  <span>Cash Inflows (Inbound Recorded Payments)</span>
                  <span className="font-semibold text-cl-success tabular-nums">
                    {formatMoney(
                      payments
                        .filter((p) => p.direction === 'inbound' && p.paymentDate >= startDate && p.paymentDate <= endDate)
                        .reduce((acc, p) => roundMoney(acc + p.amount), 0),
                      activeCurrency
                    )}
                  </span>
                </div>
                <div className="flex justify-between py-2 border-b border-cl-border">
                  <span>Cash Outflows & Refunds</span>
                  <span className="font-semibold text-cl-error tabular-nums">
                    {formatMoney(
                      payments
                        .filter((p) => p.direction !== 'inbound' && p.paymentDate >= startDate && p.paymentDate <= endDate)
                        .reduce((acc, p) => roundMoney(acc + p.amount), 0),
                      activeCurrency
                    )}
                  </span>
                </div>
                <div className="flex justify-between py-2.5 rounded-[var(--cl-radius-md)] bg-cl-bg px-3 font-semibold">
                  <span>Ledger Cash & Bank Balance</span>
                  <span className="tabular-nums">
                    {formatMoney(summary.cashAndBankBalance, activeCurrency)}
                  </span>
                </div>
              </div>
            )}

            {reportKind === 'trial_balance' && (
              <div className="space-y-3">
                <div className="flex items-center justify-between text-xs">
                  <span>
                    Total Debits: <strong>{formatMoney(summary.trialBalanceTotalDebit, activeCurrency)}</strong> ·
                    Total Credits: <strong>{formatMoney(summary.trialBalanceTotalCredit, activeCurrency)}</strong>
                  </span>
                  <Badge variant={summary.isTrialBalanced ? 'success' : 'error'}>
                    {summary.isTrialBalanced ? 'Balanced' : 'Out of Balance'}
                  </Badge>
                </div>
                <div className="overflow-x-auto border border-cl-border rounded-[var(--cl-radius-md)]">
                  <table className="w-full text-xs">
                    <thead className="bg-cl-bg text-cl-text-secondary">
                      <tr>
                        <th className="text-left px-3 py-2">Code</th>
                        <th className="text-left px-3 py-2">Account</th>
                        <th className="text-right px-3 py-2">Debit</th>
                        <th className="text-right px-3 py-2">Credit</th>
                        <th className="text-right px-3 py-2">Balance</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-cl-border">
                      {summary.trialBalanceRows.map((row) => (
                        <tr key={row.accountId}>
                          <td className="px-3 py-2 font-mono">{row.code}</td>
                          <td className="px-3 py-2">{row.name}</td>
                          <td className="px-3 py-2 text-right tabular-nums">
                            {formatMoney(row.debitTotal, activeCurrency)}
                          </td>
                          <td className="px-3 py-2 text-right tabular-nums">
                            {formatMoney(row.creditTotal, activeCurrency)}
                          </td>
                          <td className="px-3 py-2 text-right font-medium tabular-nums">
                            {formatMoney(row.closingBalance, activeCurrency)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {reportKind === 'general_ledger' && (
              <div className="overflow-x-auto border border-cl-border rounded-[var(--cl-radius-md)]">
                <table className="w-full text-xs">
                  <thead className="bg-cl-bg text-cl-text-secondary">
                    <tr>
                      <th className="text-left px-3 py-2">Entry</th>
                      <th className="text-left px-3 py-2">Date</th>
                      <th className="text-left px-3 py-2">Description</th>
                      <th className="text-left px-3 py-2">Status</th>
                      <th className="text-right px-3 py-2">Debit</th>
                      <th className="text-right px-3 py-2">Credit</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-cl-border">
                    {journals.slice(0, 40).map((j) => (
                      <tr key={j.id}>
                        <td className="px-3 py-2 font-mono">{j.entryNumber}</td>
                        <td className="px-3 py-2">{j.entryDate}</td>
                        <td className="px-3 py-2 max-w-[240px] truncate">{j.description}</td>
                        <td className="px-3 py-2 capitalize">{j.status}</td>
                        <td className="px-3 py-2 text-right tabular-nums">
                          {formatMoney(j.totalDebit, activeCurrency)}
                        </td>
                        <td className="px-3 py-2 text-right tabular-nums">
                          {formatMoney(j.totalCredit, activeCurrency)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {reportKind === 'ar_aging' && (
              <div className="space-y-2 text-xs">
                <p className="text-cl-text-secondary">
                  Total Outstanding Receivables:{' '}
                  <strong className="text-cl-text-primary">
                    {formatMoney(summary.outstandingReceivables, activeCurrency)}
                  </strong>{' '}
                  · Overdue: <strong className="text-cl-error">{formatMoney(summary.overdueInvoiceTotal, activeCurrency)}</strong>
                </p>
                <div className="overflow-x-auto border border-cl-border rounded-[var(--cl-radius-md)]">
                  <table className="w-full">
                    <thead className="bg-cl-bg text-cl-text-secondary">
                      <tr>
                        <th className="text-left px-3 py-2">Invoice</th>
                        <th className="text-left px-3 py-2">Customer</th>
                        <th className="text-left px-3 py-2">Due</th>
                        <th className="text-right px-3 py-2">Balance Due</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-cl-border">
                      {invoices
                        .filter((i) => i.balanceDue > 0 && i.status !== 'draft' && i.status !== 'cancelled')
                        .map((i) => (
                          <tr key={i.id}>
                            <td className="px-3 py-2 font-mono">{i.invoiceNumber}</td>
                            <td className="px-3 py-2">{i.customerName}</td>
                            <td className="px-3 py-2">{i.dueDate}</td>
                            <td className="px-3 py-2 text-right tabular-nums font-medium">
                              {formatMoney(i.balanceDue, activeCurrency)}
                            </td>
                          </tr>
                        ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {reportKind === 'ap_aging' && (
              <div className="space-y-2 text-xs">
                <p className="text-cl-text-secondary">
                  Pending / Unpaid Payables:{' '}
                  <strong className="text-cl-text-primary">
                    {formatMoney(summary.outstandingPayables, activeCurrency)}
                  </strong>
                </p>
                <div className="overflow-x-auto border border-cl-border rounded-[var(--cl-radius-md)]">
                  <table className="w-full">
                    <thead className="bg-cl-bg text-cl-text-secondary">
                      <tr>
                        <th className="text-left px-3 py-2">Expense</th>
                        <th className="text-left px-3 py-2">Vendor</th>
                        <th className="text-left px-3 py-2">Status</th>
                        <th className="text-right px-3 py-2">Total</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-cl-border">
                      {expenses
                        .filter((e) => e.status === 'pending_approval' || e.status === 'approved')
                        .map((e) => (
                          <tr key={e.id}>
                            <td className="px-3 py-2 font-mono">{e.expenseNumber}</td>
                            <td className="px-3 py-2">{e.vendorName || e.description}</td>
                            <td className="px-3 py-2 capitalize">{e.status.replace('_', ' ')}</td>
                            <td className="px-3 py-2 text-right tabular-nums font-medium">
                              {formatMoney(e.totalAmount, activeCurrency)}
                            </td>
                          </tr>
                        ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {reportKind === 'gst_tax_summary' && (
              <div className="space-y-3 text-sm">
                <div className="flex justify-between py-2 border-b border-cl-border">
                  <span>Output GST Billed (CGST + SGST + IGST)</span>
                  <span className="font-semibold tabular-nums">
                    {formatMoney(summary.gstOutputTax, activeCurrency)}
                  </span>
                </div>
                <div className="flex justify-between py-2 border-b border-cl-border">
                  <span>Input GST Tax Credit (Approved & Paid Expenses)</span>
                  <span className="font-semibold text-cl-success tabular-nums">
                    ({formatMoney(summary.gstInputCredit, activeCurrency)})
                  </span>
                </div>
                <div className="flex justify-between py-2.5 rounded-[var(--cl-radius-md)] bg-cl-bg px-3 font-semibold">
                  <span>Net Estimated GST Payable</span>
                  <span className="tabular-nums">
                    {formatMoney(summary.netGstPayable, activeCurrency)}
                  </span>
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        <Card padding="md" className="xl:col-span-5">
          <CardHeader>
            <CardTitle>Tax, GST & Invoice Settings</CardTitle>
            <CardDescription>
              Configure GSTIN, home state code (for CGST/SGST vs IGST), and default currency.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSaveSettings} className="space-y-3.5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <Select
                  label="Base Currency"
                  value={currency}
                  onChange={(e) => setCurrency(e.target.value)}
                  disabled={!canManage}
                  options={[
                    { value: 'INR', label: 'INR (Indian Rupee)' },
                    { value: 'USD', label: 'USD (US Dollar)' },
                    { value: 'EUR', label: 'EUR (Euro)' },
                    { value: 'GBP', label: 'GBP (British Pound)' },
                  ]}
                />
                <Input
                  label="Country Code"
                  value={countryCode}
                  onChange={(e) => setCountryCode(e.target.value.toUpperCase().slice(0, 4))}
                  disabled={!canManage}
                  placeholder="IN"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <Input
                  label="Business State Code"
                  value={stateCode}
                  onChange={(e) => setStateCode(e.target.value.toUpperCase().slice(0, 10))}
                  disabled={!canManage}
                  placeholder="KA"
                  hint="Matches customer state -> CGST+SGST; mismatch -> IGST"
                />
                <Input
                  label="Business GSTIN"
                  value={gstin}
                  onChange={(e) => setGstin(e.target.value.toUpperCase())}
                  disabled={!canManage}
                  placeholder="29ABCDE1234F1Z5"
                  maxLength={15}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <Select
                  label="Tax Mode"
                  value={defaultTaxMode}
                  onChange={(e) => setDefaultTaxMode(e.target.value as TaxMode)}
                  disabled={!canManage}
                  options={[
                    { value: 'exclusive', label: 'Exclusive' },
                    { value: 'inclusive', label: 'Inclusive' },
                  ]}
                />
                <Select
                  label="Default GST %"
                  value={defaultGstRate}
                  onChange={(e) => setDefaultGstRate(e.target.value)}
                  disabled={!canManage}
                  options={GST_RATE_OPTIONS}
                />
                <Input
                  label="Invoice Prefix"
                  value={invoicePrefix}
                  onChange={(e) => setInvoicePrefix(e.target.value.toUpperCase().slice(0, 10))}
                  disabled={!canManage}
                  placeholder="INV"
                />
              </div>

              <Input
                label="Invoice Footer / Brand Tagline"
                value={brandTagline}
                onChange={(e) => setBrandTagline(e.target.value)}
                disabled={!canManage}
              />

              <Textarea
                label="Bank / UPI Payment Instructions"
                value={paymentInstructions}
                onChange={(e) => setPaymentInstructions(e.target.value)}
                disabled={!canManage}
                placeholder="NEFT/UPI details shown on printable invoices (never enter PINs/passwords)."
              />

              <div className="flex justify-end pt-1">
                <Button
                  type="submit"
                  loading={saving}
                  disabled={!canManage}
                  icon={<FileCheck2 className="h-4 w-4" />}
                >
                  Save Tax Settings
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
