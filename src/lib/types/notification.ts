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
  createdAt: Date;
  readAt: Date | null;
}
