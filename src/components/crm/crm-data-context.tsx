'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type Dispatch,
  type ReactNode,
  type SetStateAction,
} from 'react';
import { useWorkspace } from '@/lib/hooks/use-workspace';
import {
  DEFAULT_CRM_SETTINGS,
  DEFAULT_PIPELINE_STAGES,
  type CrmAccount,
  type CrmActivity,
  type CrmContact,
  type CrmDeal,
  type CrmLead,
  type CrmMeeting,
  type CrmSettings,
  type CrmTask,
  type CrmTicket,
  type PipelineStageConfig,
} from '@/lib/types/crm';
import type { WorkspaceMember } from '@/lib/types/member';
import { getWorkspaceAccounts } from '@/lib/services/crm-accounts-service';
import { getWorkspaceContacts } from '@/lib/services/crm-contacts-service';
import { getWorkspaceLeads } from '@/lib/services/crm-leads-service';
import { getPipelineStages, getWorkspaceDeals } from '@/lib/services/crm-deals-service';
import { getWorkspaceTasks } from '@/lib/services/crm-tasks-service';
import { getWorkspaceMeetings } from '@/lib/services/crm-meetings-service';
import { getWorkspaceTickets } from '@/lib/services/crm-tickets-service';
import { getWorkspaceCrmActivities } from '@/lib/services/crm-activities-service';
import { getCrmSettings } from '@/lib/services/crm-settings-service';
import { getWorkspaceMembers } from '@/lib/services/member-service';

interface CrmDataContextValue {
  accounts: CrmAccount[];
  contacts: CrmContact[];
  leads: CrmLead[];
  deals: CrmDeal[];
  tasks: CrmTask[];
  meetings: CrmMeeting[];
  tickets: CrmTicket[];
  crmActivities: CrmActivity[];
  members: WorkspaceMember[];
  stages: PipelineStageConfig[];
  crmSettings: CrmSettings;
  loading: boolean;
  refreshing: boolean;
  error: string | null;
  lastLoadedAt: Date | null;
  refreshCrmData: (force?: boolean) => Promise<void>;
  setAccounts: Dispatch<SetStateAction<CrmAccount[]>>;
  setContacts: Dispatch<SetStateAction<CrmContact[]>>;
  setLeads: Dispatch<SetStateAction<CrmLead[]>>;
  setDeals: Dispatch<SetStateAction<CrmDeal[]>>;
  setTasks: Dispatch<SetStateAction<CrmTask[]>>;
  setMeetings: Dispatch<SetStateAction<CrmMeeting[]>>;
  setTickets: Dispatch<SetStateAction<CrmTicket[]>>;
  setCrmActivities: Dispatch<SetStateAction<CrmActivity[]>>;
  setMembers: Dispatch<SetStateAction<WorkspaceMember[]>>;
  setStages: Dispatch<SetStateAction<PipelineStageConfig[]>>;
  setCrmSettings: Dispatch<SetStateAction<CrmSettings>>;
}

const CrmDataContext = createContext<CrmDataContextValue | null>(null);

const CACHE_TTL_MS = 45_000;

