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
import type { CrmMeeting, CrmMeetingStatus, CrmMeetingType } from '@/lib/types/crm';

function toDate(value: unknown): Date {
  if (value && typeof value === 'object' && 'toDate' in value && typeof (value as Timestamp).toDate === 'function') {
    return (value as Timestamp).toDate();
  }
  return value instanceof Date ? value : new Date();
}

function mapMeeting(id: string, data: Record<string, unknown>): CrmMeeting {
  return {
    id,
    organizationId: String(data.organizationId ?? ''),
    workspaceId: String(data.workspaceId ?? ''),
    title: String(data.title ?? ''),
    description: String(data.description ?? ''),
    meetingType: (data.meetingType as CrmMeetingType) || 'follow_up',
    status: (data.status as CrmMeetingStatus) || 'scheduled',
    startAt: toDate(data.startAt),
    endAt: toDate(data.endAt),
    locationOrUrl: String(data.locationOrUrl ?? ''),
    attendeeIds: Array.isArray(data.attendeeIds) ? data.attendeeIds.map(String) : [],
    attendeeEmails: Array.isArray(data.attendeeEmails) ? data.attendeeEmails.map(String) : [],
    accountId: typeof data.accountId === 'string' ? data.accountId : null,
    accountName: String(data.accountName ?? ''),
    contactId: typeof data.contactId === 'string' ? data.contactId : null,
    contactName: String(data.contactName ?? ''),
    dealId: typeof data.dealId === 'string' ? data.dealId : null,
    ticketId: typeof data.ticketId === 'string' ? data.ticketId : null,
    assignedTo: typeof data.assignedTo === 'string' ? data.assignedTo : null,
    createdBy: String(data.createdBy ?? ''),
    createdAt: toDate(data.createdAt),
    updatedAt: toDate(data.updatedAt),
  };
}

export async function getWorkspaceMeetings(
  workspaceId: string,
  maxItems: number = 250
): Promise<CrmMeeting[]> {
  const db = requireFirebaseDb();
  const q = query(
    collection(db, COLLECTIONS.CRM_MEETINGS),
    where('workspaceId', '==', workspaceId),
    orderBy('startAt', 'asc'),
    limit(maxItems)
  );
  const snapshot = await getDocs(q);
  return snapshot.docs.map((d) => mapMeeting(d.id, d.data()));
}

export async function createMeeting(params: {
  organizationId: string;
  workspaceId: string;
  createdBy: string;
  title: string;
  description?: string;
  meetingType?: CrmMeetingType;
  status?: CrmMeetingStatus;
  startAt: Date;
  endAt: Date;
  locationOrUrl?: string;
  attendeeIds?: string[];
  attendeeEmails?: string[];
  accountId?: string | null;
  accountName?: string;
  contactId?: string | null;
  contactName?: string;
  dealId?: string | null;
  ticketId?: string | null;
  assignedTo?: string | null;
}): Promise<CrmMeeting> {
  const db = requireFirebaseDb();
  const ref = doc(collection(db, COLLECTIONS.CRM_MEETINGS));

  const cleanEmails = (params.attendeeEmails ?? [])
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);

  await setDoc(ref, {
    organizationId: params.organizationId,
    workspaceId: params.workspaceId,
    title: params.title.trim(),
    description: (params.description ?? '').trim(),
    meetingType: params.meetingType ?? 'follow_up',
    status: params.status ?? 'scheduled',
    startAt: Timestamp.fromDate(params.startAt),
    endAt: Timestamp.fromDate(params.endAt),
    locationOrUrl: (params.locationOrUrl ?? '').trim(),
    attendeeIds: params.attendeeIds ?? [],
    attendeeEmails: cleanEmails,
    accountId: params.accountId ?? null,
    accountName: (params.accountName ?? '').trim(),
    contactId: params.contactId ?? null,
    contactName: (params.contactName ?? '').trim(),
    dealId: params.dealId ?? null,
    ticketId: params.ticketId ?? null,
    assignedTo: params.assignedTo ?? params.createdBy,
    createdBy: params.createdBy,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  return {
    id: ref.id,
    organizationId: params.organizationId,
    workspaceId: params.workspaceId,
    title: params.title.trim(),
    description: (params.description ?? '').trim(),
    meetingType: params.meetingType ?? 'follow_up',
    status: params.status ?? 'scheduled',
    startAt: params.startAt,
    endAt: params.endAt,
    locationOrUrl: (params.locationOrUrl ?? '').trim(),
    attendeeIds: params.attendeeIds ?? [],
    attendeeEmails: cleanEmails,
    accountId: params.accountId ?? null,
    accountName: (params.accountName ?? '').trim(),
    contactId: params.contactId ?? null,
    contactName: (params.contactName ?? '').trim(),
    dealId: params.dealId ?? null,
    ticketId: params.ticketId ?? null,
    assignedTo: params.assignedTo ?? params.createdBy,
    createdBy: params.createdBy,
    createdAt: new Date(),
    updatedAt: new Date(),
  };
}

export async function updateMeeting(
  meetingId: string,
  updates: Partial<
    Pick<
      CrmMeeting,
      | 'title'
      | 'description'
      | 'meetingType'
      | 'status'
      | 'startAt'
      | 'endAt'
      | 'locationOrUrl'
      | 'attendeeIds'
      | 'attendeeEmails'
      | 'accountId'
      | 'accountName'
      | 'contactId'
      | 'contactName'
      | 'dealId'
      | 'ticketId'
      | 'assignedTo'
    >
  >
): Promise<void> {
  const db = requireFirebaseDb();
  const payload: Record<string, unknown> = {
    ...updates,
    updatedAt: serverTimestamp(),
  };
  if (updates.title !== undefined) payload.title = updates.title.trim();
  if (updates.description !== undefined) payload.description = updates.description.trim();
  if (updates.locationOrUrl !== undefined) payload.locationOrUrl = updates.locationOrUrl.trim();
  if (updates.startAt !== undefined) payload.startAt = Timestamp.fromDate(updates.startAt);
  if (updates.endAt !== undefined) payload.endAt = Timestamp.fromDate(updates.endAt);
  if (updates.attendeeEmails !== undefined) {
    payload.attendeeEmails = updates.attendeeEmails.map((e) => e.trim().toLowerCase()).filter(Boolean);
  }

  await updateDoc(doc(db, COLLECTIONS.CRM_MEETINGS, meetingId), payload);
}

export async function deleteMeeting(meetingId: string): Promise<void> {
  const db = requireFirebaseDb();
  await deleteDoc(doc(db, COLLECTIONS.CRM_MEETINGS, meetingId));
}
