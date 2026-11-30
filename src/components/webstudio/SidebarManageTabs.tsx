'use client';

import { useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Component,
  CopyPlus,
  Eye,
  EyeOff,
  FileText,
  Home,
  Lock,
  RefreshCw,
  Search,
  Trash2,
  Unlock,
  Upload,
} from 'lucide-react';
import { useToast } from '@/components/feedback/toast';
import { useAuth } from '@/lib/hooks/use-auth';
import { useWorkspace } from '@/lib/hooks/use-workspace';
import { resolveAssetUrl, compressImageToDataUrl } from '@/lib/webstudio/blob-store';
import {
  deleteWebStudioAsset,
  updateWebStudioAsset,
  uploadAssetFile,
} from '@/lib/services/webstudio-assets-service';
import { createElementNode } from '@/lib/webstudio/catalog-elements';
import { mapNodes, removeNodesByIds } from '@/lib/webstudio/project-serializer';
import type { WebStudioAsset, WebStudioComponent, WebStudioNode } from '@/lib/types/webstudio';
import { clearWebStudioDragFallback, setWebStudioDragData } from './CanvasViewport';
import { useWebStudio } from './WebStudioContext';

function AssetThumbnail({ asset }: { asset: WebStudioAsset }) {
  const [idbUrl, setIdbUrl] = useState<{ key: string; url: string } | null>(null);
  const needsIdb = asset.urlOrData.startsWith('idb://');

  useEffect(() => {
    if (!asset.urlOrData.startsWith('idb://')) return;
    let active = true;
    let rev = '';
    resolveAssetUrl(asset.urlOrData).then((url) => {
      if (!active) {
        if (url.startsWith('blob:')) URL.revokeObjectURL(url);
        return;
      }
      if (url.startsWith('blob:')) rev = url;
      setIdbUrl({ key: asset.urlOrData, url });
    });
    return () => {
      active = false;
      if (rev) URL.revokeObjectURL(rev);
    };
  }, [asset.urlOrData]);

  const src = !needsIdb
    ? asset.urlOrData
    : idbUrl?.key === asset.urlOrData
      ? idbUrl.url
      : '';

  if (asset.kind === 'font') {
    return (
      <div className="h-14 w-full rounded-md bg-cl-primary-10 flex items-center justify-center text-cl-primary-deep font-semibold text-xs">
        Aa Custom Font
      </div>
    );
  }
  if (asset.kind === 'video') {
    return (
      <div className="h-16 w-full rounded-md bg-slate-900 overflow-hidden flex items-center justify-center text-[10px] text-slate-300">
        {src ? <video src={src} className="w-full h-full object-cover" muted /> : 'Video'}
      </div>
    );
  }
  return (
    <div className="h-16 w-full rounded-md bg-slate-100 overflow-hidden flex items-center justify-center">
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt={asset.altText || asset.name} className="w-full h-full object-cover" />
      ) : (
        <span className="text-[10px] text-slate-400">Preview</span>
      )}
    </div>
  );
}

