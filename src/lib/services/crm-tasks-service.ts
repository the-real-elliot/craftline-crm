import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type Timestamp,
} from 'firebase/firestore';
import { COLLECTIONS, requireFirebaseDb } from '@/lib/firebase/firestore';
import type { CrmTask, CrmTaskPriority } from '@/lib/types/crm';

function toDate(value: unknown): Date {
  if (value && typeof value === 'object' && 'toDate' in value && typeof (value as Timestamp).toDate === 'function') {
    return (value as Timestamp).toDate();
  }
  return value instanceof Date ? value : new Date();
}

function mapTask(id: string, data: Record<string, unknown>): CrmTask {
  return {
    id,
    organizationId: String(data.organizationId ?? ''),
    workspaceId: String(data.workspaceId ?? ''),
    title: String(data.title ?? ''),
    description: String(data.description ?? ''),
    priority: (data.priority as CrmTaskPriority) || 'medium',
    dueDate: String(data.dueDate ?? ''),
    completed: Boolean(data.completed),
    completedAt: data.completedAt ? toDate(data.completedAt) : null,
    assignedTo: typeof data.assignedTo === 'string' ? data.assignedTo : null,
    accountId: typeof data.accountId === 'string' ? data.accountId : null,
    leadId: typeof data.leadId === 'string' ? data.leadId : null,
    contactId: typeof data.contactId === 'string' ? data.contactId : null,
    dealId: typeof data.dealId === 'string' ? data.dealId : null,
    ticketId: typeof data.ticketId === 'string' ? data.ticketId : null,
    reminderSent: Boolean(data.reminderSent),
    createdBy: String(data.createdBy ?? ''),
    createdAt: toDate(data.createdAt),
    updatedAt: toDate(data.updatedAt),
  };
}

export async function getWorkspaceTasks(
  workspaceId: string,
  maxItems: number = 250
): Promise<CrmTask[]> {
  const db = requireFirebaseDb();
  const q = query(
    collection(db, COLLECTIONS.CRM_TASKS),
    where('workspaceId', '==', workspaceId),
    orderBy('dueDate', 'asc'),
    limit(maxItems)
  );
  const snapshot = await getDocs(q);
  return snapshot.docs.map((d) => mapTask(d.id, d.data()));
}

export async function createTask(params: {
  organizationId: string;
  workspaceId: string;
  createdBy: string;
  title: string;
  description?: string;
  priority?: CrmTaskPriority;
  dueDate: string;
  assignedTo?: string | null;
  accountId?: string | null;
  leadId?: string | null;
  contactId?: string | null;
  dealId?: string | null;
  ticketId?: string | null;
}): Promise<CrmTask> {
  const db = requireFirebaseDb();
  const ref = doc(collection(db, COLLECTIONS.CRM_TASKS));

  await setDoc(ref, {
    organizationId: params.organizationId,
    workspaceId: params.workspaceId,
    title: params.title.trim(),
    description: (params.description ?? '').trim(),
    priority: params.priority ?? 'medium',
    dueDate: params.dueDate,
    completed: false,
    completedAt: null,
    assignedTo: params.assignedTo ?? null,
    accountId: params.accountId ?? null,
    leadId: params.leadId ?? null,
    contactId: params.contactId ?? null,
    dealId: params.dealId ?? null,
    ticketId: params.ticketId ?? null,
    reminderSent: false,
    createdBy: params.createdBy,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  return {
    id: ref.id,
    organizationId: params.organizationId,
    workspaceId: params.workspaceId,
    title: params.title.trim(),
    description: (params.description ?? '').trim(),
    priority: params.priority ?? 'medium',
    dueDate: params.dueDate,
    completed: false,
    completedAt: null,
    assignedTo: params.assignedTo ?? null,
    accountId: params.accountId ?? null,
    leadId: params.leadId ?? null,
    contactId: params.contactId ?? null,
    dealId: params.dealId ?? null,
    ticketId: params.ticketId ?? null,
    reminderSent: false,
    createdBy: params.createdBy,
    createdAt: new Date(),
    updatedAt: new Date(),
  };
}

export async function toggleTaskComplete(taskId: string, completed: boolean): Promise<void> {
  const db = requireFirebaseDb();
  await updateDoc(doc(db, COLLECTIONS.CRM_TASKS, taskId), {
    completed,
    completedAt: completed ? serverTimestamp() : null,
    updatedAt: serverTimestamp(),
  });
}

export async function updateTask(
  taskId: string,
  updates: Partial<
    Pick<
      CrmTask,
      | 'title'
      | 'description'
      | 'priority'
      | 'dueDate'
      | 'assignedTo'
      | 'accountId'
      | 'leadId'
      | 'contactId'
      | 'dealId'
      | 'ticketId'
    >
  >
): Promise<void> {
  const db = requireFirebaseDb();
  await updateDoc(doc(db, COLLECTIONS.CRM_TASKS, taskId), {
    ...updates,
    ...(updates.title !== undefined ? { title: updates.title.trim() } : {}),
    ...(updates.description !== undefined ? { description: updates.description.trim() } : {}),
    updatedAt: serverTimestamp(),
  });
}

export async function deleteTask(taskId: string): Promise<void> {
  const db = requireFirebaseDb();
  await deleteDoc(doc(db, COLLECTIONS.CRM_TASKS, taskId));
}
