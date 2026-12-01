import {
  Timestamp,
  collection,
  doc,
  getDoc,
  limit,
  onSnapshot,
  orderBy,
  query,
  where,
  type DocumentData,
  type Query,
  type QuerySnapshot,
  type Unsubscribe,
} from 'firebase/firestore';
import { COLLECTIONS, getFirebaseDb } from '@/lib/firebase/firestore';
import type { ActivityLog } from '@/lib/services/activity-service';
import type {
  BusinessMetricId,
  DashboardMetricsDataset,
} from '@/lib/dashboard/business-metrics-core';
import { addDaysYmd, parseYmdUtc } from '@/lib/dashboard/business-metrics-core';
import type { CrmActivity, CrmContact, CrmDeal } from '@/lib/types/crm';
import type { ErpOrder, FinanceExpense, FinanceInvoice } from '@/lib/types/finance';

function toDateSafe(value: unknown): Date {
  if (
    value &&
    typeof value === 'object' &&
    'toDate' in value &&
    typeof (value as Timestamp).toDate === 'function'
  ) {
    return (value as Timestamp).toDate();
  }
  return value instanceof Date && Number.isFinite(value.getTime()) ? value : new Date(0);
}

export const EMPTY_DASHBOARD_DATASET: DashboardMetricsDataset = {
  invoices: [],
  expenses: [],
  orders: [],
  contacts: [],
  deals: [],
  crmActivities: [],
};

export interface DashboardMetricSubscriptionParams {
  workspaceId: string;
  metric: BusinessMetricId;
  activeModuleIds: string[];
  prevStartDate: string; // YYYY-MM-DD
  onData: (partial: Partial<DashboardMetricsDataset>) => void;
  onError?: (error: Error) => void;
}

/**
 * Fetches workspace currency preference from ERP or CRM settings if enabled.
 * Returns null if no explicit workspace setting exists.
 */
export async function getWorkspacePreferredCurrency(
  workspaceId: string,
  activeModuleIds: string[]
): Promise<string | null> {
  const db = getFirebaseDb();
  if (!db || !workspaceId) return null;

  const active = new Set(activeModuleIds);
  try {
    if (active.has('erp')) {
      const snap = await getDoc(doc(db, COLLECTIONS.FINANCE_SETTINGS, workspaceId));
      if (snap.exists()) {
        const cur = snap.data().currency;
        if (typeof cur === 'string' && cur.trim()) return cur.trim().toUpperCase();
      }
    }
    if (active.has('crm')) {
      const snap = await getDoc(doc(db, 'crmSettings', workspaceId));
      if (snap.exists()) {
        const cur = snap.data().currency;
        if (typeof cur === 'string' && cur.trim()) return cur.trim().toUpperCase();
      }
    }
  } catch {
    // Non-fatal preference lookup; UI falls back to USD cleanly.
  }
  return null;
}

function isMissingIndexError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const code = String((err as { code?: unknown }).code ?? '');
  const message = String((err as { message?: unknown }).message ?? '').toLowerCase();
  return (
    code === 'failed-precondition' ||
    message.includes('requires an index') ||
    message.includes('currently building')
  );
}

function subscribeWithIndexFallback(
  primaryQuery: Query<DocumentData>,
  fallbackQuery: Query<DocumentData>,
  onSnap: (snap: QuerySnapshot<DocumentData>) => void,
  onError: (err: unknown) => void
): Unsubscribe {
  let disposed = false;
  let fallbackUnsub: Unsubscribe | null = null;
  let primaryUnsub: Unsubscribe | null = null;

  primaryUnsub = onSnapshot(
    primaryQuery,
    (snap) => {
      if (!disposed) onSnap(snap);
    },
    (err) => {
      if (disposed) return;
      if (isMissingIndexError(err) && !fallbackUnsub) {
        primaryUnsub?.();
        primaryUnsub = null;
        fallbackUnsub = onSnapshot(
          fallbackQuery,
          (snap) => {
            if (!disposed) onSnap(snap);
          },
          onError
        );
        return;
      }
      onError(err);
    }
  );

  return () => {
    disposed = true;
    primaryUnsub?.();
    fallbackUnsub?.();
  };
}