function LayerRow({
  node,
  depth,
  selectedIds,
  onSelect,
  onToggleVisible,
  onToggleLock,
  onRename,
  onMoveUp,
  onMoveDown,
  onDelete,
}: {
  node: WebStudioNode;
  depth: number;
  selectedIds: string[];
  onSelect: (id: string, additive: boolean) => void;
  onToggleVisible: (n: WebStudioNode) => void;
  onToggleLock: (n: WebStudioNode) => void;
  onRename: (id: string, name: string) => void;
  onMoveUp: (id: string) => void;
  onMoveDown: (id: string) => void;
  onDelete: (id: string) => void;
}) {
  const [renaming, setRenaming] = useState(false);
  const [draftName, setDraftName] = useState(node.name);
  const isSelected = selectedIds.includes(node.id);

  return (
    <div>
      <div
        onClick={(e) => onSelect(node.id, e.shiftKey)}
        style={{ paddingLeft: `${8 + depth * 12}px` }}
        className={`group flex items-center justify-between gap-1 rounded-md py-1.5 pr-1.5 text-xs cursor-pointer ${
          isSelected
            ? 'bg-cl-primary-10 text-cl-primary-deep font-semibold'
            : 'text-cl-text-primary hover:bg-slate-100'
        }`}
      >
        <div className="flex items-center gap-1.5 min-w-0 flex-1">
          <span className="text-[10px] uppercase font-mono text-cl-text-secondary shrink-0">
            {node.type.slice(0, 3)}
          </span>
          {renaming ? (
            <input
              autoFocus
              value={draftName}
              onChange={(e) => setDraftName(e.target.value)}
              onClick={(e) => e.stopPropagation()}
              onBlur={() => {
                setRenaming(false);
                if (draftName.trim()) onRename(node.id, draftName.trim());
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  setRenaming(false);
                  if (draftName.trim()) onRename(node.id, draftName.trim());
                } else if (e.key === 'Escape') {
                  setRenaming(false);
                  setDraftName(node.name);
                }
              }}
              className="w-full h-5 rounded border border-cl-primary bg-white px-1 text-xs"
            />
          ) : (
            <span
              onDoubleClick={(e) => {
                e.stopPropagation();
                setDraftName(node.name);
                setRenaming(true);
              }}
              className={`truncate ${!node.visible ? 'opacity-45 line-through' : ''}`}
            >
              {node.name}
            </span>
          )}
        </div>

        <div className="flex items-center gap-0.5 shrink-0">
          <button
            type="button"
            title="Move Up"
            onClick={(e) => {
              e.stopPropagation();
              onMoveUp(node.id);
            }}
            className="p-0.5 rounded hover:bg-white text-cl-text-secondary cursor-pointer opacity-70 group-hover:opacity-100"
          >
            <ArrowUp className="h-3 w-3" />
          </button>
          <button
            type="button"
            title="Move Down"
            onClick={(e) => {
              e.stopPropagation();
              onMoveDown(node.id);
            }}
            className="p-0.5 rounded hover:bg-white text-cl-text-secondary cursor-pointer opacity-70 group-hover:opacity-100"
          >
            <ArrowDown className="h-3 w-3" />
          </button>
          <button
            type="button"
            title={node.visible ? 'Hide Layer' : 'Show Layer'}
            aria-label={node.visible ? 'Hide Layer' : 'Show Layer'}
            onClick={(e) => {
              e.stopPropagation();
              onToggleVisible(node);
            }}
            className="p-0.5 rounded hover:bg-white text-cl-text-secondary cursor-pointer"
          >
            {node.visible ? <Eye className="h-3 w-3" /> : <EyeOff className="h-3 w-3 text-amber-600" />}
          </button>
          <button
            type="button"
            title={node.locked ? 'Unlock Layer' : 'Lock Layer'}
            aria-label={node.locked ? 'Unlock Layer' : 'Lock Layer'}
            onClick={(e) => {
              e.stopPropagation();
              onToggleLock(node);
            }}
            className="p-0.5 rounded hover:bg-white text-cl-text-secondary cursor-pointer"
          >
            {node.locked ? <Lock className="h-3 w-3 text-amber-600" /> : <Unlock className="h-3 w-3" />}
          </button>
          <button
            type="button"
            title="Delete Layer"
            onClick={(e) => {
              e.stopPropagation();
              onDelete(node.id);
            }}
            className="p-0.5 rounded hover:bg-red-50 text-cl-text-secondary hover:text-cl-error cursor-pointer opacity-70 group-hover:opacity-100"
          >
            <Trash2 className="h-3 w-3" />
          </button>
        </div>
      </div>

      {node.children.map((child) => (
        <LayerRow
          key={child.id}
          node={child}
          depth={depth + 1}
          selectedIds={selectedIds}
          onSelect={onSelect}
          onToggleVisible={onToggleVisible}
          onToggleLock={onToggleLock}
          onRename={onRename}
          onMoveUp={onMoveUp}
          onMoveDown={onMoveDown}
          onDelete={onDelete}
        />
      ))}
    </div>
  );
}

