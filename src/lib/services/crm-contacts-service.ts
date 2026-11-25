import {
  collection,
  doc,
  getDoc,
  getDocs,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  where,
  writeBatch,
  type Timestamp,
} from 'firebase/firestore';
import { COLLECTIONS, requireFirebaseDb } from '@/lib/firebase/firestore';
import type { CrmContact, CrmContactStatus, CrmSource } from '@/lib/types/crm';
import { AppError } from '@/lib/utils/errors';

function toDate(value: unknown): Date {
  if (value && typeof value === 'object' && 'toDate' in value && typeof (value as Timestamp).toDate === 'function') {
    return (value as Timestamp).toDate();
  }
  return value instanceof Date ? value : new Date();
}

function mapContact(id: string, data: Record<string, unknown>): CrmContact {
  return {
    id,
    organizationId: String(data.organizationId ?? ''),
    workspaceId: String(data.workspaceId ?? ''),
    fullName: String(data.fullName ?? ''),
    email: String(data.email ?? ''),
    phone: String(data.phone ?? ''),
    company: String(data.company ?? ''),
    jobTitle: String(data.jobTitle ?? ''),
    source: (data.source as CrmSource) || 'other',
    tags: Array.isArray(data.tags) ? data.tags.map(String) : [],
    status: (data.status as CrmContactStatus) || 'active',
    assignedTo: typeof data.assignedTo === 'string' ? data.assignedTo : null,
    originLeadId: typeof data.originLeadId === 'string' ? data.originLeadId : null,
    notes: String(data.notes ?? ''),
    createdBy: String(data.createdBy ?? ''),
    createdAt: toDate(data.createdAt),
    updatedAt: toDate(data.updatedAt),
  };
}

export async function getWorkspaceContacts(workspaceId: string): Promise<CrmContact[]> {
  const db = requireFirebaseDb();
  const q = query(
    collection(db, COLLECTIONS.CRM_CONTACTS),
    where('workspaceId', '==', workspaceId),
    orderBy('updatedAt', 'desc')
  );
  const snapshot = await getDocs(q);
  return snapshot.docs.map((d) => mapContact(d.id, d.data()));
}

async function assertNoDuplicateContactEmail(
  workspaceId: string,
  normalizedEmail: string,
  excludeContactId?: string
): Promise<void> {
  if (!normalizedEmail) return;
  const db = requireFirebaseDb();
  const dupQuery = query(
    collection(db, COLLECTIONS.CRM_CONTACTS),
    where('workspaceId', '==', workspaceId),
    where('email', '==', normalizedEmail)
  );
  const dupSnap = await getDocs(dupQuery);
  const conflict = dupSnap.docs.find((d) => d.id !== excludeContactId);
  if (conflict) {
    throw new AppError(
      `A contact with email "${normalizedEmail}" already exists in this workspace.`,
      'crm/duplicate-contact',
      409
    );
  }
}