export function CrmDataProvider({ children }: { children: ReactNode }) {
  const { currentWorkspace, currentOrganization, workspaceModules } = useWorkspace();
  const isCrmActive = workspaceModules.some((m) => m.moduleId === 'crm' && m.isActive);

  const [accounts, setAccounts] = useState<CrmAccount[]>([]);
  const [contacts, setContacts] = useState<CrmContact[]>([]);
  const [leads, setLeads] = useState<CrmLead[]>([]);
  const [deals, setDeals] = useState<CrmDeal[]>([]);
  const [tasks, setTasks] = useState<CrmTask[]>([]);
  const [meetings, setMeetings] = useState<CrmMeeting[]>([]);
  const [tickets, setTickets] = useState<CrmTicket[]>([]);
  const [crmActivities, setCrmActivities] = useState<CrmActivity[]>([]);
  const [members, setMembers] = useState<WorkspaceMember[]>([]);
  const [stages, setStages] = useState<PipelineStageConfig[]>(DEFAULT_PIPELINE_STAGES);
  const [crmSettings, setCrmSettings] = useState<CrmSettings>(() => ({
    workspaceId: '',
    organizationId: '',
    ...DEFAULT_CRM_SETTINGS,
    updatedBy: '',
    updatedAt: new Date(),
  }));

  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastLoadedAt, setLastLoadedAt] = useState<Date | null>(null);

  const loadedWorkspaceRef = useRef<string | null>(null);
  const lastFetchedMsRef = useRef<number>(0);

  const fetchAll = useCallback(
    async (wsId: string, orgId: string, force = false) => {
      const now = Date.now();
      if (
        !force &&
        loadedWorkspaceRef.current === wsId &&
        now - lastFetchedMsRef.current < CACHE_TTL_MS
      ) {
        return;
      }

      const initialLoad = loadedWorkspaceRef.current !== wsId;
      if (initialLoad) {
        setLoading(true);
      } else {
        setRefreshing(true);
      }
      setError(null);

      try {
        const [
          loadedAccounts,
          loadedContacts,
          loadedLeads,
          loadedDeals,
          loadedTasks,
          loadedMeetings,
          loadedTickets,
          loadedActivities,
          loadedMembers,
          loadedStages,
          loadedSettings,
        ] = await Promise.all([
          getWorkspaceAccounts(wsId).catch(() => [] as CrmAccount[]),
          getWorkspaceContacts(wsId),
          getWorkspaceLeads(wsId),
          getWorkspaceDeals(wsId),
          getWorkspaceTasks(wsId),
          getWorkspaceMeetings(wsId).catch(() => [] as CrmMeeting[]),
          getWorkspaceTickets(wsId).catch(() => [] as CrmTicket[]),
          getWorkspaceCrmActivities(wsId, 120).catch(() => [] as CrmActivity[]),
          getWorkspaceMembers(wsId).catch(() => [] as WorkspaceMember[]),
          getPipelineStages(wsId).catch(() => DEFAULT_PIPELINE_STAGES),
          getCrmSettings(wsId, orgId).catch(() => ({
            workspaceId: wsId,
            organizationId: orgId,
            ...DEFAULT_CRM_SETTINGS,
            updatedBy: '',
            updatedAt: new Date(),
          })),
        ]);

        setAccounts(loadedAccounts);
        setContacts(loadedContacts);
        setLeads(loadedLeads);
        setDeals(loadedDeals);
        setTasks(loadedTasks);
        setMeetings(loadedMeetings);
        setTickets(loadedTickets);
        setCrmActivities(loadedActivities);
        setMembers(loadedMembers);
        setStages(loadedStages);
        setCrmSettings(loadedSettings);

        loadedWorkspaceRef.current = wsId;
        lastFetchedMsRef.current = Date.now();
        setLastLoadedAt(new Date());
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Unable to load CRM workspace records.');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    []
  );

  const wsId = currentWorkspace?.id ?? '';
  const orgId = currentOrganization?.id ?? currentWorkspace?.organizationId ?? '';

  useEffect(() => {
    if (!wsId || !isCrmActive) {
      loadedWorkspaceRef.current = null;
      return;
    }
    let cancelled = false;
    const timer = window.setTimeout(() => {
      if (!cancelled) {
        void fetchAll(wsId, orgId);
      }
    }, 0);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [wsId, orgId, isCrmActive, fetchAll]);

  const refreshCrmData = useCallback(
    async (force = true) => {
      if (!wsId || !isCrmActive) return;
      await fetchAll(wsId, orgId, force);
    },
    [wsId, orgId, isCrmActive, fetchAll]
  );

  return (
    <CrmDataContext
      value={{
        accounts,
        contacts,
        leads,
        deals,
        tasks,
        meetings,
        tickets,
        crmActivities,
        members,
        stages,
        crmSettings,
        loading,
        refreshing,
        error,
        lastLoadedAt,
        refreshCrmData,
        setAccounts,
        setContacts,
        setLeads,
        setDeals,
        setTasks,
        setMeetings,
        setTickets,
        setCrmActivities,
        setMembers,
        setStages,
        setCrmSettings,
      }}
    >
      {children}
    </CrmDataContext>
  );
}

export function useCrmData(): CrmDataContextValue {
  const ctx = useContext(CrmDataContext);
  if (!ctx) {
    throw new Error('useCrmData must be used within CrmDataProvider');
  }
  return ctx;
}
