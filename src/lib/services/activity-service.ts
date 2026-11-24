import {
  collection,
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

export interface ActivityLog {
  id: string;
  userId: string;
  workspaceId: string;
  organizationId: string;
  action: string;
  entityType: string;
  entityId: string;
  metadata: Record<string, unknown>;
  createdAt: Date;
}

function toDate(value: unknown): Date {
  if (value && typeof value === 'object' && 'toDate' in value && typeof (value as Timestamp).toDate === 'function') {
    return (value as Timestamp).toDate();
  }
  return value instanceof Date ? value : new Date();
}

export async function logActivity(params: {
  userId: string;
  workspaceId: string;
  organizationId: string;
  action: string;
  entityType: string;
  entityId: string;
  metadata?: Record<string, unknown>;
}): Promise<void> {
  const db = requireFirebaseDb();
  const ref = doc(collection(db, COLLECTIONS.ACTIVITY_LOGS));
  await setDoc(ref, {
    userId: params.userId,
    workspaceId: params.workspaceId,
    organizationId: params.organizationId,
    action: params.action,
    entityType: params.entityType,
    entityId: params.entityId,
    metadata: params.metadata ?? {},
    createdAt: serverTimestamp(),
  });
}

export async function getWorkspaceActivity(
  workspaceId: string,
  maxItems: number = 15
): Promise<ActivityLog[]> {
  const db = requireFirebaseDb();
  const q = query(
    collection(db, COLLECTIONS.ACTIVITY_LOGS),
    where('workspaceId', '==', workspaceId),
    orderBy('createdAt', 'desc'),
    limit(maxItems)
  );
  const snapshot = await getDocs(q);
  return snapshot.docs.map((d) => {
    const data = d.data();
    return {
      id: d.id,
      userId: String(data.userId ?? ''),
      workspaceId: String(data.workspaceId ?? ''),
      organizationId: String(data.organizationId ?? ''),
      action: String(data.action ?? ''),
      entityType: String(data.entityType ?? ''),
      entityId: String(data.entityId ?? ''),
      metadata: (data.metadata as Record<string, unknown>) ?? {},
      createdAt: toDate(data.createdAt),
    };
  });
}
