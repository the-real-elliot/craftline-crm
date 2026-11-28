import {
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  updateDoc,
  where,
  writeBatch,
  type Timestamp,
} from 'firebase/firestore';
import { COLLECTIONS, requireFirebaseDb } from '@/lib/firebase/firestore';
import type { CreateWorkspaceInput, Workspace } from '@/lib/types/workspace';
import type { Role } from '@/lib/types/member';
import { generateSlug } from '@/lib/utils/validation';
import { upsertOrganizationMember } from '@/lib/services/member-service';

function toDate(value: unknown): Date {
  if (value && typeof value === 'object' && 'toDate' in value && typeof (value as Timestamp).toDate === 'function') {
    return (value as Timestamp).toDate();
  }
  return value instanceof Date ? value : new Date();
}

function mapWorkspace(id: string, data: Record<string, unknown>): Workspace {
  return {
    id,
    organizationId: String(data.organizationId ?? ''),
    organizationName: typeof data.organizationName === 'string' ? data.organizationName : undefined,
    organizationBusinessType:
      typeof data.organizationBusinessType === 'string' ? data.organizationBusinessType : undefined,
    name: String(data.name ?? ''),
    slug: String(data.slug ?? ''),
    description: String(data.description ?? ''),
    ownerId: String(data.ownerId ?? ''),
    createdAt: toDate(data.createdAt),
    updatedAt: toDate(data.updatedAt),
  };
}

/**
 * Atomically creates a workspace and the creator's owner membership document
 * (`{workspaceId}_{userId}`).
 */
export async function createWorkspace(
  owner: { uid: string; displayName: string; email: string; photoURL?: string | null },
  input: CreateWorkspaceInput
): Promise<Workspace> {
  const db = requireFirebaseDb();
  const batch = writeBatch(db);

  const wsRef = doc(collection(db, COLLECTIONS.WORKSPACES));
  const slugBase = generateSlug(input.name) || 'workspace';
  const slug = `${slugBase}-${wsRef.id.slice(0, 6).toLowerCase()}`;

  batch.set(wsRef, {
    organizationId: input.organizationId,
    ...(input.organizationName ? { organizationName: input.organizationName.trim() } : {}),
    ...(input.organizationBusinessType ? { organizationBusinessType: input.organizationBusinessType } : {}),
    name: input.name.trim(),
    slug,
    description: input.description.trim(),
    ownerId: owner.uid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  const memberId = `${wsRef.id}_${owner.uid}`;
  const memberRef = doc(db, COLLECTIONS.WORKSPACE_MEMBERS, memberId);
  const ownerRole: Role = 'owner';

  batch.set(memberRef, {
    userId: owner.uid,
    workspaceId: wsRef.id,
    organizationId: input.organizationId,
    ...(input.organizationName ? { organizationName: input.organizationName.trim() } : {}),
    role: ownerRole,
    displayName: owner.displayName,
    email: owner.email,
    photoURL: owner.photoURL ?? null,
    joinedAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  await batch.commit();

  await upsertOrganizationMember({
    organizationId: input.organizationId,
    organizationName: input.organizationName,
    workspaceId: wsRef.id,
    userId: owner.uid,
    role: ownerRole,
    displayName: owner.displayName,
    email: owner.email,
    photoURL: owner.photoURL ?? null,
  }).catch(() => {
    // Non-fatal org member sync
  });

  const created = await getWorkspaceById(wsRef.id);
  if (!created) {
    throw new Error('Failed to load created workspace.');
  }
  return created;
}

export async function getWorkspaceById(workspaceId: string): Promise<Workspace | null> {
  const db = requireFirebaseDb();
  const snap = await getDoc(doc(db, COLLECTIONS.WORKSPACES, workspaceId));
  if (!snap.exists()) return null;
  return mapWorkspace(snap.id, snap.data());
}

export async function getWorkspacesByIds(workspaceIds: string[]): Promise<Workspace[]> {
  const uniqueIds = Array.from(new Set(workspaceIds.filter(Boolean)));
  if (uniqueIds.length === 0) return [];

  const results = await Promise.all(uniqueIds.map((id) => getWorkspaceById(id)));
  return results.filter((ws): ws is Workspace => ws !== null);
}

export async function getWorkspacesByOrganization(organizationId: string): Promise<Workspace[]> {
  const db = requireFirebaseDb();
  const q = query(
    collection(db, COLLECTIONS.WORKSPACES),
    where('organizationId', '==', organizationId)
  );
  const snapshot = await getDocs(q);
  return snapshot.docs.map((d) => mapWorkspace(d.id, d.data()));
}

export async function updateWorkspace(
  workspaceId: string,
  updates: Partial<Pick<Workspace, 'name' | 'description'>>
): Promise<void> {
  const db = requireFirebaseDb();
  await updateDoc(doc(db, COLLECTIONS.WORKSPACES, workspaceId), {
    ...updates,
    updatedAt: serverTimestamp(),
  });
}
