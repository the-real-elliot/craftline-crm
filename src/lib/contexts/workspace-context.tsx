'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { useAuth } from '@/lib/hooks/use-auth';
import type { Organization } from '@/lib/types/organization';
import type { Workspace } from '@/lib/types/workspace';
import type { Role, WorkspaceMember } from '@/lib/types/member';
import type { WorkspaceModule } from '@/lib/types/module';
import { getUserMemberships } from '@/lib/services/member-service';
import { getOrganizationsByIds } from '@/lib/services/organization-service';
import { getWorkspacesByIds } from '@/lib/services/workspace-service';
import { getWorkspaceModules } from '@/lib/services/module-service';
import { getUserPreferences, updateUserPreferences } from '@/lib/services/user-service';

interface WorkspaceContextValue {
  organizations: Organization[];
  currentOrganization: Organization | null;
  workspaces: Workspace[];
  currentWorkspace: Workspace | null;
  memberships: WorkspaceMember[];
  currentMembership: WorkspaceMember | null;
  currentRole: Role | null;
  workspaceModules: WorkspaceModule[];
  loading: boolean;
  error: string | null;
  switchWorkspace: (workspaceId: string) => Promise<void>;
  switchOrganization: (organizationId: string) => Promise<void>;
  refreshWorkspaceData: () => Promise<void>;
}

const WorkspaceContext = createContext<WorkspaceContextValue | null>(null);

export function WorkspaceProvider({ children }: { children: ReactNode }) {
  const { user, loading: authLoading } = useAuth();

  const [organizations, setOrganizations] = useState<Organization[]>([]);
  const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
  const [memberships, setMemberships] = useState<WorkspaceMember[]>([]);
  const [workspaceModules, setWorkspaceModules] = useState<WorkspaceModule[]>([]);
  const [selectedWorkspaceId, setSelectedWorkspaceId] = useState<string | null>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const loadAll = useCallback(async (uid: string) => {
    setLoading(true);
    setError(null);
    try {
      const [userMemberships, prefs] = await Promise.all([
        getUserMemberships(uid),
        getUserPreferences(uid).catch(() => null),
      ]);

      setMemberships(userMemberships);

      if (userMemberships.length === 0) {
        setWorkspaces([]);
        setOrganizations([]);
        setWorkspaceModules([]);
        setSelectedWorkspaceId(null);
        setLoading(false);
        return;
      }

      const wsIds = userMemberships.map((m) => m.workspaceId);
      const orgIds = userMemberships.map((m) => m.organizationId);

      const [loadedWorkspaces, fetchedOrgs] = await Promise.all([
        getWorkspacesByIds(wsIds),
        getOrganizationsByIds(orgIds),
      ]);

      // Ensure non-owner workspace members still resolve organization display metadata
      // from their workspace/membership snapshots without weakening org owner rules.
      const orgMap = new Map<string, Organization>(fetchedOrgs.map((o) => [o.id, o]));
      for (const ws of loadedWorkspaces) {
        if (!orgMap.has(ws.organizationId)) {
          const matchingMember = userMemberships.find(
            (m) => m.workspaceId === ws.id && m.organizationName
          );
          const fallbackName = ws.organizationName || matchingMember?.organizationName || 'Organization';
          orgMap.set(ws.organizationId, {
            id: ws.organizationId,
            name: fallbackName,
            slug: '',
            description: '',
            ownerId: ws.ownerId,
            businessType: ws.organizationBusinessType || 'Workspace Organization',
            logoURL: null,
            memberCount: 1,
            createdAt: ws.createdAt,
            updatedAt: ws.updatedAt,
          });
        }
      }
      const loadedOrgs = Array.from(orgMap.values());

      setWorkspaces(loadedWorkspaces);
      setOrganizations(loadedOrgs);

      const preferredWs = prefs?.lastWorkspaceId;
      const validPreferred = loadedWorkspaces.find((w) => w.id === preferredWs);
      const activeWs = validPreferred ?? loadedWorkspaces[0] ?? null;

      setSelectedWorkspaceId(activeWs?.id ?? null);

      if (activeWs) {
        const mods = await getWorkspaceModules(activeWs.id);
        setWorkspaceModules(mods);
      } else {
        setWorkspaceModules([]);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load workspace context.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      // Reset state in async microtask to satisfy react-hooks/set-state-in-effect
      Promise.resolve().then(() => {
        setOrganizations([]);
        setWorkspaces([]);
        setMemberships([]);
        setWorkspaceModules([]);
        setSelectedWorkspaceId(null);
        setError(null);
        setLoading(false);
      });
      return;
    }

    void Promise.resolve().then(() => loadAll(user.uid));
  }, [user, authLoading, loadAll]);

  const currentWorkspace = useMemo(
    () => workspaces.find((w) => w.id === selectedWorkspaceId) ?? null,
    [workspaces, selectedWorkspaceId]
  );

  const currentOrganization = useMemo(() => {
    if (!currentWorkspace) return organizations[0] ?? null;
    return organizations.find((o) => o.id === currentWorkspace.organizationId) ?? null;
  }, [organizations, currentWorkspace]);

  const currentMembership = useMemo(() => {
    if (!currentWorkspace) return null;
    return memberships.find((m) => m.workspaceId === currentWorkspace.id) ?? null;
  }, [memberships, currentWorkspace]);

  const currentRole = currentMembership?.role ?? null;

  const switchWorkspace = useCallback(
    async (workspaceId: string) => {
      const target = workspaces.find((w) => w.id === workspaceId);
      if (!target || !user) return;

      setSelectedWorkspaceId(target.id);
      try {
        const mods = await getWorkspaceModules(target.id);
        setWorkspaceModules(mods);
        await updateUserPreferences(user.uid, {
          lastWorkspaceId: target.id,
          lastOrganizationId: target.organizationId,
        });
      } catch {
        // Non-fatal preference sync failure
      }
    },
    [workspaces, user]
  );

  const switchOrganization = useCallback(
    async (organizationId: string) => {
      const firstWsInOrg = workspaces.find((w) => w.organizationId === organizationId);
      if (firstWsInOrg) {
        await switchWorkspace(firstWsInOrg.id);
      }
    },
    [workspaces, switchWorkspace]
  );

  const refreshWorkspaceData = useCallback(async () => {
    if (!user) return;
    await loadAll(user.uid);
  }, [user, loadAll]);

  return (
    <WorkspaceContext
      value={{
        organizations,
        currentOrganization,
        workspaces,
        currentWorkspace,
        memberships,
        currentMembership,
        currentRole,
        workspaceModules,
        loading,
        error,
        switchWorkspace,
        switchOrganization,
        refreshWorkspaceData,
      }}
    >
      {children}
    </WorkspaceContext>
  );
}

export function useWorkspaceContext(): WorkspaceContextValue {
  const ctx = useContext(WorkspaceContext);
  if (!ctx) {
    throw new Error('useWorkspaceContext must be used within WorkspaceProvider');
  }
  return ctx;
}
