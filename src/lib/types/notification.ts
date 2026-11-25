import type { Role } from './member';

export type NotificationType = 'info' | 'success' | 'warning' | 'error' | 'invitation' | 'module' | 'member';

export interface Notification {
  id: string;
  userId: string;
  workspaceId: string;
  organizationId: string;
  type: NotificationType;
  title: string;
  message: string;
  isRead: boolean;
  actionUrl: string | null;
  invitationId?: string | null;
  invitedWorkspaceName?: string | null;
  invitedOrganizationName?: string | null;
  invitedRole?: Role | null;
  inviterName?: string | null;
  createdAt: Date;
  readAt: Date | null;
}
