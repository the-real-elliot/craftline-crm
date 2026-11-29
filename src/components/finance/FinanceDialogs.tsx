'use client';

import { useId, useMemo, useState } from 'react';
import { Plus, Trash2, Upload } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { useToast } from '@/components/feedback/toast';
import {
  calculateInvoiceTotals,
  formatMoney,
  roundMoney,
  validateBalancedJournalLines,
} from '@/lib/finance/accounting-core';
import {
  createChartAccount,
  createErpCatalogItem,
  createExpenseEntry,
  createManualJournalEntry,
  issueCreditNoteForInvoice,
  recordErpOrderCheckout,
  recordPaymentTransaction,
  reversePostedJournalEntry,
  saveOrIssueInvoice,
} from '@/lib/services/finance-service';
import type { CrmContact, CrmDeal } from '@/lib/types/crm';
import type {
  ChartOfAccount,
  ErpCatalogItem,
  ErpOrder,
  ExpenseCategory,
  FinanceAccountType,
  FinanceExpense,
  FinanceInvoice,
  FinanceSettings,
  JournalEntry,
  JournalLine,
  PaymentDirection,
  PaymentMethod,
  TaxMode,
} from '@/lib/types/finance';
import {
  EXPENSE_CATEGORY_OPTIONS,
  GST_RATE_OPTIONS,
  PAYMENT_METHOD_OPTIONS,
  readFileAsSparkDataUrl,
} from './FinanceShared';

const TODAY_STR = () => new Date().toISOString().slice(0, 10);
const FUTURE_STR = (days: number) =>
  new Date(new Date().getTime() + days * 86_400_000).toISOString().slice(0, 10);

