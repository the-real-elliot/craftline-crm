import {
  collection,
  deleteDoc,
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
  type Timestamp,
} from 'firebase/firestore';
import { COLLECTIONS, requireFirebaseDb } from '@/lib/firebase/firestore';
import type { WebStudioProject, WebStudioVersion } from '@/lib/types/webstudio';
import type { WebStudioSnapshot } from '@/lib/webstudio/history-manager';
import {
  createInitialSnapshot,
  deserializeSnapshot,
  serializeSnapshot,
  snapshotFromProject,
  validateProjectName,
} from '@/lib/webstudio/project-serializer';
import { ensureDefaultWebsiteSubdomain } from '@/lib/services/webstudio-domains-service';
import { AppError } from '@/lib/utils/errors';

const MAX_PROJECT_JSON_BYTES = 850_000;
const DRAFT_KEY_PREFIX = 'craftline_webstudio_draft_v1_';

function toDate(value: unknown): Date {
  if (value && typeof value === 'object' && 'toDate' in value && typeof (value as Timestamp).toDate === 'function') {
    return (value as Timestamp).toDate();
  }
  return value instanceof Date ? value : new Date();
}

function mapProject(id: string, data: Record<string, unknown>): WebStudioProject {
  const snapshot =
    typeof data.snapshotJson === 'string'
      ? deserializeSnapshot(data.snapshotJson)
      : createInitialSnapshot(String(data.name ?? 'Untitled Website'));

  return {
    id,
    organizationId: String(data.organizationId ?? ''),
    workspaceId: String(data.workspaceId ?? ''),
    name: String(data.name ?? 'Untitled Website'),
    description: String(data.description ?? ''),
    templateId: typeof data.templateId === 'string' ? data.templateId : null,
    activePageId: snapshot.activePageId,
    pages: snapshot.pages,
    components: snapshot.components,
    designSystem: snapshot.designSystem,
    globalSettings: snapshot.globalSettings,
    createdBy: String(data.createdBy ?? ''),
    updatedBy: String(data.updatedBy ?? ''),
    createdAt: toDate(data.createdAt),
    updatedAt: toDate(data.updatedAt),
  };
}

export async function getWorkspaceWebStudioProjects(
  workspaceId: string,
  maxItems = 50
): Promise<WebStudioProject[]> {
  const db = requireFirebaseDb();
  const q = query(
    collection(db, COLLECTIONS.WEBSTUDIO_PROJECTS),
    where('workspaceId', '==', workspaceId),
    orderBy('updatedAt', 'desc'),
    limit(maxItems)
  );
  const snap = await getDocs(q);
  return snap.docs.map((d) => mapProject(d.id, d.data()));
}

export async function getWebStudioProjectById(projectId: string): Promise<WebStudioProject | null> {
  const db = requireFirebaseDb();
  const snap = await getDoc(doc(db, COLLECTIONS.WEBSTUDIO_PROJECTS, projectId));
  if (!snap.exists()) return null;
  return mapProject(snap.id, snap.data());
}

