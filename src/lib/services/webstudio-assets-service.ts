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
import type { WebStudioAsset, WebStudioAssetKind } from '@/lib/types/webstudio';
import {
  compressImageToDataUrl,
  deleteAssetBlob,
  putAssetBlob,
} from '@/lib/webstudio/blob-store';
import { makeNodeId } from '@/lib/webstudio/history-manager';
import { AppError } from '@/lib/utils/errors';

const MAX_FIRESTORE_ASSET_CHARS = 450_000;

function toDate(value: unknown): Date {
  if (value && typeof value === 'object' && 'toDate' in value && typeof (value as Timestamp).toDate === 'function') {
    return (value as Timestamp).toDate();
  }
  return value instanceof Date ? value : new Date();
}

function mapAsset(id: string, data: Record<string, unknown>): WebStudioAsset {
  return {
    id,
    organizationId: String(data.organizationId ?? ''),
    workspaceId: String(data.workspaceId ?? ''),
    projectId: typeof data.projectId === 'string' ? data.projectId : null,
    name: String(data.name ?? 'Asset'),
    kind: (data.kind as WebStudioAssetKind) || 'image',
    mimeType: String(data.mimeType ?? 'application/octet-stream'),
    urlOrData: String(data.urlOrData ?? ''),
    width: typeof data.width === 'number' ? data.width : null,
    height: typeof data.height === 'number' ? data.height : null,
    sizeBytes: typeof data.sizeBytes === 'number' ? data.sizeBytes : 0,
    altText: String(data.altText ?? ''),
    tags: Array.isArray(data.tags) ? data.tags.map(String) : [],
    createdBy: String(data.createdBy ?? ''),
    createdAt: toDate(data.createdAt),
    updatedAt: toDate(data.updatedAt),
  };
}

export async function getWorkspaceWebStudioAssets(
  workspaceId: string,
  maxItems = 150
): Promise<WebStudioAsset[]> {
  const db = requireFirebaseDb();
  const q = query(
    collection(db, COLLECTIONS.WEBSTUDIO_ASSETS),
    where('workspaceId', '==', workspaceId),
    orderBy('updatedAt', 'desc'),
    limit(maxItems)
  );
  const snap = await getDocs(q);
  return snap.docs.map((d) => mapAsset(d.id, d.data()));
}

