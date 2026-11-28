export type Role = 'owner' | 'admin' | 'manager' | 'member' | 'viewer';

export const ROLE_HIERARCHY: Record<Role, number> = {
  owner: 5,
  admin: 4,
  manager: 3,
  member: 2,
  viewer: 1,
};

export interface OrganizationMember {
  id: string; // {organizationId}_{userId}
  userId: string;
  organizationId: string;
  organizationName?: string;
  role: Role;
  displayName: string;
  email: string;
  photoURL: string | null;
  joinedAt: Date;
  updatedAt: Date;
}

export interface WorkspaceMember {
  id: string;
  userId: string;
  workspaceId: string;
  organizationId: string;
  organizationName?: string;
  invitationId?: string;
  role: Role;
  displayName: string;
  email: string;
  photoURL: string | null;
  joinedAt: Date;
  updatedAt: Date;
}

export type WorkspaceInvitationStatus = 'pending' | 'accepted' | 'declined' | 'expired';

export type InvitationEmailStatus =
  | 'pending_delivery'
  | 'sending'
  | 'sent'
  | 'failed';

export interface WorkspaceInvitation {
  id: string;
  email: string;
  workspaceId: string;
  organizationId: string;
  workspaceName: string;
  organizationName: string;
  role: Role;
  invitedBy: string;
  invitedByName: string;
  invitedByEmail: string;
  status: WorkspaceInvitationStatus;
  emailDeliveryMode: 'manual_link' | 'worker_resend' | 'queued';
  emailStatus: InvitationEmailStatus;
  emailDeliveryAttemptCount: number;
  emailProvider?: string | null;
  emailMessageId?: string | null;
  emailSentAt?: Date | null;
  emailLastAttemptAt?: Date | null;
  emailSendingStartedAt?: Date | null;
  emailError?: string | null;
  createdAt: Date;
  expiresAt: Date;
  acceptedAt?: Date | null;
  acceptedBy?: string | null;
  declinedAt?: Date | null;
  declinedBy?: string | null;
}

export interface InviteMemberInput {
  email: string;
  role: Role;
  workspaceId: string;
  organizationId: string;
  workspaceName: string;
  organizationName: string;
  invitedByName: string;
  invitedByEmail?: string;
}
