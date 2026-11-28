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
import { getFirebaseAuth } from '@/lib/firebase/auth';
import { COLLECTIONS, requireFirebaseDb } from '@/lib/firebase/firestore';
import type {
  InvitationEmailStatus,
  InviteMemberInput,
  OrganizationMember,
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

export function getInvitationWorkerUrl(): string | null {
  const raw = process.env.NEXT_PUBLIC_INVITATION_WORKER_URL?.trim();
  if (!raw) return null;
  return raw.replace(/\/+$/, '');
}

function mapInvitation(id: string, data: Record<string, unknown>): WorkspaceInvitation {
  const rawStatus =
    (data.status as WorkspaceInvitation['status']) || 'pending';
  const expiresAt = toDate(data.expiresAt);
  const emailDeliveryMode: WorkspaceInvitation['emailDeliveryMode'] =
    data.emailDeliveryMode === 'worker_resend'
      ? 'worker_resend'
      : data.emailDeliveryMode === 'queued'
        ? 'queued'
        : 'manual_link';
  const emailStatus: InvitationEmailStatus =
    data.emailStatus === 'sending' ||
    data.emailStatus === 'sent' ||
    data.emailStatus === 'failed'
      ? data.emailStatus
      : 'pending_delivery';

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
    emailDeliveryMode,
    emailStatus,
    emailDeliveryAttemptCount:
      typeof data.emailDeliveryAttemptCount === 'number' &&
      Number.isFinite(data.emailDeliveryAttemptCount)
        ? data.emailDeliveryAttemptCount
        : 0,
    emailProvider: typeof data.emailProvider === 'string' ? data.emailProvider : null,
    emailMessageId: typeof data.emailMessageId === 'string' ? data.emailMessageId : null,
    emailSentAt: data.emailSentAt ? toDate(data.emailSentAt) : null,
    emailLastAttemptAt: data.emailLastAttemptAt ? toDate(data.emailLastAttemptAt) : null,
    emailSendingStartedAt: data.emailSendingStartedAt
      ? toDate(data.emailSendingStartedAt)
      : null,
    emailError: typeof data.emailError === 'string' ? data.emailError : null,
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

export async function getOrganizationMembers(organizationId: string): Promise<OrganizationMember[]> {
  const db = requireFirebaseDb();
  const q = query(
    collection(db, COLLECTIONS.ORGANIZATION_MEMBERS),
    where('organizationId', '==', organizationId)
  );
  const snapshot = await getDocs(q);
  return snapshot.docs.map((d) => {
    const data = d.data();
    return {
      id: d.id,
      userId: String(data.userId ?? ''),
      organizationId: String(data.organizationId ?? ''),
      organizationName:
        typeof data.organizationName === 'string' ? data.organizationName : undefined,
      role: (data.role as Role) || 'viewer',
      displayName: String(data.displayName ?? ''),
      email: String(data.email ?? ''),
      photoURL: typeof data.photoURL === 'string' ? data.photoURL : null,
      joinedAt: toDate(data.joinedAt),
      updatedAt: toDate(data.updatedAt),
    };
  });
}

export async function upsertOrganizationMember(params: {
  organizationId: string;
  organizationName?: string;
  workspaceId?: string;
  userId: string;
  role: Role;
  displayName: string;
  email: string;
  photoURL?: string | null;
}): Promise<void> {
  const db = requireFirebaseDb();
  const memberId = `${params.organizationId}_${params.userId}`;
  const ref = doc(db, COLLECTIONS.ORGANIZATION_MEMBERS, memberId);
  const snap = await getDoc(ref);
  if (snap.exists()) {
    await updateDoc(ref, {
      role: params.role,
      displayName: params.displayName,
      email: params.email,
      photoURL: params.photoURL ?? null,
      ...(params.organizationName ? { organizationName: params.organizationName } : {}),
      ...(params.workspaceId ? { workspaceId: params.workspaceId } : {}),
      updatedAt: serverTimestamp(),
    });
  } else {
    await setDoc(ref, {
      organizationId: params.organizationId,
      ...(params.organizationName ? { organizationName: params.organizationName } : {}),
      ...(params.workspaceId ? { workspaceId: params.workspaceId } : {}),
      userId: params.userId,
      role: params.role,
      displayName: params.displayName,
      email: params.email,
      photoURL: params.photoURL ?? null,
      joinedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }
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
  const initialDeliveryMode: WorkspaceInvitation['emailDeliveryMode'] =
    getInvitationWorkerUrl() ? 'worker_resend' : 'manual_link';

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
    emailDeliveryMode: initialDeliveryMode,
    emailStatus: 'pending_delivery',
    emailDeliveryAttemptCount: 0,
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
    emailDeliveryMode: initialDeliveryMode,
    emailStatus: 'pending_delivery',
    emailDeliveryAttemptCount: 0,
    emailProvider: null,
    emailMessageId: null,
    emailSentAt: null,
    emailLastAttemptAt: null,
    emailSendingStartedAt: null,
    emailError: null,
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
  await upsertOrganizationMember({
    organizationId: invitation.organizationId,
    organizationName: invitation.organizationName,
    workspaceId: invitation.workspaceId,
    userId: user.uid,
    role: invitation.role,
    displayName,
    email: normalizedUserEmail,
    photoURL: user.photoURL ?? null,
  }).catch(() => {
    // Non-fatal org member sync
  });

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

export interface InvitationDispatchResult {
  configured: boolean;
  dispatched: boolean;
  emailStatus: InvitationEmailStatus;
  alreadySent?: boolean;
  inProgress?: boolean;
  message?: string;
}

/**
 * Triggers the external Cloudflare Worker dispatcher to:
 * 1) Create an in-app notification if the recipient already has a Craftline account, and
 * 2) Send the invitation email via Resend.
 * Never reveals whether the recipient has an existing Craftline account.
 */
export async function triggerInvitationDispatch(
  invitationId: string
): Promise<InvitationDispatchResult> {
  const cleanId = sanitizeInviteParam(invitationId);
  if (!cleanId) {
    return {
      configured: false,
      dispatched: false,
      emailStatus: 'failed',
      message: 'Invalid invitation identifier.',
    };
  }

  const workerUrl = getInvitationWorkerUrl();
  if (!workerUrl) {
    return {
      configured: false,
      dispatched: false,
      emailStatus: 'pending_delivery',
      message: 'Automated email worker URL is not configured. Share the invitation link manually.',
    };
  }

  const auth = getFirebaseAuth();
  const currentUser = auth?.currentUser;
  if (!currentUser) {
    return {
      configured: true,
      dispatched: false,
      emailStatus: 'pending_delivery',
      message: 'Sign in session is required to dispatch invitation notifications.',
    };
  }

  try {
    const idToken = await currentUser.getIdToken();
    const response = await fetch(`${workerUrl}/send-invitation`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify({ invitationId: cleanId }),
    });

    const payload = (await response.json().catch(() => null)) as {
      ok?: boolean;
      emailStatus?: InvitationEmailStatus;
      alreadySent?: boolean;
      inProgress?: boolean;
      message?: string;
      error?: string;
    } | null;

    const status: InvitationEmailStatus =
      payload?.emailStatus === 'sending' ||
      payload?.emailStatus === 'sent' ||
      payload?.emailStatus === 'failed'
        ? payload.emailStatus
        : response.ok
          ? 'sent'
          : 'failed';

    return {
      configured: true,
      dispatched: response.ok && Boolean(payload?.ok ?? true),
      emailStatus: status,
      alreadySent: Boolean(payload?.alreadySent),
      inProgress: Boolean(payload?.inProgress),
      message:
        payload?.message ??
        payload?.error ??
        (response.ok
          ? 'Invitation notifications processed.'
          : 'Email delivery failed. You can retry or copy the invitation link.'),
    };
  } catch {
    return {
      configured: true,
      dispatched: false,
      emailStatus: 'failed',
      message:
        'Unable to reach the invitation email dispatcher. The invitation was saved and its shareable link remains active.',
    };
  }
}
