import {
  collection,
  doc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type Timestamp,
} from 'firebase/firestore';
import { COLLECTIONS, requireFirebaseDb } from '@/lib/firebase/firestore';
import type { WorkspaceModule } from '@/lib/types/module';
import { getModuleById } from '@/lib/constants/modules';
import { AppError } from '@/lib/utils/errors';

function toDate(value: unknown): Date {
  if (value && typeof value === 'object' && 'toDate' in value && typeof (value as Timestamp).toDate === 'function') {
    return (value as Timestamp).toDate();
  }
  return value instanceof Date ? value : new Date();
}

export async function getWorkspaceModules(workspaceId: string): Promise<WorkspaceModule[]> {
  const db = requireFirebaseDb();
  const q = query(
    collection(db, COLLECTIONS.WORKSPACE_MODULES),
    where('workspaceId', '==', workspaceId)
  );
  const snapshot = await getDocs(q);
  return snapshot.docs.map((d) => {
    const data = d.data();
    return {
      id: d.id,
      workspaceId: String(data.workspaceId ?? ''),
      organizationId: String(data.organizationId ?? ''),
      moduleId: String(data.moduleId ?? ''),
      activatedBy: String(data.activatedBy ?? ''),
      activatedAt: toDate(data.activatedAt),
      config: (data.config as Record<string, unknown>) ?? {},
      isActive: Boolean(data.isActive),
    };
  });
}

export async function activateWorkspaceModule(params: {
  workspaceId: string;
  organizationId: string;
  moduleId: string;
  activatedBy: string;
}): Promise<void> {
  const definition = getModuleById(params.moduleId);
  if (!definition) {
    throw new AppError('Unknown module.', 'module/not-found', 404);
  }
  if (definition.status !== 'available') {
    throw new AppError(`${definition.name} is not yet available for activation.`, 'module/unavailable', 400);
  }

  const db = requireFirebaseDb();
  const docId = `${params.workspaceId}_${params.moduleId}`;
  await setDoc(
    doc(db, COLLECTIONS.WORKSPACE_MODULES, docId),
    {
      workspaceId: params.workspaceId,
      organizationId: params.organizationId,
      moduleId: params.moduleId,
      activatedBy: params.activatedBy,
      activatedAt: serverTimestamp(),
      config: {},
      isActive: true,
    },
    { merge: true }
  );
}

export async function deactivateWorkspaceModule(workspaceId: string, moduleId: string): Promise<void> {
  const db = requireFirebaseDb();
  const docId = `${workspaceId}_${moduleId}`;
  await updateDoc(doc(db, COLLECTIONS.WORKSPACE_MODULES, docId), {
    isActive: false,
  });
}

export async function updateWorkspaceModuleConfig(
  workspaceId: string,
  moduleId: string,
  config: Record<string, unknown>
): Promise<void> {
  const db = requireFirebaseDb();
  const docId = `${workspaceId}_${moduleId}`;
  await updateDoc(doc(db, COLLECTIONS.WORKSPACE_MODULES, docId), {
    config,
  });
}
