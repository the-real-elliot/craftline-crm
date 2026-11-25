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
  writeBatch,
  type Timestamp,
} from 'firebase/firestore';
import { COLLECTIONS, requireFirebaseDb } from '@/lib/firebase/firestore';
import type {
  InviteMemberInput,
  Role,
  WorkspaceInvitation,
  WorkspaceMember,
} from '@/lib/types/member';
import {
  calculateInvitationExpiry,
  canActorInviteRole,
  getEffectiveInvitationStatus,
  isInvitationExpired,
  normalizeInviteEmail,
  sanitizeInviteParam,
  validateInvitationAcceptance,
} from '@/lib/utils/invitations';
import { validateEmail } from '@/lib/utils/validation';

export type { WorkspaceInvitation, WorkspaceInvitationStatus } from '@/lib/types/member';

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
    organizationName:
      typeof data.organizationName === 'string' ? data.organizationName : undefined,
    invitationId: typeof data.invitationId === 'string' ? data.invitationId : undefined,
    role: role || 'viewer',
    displayName: String(data.displayName ?? ''),
    email: String(data.email ?? ''),
    photoURL: typeof data.photoURL === 'string' ? data.photoURL : null,
    joinedAt: toDate(data.joinedAt),
    updatedAt: toDate(data.updatedAt),
  };
}

