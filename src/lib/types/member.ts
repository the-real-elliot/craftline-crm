export type Role = 'owner' | 'admin' | 'manager' | 'member' | 'viewer';

export const ROLE_HIERARCHY: Record<Role, number> = {
  owner: 5,
  admin: 4,
  manager: 3,
  member: 2,
  viewer: 1,
};

export interface WorkspaceMember {
  id: string;
  userId: string;
  workspaceId: string;
  organizationId: string;
  role: Role;
  displayName: string;
  email: string;
  photoURL: string | null;
  joinedAt: Date;
  updatedAt: Date;
}

export interface InviteMemberInput {
  email: string;
  role: Role;
  workspaceId: string;
  organizationId: string;
}
