import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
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
  notes?: string;
}): Promise<CrmContact> {
  const db = requireFirebaseDb();
  const normalizedEmail = params.email.trim().toLowerCase();

  if (normalizedEmail) {
    const dupQuery = query(
      collection(db, COLLECTIONS.CRM_CONTACTS),
      where('workspaceId', '==', params.workspaceId),
      where('email', '==', normalizedEmail)
    );
    const dupSnap = await getDocs(dupQuery);
    if (!dupSnap.empty) {
      throw new AppError(
        `A contact with email "${normalizedEmail}" already exists in this workspace.`,
        'crm/duplicate-contact',
        409
      );
    }
  }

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
  >
): Promise<void> {
  const db = requireFirebaseDb();
  await updateDoc(doc(db, COLLECTIONS.CRM_CONTACTS, contactId), {
    ...updates,
    ...(updates.email !== undefined ? { email: updates.email.trim().toLowerCase() } : {}),
    updatedAt: serverTimestamp(),
  });
}

export async function deleteContact(contactId: string): Promise<void> {
  const db = requireFirebaseDb();
  await deleteDoc(doc(db, COLLECTIONS.CRM_CONTACTS, contactId));
}
