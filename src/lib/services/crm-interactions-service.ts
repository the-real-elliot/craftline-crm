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
import type { CrmEntityType, CrmInteraction, CrmInteractionType } from '@/lib/types/crm';

function toDate(value: unknown): Date {
  if (value && typeof value === 'object' && 'toDate' in value && typeof (value as Timestamp).toDate === 'function') {
    return (value as Timestamp).toDate();
  }
  return value instanceof Date ? value : new Date();
}

function mapInteraction(id: string, data: Record<string, unknown>): CrmInteraction {
  return {
    id,
    organizationId: String(data.organizationId ?? ''),
    workspaceId: String(data.workspaceId ?? ''),
    entityType: (data.entityType as CrmEntityType) || 'contact',
    entityId: String(data.entityId ?? ''),
    entityName: String(data.entityName ?? ''),
    type: (data.type as CrmInteractionType) || 'note',
    summary: String(data.summary ?? ''),
    details: String(data.details ?? ''),
    occurredAt: toDate(data.occurredAt),
    createdBy: String(data.createdBy ?? ''),
    createdAt: toDate(data.createdAt),
  };
}

export async function getWorkspaceInteractions(
  workspaceId: string,
  maxItems: number = 100
): Promise<CrmInteraction[]> {
  const db = requireFirebaseDb();
  const q = query(
    collection(db, COLLECTIONS.CRM_INTERACTIONS),
    where('workspaceId', '==', workspaceId),
    orderBy('occurredAt', 'desc'),
    limit(maxItems)
  );
  const snapshot = await getDocs(q);
  return snapshot.docs.map((d) => mapInteraction(d.id, d.data()));
}

/**
 * Fetches complete interaction history for one or more related CRM record IDs
 * (e.g., a Contact plus its originating Lead) using single-field equality indexes
 * so older records are never truncated by a workspace-wide limit.
 */
export async function getEntityInteractions(
  workspaceId: string,
  entityIds: string[]
): Promise<CrmInteraction[]> {
  const cleanIds = Array.from(new Set(entityIds.filter(Boolean))).slice(0, 10);
  if (cleanIds.length === 0) return [];

  const db = requireFirebaseDb();
  const q = query(
    collection(db, COLLECTIONS.CRM_INTERACTIONS),
    where('workspaceId', '==', workspaceId),
    where('entityId', 'in', cleanIds)
  );
  const snapshot = await getDocs(q);
  return snapshot.docs
    .map((d) => mapInteraction(d.id, d.data()))
    .sort((a, b) => b.occurredAt.getTime() - a.occurredAt.getTime());
}

export async function recordInteraction(params: {
  organizationId: string;
  workspaceId: string;
  entityType: CrmEntityType;
  entityId: string;
  entityName: string;
  type: CrmInteractionType;
  summary: string;
  details?: string;
  createdBy: string;
}): Promise<CrmInteraction> {
  const db = requireFirebaseDb();
  const ref = doc(collection(db, COLLECTIONS.CRM_INTERACTIONS));

  await setDoc(ref, {
    organizationId: params.organizationId,
    workspaceId: params.workspaceId,
    entityType: params.entityType,
    entityId: params.entityId,
    entityName: params.entityName,
    type: params.type,
    summary: params.summary.trim(),
    details: (params.details ?? '').trim(),
    occurredAt: serverTimestamp(),
    createdBy: params.createdBy,
    createdAt: serverTimestamp(),
  });

  return {
    id: ref.id,
    organizationId: params.organizationId,
    workspaceId: params.workspaceId,
    entityType: params.entityType,
    entityId: params.entityId,
    entityName: params.entityName,
    type: params.type,
    summary: params.summary.trim(),
    details: (params.details ?? '').trim(),
    occurredAt: new Date(),
    createdBy: params.createdBy,
    createdAt: new Date(),
  };
}

export async function deleteInteraction(interactionId: string): Promise<void> {
  const db = requireFirebaseDb();
  await deleteDoc(doc(db, COLLECTIONS.CRM_INTERACTIONS, interactionId));
}
