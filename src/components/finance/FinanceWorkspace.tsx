'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  BookOpen,
  CheckCircle2,
  CreditCard,
  FilePlus2,
  FileText,
  Landmark,
  Package,
  Plus,
  Printer,
  Receipt,
  RefreshCw,
  RotateCcw,
  ShoppingBag,
  Sparkles,
  Wallet,
  XCircle,
} from 'lucide-react';
import { PlatformShell } from '@/components/layout/platform-shell';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { LoadingScreen } from '@/components/feedback/loading-screen';
import { useToast } from '@/components/feedback/toast';
import { useAuth } from '@/lib/hooks/use-auth';
import { usePermissions } from '@/lib/hooks/use-permissions';
import { useWorkspace } from '@/lib/hooks/use-workspace';
import {
  buildInvoicePrintHtml,
  computeFinanceStatements,
  formatMoney,
  getFinanceDateRange,
} from '@/lib/finance/accounting-core';
import { getWorkspaceContacts } from '@/lib/services/crm-contacts-service';
import { getWorkspaceDeals } from '@/lib/services/crm-deals-service';
import {
  getFinanceWorkspaceBundle,
  initializeFinanceChartAndSettings,
  postDraftJournalEntry,
  transitionExpenseStatus,
  updateInvoiceStatus,
} from '@/lib/services/finance-service';
import { getWorkspaceWebStudioProjects } from '@/lib/services/webstudio-service';
import type { CrmContact, CrmDeal } from '@/lib/types/crm';
import type {
  ChartOfAccount,
  ErpCatalogItem,
  ErpOrder,
  FinanceAuditLog,
  FinanceCreditNote,
  FinanceDateFilterPreset,
  FinanceExpense,
  FinanceInvoice,
  FinancePayment,
  FinanceSettings,
  JournalEntry,
} from '@/lib/types/finance';
import type { WebStudioProject } from '@/lib/types/webstudio';
import {
  CatalogItemDialog,
  CreateExpenseDialog,
  CreditNoteDialog,
  ErpCheckoutDialog,
  InvoiceEditorDialog,
  JournalEntryDialog,
  NewAccountDialog,
  RecordPaymentDialog,
  ReverseJournalDialog,
} from './FinanceDialogs';
import { FinanceReportsTab } from './FinanceReportsTab';
import {
  DATE_PRESET_OPTIONS,
  FINANCE_TABS,
  FinanceTrendChart,
  SparkNoticeBanner,
  expenseStatusVariant,
  extractFirestorePermissionMessage,
  invoiceStatusVariant,
  type FinanceTab,
} from './FinanceShared';

interface FinanceBundleState {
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
  contacts: CrmContact[];
  deals: CrmDeal[];
  webProjects: WebStudioProject[];
}

