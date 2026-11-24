import {
  collection,
  deleteDoc,
  doc,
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
    contactId: typeof data.contactId === 'string' ? data.contactId : null,
    dealId: typeof data.dealId === 'string' ? data.dealId : null,
    reminderSent: Boolean(data.reminderSent),
    createdBy: String(data.createdBy ?? ''),
    createdAt: toDate(data.createdAt),
    updatedAt: toDate(data.updatedAt),
  };
}

export async function getWorkspaceTasks(workspaceId: string): Promise<CrmTask[]> {
  const db = requireFirebaseDb();
  const q = query(
    collection(db, COLLECTIONS.CRM_TASKS),
    where('workspaceId', '==', workspaceId),
    orderBy('dueDate', 'asc')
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
  contactId?: string | null;
  dealId?: string | null;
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
    contactId: params.contactId ?? null,
    dealId: params.dealId ?? null,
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
    contactId: params.contactId ?? null,
    dealId: params.dealId ?? null,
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
    Pick<CrmTask, 'title' | 'description' | 'priority' | 'dueDate' | 'assignedTo' | 'contactId' | 'dealId'>
  >
): Promise<void> {
  const db = requireFirebaseDb();
  await updateDoc(doc(db, COLLECTIONS.CRM_TASKS, taskId), {
    ...updates,
    updatedAt: serverTimestamp(),
  });
}

export async function deleteTask(taskId: string): Promise<void> {
  const db = requireFirebaseDb();
  await deleteDoc(doc(db, COLLECTIONS.CRM_TASKS, taskId));
}
