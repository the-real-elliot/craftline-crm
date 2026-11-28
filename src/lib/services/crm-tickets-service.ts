import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import { COLLECTIONS, requireFirebaseDb } from '@/lib/firebase/firestore';
import {
  computeTicketSlaDueAt,
  DEFAULT_CRM_SETTINGS,
  type CrmSlaHours,
  type CrmTicket,
  type CrmTicketCategory,
  type CrmTicketChannel,
  type CrmTicketPriority,
  type CrmTicketStatus,
} from '@/lib/types/crm';

function toDate(value: unknown): Date {
  if (value && typeof value === 'object' && 'toDate' in value && typeof (value as Timestamp).toDate === 'function') {
    return (value as Timestamp).toDate();
  }
  return value instanceof Date ? value : new Date();
}

function mapTicket(id: string, data: Record<string, unknown>): CrmTicket {
  return {
    id,
    organizationId: String(data.organizationId ?? ''),
    workspaceId: String(data.workspaceId ?? ''),
    ticketNumber: String(data.ticketNumber ?? 'CASE-0000'),
    subject: String(data.subject ?? ''),
    description: String(data.description ?? ''),
    status: (data.status as CrmTicketStatus) || 'new',
    priority: (data.priority as CrmTicketPriority) || 'medium',
    category: (data.category as CrmTicketCategory) || 'technical',
    channel: (data.channel as CrmTicketChannel) || 'email',
    accountId: typeof data.accountId === 'string' ? data.accountId : null,
    accountName: String(data.accountName ?? ''),
    contactId: typeof data.contactId === 'string' ? data.contactId : null,
    contactName: String(data.contactName ?? ''),
    dealId: typeof data.dealId === 'string' ? data.dealId : null,
    assignedTo: typeof data.assignedTo === 'string' ? data.assignedTo : null,
    slaDueAt: data.slaDueAt ? toDate(data.slaDueAt) : null,
    resolvedAt: data.resolvedAt ? toDate(data.resolvedAt) : null,
    resolutionSummary: String(data.resolutionSummary ?? ''),
    tags: Array.isArray(data.tags) ? data.tags.map(String) : [],
    createdBy: String(data.createdBy ?? ''),
    createdAt: toDate(data.createdAt),
    updatedAt: toDate(data.updatedAt),
  };
}

function generateTicketNumber(docId: string): string {
  const num = (Date.now() % 9000) + 1000;
  const suffix = docId.slice(0, 2).toUpperCase();
  return `CASE-${num}${suffix}`;
}

export async function getWorkspaceTickets(
  workspaceId: string,
  maxItems: number = 250
): Promise<CrmTicket[]> {
  const db = requireFirebaseDb();
  const q = query(
    collection(db, COLLECTIONS.CRM_TICKETS),
    where('workspaceId', '==', workspaceId),
    orderBy('updatedAt', 'desc'),
    limit(maxItems)
  );
  const snapshot = await getDocs(q);
  return snapshot.docs.map((d) => mapTicket(d.id, d.data()));
}

export async function createTicket(params: {
  organizationId: string;
  workspaceId: string;
  createdBy: string;
  subject: string;
  description?: string;
  status?: CrmTicketStatus;
  priority?: CrmTicketPriority;
  category?: CrmTicketCategory;
  channel?: CrmTicketChannel;
  accountId?: string | null;
  accountName?: string;
  contactId?: string | null;
  contactName?: string;
  dealId?: string | null;
  assignedTo?: string | null;
  tags?: string[];
  slaHours?: CrmSlaHours;
}): Promise<CrmTicket> {
  const db = requireFirebaseDb();
  const ref = doc(collection(db, COLLECTIONS.CRM_TICKETS));
  const priority = params.priority ?? 'medium';
  const status = params.status ?? 'new';
  const now = new Date();
  const slaDueAt = computeTicketSlaDueAt(priority, params.slaHours ?? DEFAULT_CRM_SETTINGS.slaHours, now);
  const ticketNumber = generateTicketNumber(ref.id);
  const isResolved = status === 'resolved' || status === 'closed';

  await setDoc(ref, {
    organizationId: params.organizationId,
    workspaceId: params.workspaceId,
    ticketNumber,
    subject: params.subject.trim(),
    description: (params.description ?? '').trim(),
    status,
    priority,
    category: params.category ?? 'technical',
    channel: params.channel ?? 'email',
    accountId: params.accountId ?? null,
    accountName: (params.accountName ?? '').trim(),
    contactId: params.contactId ?? null,
    contactName: (params.contactName ?? '').trim(),
    dealId: params.dealId ?? null,
    assignedTo: params.assignedTo ?? null,
    slaDueAt: Timestamp.fromDate(slaDueAt),
    resolvedAt: isResolved ? serverTimestamp() : null,
    resolutionSummary: '',
    tags: params.tags ?? [],
    createdBy: params.createdBy,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  return {
    id: ref.id,
    organizationId: params.organizationId,
    workspaceId: params.workspaceId,
    ticketNumber,
    subject: params.subject.trim(),
    description: (params.description ?? '').trim(),
    status,
    priority,
    category: params.category ?? 'technical',
    channel: params.channel ?? 'email',
    accountId: params.accountId ?? null,
    accountName: (params.accountName ?? '').trim(),
    contactId: params.contactId ?? null,
    contactName: (params.contactName ?? '').trim(),
    dealId: params.dealId ?? null,
    assignedTo: params.assignedTo ?? null,
    slaDueAt,
    resolvedAt: isResolved ? now : null,
    resolutionSummary: '',
    tags: params.tags ?? [],
    createdBy: params.createdBy,
    createdAt: now,
    updatedAt: now,
  };
}

export async function updateTicket(
  ticketId: string,
  updates: Partial<
    Pick<
      CrmTicket,
      | 'subject'
      | 'description'
      | 'status'
      | 'priority'
      | 'category'
      | 'channel'
      | 'accountId'
      | 'accountName'
      | 'contactId'
      | 'contactName'
      | 'dealId'
      | 'assignedTo'
      | 'resolutionSummary'
      | 'tags'
    >
  >
): Promise<void> {
  const db = requireFirebaseDb();
  const payload: Record<string, unknown> = {
    ...updates,
    updatedAt: serverTimestamp(),
  };

  if (updates.subject !== undefined) payload.subject = updates.subject.trim();
  if (updates.description !== undefined) payload.description = updates.description.trim();
  if (updates.resolutionSummary !== undefined) {
    payload.resolutionSummary = updates.resolutionSummary.trim();
  }
  if (updates.status !== undefined) {
    if (updates.status === 'resolved' || updates.status === 'closed') {
      payload.resolvedAt = serverTimestamp();
    } else {
      payload.resolvedAt = null;
    }
  }

  await updateDoc(doc(db, COLLECTIONS.CRM_TICKETS, ticketId), payload);
}

export async function deleteTicket(ticketId: string): Promise<void> {
  const db = requireFirebaseDb();
  await deleteDoc(doc(db, COLLECTIONS.CRM_TICKETS, ticketId));
}
