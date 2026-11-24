import type { Role } from './member';

export type Permission =
  | 'org:update'
  | 'org:delete'
  | 'org:transfer'
  | 'workspace:create'
  | 'workspace:update'
  | 'workspace:delete'
  | 'members:invite'
  | 'members:remove'
  | 'members:change_role'
  | 'modules:activate'
  | 'modules:deactivate'
  | 'modules:configure'
  | 'records:create'
  | 'records:read'
  | 'records:update'
  | 'records:delete'
  | 'reports:view'
  | 'admin:actions';

export const ROLE_PERMISSIONS: Record<Role, Permission[]> = {
  owner: [
    'org:update', 'org:delete', 'org:transfer',
    'workspace:create', 'workspace:update', 'workspace:delete',
    'members:invite', 'members:remove', 'members:change_role',
    'modules:activate', 'modules:deactivate', 'modules:configure',
    'records:create', 'records:read', 'records:update', 'records:delete',
    'reports:view', 'admin:actions',
  ],
  admin: [
    'org:update',
    'workspace:create', 'workspace:update',
    'members:invite', 'members:remove', 'members:change_role',
    'modules:activate', 'modules:deactivate', 'modules:configure',
    'records:create', 'records:read', 'records:update', 'records:delete',
    'reports:view', 'admin:actions',
  ],
  manager: [
    'members:invite',
    'modules:configure',
    'records:create', 'records:read', 'records:update', 'records:delete',
    'reports:view',
  ],
  member: [
    'records:create', 'records:read', 'records:update',
    'reports:view',
  ],
  viewer: [
    'records:read',
    'reports:view',
  ],
};

export function hasPermission(role: Role, permission: Permission): boolean {
  return ROLE_PERMISSIONS[role]?.includes(permission) ?? false;
}

export function canManageRole(actorRole: Role, targetRole: Role): boolean {
  const hierarchy: Record<Role, number> = {
    owner: 5, admin: 4, manager: 3, member: 2, viewer: 1,
  };
  return hierarchy[actorRole] > hierarchy[targetRole];
}
