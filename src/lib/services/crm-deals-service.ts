import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Timestamp,
} from 'firebase/firestore';
import { COLLECTIONS, requireFirebaseDb } from '@/lib/firebase/firestore';
import {
  DEFAULT_PIPELINE_STAGES,
  deriveDealStatus,
  getStageProbability,
  type CrmDeal,
  type CrmDealHistoryEntry,
  type CrmSource,
  type DealStage,
  type DealType,
  type PipelineStageConfig,
} from '@/lib/types/crm';
import { validateDealTransition, validatePipelineStagesInput } from '@/lib/utils/crm-validation';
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
    dealType:
      data.dealType === 'expansion' || data.dealType === 'renewal' ? data.dealType : 'new_business',
    nextStep: String(data.nextStep ?? ''),
    leadSource: (data.leadSource as CrmSource) || undefined,
    expectedCloseDate: String(data.expectedCloseDate ?? ''),
    accountId: typeof data.accountId === 'string' ? data.accountId : null,
    accountName: String(data.accountName ?? ''),
    contactId: typeof data.contactId === 'string' ? data.contactId : null,
    contactName: String(data.contactName ?? ''),
    assignedTo: typeof data.assignedTo === 'string' ? data.assignedTo : null,
    outcomeNote: String(data.outcomeNote ?? ''),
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
  return (data.stages as PipelineStageConfig[]).map((s) => ({
    ...s,
    probability:
      typeof s.probability === 'number'
        ? s.probability
        : getStageProbability(s.id, DEFAULT_PIPELINE_STAGES),
  }));
}

export async function savePipelineStages(
  workspaceId: string,
  organizationId: string,
  stages: PipelineStageConfig[]
): Promise<void> {
  const check = validatePipelineStagesInput(stages);
  if (!check.valid) {
    throw new AppError(check.error ?? 'Invalid pipeline stages.', 'crm/invalid-pipeline', 400);
  }
  const db = requireFirebaseDb();
  await setDoc(doc(db, COLLECTIONS.CRM_PIPELINES, workspaceId), {
    workspaceId,
    organizationId,
    stages: stages.map((s) => ({
      id: s.id,
      label: s.label.trim(),
      order: s.order,
      probability:
        typeof s.probability === 'number'
          ? s.probability
          : getStageProbability(s.id, DEFAULT_PIPELINE_STAGES),
    })),
    updatedAt: serverTimestamp(),
  });
}