export async function createContact(params: {
  organizationId: string;
  workspaceId: string;
  createdBy: string;
  fullName: string;
  email: string;
  phone?: string;
  company?: string;
  jobTitle?: string;
  source?: CrmSource;
  tags?: string[];
  status?: CrmContactStatus;
  assignedTo?: string | null;
  originLeadId?: string | null;
  notes?: string;
}): Promise<CrmContact> {
  const db = requireFirebaseDb();
  const normalizedEmail = params.email.trim().toLowerCase();

  await assertNoDuplicateContactEmail(params.workspaceId, normalizedEmail);

  const ref = doc(collection(db, COLLECTIONS.CRM_CONTACTS));
  const payload = {
    organizationId: params.organizationId,
    workspaceId: params.workspaceId,
    fullName: params.fullName.trim(),
    email: normalizedEmail,
    phone: (params.phone ?? '').trim(),
    company: (params.company ?? '').trim(),
    jobTitle: (params.jobTitle ?? '').trim(),
    source: params.source ?? 'other',
    tags: params.tags ?? [],
    status: params.status ?? 'active',
    assignedTo: params.assignedTo ?? null,
    originLeadId: params.originLeadId ?? null,
    notes: (params.notes ?? '').trim(),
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

export async function updateContact(
  contactId: string,
  updates: Partial<
    Pick<
      CrmContact,
      'fullName' | 'email' | 'phone' | 'company' | 'jobTitle' | 'source' | 'tags' | 'status' | 'assignedTo' | 'notes'
    >
  >,
  options?: { workspaceId?: string; previousFullName?: string }
): Promise<void> {
  const db = requireFirebaseDb();
  const contactRef = doc(db, COLLECTIONS.CRM_CONTACTS, contactId);

  let workspaceId = options?.workspaceId;
  let previousFullName = options?.previousFullName;

  if (!workspaceId || previousFullName === undefined) {
    const snap = await getDoc(contactRef);
    if (!snap.exists()) {
      throw new AppError('Contact not found.', 'crm/not-found', 404);
    }
    const existing = snap.data();
    workspaceId = String(existing.workspaceId ?? '');
    previousFullName = String(existing.fullName ?? '');
  }

  const normalizedEmail =
    updates.email !== undefined ? updates.email.trim().toLowerCase() : undefined;

  if (normalizedEmail && workspaceId) {
    await assertNoDuplicateContactEmail(workspaceId, normalizedEmail, contactId);
  }

  const batch = writeBatch(db);
  batch.update(contactRef, {
    ...updates,
    ...(updates.fullName !== undefined ? { fullName: updates.fullName.trim() } : {}),
    ...(normalizedEmail !== undefined ? { email: normalizedEmail } : {}),
    updatedAt: serverTimestamp(),
  });

  // Sync denormalized contactName on linked deals when fullName changes
  const nextFullName = updates.fullName?.trim();
  if (nextFullName && nextFullName !== previousFullName && workspaceId) {
    const linkedDealsSnap = await getDocs(
      query(
        collection(db, COLLECTIONS.CRM_DEALS),
        where('workspaceId', '==', workspaceId),
        where('contactId', '==', contactId)
      )
    );
    for (const dealDoc of linkedDealsSnap.docs) {
      batch.update(dealDoc.ref, {
        contactName: nextFullName,
        updatedAt: serverTimestamp(),
      });
    }
  }

  await batch.commit();
}

export async function bulkUpdateContactStatus(
  contactIds: string[],
  status: CrmContactStatus
): Promise<void> {
  if (contactIds.length === 0) return;
  const db = requireFirebaseDb();
  const batch = writeBatch(db);
  for (const contactId of contactIds) {
    batch.update(doc(db, COLLECTIONS.CRM_CONTACTS, contactId), {
      status,
      updatedAt: serverTimestamp(),
    });
  }
  await batch.commit();
}

/**
 * Deletes a contact and cleanly unlinks references from workspace deals, tasks, and converted leads.
 */
export async function deleteContact(contactId: string, workspaceId?: string): Promise<void> {
  const db = requireFirebaseDb();
  const contactRef = doc(db, COLLECTIONS.CRM_CONTACTS, contactId);

  let wsId = workspaceId;
  if (!wsId) {
    const snap = await getDoc(contactRef);
    wsId = snap.exists() ? String(snap.data().workspaceId ?? '') : '';
  }

  const batch = writeBatch(db);
  if (wsId) {
    const [dealsSnap, tasksSnap, leadsSnap] = await Promise.all([
      getDocs(
        query(
          collection(db, COLLECTIONS.CRM_DEALS),
          where('workspaceId', '==', wsId),
          where('contactId', '==', contactId)
        )
      ),
      getDocs(
        query(
          collection(db, COLLECTIONS.CRM_TASKS),
          where('workspaceId', '==', wsId),
          where('contactId', '==', contactId)
        )
      ),
      getDocs(
        query(
          collection(db, COLLECTIONS.CRM_LEADS),
          where('workspaceId', '==', wsId),
          where('convertedContactId', '==', contactId)
        )
      ),
    ]);

    for (const d of dealsSnap.docs) {
      batch.update(d.ref, { contactId: null, contactName: '', updatedAt: serverTimestamp() });
    }
    for (const t of tasksSnap.docs) {
      batch.update(t.ref, { contactId: null, updatedAt: serverTimestamp() });
    }
    for (const l of leadsSnap.docs) {
      batch.update(l.ref, { convertedContactId: null, updatedAt: serverTimestamp() });
    }
  }

  batch.delete(contactRef);
  await batch.commit();
}
