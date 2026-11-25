import {
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type Timestamp,
} from 'firebase/firestore';
import { COLLECTIONS, requireFirebaseDb } from '@/lib/firebase/firestore';
import type { CreateOrganizationInput, Organization } from '@/lib/types/organization';
import { generateSlug } from '@/lib/utils/validation';

function toDate(value: unknown): Date {
  if (value && typeof value === 'object' && 'toDate' in value && typeof (value as Timestamp).toDate === 'function') {
    return (value as Timestamp).toDate();
  }
  return value instanceof Date ? value : new Date();
}

function mapOrganization(id: string, data: Record<string, unknown>): Organization {
  return {
    id,
    name: String(data.name ?? ''),
    slug: String(data.slug ?? ''),
    description: String(data.description ?? ''),
    ownerId: String(data.ownerId ?? ''),
    businessType: String(data.businessType ?? 'Other'),
    logoURL: typeof data.logoURL === 'string' ? data.logoURL : null,
    memberCount: typeof data.memberCount === 'number' ? data.memberCount : 1,
    createdAt: toDate(data.createdAt),
    updatedAt: toDate(data.updatedAt),
  };
}

export async function createOrganization(
  ownerId: string,
  input: CreateOrganizationInput
): Promise<Organization> {
  const db = requireFirebaseDb();
  const orgRef = doc(collection(db, COLLECTIONS.ORGANIZATIONS));
  const slugBase = generateSlug(input.name) || 'organization';
  const slug = `${slugBase}-${orgRef.id.slice(0, 6).toLowerCase()}`;

  await setDoc(orgRef, {
    name: input.name.trim(),
    slug,
    description: input.description.trim(),
    ownerId,
    businessType: input.businessType,
    logoURL: null,
    memberCount: 1,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  const created = await getOrganizationById(orgRef.id);
  if (!created) {
    throw new Error('Failed to load created organization.');
  }
  return created;
}

export async function getOrganizationById(orgId: string): Promise<Organization | null> {
  const db = requireFirebaseDb();
  const snap = await getDoc(doc(db, COLLECTIONS.ORGANIZATIONS, orgId));
  if (!snap.exists()) return null;
  return mapOrganization(snap.id, snap.data());
}

export async function getUserOwnedOrganizations(userId: string): Promise<Organization[]> {
  const db = requireFirebaseDb();
  const q = query(
    collection(db, COLLECTIONS.ORGANIZATIONS),
    where('ownerId', '==', userId)
  );
  const snapshot = await getDocs(q);
  return snapshot.docs.map((d) => mapOrganization(d.id, d.data()));
}

export async function getOrganizationsByIds(orgIds: string[]): Promise<Organization[]> {
  const uniqueIds = Array.from(new Set(orgIds.filter(Boolean)));
  if (uniqueIds.length === 0) return [];

  const results = await Promise.all(
    uniqueIds.map(async (id) => {
      try {
        return await getOrganizationById(id);
      } catch {
        // Non-owner workspace members rely on workspace-level organization metadata snapshots
        return null;
      }
    })
  );
  return results.filter((org): org is Organization => org !== null);
}

export async function updateOrganization(
  orgId: string,
  updates: Partial<Pick<Organization, 'name' | 'description' | 'businessType' | 'logoURL'>>
): Promise<void> {
  const db = requireFirebaseDb();
  await updateDoc(doc(db, COLLECTIONS.ORGANIZATIONS, orgId), {
    ...updates,
    updatedAt: serverTimestamp(),
  });
}
