'use client';

import { useCallback } from 'react';
import { useWorkspace } from '@/lib/hooks/use-workspace';
import { canManageRole, hasPermission, type Permission } from '@/lib/types/permissions';
import type { Role } from '@/lib/types/member';

export function usePermissions() {
  const { currentRole } = useWorkspace();

  const can = useCallback(
    (permission: Permission): boolean => {
      if (!currentRole) return false;
      return hasPermission(currentRole, permission);
    },
    [currentRole]
  );

  const canManage = useCallback(
    (targetRole: Role): boolean => {
      if (!currentRole) return false;
      return canManageRole(currentRole, targetRole);
    },
    [currentRole]
  );

  return {
    role: currentRole,
    can,
    canManage,
    isOwner: currentRole === 'owner',
    isAdminOrAbove: currentRole === 'owner' || currentRole === 'admin',
  };
}