export function FinanceWorkspace() {
  const { user } = useAuth();
  const { currentOrganization, currentWorkspace } = useWorkspace();
  const { can, isAdminOrAbove, role } = usePermissions();
  const { addToast } = useToast();

  const workspaceId = currentWorkspace?.id ?? '';
  const organizationId = currentOrganization?.id ?? currentWorkspace?.organizationId ?? '';
  const actorId = user?.uid ?? '';
  const canWrite = can('records:create');
  const canManage = can('modules:configure') || isAdminOrAbove || role === 'manager';

  const [tab, setTab] = useState<FinanceTab>('overview');
  const [preset, setPreset] = useState<FinanceDateFilterPreset>('this_month');
  const [customStart, setCustomStart] = useState('');
  const [customEnd, setCustomEnd] = useState('');

  const [bundle, setBundle] = useState<FinanceBundleState | null>(null);
  const [loading, setLoading] = useState(true);
  const [permissionNotice, setPermissionNotice] = useState<string | null>(null);
  const [initializingCoa, setInitializingCoa] = useState(false);

  // Dialog states
  const [invoiceModalOpen, setInvoiceModalOpen] = useState(false);
  const [editingInvoice, setEditingInvoice] = useState<FinanceInvoice | null>(null);
  const [creditNoteInvoice, setCreditNoteInvoice] = useState<FinanceInvoice | null>(null);
  const [paymentModalOpen, setPaymentModalOpen] = useState(false);
  const [payInvoiceTarget, setPayInvoiceTarget] = useState<FinanceInvoice | null>(null);
  const [payExpenseTarget, setPayExpenseTarget] = useState<FinanceExpense | null>(null);
  const [expenseModalOpen, setExpenseModalOpen] = useState(false);
  const [accountModalOpen, setAccountModalOpen] = useState(false);
  const [journalModalOpen, setJournalModalOpen] = useState(false);
  const [reverseTarget, setReverseTarget] = useState<JournalEntry | null>(null);
  const [catalogModalOpen, setCatalogModalOpen] = useState(false);
  const [checkoutModalOpen, setCheckoutModalOpen] = useState(false);

  const loadAll = useCallback(async () => {
    if (!workspaceId || !organizationId) return null;
    const [financeBundle, contacts, deals, webProjects] = await Promise.all([
      getFinanceWorkspaceBundle(workspaceId),
      getWorkspaceContacts(workspaceId, 150).catch(() => [] as CrmContact[]),
      getWorkspaceDeals(workspaceId, 100).catch(() => [] as CrmDeal[]),
      getWorkspaceWebStudioProjects(workspaceId).catch(() => [] as WebStudioProject[]),
    ]);
    return { ...financeBundle, contacts, deals, webProjects };
  }, [workspaceId, organizationId]);

  const refreshData = useCallback(async () => {
    if (!workspaceId || !organizationId) return;
    setLoading(true);
    try {
      const next = await loadAll();
      if (next) {
        setBundle(next);
        setPermissionNotice(null);
      }
    } catch (err) {
      setPermissionNotice(extractFirestorePermissionMessage(err, 'Unable to load Finance workspace.'));
      setBundle((prev) =>
        prev ?? {
          settings: null,
          accounts: [],
          journals: [],
          invoices: [],
          creditNotes: [],
          expenses: [],
          payments: [],
          catalog: [],
          orders: [],
          auditLogs: [],
          contacts: [],
          deals: [],
          webProjects: [],
        }
      );
    } finally {
      setLoading(false);
    }
  }, [workspaceId, organizationId, loadAll]);

  useEffect(() => {
    if (!workspaceId || !organizationId) return;
    let active = true;
    loadAll()
      .then((next) => {
        if (!active || !next) return;
        setBundle(next);
        setPermissionNotice(null);
        setLoading(false);
      })
      .catch((err) => {
        if (!active) return;
        setPermissionNotice(extractFirestorePermissionMessage(err, 'Unable to load Finance workspace.'));
        setBundle({
          settings: null,
          accounts: [],
          journals: [],
          invoices: [],
          creditNotes: [],
          expenses: [],
          payments: [],
          catalog: [],
          orders: [],
          auditLogs: [],
          contacts: [],
          deals: [],
          webProjects: [],
        });
        setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [workspaceId, organizationId, loadAll]);

  const dateBounds = useMemo(
    () => getFinanceDateRange(preset, customStart, customEnd),
    [preset, customStart, customEnd]
  );

  const summary = useMemo(
    () =>
      computeFinanceStatements({
        accounts: bundle?.accounts ?? [],
        journalEntries: bundle?.journals ?? [],
        invoices: bundle?.invoices ?? [],
        expenses: bundle?.expenses ?? [],
        payments: bundle?.payments ?? [],
        startDate: dateBounds.startDate,
        endDate: dateBounds.endDate,
      }),
    [bundle, dateBounds]
  );

  const currency = bundle?.settings?.currency ?? 'INR';

  const handleInitChart = async () => {
    setInitializingCoa(true);
    try {
      await initializeFinanceChartAndSettings({ organizationId, workspaceId, actorId });
      addToast('success', 'Standard Double-Entry Chart of Accounts initialized.');
      await refreshData();
    } catch (err) {
      addToast('error', extractFirestorePermissionMessage(err, 'Failed to initialize Chart of Accounts.'));
    } finally {
      setInitializingCoa(false);
    }
  };

  const handlePrintInvoice = (invoice: FinanceInvoice) => {
    const html = buildInvoicePrintHtml(
      invoice,
      currentWorkspace?.name ?? currentOrganization?.name ?? 'Craftline Workspace',
      bundle?.settings?.gstin ?? '',
      bundle?.settings?.paymentInstructions ?? ''
    );
    const win = window.open('', '_blank', 'noopener,noreferrer,width=900,height=720');
    if (!win) {
      addToast('error', 'Pop-up blocked. Allow pop-ups to print/download invoice PDF.');
      return;
    }
    win.document.write(html);
    win.document.close();
  };

  const handleExpenseTransition = async (
    expense: FinanceExpense,
    nextStatus: 'approved' | 'rejected' | 'paid'
  ) => {
    try {
      await transitionExpenseStatus({ expense, nextStatus, actorId });
      addToast('success', `Expense ${expense.expenseNumber} marked ${nextStatus}.`);
      await refreshData();
    } catch (err) {
      addToast('error', err instanceof Error ? err.message : 'Unable to update expense.');
    }
  };

  const handlePostDraftJournal = async (entry: JournalEntry) => {
    try {
      await postDraftJournalEntry({ entry, actorId });
      addToast('success', `${entry.entryNumber} posted to ledger.`);
      await refreshData();
    } catch (err) {
      addToast('error', err instanceof Error ? err.message : 'Unable to post draft journal.');
    }
  };

  const handleInvoiceStatusUpdate = async (
    invoiceId: string,
    nextStatus: 'viewed' | 'overdue' | 'cancelled'
  ) => {
    try {
      await updateInvoiceStatus({ invoiceId, nextStatus, actorId });
      addToast('success', `Invoice marked ${nextStatus}.`);
      await refreshData();
    } catch (err) {
      addToast('error', err instanceof Error ? err.message : 'Unable to update invoice status.');
    }
  };

  if (loading) {
    return (
      <PlatformShell>
        <LoadingScreen message="Loading Finance & Accounting workspace…" />
      </PlatformShell>
    );
  }

  return (
    <PlatformShell>
      <div className="max-w-7xl mx-auto p-4 sm:p-6 space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <Landmark className="h-5 w-5 text-cl-primary-deep" aria-hidden="true" />
              <h1 className="text-xl font-semibold tracking-tight text-cl-text-primary">
                Finance & Accounting
              </h1>
              <Badge variant="outline">Spark Free Edition</Badge>
            </div>
            <p className="text-sm text-cl-text-secondary mt-0.5">
              Double-entry ledger, GST invoicing, expense approvals, recorded settlements & ERP checkout
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {bundle && bundle.accounts.length === 0 && canManage && (
              <Button
                variant="secondary"
                size="sm"
                loading={initializingCoa}
                icon={<Sparkles className="h-4 w-4" />}
                onClick={() => void handleInitChart()}
              >
                Initialize Chart of Accounts
              </Button>
            )}
            <Button
              variant="outline"
              size="sm"
              icon={<RefreshCw className="h-4 w-4" />}
              onClick={() => void refreshData()}
            >
              Refresh
            </Button>
            {canWrite && (
              <>
                <Button
                  variant="outline"
                  size="sm"
                  icon={<Receipt className="h-4 w-4" />}
                  onClick={() => setExpenseModalOpen(true)}
                >
                  Record Expense
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  icon={<CreditCard className="h-4 w-4" />}
                  onClick={() => {
                    setPayInvoiceTarget(null);
                    setPayExpenseTarget(null);
                    setPaymentModalOpen(true);
                  }}
                >
                  Record Payment
                </Button>
                <Button
                  size="sm"
                  icon={<FilePlus2 className="h-4 w-4" />}
                  onClick={() => {
                    setEditingInvoice(null);
                    setInvoiceModalOpen(true);
                  }}
                >
                  New Invoice
                </Button>
              </>
            )}
          </div>
        </div>

        <SparkNoticeBanner permissionError={permissionNotice} />

        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-cl-border pb-3">
          <div className="flex flex-wrap items-center gap-1.5" role="tablist" aria-label="Finance tabs">
            {FINANCE_TABS.map((t) => {
              const active = tab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setTab(t.id)}
                  className={`px-3 py-1.5 rounded-[var(--cl-radius-md)] text-xs font-medium transition-colors cursor-pointer ${
                    active
                      ? 'bg-cl-primary-10 text-cl-primary-deep'
                      : 'text-cl-text-secondary hover:bg-cl-surface hover:text-cl-text-primary'
                  }`}
                >
                  {t.label}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="w-40">
              <Select
                value={preset}
                onChange={(e) => setPreset(e.target.value as FinanceDateFilterPreset)}
                options={DATE_PRESET_OPTIONS}
                aria-label="Date range filter"
              />
            </div>
            {preset === 'custom' && (
              <>
                <Input
                  type="date"
                  value={customStart}
                  onChange={(e) => setCustomStart(e.target.value)}
                  className="w-36"
                  aria-label="Custom start date"
                />
                <Input
                  type="date"
                  value={customEnd}
                  onChange={(e) => setCustomEnd(e.target.value)}
                  className="w-36"
                  aria-label="Custom end date"
                />
              </>
            )}
          </div>
        </div>

        {tab === 'overview' && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
              <Card padding="sm">
                <p className="text-xs text-cl-text-secondary">Total Revenue</p>
                <p className="text-xl font-semibold tabular-nums mt-1 text-cl-text-primary">
                  {formatMoney(summary.totalRevenue, currency)}
                </p>
                <p className="text-[11px] text-cl-text-secondary mt-1">
                  {dateBounds.startDate} to {dateBounds.endDate}
                </p>
              </Card>
              <Card padding="sm">
                <p className="text-xs text-cl-text-secondary">Total Expenses</p>
                <p className="text-xl font-semibold tabular-nums mt-1 text-cl-warning">
                  {formatMoney(summary.totalExpenses, currency)}
                </p>
                <p className="text-[11px] text-cl-text-secondary mt-1">Posted ledger expenses</p>
              </Card>
              <Card padding="sm">
                <p className="text-xs text-cl-text-secondary">Net Profit</p>
                <p
                  className={`text-xl font-semibold tabular-nums mt-1 ${
                    summary.netProfit >= 0 ? 'text-cl-success' : 'text-cl-error'
                  }`}
                >
                  {formatMoney(summary.netProfit, currency)}
                </p>
                <p className="text-[11px] text-cl-text-secondary mt-1">Revenue minus expenses</p>
              </Card>
              <Card padding="sm">
                <p className="text-xs text-cl-text-secondary">Outstanding Receivables</p>
                <p className="text-xl font-semibold tabular-nums mt-1 text-cl-primary-deep">
                  {formatMoney(summary.outstandingReceivables, currency)}
                </p>
                <p className="text-[11px] text-cl-error mt-1">
                  {summary.overdueInvoiceCount} overdue ({formatMoney(summary.overdueInvoiceTotal, currency)})
                </p>
              </Card>
              <Card padding="sm">
                <p className="text-xs text-cl-text-secondary">Cash & Bank Balance</p>
                <p className="text-xl font-semibold tabular-nums mt-1 text-cl-text-primary">
                  {formatMoney(summary.cashAndBankBalance, currency)}
                </p>
                <p className="text-[11px] text-cl-text-secondary mt-1">
                  Payables: {formatMoney(summary.outstandingPayables, currency)}
                </p>
              </Card>
            </div>

            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <Card padding="sm">
                <p className="text-xs text-cl-text-secondary">Total Assets</p>
                <p className="text-base font-semibold tabular-nums mt-0.5">
                  {formatMoney(summary.totalAssets, currency)}
                </p>
              </Card>
              <Card padding="sm">
                <p className="text-xs text-cl-text-secondary">Total Liabilities</p>
                <p className="text-base font-semibold tabular-nums mt-0.5">
                  {formatMoney(summary.totalLiabilities, currency)}
                </p>
              </Card>
              <Card padding="sm">
                <p className="text-xs text-cl-text-secondary">Net GST Payable</p>
                <p className="text-base font-semibold tabular-nums mt-0.5">
                  {formatMoney(summary.netGstPayable, currency)}
                </p>
              </Card>
              <Card padding="sm">
                <p className="text-xs text-cl-text-secondary">Trial Balance Health</p>
                <div className="mt-1">
                  <Badge variant={summary.isTrialBalanced ? 'success' : 'error'}>
                    {summary.isTrialBalanced ? 'Double-Entry Balanced' : 'Imbalance Detected'}
                  </Badge>
                </div>
              </Card>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <Card padding="md" className="lg:col-span-8">
                <CardHeader>
                  <CardTitle>Monthly Financial Performance</CardTitle>
                  <CardDescription>Computed exclusively from posted journals & recorded payments</CardDescription>
                </CardHeader>
                <CardContent>
                  <FinanceTrendChart series={summary.monthlySeries} currency={currency} />
                </CardContent>
              </Card>

              <Card padding="md" className="lg:col-span-4">
                <CardHeader>
                  <CardTitle>Upcoming & Overdue Watchlist</CardTitle>
                  <CardDescription>Invoices overdue & pending expense payouts</CardDescription>
                </CardHeader>
                <CardContent className="space-y-2.5 text-xs">
                  {bundle?.invoices
                    .filter((i) => i.balanceDue > 0 && i.status !== 'draft' && i.status !== 'cancelled')
                    .slice(0, 4)
                    .map((inv) => (
                      <div key={inv.id} className="flex items-center justify-between py-1.5 border-b border-cl-border">
                        <div>
                          <p className="font-medium text-cl-text-primary">{inv.invoiceNumber}</p>
                          <p className="text-cl-text-secondary">{inv.customerName} · Due {inv.dueDate}</p>
                        </div>
                        <span className="font-semibold tabular-nums">{formatMoney(inv.balanceDue, currency)}</span>
                      </div>
                    ))}
                  {bundle?.expenses
                    .filter((ex) => ex.status === 'pending_approval' || ex.status === 'approved')
                    .slice(0, 3)
                    .map((ex) => (
                      <div key={ex.id} className="flex items-center justify-between py-1.5 border-b border-cl-border">
                        <div>
                          <p className="font-medium text-cl-text-primary">{ex.expenseNumber}</p>
                          <p className="text-cl-text-secondary">{ex.vendorName || ex.description}</p>
                        </div>
                        <Badge variant={expenseStatusVariant(ex.status)}>
                          {formatMoney(ex.totalAmount, currency)}
                        </Badge>
                      </div>
                    ))}
                  {(!bundle ||
                    (bundle.invoices.length === 0 && bundle.expenses.length === 0)) && (
                    <p className="text-cl-text-secondary py-6 text-center">
                      Create your first invoice or expense to see receivables and payables here.
                    </p>
                  )}
                </CardContent>
              </Card>
            </div>

            <Card padding="md">
              <CardHeader>
                <CardTitle>Recent Posted Transactions & Audit Activity</CardTitle>
              </CardHeader>
              <CardContent>
                {bundle && bundle.journals.length > 0 ? (
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs">
                      <thead className="bg-cl-bg text-cl-text-secondary">
                        <tr>
                          <th className="text-left px-3 py-2">Entry #</th>
                          <th className="text-left px-3 py-2">Date</th>
                          <th className="text-left px-3 py-2">Source</th>
                          <th className="text-left px-3 py-2">Description</th>
                          <th className="text-left px-3 py-2">Status</th>
                          <th className="text-right px-3 py-2">Amount</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-cl-border">
                        {bundle.journals.slice(0, 10).map((j) => (
                          <tr key={j.id}>
                            <td className="px-3 py-2 font-mono">{j.entryNumber}</td>
                            <td className="px-3 py-2">{j.entryDate}</td>
                            <td className="px-3 py-2 capitalize">{j.sourceType.replace('_', ' ')}</td>
                            <td className="px-3 py-2">{j.description}</td>
                            <td className="px-3 py-2">
                              <Badge variant={j.status === 'posted' ? 'success' : j.status === 'reversed' ? 'warning' : 'default'}>
                                {j.status}
                              </Badge>
                            </td>
                            <td className="px-3 py-2 text-right font-medium tabular-nums">
                              {formatMoney(j.totalDebit, currency)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <p className="text-xs text-cl-text-secondary text-center py-6">
                    No journal entries yet. Click <strong>Initialize Chart of Accounts</strong> or
                    create an invoice to start recording transactions.
                  </p>
                )}
              </CardContent>
            </Card>
          </div>
        )}

        {tab === 'invoices' && (
          <div className="space-y-6">
            <Card padding="md">
              <CardHeader className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <CardTitle>Customer Invoices</CardTitle>
                  <CardDescription>
                    GST-compliant invoicing with PDF print download, partial payments & credit notes
                  </CardDescription>
                </div>
                {canWrite && (
                  <Button
                    size="sm"
                    icon={<Plus className="h-4 w-4" />}
                    onClick={() => {
                      setEditingInvoice(null);
                      setInvoiceModalOpen(true);
                    }}
                  >
                    New Invoice
                  </Button>
                )}
              </CardHeader>
              <CardContent>
                {bundle && bundle.invoices.length > 0 ? (
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs">
                      <thead className="bg-cl-bg text-cl-text-secondary">
                        <tr>
                          <th className="text-left px-3 py-2">Invoice #</th>
                          <th className="text-left px-3 py-2">Customer</th>
                          <th className="text-left px-3 py-2">Issue / Due</th>
                          <th className="text-left px-3 py-2">Status</th>
                          <th className="text-right px-3 py-2">Total</th>
                          <th className="text-right px-3 py-2">Balance Due</th>
                          <th className="text-right px-3 py-2">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-cl-border">
                        {bundle.invoices.map((inv) => (
                          <tr key={inv.id}>
                            <td className="px-3 py-2.5 font-mono font-medium">{inv.invoiceNumber}</td>
                            <td className="px-3 py-2.5">
                              <div>{inv.customerName}</div>
                              {inv.customerGstin && (
                                <div className="text-[11px] text-cl-text-secondary">GSTIN: {inv.customerGstin}</div>
                              )}
                            </td>
                            <td className="px-3 py-2.5">
                              <div>{inv.issueDate}</div>
                              <div className="text-[11px] text-cl-text-secondary">Due {inv.dueDate}</div>
                            </td>
                            <td className="px-3 py-2.5">
                              <Badge variant={invoiceStatusVariant(inv.status)}>
                                {inv.status.replace('_', ' ')}
                              </Badge>
                            </td>
                            <td className="px-3 py-2.5 text-right tabular-nums">
                              {formatMoney(inv.totalAmount, inv.currency)}
                            </td>
                            <td className="px-3 py-2.5 text-right font-semibold tabular-nums">
                              {formatMoney(inv.balanceDue, inv.currency)}
                            </td>
                            <td className="px-3 py-2.5 text-right">
                              <div className="flex justify-end gap-1 flex-wrap">
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  onClick={() => handlePrintInvoice(inv)}
                                  title="Print / Save PDF"
                                >
                                  <Printer className="h-3.5 w-3.5" />
                                </Button>
                                {inv.status === 'draft' && canWrite && (
                                  <Button
                                    variant="outline"
                                    size="sm"
                                    onClick={() => {
                                      setEditingInvoice(inv);
                                      setInvoiceModalOpen(true);
                                    }}
                                  >
                                    Edit / Issue
                                  </Button>
                                )}
                                {inv.balanceDue > 0 && inv.status !== 'draft' && inv.status !== 'cancelled' && canWrite && (
                                  <>
                                    <Button
                                      variant="outline"
                                      size="sm"
                                      onClick={() => {
                                        setPayInvoiceTarget(inv);
                                        setPayExpenseTarget(null);
                                        setPaymentModalOpen(true);
                                      }}
                                    >
                                      Pay
                                    </Button>
                                    <Button
                                      variant="ghost"
                                      size="sm"
                                      onClick={() => setCreditNoteInvoice(inv)}
                                    >
                                      Credit Note
                                    </Button>
                                    {inv.status !== 'overdue' && (
                                      <Button
                                        variant="ghost"
                                        size="sm"
                                        onClick={() => void handleInvoiceStatusUpdate(inv.id, 'overdue')}
                                      >
                                        Overdue
                                      </Button>
                                    )}
                                  </>
                                )}
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <p className="text-xs text-cl-text-secondary py-8 text-center">
                    No invoices created yet.
                  </p>
                )}
              </CardContent>
            </Card>

            {bundle && bundle.creditNotes.length > 0 && (
              <Card padding="md">
                <CardHeader>
                  <CardTitle className="text-sm">Issued Credit Notes</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="space-y-2 text-xs">
                    {bundle.creditNotes.map((cn) => (
                      <div key={cn.id} className="flex items-center justify-between py-2 border-b border-cl-border">
                        <div>
                          <span className="font-mono font-semibold">{cn.creditNoteNumber}</span> · Against{' '}
                          {cn.invoiceNumber} ({cn.customerName}) — {cn.reason}
                        </div>
                        <span className="font-semibold tabular-nums">{formatMoney(cn.totalAmount, currency)}</span>
                      </div>
                    ))}
                  </div>
                </CardContent>
              </Card>
            )}
          </div>
        )}

        {tab === 'expenses' && (
          <Card padding="md">
            <CardHeader className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <CardTitle>Expenses & Payables</CardTitle>
                <CardDescription>
                  Receipt attachments (Spark &lt;= 480 KB), approval workflow & automatic ITC accounting
                </CardDescription>
              </div>
              {canWrite && (
                <Button size="sm" icon={<Plus className="h-4 w-4" />} onClick={() => setExpenseModalOpen(true)}>
                  Record Expense
                </Button>
              )}
            </CardHeader>
            <CardContent>
              {bundle && bundle.expenses.length > 0 ? (
                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead className="bg-cl-bg text-cl-text-secondary">
                      <tr>
                        <th className="text-left px-3 py-2">Expense #</th>
                        <th className="text-left px-3 py-2">Vendor / Description</th>
                        <th className="text-left px-3 py-2">Category & Date</th>
                        <th className="text-left px-3 py-2">Status</th>
                        <th className="text-right px-3 py-2">Total (incl. GST)</th>
                        <th className="text-right px-3 py-2">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-cl-border">
                      {bundle.expenses.map((ex) => (
                        <tr key={ex.id}>
                          <td className="px-3 py-2.5 font-mono">{ex.expenseNumber}</td>
                          <td className="px-3 py-2.5">
                            <div className="font-medium">{ex.vendorName || 'Direct'}</div>
                            <div className="text-cl-text-secondary">{ex.description}</div>
                          </td>
                          <td className="px-3 py-2.5 capitalize">
                            {ex.category.replace('_', ' ')} · {ex.expenseDate}
                          </td>
                          <td className="px-3 py-2.5">
                            <Badge variant={expenseStatusVariant(ex.status)}>
                              {ex.status.replace('_', ' ')}
                            </Badge>
                          </td>
                          <td className="px-3 py-2.5 text-right tabular-nums font-medium">
                            {formatMoney(ex.totalAmount, currency)}
                          </td>
                          <td className="px-3 py-2.5 text-right">
                            <div className="flex justify-end gap-1 flex-wrap">
                              {ex.receiptDataOrUrl && (
                                <a
                                  href={ex.receiptDataOrUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="px-2 py-1 text-[11px] rounded border border-cl-border hover:bg-cl-bg"
                                >
                                  Receipt
                                </a>
                              )}
                              {ex.status === 'pending_approval' && canManage && (
                                <>
                                  <Button
                                    variant="outline"
                                    size="sm"
                                    onClick={() => void handleExpenseTransition(ex, 'approved')}
                                  >
                                    <CheckCircle2 className="h-3.5 w-3.5 text-cl-success mr-1" />
                                    Approve
                                  </Button>
                                  <Button
                                    variant="ghost"
                                    size="sm"
                                    onClick={() => void handleExpenseTransition(ex, 'rejected')}
                                  >
                                    <XCircle className="h-3.5 w-3.5 text-cl-error mr-1" />
                                    Reject
                                  </Button>
                                </>
                              )}
                              {ex.status === 'approved' && canWrite && (
                                <Button
                                  variant="outline"
                                  size="sm"
                                  onClick={() => {
                                    setPayExpenseTarget(ex);
                                    setPayInvoiceTarget(null);
                                    setPaymentModalOpen(true);
                                  }}
                                >
                                  Record Payout
                                </Button>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p className="text-xs text-cl-text-secondary py-8 text-center">No expenses submitted yet.</p>
              )}
            </CardContent>
          </Card>
        )}

        {tab === 'payments' && (
          <Card padding="md">
            <CardHeader className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <CardTitle>Payments & Settlements</CardTitle>
                <CardDescription>
                  Idempotent customer inflows, vendor payouts & refunds. Manual finance records are
                  clearly distinguished from webhook-verified gateways.
                </CardDescription>
              </div>
              {canWrite && (
                <Button
                  size="sm"
                  icon={<Wallet className="h-4 w-4" />}
                  onClick={() => {
                    setPayInvoiceTarget(null);
                    setPayExpenseTarget(null);
                    setPaymentModalOpen(true);
                  }}
                >
                  Record Payment
                </Button>
              )}
            </CardHeader>
            <CardContent>
              {bundle && bundle.payments.length > 0 ? (
                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead className="bg-cl-bg text-cl-text-secondary">
                      <tr>
                        <th className="text-left px-3 py-2">Payment #</th>
                        <th className="text-left px-3 py-2">Direction</th>
                        <th className="text-left px-3 py-2">Counterparty</th>
                        <th className="text-left px-3 py-2">Method & Ref</th>
                        <th className="text-left px-3 py-2">Verification</th>
                        <th className="text-right px-3 py-2">Amount</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-cl-border">
                      {bundle.payments.map((p) => (
                        <tr key={p.id}>
                          <td className="px-3 py-2.5 font-mono">{p.paymentNumber}</td>
                          <td className="px-3 py-2.5">
                            <span className="inline-flex items-center gap-1 capitalize">
                              {p.direction === 'inbound' ? (
                                <ArrowDownLeft className="h-3.5 w-3.5 text-cl-success" />
                              ) : (
                                <ArrowUpRight className="h-3.5 w-3.5 text-cl-error" />
                              )}
                              {p.direction}
                            </span>
                          </td>
                          <td className="px-3 py-2.5">{p.entityName}</td>
                          <td className="px-3 py-2.5">
                            <div className="capitalize">{p.paymentMethod.replace('_', ' ')}</div>
                            {p.referenceNumber && (
                              <div className="text-[11px] text-cl-text-secondary font-mono">
                                Ref: {p.referenceNumber}
                              </div>
                            )}
                          </td>
                          <td className="px-3 py-2.5">
                            <Badge variant={p.verificationSource === 'external_gateway_verified' ? 'success' : 'outline'}>
                              {p.verificationSource === 'external_gateway_verified'
                                ? 'Gateway Verified'
                                : 'Manual Finance Record'}
                            </Badge>
                          </td>
                          <td className="px-3 py-2.5 text-right font-semibold tabular-nums">
                            {formatMoney(p.amount, currency)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p className="text-xs text-cl-text-secondary py-8 text-center">
                  No payments recorded yet.
                </p>
              )}
            </CardContent>
          </Card>
        )}

        {tab === 'ledger' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <Card padding="md" className="lg:col-span-5">
              <CardHeader className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <CardTitle>Chart of Accounts</CardTitle>
                  <CardDescription>Double-entry accounts with live closing balances</CardDescription>
                </div>
                {canManage && (
                  <Button size="sm" variant="outline" icon={<Plus className="h-4 w-4" />} onClick={() => setAccountModalOpen(true)}>
                    Account
                  </Button>
                )}
              </CardHeader>
              <CardContent>
                {summary.trialBalanceRows.length > 0 ? (
                  <div className="space-y-1.5 text-xs">
                    {summary.trialBalanceRows.map((acc) => (
                      <div key={acc.accountId} className="flex items-center justify-between py-2 border-b border-cl-border">
                        <div>
                          <span className="font-mono font-semibold mr-2">{acc.code}</span>
                          <span className="font-medium text-cl-text-primary">{acc.name}</span>
                          <span className="ml-2 text-[11px] uppercase text-cl-text-secondary">
                            ({acc.accountType})
                          </span>
                        </div>
                        <span className="font-semibold tabular-nums">
                          {formatMoney(acc.closingBalance, currency)}
                        </span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="py-6 text-center space-y-3">
                    <p className="text-xs text-cl-text-secondary">
                      No accounts configured yet. Initialize the standard 18-account chart of accounts.
                    </p>
                    {canManage && (
                      <Button size="sm" loading={initializingCoa} onClick={() => void handleInitChart()}>
                        Initialize Standard Accounts
                      </Button>
                    )}
                  </div>
                )}
              </CardContent>
            </Card>

            <Card padding="md" className="lg:col-span-7">
              <CardHeader className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <CardTitle>General Journal Ledger</CardTitle>
                  <CardDescription>
                    Posted entries are immutable; use reversal entries for corrections.
                  </CardDescription>
                </div>
                {canManage && (
                  <Button size="sm" icon={<BookOpen className="h-4 w-4" />} onClick={() => setJournalModalOpen(true)}>
                    Manual Journal
                  </Button>
                )}
              </CardHeader>
              <CardContent>
                {bundle && bundle.journals.length > 0 ? (
                  <div className="space-y-3">
                    {bundle.journals.map((je) => (
                      <div key={je.id} className="rounded-[var(--cl-radius-md)] border border-cl-border p-3 text-xs space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span className="font-mono font-semibold">{je.entryNumber}</span>
                            <span className="text-cl-text-secondary">{je.entryDate}</span>
                            <Badge variant={je.status === 'posted' ? 'success' : je.status === 'reversed' ? 'warning' : 'default'}>
                              {je.status}
                            </Badge>
                          </div>
                          <div className="flex items-center gap-2">
                            <span className="font-semibold tabular-nums">
                              {formatMoney(je.totalDebit, currency)}
                            </span>
                            {je.status === 'draft' && canManage && (
                              <Button size="sm" variant="outline" onClick={() => void handlePostDraftJournal(je)}>
                                Post
                              </Button>
                            )}
                            {je.status === 'posted' && !je.reversedByEntryId && canManage && (
                              <Button
                                size="sm"
                                variant="ghost"
                                icon={<RotateCcw className="h-3.5 w-3.5" />}
                                onClick={() => setReverseTarget(je)}
                              >
                                Reverse
                              </Button>
                            )}
                          </div>
                        </div>
                        <p className="text-cl-text-primary">{je.description}</p>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-1 text-[11px] text-cl-text-secondary bg-cl-bg p-2 rounded">
                          {je.lines.map((line, i) => (
                            <div key={i} className="flex justify-between">
                              <span>
                                {line.accountCode} {line.accountName}
                              </span>
                              <span className="tabular-nums">
                                {line.debit > 0
                                  ? `Dr ${formatMoney(line.debit, currency)}`
                                  : `Cr ${formatMoney(line.credit, currency)}`}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-cl-text-secondary py-8 text-center">No journal entries recorded yet.</p>
                )}
              </CardContent>
            </Card>
          </div>
        )}

        {tab === 'erp' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <Card padding="md" className="lg:col-span-5">
              <CardHeader className="flex items-center justify-between gap-2">
                <div>
                  <CardTitle>ERP Product & Service Catalog</CardTitle>
                  <CardDescription>Stock-tracked items linked to invoicing & orders</CardDescription>
                </div>
                {canWrite && (
                  <Button size="sm" variant="outline" icon={<Package className="h-4 w-4" />} onClick={() => setCatalogModalOpen(true)}>
                    Add Item
                  </Button>
                )}
              </CardHeader>
              <CardContent>
                {bundle && bundle.catalog.length > 0 ? (
                  <div className="space-y-2 text-xs">
                    {bundle.catalog.map((item) => (
                      <div key={item.id} className="flex items-center justify-between py-2 border-b border-cl-border">
                        <div>
                          <div className="font-medium text-cl-text-primary">
                            <span className="font-mono text-cl-text-secondary mr-1.5">{item.sku}</span>
                            {item.name}
                          </div>
                          <div className="text-[11px] text-cl-text-secondary">
                            GST {item.gstRate}% · HSN {item.hsnSacCode} ·{' '}
                            {item.kind === 'service' ? 'Service' : `${item.stockQuantity} units in stock`}
                          </div>
                        </div>
                        <span className="font-semibold tabular-nums">{formatMoney(item.unitPrice, currency)}</span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-cl-text-secondary py-6 text-center">No catalog items added yet.</p>
                )}
              </CardContent>
            </Card>

            <Card padding="md" className="lg:col-span-7">
              <CardHeader className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <CardTitle>CRM Deals & Website Studio Orders -&gt; ERP Flow</CardTitle>
                  <CardDescription>
                    Connected CRM Deals ({bundle?.deals.length ?? 0}) & Website Projects ({bundle?.webProjects.length ?? 0})
                  </CardDescription>
                </div>
                {canWrite && (
                  <Button size="sm" icon={<ShoppingBag className="h-4 w-4" />} onClick={() => setCheckoutModalOpen(true)}>
                    Process Order Checkout
                  </Button>
                )}
              </CardHeader>
              <CardContent className="space-y-4">
                {bundle && bundle.orders.length > 0 ? (
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs">
                      <thead className="bg-cl-bg text-cl-text-secondary">
                        <tr>
                          <th className="text-left px-3 py-2">Order #</th>
                          <th className="text-left px-3 py-2">Source</th>
                          <th className="text-left px-3 py-2">Customer</th>
                          <th className="text-left px-3 py-2">Status</th>
                          <th className="text-right px-3 py-2">Total</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-cl-border">
                        {bundle.orders.map((ord) => (
                          <tr key={ord.id}>
                            <td className="px-3 py-2 font-mono">{ord.orderNumber}</td>
                            <td className="px-3 py-2 capitalize">{ord.source.replace('_', ' ')}</td>
                            <td className="px-3 py-2">{ord.customerName}</td>
                            <td className="px-3 py-2">
                              <Badge variant="success">{ord.status}</Badge>
                            </td>
                            <td className="px-3 py-2 text-right font-semibold tabular-nums">
                              {formatMoney(ord.totalAmount, currency)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <p className="text-xs text-cl-text-secondary py-6 text-center">
                    No ERP orders processed yet. Add a catalog item and convert a CRM deal or record a website order.
                  </p>
                )}

                {bundle && bundle.auditLogs.length > 0 && (
                  <div className="border-t border-cl-border pt-3 space-y-1.5">
                    <p className="text-xs font-semibold flex items-center gap-1.5 text-cl-text-primary">
                      <FileText className="h-3.5 w-3.5" />
                      Recent Finance Audit Trail
                    </p>
                    {bundle.auditLogs.slice(0, 5).map((log) => (
                      <div key={log.id} className="flex justify-between text-[11px] text-cl-text-secondary">
                        <span>{log.summary}</span>
                        <span className="font-mono">{log.action}</span>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        )}

        {tab === 'reports' && (
          <FinanceReportsTab
            key={`${bundle?.settings?.id ?? 'none'}-${bundle?.settings?.updatedAt?.getTime() ?? 0}`}
            organizationId={organizationId}
            workspaceId={workspaceId}
            actorId={actorId}
            canManage={canManage}
            settings={bundle?.settings ?? null}
            summary={summary}
            invoices={bundle?.invoices ?? []}
            expenses={bundle?.expenses ?? []}
            payments={bundle?.payments ?? []}
            journals={bundle?.journals ?? []}
            startDate={dateBounds.startDate}
            endDate={dateBounds.endDate}
            onSavedSettings={(updated) =>
              setBundle((prev) => (prev ? { ...prev, settings: updated } : prev))
            }
          />
        )}

        {/* Modular Modals */}
        <InvoiceEditorDialog
          key={editingInvoice?.id ?? (invoiceModalOpen ? 'new-inv-open' : 'new-inv-closed')}
          open={invoiceModalOpen}
          onClose={() => setInvoiceModalOpen(false)}
          editingInvoice={editingInvoice}
          organizationId={organizationId}
          workspaceId={workspaceId}
          actorId={actorId}
          settings={bundle?.settings ?? null}
          contacts={bundle?.contacts ?? []}
          catalog={bundle?.catalog ?? []}
          onSaved={refreshData}
        />

        <CreditNoteDialog
          key={creditNoteInvoice?.id ?? 'cn-closed'}
          invoice={creditNoteInvoice}
          onClose={() => setCreditNoteInvoice(null)}
          organizationId={organizationId}
          workspaceId={workspaceId}
          actorId={actorId}
          currency={currency}
          onIssued={refreshData}
        />

        <RecordPaymentDialog
          key={`${payInvoiceTarget?.id ?? 'none'}-${payExpenseTarget?.id ?? 'none'}-${paymentModalOpen}`}
          open={paymentModalOpen}
          onClose={() => setPaymentModalOpen(false)}
          preselectedInvoice={payInvoiceTarget}
          preselectedExpense={payExpenseTarget}
          organizationId={organizationId}
          workspaceId={workspaceId}
          actorId={actorId}
          onRecorded={refreshData}
        />

        <CreateExpenseDialog
          key={expenseModalOpen ? 'exp-open' : 'exp-closed'}
          open={expenseModalOpen}
          onClose={() => setExpenseModalOpen(false)}
          organizationId={organizationId}
          workspaceId={workspaceId}
          actorId={actorId}
          onCreated={refreshData}
        />

        <NewAccountDialog
          open={accountModalOpen}
          onClose={() => setAccountModalOpen(false)}
          organizationId={organizationId}
          workspaceId={workspaceId}
          actorId={actorId}
          onCreated={refreshData}
        />

        <JournalEntryDialog
          key={journalModalOpen ? 'je-open' : 'je-closed'}
          open={journalModalOpen}
          onClose={() => setJournalModalOpen(false)}
          organizationId={organizationId}
          workspaceId={workspaceId}
          actorId={actorId}
          accounts={bundle?.accounts ?? []}
          currency={currency}
          onCreated={refreshData}
        />

        <ReverseJournalDialog
          key={reverseTarget?.id ?? 'rev-closed'}
          entry={reverseTarget}
          onClose={() => setReverseTarget(null)}
          actorId={actorId}
          onReversed={refreshData}
        />

        <CatalogItemDialog
          open={catalogModalOpen}
          onClose={() => setCatalogModalOpen(false)}
          organizationId={organizationId}
          workspaceId={workspaceId}
          actorId={actorId}
          onCreated={refreshData}
        />

        <ErpCheckoutDialog
          key={checkoutModalOpen ? 'erp-open' : 'erp-closed'}
          open={checkoutModalOpen}
          onClose={() => setCheckoutModalOpen(false)}
          organizationId={organizationId}
          workspaceId={workspaceId}
          actorId={actorId}
          settings={bundle?.settings ?? null}
          catalog={bundle?.catalog ?? []}
          contacts={bundle?.contacts ?? []}
          deals={bundle?.deals ?? []}
          onCompleted={refreshData}
        />
      </div>
    </PlatformShell>
  );
}
