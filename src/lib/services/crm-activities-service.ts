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
  where,
  type Timestamp,
} from 'firebase/firestore';
import { COLLECTIONS, requireFirebaseDb } from '@/lib/firebase/firestore';
import type { CrmActivity, CrmActivityEntityType, CrmActivityType } from '@/lib/types/crm';

function toDate(value: unknown): Date {
  if (value && typeof value === 'object' && 'toDate' in value && typeof (value as Timestamp).toDate === 'function') {
    return (value as Timestamp).toDate();
  }
  return value instanceof Date ? value : new Date();
}

function mapActivity(id: string, data: Record<string, unknown>): CrmActivity {
  return {
    id,
    organizationId: String(data.organizationId ?? ''),
    workspaceId: String(data.workspaceId ?? ''),
    activityType: (data.activityType as CrmActivityType) || 'note',
    entityType: (data.entityType as CrmActivityEntityType) || 'contact',
    entityId: String(data.entityId ?? ''),
    entityName: String(data.entityName ?? ''),
    subject: String(data.subject ?? ''),
    details: String(data.details ?? ''),
    actorId: String(data.actorId ?? ''),
    actorName: String(data.actorName ?? ''),
    occurredAt: toDate(data.occurredAt),
    createdAt: toDate(data.createdAt),
  };
}

export async function getWorkspaceCrmActivities(
  workspaceId: string,
  maxItems: number = 150
): Promise<CrmActivity[]> {
  const db = requireFirebaseDb();
  const q = query(
    collection(db, COLLECTIONS.CRM_ACTIVITIES),
    where('workspaceId', '==', workspaceId),
    orderBy('occurredAt', 'desc'),
    limit(maxItems)
  );
  const snapshot = await getDocs(q);
  return snapshot.docs.map((d) => mapActivity(d.id, d.data()));
}

export async function recordCrmActivity(params: {
  organizationId: string;
  workspaceId: string;
  activityType: CrmActivityType;
  entityType: CrmActivityEntityType;
  entityId: string;
  entityName: string;
  subject: string;
  details?: string;
  actorId: string;
  actorName?: string;
}): Promise<CrmActivity> {
  const db = requireFirebaseDb();
  const ref = doc(collection(db, COLLECTIONS.CRM_ACTIVITIES));

  await setDoc(ref, {
    organizationId: params.organizationId,
    workspaceId: params.workspaceId,
    activityType: params.activityType,
    entityType: params.entityType,
    entityId: params.entityId,
    entityName: params.entityName.trim(),
    subject: params.subject.trim(),
    details: (params.details ?? '').trim(),
    actorId: params.actorId,
    actorName: (params.actorName ?? '').trim(),
    occurredAt: serverTimestamp(),
    createdAt: serverTimestamp(),
  });

  return {
    id: ref.id,
    organizationId: params.organizationId,
    workspaceId: params.workspaceId,
    activityType: params.activityType,
    entityType: params.entityType,
    entityId: params.entityId,
    entityName: params.entityName.trim(),
    subject: params.subject.trim(),
    details: (params.details ?? '').trim(),
    actorId: params.actorId,
    actorName: (params.actorName ?? '').trim(),
    occurredAt: new Date(),
    createdAt: new Date(),
  };
}

export async function deleteCrmActivity(activityId: string): Promise<void> {
  const db = requireFirebaseDb();
  await deleteDoc(doc(db, COLLECTIONS.CRM_ACTIVITIES, activityId));
}
