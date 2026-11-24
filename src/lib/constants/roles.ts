import type { Role } from '../types/member';

export interface RoleDefinition {
  id: Role;
  label: string;
  description: string;
  color: string;
}

export const ROLE_DEFINITIONS: RoleDefinition[] = [
  { id: 'owner', label: 'Owner', description: 'Full control over the organization and all workspaces.', color: '#287FC1' },
  { id: 'admin', label: 'Administrator', description: 'Manage workspaces, members, and modules.', color: '#65B9F2' },
  { id: 'manager', label: 'Manager', description: 'Configure modules and manage records.', color: '#16A36A' },
  { id: 'member', label: 'Member', description: 'Create and edit records within activated modules.', color: '#D99A32' },
  { id: 'viewer', label: 'Viewer', description: 'View records and reports. Cannot modify data.', color: '#64748B' },
];

export function getRoleDefinition(role: Role): RoleDefinition | undefined {
  return ROLE_DEFINITIONS.find(r => r.id === role);
}
