'use client';

import { useWorkspaceContext } from '@/lib/contexts/workspace-context';

export function useWorkspace() {
  return useWorkspaceContext();
}
