import type { Role, WorkspaceInvitationStatus } from '../types/member';
import { canManageRole, hasPermission } from '../types/permissions.ts';
import { ROUTES } from '../constants/routes.ts';

export const INVITATION_EXPIRY_DAYS = 7;
export const PENDING_INVITE_STORAGE_KEY = 'craftline_pending_invite_v1';

/**
 * Normalizes an email address consistently across invitation creation, lookups, and matching.
 */
export function normalizeInviteEmail(email: string): string {
  return email.trim().toLowerCase();
}

/**
 * Returns true if the actor role holds `members:invite` and outranks the invited role.
 * Never permits inviting an `'owner'`.
 */
export function canActorInviteRole(actorRole: Role | null | undefined, targetRole: Role): boolean {
  if (!actorRole) return false;
  if (targetRole === 'owner') return false;
  return hasPermission(actorRole, 'members:invite') && canManageRole(actorRole, targetRole);
}

/**
 * Checks whether an invitation has passed its expiration timestamp.
 */
export function isInvitationExpired(
  invitation: { expiresAt: Date },
  now: Date = new Date()
): boolean {
  return invitation.expiresAt.getTime() <= now.getTime();
}

/**
 * Computes the effective display/lifecycle status taking expiration into account.
 */
export function getEffectiveInvitationStatus(
  invitation: { status: WorkspaceInvitationStatus; expiresAt: Date },
  now: Date = new Date()
): WorkspaceInvitationStatus {
  if (invitation.status === 'pending' && isInvitationExpired(invitation, now)) {
    return 'expired';
  }
  return invitation.status;
}

/**
 * Resolves the configured application base URL (from NEXT_PUBLIC_APP_URL or runtime browser origin)
 * without hardcoding environment-specific domains.
 */
export function getConfiguredAppUrl(
  configuredUrl: string | undefined = process.env.NEXT_PUBLIC_APP_URL
): string {
  const trimmed = configuredUrl?.trim().replace(/\/+$/, '');
  if (trimmed) return trimmed;
  if (typeof window !== 'undefined' && window.location?.origin) {
    return window.location.origin;
  }
  return '';
}

/**
 * Builds a shareable invitation URL pointing to `/login?invite=<id>` using only the opaque invitation token.
 */
export function buildInvitationLink(
  invitationId: string,
  baseUrl: string = getConfiguredAppUrl()
): string {
  const cleanId = invitationId.trim();
  const path = appendInviteParam(ROUTES.LOGIN, cleanId);
  return baseUrl ? `${baseUrl}${path}` : path;
}

/**
 * Safely sanitizes an invitation ID query parameter.
 */
export function sanitizeInviteParam(inviteId: string | null | undefined): string | null {
  if (!inviteId) return null;
  const trimmed = inviteId.trim();
  if (!trimmed || trimmed.length > 128 || !/^[A-Za-z0-9_-]+$/.test(trimmed)) {
    return null;
  }
  return trimmed;
}

/**
 * Appends `?invite=<id>` cleanly to a route path while preserving unrelated parameters.
 */
export function appendInviteParam(path: string, inviteId?: string | null): string {
  const clean = sanitizeInviteParam(inviteId);
  if (!clean) return path;
  const separator = path.includes('?') ? '&' : '?';
  return `${path}${separator}invite=${encodeURIComponent(clean)}`;
}

/**
 * Computes default expiration date (7 days from `fromDate`).
 */
export function calculateInvitationExpiry(fromDate: Date = new Date()): Date {
  return new Date(fromDate.getTime() + INVITATION_EXPIRY_DAYS * 24 * 60 * 60 * 1000);
}

/**
 * Evaluates client-side eligibility for accepting an invitation.
 */
export function validateInvitationAcceptance(params: {
  invitation: { email: string; status: WorkspaceInvitationStatus; expiresAt: Date };
  userEmail: string | null | undefined;
  emailVerified: boolean;
  alreadyMember?: boolean;
  now?: Date;
}): { valid: boolean; reason?: string } {
  if (!params.emailVerified) {
    return {
      valid: false,
      reason: 'Verify your email address before accepting a workspace invitation.',
    };
  }

  const normalizedUserEmail = params.userEmail ? normalizeInviteEmail(params.userEmail) : '';
  const normalizedInviteEmail = normalizeInviteEmail(params.invitation.email);
  if (!normalizedUserEmail || normalizedUserEmail !== normalizedInviteEmail) {
    return {
      valid: false,
      reason: `This invitation was issued for ${normalizedInviteEmail}, which does not match your signed-in account.`,
    };
  }

  const status = getEffectiveInvitationStatus(params.invitation, params.now);
  if (status === 'accepted') {
    return { valid: false, reason: 'This invitation has already been accepted.' };
  }
  if (status === 'declined') {
    return { valid: false, reason: 'This invitation was declined and can no longer be accepted.' };
  }
  if (status === 'expired') {
    return { valid: false, reason: 'This invitation has expired. Ask a workspace admin to send a new one.' };
  }

  if (params.alreadyMember) {
    return { valid: false, reason: 'You are already a member of this workspace.' };
  }

  return { valid: true };
}

export function savePendingInviteId(inviteId: string | null | undefined): void {
  if (typeof window === 'undefined') return;
  const clean = sanitizeInviteParam(inviteId);
  if (!clean) return;
  try {
    window.sessionStorage.setItem(PENDING_INVITE_STORAGE_KEY, clean);
  } catch {
    // Ignore storage unavailability
  }
}

export function readPendingInviteId(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    return sanitizeInviteParam(window.sessionStorage.getItem(PENDING_INVITE_STORAGE_KEY));
  } catch {
    return null;
  }
}

export function clearPendingInviteId(): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.removeItem(PENDING_INVITE_STORAGE_KEY);
  } catch {
    // Ignore storage unavailability
  }
}
