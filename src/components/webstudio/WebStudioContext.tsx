'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { useToast } from '@/components/feedback/toast';
import { useAuth } from '@/lib/hooks/use-auth';
import { useWorkspace } from '@/lib/hooks/use-workspace';
import { usePermissions } from '@/lib/hooks/use-permissions';
import { logActivity } from '@/lib/services/activity-service';
import type {
  BreakpointId,
  NodeStyleMap,
  WebStudioAsset,
  WebStudioComponent,
  WebStudioDesignSystem,
  WebStudioGlobalSettings,
  WebStudioNode,
  WebStudioPage,
  WebStudioProject,
  WebStudioVersion,
} from '@/lib/types/webstudio';
import {
  cloneNodeWithFreshIds,
  createHistoryState,
  makeNodeId,
  pushHistorySnapshot,
  redoHistory,
  undoHistory,
  type HistoryState,
  type WebStudioSnapshot,
} from '@/lib/webstudio/history-manager';
import {
  alignSelectedNodes,
  computeAutoCanvasHeight,
  createBlankPage,
  distributeSelectedNodes,
  duplicateNodesByIds,
  findNodeById,
  groupSelectedNodes,
  insertNodeIntoParent,
  moveLayerOrder,
  normalizePageSlug,
  parsePx,
  removeNodesByIds,
  reparentNode,
  snapshotFromProject,
  syncComponentInstances,
  ungroupNode,
  updateNodeById,
  updateNodeStylesAtBreakpoint,
  type AlignTarget,
} from '@/lib/webstudio/project-serializer';
import {
  clearLocalDraft,
  createProjectVersion,
  getProjectVersions,
  readLocalDraft,
  saveLocalDraft,
  saveWebStudioProjectSnapshot,
} from '@/lib/services/webstudio-service';
import { getWorkspaceWebStudioAssets } from '@/lib/services/webstudio-assets-service';

export type SaveStatus = 'saved' | 'saving' | 'unsaved' | 'error';

export type SidebarTabId =
  | 'elements'
  | 'sections'
  | 'templates'
  | 'assets'
  | 'pages'
  | 'layers'
  | 'components';

interface WebStudioContextValue {
  project: WebStudioProject;
  projectName: string;
  snapshot: WebStudioSnapshot;
  activePage: WebStudioPage;
  canEdit: boolean;
  canDelete: boolean;

  // History
  canUndo: boolean;
  canRedo: boolean;
  undo: () => void;
  redo: () => void;

  // Save & Versions
  saveStatus: SaveStatus;
  lastSavedAt: Date | null;
  draftRecovery: { savedAt: number; snapshot: WebStudioSnapshot } | null;
  restoreDraftRecovery: () => void;
  dismissDraftRecovery: () => void;
  manualSave: (label?: string) => Promise<void>;
  renameProject: (nextName: string) => void;
  versions: WebStudioVersion[];
  loadingVersions: boolean;
  refreshVersions: () => Promise<void>;
  saveNamedVersion: (label: string) => Promise<void>;
  restoreVersion: (version: WebStudioVersion) => void;

  // Assets
  assets: WebStudioAsset[];
  setAssets: React.Dispatch<React.SetStateAction<WebStudioAsset[]>>;
  refreshAssets: () => Promise<void>;

  // Selection & Editing
  selectedIds: string[];
  primarySelectedId: string | null;
  primarySelectedNode: WebStudioNode | null;
  editingTextId: string | null;
  setEditingTextId: (id: string | null) => void;
  selectNode: (id: string, additive?: boolean) => void;
  setSelectedIds: (ids: string[]) => void;
  clearSelection: () => void;

  // Canvas & Viewport
  breakpoint: BreakpointId;
  setBreakpoint: (bp: BreakpointId) => void;
  zoom: number;
  setZoom: (z: number | ((prev: number) => number)) => void;
  pan: { x: number; y: number };
  setPan: React.Dispatch<React.SetStateAction<{ x: number; y: number }>>;
  showGrid: boolean;
  setShowGrid: (v: boolean) => void;
  snapToGrid: boolean;
  setSnapToGrid: (v: boolean) => void;
  showRulers: boolean;
  setShowRulers: (v: boolean) => void;
  sidebarCollapsed: boolean;
  setSidebarCollapsed: (v: boolean) => void;
  sidebarTab: SidebarTabId;
  setSidebarTab: (tab: SidebarTabId) => void;