export function SidebarManageTabs({
  tab,
}: {
  tab: 'assets' | 'pages' | 'layers' | 'components';
}) {
  const { user } = useAuth();
  const { currentWorkspace, currentOrganization } = useWorkspace();
  const { addToast } = useToast();
  const {
    project,
    snapshot,
    activePage,
    canEdit,
    assets,
    setAssets,
    insertNode,
    updateNode,
    updateActivePageNodes,
    selectedIds,
    primarySelectedNode,
    selectNode,
    setSelectedIds,
    reorderSelectedLayer,
    commitSnapshot,
    switchPage,
    addPage,
    updatePage,
    duplicatePage,
    deletePage,
    setHomePage,
    movePageOrder,
    saveSelectionAsComponent,
    insertComponentInstance,
    syncComponentToAll,
    deleteComponent,
  } = useWebStudio();

  // Assets tab state
  const uploadInputRef = useRef<HTMLInputElement>(null);
  const replaceInputRef = useRef<HTMLInputElement>(null);
  const [replacingAssetId, setReplacingAssetId] = useState<string | null>(null);
  const [assetSearch, setAssetSearch] = useState('');
  const [assetKindFilter, setAssetKindFilter] = useState<'all' | WebStudioAsset['kind']>('all');
  const [uploading, setUploading] = useState(false);

  // Pages tab state
  const [newPageName, setNewPageName] = useState('');
  const [newPageSlug, setNewPageSlug] = useState('');

  // Components tab state
  const [compName, setCompName] = useState('');
  const [compCategory, setCompCategory] = useState<WebStudioComponent['category']>('custom');

  async function handleFileUpload(file: File) {
    if (!user?.uid || !currentWorkspace?.id || !currentOrganization?.id) return;
    setUploading(true);
    try {
      const created = await uploadAssetFile({
        file,
        organizationId: currentOrganization.id,
        workspaceId: currentWorkspace.id,
        projectId: project.id,
        createdBy: user.uid,
      });
      setAssets((prev) => [created, ...prev]);
      addToast('success', `Uploaded "${created.name}".`);
    } catch (err) {
      addToast('error', err instanceof Error ? err.message : 'Asset upload failed.');
    } finally {
      setUploading(false);
    }
  }

  async function handleReplaceAssetFile(assetId: string, file: File) {
    const existing = assets.find((a) => a.id === assetId);
    if (!existing) return;
    setUploading(true);
    try {
      let nextUrl = existing.urlOrData;
      if (existing.kind === 'svg') {
        const text = await file.text();
        const sanitized = text.replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, '');
        nextUrl = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(sanitized)}`;
      } else {
        const compressed = await compressImageToDataUrl(file);
        nextUrl = compressed.dataUrl;
      }
      await updateWebStudioAsset(assetId, { urlOrData: nextUrl, name: file.name });
      setAssets((prev) =>
        prev.map((a) => (a.id === assetId ? { ...a, urlOrData: nextUrl, name: file.name } : a))
      );
      // Propagate replacement to any canvas elements linked via assetId
      commitSnapshot((prev) => ({
        ...prev,
        pages: prev.pages.map((p) => ({
          ...p,
          nodes: mapNodes(p.nodes, (n) =>
            n.props.assetId === assetId ? { ...n, props: { ...n.props, src: nextUrl } } : n
          ),
        })),
      }));
      addToast('success', `Replaced asset "${file.name}".`);
    } catch (err) {
      addToast('error', err instanceof Error ? err.message : 'Asset replacement failed.');
    } finally {
      setUploading(false);
      setReplacingAssetId(null);
    }
  }

  if (tab === 'assets') {
    const filteredAssets = assets.filter(
      (a) =>
        (assetKindFilter === 'all' || a.kind === assetKindFilter) &&
        (!assetSearch.trim() || a.name.toLowerCase().includes(assetSearch.toLowerCase()))
    );

    return (
      <div className="flex flex-col h-full">
        <div className="p-3 border-b border-cl-border space-y-2">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-cl-text-secondary">
              Assets ({assets.length})
            </h2>
            <button
              type="button"
              disabled={!canEdit || uploading}
              onClick={() => uploadInputRef.current?.click()}
              className="inline-flex items-center gap-1 rounded-md bg-cl-primary-solid px-2.5 py-1 text-[11px] font-medium text-white cursor-pointer disabled:opacity-50"
            >
              <Upload className="h-3 w-3" />
              {uploading ? 'Uploading…' : 'Upload'}
            </button>
            <input
              ref={uploadInputRef}
              type="file"
              accept="image/*,.svg,video/mp4,video/webm,.woff2,.ttf,.otf"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = '';
                if (file) void handleFileUpload(file);
              }}
            />
            <input
              ref={replaceInputRef}
              type="file"
              accept="image/*,.svg"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                const targetId = replacingAssetId;
                e.target.value = '';
                if (file && targetId) void handleReplaceAssetFile(targetId, file);
              }}
            />
          </div>

          <div className="flex gap-1.5">
            <div className="relative flex-1">
              <Search className="h-3 w-3 text-cl-text-secondary absolute left-2 top-2.5" />
              <input
                type="text"
                placeholder="Search assets…"
                value={assetSearch}
                onChange={(e) => setAssetSearch(e.target.value)}
                className="w-full h-7 pl-7 pr-2 rounded-md border border-cl-border bg-cl-bg text-xs"
              />
            </div>
            <select
              aria-label="Filter asset kind"
              value={assetKindFilter}
              onChange={(e) => setAssetKindFilter(e.target.value as 'all' | WebStudioAsset['kind'])}
              className="h-7 rounded-md border border-cl-border bg-cl-bg px-1.5 text-[11px]"
            >
              <option value="all">All</option>
              <option value="image">Images</option>
              <option value="svg">SVGs</option>
              <option value="video">Videos</option>
              <option value="font">Fonts</option>
            </select>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-3 space-y-2.5">
          {filteredAssets.length === 0 && (
            <div className="rounded-xl border border-dashed border-cl-border p-4 text-center text-xs text-cl-text-secondary">
              Upload PNG, JPG, WebP, SVG, MP4, or WOFF2 files — then drag or click to place on canvas.
            </div>
          )}

          {filteredAssets.map((asset) => (
            <div
              key={asset.id}
              draggable={canEdit && asset.kind !== 'font'}
              onDragStart={(e) =>
                setWebStudioDragData(e.dataTransfer, {
                  kind: 'asset',
                  assetId: asset.id,
                  assetKind: asset.kind,
                  name: asset.name,
                  src: asset.urlOrData,
                  width: asset.width,
                  height: asset.height,
                })
              }
              onDragEnd={() => clearWebStudioDragFallback()}
              className="rounded-xl border border-cl-border bg-cl-bg p-2 space-y-1.5 cursor-grab active:cursor-grabbing"
            >
              <AssetThumbnail asset={asset} />
              <div className="flex items-center justify-between gap-1">
                <input
                  type="text"
                  aria-label="Asset name"
                  defaultValue={asset.name}
                  onBlur={(e) => {
                    const next = e.target.value.trim();
                    if (next && next !== asset.name) {
                      void updateWebStudioAsset(asset.id, { name: next });
                      setAssets((prev) =>
                        prev.map((item) => (item.id === asset.id ? { ...item, name: next } : item))
                      );
                    }
                  }}
                  className="text-[11px] font-medium text-cl-text-primary bg-transparent border border-transparent focus:border-cl-primary rounded px-1 w-full truncate"
                />
              </div>
              <div className="flex items-center justify-between text-[10px] text-cl-text-secondary px-1">
                <span>
                  {asset.width && asset.height ? `${asset.width}×${asset.height}px` : asset.kind.toUpperCase()}
                  {' · '}
                  {Math.max(1, Math.round(asset.sizeBytes / 1024))} KB
                </span>
                <div className="flex items-center gap-1">
                  {asset.kind !== 'font' && (
                    <button
                      type="button"
                      onClick={() => {
                        const type =
                          asset.kind === 'video' ? 'video' : asset.kind === 'svg' ? 'svg' : 'image';
                        const node = createElementNode(type, { x: 100, y: 120 }, { name: asset.name });
                        node.props.src = asset.urlOrData;
                        node.props.assetId = asset.id;
                        node.props.alt = asset.altText;
                        insertNode(node, null);
                      }}
                      className="rounded bg-cl-primary-10 px-1.5 py-0.5 text-[10px] font-semibold text-cl-primary-deep cursor-pointer"
                    >
                      Insert
                    </button>
                  )}
                  {(asset.kind === 'image' || asset.kind === 'svg') && (
                    <button
                      type="button"
                      title="Replace Asset File"
                      onClick={() => {
                        setReplacingAssetId(asset.id);
                        replaceInputRef.current?.click();
                      }}
                      className="p-1 rounded hover:bg-white text-cl-text-secondary cursor-pointer"
                    >
                      <RefreshCw className="h-3 w-3" />
                    </button>
                  )}
                  <button
                    type="button"
                    title="Delete Asset"
                    onClick={async () => {
                      await deleteWebStudioAsset(asset);
                      setAssets((prev) => prev.filter((item) => item.id !== asset.id));
                      addToast('info', 'Asset deleted.');
                    }}
                    className="p-1 rounded hover:bg-red-50 text-cl-text-secondary hover:text-cl-error cursor-pointer"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (tab === 'pages') {
    const sortedPages = [...snapshot.pages].sort((a, b) => a.order - b.order);

    return (
      <div className="flex flex-col h-full">
        <div className="p-3 border-b border-cl-border space-y-2">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-cl-text-secondary">
            Pages ({sortedPages.length})
          </h2>
          <div className="space-y-1.5">
            <input
              type="text"
              placeholder="New page name (e.g. Pricing)"
              value={newPageName}
              onChange={(e) => setNewPageName(e.target.value)}
              className="w-full h-7 rounded-md border border-cl-border bg-cl-bg px-2 text-xs"
            />
            <div className="flex gap-1.5">
              <input
                type="text"
                placeholder="Slug (e.g. pricing)"
                value={newPageSlug}
                onChange={(e) => setNewPageSlug(e.target.value)}
                className="flex-1 h-7 rounded-md border border-cl-border bg-cl-bg px-2 text-xs"
              />
              <button
                type="button"
                disabled={!canEdit || !newPageName.trim()}
                onClick={() => {
                  addPage(newPageName, newPageSlug);
                  setNewPageName('');
                  setNewPageSlug('');
                }}
                className="h-7 px-2.5 rounded-md bg-cl-primary-solid text-white text-xs font-medium disabled:opacity-50 cursor-pointer"
              >
                Add Page
              </button>
            </div>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-3 space-y-2">
          {sortedPages.map((pg, idx) => {
            const active = pg.id === activePage.id;
            return (
              <div
                key={pg.id}
                onClick={() => switchPage(pg.id)}
                className={`rounded-xl border p-2.5 cursor-pointer space-y-2 ${
                  active
                    ? 'border-cl-primary bg-cl-primary-10/40'
                    : 'border-cl-border bg-cl-bg hover:border-cl-primary/40'
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <div className="flex items-center gap-1.5 min-w-0">
                    {pg.isHome ? (
                      <Home className="h-3.5 w-3.5 text-cl-primary-deep shrink-0" />
                    ) : (
                      <FileText className="h-3.5 w-3.5 text-cl-text-secondary shrink-0" />
                    )}
                    <span className="text-xs font-semibold text-cl-text-primary truncate">
                      {pg.name}
                    </span>
                  </div>
                  <span className="text-[10px] font-mono text-cl-text-secondary">
                    {pg.slug === '/' ? '/' : `/${pg.slug}`}
                  </span>
                </div>

                <div
                  className="flex items-center justify-between gap-1 text-[11px]"
                  onClick={(e) => e.stopPropagation()}
                >
                  <div className="flex items-center gap-1">
                    {!pg.isHome && (
                      <button
                        type="button"
                        onClick={() => setHomePage(pg.id)}
                        title="Set as Homepage"
                        className="rounded border border-cl-border bg-white px-1.5 py-0.5 text-[10px] hover:bg-cl-primary-10 cursor-pointer"
                      >
                        Set Home
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => movePageOrder(pg.id, -1)}
                      title="Move Up"
                      className="p-1 rounded hover:bg-white disabled:opacity-35 cursor-pointer"
                    >
                      <ArrowUp className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === sortedPages.length - 1}
                      onClick={() => movePageOrder(pg.id, 1)}
                      title="Move Down"
                      className="p-1 rounded hover:bg-white disabled:opacity-35 cursor-pointer"
                    >
                      <ArrowDown className="h-3 w-3" />
                    </button>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => duplicatePage(pg.id)}
                      title="Duplicate Page"
                      className="p-1 rounded hover:bg-white cursor-pointer"
                    >
                      <CopyPlus className="h-3 w-3" />
                    </button>
                    {!pg.isHome && sortedPages.length > 1 && (
                      <button
                        type="button"
                        onClick={() => deletePage(pg.id)}
                        title="Delete Page"
                        className="p-1 rounded hover:bg-red-50 text-cl-error cursor-pointer"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    )}
                  </div>
                </div>

                {/* Inline Settings & SEO for Active Page */}
                {active && (
                  <div
                    className="pt-2 border-t border-cl-border/70 space-y-2 text-xs"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <div>
                      <label className="block text-[10px] font-medium text-cl-text-secondary mb-0.5">
                        Page Name
                      </label>
                      <input
                        type="text"
                        value={pg.name}
                        onChange={(e) => updatePage(pg.id, { name: e.target.value })}
                        className="w-full h-7 rounded border border-cl-border bg-white px-2 text-xs"
                      />
                    </div>
                    {!pg.isHome && (
                      <div>
                        <label className="block text-[10px] font-medium text-cl-text-secondary mb-0.5">
                          URL Slug
                        </label>
                        <input
                          type="text"
                          value={pg.slug}
                          onChange={(e) => updatePage(pg.id, { slug: e.target.value })}
                          className="w-full h-7 rounded border border-cl-border bg-white px-2 text-xs font-mono"
                        />
                      </div>
                    )}
                    <div>
                      <label className="block text-[10px] font-medium text-cl-text-secondary mb-0.5">
                        SEO Title
                      </label>
                      <input
                        type="text"
                        value={pg.seo.title}
                        onChange={(e) =>
                          updatePage(pg.id, { seo: { ...pg.seo, title: e.target.value } })
                        }
                        className="w-full h-7 rounded border border-cl-border bg-white px-2 text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-medium text-cl-text-secondary mb-0.5">
                        Meta Description
                      </label>
                      <textarea
                        rows={2}
                        value={pg.seo.description}
                        onChange={(e) =>
                          updatePage(pg.id, {
                            seo: { ...pg.seo, description: e.target.value },
                          })
                        }
                        className="w-full rounded border border-cl-border bg-white p-1.5 text-xs"
                      />
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  if (tab === 'layers') {
    const orderedNodes = [...activePage.nodes].reverse(); // Topmost visual layer at top like Photoshop

    return (
      <div className="flex flex-col h-full">
        <div className="p-3 border-b border-cl-border flex items-center justify-between">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-cl-text-secondary">
            Layers ({activePage.nodes.length})
          </h2>
          <span className="text-[10px] text-cl-text-secondary">Double-click to rename</span>
        </div>

        <div className="flex-1 overflow-y-auto p-2 space-y-0.5">
          {orderedNodes.length === 0 && (
            <p className="p-4 text-center text-xs text-cl-text-secondary">
              No layers on this page yet.
            </p>
          )}
          {orderedNodes.map((n) => (
            <LayerRow
              key={n.id}
              node={n}
              depth={0}
              selectedIds={selectedIds}
              onSelect={selectNode}
              onToggleVisible={(target) =>
                updateNode(target.id, (prev) => ({ ...prev, visible: !prev.visible }))
              }
              onToggleLock={(target) =>
                updateNode(target.id, (prev) => ({ ...prev, locked: !prev.locked }))
              }
              onRename={(id, nextName) =>
                updateNode(id, (prev) => ({ ...prev, name: nextName }))
              }
              onMoveUp={(id) => {
                setSelectedIds([id]);
                reorderSelectedLayer('up');
              }}
              onMoveDown={(id) => {
                setSelectedIds([id]);
                reorderSelectedLayer('down');
              }}
              onDelete={(id) => {
                updateActivePageNodes((nodes) => removeNodesByIds(nodes, new Set([id])), false);
                setSelectedIds(selectedIds.filter((item) => item !== id));
              }}
            />
          ))}
        </div>
      </div>
    );
  }

  // Reusable Components tab
  return (
    <div className="flex flex-col h-full">
      <div className="p-3 border-b border-cl-border space-y-2">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-cl-text-secondary">
          Components ({snapshot.components.length})
        </h2>
        <div className="rounded-lg border border-cl-border bg-cl-bg p-2.5 space-y-2">
          <p className="text-[11px] font-medium text-cl-text-primary">
            Save Selection as Reusable Component
          </p>
          <input
            type="text"
            placeholder="Component name…"
            value={compName}
            onChange={(e) => setCompName(e.target.value)}
            className="w-full h-7 rounded border border-cl-border bg-white px-2 text-xs"
          />
          <div className="flex gap-1.5">
            <select
              aria-label="Component category"
              value={compCategory}
              onChange={(e) => setCompCategory(e.target.value as WebStudioComponent['category'])}
              className="flex-1 h-7 rounded border border-cl-border bg-white px-1.5 text-[11px]"
            >
              <option value="custom">Custom</option>
              <option value="button">Button</option>
              <option value="card">Card</option>
              <option value="header">Header</option>
              <option value="footer">Footer</option>
              <option value="navigation">Navigation</option>
              <option value="section">Section</option>
            </select>
            <button
              type="button"
              disabled={!canEdit || !primarySelectedNode}
              onClick={() => {
                saveSelectionAsComponent(
                  compName || primarySelectedNode?.name || 'Component',
                  compCategory
                );
                setCompName('');
              }}
              className="h-7 px-2.5 rounded bg-cl-primary-solid text-white text-[11px] font-medium disabled:opacity-40 cursor-pointer"
            >
              Save
            </button>
          </div>
          {!primarySelectedNode && (
            <p className="text-[10px] text-cl-text-secondary">
              Select any element or section on canvas first.
            </p>
          )}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-3 space-y-2">
        {snapshot.components.length === 0 && (
          <div className="rounded-xl border border-dashed border-cl-border p-4 text-center text-xs text-cl-text-secondary">
            Save buttons, cards, headers, or footers to reuse and sync across all pages.
          </div>
        )}

        {snapshot.components.map((comp) => {
          const isSelectedInstance = primarySelectedNode?.componentId === comp.id;
          return (
            <div
              key={comp.id}
              draggable={canEdit}
              onDragStart={(e) =>
                setWebStudioDragData(e.dataTransfer, {
                  kind: 'component',
                  componentId: comp.id,
                })
              }
              onDragEnd={() => clearWebStudioDragFallback()}
              className="rounded-xl border border-cl-border bg-cl-bg p-2.5 space-y-2 cursor-grab active:cursor-grabbing"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5 min-w-0">
                  <Component className="h-3.5 w-3.5 text-cl-primary-deep shrink-0" />
                  <span className="text-xs font-semibold text-cl-text-primary truncate">
                    {comp.name}
                  </span>
                </div>
                <span className="text-[10px] uppercase text-cl-text-secondary">{comp.category}</span>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={!canEdit}
                  onClick={() => insertComponentInstance(comp)}
                  className="flex-1 h-7 rounded border border-cl-border bg-cl-surface text-cl-text-primary text-[11px] font-medium hover:bg-cl-primary-10 cursor-pointer"
                >
                  + Insert
                </button>
                {isSelectedInstance && (
                  <button
                    type="button"
                    onClick={() => syncComponentToAll(comp.id)}
                    title="Update all instances across pages"
                    className="h-7 px-2 rounded bg-cl-primary-solid text-white text-[10px] font-medium cursor-pointer"
                  >
                    Sync All
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => deleteComponent(comp.id)}
                  title="Delete Component"
                  className="p-1.5 rounded hover:bg-red-50 text-cl-text-secondary hover:text-cl-error cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