export async function createWebStudioAssetRecord(params: {
  organizationId: string;
  workspaceId: string;
  projectId?: string | null;
  createdBy: string;
  name: string;
  kind: WebStudioAssetKind;
  mimeType: string;
  urlOrData: string;
  width?: number | null;
  height?: number | null;
  sizeBytes?: number;
  altText?: string;
  tags?: string[];
}): Promise<WebStudioAsset> {
  const cleanName = params.name.trim();
  if (!cleanName) {
    throw new AppError('Asset name is required.', 'webstudio/invalid-asset', 400);
  }
  if (!params.urlOrData || params.urlOrData.length > MAX_FIRESTORE_ASSET_CHARS) {
    throw new AppError(
      'Asset data is empty or exceeds the 450 KB Spark inline budget.',
      'webstudio/asset-too-large',
      400
    );
  }

  const db = requireFirebaseDb();
  const ref = doc(collection(db, COLLECTIONS.WEBSTUDIO_ASSETS));
  const payload = {
    organizationId: params.organizationId,
    workspaceId: params.workspaceId,
    projectId: params.projectId ?? null,
    name: cleanName.slice(0, 140),
    kind: params.kind,
    mimeType: params.mimeType.slice(0, 120),
    urlOrData: params.urlOrData,
    width: params.width ?? null,
    height: params.height ?? null,
    sizeBytes: params.sizeBytes ?? params.urlOrData.length,
    altText: (params.altText ?? cleanName).trim().slice(0, 300),
    tags: (params.tags ?? []).slice(0, 10),
    createdBy: params.createdBy,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  await setDoc(ref, payload);
  const now = new Date();
  return {
    id: ref.id,
    ...payload,
    createdAt: now,
    updatedAt: now,
  };
}

export async function uploadAssetFile(params: {
  file: File;
  organizationId: string;
  workspaceId: string;
  projectId?: string | null;
  createdBy: string;
}): Promise<WebStudioAsset> {
  const { file } = params;
  const lower = file.name.toLowerCase();

  if (file.type === 'image/svg+xml' || lower.endsWith('.svg')) {
    if (file.size > 350_000) {
      throw new AppError('SVG files must be 350 KB or smaller.', 'webstudio/svg-too-large', 400);
    }
    const text = await file.text();
    if (!text.toLowerCase().includes('<svg')) {
      throw new AppError('Invalid SVG markup in uploaded file.', 'webstudio/invalid-svg', 400);
    }
    // Strip embedded <script> tags cleanly for safety
    const sanitizedSvg = text.replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, '');
    const dataUrl = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(sanitizedSvg)}`;
    return createWebStudioAssetRecord({
      organizationId: params.organizationId,
      workspaceId: params.workspaceId,
      projectId: params.projectId,
      createdBy: params.createdBy,
      name: file.name,
      kind: 'svg',
      mimeType: 'image/svg+xml',
      urlOrData: dataUrl,
      sizeBytes: file.size,
      altText: file.name.replace(/\.svg$/i, ''),
    });
  }

  if (file.type.startsWith('image/') || /\.(png|jpe?g|webp|gif|avif)$/i.test(lower)) {
    const compressed = await compressImageToDataUrl(file);
    return createWebStudioAssetRecord({
      organizationId: params.organizationId,
      workspaceId: params.workspaceId,
      projectId: params.projectId,
      createdBy: params.createdBy,
      name: file.name,
      kind: 'image',
      mimeType: compressed.mimeType,
      urlOrData: compressed.dataUrl,
      width: compressed.width,
      height: compressed.height,
      sizeBytes: Math.round(compressed.dataUrl.length * 0.75),
      altText: file.name.replace(/\.[a-z0-9]+$/i, ''),
    });
  }

  if (file.type.startsWith('video/') || /\.(mp4|webm|ogg)$/i.test(lower)) {
    if (file.size > 25 * 1024 * 1024) {
      throw new AppError(
        'Local videos above 25 MB should be linked via external MP4/YouTube URL for optimal browser performance.',
        'webstudio/video-too-large',
        400
      );
    }
    const blobId = makeNodeId('vid');
    await putAssetBlob(blobId, file);
    return createWebStudioAssetRecord({
      organizationId: params.organizationId,
      workspaceId: params.workspaceId,
      projectId: params.projectId,
      createdBy: params.createdBy,
      name: file.name,
      kind: 'video',
      mimeType: file.type || 'video/mp4',
      urlOrData: `idb://${blobId}`,
      sizeBytes: file.size,
      altText: file.name,
    });
  }

  if (/\.(woff2?|ttf|otf)$/i.test(lower)) {
    if (file.size > 320_000) {
      throw new AppError(
        'Custom font files above 320 KB should be linked via Google Fonts / CSS URL.',
        'webstudio/font-too-large',
        400
      );
    }
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result ?? ''));
      reader.onerror = () => reject(new Error('Failed to read font file.'));
      reader.readAsDataURL(file);
    });
    return createWebStudioAssetRecord({
      organizationId: params.organizationId,
      workspaceId: params.workspaceId,
      projectId: params.projectId,
      createdBy: params.createdBy,
      name: file.name,
      kind: 'font',
      mimeType: file.type || 'font/woff2',
      urlOrData: dataUrl,
      sizeBytes: file.size,
      altText: file.name,
    });
  }

  throw new AppError(
    'Unsupported asset format. Use PNG, JPG, WebP, GIF, SVG, MP4, WebM, WOFF2, or TTF.',
    'webstudio/unsupported-file',
    400
  );
}

export async function updateWebStudioAsset(
  assetId: string,
  updates: Partial<Pick<WebStudioAsset, 'name' | 'altText' | 'tags' | 'urlOrData'>>
): Promise<void> {
  const db = requireFirebaseDb();
  const payload: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };
  if (updates.name !== undefined) payload.name = updates.name.trim().slice(0, 140);
  if (updates.altText !== undefined) payload.altText = updates.altText.trim().slice(0, 300);
  if (updates.tags !== undefined) payload.tags = updates.tags.slice(0, 10);
  if (updates.urlOrData !== undefined) payload.urlOrData = updates.urlOrData;
  await updateDoc(doc(db, COLLECTIONS.WEBSTUDIO_ASSETS, assetId), payload);
}

export async function deleteWebStudioAsset(asset: WebStudioAsset): Promise<void> {
  const db = requireFirebaseDb();
  if (asset.urlOrData.startsWith('idb://')) {
    await deleteAssetBlob(asset.urlOrData.slice('idb://'.length));
  }
  await deleteDoc(doc(db, COLLECTIONS.WEBSTUDIO_ASSETS, asset.id));
}