/**
 * Subscribes only to the Firestore collection(s) required for the active metric
 * when its owning module (erp or crm) is enabled, bounding reads by workspaceId,
 * lower-bound date (with resilient fallback while composite indexes build), and document limit.
 */
export function subscribeToDashboardMetricData({
  workspaceId,
  metric,
  activeModuleIds,
  prevStartDate,
  onData,
  onError,
}: DashboardMetricSubscriptionParams): Unsubscribe {
  const db = getFirebaseDb();
  if (!db || !workspaceId) {
    return () => {};
  }

  const active = new Set(activeModuleIds);
  // Pad by 1 calendar day to stay timezone-safe around UTC midnight boundaries.
  const paddedStartTs = Timestamp.fromDate(
    parseYmdUtc(addDaysYmd(prevStartDate, -1))
  );
  const unsubscribers: Unsubscribe[] = [];

  const handleError = (err: unknown) => {
    const error = err instanceof Error ? err : new Error('Failed to load workspace metrics.');
    onError?.(error);
  };

  if (metric === 'revenue' && active.has('erp')) {
    const primary = query(
      collection(db, COLLECTIONS.FINANCE_INVOICES),
      where('workspaceId', '==', workspaceId),
      where('createdAt', '>=', paddedStartTs),
      orderBy('createdAt', 'desc'),
      limit(350)
    );
    const fallback = query(
      collection(db, COLLECTIONS.FINANCE_INVOICES),
      where('workspaceId', '==', workspaceId),
      limit(350)
    );
    unsubscribers.push(
      subscribeWithIndexFallback(
        primary,
        fallback,
        (snap) => {
          const invoices = snap.docs.map((d) => {
            const data = d.data();
            return {
              id: d.id,
              status: String(data.status ?? 'draft') as FinanceInvoice['status'],
              issueDate: String(data.issueDate ?? ''),
              totalAmount: Number(data.totalAmount ?? 0),
              paidAmount: Number(data.paidAmount ?? 0),
              createdAt: toDateSafe(data.createdAt),
            };
          });
          onData({ invoices });
        },
        handleError
      )
    );
  } else if (metric === 'expenses' && active.has('erp')) {
    const primary = query(
      collection(db, COLLECTIONS.FINANCE_EXPENSES),
      where('workspaceId', '==', workspaceId),
      where('createdAt', '>=', paddedStartTs),
      orderBy('createdAt', 'desc'),
      limit(350)
    );
    const fallback = query(
      collection(db, COLLECTIONS.FINANCE_EXPENSES),
      where('workspaceId', '==', workspaceId),
      limit(350)
    );
    unsubscribers.push(
      subscribeWithIndexFallback(
        primary,
        fallback,
        (snap) => {
          const expenses = snap.docs.map((d) => {
            const data = d.data();
            return {
              id: d.id,
              status: String(data.status ?? 'pending_approval') as FinanceExpense['status'],
              expenseDate: String(data.expenseDate ?? ''),
              totalAmount: Number(data.totalAmount ?? 0),
              createdAt: toDateSafe(data.createdAt),
            };
          });
          onData({ expenses });
        },
        handleError
      )
    );
  } else if (metric === 'orders' && active.has('erp')) {
    const primary = query(
      collection(db, COLLECTIONS.ERP_ORDERS),
      where('workspaceId', '==', workspaceId),
      where('createdAt', '>=', paddedStartTs),
      orderBy('createdAt', 'desc'),
      limit(400)
    );
    const fallback = query(
      collection(db, COLLECTIONS.ERP_ORDERS),
      where('workspaceId', '==', workspaceId),
      limit(400)
    );
    unsubscribers.push(
      subscribeWithIndexFallback(
        primary,
        fallback,
        (snap) => {
          const orders = snap.docs.map((d) => {
            const data = d.data();
            return {
              id: d.id,
              status: String(data.status ?? 'confirmed') as ErpOrder['status'],
              totalAmount: Number(data.totalAmount ?? 0),
              createdAt: toDateSafe(data.createdAt),
            };
          });
          onData({ orders });
        },
        handleError
      )
    );
  } else if (metric === 'customers' && active.has('crm')) {
    const primary = query(
      collection(db, COLLECTIONS.CRM_CONTACTS),
      where('workspaceId', '==', workspaceId),
      where('updatedAt', '>=', paddedStartTs),
      orderBy('updatedAt', 'desc'),
      limit(400)
    );
    const fallback = query(
      collection(db, COLLECTIONS.CRM_CONTACTS),
      where('workspaceId', '==', workspaceId),
      limit(400)
    );
    unsubscribers.push(
      subscribeWithIndexFallback(
        primary,
        fallback,
        (snap) => {
          const contacts = snap.docs.map((d) => {
            const data = d.data();
            return {
              id: d.id,
              status: String(data.status ?? 'active') as CrmContact['status'],
              createdAt: toDateSafe(data.createdAt),
            };
          });
          onData({ contacts });
        },
        handleError
      )
    );
  } else if (metric === 'sales_activity' && active.has('crm')) {
    const dealsPrimary = query(
      collection(db, COLLECTIONS.CRM_DEALS),
      where('workspaceId', '==', workspaceId),
      where('updatedAt', '>=', paddedStartTs),
      orderBy('updatedAt', 'desc'),
      limit(350)
    );
    const dealsFallback = query(
      collection(db, COLLECTIONS.CRM_DEALS),
      where('workspaceId', '==', workspaceId),
      limit(350)
    );
    const activitiesPrimary = query(
      collection(db, COLLECTIONS.CRM_ACTIVITIES),
      where('workspaceId', '==', workspaceId),
      where('occurredAt', '>=', paddedStartTs),
      orderBy('occurredAt', 'desc'),
      limit(400)
    );
    const activitiesFallback = query(
      collection(db, COLLECTIONS.CRM_ACTIVITIES),
      where('workspaceId', '==', workspaceId),
      limit(400)
    );

    unsubscribers.push(
      subscribeWithIndexFallback(
        dealsPrimary,
        dealsFallback,
        (snap) => {
          const deals = snap.docs.map((d) => {
            const data = d.data();
            return {
              id: d.id,
              status: String(data.status ?? 'open') as CrmDeal['status'],
              value: Number(data.value ?? 0),
              createdAt: toDateSafe(data.createdAt),
            };
          });
          onData({ deals });
        },
        handleError
      ),
      subscribeWithIndexFallback(
        activitiesPrimary,
        activitiesFallback,
        (snap) => {
          const crmActivities = snap.docs.map((d) => {
            const data = d.data();
            return {
              id: d.id,
              activityType: String(data.activityType ?? 'note') as CrmActivity['activityType'],
              occurredAt: toDateSafe(data.occurredAt ?? data.createdAt),
              createdAt: toDateSafe(data.createdAt),
            };
          });
          onData({ crmActivities });
        },
        handleError
      )
    );
  }

  return () => {
    for (const unsub of unsubscribers) {
      unsub();
    }
  };
}

