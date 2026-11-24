import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type Timestamp,
} from 'firebase/firestore';
import { COLLECTIONS, requireFirebaseDb } from '@/lib/firebase/firestore';
import {
  DEFAULT_PIPELINE_STAGES,
  deriveDealStatus,
  type CrmDeal,
  type CrmDealHistoryEntry,
  type DealStage,
  type PipelineStageConfig,
} from '@/lib/types/crm';
import { validateDealTransition } from '@/lib/utils/crm-validation';
import { AppError } from '@/lib/utils/errors';

function toDate(value: unknown): Date {
  if (value && typeof value === 'object' && 'toDate' in value && typeof (value as Timestamp).toDate === 'function') {
    return (value as Timestamp).toDate();
  }
  return value instanceof Date ? value : new Date();
}

function mapDeal(id: string, data: Record<string, unknown>): CrmDeal {
  const stage = (data.stage as DealStage) || 'new';
  return {
    id,
    organizationId: String(data.organizationId ?? ''),
    workspaceId: String(data.workspaceId ?? ''),
    title: String(data.title ?? ''),
    value: typeof data.value === 'number' ? data.value : 0,
    stage,
    status: deriveDealStatus(stage),
    expectedCloseDate: String(data.expectedCloseDate ?? ''),
    contactId: typeof data.contactId === 'string' ? data.contactId : null,
    contactName: String(data.contactName ?? ''),
    assignedTo: typeof data.assignedTo === 'string' ? data.assignedTo : null,
    notes: String(data.notes ?? ''),
    history: Array.isArray(data.history) ? (data.history as CrmDealHistoryEntry[]) : [],
    createdBy: String(data.createdBy ?? ''),
    createdAt: toDate(data.createdAt),
    updatedAt: toDate(data.updatedAt),
  };
}

export async function getPipelineStages(workspaceId: string): Promise<PipelineStageConfig[]> {
  const db = requireFirebaseDb();
  const snap = await getDoc(doc(db, COLLECTIONS.CRM_PIPELINES, workspaceId));
  if (!snap.exists()) return DEFAULT_PIPELINE_STAGES;
  const data = snap.data();
  if (!Array.isArray(data.stages) || data.stages.length === 0) {
    return DEFAULT_PIPELINE_STAGES;
  }
  return data.stages as PipelineStageConfig[];
}

export async function savePipelineStages(
  workspaceId: string,
  organizationId: string,
  stages: PipelineStageConfig[]
): Promise<void> {
  const db = requireFirebaseDb();
  await setDoc(doc(db, COLLECTIONS.CRM_PIPELINES, workspaceId), {
    workspaceId,
    organizationId,
    stages,
    updatedAt: serverTimestamp(),
  });
}

export async function getWorkspaceDeals(workspaceId: string): Promise<CrmDeal[]> {
  const db = requireFirebaseDb();
  const q = query(
    collection(db, COLLECTIONS.CRM_DEALS),
    where('workspaceId', '==', workspaceId),
    orderBy('updatedAt', 'desc')
  );
  const snapshot = await getDocs(q);
  return snapshot.docs.map((d) => mapDeal(d.id, d.data()));
}

export async function createDeal(params: {
  organizationId: string;
  workspaceId: string;
  createdBy: string;
  title: string;
  value: number;
  stage?: DealStage;
  expectedCloseDate?: string;
  contactId?: string | null;
  contactName?: string;
  assignedTo?: string | null;
  notes?: string;
}): Promise<CrmDeal> {
  const db = requireFirebaseDb();
  const ref = doc(collection(db, COLLECTIONS.CRM_DEALS));
  const stage: DealStage = params.stage ?? 'new';
  const status = deriveDealStatus(stage);
  const history: CrmDealHistoryEntry[] = [
    {
      fromStage: null,
      toStage: stage,
      by: params.createdBy,
      at: new Date().toISOString(),
      note: 'Deal created',
    },
  ];

  await setDoc(ref, {
    organizationId: params.organizationId,
    workspaceId: params.workspaceId,
    title: params.title.trim(),
    value: params.value,
    stage,
    status,
    expectedCloseDate: params.expectedCloseDate ?? '',
    contactId: params.contactId ?? null,
    contactName: params.contactName ?? '',
    assignedTo: params.assignedTo ?? null,
    notes: (params.notes ?? '').trim(),
    history,
    createdBy: params.createdBy,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  return {
    id: ref.id,
    organizationId: params.organizationId,
    workspaceId: params.workspaceId,
    title: params.title.trim(),
    value: params.value,
    stage,
    status,
    expectedCloseDate: params.expectedCloseDate ?? '',
    contactId: params.contactId ?? null,
    contactName: params.contactName ?? '',
    assignedTo: params.assignedTo ?? null,
    notes: (params.notes ?? '').trim(),
    history,
    createdBy: params.createdBy,
    createdAt: new Date(),
    updatedAt: new Date(),
  };
}

export async function transitionDealStage(
  deal: CrmDeal,
  nextStage: DealStage,
  actorId: string,
  note?: string
): Promise<void> {
  const check = validateDealTransition(deal.stage, nextStage);
  if (!check.valid) {
    throw new AppError(check.error ?? 'Invalid stage transition.', 'crm/invalid-transition', 400);
  }

  const db = requireFirebaseDb();
  const nextHistory: CrmDealHistoryEntry[] = [
    ...deal.history,
    {
      fromStage: deal.stage,
      toStage: nextStage,
      by: actorId,
      at: new Date().toISOString(),
      ...(note ? { note } : {}),
    },
  ];

  await updateDoc(doc(db, COLLECTIONS.CRM_DEALS, deal.id), {
    stage: nextStage,
    status: deriveDealStatus(nextStage),
    history: nextHistory,
    updatedAt: serverTimestamp(),
  });
}

export async function updateDeal(
  dealId: string,
  updates: Partial<
    Pick<CrmDeal, 'title' | 'value' | 'expectedCloseDate' | 'contactId' | 'contactName' | 'assignedTo' | 'notes'>
  >
): Promise<void> {
  const db = requireFirebaseDb();
  await updateDoc(doc(db, COLLECTIONS.CRM_DEALS, dealId), {
    ...updates,
    updatedAt: serverTimestamp(),
  });
}

export async function deleteDeal(dealId: string): Promise<void> {
  const db = requireFirebaseDb();
  await deleteDoc(doc(db, COLLECTIONS.CRM_DEALS, dealId));
}
