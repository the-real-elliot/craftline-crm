import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  where,
  writeBatch,
  type Timestamp,
} from 'firebase/firestore';
import { COLLECTIONS, requireFirebaseDb } from '@/lib/firebase/firestore';
import type { CrmAccount, CrmAccountStatus, CrmAccountTier } from '@/lib/types/crm';
import { AppError } from '@/lib/utils/errors';

function toDate(value: unknown): Date {
  if (value && typeof value === 'object' && 'toDate' in value && typeof (value as Timestamp).toDate === 'function') {
    return (value as Timestamp).toDate();
  }
  return value instanceof Date ? value : new Date();
}

function mapAccount(id: string, data: Record<string, unknown>): CrmAccount {
  return {
    id,
    organizationId: String(data.organizationId ?? ''),
    workspaceId: String(data.workspaceId ?? ''),
    name: String(data.name ?? ''),
    industry: String(data.industry ?? ''),
    website: String(data.website ?? ''),
    phone: String(data.phone ?? ''),
    email: String(data.email ?? ''),
    billingAddress: String(data.billingAddress ?? ''),
    city: String(data.city ?? ''),
    country: String(data.country ?? ''),
    employeeCount: typeof data.employeeCount === 'number' ? data.employeeCount : null,
    annualRevenue: typeof data.annualRevenue === 'number' ? data.annualRevenue : null,
    accountTier: (data.accountTier as CrmAccountTier) || 'smb',
    status: (data.status as CrmAccountStatus) || 'prospect',
    assignedTo: typeof data.assignedTo === 'string' ? data.assignedTo : null,
    tags: Array.isArray(data.tags) ? data.tags.map(String) : [],
    description: String(data.description ?? ''),
    createdBy: String(data.createdBy ?? ''),
    createdAt: toDate(data.createdAt),
    updatedAt: toDate(data.updatedAt),
  };
}

export async function getWorkspaceAccounts(
  workspaceId: string,
  maxItems: number = 250
): Promise<CrmAccount[]> {
  const db = requireFirebaseDb();
  const q = query(
    collection(db, COLLECTIONS.CRM_ACCOUNTS),
    where('workspaceId', '==', workspaceId),
    orderBy('updatedAt', 'desc'),
    limit(maxItems)
  );
  const snapshot = await getDocs(q);
  return snapshot.docs.map((d) => mapAccount(d.id, d.data()));
}

async function assertNoDuplicateAccountName(
  workspaceId: string,
  accountName: string,
  excludeId?: string
): Promise<void> {
  const normalized = accountName.trim().toLowerCase();
  if (!normalized) return;
  const db = requireFirebaseDb();
  const q = query(
    collection(db, COLLECTIONS.CRM_ACCOUNTS),
    where('workspaceId', '==', workspaceId),
    limit(250)
  );
  const snap = await getDocs(q);
  const conflict = snap.docs.find(
    (d) => d.id !== excludeId && String(d.data().name ?? '').trim().toLowerCase() === normalized
  );
  if (conflict) {
    throw new AppError(
      `An account named "${accountName.trim()}" already exists in this workspace.`,
      'crm/duplicate-account',
      409
    );
  }
}