export function NewAccountDialog({
  open,
  onClose,
  organizationId,
  workspaceId,
  actorId,
  onCreated,
}: {
  open: boolean;
  onClose: () => void;
  organizationId: string;
  workspaceId: string;
  actorId: string;
  onCreated: () => Promise<void>;
}) {
  const { addToast } = useToast();
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [accountType, setAccountType] = useState<FinanceAccountType>('asset');
  const [category, setCategory] = useState('Current Asset');
  const [openingBalance, setOpeningBalance] = useState('0');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await createChartAccount({
        organizationId,
        workspaceId,
        code,
        name,
        accountType,
        category,
        openingBalance: Number(openingBalance) || 0,
        actorId,
      });
      addToast('success', 'Ledger account created.');
      await onCreated();
      onClose();
    } catch (err) {
      addToast('error', err instanceof Error ? err.message : 'Unable to create account.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onClose={onClose} title="Create Ledger Account" maxWidth="sm">
      <form onSubmit={handleSubmit} className="space-y-3">
        <div className="grid grid-cols-2 gap-3">
          <Input
            label="Account Code"
            value={code}
            onChange={(e) => setCode(e.target.value)}
            placeholder="1050"
            required
          />
          <Select
            label="Account Type"
            value={accountType}
            onChange={(e) => setAccountType(e.target.value as FinanceAccountType)}
            options={[
              { value: 'asset', label: 'Asset' },
              { value: 'liability', label: 'Liability' },
              { value: 'equity', label: 'Equity' },
              { value: 'revenue', label: 'Revenue' },
              { value: 'expense', label: 'Expense' },
            ]}
          />
        </div>
        <Input
          label="Account Name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="HDFC Current Account"
          required
        />
        <div className="grid grid-cols-2 gap-3">
          <Input
            label="Category"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            placeholder="Current Asset"
          />
          <Input
            label="Opening Balance"
            type="number"
            step="0.01"
            value={openingBalance}
            onChange={(e) => setOpeningBalance(e.target.value)}
          />
        </div>
        <div className="flex justify-end gap-2 pt-2">
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" loading={submitting}>
            Save Account
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

export function JournalEntryDialog({
  open,
  onClose,
  organizationId,
  workspaceId,
  actorId,
  accounts,
  currency,
  onCreated,
}: {
  open: boolean;
  onClose: () => void;
  organizationId: string;
  workspaceId: string;
  actorId: string;
  accounts: ChartOfAccount[];
  currency: string;
  onCreated: () => Promise<void>;
}) {
  const { addToast } = useToast();
  const [entryDate, setEntryDate] = useState(TODAY_STR());
  const [description, setDescription] = useState('');
  const [lines, setLines] = useState<Array<{ code: string; debit: string; credit: string; memo: string }>>([
    { code: accounts[0]?.code ?? '1010', debit: '0', credit: '0', memo: '' },
    { code: accounts[1]?.code ?? '3000', debit: '0', credit: '0', memo: '' },
  ]);
  const [submitting, setSubmitting] = useState(false);

  const mappedLines: JournalLine[] = useMemo(
    () =>
      lines.map((row) => {
        const acc = accounts.find((a) => a.code === row.code);
        return {
          accountId: acc?.id ?? `${workspaceId}_${row.code}`,
          accountCode: acc?.code ?? row.code,
          accountName: acc?.name ?? row.code,
          accountType: acc?.accountType ?? 'asset',
          debit: roundMoney(Number(row.debit) || 0),
          credit: roundMoney(Number(row.credit) || 0),
          memo: row.memo,
        };
      }),
    [lines, accounts, workspaceId]
  );

  const balanceCheck = useMemo(() => validateBalancedJournalLines(mappedLines), [mappedLines]);

  const submitEntry = async (status: 'draft' | 'posted') => {
    setSubmitting(true);
    try {
      await createManualJournalEntry({
        organizationId,
        workspaceId,
        entryDate,
        description,
        status,
        lines: mappedLines,
        actorId,
      });
      addToast('success', status === 'posted' ? 'Journal entry posted to ledger.' : 'Journal draft saved.');
      await onCreated();
      onClose();
    } catch (err) {
      addToast('error', err instanceof Error ? err.message : 'Unable to save journal entry.');
    } finally {
      setSubmitting(false);
    }
  };

  const accountOptions = accounts.map((a) => ({
    value: a.code,
    label: `${a.code} — ${a.name}`,
  }));

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="New Double-Entry Journal"
      description="Posted entries are immutable; use compensating reversal entries for corrections."
      maxWidth="lg"
    >
      <div className="space-y-4 max-h-[75vh] overflow-y-auto pr-1">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <Input
            label="Entry Date"
            type="date"
            value={entryDate}
            onChange={(e) => setEntryDate(e.target.value)}
          />
          <div className="sm:col-span-2">
            <Input
              label="Description"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Owner capital infusion / accrual adjustment"
            />
          </div>
        </div>

        <div className="space-y-2">
          {lines.map((row, idx) => (
            <div key={idx} className="grid grid-cols-12 gap-2 items-end">
              <div className="col-span-5">
                <Select
                  label={idx === 0 ? 'Account' : undefined}
                  value={row.code}
                  onChange={(e) =>
                    setLines((prev) =>
                      prev.map((r, i) => (i === idx ? { ...r, code: e.target.value } : r))
                    )
                  }
                  options={accountOptions}
                />
              </div>
              <div className="col-span-2">
                <Input
                  label={idx === 0 ? 'Debit' : undefined}
                  type="number"
                  step="0.01"
                  value={row.debit}
                  onChange={(e) =>
                    setLines((prev) =>
                      prev.map((r, i) => (i === idx ? { ...r, debit: e.target.value } : r))
                    )
                  }
                />
              </div>
              <div className="col-span-2">
                <Input
                  label={idx === 0 ? 'Credit' : undefined}
                  type="number"
                  step="0.01"
                  value={row.credit}
                  onChange={(e) =>
                    setLines((prev) =>
                      prev.map((r, i) => (i === idx ? { ...r, credit: e.target.value } : r))
                    )
                  }
                />
              </div>
              <div className="col-span-2">
                <Input
                  label={idx === 0 ? 'Memo' : undefined}
                  value={row.memo}
                  onChange={(e) =>
                    setLines((prev) =>
                      prev.map((r, i) => (i === idx ? { ...r, memo: e.target.value } : r))
                    )
                  }
                />
              </div>
              <div className="col-span-1 flex justify-end">
                <Button
                  variant="ghost"
                  size="sm"
                  disabled={lines.length <= 2}
                  onClick={() => setLines((prev) => prev.filter((_, i) => i !== idx))}
                  aria-label="Remove line"
                >
                  <Trash2 className="h-4 w-4 text-cl-error" />
                </Button>
              </div>
            </div>
          ))}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <Button
            variant="outline"
            size="sm"
            icon={<Plus className="h-3.5 w-3.5" />}
            onClick={() =>
              setLines((prev) => [
                ...prev,
                { code: accounts[0]?.code ?? '1010', debit: '0', credit: '0', memo: '' },
              ])
            }
          >
            Add Line
          </Button>
          <div className="flex items-center gap-3 text-xs">
            <span>
              Dr: <strong>{formatMoney(balanceCheck.totalDebit, currency)}</strong> · Cr:{' '}
              <strong>{formatMoney(balanceCheck.totalCredit, currency)}</strong>
            </span>
            <Badge variant={balanceCheck.valid ? 'success' : 'error'}>
              {balanceCheck.valid ? 'Balanced' : balanceCheck.error ?? 'Unbalanced'}
            </Badge>
          </div>
        </div>

        <div className="flex justify-end gap-2 pt-2 border-t border-cl-border">
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="secondary" loading={submitting} onClick={() => void submitEntry('draft')}>
            Save Draft
          </Button>
          <Button
            loading={submitting}
            disabled={!balanceCheck.valid}
            onClick={() => void submitEntry('posted')}
          >
            Post Journal
          </Button>
        </div>
      </div>
    </Dialog>
  );
}

export function ReverseJournalDialog({
  entry,
  onClose,
  actorId,
  onReversed,
}: {
  entry: JournalEntry | null;
  onClose: () => void;
  actorId: string;
  onReversed: () => Promise<void>;
}) {
  const { addToast } = useToast();
  const [reason, setReason] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleReverse = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!entry) return;
    setSubmitting(true);
    try {
      await reversePostedJournalEntry({ entry, reason, actorId });
      addToast('success', `Reversal entry posted for ${entry.entryNumber}.`);
      await onReversed();
      onClose();
    } catch (err) {
      addToast('error', err instanceof Error ? err.message : 'Unable to reverse entry.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog
      open={Boolean(entry)}
      onClose={onClose}
      title={`Reverse ${entry?.entryNumber ?? 'Journal Entry'}`}
      description="Posted entries cannot be deleted. This creates an immutable compensating reversal entry."
      maxWidth="sm"
    >
      <form onSubmit={handleReverse} className="space-y-3">
        <Textarea
          label="Audit Reason for Reversal"
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder="Correction of duplicate accrual or wrong customer allocation"
          required
        />
        <div className="flex justify-end gap-2 pt-2">
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" variant="danger" loading={submitting}>
            Create Reversal
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

interface RawLineState {
  id: string;
  catalogItemId?: string | null;
  description: string;
  hsnSacCode: string;
  quantity: string;
  unitPrice: string;
  discountPercent: string;
  gstRate: string;
}

export function InvoiceEditorDialog({
  open,
  onClose,
  editingInvoice,
  organizationId,
  workspaceId,
  actorId,
  settings,
  contacts,
  catalog,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  editingInvoice: FinanceInvoice | null;
  organizationId: string;
  workspaceId: string;
  actorId: string;
  settings: FinanceSettings | null;
  contacts: CrmContact[];
  catalog: ErpCatalogItem[];
  onSaved: () => Promise<void>;
}) {
  const { addToast } = useToast();
  const invReactId = useId().replace(/[^a-zA-Z0-9]/g, '').toUpperCase().slice(0, 5) || '1001';
  const defaultPrefix = settings?.invoicePrefix ?? 'INV';
  const defaultState = settings?.stateCode ?? 'KA';
  const defaultCurrency = settings?.currency ?? 'INR';

  const [invoiceNumber, setInvoiceNumber] = useState(
    editingInvoice?.invoiceNumber ?? `${defaultPrefix}-${invReactId}`
  );
  const [customerId, setCustomerId] = useState(editingInvoice?.customerId ?? '');
  const [customerName, setCustomerName] = useState(editingInvoice?.customerName ?? '');
  const [customerEmail, setCustomerEmail] = useState(editingInvoice?.customerEmail ?? '');
  const [customerGstin, setCustomerGstin] = useState(editingInvoice?.customerGstin ?? '');
  const [customerStateCode, setCustomerStateCode] = useState(
    editingInvoice?.customerStateCode ?? defaultState
  );
  const [issueDate, setIssueDate] = useState(editingInvoice?.issueDate ?? TODAY_STR());
  const [dueDate, setDueDate] = useState(
    editingInvoice?.dueDate ?? FUTURE_STR(14)
  );
  const [paymentTerms, setPaymentTerms] = useState(editingInvoice?.paymentTerms ?? 'Net 15');
  const [taxMode, setTaxMode] = useState<TaxMode>(
    editingInvoice?.taxMode ?? settings?.defaultTaxMode ?? 'exclusive'
  );
  const [recurringEnabled, setRecurringEnabled] = useState(
    editingInvoice?.recurringEnabled ?? false
  );
  const [recurringFrequency, setRecurringFrequency] = useState<
    'none' | 'weekly' | 'monthly' | 'quarterly'
  >(editingInvoice?.recurringFrequency ?? 'none');
  const [nextRecurringDate, setNextRecurringDate] = useState(
    editingInvoice?.nextRecurringDate ?? ''
  );
  const [portalVisible, setPortalVisible] = useState(editingInvoice?.portalVisible ?? true);
  const [notes, setNotes] = useState(editingInvoice?.notes ?? '');
  const [items, setItems] = useState<RawLineState[]>(
    editingInvoice?.lineItems.length
      ? editingInvoice.lineItems.map((l) => ({
          id: l.id,
          catalogItemId: l.catalogItemId ?? null,
          description: l.description,
          hsnSacCode: l.hsnSacCode,
          quantity: String(l.quantity),
          unitPrice: String(l.unitPrice),
          discountPercent: String(l.discountPercent),
          gstRate: String(l.gstRate),
        }))
      : [
          {
            id: 'line-1',
            catalogItemId: null,
            description: 'Consulting / Product Deliverable',
            hsnSacCode: '9983',
            quantity: '1',
            unitPrice: '5000',
            discountPercent: '0',
            gstRate: String(settings?.defaultGstRate ?? 18),
          },
        ]
  );
  const [submitting, setSubmitting] = useState(false);

  const preview = useMemo(
    () =>
      calculateInvoiceTotals({
        rawItems: items.map((l) => ({
          id: l.id,
          catalogItemId: l.catalogItemId ?? null,
          description: l.description,
          hsnSacCode: l.hsnSacCode,
          quantity: Number(l.quantity) || 0,
          unitPrice: Number(l.unitPrice) || 0,
          discountPercent: Number(l.discountPercent) || 0,
          gstRate: Number(l.gstRate) || 0,
        })),
        taxMode,
        workspaceStateCode: defaultState,
        customerStateCode,
      }),
    [items, taxMode, defaultState, customerStateCode]
  );

  const handlePickContact = (contactId: string) => {
    setCustomerId(contactId);
    const match = contacts.find((c) => c.id === contactId);
    if (match) {
      setCustomerName(match.company ? `${match.fullName} (${match.company})` : match.fullName);
      setCustomerEmail(match.email);
    }
  };

  const handlePickCatalog = (idx: number, catalogId: string) => {
    const item = catalog.find((c) => c.id === catalogId);
    if (!item) return;
    setItems((prev) =>
      prev.map((r, i) =>
        i === idx
          ? {
              ...r,
              catalogItemId: item.id,
              description: `${item.name} (${item.sku})`,
              hsnSacCode: item.hsnSacCode,
              unitPrice: String(item.unitPrice),
              gstRate: String(item.gstRate),
            }
          : r
      )
    );
  };

  const handleSave = async (status: 'draft' | 'sent') => {
    setSubmitting(true);
    try {
      await saveOrIssueInvoice({
        existingId: editingInvoice?.id,
        organizationId,
        workspaceId,
        invoiceNumber,
        customerId: customerId || customerEmail || 'walkin',
        customerName: customerName || 'Walk-in Customer',
        customerEmail,
        customerGstin,
        customerStateCode,
        workspaceStateCode: defaultState,
        status,
        issueDate,
        dueDate,
        paymentTerms,
        taxMode,
        currency: defaultCurrency,
        rawItems: items.map((l) => ({
          id: l.id,
          catalogItemId: l.catalogItemId ?? null,
          description: l.description,
          hsnSacCode: l.hsnSacCode,
          quantity: Number(l.quantity) || 0,
          unitPrice: Number(l.unitPrice) || 0,
          discountPercent: Number(l.discountPercent) || 0,
          gstRate: Number(l.gstRate) || 0,
        })),
        recurringEnabled,
        recurringFrequency: recurringEnabled ? recurringFrequency : 'none',
        nextRecurringDate,
        portalVisible,
        notes,
        actorId,
      });
      addToast('success', status === 'sent' ? 'Invoice issued and posted to ledger.' : 'Invoice draft saved.');
      await onSaved();
      onClose();
    } catch (err) {
      addToast('error', err instanceof Error ? err.message : 'Unable to save invoice.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={editingInvoice ? `Edit ${editingInvoice.invoiceNumber}` : 'Create Tax Invoice'}
      description="Issuing posts balanced AR/Revenue/GST Output entries directly to the double-entry ledger."
      maxWidth="lg"
    >
      <div className="space-y-4 max-h-[76vh] overflow-y-auto pr-1">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <Input
            label="Invoice Number"
            value={invoiceNumber}
            onChange={(e) => setInvoiceNumber(e.target.value)}
          />
          <Select
            label="CRM Customer"
            value={customerId}
            onChange={(e) => handlePickContact(e.target.value)}
            options={[
              { value: '', label: 'Manual / Custom Customer' },
              ...contacts.map((c) => ({
                value: c.id,
                label: `${c.fullName}${c.email ? ` (${c.email})` : ''}`,
              })),
            ]}
          />
          <Select
            label="Tax Mode"
            value={taxMode}
            onChange={(e) => setTaxMode(e.target.value as TaxMode)}
            options={[
              { value: 'exclusive', label: 'Tax Exclusive' },
              { value: 'inclusive', label: 'Tax Inclusive' },
            ]}
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
          <Input
            label="Customer Name"
            value={customerName}
            onChange={(e) => setCustomerName(e.target.value)}
            required
          />
          <Input
            label="Customer Email"
            value={customerEmail}
            onChange={(e) => setCustomerEmail(e.target.value)}
          />
          <Input
            label="Customer GSTIN"
            value={customerGstin}
            onChange={(e) => setCustomerGstin(e.target.value.toUpperCase())}
            placeholder="Optional 15-char GSTIN"
            maxLength={15}
          />
          <Input
            label="Place of Supply State"
            value={customerStateCode}
            onChange={(e) => setCustomerStateCode(e.target.value.toUpperCase())}
            placeholder="KA"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <Input label="Issue Date" type="date" value={issueDate} onChange={(e) => setIssueDate(e.target.value)} />
          <Input label="Due Date" type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
          <Input label="Payment Terms" value={paymentTerms} onChange={(e) => setPaymentTerms(e.target.value)} />
        </div>

        <div className="space-y-2 border-t border-b border-cl-border py-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wide text-cl-text-secondary">
              Line Items
            </span>
            <Button
              variant="outline"
              size="sm"
              icon={<Plus className="h-3.5 w-3.5" />}
              onClick={() =>
                setItems((prev) => [
                  ...prev,
                  {
                    id: `line-${Date.now()}`,
                    catalogItemId: null,
                    description: '',
                    hsnSacCode: '9983',
                    quantity: '1',
                    unitPrice: '0',
                    discountPercent: '0',
                    gstRate: String(settings?.defaultGstRate ?? 18),
                  },
                ])
              }
            >
              Add Item
            </Button>
          </div>

          {items.map((item, idx) => (
            <div key={item.id} className="grid grid-cols-12 gap-2 items-end bg-cl-bg/60 p-2 rounded-[var(--cl-radius-md)]">
              {catalog.length > 0 && (
                <div className="col-span-12 sm:col-span-3">
                  <Select
                    label={idx === 0 ? 'Catalog Fill' : undefined}
                    value={item.catalogItemId ?? ''}
                    onChange={(e) => handlePickCatalog(idx, e.target.value)}
                    options={[
                      { value: '', label: 'Custom line' },
                      ...catalog.map((c) => ({ value: c.id, label: `${c.sku} — ${c.name}` })),
                    ]}
                  />
                </div>
              )}
              <div className={catalog.length > 0 ? 'col-span-12 sm:col-span-3' : 'col-span-12 sm:col-span-4'}>
                <Input
                  label={idx === 0 ? 'Description' : undefined}
                  value={item.description}
                  onChange={(e) =>
                    setItems((prev) =>
                      prev.map((r, i) => (i === idx ? { ...r, description: e.target.value } : r))
                    )
                  }
                />
              </div>
              <div className="col-span-4 sm:col-span-1">
                <Input
                  label={idx === 0 ? 'Qty' : undefined}
                  type="number"
                  min="1"
                  value={item.quantity}
                  onChange={(e) =>
                    setItems((prev) =>
                      prev.map((r, i) => (i === idx ? { ...r, quantity: e.target.value } : r))
                    )
                  }
                />
              </div>
              <div className="col-span-4 sm:col-span-2">
                <Input
                  label={idx === 0 ? 'Price' : undefined}
                  type="number"
                  step="0.01"
                  value={item.unitPrice}
                  onChange={(e) =>
                    setItems((prev) =>
                      prev.map((r, i) => (i === idx ? { ...r, unitPrice: e.target.value } : r))
                    )
                  }
                />
              </div>
              <div className="col-span-4 sm:col-span-1">
                <Input
                  label={idx === 0 ? 'Disc%' : undefined}
                  type="number"
                  value={item.discountPercent}
                  onChange={(e) =>
                    setItems((prev) =>
                      prev.map((r, i) => (i === idx ? { ...r, discountPercent: e.target.value } : r))
                    )
                  }
                />
              </div>
              <div className="col-span-9 sm:col-span-1">
                <Select
                  label={idx === 0 ? 'GST' : undefined}
                  value={item.gstRate}
                  onChange={(e) =>
                    setItems((prev) =>
                      prev.map((r, i) => (i === idx ? { ...r, gstRate: e.target.value } : r))
                    )
                  }
                  options={GST_RATE_OPTIONS}
                />
              </div>
              <div className="col-span-3 sm:col-span-1 flex justify-end">
                <Button
                  variant="ghost"
                  size="sm"
                  disabled={items.length <= 1}
                  onClick={() => setItems((prev) => prev.filter((_, i) => i !== idx))}
                >
                  <Trash2 className="h-4 w-4 text-cl-error" />
                </Button>
              </div>
            </div>
          ))}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-start">
          <div className="space-y-2 text-xs">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={portalVisible}
                onChange={(e) => setPortalVisible(e.target.checked)}
              />
              <span>Visible in Client Portal for this customer</span>
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={recurringEnabled}
                onChange={(e) => setRecurringEnabled(e.target.checked)}
              />
              <span>Save recurring schedule metadata (manual issue reminder)</span>
            </label>
            {recurringEnabled && (
              <div className="grid grid-cols-2 gap-2 pt-1">
                <Select
                  value={recurringFrequency}
                  onChange={(e) =>
                    setRecurringFrequency(e.target.value as 'none' | 'weekly' | 'monthly' | 'quarterly')
                  }
                  options={[
                    { value: 'weekly', label: 'Weekly' },
                    { value: 'monthly', label: 'Monthly' },
                    { value: 'quarterly', label: 'Quarterly' },
                  ]}
                />
                <Input
                  type="date"
                  value={nextRecurringDate}
                  onChange={(e) => setNextRecurringDate(e.target.value)}
                />
              </div>
            )}
            <Textarea
              label="Invoice Notes"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Terms, delivery ref, or thank you note"
            />
          </div>

          <div className="rounded-[var(--cl-radius-md)] border border-cl-border bg-cl-bg p-3 space-y-1.5 text-xs">
            <div className="flex justify-between">
              <span className="text-cl-text-secondary">Taxable Value</span>
              <span className="tabular-nums">{formatMoney(preview.taxableTotal, defaultCurrency)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-cl-text-secondary">CGST + SGST</span>
              <span className="tabular-nums">
                {formatMoney(preview.cgstTotal + preview.sgstTotal, defaultCurrency)}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-cl-text-secondary">IGST (Inter-state)</span>
              <span className="tabular-nums">{formatMoney(preview.igstTotal, defaultCurrency)}</span>
            </div>
            <div className="flex justify-between pt-1.5 border-t border-cl-border text-sm font-semibold">
              <span>Grand Total</span>
              <span className="tabular-nums">{formatMoney(preview.totalAmount, defaultCurrency)}</span>
            </div>
          </div>
        </div>

        <div className="flex justify-end gap-2 pt-2 border-t border-cl-border">
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="secondary" loading={submitting} onClick={() => void handleSave('draft')}>
            Save Draft
          </Button>
          <Button loading={submitting} onClick={() => void handleSave('sent')}>
            Issue & Post to Ledger
          </Button>
        </div>
      </div>
    </Dialog>
  );
}

export function CreditNoteDialog({
  invoice,
  onClose,
  organizationId,
  workspaceId,
  actorId,
  currency,
  onIssued,
}: {
  invoice: FinanceInvoice | null;
  onClose: () => void;
  organizationId: string;
  workspaceId: string;
  actorId: string;
  currency: string;
  onIssued: () => Promise<void>;
}) {
  const { addToast } = useToast();
  const [subtotal, setSubtotal] = useState(
    invoice ? String(roundMoney(invoice.balanceDue / (1 + (invoice.taxTotal > 0 && invoice.taxableTotal > 0 ? invoice.taxTotal / invoice.taxableTotal : 0)))) : '0'
  );
  const [taxTotal, setTaxTotal] = useState(invoice ? String(roundMoney(Math.min(invoice.taxTotal, invoice.balanceDue))) : '0');
  const [reason, setReason] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!invoice) return;
    setSubmitting(true);
    try {
      await issueCreditNoteForInvoice({
        organizationId,
        workspaceId,
        invoice,
        subtotal: Number(subtotal) || 0,
        taxTotal: Number(taxTotal) || 0,
        reason,
        actorId,
      });
      addToast('success', 'Credit note issued and applied.');
      await onIssued();
      onClose();
    } catch (err) {
      addToast('error', err instanceof Error ? err.message : 'Unable to issue credit note.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog
      open={Boolean(invoice)}
      onClose={onClose}
      title={`Issue Credit Note for ${invoice?.invoiceNumber ?? ''}`}
      description={invoice ? `Max remaining invoice balance: ${formatMoney(invoice.balanceDue, currency)}` : undefined}
      maxWidth="sm"
    >
      <form onSubmit={handleSubmit} className="space-y-3">
        <div className="grid grid-cols-2 gap-3">
          <Input
            label="Taxable Reduction"
            type="number"
            step="0.01"
            value={subtotal}
            onChange={(e) => setSubtotal(e.target.value)}
            required
          />
          <Input
            label="GST Tax Reversal"
            type="number"
            step="0.01"
            value={taxTotal}
            onChange={(e) => setTaxTotal(e.target.value)}
            required
          />
        </div>
        <Textarea
          label="Credit Note Reason"
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder="Partial service adjustment / scope reduction"
          required
        />
        <div className="flex justify-end gap-2 pt-2">
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" loading={submitting}>
            Issue Credit Note
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

export function RecordPaymentDialog({
  open,
  onClose,
  preselectedInvoice,
  preselectedExpense,
  organizationId,
  workspaceId,
  actorId,
  onRecorded,
}: {
  open: boolean;
  onClose: () => void;
  preselectedInvoice: FinanceInvoice | null;
  preselectedExpense: FinanceExpense | null;
  organizationId: string;
  workspaceId: string;
  actorId: string;
  onRecorded: () => Promise<void>;
}) {
  const { addToast } = useToast();
  const [direction, setDirection] = useState<PaymentDirection>(
    preselectedExpense ? 'outbound' : 'inbound'
  );
  const [entityName, setEntityName] = useState(
    preselectedInvoice?.customerName ?? preselectedExpense?.vendorName ?? ''
  );
  const [amount, setAmount] = useState(
    preselectedInvoice
      ? String(preselectedInvoice.balanceDue)
      : preselectedExpense
        ? String(preselectedExpense.totalAmount)
        : ''
  );
  const payReactId = useId().replace(/[^a-zA-Z0-9]/g, '').toLowerCase() || '1';
  const [paymentDate, setPaymentDate] = useState(TODAY_STR());
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('bank_transfer');
  const [referenceNumber, setReferenceNumber] = useState('');
  const [idempotencyKey, setIdempotencyKey] = useState(`pay-${payReactId}`);
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await recordPaymentTransaction({
        organizationId,
        workspaceId,
        direction,
        entityType: direction === 'outbound' ? 'vendor' : 'customer',
        entityId:
          preselectedInvoice?.customerId ??
          preselectedExpense?.vendorId ??
          entityName.toLowerCase().replace(/[^a-z0-9]/g, '_'),
        entityName: entityName || 'Direct Counterparty',
        invoiceId: preselectedInvoice?.id ?? null,
        expenseId: preselectedExpense?.id ?? null,
        amount: Number(amount) || 0,
        paymentDate,
        paymentMethod,
        referenceNumber,
        idempotencyKey,
        notes,
        actorId,
      });
      addToast('success', 'Payment recorded and posted to ledger.');
      await onRecorded();
      onClose();
    } catch (err) {
      addToast('error', err instanceof Error ? err.message : 'Unable to record payment.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Record Payment Transaction"
      description="Recorded as a manual finance entry with deterministic idempotency. Never store raw card PAN or CVV."
      maxWidth="md"
    >
      <form onSubmit={handleSubmit} className="space-y-3">
        <div className="grid grid-cols-2 gap-3">
          <Select
            label="Direction"
            value={direction}
            onChange={(e) => setDirection(e.target.value as PaymentDirection)}
            disabled={Boolean(preselectedInvoice || preselectedExpense)}
            options={[
              { value: 'inbound', label: 'Inbound (Customer Receipt)' },
              { value: 'outbound', label: 'Outbound (Vendor Payout)' },
              { value: 'refund', label: 'Refund to Customer' },
            ]}
          />
          <Input
            label="Payment Date"
            type="date"
            value={paymentDate}
            onChange={(e) => setPaymentDate(e.target.value)}
            required
          />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Input
            label="Counterparty Name"
            value={entityName}
            onChange={(e) => setEntityName(e.target.value)}
            required
          />
          <Input
            label="Amount"
            type="number"
            step="0.01"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            required
          />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Select
            label="Payment Method"
            value={paymentMethod}
            onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
            options={PAYMENT_METHOD_OPTIONS}
          />
          <Input
            label="UTR / Gateway Ref"
            value={referenceNumber}
            onChange={(e) => setReferenceNumber(e.target.value)}
            placeholder="UTR9981204 / UPI ref (NO card #)"
          />
        </div>
        <Input
          label="Idempotency Key"
          value={idempotencyKey}
          onChange={(e) => setIdempotencyKey(e.target.value)}
          hint="Unique per settlement to guarantee retry safety"
        />
        <Textarea label="Notes" value={notes} onChange={(e) => setNotes(e.target.value)} />
        <div className="flex justify-end gap-2 pt-2">
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" loading={submitting}>
            Post Payment
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

export function CreateExpenseDialog({
  open,
  onClose,
  organizationId,
  workspaceId,
  actorId,
  onCreated,
}: {
  open: boolean;
  onClose: () => void;
  organizationId: string;
  workspaceId: string;
  actorId: string;
  onCreated: () => Promise<void>;
}) {
  const { addToast } = useToast();
  const [category, setCategory] = useState<ExpenseCategory>('software');
  const [description, setDescription] = useState('');
  const [vendorName, setVendorName] = useState('');
  const [amount, setAmount] = useState('');
  const [gstRate, setGstRate] = useState('18');
  const [expenseDate, setExpenseDate] = useState(TODAY_STR());
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('bank_transfer');
  const [hsnSacCode, setHsnSacCode] = useState('9983');
  const [receiptName, setReceiptName] = useState('');
  const [receiptDataOrUrl, setReceiptDataOrUrl] = useState('');
  const [receiptMimeType, setReceiptMimeType] = useState('');
  const [receiptSizeBytes, setReceiptSizeBytes] = useState(0);
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleReceiptFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const processed = await readFileAsSparkDataUrl(file);
      setReceiptName(file.name);
      setReceiptDataOrUrl(processed.dataUrl);
      setReceiptMimeType(processed.mimeType);
      setReceiptSizeBytes(processed.sizeBytes);
      addToast('success', `Receipt ready (${Math.round(processed.sizeBytes / 1024)} KB).`);
    } catch (err) {
      addToast('error', err instanceof Error ? err.message : 'Unable to process receipt file.');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await createExpenseEntry({
        organizationId,
        workspaceId,
        category,
        description,
        vendorId: vendorName.trim().toLowerCase().replace(/[^a-z0-9]/g, '_'),
        vendorName,
        amount: Number(amount) || 0,
        gstRate: Number(gstRate) || 0,
        expenseDate,
        paymentMethod,
        hsnSacCode,
        receiptName,
        receiptDataOrUrl,
        receiptMimeType: receiptMimeType || 'application/pdf',
        receiptSizeBytes,
        notes,
        actorId,
      });
      addToast('success', 'Expense submitted for approval.');
      await onCreated();
      onClose();
    } catch (err) {
      addToast('error', err instanceof Error ? err.message : 'Unable to record expense.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Record Business Expense"
      description="Expenses require Manager/Admin/Owner approval before posting to general ledger."
      maxWidth="md"
    >
      <form onSubmit={handleSubmit} className="space-y-3 max-h-[75vh] overflow-y-auto pr-1">
        <div className="grid grid-cols-2 gap-3">
          <Select
            label="Expense Category"
            value={category}
            onChange={(e) => setCategory(e.target.value as ExpenseCategory)}
            options={EXPENSE_CATEGORY_OPTIONS}
          />
          <Input
            label="Expense Date"
            type="date"
            value={expenseDate}
            onChange={(e) => setExpenseDate(e.target.value)}
            required
          />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Input
            label="Vendor / Supplier"
            value={vendorName}
            onChange={(e) => setVendorName(e.target.value)}
            placeholder="Cloudflare / AWS / Office Landlord"
          />
          <Input
            label="Description"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            required
          />
        </div>
        <div className="grid grid-cols-3 gap-3">
          <Input
            label="Base Amount"
            type="number"
            step="0.01"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            required
          />
          <Select
            label="Input GST %"
            value={gstRate}
            onChange={(e) => setGstRate(e.target.value)}
            options={GST_RATE_OPTIONS}
          />
          <Input label="HSN/SAC" value={hsnSacCode} onChange={(e) => setHsnSacCode(e.target.value)} />
        </div>
        <Select
          label="Payment Method"
          value={paymentMethod}
          onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
          options={PAYMENT_METHOD_OPTIONS}
        />

        <div className="space-y-2 rounded-[var(--cl-radius-md)] border border-cl-border bg-cl-bg p-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-cl-text-primary">
              Receipt Attachment (Spark-safe &lt;= 480 KB or HTTPS link)
            </span>
            <label className="inline-flex items-center gap-1.5 text-xs font-medium text-cl-primary-deep cursor-pointer hover:underline">
              <Upload className="h-3.5 w-3.5" />
              <span>Upload File</span>
              <input
                type="file"
                accept="image/*,application/pdf,.csv,.txt"
                className="hidden"
                onChange={handleReceiptFile}
              />
            </label>
          </div>
          <Input
            placeholder="Or paste restricted HTTPS receipt link"
            value={receiptDataOrUrl.startsWith('data:') ? `[Embedded: ${receiptName}]` : receiptDataOrUrl}
            onChange={(e) => {
              const v = e.target.value;
              setReceiptDataOrUrl(v);
              setReceiptName('External link');
              setReceiptSizeBytes(0);
            }}
          />
        </div>

        <Textarea label="Notes" value={notes} onChange={(e) => setNotes(e.target.value)} />
        <div className="flex justify-end gap-2 pt-2">
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" loading={submitting}>
            Submit Expense
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

export function CatalogItemDialog({
  open,
  onClose,
  organizationId,
  workspaceId,
  actorId,
  onCreated,
}: {
  open: boolean;
  onClose: () => void;
  organizationId: string;
  workspaceId: string;
  actorId: string;
  onCreated: () => Promise<void>;
}) {
  const { addToast } = useToast();
  const [sku, setSku] = useState('');
  const [name, setName] = useState('');
  const [kind, setKind] = useState<'product' | 'service'>('product');
  const [hsnSacCode, setHsnSacCode] = useState('9983');
  const [unitPrice, setUnitPrice] = useState('');
  const [gstRate, setGstRate] = useState('18');
  const [stockQuantity, setStockQuantity] = useState('100');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await createErpCatalogItem({
        organizationId,
        workspaceId,
        sku,
        name,
        kind,
        hsnSacCode,
        unitPrice: Number(unitPrice) || 0,
        gstRate: Number(gstRate) || 0,
        stockQuantity: Number(stockQuantity) || 0,
        actorId,
      });
      addToast('success', 'Catalog item added.');
      await onCreated();
      onClose();
    } catch (err) {
      addToast('error', err instanceof Error ? err.message : 'Unable to add catalog item.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onClose={onClose} title="Add ERP Product or Service" maxWidth="sm">
      <form onSubmit={handleSubmit} className="space-y-3">
        <div className="grid grid-cols-2 gap-3">
          <Input label="SKU" value={sku} onChange={(e) => setSku(e.target.value)} placeholder="PRO-01" required />
          <Select
            label="Type"
            value={kind}
            onChange={(e) => setKind(e.target.value as 'product' | 'service')}
            options={[
              { value: 'product', label: 'Physical Product (Tracked Stock)' },
              { value: 'service', label: 'Service (Unlimited)' },
            ]}
          />
        </div>
        <Input label="Item Name" value={name} onChange={(e) => setName(e.target.value)} required />
        <div className="grid grid-cols-3 gap-3">
          <Input
            label="Unit Price"
            type="number"
            step="0.01"
            value={unitPrice}
            onChange={(e) => setUnitPrice(e.target.value)}
            required
          />
          <Select label="GST %" value={gstRate} onChange={(e) => setGstRate(e.target.value)} options={GST_RATE_OPTIONS} />
          <Input
            label="Stock Qty"
            type="number"
            value={stockQuantity}
            onChange={(e) => setStockQuantity(e.target.value)}
            disabled={kind === 'service'}
          />
        </div>
        <Input label="HSN / SAC Code" value={hsnSacCode} onChange={(e) => setHsnSacCode(e.target.value)} />
        <div className="flex justify-end gap-2 pt-2">
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" loading={submitting}>
            Save Item
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

export function ErpCheckoutDialog({
  open,
  onClose,
  organizationId,
  workspaceId,
  actorId,
  settings,
  catalog,
  contacts,
  deals,
  onCompleted,
}: {
  open: boolean;
  onClose: () => void;
  organizationId: string;
  workspaceId: string;
  actorId: string;
  settings: FinanceSettings | null;
  catalog: ErpCatalogItem[];
  contacts: CrmContact[];
  deals: CrmDeal[];
  onCompleted: () => Promise<void>;
}) {
  const { addToast } = useToast();
  const [source, setSource] = useState<ErpOrder['source']>('manual_erp');
  const [sourceRefId, setSourceRefId] = useState<string>('');
  const [customerId, setCustomerId] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');
  const [customerStateCode, setCustomerStateCode] = useState(settings?.stateCode ?? 'KA');
  const [catalogItemId, setCatalogItemId] = useState(catalog[0]?.id ?? '');
  const [quantity, setQuantity] = useState('1');
  const [submitting, setSubmitting] = useState(false);

  const handleDealSelect = (dealId: string) => {
    setSourceRefId(dealId);
    const deal = deals.find((d) => d.id === dealId);
    if (deal) {
      setSource('crm_deal');
      setCustomerId(deal.contactId ?? deal.accountId ?? deal.id);
      setCustomerName(deal.contactName || deal.accountName || deal.title);
    }
  };

  const handleContactSelect = (cId: string) => {
    setCustomerId(cId);
    const c = contacts.find((x) => x.id === cId);
    if (c) {
      setCustomerName(c.fullName);
      setCustomerEmail(c.email);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!catalogItemId) {
      addToast('error', 'Select an ERP catalog item first.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await recordErpOrderCheckout({
        organizationId,
        workspaceId,
        source,
        sourceRefId: sourceRefId || null,
        customerId: customerId || customerEmail || 'walkin',
        customerName: customerName || 'Customer',
        customerEmail,
        customerStateCode,
        workspaceStateCode: settings?.stateCode ?? 'KA',
        currency: settings?.currency ?? 'INR',
        items: [{ catalogItemId, quantity: Math.max(1, Number(quantity) || 1) }],
        idempotencyKey: `erp-${Date.now().toString(36)}`,
        actorId,
      });
      addToast(
        'success',
        `Order ${res.order.orderNumber} processed & Invoice ${res.invoice.invoiceNumber} posted!`
      );
      await onCompleted();
      onClose();
    } catch (err) {
      addToast('error', err instanceof Error ? err.message : 'Unable to process ERP checkout.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Process ERP Order Checkout"
      description="Atomically decrements catalog stock, generates a Tax Invoice, and posts balanced ledger entries."
      maxWidth="md"
    >
      <form onSubmit={handleSubmit} className="space-y-3">
        <div className="grid grid-cols-2 gap-3">
          <Select
            label="Order Source"
            value={source}
            onChange={(e) => setSource(e.target.value as ErpOrder['source'])}
            options={[
              { value: 'manual_erp', label: 'Manual ERP Order' },
              { value: 'crm_deal', label: 'CRM Deal Conversion' },
              { value: 'webstudio_checkout', label: 'Website Studio Storefront' },
            ]}
          />
          {deals.length > 0 && (
            <Select
              label="Link CRM Deal (Optional)"
              value={sourceRefId}
              onChange={(e) => handleDealSelect(e.target.value)}
              options={[
                { value: '', label: 'None' },
                ...deals.map((d) => ({ value: d.id, label: `${d.title} (${d.stage})` })),
              ]}
            />
          )}
        </div>

        <div className="grid grid-cols-2 gap-3">
          <Select
            label="CRM Customer"
            value={customerId}
            onChange={(e) => handleContactSelect(e.target.value)}
            options={[
              { value: '', label: 'Manual Customer' },
              ...contacts.map((c) => ({ value: c.id, label: c.fullName })),
            ]}
          />
          <Input
            label="Customer Name"
            value={customerName}
            onChange={(e) => setCustomerName(e.target.value)}
            required
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <Input label="Customer Email" value={customerEmail} onChange={(e) => setCustomerEmail(e.target.value)} />
          <Input
            label="State Code"
            value={customerStateCode}
            onChange={(e) => setCustomerStateCode(e.target.value.toUpperCase())}
          />
        </div>

        <div className="grid grid-cols-3 gap-3">
          <div className="col-span-2">
            <Select
              label="ERP Catalog Item"
              value={catalogItemId}
              onChange={(e) => setCatalogItemId(e.target.value)}
              options={catalog.map((c) => ({
                value: c.id,
                label: `${c.sku} — ${c.name} (${c.kind === 'service' ? 'Service' : `${c.stockQuantity} in stock`})`,
              }))}
            />
          </div>
          <Input
            label="Quantity"
            type="number"
            min="1"
            value={quantity}
            onChange={(e) => setQuantity(e.target.value)}
            required
          />
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" loading={submitting} disabled={catalog.length === 0}>
            Complete Order & Post
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
