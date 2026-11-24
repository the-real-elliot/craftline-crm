import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type Timestamp,
} from 'firebase/firestore';
import { COLLECTIONS, requireFirebaseDb } from '@/lib/firebase/firestore';
import type { InviteMemberInput, Role, WorkspaceMember } from '@/lib/types/member';

export interface WorkspaceInvitation {
  id: string;
  email: string;
  workspaceId: string;
  organizationId: string;
  role: Role;
  invitedBy: string;
  status: 'pending' | 'accepted' | 'declined' | 'expired';
  createdAt: Date;
  expiresAt: Date;
}

function toDate(value: unknown): Date {
  if (value && typeof value === 'object' && 'toDate' in value && typeof (value as Timestamp).toDate === 'function') {
    return (value as Timestamp).toDate();
  }
  return value instanceof Date ? value : new Date();
}

function mapMember(id: string, data: Record<string, unknown>): WorkspaceMember {
  const role = data.role as Role;
  return {
    id,
    userId: String(data.userId ?? ''),
    workspaceId: String(data.workspaceId ?? ''),
    organizationId: String(data.organizationId ?? ''),
    role: role || 'viewer',
    displayName: String(data.displayName ?? ''),
    email: String(data.email ?? ''),
    photoURL: typeof data.photoURL === 'string' ? data.photoURL : null,
    joinedAt: toDate(data.joinedAt),
    updatedAt: toDate(data.updatedAt),
  };
}

export async function getUserMemberships(userId: string): Promise<WorkspaceMember[]> {
  const db = requireFirebaseDb();
  const q = query(
    collection(db, COLLECTIONS.WORKSPACE_MEMBERS),
    where('userId', '==', userId)
  );
  const snapshot = await getDocs(q);
  return snapshot.docs.map((d) => mapMember(d.id, d.data()));
}

export async function getWorkspaceMembership(
  workspaceId: string,
  userId: string
): Promise<WorkspaceMember | null> {
  const db = requireFirebaseDb();
  const memberId = `${workspaceId}_${userId}`;
  const snap = await getDoc(doc(db, COLLECTIONS.WORKSPACE_MEMBERS, memberId));
  if (!snap.exists()) return null;
  return mapMember(snap.id, snap.data());
}

export async function getWorkspaceMembers(workspaceId: string): Promise<WorkspaceMember[]> {
  const db = requireFirebaseDb();
  const q = query(
    collection(db, COLLECTIONS.WORKSPACE_MEMBERS),
    where('workspaceId', '==', workspaceId)
  );
  const snapshot = await getDocs(q);
  return snapshot.docs.map((d) => mapMember(d.id, d.data()));
}

export async function updateMemberRole(memberId: string, role: Role): Promise<void> {
  const db = requireFirebaseDb();
  await updateDoc(doc(db, COLLECTIONS.WORKSPACE_MEMBERS, memberId), {
    role,
    updatedAt: serverTimestamp(),
  });
}

export async function removeWorkspaceMember(memberId: string): Promise<void> {
  const db = requireFirebaseDb();
  await deleteDoc(doc(db, COLLECTIONS.WORKSPACE_MEMBERS, memberId));
}

export async function createInvitation(
  invitedBy: string,
  input: InviteMemberInput
): Promise<WorkspaceInvitation> {
  const db = requireFirebaseDb();
  const ref = doc(collection(db, COLLECTIONS.INVITATIONS));
  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

  await setDoc(ref, {
    email: input.email.trim().toLowerCase(),
    workspaceId: input.workspaceId,
    organizationId: input.organizationId,
    role: input.role,
    invitedBy,
    status: 'pending',
    createdAt: serverTimestamp(),
    expiresAt,
  });

  return {
    id: ref.id,
    email: input.email.trim().toLowerCase(),
    workspaceId: input.workspaceId,
    organizationId: input.organizationId,
    role: input.role,
    invitedBy,
    status: 'pending',
    createdAt: new Date(),
    expiresAt,
  };
}

export async function getWorkspaceInvitations(workspaceId: string): Promise<WorkspaceInvitation[]> {
  const db = requireFirebaseDb();
  const q = query(
    collection(db, COLLECTIONS.INVITATIONS),
    where('workspaceId', '==', workspaceId)
  );
  const snapshot = await getDocs(q);
  return snapshot.docs.map((d) => {
    const data = d.data();
    return {
      id: d.id,
      email: String(data.email ?? ''),
      workspaceId: String(data.workspaceId ?? ''),
      organizationId: String(data.organizationId ?? ''),
      role: (data.role as Role) || 'member',
      invitedBy: String(data.invitedBy ?? ''),
      status: (data.status as WorkspaceInvitation['status']) || 'pending',
      createdAt: toDate(data.createdAt),
      expiresAt: toDate(data.expiresAt),
    };
  });
}

export async function revokeInvitation(invitationId: string): Promise<void> {
  const db = requireFirebaseDb();
  await deleteDoc(doc(db, COLLECTIONS.INVITATIONS, invitationId));
}