export async function createAccount(params: {
  organizationId: string;
  workspaceId: string;
  createdBy: string;
  name: string;
  industry?: string;
  website?: string;
  phone?: string;
  email?: string;
  billingAddress?: string;
  city?: string;
  country?: string;
  employeeCount?: number | null;
  annualRevenue?: number | null;
  accountTier?: CrmAccountTier;
  status?: CrmAccountStatus;
  assignedTo?: string | null;
  tags?: string[];
  description?: string;
}): Promise<CrmAccount> {
  const db = requireFirebaseDb();
  const cleanName = params.name.trim();
  await assertNoDuplicateAccountName(params.workspaceId, cleanName);

  const ref = doc(collection(db, COLLECTIONS.CRM_ACCOUNTS));
  const payload = {
    organizationId: params.organizationId,
    workspaceId: params.workspaceId,
    name: cleanName,
    industry: (params.industry ?? '').trim(),
    website: (params.website ?? '').trim(),
    phone: (params.phone ?? '').trim(),
    email: (params.email ?? '').trim().toLowerCase(),
    billingAddress: (params.billingAddress ?? '').trim(),
    city: (params.city ?? '').trim(),
    country: (params.country ?? '').trim(),
    employeeCount: params.employeeCount ?? null,
    annualRevenue: params.annualRevenue ?? null,
    accountTier: params.accountTier ?? 'smb',
    status: params.status ?? 'prospect',
    assignedTo: params.assignedTo ?? null,
    tags: params.tags ?? [],
    description: (params.description ?? '').trim(),
    createdBy: params.createdBy,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  await setDoc(ref, payload);

  return {
    id: ref.id,
    ...payload,
    createdAt: new Date(),
    updatedAt: new Date(),
  };
}

export async function updateAccount(
  accountId: string,
  updates: Partial<
    Pick<
      CrmAccount,
      | 'name'
      | 'industry'
      | 'website'
      | 'phone'
      | 'email'
      | 'billingAddress'
      | 'city'
      | 'country'
      | 'employeeCount'
      | 'annualRevenue'
      | 'accountTier'
      | 'status'
      | 'assignedTo'
      | 'tags'
      | 'description'
    >
  >,
  options?: { workspaceId?: string; previousName?: string }
): Promise<void> {
  const db = requireFirebaseDb();
  const accountRef = doc(db, COLLECTIONS.CRM_ACCOUNTS, accountId);

  let workspaceId = options?.workspaceId;
  let previousName = options?.previousName;

  if (!workspaceId || previousName === undefined) {
    const snap = await getDoc(accountRef);
    if (!snap.exists()) {
      throw new AppError('Account not found.', 'crm/not-found', 404);
    }
    workspaceId = String(snap.data().workspaceId ?? '');
    previousName = String(snap.data().name ?? '');
  }

  const nextName = updates.name?.trim();
  if (nextName && workspaceId && nextName.toLowerCase() !== previousName.toLowerCase()) {
    await assertNoDuplicateAccountName(workspaceId, nextName, accountId);
  }

  const batch = writeBatch(db);
  batch.update(accountRef, {
    ...updates,
    ...(nextName !== undefined ? { name: nextName } : {}),
    ...(updates.email !== undefined ? { email: updates.email.trim().toLowerCase() } : {}),
    ...(updates.website !== undefined ? { website: updates.website.trim() } : {}),
    ...(updates.phone !== undefined ? { phone: updates.phone.trim() } : {}),
    ...(updates.industry !== undefined ? { industry: updates.industry.trim() } : {}),
    ...(updates.billingAddress !== undefined ? { billingAddress: updates.billingAddress.trim() } : {}),
    ...(updates.city !== undefined ? { city: updates.city.trim() } : {}),
    ...(updates.country !== undefined ? { country: updates.country.trim() } : {}),
    ...(updates.description !== undefined ? { description: updates.description.trim() } : {}),
    updatedAt: serverTimestamp(),
  });

  if (nextName && nextName !== previousName && workspaceId) {
    const [contactsSnap, dealsSnap, ticketsSnap] = await Promise.all([
      getDocs(
        query(
          collection(db, COLLECTIONS.CRM_CONTACTS),
          where('workspaceId', '==', workspaceId),
          where('accountId', '==', accountId)
        )
      ),
      getDocs(
        query(
          collection(db, COLLECTIONS.CRM_DEALS),
          where('workspaceId', '==', workspaceId),
          where('accountId', '==', accountId)
        )
      ),
      getDocs(
        query(
          collection(db, COLLECTIONS.CRM_TICKETS),
          where('workspaceId', '==', workspaceId),
          where('accountId', '==', accountId)
        )
      ),
    ]);

    for (const d of contactsSnap.docs) {
      batch.update(d.ref, { accountName: nextName, company: nextName, updatedAt: serverTimestamp() });
    }
    for (const d of dealsSnap.docs) {
      batch.update(d.ref, { accountName: nextName, updatedAt: serverTimestamp() });
    }
    for (const d of ticketsSnap.docs) {
      batch.update(d.ref, { accountName: nextName, updatedAt: serverTimestamp() });
    }
  }

  await batch.commit();
}

export async function bulkUpdateAccountStatus(
  accountIds: string[],
  status: CrmAccountStatus
): Promise<void> {
  if (accountIds.length === 0) return;
  const db = requireFirebaseDb();
  const batch = writeBatch(db);
  for (const id of accountIds) {
    batch.update(doc(db, COLLECTIONS.CRM_ACCOUNTS, id), {
      status,
      updatedAt: serverTimestamp(),
    });
  }
  await batch.commit();
}

export async function deleteAccount(accountId: string, workspaceId?: string): Promise<void> {
  const db = requireFirebaseDb();
  const accountRef = doc(db, COLLECTIONS.CRM_ACCOUNTS, accountId);

  let wsId = workspaceId;
  if (!wsId) {
    const snap = await getDoc(accountRef);
    wsId = snap.exists() ? String(snap.data().workspaceId ?? '') : '';
  }

  const batch = writeBatch(db);
  if (wsId) {
    const [contactsSnap, dealsSnap, ticketsSnap, tasksSnap, meetingsSnap] = await Promise.all([
      getDocs(
        query(
          collection(db, COLLECTIONS.CRM_CONTACTS),
          where('workspaceId', '==', wsId),
          where('accountId', '==', accountId)
        )
      ),
      getDocs(
        query(
          collection(db, COLLECTIONS.CRM_DEALS),
          where('workspaceId', '==', wsId),
          where('accountId', '==', accountId)
        )
      ),
      getDocs(
        query(
          collection(db, COLLECTIONS.CRM_TICKETS),
          where('workspaceId', '==', wsId),
          where('accountId', '==', accountId)
        )
      ),
      getDocs(
        query(
          collection(db, COLLECTIONS.CRM_TASKS),
          where('workspaceId', '==', wsId),
          where('accountId', '==', accountId)
        )
      ),
      getDocs(
        query(
          collection(db, COLLECTIONS.CRM_MEETINGS),
          where('workspaceId', '==', wsId),
          where('accountId', '==', accountId)
        )
      ),
    ]);

    for (const c of contactsSnap.docs) {
      batch.update(c.ref, { accountId: null, accountName: '', updatedAt: serverTimestamp() });
    }
    for (const d of dealsSnap.docs) {
      batch.update(d.ref, { accountId: null, accountName: '', updatedAt: serverTimestamp() });
    }
    for (const tk of ticketsSnap.docs) {
      batch.update(tk.ref, { accountId: null, accountName: '', updatedAt: serverTimestamp() });
    }
    for (const ts of tasksSnap.docs) {
      batch.update(ts.ref, { accountId: null, updatedAt: serverTimestamp() });
    }
    for (const mt of meetingsSnap.docs) {
      batch.update(mt.ref, { accountId: null, accountName: '', updatedAt: serverTimestamp() });
    }
  }

  batch.delete(accountRef);
  await batch.commit();
}