/**
 * Real-time subscription to recent workspace audit activity logs.
 */
export function subscribeToWorkspaceActivity(
  workspaceId: string,
  maxItems: number,
  onData: (logs: ActivityLog[]) => void,
  onError?: (error: Error) => void
): Unsubscribe {
  const db = getFirebaseDb();
  if (!db || !workspaceId) return () => {};

  const q = query(
    collection(db, COLLECTIONS.ACTIVITY_LOGS),
    where('workspaceId', '==', workspaceId),
    orderBy('createdAt', 'desc'),
    limit(maxItems)
  );

  return onSnapshot(
    q,
    (snap) => {
      const logs: ActivityLog[] = snap.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          organizationId: String(data.organizationId ?? ''),
          workspaceId: String(data.workspaceId ?? ''),
          userId: String(data.userId ?? data.actorId ?? ''),
          actorId: String(data.actorId ?? data.userId ?? ''),
          actorName: String(data.actorName ?? ''),
          action: String(data.action ?? ''),
          entityType: String(data.entityType ?? ''),
          entityId: String(data.entityId ?? ''),
          metadata: (data.metadata as Record<string, unknown>) ?? {},
          createdAt: toDateSafe(data.createdAt),
        };
      });
      onData(logs);
    },
    (err) => {
      onError?.(err instanceof Error ? err : new Error('Failed to load workspace activity.'));
    }
  );
}
