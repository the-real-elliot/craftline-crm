import {
  doc,
  getDoc,
  setDoc,
  updateDoc,
  deleteDoc,
  serverTimestamp,
  type Timestamp,
} from 'firebase/firestore';
import { COLLECTIONS, requireFirebaseDb } from '@/lib/firebase/firestore';
import { normalizeThemePreference } from '@/lib/theme/theme-config';
import type { UserPreferences, UserProfile } from '@/lib/types/auth';

function toDate(value: unknown): Date {
  if (value && typeof value === 'object' && 'toDate' in value && typeof (value as Timestamp).toDate === 'function') {
    return (value as Timestamp).toDate();
  }
  if (value instanceof Date) return value;
  return new Date();
}

export async function getUserProfile(uid: string): Promise<UserProfile | null> {
  const db = requireFirebaseDb();
  const ref = doc(db, COLLECTIONS.USERS, uid);
  const snap = await getDoc(ref);
  if (!snap.exists()) return null;

  const data = snap.data();
  return {
    uid: snap.id,
    email: String(data.email ?? ''),
    displayName: String(data.displayName ?? ''),
    photoURL: typeof data.photoURL === 'string' ? data.photoURL : null,
    accountStatus: data.accountStatus === 'pending_verification' ? 'pending_verification' : 'active',
    onboardingComplete: Boolean(data.onboardingComplete),
    onboardingStep: typeof data.onboardingStep === 'number' ? data.onboardingStep : 1,
    createdAt: toDate(data.createdAt),
    updatedAt: toDate(data.updatedAt),
  };
}

export async function ensureUserProfile(params: {
  uid: string;
  email: string;
  displayName: string;
  photoURL?: string | null;
  emailVerified?: boolean;
}): Promise<UserProfile> {
  const existing = await getUserProfile(params.uid);
  if (existing) {
    return existing;
  }

  const db = requireFirebaseDb();
  const ref = doc(db, COLLECTIONS.USERS, params.uid);
  const accountStatus = params.emailVerified ? 'active' : 'pending_verification';

  await setDoc(ref, {
    email: params.email,
    displayName: params.displayName,
    photoURL: params.photoURL ?? null,
    accountStatus,
    onboardingComplete: false,
    onboardingStep: 1,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  // Also initialize default user preferences if not present
  const prefRef = doc(db, COLLECTIONS.USER_PREFERENCES, params.uid);
  const prefSnap = await getDoc(prefRef);
  if (!prefSnap.exists()) {
    await setDoc(prefRef, {
      theme: 'system',
      sidebarCollapsed: false,
      lastWorkspaceId: null,
      lastOrganizationId: null,
      notificationSettings: {
        emailUpdates: true,
        inAppAlerts: true,
      },
      updatedAt: serverTimestamp(),
    });
  }

  const created = await getUserProfile(params.uid);
  if (!created) {
    throw new Error('Failed to retrieve created user profile.');
  }
  return created;
}

export async function updateUserProfile(
  uid: string,
  updates: Partial<Pick<UserProfile, 'displayName' | 'photoURL' | 'accountStatus' | 'onboardingComplete' | 'onboardingStep'>>
): Promise<void> {
  const db = requireFirebaseDb();
  const ref = doc(db, COLLECTIONS.USERS, uid);
  await updateDoc(ref, {
    ...updates,
    updatedAt: serverTimestamp(),
  });
}

export async function getUserPreferences(uid: string): Promise<UserPreferences> {
  const db = requireFirebaseDb();
  const ref = doc(db, COLLECTIONS.USER_PREFERENCES, uid);
  const snap = await getDoc(ref);

  if (!snap.exists()) {
    return {
      theme: 'system',
      sidebarCollapsed: false,
      lastWorkspaceId: null,
      lastOrganizationId: null,
      notificationSettings: {
        emailUpdates: true,
        inAppAlerts: true,
      },
      updatedAt: new Date(),
    };
  }

  const data = snap.data();
  const notif = (data.notificationSettings ?? {}) as Record<string, unknown>;
  const normalizedTheme = normalizeThemePreference(data.theme) ?? 'system';
  return {
    theme: normalizedTheme,
    sidebarCollapsed: Boolean(data.sidebarCollapsed),
    lastWorkspaceId: typeof data.lastWorkspaceId === 'string' ? data.lastWorkspaceId : null,
    lastOrganizationId: typeof data.lastOrganizationId === 'string' ? data.lastOrganizationId : null,
    notificationSettings: {
      emailUpdates: notif.emailUpdates !== false,
      inAppAlerts: notif.inAppAlerts !== false,
    },
    updatedAt: toDate(data.updatedAt),
  };
}

export async function updateUserPreferences(
  uid: string,
  updates: Partial<Omit<UserPreferences, 'updatedAt'>>
): Promise<void> {
  const db = requireFirebaseDb();
  const ref = doc(db, COLLECTIONS.USER_PREFERENCES, uid);
  await setDoc(
    ref,
    {
      ...updates,
      updatedAt: serverTimestamp(),
    },
    { merge: true }
  );
}

export async function deleteUserRecords(uid: string): Promise<void> {
  const db = requireFirebaseDb();
  await Promise.all([
    deleteDoc(doc(db, COLLECTIONS.USERS, uid)),
    deleteDoc(doc(db, COLLECTIONS.USER_PREFERENCES, uid)),
  ]);
}