function mapInvitation(id: string, data: Record<string, unknown>): WorkspaceInvitation {
  const rawStatus =
    (data.status as WorkspaceInvitation['status']) || 'pending';
  const expiresAt = toDate(data.expiresAt);
  return {
    id,
    email: String(data.email ?? ''),
    workspaceId: String(data.workspaceId ?? ''),
    organizationId: String(data.organizationId ?? ''),
    workspaceName: String(data.workspaceName ?? 'Workspace'),
    organizationName: String(data.organizationName ?? 'Organization'),
    role: (data.role as Role) || 'member',
    invitedBy: String(data.invitedBy ?? ''),
    invitedByName: String(data.invitedByName ?? 'Workspace administrator'),
    invitedByEmail: String(data.invitedByEmail ?? ''),
    status: getEffectiveInvitationStatus({ status: rawStatus, expiresAt }),
    emailDeliveryMode: data.emailDeliveryMode === 'queued' ? 'queued' : 'manual_link',
    createdAt: toDate(data.createdAt),
    expiresAt,
    acceptedAt: data.acceptedAt ? toDate(data.acceptedAt) : null,
    acceptedBy: typeof data.acceptedBy === 'string' ? data.acceptedBy : null,
    declinedAt: data.declinedAt ? toDate(data.declinedAt) : null,
    declinedBy: typeof data.declinedBy === 'string' ? data.declinedBy : null,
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

function generateInvitationToken(): string {
  if (typeof globalThis.crypto !== 'undefined' && typeof globalThis.crypto.randomUUID === 'function') {
    return globalThis.crypto.randomUUID().replace(/-/g, '');
  }
  const db = requireFirebaseDb();
  return doc(collection(db, COLLECTIONS.INVITATIONS)).id;
}

export async function createInvitation(
  invitedBy: string,
  actorRole: Role,
  input: InviteMemberInput
): Promise<WorkspaceInvitation> {
  if (!canActorInviteRole(actorRole, input.role)) {
    throw new Error('Your role does not allow inviting members with that role.');
  }

  const emailCheck = validateEmail(input.email);
  if (!emailCheck.valid) {
    throw new Error(emailCheck.error ?? 'Please enter a valid email address.');
  }

  const normalizedEmail = normalizeInviteEmail(input.email);
  const db = requireFirebaseDb();

  // Check existing members & duplicate active invitations for this workspace
  const [members, existingInvites] = await Promise.all([
    getWorkspaceMembers(input.workspaceId),
    getWorkspaceInvitations(input.workspaceId),
  ]);

  if (members.some((m) => normalizeInviteEmail(m.email) === normalizedEmail)) {
    throw new Error(`${normalizedEmail} is already a member of this workspace.`);
  }

  const duplicatePending = existingInvites.find(
    (inv) =>
      normalizeInviteEmail(inv.email) === normalizedEmail && inv.status === 'pending'
  );
  if (duplicatePending) {
    throw new Error(`An active pending invitation already exists for ${normalizedEmail}.`);
  }

  const tokenId = generateInvitationToken();
  const ref = doc(db, COLLECTIONS.INVITATIONS, tokenId);
  const now = new Date();
  const expiresAt = calculateInvitationExpiry(now);

  await setDoc(ref, {
    email: normalizedEmail,
    workspaceId: input.workspaceId,
    organizationId: input.organizationId,
    workspaceName: input.workspaceName.trim(),
    organizationName: input.organizationName.trim(),
    role: input.role,
    invitedBy,
    invitedByName: input.invitedByName.trim() || 'Workspace administrator',
    invitedByEmail: input.invitedByEmail ? normalizeInviteEmail(input.invitedByEmail) : '',
    status: 'pending',
    emailDeliveryMode: 'manual_link',
    createdAt: serverTimestamp(),
    expiresAt,
  });

  return {
    id: tokenId,
    email: normalizedEmail,
    workspaceId: input.workspaceId,
    organizationId: input.organizationId,
    workspaceName: input.workspaceName.trim(),
    organizationName: input.organizationName.trim(),
    role: input.role,
    invitedBy,
    invitedByName: input.invitedByName.trim() || 'Workspace administrator',
    invitedByEmail: input.invitedByEmail ? normalizeInviteEmail(input.invitedByEmail) : '',
    status: 'pending',
    emailDeliveryMode: 'manual_link',
    createdAt: now,
    expiresAt,
    acceptedAt: null,
    acceptedBy: null,
    declinedAt: null,
    declinedBy: null,
  };
}

export async function getWorkspaceInvitations(workspaceId: string): Promise<WorkspaceInvitation[]> {
  const db = requireFirebaseDb();
  const q = query(
    collection(db, COLLECTIONS.INVITATIONS),
    where('workspaceId', '==', workspaceId)
  );
  const snapshot = await getDocs(q);
  return snapshot.docs
    .map((d) => mapInvitation(d.id, d.data()))
    .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
}

export type InvitationLookupResult =
  | { status: 'found'; invitation: WorkspaceInvitation }
  | { status: 'unavailable' };

export async function getInvitationById(invitationId: string): Promise<InvitationLookupResult> {
  const cleanId = sanitizeInviteParam(invitationId);
  if (!cleanId) return { status: 'unavailable' };

  const db = requireFirebaseDb();
  try {
    const snap = await getDoc(doc(db, COLLECTIONS.INVITATIONS, cleanId));
    if (!snap.exists()) return { status: 'unavailable' };
    return { status: 'found', invitation: mapInvitation(snap.id, snap.data()) };
  } catch {
    // Firestore returns permission-denied when doc does not exist, belongs to another email,
    // or caller's email is unverified.
    return { status: 'unavailable' };
  }
}

export async function getPendingInvitationsForEmail(email: string): Promise<WorkspaceInvitation[]> {
  const normalized = normalizeInviteEmail(email);
  if (!normalized) return [];

  const db = requireFirebaseDb();
  const q = query(
    collection(db, COLLECTIONS.INVITATIONS),
    where('email', '==', normalized),
    where('status', '==', 'pending')
  );
  const snapshot = await getDocs(q);
  const now = new Date();
  return snapshot.docs
    .map((d) => mapInvitation(d.id, d.data()))
    .filter((inv) => inv.status === 'pending' && !isInvitationExpired(inv, now))
    .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
}

export async function acceptInvitation(params: {
  invitation: WorkspaceInvitation;
  user: {
    uid: string;
    email: string | null;
    emailVerified: boolean;
    displayName?: string;
    photoURL?: string | null;
  };
}): Promise<WorkspaceMember> {
  const { invitation, user } = params;
  const db = requireFirebaseDb();

  // Check if user is already a member before batch write
  const existingMember = await getWorkspaceMembership(invitation.workspaceId, user.uid);
  const check = validateInvitationAcceptance({
    invitation,
    userEmail: user.email,
    emailVerified: user.emailVerified,
    alreadyMember: Boolean(existingMember),
  });
  if (!check.valid) {
    throw new Error(check.reason ?? 'Unable to accept this invitation.');
  }

  const normalizedUserEmail = normalizeInviteEmail(user.email || invitation.email);
  const memberId = `${invitation.workspaceId}_${user.uid}`;
  const displayName = user.displayName?.trim() || normalizedUserEmail.split('@')[0] || 'Member';

  const batch = writeBatch(db);
  batch.set(doc(db, COLLECTIONS.WORKSPACE_MEMBERS, memberId), {
    userId: user.uid,
    workspaceId: invitation.workspaceId,
    organizationId: invitation.organizationId,
    organizationName: invitation.organizationName,
    invitationId: invitation.id,
    role: invitation.role,
    displayName,
    email: normalizedUserEmail,
    photoURL: user.photoURL ?? null,
    joinedAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  batch.update(doc(db, COLLECTIONS.INVITATIONS, invitation.id), {
    status: 'accepted',
    acceptedBy: user.uid,
    acceptedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (err) {
    const code =
      err && typeof err === 'object' && 'code' in err ? String((err as { code: unknown }).code) : '';
    if (code === 'permission-denied') {
      throw new Error(
        'Unable to accept this invitation. It may have expired, been revoked, already been used, or the workspace/organization no longer exists.'
      );
    }
    throw err;
  }

  const now = new Date();
  return {
    id: memberId,
    userId: user.uid,
    workspaceId: invitation.workspaceId,
    organizationId: invitation.organizationId,
    organizationName: invitation.organizationName,
    invitationId: invitation.id,
    role: invitation.role,
    displayName,
    email: normalizedUserEmail,
    photoURL: user.photoURL ?? null,
    joinedAt: now,
    updatedAt: now,
  };
}

export async function declineInvitation(
  invitationId: string,
  user: { uid: string; email: string | null; emailVerified: boolean }
): Promise<void> {
  if (!user.emailVerified || !user.email) {
    throw new Error('Verify your email address before declining an invitation.');
  }

  const db = requireFirebaseDb();
  try {
    await updateDoc(doc(db, COLLECTIONS.INVITATIONS, invitationId), {
      status: 'declined',
      declinedBy: user.uid,
      declinedAt: serverTimestamp(),
    });
  } catch (err) {
    const code =
      err && typeof err === 'object' && 'code' in err ? String((err as { code: unknown }).code) : '';
    if (code === 'permission-denied') {
      throw new Error('This invitation can no longer be declined (it may have been revoked or already handled).');
    }
    throw err;
  }
}

export async function revokeInvitation(invitationId: string): Promise<void> {
  const db = requireFirebaseDb();
  await deleteDoc(doc(db, COLLECTIONS.INVITATIONS, invitationId));
}