  // Mutations (committed to undo history)
  commitSnapshot: (updater: (prev: WebStudioSnapshot) => WebStudioSnapshot) => void;
  updateActivePageNodes: (updater: (nodes: WebStudioNode[]) => WebStudioNode[], autoGrow?: boolean) => void;
  /** Preview-only transient node update (used during drag/resize before pointerup commit) */
  previewActivePageNodes: (updater: (nodes: WebStudioNode[]) => WebStudioNode[]) => void;
  /** Commit the current previewed snapshot cleanly into undo history */
  commitTransientSnapshot: (beforeSnapshot: WebStudioSnapshot) => void;

  insertNode: (node: WebStudioNode, parentId?: string | null, index?: number) => void;
  updateNode: (nodeId: string, updater: (n: WebStudioNode) => WebStudioNode) => void;
  updateNodeStyle: (nodeId: string, patch: Partial<NodeStyleMap>, bp?: BreakpointId) => void;
  deleteSelected: () => void;
  duplicateSelected: () => void;
  copySelected: () => void;
  pasteClipboard: () => void;
  hasClipboard: boolean;
  groupSelected: () => void;
  ungroupSelected: () => void;
  reorderSelectedLayer: (dir: 'up' | 'down' | 'front' | 'back') => void;
  moveLayerToParent: (nodeId: string, targetParentId: string | null, targetIndex?: number) => void;
  alignSelected: (align: AlignTarget) => void;
  distributeSelected: (axis: 'horizontal' | 'vertical') => void;

  // Pages
  switchPage: (pageId: string) => void;
  addPage: (name: string, slug: string) => void;
  updatePage: (pageId: string, patch: Partial<WebStudioPage>) => void;
  duplicatePage: (pageId: string) => void;
  deletePage: (pageId: string) => void;
  setHomePage: (pageId: string) => void;
  movePageOrder: (pageId: string, dir: -1 | 1) => void;

  // Components & Design System
  saveSelectionAsComponent: (name: string, category: WebStudioComponent['category']) => void;
  insertComponentInstance: (component: WebStudioComponent, dropPos?: { x: number; y: number }) => void;
  syncComponentToAll: (componentId: string) => void;
  deleteComponent: (componentId: string) => void;
  updateDesignSystem: (updater: (ds: WebStudioDesignSystem) => WebStudioDesignSystem) => void;
  updateGlobalSettings: (patch: Partial<WebStudioGlobalSettings>) => void;
  replaceProjectSnapshot: (next: WebStudioSnapshot) => void;
}

const WebStudioContext = createContext<WebStudioContextValue | null>(null);

export function useWebStudio(): WebStudioContextValue {
  const ctx = useContext(WebStudioContext);
  if (!ctx) throw new Error('useWebStudio must be used inside WebStudioProvider');
  return ctx;
}

