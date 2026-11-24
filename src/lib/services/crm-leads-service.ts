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
  writeBatch,
  type Timestamp,
} from 'firebase/firestore';
import { COLLECTIONS, requireFirebaseDb } from '@/lib/firebase/firestore';
import type { CrmLead, CrmLeadHistoryEntry, CrmLeadStatus, CrmSource } from '@/lib/types/crm';
import { AppError } from '@/lib/utils/errors';

function toDate(value: unknown): Date {
  if (value && typeof value === 'object' && 'toDate' in value && typeof (value as Timestamp).toDate === 'function') {
    return (value as Timestamp).toDate();
  }
  return value instanceof Date ? value : new Date();
}

function mapLead(id: string, data: Record<string, unknown>): CrmLead {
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
    status: (data.status as CrmLeadStatus) || 'new',
    assignedTo: typeof data.assignedTo === 'string' ? data.assignedTo : null,
    notes: String(data.notes ?? ''),
    convertedContactId: typeof data.convertedContactId === 'string' ? data.convertedContactId : null,
    convertedAt: data.convertedAt ? toDate(data.convertedAt) : null,
    history: Array.isArray(data.history) ? (data.history as CrmLeadHistoryEntry[]) : [],
    createdBy: String(data.createdBy ?? ''),
    createdAt: toDate(data.createdAt),
    updatedAt: toDate(data.updatedAt),
  };
}

export async function getWorkspaceLeads(workspaceId: string): Promise<CrmLead[]> {
  const db = requireFirebaseDb();
  const q = query(
    collection(db, COLLECTIONS.CRM_LEADS),
    where('workspaceId', '==', workspaceId),
    orderBy('updatedAt', 'desc')
  );
  const snapshot = await getDocs(q);
  return snapshot.docs.map((d) => mapLead(d.id, d.data()));
}

export async function createLead(params: {
  organizationId: string;
  workspaceId: string;
  createdBy: string;
  fullName: string;
  email: string;
  phone?: string;
  company?: string;
  jobTitle?: string;
  source?: CrmSource;
  status?: CrmLeadStatus;
  assignedTo?: string | null;
  notes?: string;
}): Promise<CrmLead> {
  const db = requireFirebaseDb();
  const normalizedEmail = params.email.trim().toLowerCase();

  const dupQuery = query(
    collection(db, COLLECTIONS.CRM_LEADS),
    where('workspaceId', '==', params.workspaceId),
    where('email', '==', normalizedEmail)
  );
  const dupSnap = await getDocs(dupQuery);
  if (!dupSnap.empty) {
    throw new AppError(
      `A lead with email "${normalizedEmail}" already exists in this workspace.`,
      'crm/duplicate-lead',
      409
    );
  }

  const ref = doc(collection(db, COLLECTIONS.CRM_LEADS));
  const initialHistory: CrmLeadHistoryEntry[] = [
    { action: 'Lead created', by: params.createdBy, at: new Date().toISOString() },
  ];

  await setDoc(ref, {
    organizationId: params.organizationId,
    workspaceId: params.workspaceId,
    fullName: params.fullName.trim(),
    email: normalizedEmail,
    phone: (params.phone ?? '').trim(),
    company: (params.company ?? '').trim(),
    jobTitle: (params.jobTitle ?? '').trim(),
    source: params.source ?? 'inbound',
    status: params.status ?? 'new',
    assignedTo: params.assignedTo ?? null,
    notes: (params.notes ?? '').trim(),
    convertedContactId: null,
    convertedAt: null,
    history: initialHistory,
    createdBy: params.createdBy,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  return {
    id: ref.id,
    organizationId: params.organizationId,
    workspaceId: params.workspaceId,
    fullName: params.fullName.trim(),
    email: normalizedEmail,
    phone: (params.phone ?? '').trim(),
    company: (params.company ?? '').trim(),
    jobTitle: (params.jobTitle ?? '').trim(),
    source: params.source ?? 'inbound',
    status: params.status ?? 'new',
    assignedTo: params.assignedTo ?? null,
    notes: (params.notes ?? '').trim(),
    convertedContactId: null,
    convertedAt: null,
    history: initialHistory,
    createdBy: params.createdBy,
    createdAt: new Date(),
    updatedAt: new Date(),
  };
}

export async function updateLead(
  lead: CrmLead,
  actorId: string,
  updates: Partial<
    Pick<CrmLead, 'fullName' | 'email' | 'phone' | 'company' | 'jobTitle' | 'source' | 'status' | 'assignedTo' | 'notes'>
  >
): Promise<void> {
  const db = requireFirebaseDb();
  const nextHistory = [...lead.history];
  if (updates.status && updates.status !== lead.status) {
    nextHistory.push({
      action: `Status changed from ${lead.status} to ${updates.status}`,
      by: actorId,
      at: new Date().toISOString(),
    });
  }

  await updateDoc(doc(db, COLLECTIONS.CRM_LEADS, lead.id), {
    ...updates,
    ...(updates.email !== undefined ? { email: updates.email.trim().toLowerCase() } : {}),
    history: nextHistory,
    updatedAt: serverTimestamp(),
  });
}

/**
 * Converts a qualified lead into a CRM contact without creating duplicates.
 * If a contact with the same email already exists in the workspace, links it.
 */
export async function convertLeadToContact(lead: CrmLead, actorId: string): Promise<string> {
  if (lead.status === 'converted' && lead.convertedContactId) {
    throw new AppError('This lead has already been converted.', 'crm/already-converted', 409);
  }
  if (lead.status !== 'qualified') {
    throw new AppError('Only qualified leads can be converted to contacts.', 'crm/not-qualified', 400);
  }

  const db = requireFirebaseDb();
  const batch = writeBatch(db);

  // Check if a contact with the same email already exists in this workspace
  const existingContactsSnap = await getDocs(
    query(
      collection(db, COLLECTIONS.CRM_CONTACTS),
      where('workspaceId', '==', lead.workspaceId),
      where('email', '==', lead.email.toLowerCase())
    )
  );

  let contactId: string;
  if (!existingContactsSnap.empty) {
    contactId = existingContactsSnap.docs[0].id;
  } else {
    const contactRef = doc(collection(db, COLLECTIONS.CRM_CONTACTS));
    contactId = contactRef.id;
    batch.set(contactRef, {
      organizationId: lead.organizationId,
      workspaceId: lead.workspaceId,
      fullName: lead.fullName,
      email: lead.email.toLowerCase(),
      phone: lead.phone,
      company: lead.company,
      jobTitle: lead.jobTitle,
      source: lead.source,
      tags: ['converted-lead'],
      status: 'active',
      assignedTo: lead.assignedTo,
      notes: lead.notes,
      createdBy: actorId,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  const nextHistory: CrmLeadHistoryEntry[] = [
    ...lead.history,
    {
      action: `Converted to contact (${contactId})`,
      by: actorId,
      at: new Date().toISOString(),
    },
  ];

  batch.update(doc(db, COLLECTIONS.CRM_LEADS, lead.id), {
    status: 'converted',
    convertedContactId: contactId,
    convertedAt: serverTimestamp(),
    history: nextHistory,
    updatedAt: serverTimestamp(),
  });

  await batch.commit();
  return contactId;
}

export async function deleteLead(leadId: string): Promise<void> {
  const db = requireFirebaseDb();
  await deleteDoc(doc(db, COLLECTIONS.CRM_LEADS, leadId));
}
