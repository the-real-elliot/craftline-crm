'use client';

import { useState } from 'react';
import { AlertTriangle } from 'lucide-react';
import type { BadgeVariant } from '@/components/ui/badge';
import type {
  ExpenseCategory,
  ExpenseStatus,
  FinanceDateFilterPreset,
  FinanceStatementSummary,
  InvoiceStatus,
  PaymentMethod,
} from '@/lib/types/finance';
import { formatMoney } from '@/lib/finance/accounting-core';
import { SPARK_MAX_INLINE_DOC_BYTES } from '@/lib/portals/portal-core';

export type FinanceTab =
  | 'overview'
  | 'invoices'
  | 'expenses'
  | 'payments'
  | 'ledger'
  | 'erp'
  | 'reports';

export const FINANCE_TABS: Array<{ id: FinanceTab; label: string }> = [
  { id: 'overview', label: 'Overview' },
  { id: 'invoices', label: 'Invoices & Credit Notes' },
  { id: 'expenses', label: 'Expenses' },
  { id: 'payments', label: 'Payments' },
  { id: 'ledger', label: 'Ledger & Accounts' },
  { id: 'erp', label: 'ERP Catalog & Orders' },
  { id: 'reports', label: 'GST & Reports' },
];

export const DATE_PRESET_OPTIONS: Array<{ value: FinanceDateFilterPreset; label: string }> = [
  { value: 'this_month', label: 'This Month' },
  { value: 'prev_month', label: 'Previous Month' },
  { value: 'this_quarter', label: 'This Quarter' },
  { value: 'this_year', label: 'This Year' },
  { value: 'this_week', label: 'This Week' },
  { value: 'today', label: 'Today' },
  { value: 'custom', label: 'Custom Range' },
];

export const EXPENSE_CATEGORY_OPTIONS: Array<{ value: ExpenseCategory; label: string }> = [
  { value: 'rent', label: 'Rent & Facilities' },
  { value: 'salaries', label: 'Salaries & Payroll' },
  { value: 'marketing', label: 'Marketing & Growth' },
  { value: 'software', label: 'Software & Cloud' },
  { value: 'travel', label: 'Travel & Conveyance' },
  { value: 'equipment', label: 'Equipment & Hardware' },
  { value: 'utilities', label: 'Utilities & Telecom' },
  { value: 'office_supplies', label: 'Office Supplies' },
  { value: 'other', label: 'Other Expenses' },
];

export const PAYMENT_METHOD_OPTIONS: Array<{ value: PaymentMethod; label: string }> = [
  { value: 'bank_transfer', label: 'Bank Transfer (NEFT/RTGS/IMPS)' },
  { value: 'upi', label: 'UPI' },
  { value: 'cash', label: 'Cash' },
  { value: 'card', label: 'Card (Gateway Ref Only)' },
  { value: 'other', label: 'Other' },
];

export const GST_RATE_OPTIONS = [
  { value: '0', label: '0% (Exempt / Nil)' },
  { value: '5', label: '5% GST' },
  { value: '12', label: '12% GST' },
  { value: '18', label: '18% GST' },
  { value: '28', label: '28% GST' },
];

export function invoiceStatusVariant(status: InvoiceStatus): BadgeVariant {
  switch (status) {
    case 'paid':
      return 'success';
    case 'partially_paid':
      return 'primary';
    case 'sent':
    case 'viewed':
      return 'warning';
    case 'overdue':
    case 'cancelled':
      return 'error';
    default:
      return 'default';
  }
}

export function expenseStatusVariant(status: ExpenseStatus): BadgeVariant {
  switch (status) {
    case 'paid':
      return 'success';
    case 'approved':
      return 'primary';
    case 'rejected':
      return 'error';
    default:
      return 'warning';
  }
}

export function extractFirestorePermissionMessage(err: unknown, fallback: string): string {
  const msg = err instanceof Error ? err.message : fallback;
  if (
    msg.toLowerCase().includes('permission') ||
    msg.toLowerCase().includes('insufficient')
  ) {
    return 'Local rules in firestore.rules awaiting deployment — live Firestore reads/writes for Finance collections are blocked until firestore.rules is deployed by your project owner.';
  }
  return msg;
}

export async function readFileAsSparkDataUrl(
  file: File
): Promise<{ dataUrl: string; mimeType: string; sizeBytes: number }> {
  const mimeType = file.type || 'application/octet-stream';
  if (file.size <= SPARK_MAX_INLINE_DOC_BYTES && !mimeType.startsWith('image/')) {
    const dataUrl = await fileToDataUrl(file);
    return { dataUrl, mimeType, sizeBytes: dataUrl.length };
  }

  if (mimeType.startsWith('image/') && file.size > 300_000) {
    const compressed = await compressImageToDataUrl(file);
    return {
      dataUrl: compressed,
      mimeType: 'image/jpeg',
      sizeBytes: compressed.length,
    };
  }

  const dataUrl = await fileToDataUrl(file);
  if (dataUrl.length > SPARK_MAX_INLINE_DOC_BYTES) {
    throw new Error(
      'File exceeds Spark Free plan 480 KB inline storage limit. Compress the file or provide a secure HTTPS URL instead.'
    );
  }
  return { dataUrl, mimeType, sizeBytes: dataUrl.length };
}

function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.onerror = () => reject(new Error('Failed to read selected file.'));
    reader.readAsDataURL(file);
  });
}

function compressImageToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const objectUrl = URL.createObjectURL(file);
    img.onload = () => {
      try {
        const maxDim = 1280;
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          URL.revokeObjectURL(objectUrl);
          reject(new Error('Image canvas compression unavailable.'));
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        const compressed = canvas.toDataURL('image/jpeg', 0.72);
        URL.revokeObjectURL(objectUrl);
        if (compressed.length > SPARK_MAX_INLINE_DOC_BYTES) {
          reject(
            new Error(
              'Compressed receipt still exceeds 480 KB Spark limit. Attach an HTTPS link instead.'
            )
          );
          return;
        }
        resolve(compressed);
      } catch (err) {
        URL.revokeObjectURL(objectUrl);
        reject(err instanceof Error ? err : new Error('Failed to compress receipt image.'));
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('Unable to decode image file.'));
    };
    img.src = objectUrl;
  });
}

export function SparkNoticeBanner({ permissionError }: { permissionError: string | null }) {
  if (!permissionError) return null;
  return (
    <div
      className="flex items-start gap-3 rounded-[var(--cl-radius-md)] border border-cl-warning/40 bg-cl-warning-10/60 px-4 py-3 text-xs text-cl-text-primary"
      role="status"
    >
      <AlertTriangle className="h-4 w-4 text-cl-warning shrink-0 mt-0.5" aria-hidden="true" />
      <div className="space-y-0.5">
        <p className="font-semibold">Firestore Rules Pending Deployment</p>
        <p className="text-cl-text-secondary">{permissionError}</p>
      </div>
    </div>
  );
}

export function FinanceTrendChart({
  series,
  currency,
}: {
  series: FinanceStatementSummary['monthlySeries'];
  currency: string;
}) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const [mode, setMode] = useState<'rev_exp' | 'cash_flow'>('rev_exp');

  const maxVal = Math.max(
    1,
    ...series.flatMap((pt) =>
      mode === 'rev_exp' ? [pt.revenue, pt.expenses] : [pt.cashIn, pt.cashOut]
    )
  );

  if (series.length === 0) {
    return (
      <div className="h-52 flex flex-col items-center justify-center border border-dashed border-cl-border rounded-[var(--cl-radius-md)] text-center px-4">
        <p className="text-sm font-medium text-cl-text-primary">No financial activity yet</p>
        <p className="text-xs text-cl-text-secondary mt-1 max-w-sm">
          Posted invoices, approved expenses, and recorded payments will populate real monthly
          trends here.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-4 text-xs">
          <span className="inline-flex items-center gap-1.5 text-cl-text-primary">
            <span className="h-2.5 w-2.5 rounded-sm bg-cl-primary-deep" />
            {mode === 'rev_exp' ? 'Revenue' : 'Cash Inflow'}
          </span>
          <span className="inline-flex items-center gap-1.5 text-cl-text-secondary">
            <span className="h-2.5 w-2.5 rounded-sm bg-cl-warning" />
            {mode === 'rev_exp' ? 'Expenses' : 'Cash Outflow'}
          </span>
        </div>
        <div className="inline-flex rounded-[var(--cl-radius-md)] border border-cl-border bg-cl-bg p-0.5 text-xs">
          <button
            type="button"
            onClick={() => setMode('rev_exp')}
            className={`px-2.5 py-1 rounded-[var(--cl-radius-sm)] transition-colors cursor-pointer ${
              mode === 'rev_exp'
                ? 'bg-cl-surface text-cl-text-primary font-medium shadow-cl-sm'
                : 'text-cl-text-secondary hover:text-cl-text-primary'
            }`}
          >
            Income vs Expense
          </button>
          <button
            type="button"
            onClick={() => setMode('cash_flow')}
            className={`px-2.5 py-1 rounded-[var(--cl-radius-sm)] transition-colors cursor-pointer ${
              mode === 'cash_flow'
                ? 'bg-cl-surface text-cl-text-primary font-medium shadow-cl-sm'
                : 'text-cl-text-secondary hover:text-cl-text-primary'
            }`}
          >
            Cash Flow
          </button>
        </div>
      </div>

      <div className="h-52 flex items-end gap-2 pt-8 pb-2 border-b border-cl-border relative">
        {series.map((pt, idx) => {
          const primary = mode === 'rev_exp' ? pt.revenue : pt.cashIn;
          const secondary = mode === 'rev_exp' ? pt.expenses : pt.cashOut;
          const h1 = primary > 0 ? Math.max(6, Math.round((primary / maxVal) * 100)) : 2;
          const h2 = secondary > 0 ? Math.max(6, Math.round((secondary / maxVal) * 100)) : 2;
          const hovered = hoveredIdx === idx;
          return (
            <div
              key={pt.month}
              className="flex-1 h-full flex flex-col justify-end items-center relative"
              onMouseEnter={() => setHoveredIdx(idx)}
              onMouseLeave={() => setHoveredIdx(null)}
            >
              {hovered && (
                <div className="absolute -top-2 z-10 px-2.5 py-1.5 rounded bg-cl-text-primary text-white text-[11px] whitespace-nowrap shadow-md pointer-events-none">
                  <div className="font-semibold">{pt.month}</div>
                  <div>
                    {mode === 'rev_exp' ? 'Rev' : 'In'}: {formatMoney(primary, currency)} ·{' '}
                    {mode === 'rev_exp' ? 'Exp' : 'Out'}: {formatMoney(secondary, currency)}
                  </div>
                </div>
              )}
              <div className="w-full h-full flex items-end justify-center gap-1">
                <div
                  className="w-3 sm:w-4 rounded-t bg-cl-primary-deep/85 transition-all"
                  style={{ height: `${h1}%` }}
                />
                <div
                  className="w-3 sm:w-4 rounded-t bg-cl-warning/85 transition-all"
                  style={{ height: `${h2}%` }}
                />
              </div>
              <span className="text-[11px] text-cl-text-secondary mt-1.5">{pt.month}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