export async function createWebStudioProject(params: {
  organizationId: string;
  workspaceId: string;
  createdBy: string;
  name: string;
  description?: string;
  templateId?: string | null;
  initialSnapshot?: WebStudioSnapshot;
}): Promise<WebStudioProject> {
  const check = validateProjectName(params.name);
  if (!check.valid) {
    throw new AppError(check.error ?? 'Invalid website name.', 'webstudio/invalid-name', 400);
  }

  const snapshot = params.initialSnapshot ?? createInitialSnapshot(params.name);
  const snapshotJson = serializeSnapshot(snapshot);
  if (snapshotJson.length > MAX_PROJECT_JSON_BYTES) {
    throw new AppError(
      'Initial website data exceeds Firestore document limit (850 KB). Remove heavy embedded images.',
      'webstudio/payload-too-large',
      400
    );
  }

  const db = requireFirebaseDb();
  const ref = doc(collection(db, COLLECTIONS.WEBSTUDIO_PROJECTS));
  const payload = {
    organizationId: params.organizationId,
    workspaceId: params.workspaceId,
    name: params.name.trim(),
    description: (params.description ?? '').trim(),
    templateId: params.templateId ?? null,
    pageCount: snapshot.pages.length,
    snapshotJson,
    createdBy: params.createdBy,
    updatedBy: params.createdBy,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  await setDoc(ref, payload);

  const now = new Date();
  const createdProject: WebStudioProject = {
    id: ref.id,
    organizationId: params.organizationId,
    workspaceId: params.workspaceId,
    name: params.name.trim(),
    description: (params.description ?? '').trim(),
    templateId: params.templateId ?? null,
    activePageId: snapshot.activePageId,
    pages: snapshot.pages,
    components: snapshot.components,
    designSystem: snapshot.designSystem,
    globalSettings: snapshot.globalSettings,
    createdBy: params.createdBy,
    updatedBy: params.createdBy,
    createdAt: now,
    updatedAt: now,
  };

  // Non-blocking provisioning of `{slug}.craftline.site` default subdomain for managers+
  await ensureDefaultWebsiteSubdomain({
    organizationId: params.organizationId,
    workspaceId: params.workspaceId,
    website: createdProject,
    actorId: params.createdBy,
  }).catch(() => {});

  return createdProject;
}

export async function saveWebStudioProjectSnapshot(params: {
  projectId: string;
  updatedBy: string;
  name?: string;
  description?: string;
  snapshot: WebStudioSnapshot;
}): Promise<void> {
  const snapshotJson = serializeSnapshot(params.snapshot);
  if (snapshotJson.length > MAX_PROJECT_JSON_BYTES) {
    throw new AppError(
      'Website project exceeds 850 KB Spark Firestore document budget. Move large media to URL or external CDN.',
      'webstudio/payload-too-large',
      400
    );
  }

  const db = requireFirebaseDb();
  const patch: Record<string, unknown> = {
    snapshotJson,
    pageCount: params.snapshot.pages.length,
    updatedBy: params.updatedBy,
    updatedAt: serverTimestamp(),
  };
  if (params.name !== undefined) {
    const check = validateProjectName(params.name);
    if (!check.valid) {
      throw new AppError(check.error ?? 'Invalid website name.', 'webstudio/invalid-name', 400);
    }
    patch.name = params.name.trim();
  }
  if (params.description !== undefined) {
    patch.description = params.description.trim();
  }

  await updateDoc(doc(db, COLLECTIONS.WEBSTUDIO_PROJECTS, params.projectId), patch);
}

export async function duplicateWebStudioProject(
  source: WebStudioProject,
  actorId: string
): Promise<WebStudioProject> {
  const snapshot = snapshotFromProject(source);
  return createWebStudioProject({
    organizationId: source.organizationId,
    workspaceId: source.workspaceId,
    createdBy: actorId,
    name: `${source.name} Copy`.slice(0, 100),
    description: source.description,
    templateId: source.templateId,
    initialSnapshot: snapshot,
  });
}

export async function deleteWebStudioProject(projectId: string): Promise<void> {
  const db = requireFirebaseDb();
  await deleteDoc(doc(db, COLLECTIONS.WEBSTUDIO_PROJECTS, projectId));
  clearLocalDraft(projectId);
}

export async function getProjectVersions(
  workspaceId: string,
  projectId: string,
  maxItems = 25
): Promise<WebStudioVersion[]> {
  const db = requireFirebaseDb();
  const q = query(
    collection(db, COLLECTIONS.WEBSTUDIO_VERSIONS),
    where('workspaceId', '==', workspaceId),
    where('projectId', '==', projectId),
    orderBy('createdAt', 'desc'),
    limit(maxItems)
  );
  const snap = await getDocs(q);
  return snap.docs.map((d) => {
    const data = d.data();
    return {
      id: d.id,
      projectId: String(data.projectId ?? ''),
      workspaceId: String(data.workspaceId ?? ''),
      organizationId: String(data.organizationId ?? ''),
      label: String(data.label ?? 'Saved Snapshot'),
      summary: String(data.summary ?? ''),
      snapshotJson: String(data.snapshotJson ?? ''),
      createdBy: String(data.createdBy ?? ''),
      createdAt: toDate(data.createdAt),
    };
  });
}

export async function createProjectVersion(params: {
  projectId: string;
  workspaceId: string;
  organizationId: string;
  createdBy: string;
  label: string;
  summary?: string;
  snapshot: WebStudioSnapshot;
}): Promise<WebStudioVersion> {
  const snapshotJson = serializeSnapshot(params.snapshot);
  if (snapshotJson.length > MAX_PROJECT_JSON_BYTES) {
    throw new AppError('Snapshot exceeds 850 KB Spark document limit.', 'webstudio/payload-too-large', 400);
  }

  const db = requireFirebaseDb();
  const ref = doc(collection(db, COLLECTIONS.WEBSTUDIO_VERSIONS));
  const label = params.label.trim() || `Snapshot ${new Date().toLocaleTimeString()}`;
  const summary =
    params.summary?.trim() ||
    `${params.snapshot.pages.length} page(s), ${params.snapshot.components.length} component(s)`;

  await setDoc(ref, {
    projectId: params.projectId,
    workspaceId: params.workspaceId,
    organizationId: params.organizationId,
    label: label.slice(0, 120),
    summary: summary.slice(0, 300),
    snapshotJson,
    createdBy: params.createdBy,
    createdAt: serverTimestamp(),
  });

  return {
    id: ref.id,
    projectId: params.projectId,
    workspaceId: params.workspaceId,
    organizationId: params.organizationId,
    label,
    summary,
    snapshotJson,
    createdBy: params.createdBy,
    createdAt: new Date(),
  };
}

export function saveLocalDraft(projectId: string, snapshot: WebStudioSnapshot): void {
  if (typeof window === 'undefined') return;
  try {
    const payload = JSON.stringify({
      savedAt: Date.now(),
      snapshotJson: serializeSnapshot(snapshot),
    });
    if (payload.length < 1_500_000) {
      window.localStorage.setItem(`${DRAFT_KEY_PREFIX}${projectId}`, payload);
    }
  } catch {
    // Ignore quota errors cleanly
  }
}

export function readLocalDraft(
  projectId: string
): { savedAt: number; snapshot: WebStudioSnapshot } | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(`${DRAFT_KEY_PREFIX}${projectId}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { savedAt?: number; snapshotJson?: string };
    if (typeof parsed.savedAt !== 'number' || typeof parsed.snapshotJson !== 'string') return null;
    return {
      savedAt: parsed.savedAt,
      snapshot: deserializeSnapshot(parsed.snapshotJson),
    };
  } catch {
    return null;
  }
}

export function clearLocalDraft(projectId: string): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(`${DRAFT_KEY_PREFIX}${projectId}`);
  } catch {
    // Ignore errors
  }
}