export function WebStudioProvider({
  initialProject,
  onProjectSaved,
  children,
}: {
  initialProject: WebStudioProject;
  onProjectSaved?: (updated: Partial<WebStudioProject> & { id: string }) => void;
  children: ReactNode;
}) {
  const { user } = useAuth();
  const { currentWorkspace, currentOrganization } = useWorkspace();
  const { can } = usePermissions();
  const { addToast } = useToast();

  const userId = user?.uid ?? '';
  const workspaceId = currentWorkspace?.id ?? '';
  const organizationId = currentOrganization?.id ?? '';

  const canEdit = can('records:update') || can('records:create');
  const canDelete = can('records:delete');

  const [project, setProject] = useState<WebStudioProject>(initialProject);
  const [projectName, setProjectName] = useState(initialProject.name);
  const [history, setHistory] = useState<HistoryState>(() =>
    createHistoryState(snapshotFromProject(initialProject))
  );

  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [editingTextId, setEditingTextId] = useState<string | null>(null);
  const [clipboard, setClipboard] = useState<WebStudioNode[]>([]);

  const [breakpoint, setBreakpoint] = useState<BreakpointId>('desktop');
  const [zoom, setZoom] = useState<number>(0.85);
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [showGrid, setShowGrid] = useState(true);
  const [snapToGrid, setSnapToGrid] = useState(true);
  const [showRulers, setShowRulers] = useState(true);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [sidebarTab, setSidebarTab] = useState<SidebarTabId>('elements');

  const [saveStatus, setSaveStatus] = useState<SaveStatus>('saved');
  const [lastSavedAt, setLastSavedAt] = useState<Date | null>(initialProject.updatedAt);
  const [versions, setVersions] = useState<WebStudioVersion[]>([]);
  const [loadingVersions, setLoadingVersions] = useState(false);
  const [assets, setAssets] = useState<WebStudioAsset[]>([]);

  const [draftRecovery, setDraftRecovery] = useState<{
    savedAt: number;
    snapshot: WebStudioSnapshot;
  } | null>(() => {
    const draft = readLocalDraft(initialProject.id);
    if (draft && draft.savedAt > initialProject.updatedAt.getTime() + 4000) {
      return draft;
    }
    return null;
  });

  const snapshot = history.present;
  const activePage = useMemo(
    () => snapshot.pages.find((p) => p.id === snapshot.activePageId) ?? snapshot.pages[0],
    [snapshot.pages, snapshot.activePageId]
  );

  const primarySelectedId = selectedIds.length > 0 ? selectedIds[0] : null;
  const primarySelectedNode = useMemo(
    () => (primarySelectedId ? findNodeById(activePage.nodes, primarySelectedId) : null),
    [activePage.nodes, primarySelectedId]
  );

  const dirtyRef = useRef(false);
  const latestSnapshotRef = useRef(snapshot);
  const latestNameRef = useRef(projectName);

  useEffect(() => {
    latestSnapshotRef.current = snapshot;
  }, [snapshot]);

  useEffect(() => {
    latestNameRef.current = projectName;
  }, [projectName]);

  const refreshAssets = useCallback(async () => {
    if (!workspaceId) return;
    const loaded = await getWorkspaceWebStudioAssets(workspaceId).catch(() => []);
    setAssets(loaded);
  }, [workspaceId]);

  const refreshVersions = useCallback(async () => {
    setLoadingVersions(true);
    try {
      const list = await getProjectVersions(project.workspaceId, project.id);
      setVersions(list);
    } catch {
      setVersions([]);
    } finally {
      setLoadingVersions(false);
    }
  }, [project.workspaceId, project.id]);

  useEffect(() => {
    let active = true;
    if (workspaceId) {
      getWorkspaceWebStudioAssets(workspaceId)
        .then((loaded) => {
          if (active) setAssets(loaded);
        })
        .catch(() => {});
    }
    getProjectVersions(project.workspaceId, project.id)
      .then((list) => {
        if (active) setVersions(list);
      })
      .catch(() => {
        if (active) setVersions([]);
      });
    return () => {
      active = false;
    };
  }, [workspaceId, project.workspaceId, project.id]);

  const persistToCloud = useCallback(
    async (snap: WebStudioSnapshot, nameToSave: string, silent = false) => {
      if (!userId || !canEdit) return;
      setSaveStatus('saving');
      try {
        await saveWebStudioProjectSnapshot({
          projectId: project.id,
          updatedBy: userId,
          name: nameToSave,
          snapshot: snap,
        });
        dirtyRef.current = false;
        const now = new Date();
        setLastSavedAt(now);
        setSaveStatus('saved');
        clearLocalDraft(project.id);
        onProjectSaved?.({
          id: project.id,
          name: nameToSave,
          pages: snap.pages,
          activePageId: snap.activePageId,
          components: snap.components,
          designSystem: snap.designSystem,
          globalSettings: snap.globalSettings,
          updatedAt: now,
        });
        if (!silent) addToast('success', 'Website saved.');
      } catch (err) {
        setSaveStatus('error');
        if (!silent) {
          addToast('error', err instanceof Error ? err.message : 'Unable to save website.');
        }
      }
    },
    [userId, canEdit, project.id, onProjectSaved, addToast]
  );

  // Debounced autosave (2.2s after last edit) + immediate localStorage recovery cache
  useEffect(() => {
    if (!dirtyRef.current || !canEdit) return;
    saveLocalDraft(project.id, snapshot);
    const timer = window.setTimeout(() => {
      void persistToCloud(latestSnapshotRef.current, latestNameRef.current, true);
    }, 2200);
    return () => window.clearTimeout(timer);
  }, [snapshot, projectName, project.id, canEdit, persistToCloud]);

  const commitSnapshot = useCallback(
    (updater: (prev: WebStudioSnapshot) => WebStudioSnapshot) => {
      if (!canEdit) return;
      dirtyRef.current = true;
      setSaveStatus('unsaved');
      setHistory((prev) => pushHistorySnapshot(prev, updater(prev.present)));
    },
    [canEdit]
  );

  const previewActivePageNodes = useCallback(
    (updater: (nodes: WebStudioNode[]) => WebStudioNode[]) => {
      if (!canEdit) return;
      setHistory((prev) => {
        const nextPages = prev.present.pages.map((p) =>
          p.id === prev.present.activePageId ? { ...p, nodes: updater(p.nodes) } : p
        );
        return {
          ...prev,
          present: { ...prev.present, pages: nextPages },
        };
      });
    },
    [canEdit]
  );

  const commitTransientSnapshot = useCallback(
    (beforeSnapshot: WebStudioSnapshot) => {
      if (!canEdit) return;
      dirtyRef.current = true;
      setSaveStatus('unsaved');
      setHistory((prev) => ({
        past: [...prev.past, beforeSnapshot].slice(-60),
        present: {
          ...prev.present,
          pages: prev.present.pages.map((p) =>
            p.id === prev.present.activePageId
              ? { ...p, canvasHeight: computeAutoCanvasHeight(p) }
              : p
          ),
        },
        future: [],
      }));
    },
    [canEdit]
  );

  const updateActivePageNodes = useCallback(
    (updater: (nodes: WebStudioNode[]) => WebStudioNode[], autoGrow = true) => {
      commitSnapshot((prev) => ({
        ...prev,
        pages: prev.pages.map((p) => {
          if (p.id !== prev.activePageId) return p;
          const nextNodes = updater(p.nodes);
          const nextPage = { ...p, nodes: nextNodes };
          return autoGrow
            ? { ...nextPage, canvasHeight: computeAutoCanvasHeight(nextPage) }
            : nextPage;
        }),
      }));
    },
    [commitSnapshot]
  );

  const undo = useCallback(() => {
    setHistory((prev) => {
      const next = undoHistory(prev);
      if (next !== prev) {
        dirtyRef.current = true;
        setSaveStatus('unsaved');
      }
      return next;
    });
  }, []);

  const redo = useCallback(() => {
    setHistory((prev) => {
      const next = redoHistory(prev);
      if (next !== prev) {
        dirtyRef.current = true;
        setSaveStatus('unsaved');
      }
      return next;
    });
  }, []);

  const selectNode = useCallback((id: string, additive = false) => {
    if (!additive) {
      setSelectedIds([id]);
      return;
    }
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  }, []);

  const clearSelection = useCallback(() => {
    setSelectedIds([]);
    setEditingTextId(null);
  }, []);

  const insertNode = useCallback(
    (node: WebStudioNode, parentId: string | null = null, index?: number) => {
      updateActivePageNodes((nodes) => insertNodeIntoParent(nodes, node, parentId, index));
      setSelectedIds([node.id]);
    },
    [updateActivePageNodes]
  );

  const updateNode = useCallback(
    (nodeId: string, updater: (n: WebStudioNode) => WebStudioNode) => {
      updateActivePageNodes((nodes) => updateNodeById(nodes, nodeId, updater));
    },
    [updateActivePageNodes]
  );

  const updateNodeStyle = useCallback(
    (nodeId: string, patch: Partial<NodeStyleMap>, bp: BreakpointId = breakpoint) => {
      updateNode(nodeId, (n) => updateNodeStylesAtBreakpoint(n, bp, patch));
    },
    [updateNode, breakpoint]
  );

  const deleteSelected = useCallback(() => {
    if (!canEdit || selectedIds.length === 0) return;
    const targetSet = new Set(selectedIds);
    updateActivePageNodes((nodes) => removeNodesByIds(nodes, targetSet), false);
    setSelectedIds([]);
    setEditingTextId(null);
  }, [canEdit, selectedIds, updateActivePageNodes]);

  const duplicateSelected = useCallback(() => {
    if (!canEdit || selectedIds.length === 0) return;
    const ids = new Set(selectedIds);
    let created: string[] = [];
    updateActivePageNodes((nodes) => {
      const res = duplicateNodesByIds(nodes, ids, { x: 24, y: 24 });
      created = res.createdIds;
      return res.nextNodes;
    });
    if (created.length > 0) setSelectedIds(created);
  }, [canEdit, selectedIds, updateActivePageNodes]);

  const copySelected = useCallback(() => {
    if (selectedIds.length === 0) return;
    const found = selectedIds
      .map((id) => findNodeById(activePage.nodes, id))
      .filter((n): n is WebStudioNode => Boolean(n))
      .map((n) => structuredClone(n));
    if (found.length > 0) {
      setClipboard(found);
      addToast('info', `Copied ${found.length} element${found.length > 1 ? 's' : ''}.`);
    }
  }, [selectedIds, activePage.nodes, addToast]);

  const pasteClipboard = useCallback(() => {
    if (!canEdit || clipboard.length === 0) return;
    const cloned = clipboard.map((item) => cloneNodeWithFreshIds(item, { x: 28, y: 28 }));
    updateActivePageNodes((nodes) => [...nodes, ...cloned]);
    setSelectedIds(cloned.map((c) => c.id));
  }, [canEdit, clipboard, updateActivePageNodes]);

  const groupSelected = useCallback(() => {
    if (!canEdit || selectedIds.length < 2) return;
    let newGroupId: string | null = null;
    updateActivePageNodes((nodes) => {
      const res = groupSelectedNodes(nodes, selectedIds);
      newGroupId = res.groupId;
      return res.nextNodes;
    }, false);
    if (newGroupId) setSelectedIds([newGroupId]);
  }, [canEdit, selectedIds, updateActivePageNodes]);

  const ungroupSelected = useCallback(() => {
    if (!canEdit || !primarySelectedId) return;
    let promotedIds: string[] = [];
    updateActivePageNodes((nodes) => {
      const res = ungroupNode(nodes, primarySelectedId);
      promotedIds = res.childIds;
      return res.nextNodes;
    }, false);
    if (promotedIds.length > 0) setSelectedIds(promotedIds);
  }, [canEdit, primarySelectedId, updateActivePageNodes]);

  const reorderSelectedLayer = useCallback(
    (dir: 'up' | 'down' | 'front' | 'back') => {
      if (!canEdit || !primarySelectedId) return;
      updateActivePageNodes((nodes) => moveLayerOrder(nodes, primarySelectedId, dir), false);
    },
    [canEdit, primarySelectedId, updateActivePageNodes]
  );

  const moveLayerToParent = useCallback(
    (nodeId: string, targetParentId: string | null, targetIndex?: number) => {
      if (!canEdit) return;
      updateActivePageNodes(
        (nodes) => reparentNode(nodes, nodeId, targetParentId, targetIndex),
        false
      );
    },
    [canEdit, updateActivePageNodes]
  );

  const alignSelected = useCallback(
    (align: AlignTarget) => {
      if (!canEdit || selectedIds.length === 0) return;
      const canvasW = breakpoint === 'mobile_portrait' ? 390 : breakpoint === 'tablet' ? 768 : 1280;
      updateActivePageNodes((nodes) => alignSelectedNodes(nodes, selectedIds, align, canvasW), false);
    },
    [canEdit, selectedIds, breakpoint, updateActivePageNodes]
  );

  const distributeSelected = useCallback(
    (axis: 'horizontal' | 'vertical') => {
      if (!canEdit || selectedIds.length < 3) return;
      updateActivePageNodes((nodes) => distributeSelectedNodes(nodes, selectedIds, axis), false);
    },
    [canEdit, selectedIds, updateActivePageNodes]
  );

  const manualSave = useCallback(
    async (label?: string) => {
      await persistToCloud(latestSnapshotRef.current, latestNameRef.current, false);
      if (label && userId && workspaceId && organizationId) {
        const ver = await createProjectVersion({
          projectId: project.id,
          workspaceId,
          organizationId,
          createdBy: userId,
          label,
          snapshot: latestSnapshotRef.current,
        }).catch(() => null);
        if (ver) setVersions((prev) => [ver, ...prev]);
      }
    },
    [persistToCloud, userId, workspaceId, organizationId, project.id]
  );

  const saveNamedVersion = useCallback(
    async (label: string) => {
      if (!userId || !workspaceId || !organizationId) return;
      await persistToCloud(latestSnapshotRef.current, latestNameRef.current, true);
      const created = await createProjectVersion({
        projectId: project.id,
        workspaceId,
        organizationId,
        createdBy: userId,
        label,
        snapshot: latestSnapshotRef.current,
      });
      setVersions((prev) => [created, ...prev]);
      addToast('success', `Snapshot "${created.label}" saved.`);
    },
    [userId, workspaceId, organizationId, project.id, persistToCloud, addToast]
  );

  const restoreVersion = useCallback(
    (version: WebStudioVersion) => {
      try {
        const parsed = JSON.parse(version.snapshotJson) as WebStudioSnapshot;
        commitSnapshot(() => parsed);
        setSelectedIds([]);
        addToast('success', `Restored snapshot "${version.label}".`);
      } catch {
        addToast('error', 'Failed to restore snapshot.');
      }
    },
    [commitSnapshot, addToast]
  );

  const restoreDraftRecovery = useCallback(() => {
    if (!draftRecovery) return;
    commitSnapshot(() => draftRecovery.snapshot);
    setDraftRecovery(null);
    addToast('success', 'Recovered local unsaved draft.');
  }, [draftRecovery, commitSnapshot, addToast]);

  const dismissDraftRecovery = useCallback(() => {
    clearLocalDraft(project.id);
    setDraftRecovery(null);
  }, [project.id]);

  const renameProject = useCallback((nextName: string) => {
    dirtyRef.current = true;
    setSaveStatus('unsaved');
    setProjectName(nextName);
    setProject((prev) => ({ ...prev, name: nextName }));
  }, []);

  // Page Operations
  const switchPage = useCallback((pageId: string) => {
    setHistory((prev) => ({
      ...prev,
      present: { ...prev.present, activePageId: pageId },
    }));
    setSelectedIds([]);
    setEditingTextId(null);
  }, []);

  const addPage = useCallback(
    (name: string, slug: string) => {
      const nextPage = createBlankPage(
        name,
        slug || name.toLowerCase().replace(/\s+/g, '-'),
        false,
        snapshot.pages.length
      );
      commitSnapshot((prev) => ({
        ...prev,
        activePageId: nextPage.id,
        pages: [...prev.pages, nextPage],
      }));
      setSelectedIds([]);
      addToast('success', `Page "${nextPage.name}" created.`);
    },
    [snapshot.pages.length, commitSnapshot, addToast]
  );

  const updatePage = useCallback(
    (pageId: string, patch: Partial<WebStudioPage>) => {
      commitSnapshot((prev) => ({
        ...prev,
        pages: prev.pages.map((p) => {
          if (p.id !== pageId) return p;
          const nextSlug =
            patch.slug !== undefined ? normalizePageSlug(patch.slug, p.isHome) : p.slug;
          return { ...p, ...patch, slug: nextSlug };
        }),
      }));
    },
    [commitSnapshot]
  );

  const duplicatePage = useCallback(
    (pageId: string) => {
      const src = snapshot.pages.find((p) => p.id === pageId);
      if (!src) return;
      const clonedNodes = src.nodes.map((n) => cloneNodeWithFreshIds(n));
      const newPage: WebStudioPage = {
        ...structuredClone(src),
        id: makeNodeId('page'),
        name: `${src.name} Copy`,
        slug: normalizePageSlug(`${src.slug === '/' ? 'home' : src.slug}-copy`, false),
        isHome: false,
        order: snapshot.pages.length,
        nodes: clonedNodes,
      };
      commitSnapshot((prev) => ({
        ...prev,
        activePageId: newPage.id,
        pages: [...prev.pages, newPage],
      }));
      addToast('success', `Duplicated "${src.name}".`);
    },
    [snapshot.pages, commitSnapshot, addToast]
  );

  const deletePage = useCallback(
    (pageId: string) => {
      if (snapshot.pages.length <= 1) {
        addToast('error', 'A website must have at least one page.');
        return;
      }
      const target = snapshot.pages.find((p) => p.id === pageId);
      if (target?.isHome) {
        addToast('error', 'Assign another page as Home before deleting this page.');
        return;
      }
      commitSnapshot((prev) => {
        const remaining = prev.pages.filter((p) => p.id !== pageId);
        return {
          ...prev,
          pages: remaining.map((p, idx) => ({ ...p, order: idx })),
          activePageId: prev.activePageId === pageId ? remaining[0].id : prev.activePageId,
        };
      });
      setSelectedIds([]);
      addToast('info', 'Page deleted.');
    },
    [snapshot.pages, commitSnapshot, addToast]
  );

  const setHomePage = useCallback(
    (pageId: string) => {
      commitSnapshot((prev) => ({
        ...prev,
        pages: prev.pages.map((p) => ({
          ...p,
          isHome: p.id === pageId,
          slug:
            p.id === pageId
              ? '/'
              : p.slug === '/'
                ? normalizePageSlug(p.name, false)
                : p.slug,
        })),
      }));
      addToast('success', 'Homepage updated.');
    },
    [commitSnapshot, addToast]
  );

  const movePageOrder = useCallback(
    (pageId: string, dir: -1 | 1) => {
      commitSnapshot((prev) => {
        const sorted = [...prev.pages].sort((a, b) => a.order - b.order);
        const idx = sorted.findIndex((p) => p.id === pageId);
        const nextIdx = idx + dir;
        if (idx === -1 || nextIdx < 0 || nextIdx >= sorted.length) return prev;
        const [moved] = sorted.splice(idx, 1);
        sorted.splice(nextIdx, 0, moved);
        return {
          ...prev,
          pages: sorted.map((p, i) => ({ ...p, order: i })),
        };
      });
    },
    [commitSnapshot]
  );

  // Components & Design System
  const saveSelectionAsComponent = useCallback(
    (name: string, category: WebStudioComponent['category']) => {
      if (!primarySelectedNode) return;
      const compId = makeNodeId('cmp');
      const rootCopy = cloneNodeWithFreshIds(primarySelectedNode);
      rootCopy.componentId = compId;
      const comp: WebStudioComponent = {
        id: compId,
        name: name.trim() || primarySelectedNode.name,
        category,
        rootNode: rootCopy,
        updatedAt: new Date().toISOString(),
      };
      commitSnapshot((prev) => ({
        ...prev,
        components: [...prev.components, comp],
        pages: prev.pages.map((p) =>
          p.id === prev.activePageId
            ? {
                ...p,
                nodes: updateNodeById(p.nodes, primarySelectedNode.id, (n) => ({
                  ...n,
                  componentId: compId,
                })),
              }
            : p
        ),
      }));
      addToast('success', `Saved component "${comp.name}".`);
    },
    [primarySelectedNode, commitSnapshot, addToast]
  );

  const insertComponentInstance = useCallback(
    (component: WebStudioComponent, dropPos = { x: 80, y: 120 }) => {
      const instance = cloneNodeWithFreshIds(component.rootNode);
      instance.componentId = component.id;
      instance.name = component.name;
      instance.styles = {
        ...instance.styles,
        positionMode: 'absolute',
        x: Math.round(dropPos.x),
        y: Math.round(dropPos.y),
      };
      insertNode(instance, null);
    },
    [insertNode]
  );

  const syncComponentToAll = useCallback(
    (componentId: string) => {
      if (!primarySelectedNode) return;
      const nextComp: WebStudioComponent | undefined = snapshot.components.find(
        (c) => c.id === componentId
      );
      if (!nextComp) return;
      const updatedComp: WebStudioComponent = {
        ...nextComp,
        rootNode: cloneNodeWithFreshIds(primarySelectedNode),
        updatedAt: new Date().toISOString(),
      };
      commitSnapshot((prev) => ({
        ...prev,
        components: prev.components.map((c) => (c.id === componentId ? updatedComp : c)),
        pages: syncComponentInstances(prev.pages, updatedComp),
      }));
      addToast('success', `Synced "${updatedComp.name}" across all pages.`);
    },
    [primarySelectedNode, snapshot.components, commitSnapshot, addToast]
  );

  const deleteComponent = useCallback(
    (componentId: string) => {
      commitSnapshot((prev) => ({
        ...prev,
        components: prev.components.filter((c) => c.id !== componentId),
      }));
      addToast('info', 'Component removed from library.');
    },
    [commitSnapshot, addToast]
  );

  const updateDesignSystem = useCallback(
    (updater: (ds: WebStudioDesignSystem) => WebStudioDesignSystem) => {
      commitSnapshot((prev) => ({
        ...prev,
        designSystem: updater(prev.designSystem),
      }));
    },
    [commitSnapshot]
  );

  const updateGlobalSettings = useCallback(
    (patch: Partial<WebStudioGlobalSettings>) => {
      commitSnapshot((prev) => ({
        ...prev,
        globalSettings: { ...prev.globalSettings, ...patch },
      }));
    },
    [commitSnapshot]
  );

  const replaceProjectSnapshot = useCallback(
    (next: WebStudioSnapshot) => {
      commitSnapshot(() => next);
      setSelectedIds([]);
      setEditingTextId(null);
    },
    [commitSnapshot]
  );

  // Global Editor Keyboard Shortcuts (Photoshop/Figma ergonomics)
  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      const target = e.target as HTMLElement | null;
      const isTextTarget =
        Boolean(target) &&
        (target!.tagName === 'INPUT' ||
          target!.tagName === 'TEXTAREA' ||
          target!.tagName === 'SELECT' ||
          target!.isContentEditable);

      if (editingTextId || isTextTarget) {
        if (e.key === 'Escape' && editingTextId) {
          setEditingTextId(null);
        }
        return;
      }

      const mod = e.metaKey || e.ctrlKey;
      if (mod && e.key.toLowerCase() === 's') {
        e.preventDefault();
        void manualSave();
        return;
      }
      if (mod && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
        return;
      }
      if (mod && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        redo();
        return;
      }
      if (mod && e.key.toLowerCase() === 'c') {
        e.preventDefault();
        copySelected();
        return;
      }
      if (mod && e.key.toLowerCase() === 'v') {
        e.preventDefault();
        pasteClipboard();
        return;
      }
      if (mod && e.key.toLowerCase() === 'd') {
        e.preventDefault();
        duplicateSelected();
        return;
      }
      if (mod && e.key.toLowerCase() === 'g') {
        e.preventDefault();
        if (e.shiftKey) ungroupSelected();
        else groupSelected();
        return;
      }
      if ((e.key === 'Delete' || e.key === 'Backspace') && selectedIds.length > 0) {
        e.preventDefault();
        deleteSelected();
        return;
      }
      if (
        selectedIds.length > 0 &&
        (e.key === 'ArrowLeft' ||
          e.key === 'ArrowRight' ||
          e.key === 'ArrowUp' ||
          e.key === 'ArrowDown')
      ) {
        e.preventDefault();
        const step = e.shiftKey ? 10 : 1;
        const dx = e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0;
        const dy = e.key === 'ArrowUp' ? -step : e.key === 'ArrowDown' ? step : 0;
        const selSet = new Set(selectedIds);
        updateActivePageNodes((nodes) =>
          nodes.map((n) =>
            selSet.has(n.id) && !n.locked
              ? {
                  ...n,
                  styles: {
                    ...n.styles,
                    x: Math.round((n.styles.x ?? 0) + dx),
                    y: Math.round((n.styles.y ?? 0) + dy),
                  },
                }
              : n
          )
        );
      }
    }

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    editingTextId,
    selectedIds,
    manualSave,
    undo,
    redo,
    copySelected,
    pasteClipboard,
    duplicateSelected,
    groupSelected,
    ungroupSelected,
    deleteSelected,
    updateActivePageNodes,
  ]);

  // Audit log once when opening editor session
  useEffect(() => {
    if (!user?.uid || !currentWorkspace?.id || !currentOrganization?.id) return;
    void logActivity({
      userId: user.uid,
      workspaceId: currentWorkspace.id,
      organizationId: currentOrganization.id,
      action: 'webstudio.opened',
      entityType: 'webstudioProject',
      entityId: project.id,
      metadata: { projectName: project.name },
    }).catch(() => {});
  }, [user?.uid, currentWorkspace?.id, currentOrganization?.id, project.id, project.name]);

  // Helper check kept exported clean
  void parsePx;

  return (
    <WebStudioContext
      value={{
        project,
        projectName,
        snapshot,
        activePage,
        canEdit,
        canDelete,
        canUndo: history.past.length > 0,
        canRedo: history.future.length > 0,
        undo,
        redo,
        saveStatus,
        lastSavedAt,
        draftRecovery,
        restoreDraftRecovery,
        dismissDraftRecovery,
        manualSave,
        renameProject,
        versions,
        loadingVersions,
        refreshVersions,
        saveNamedVersion,
        restoreVersion,
        assets,
        setAssets,
        refreshAssets,
        selectedIds,
        primarySelectedId,
        primarySelectedNode,
        editingTextId,
        setEditingTextId,
        selectNode,
        setSelectedIds,
        clearSelection,
        breakpoint,
        setBreakpoint,
        zoom,
        setZoom,
        pan,
        setPan,
        showGrid,
        setShowGrid,
        snapToGrid,
        setSnapToGrid,
        showRulers,
        setShowRulers,
        sidebarCollapsed,
        setSidebarCollapsed,
        sidebarTab,
        setSidebarTab,
        commitSnapshot,
        updateActivePageNodes,
        previewActivePageNodes,
        commitTransientSnapshot,
        insertNode,
        updateNode,
        updateNodeStyle,
        deleteSelected,
        duplicateSelected,
        copySelected,
        pasteClipboard,
        hasClipboard: clipboard.length > 0,
        groupSelected,
        ungroupSelected,
        reorderSelectedLayer,
        moveLayerToParent,
        alignSelected,
        distributeSelected,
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
        updateDesignSystem,
        updateGlobalSettings,
        replaceProjectSnapshot,
      }}
    >
      {children}
    </WebStudioContext>
  );
}