export async function getWorkspaceDeals(
  workspaceId: string,
  maxItems: number = 250
): Promise<CrmDeal[]> {
  const db = requireFirebaseDb();
  const q = query(
    collection(db, COLLECTIONS.CRM_DEALS),
    where('workspaceId', '==', workspaceId),
    orderBy('updatedAt', 'desc'),
    limit(maxItems)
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
  dealType?: DealType;
  nextStep?: string;
  leadSource?: CrmSource;
  expectedCloseDate?: string;
  accountId?: string | null;
  accountName?: string;
  contactId?: string | null;
  contactName?: string;
  assignedTo?: string | null;
  outcomeNote?: string;
  notes?: string;
}): Promise<CrmDeal> {
  const db = requireFirebaseDb();
  const ref = doc(collection(db, COLLECTIONS.CRM_DEALS));
  const stage: DealStage = params.stage ?? 'new';
  const status = deriveDealStatus(stage);
  const outcomeNote = (params.outcomeNote ?? '').trim();
  const history: CrmDealHistoryEntry[] = [
    {
      fromStage: null,
      toStage: stage,
      by: params.createdBy,
      at: new Date().toISOString(),
      note: outcomeNote ? `Deal created (${outcomeNote})` : 'Deal created',
    },
  ];

  await setDoc(ref, {
    organizationId: params.organizationId,
    workspaceId: params.workspaceId,
    title: params.title.trim(),
    value: params.value,
    stage,
    status,
    dealType: params.dealType ?? 'new_business',
    nextStep: (params.nextStep ?? '').trim(),
    leadSource: params.leadSource ?? 'inbound',
    expectedCloseDate: params.expectedCloseDate ?? '',
    accountId: params.accountId ?? null,
    accountName: (params.accountName ?? '').trim(),
    contactId: params.contactId ?? null,
    contactName: params.contactName ?? '',
    assignedTo: params.assignedTo ?? null,
    outcomeNote,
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
    dealType: params.dealType ?? 'new_business',
    nextStep: (params.nextStep ?? '').trim(),
    leadSource: params.leadSource ?? 'inbound',
    expectedCloseDate: params.expectedCloseDate ?? '',
    accountId: params.accountId ?? null,
    accountName: (params.accountName ?? '').trim(),
    contactId: params.contactId ?? null,
    contactName: params.contactName ?? '',
    assignedTo: params.assignedTo ?? null,
    outcomeNote,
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
): Promise<CrmDealHistoryEntry[]> {
  const check = validateDealTransition(deal.stage, nextStage);
  if (!check.valid) {
    throw new AppError(check.error ?? 'Invalid stage transition.', 'crm/invalid-transition', 400);
  }

  const db = requireFirebaseDb();
  const cleanNote = note?.trim() ?? '';
  const nextHistory: CrmDealHistoryEntry[] = [
    ...deal.history,
    {
      fromStage: deal.stage,
      toStage: nextStage,
      by: actorId,
      at: new Date().toISOString(),
      ...(cleanNote ? { note: cleanNote } : {}),
    },
  ];

  const nextStatus = deriveDealStatus(nextStage);
  await updateDoc(doc(db, COLLECTIONS.CRM_DEALS, deal.id), {
    stage: nextStage,
    status: nextStatus,
    ...(nextStage === 'won' || nextStage === 'lost'
      ? { outcomeNote: cleanNote }
      : { outcomeNote: '' }),
    history: nextHistory,
    updatedAt: serverTimestamp(),
  });

  return nextHistory;
}

export async function updateDeal(
  dealId: string,
  updates: Partial<
    Pick<
      CrmDeal,
      | 'title'
      | 'value'
      | 'dealType'
      | 'nextStep'
      | 'leadSource'
      | 'expectedCloseDate'
      | 'accountId'
      | 'accountName'
      | 'contactId'
      | 'contactName'
      | 'assignedTo'
      | 'outcomeNote'
      | 'notes'
    >
  >
): Promise<void> {
  const db = requireFirebaseDb();
  await updateDoc(doc(db, COLLECTIONS.CRM_DEALS, dealId), {
    ...updates,
    ...(updates.title !== undefined ? { title: updates.title.trim() } : {}),
    ...(updates.nextStep !== undefined ? { nextStep: updates.nextStep.trim() } : {}),
    ...(updates.accountName !== undefined ? { accountName: updates.accountName.trim() } : {}),
    ...(updates.notes !== undefined ? { notes: updates.notes.trim() } : {}),
    ...(updates.outcomeNote !== undefined ? { outcomeNote: updates.outcomeNote.trim() } : {}),
    updatedAt: serverTimestamp(),
  });
}

/**
 * Deletes a deal and unlinks referencing CRM tasks & meetings cleanly inside a single batch.
 */
export async function deleteDeal(dealId: string, workspaceId?: string): Promise<void> {
  const db = requireFirebaseDb();
  const dealRef = doc(db, COLLECTIONS.CRM_DEALS, dealId);

  let wsId = workspaceId;
  if (!wsId) {
    const snap = await getDoc(dealRef);
    wsId = snap.exists() ? String(snap.data().workspaceId ?? '') : '';
  }

  const batch = writeBatch(db);
  if (wsId) {
    const [linkedTasksSnap, linkedMeetingsSnap] = await Promise.all([
      getDocs(
        query(
          collection(db, COLLECTIONS.CRM_TASKS),
          where('workspaceId', '==', wsId),
          where('dealId', '==', dealId)
        )
      ),
      getDocs(
        query(
          collection(db, COLLECTIONS.CRM_MEETINGS),
          where('workspaceId', '==', wsId),
          where('dealId', '==', dealId)
        )
      ),
    ]);
    for (const t of linkedTasksSnap.docs) {
      batch.update(t.ref, { dealId: null, updatedAt: serverTimestamp() });
    }
    for (const m of linkedMeetingsSnap.docs) {
      batch.update(m.ref, { dealId: null, updatedAt: serverTimestamp() });
    }
  }

  batch.delete(dealRef);
  await batch.commit();
}
