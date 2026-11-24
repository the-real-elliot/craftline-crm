import {
  collection,
  doc,
  getDocs,
  limit,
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
import type { Notification, NotificationType } from '@/lib/types/notification';

function toDate(value: unknown): Date {
  if (value && typeof value === 'object' && 'toDate' in value && typeof (value as Timestamp).toDate === 'function') {
    return (value as Timestamp).toDate();
  }
  return value instanceof Date ? value : new Date();
}

export async function getUserNotifications(
  userId: string,
  workspaceId: string,
  maxItems: number = 30
): Promise<Notification[]> {
  const db = requireFirebaseDb();
  const q = query(
    collection(db, COLLECTIONS.NOTIFICATIONS),
    where('userId', '==', userId),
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
      type: (data.type as NotificationType) || 'info',
      title: String(data.title ?? ''),
      message: String(data.message ?? ''),
      isRead: Boolean(data.isRead),
      actionUrl: typeof data.actionUrl === 'string' ? data.actionUrl : null,
      createdAt: toDate(data.createdAt),
      readAt: data.readAt ? toDate(data.readAt) : null,
    };
  });
}

export async function createNotification(params: {
  userId: string;
  workspaceId: string;
  organizationId: string;
  type: NotificationType;
  title: string;
  message: string;
  actionUrl?: string | null;
}): Promise<void> {
  const db = requireFirebaseDb();
  const ref = doc(collection(db, COLLECTIONS.NOTIFICATIONS));
  await setDoc(ref, {
    userId: params.userId,
    workspaceId: params.workspaceId,
    organizationId: params.organizationId,
    type: params.type,
    title: params.title,
    message: params.message,
    isRead: false,
    actionUrl: params.actionUrl ?? null,
    createdAt: serverTimestamp(),
    readAt: null,
  });
}

export async function markNotificationRead(notificationId: string): Promise<void> {
  const db = requireFirebaseDb();
  await updateDoc(doc(db, COLLECTIONS.NOTIFICATIONS, notificationId), {
    isRead: true,
    readAt: serverTimestamp(),
  });
}

export async function markAllNotificationsRead(notifications: Notification[]): Promise<void> {
  const unread = notifications.filter((n) => !n.isRead);
  if (unread.length === 0) return;

  const db = requireFirebaseDb();
  const batch = writeBatch(db);
  for (const item of unread) {
    batch.update(doc(db, COLLECTIONS.NOTIFICATIONS, item.id), {
      isRead: true,
      readAt: serverTimestamp(),
    });
  }
  await batch.commit();
}
