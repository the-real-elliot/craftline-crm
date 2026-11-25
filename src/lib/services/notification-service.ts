import {
  collection,
  doc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Timestamp,
  type Unsubscribe,
} from 'firebase/firestore';
import { COLLECTIONS, requireFirebaseDb } from '@/lib/firebase/firestore';
import type { Role } from '@/lib/types/member';
import type { Notification, NotificationType } from '@/lib/types/notification';

function toDate(value: unknown): Date {
  if (value && typeof value === 'object' && 'toDate' in value && typeof (value as Timestamp).toDate === 'function') {
    return (value as Timestamp).toDate();
  }
  return value instanceof Date ? value : new Date();
}

function mapNotification(id: string, data: Record<string, unknown>): Notification {
  return {
    id,
    userId: String(data.userId ?? ''),
    workspaceId: String(data.workspaceId ?? ''),
    organizationId: String(data.organizationId ?? ''),
    type: (data.type as NotificationType) || 'info',
    title: String(data.title ?? ''),
    message: String(data.message ?? ''),
    isRead: Boolean(data.isRead),
    actionUrl: typeof data.actionUrl === 'string' ? data.actionUrl : null,
    invitationId: typeof data.invitationId === 'string' ? data.invitationId : null,
    invitedWorkspaceName:
      typeof data.invitedWorkspaceName === 'string' ? data.invitedWorkspaceName : null,
    invitedOrganizationName:
      typeof data.invitedOrganizationName === 'string' ? data.invitedOrganizationName : null,
    invitedRole: typeof data.invitedRole === 'string' ? (data.invitedRole as Role) : null,
    inviterName: typeof data.inviterName === 'string' ? data.inviterName : null,
    createdAt: toDate(data.createdAt),
    readAt: data.readAt ? toDate(data.readAt) : null,
  };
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
  return snapshot.docs.map((d) => mapNotification(d.id, d.data()));
}

/**
 * Fetches personal invitation notifications across all workspaces (even before membership is accepted).
 */
export async function getUserInvitationNotifications(
  userId: string,
  maxItems: number = 20
): Promise<Notification[]> {
  const db = requireFirebaseDb();
  const q = query(
    collection(db, COLLECTIONS.NOTIFICATIONS),
    where('userId', '==', userId),
    where('type', '==', 'invitation'),
    limit(maxItems)
  );
  const snapshot = await getDocs(q);
  return snapshot.docs
    .map((d) => mapNotification(d.id, d.data()))
    .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
}

/**
 * Loads combined active workspace alerts and cross-workspace invitation notifications cleanly.
 */
export async function getUserAllNotifications(
  userId: string,
  workspaceId: string | null,
  maxItems: number = 30
): Promise<Notification[]> {
  const [inviteNotifs, workspaceNotifs] = await Promise.all([
    getUserInvitationNotifications(userId).catch(() => []),
    workspaceId ? getUserNotifications(userId, workspaceId, maxItems) : Promise.resolve([]),
  ]);

  const byId = new Map<string, Notification>();
  for (const item of inviteNotifs) byId.set(item.id, item);
  for (const item of workspaceNotifs) byId.set(item.id, item);

  return Array.from(byId.values())
    .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
    .slice(0, maxItems);
}

/**
 * Subscribes to unread notification count across both active workspace notifications
 * and personal cross-workspace invitation notifications.
 */
export function subscribeToUserUnreadNotifications(
  userId: string,
  workspaceId: string | null,
  onCount: (unreadCount: number) => void
): Unsubscribe {
  const db = requireFirebaseDb();
  const inviteUnreadIds = new Set<string>();
  const wsUnreadIds = new Set<string>();

  function emitCount() {
    const merged = new Set<string>([...inviteUnreadIds, ...wsUnreadIds]);
    onCount(merged.size);
  }

  const unsubInvites = onSnapshot(
    query(
      collection(db, COLLECTIONS.NOTIFICATIONS),
      where('userId', '==', userId),
      where('type', '==', 'invitation')
    ),
    (snapshot) => {
      inviteUnreadIds.clear();
      for (const docSnap of snapshot.docs) {
        if (!docSnap.data().isRead) {
          inviteUnreadIds.add(docSnap.id);
        }
      }
      emitCount();
    },
    () => {
      // Ignore transient listener errors; keep best-effort count
    }
  );

  let unsubWorkspace: Unsubscribe | null = null;
  if (workspaceId) {
    unsubWorkspace = onSnapshot(
      query(
        collection(db, COLLECTIONS.NOTIFICATIONS),
        where('userId', '==', userId),
        where('workspaceId', '==', workspaceId)
      ),
      (snapshot) => {
        wsUnreadIds.clear();
        for (const docSnap of snapshot.docs) {
          if (!docSnap.data().isRead) {
            wsUnreadIds.add(docSnap.id);
          }
        }
        emitCount();
      },
      () => {
        // Ignore transient listener errors
      }
    );
  }

  return () => {
    unsubInvites();
    unsubWorkspace?.();
  };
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

/**
 * Marks the deterministic invitation notification document read when an invite is accepted or declined.
 */
export async function markInvitationNotificationRead(
  invitationId: string,
  userId: string
): Promise<void> {
  const db = requireFirebaseDb();
  const notificationId = `invite_${invitationId}_${userId}`;
  try {
    await updateDoc(doc(db, COLLECTIONS.NOTIFICATIONS, notificationId), {
      isRead: true,
      readAt: serverTimestamp(),
    });
  } catch {
    // Non-fatal: notification may not exist if user registered after invite was sent
  }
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
