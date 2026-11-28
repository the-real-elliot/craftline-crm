import {
  DEFAULT_DESIGN_SYSTEM,
  type BreakpointId,
  type NodeStyleMap,
  type WebStudioComponent,
  type WebStudioNode,
  type WebStudioPage,
  type WebStudioProject,
} from '../types/webstudio.ts';
import { cloneNodeWithFreshIds, makeNodeId, type WebStudioSnapshot } from './history-manager.ts';

export function normalizePageSlug(rawSlug: string, isHome: boolean): string {
  if (isHome) return '/';
  const cleaned = rawSlug
    .trim()
    .toLowerCase()
    .replace(/^\/+/, '')
    .replace(/[^a-z0-9-/]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
  return cleaned || 'page';
}

export function createBlankPage(
  name: string = 'Home',
  slug: string = '/',
  isHome: boolean = true,
  order: number = 0
): WebStudioPage {
  return {
    id: makeNodeId('page'),
    name: name.trim() || 'Untitled Page',
    slug: normalizePageSlug(slug, isHome),
    isHome,
    order,
    backgroundColor: '#ffffff',
    canvasHeight: 1600,
    seo: {
      title: `${name.trim() || 'Untitled'} — Built with Craftline WebStudio`,
      description: 'Created visually with Craftline WebStudio.',
      ogImage: '',
      noIndex: false,
    },
    nodes: [],
  };
}

export function createInitialSnapshot(siteTitle: string = 'Untitled Website'): WebStudioSnapshot {
  const home = createBlankPage('Home', '/', true, 0);
  return {
    activePageId: home.id,
    pages: [home],
    components: [],
    designSystem: structuredClone(DEFAULT_DESIGN_SYSTEM),
    globalSettings: {
      siteTitle: siteTitle.trim() || 'Untitled Website',
      faviconUrl: '',
      sharedHeaderComponentId: null,
      sharedFooterComponentId: null,
    },
  };
}

export function findNodeById(nodes: WebStudioNode[], targetId: string): WebStudioNode | null {
  for (const node of nodes) {
    if (node.id === targetId) return node;
    if (node.children.length > 0) {
      const found = findNodeById(node.children, targetId);
      if (found) return found;
    }
  }
  return null;
}

export function findParentNodeId(
  nodes: WebStudioNode[],
  targetId: string,
  parentId: string | null = null
): { parentId: string | null; siblings: WebStudioNode[]; index: number } | null {
  for (let i = 0; i < nodes.length; i++) {
    if (nodes[i].id === targetId) {
      return { parentId, siblings: nodes, index: i };
    }
    if (nodes[i].children.length > 0) {
      const found = findParentNodeId(nodes[i].children, targetId, nodes[i].id);
      if (found) return found;
    }
  }
  return null;
}

export function walkNodes(nodes: WebStudioNode[], visitor: (node: WebStudioNode, depth: number) => void, depth = 0): void {
  for (const node of nodes) {
    visitor(node, depth);
    if (node.children.length > 0) {
      walkNodes(node.children, visitor, depth + 1);
    }
  }
}

export function flattenNodes(nodes: WebStudioNode[]): WebStudioNode[] {
  const flat: WebStudioNode[] = [];
  walkNodes(nodes, (node) => flat.push(node));
  return flat;
}

export function mapNodes(
  nodes: WebStudioNode[],
  mapper: (node: WebStudioNode) => WebStudioNode
): WebStudioNode[] {
  return nodes.map((node) => {
    const mappedChildren = node.children.length > 0 ? mapNodes(node.children, mapper) : node.children;
    const withChildren =
      mappedChildren === node.children ? node : { ...node, children: mappedChildren };
    return mapper(withChildren);
  });
}

export function updateNodeById(
  nodes: WebStudioNode[],
  nodeId: string,
  updater: (node: WebStudioNode) => WebStudioNode
): WebStudioNode[] {
  return mapNodes(nodes, (node) => (node.id === nodeId ? updater(node) : node));
}

export function updateNodeStylesAtBreakpoint(
  node: WebStudioNode,
  breakpoint: BreakpointId,
  patch: Partial<NodeStyleMap>
): WebStudioNode {
  if (breakpoint === 'desktop') {
    const nextStyles: NodeStyleMap = { ...node.styles };
    for (const [k, v] of Object.entries(patch) as [keyof NodeStyleMap, unknown][]) {
      if (v === undefined) {
        delete nextStyles[k];
      } else {
        (nextStyles as Record<string, unknown>)[k as string] = v;
      }
    }
    return { ...node, styles: nextStyles };
  }

  const existingBp = { ...(node.responsive?.[breakpoint] ?? {}) };
  for (const [k, v] of Object.entries(patch) as [keyof NodeStyleMap, unknown][]) {
    if (v === undefined) {
      delete existingBp[k];
    } else {
      (existingBp as Record<string, unknown>)[k as string] = v;
    }
  }
  return {
    ...node,
    responsive: {
      ...(node.responsive ?? {}),
      [breakpoint]: existingBp,
    },
  };
}

export function insertNodeIntoParent(
  nodes: WebStudioNode[],
  newNode: WebStudioNode,
  parentId: string | null = null,
  insertIndex?: number
): WebStudioNode[] {
  if (!parentId) {
    const next = [...nodes];
    if (typeof insertIndex === 'number' && insertIndex >= 0 && insertIndex <= next.length) {
      next.splice(insertIndex, 0, newNode);
    } else {
      next.push(newNode);
    }
    return next;
  }
  return mapNodes(nodes, (node) => {
    if (node.id !== parentId) return node;
    const nextChildren = [...node.children];
    if (
      typeof insertIndex === 'number' &&
      insertIndex >= 0 &&
      insertIndex <= nextChildren.length
    ) {
      nextChildren.splice(insertIndex, 0, newNode);
    } else {
      nextChildren.push(newNode);
    }
    return { ...node, children: nextChildren };
  });
}

export function removeNodesByIds(nodes: WebStudioNode[], idsToRemove: Set<string>): WebStudioNode[] {
  const result: WebStudioNode[] = [];
  for (const node of nodes) {
    if (idsToRemove.has(node.id)) continue;
    const nextChildren =
      node.children.length > 0 ? removeNodesByIds(node.children, idsToRemove) : node.children;
    result.push(
      nextChildren === node.children ? node : { ...node, children: nextChildren }
    );
  }
  return result;
}

export function duplicateNodesByIds(
  nodes: WebStudioNode[],
  ids: Set<string>,
  offsetPx = { x: 24, y: 24 }
): { nextNodes: WebStudioNode[]; createdIds: string[] } {
  const createdIds: string[] = [];
  const nextNodes: WebStudioNode[] = [];

  for (const node of nodes) {
    nextNodes.push(
      node.children.length > 0
        ? (() => {
            const sub = duplicateNodesByIds(node.children, ids, offsetPx);
            createdIds.push(...sub.createdIds);
            return sub.nextNodes === node.children ? node : { ...node, children: sub.nextNodes };
          })()
        : node
    );
    if (ids.has(node.id)) {
      const cloned = cloneNodeWithFreshIds(node, offsetPx);
      createdIds.push(cloned.id);
      nextNodes.push(cloned);
    }
  }
  return { nextNodes, createdIds };
}

export function moveLayerOrder(
  nodes: WebStudioNode[],
  nodeId: string,
  direction: 'up' | 'down' | 'front' | 'back'
): WebStudioNode[] {
  const idx = nodes.findIndex((n) => n.id === nodeId);
  if (idx !== -1) {
    const next = [...nodes];
    const [target] = next.splice(idx, 1);
    let targetIdx = idx;
    if (direction === 'up') targetIdx = Math.min(next.length, idx + 1);
    else if (direction === 'down') targetIdx = Math.max(0, idx - 1);
    else if (direction === 'front') targetIdx = next.length;
    else if (direction === 'back') targetIdx = 0;
    next.splice(targetIdx, 0, target);
    return next;
  }
  return nodes.map((n) =>
    n.children.length > 0 ? { ...n, children: moveLayerOrder(n.children, nodeId, direction) } : n
  );
}

/**
 * Moves an existing node cleanly into another parent (or root null) at an explicit index.
 */
export function reparentNode(
  nodes: WebStudioNode[],
  nodeId: string,
  targetParentId: string | null,
  targetIndex?: number
): WebStudioNode[] {
  if (nodeId === targetParentId) return nodes;
  const moving = findNodeById(nodes, nodeId);
  if (!moving) return nodes;
  // Prevent dropping a node inside its own descendant subtree
  if (targetParentId && findNodeById(moving.children, targetParentId)) {
    return nodes;
  }
  const withoutMoving = removeNodesByIds(nodes, new Set([nodeId]));
  return insertNodeIntoParent(withoutMoving, moving, targetParentId, targetIndex);
}

export function parsePx(val: string | number | undefined, fallback: number): number {
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  if (typeof val === 'string') {
    const n = parseFloat(val);
    if (Number.isFinite(n)) return n;
  }
  return fallback;
}

export function groupSelectedNodes(
  nodes: WebStudioNode[],
  selectedIds: string[]
): { nextNodes: WebStudioNode[]; groupId: string | null } {
  if (selectedIds.length < 2) return { nextNodes: nodes, groupId: null };
  const selectedSet = new Set(selectedIds);
  const topSelected = nodes.filter((n) => selectedSet.has(n.id));
  if (topSelected.length < 2) {
    // Only group top-level or direct siblings; check if all share one parent
    const firstLoc = findParentNodeId(nodes, selectedIds[0]);
    if (!firstLoc) return { nextNodes: nodes, groupId: null };
    const parentId = firstLoc.parentId;
    const siblings = firstLoc.siblings.filter((n) => selectedSet.has(n.id));
    if (siblings.length < 2 || !parentId) return { nextNodes: nodes, groupId: null };

    const groupNode = buildGroupWrapper(siblings);
    const cleaned = removeNodesByIds(nodes, new Set(siblings.map((s) => s.id)));
    return {
      nextNodes: insertNodeIntoParent(cleaned, groupNode, parentId, firstLoc.index),
      groupId: groupNode.id,
    };
  }

  const firstIdx = nodes.findIndex((n) => selectedSet.has(n.id));
  const groupNode = buildGroupWrapper(topSelected);
  const remaining = nodes.filter((n) => !selectedSet.has(n.id));
  remaining.splice(Math.max(0, firstIdx), 0, groupNode);
  return { nextNodes: remaining, groupId: groupNode.id };
}

function buildGroupWrapper(items: WebStudioNode[]): WebStudioNode {
  const minX = Math.min(...items.map((n) => n.styles.x ?? 40));
  const minY = Math.min(...items.map((n) => n.styles.y ?? 40));
  const maxX = Math.max(...items.map((n) => (n.styles.x ?? 40) + parsePx(n.styles.width, 200)));
  const maxY = Math.max(...items.map((n) => (n.styles.y ?? 40) + parsePx(n.styles.height, 80)));

  const rebasedChildren = items.map((child) => ({
    ...child,
    styles: {
      ...child.styles,
      positionMode: 'absolute' as const,
      x: (child.styles.x ?? 40) - minX,
      y: (child.styles.y ?? 40) - minY,
    },
  }));

  return {
    id: makeNodeId('group'),
    type: 'group',
    name: `Group (${items.length})`,
    locked: false,
    visible: true,
    styles: {
      positionMode: 'absolute',
      layoutMode: 'freeform',
      x: minX,
      y: minY,
      width: `${Math.max(80, Math.round(maxX - minX))}px`,
      height: `${Math.max(60, Math.round(maxY - minY))}px`,
    },
    props: {},
    children: rebasedChildren,
  };
}

export function ungroupNode(
  nodes: WebStudioNode[],
  groupId: string
): { nextNodes: WebStudioNode[]; childIds: string[] } {
  const idx = nodes.findIndex((n) => n.id === groupId);
  if (idx !== -1) {
    const grp = nodes[idx];
    if (grp.type !== 'group' && grp.type !== 'container') {
      return { nextNodes: nodes, childIds: [] };
    }
    const baseX = grp.styles.x ?? 0;
    const baseY = grp.styles.y ?? 0;
    const promoted = grp.children.map((c) => ({
      ...c,
      styles: {
        ...c.styles,
        positionMode: grp.styles.positionMode ?? 'absolute',
        x: (c.styles.x ?? 0) + baseX,
        y: (c.styles.y ?? 0) + baseY,
      },
    }));
    const next = [...nodes];
    next.splice(idx, 1, ...promoted);
    return { nextNodes: next, childIds: promoted.map((p) => p.id) };
  }

  let childIds: string[] = [];
  const nextNodes = nodes.map((node) => {
    if (node.children.length === 0) return node;
    const res = ungroupNode(node.children, groupId);
    if (res.childIds.length > 0) childIds = res.childIds;
    return { ...node, children: res.nextNodes };
  });
  return { nextNodes, childIds };
}

export type AlignTarget = 'left' | 'center' | 'right' | 'top' | 'middle' | 'bottom';

export function alignSelectedNodes(
  nodes: WebStudioNode[],
  selectedIds: string[],
  align: AlignTarget,
  canvasWidth: number = 1280
): WebStudioNode[] {
  const selected = selectedIds
    .map((id) => findNodeById(nodes, id))
    .filter((n): n is WebStudioNode => Boolean(n));
  if (selected.length === 0) return nodes;

  const boxOf = (n: WebStudioNode) => ({
    x: n.styles.x ?? 0,
    y: n.styles.y ?? 0,
    w: parsePx(n.styles.width, 200),
    h: parsePx(n.styles.height, 60),
  });

  // Single object aligns against page width
  if (selected.length === 1) {
    const b = boxOf(selected[0]);
    const nextX =
      align === 'left'
        ? 40
        : align === 'center'
          ? Math.round((canvasWidth - b.w) / 2)
          : align === 'right'
            ? Math.max(0, canvasWidth - b.w - 40)
            : b.x;
    return updateNodeById(nodes, selected[0].id, (n) => ({
      ...n,
      styles: { ...n.styles, x: nextX },
    }));
  }

  const boxes = selected.map(boxOf);
  const minX = Math.min(...boxes.map((b) => b.x));
  const maxX = Math.max(...boxes.map((b) => b.x + b.w));
  const minY = Math.min(...boxes.map((b) => b.y));
  const maxY = Math.max(...boxes.map((b) => b.y + b.h));
  const midX = (minX + maxX) / 2;
  const midY = (minY + maxY) / 2;

  const selectedSet = new Set(selectedIds);
  return mapNodes(nodes, (node) => {
    if (!selectedSet.has(node.id)) return node;
    const b = boxOf(node);
    let x = b.x;
    let y = b.y;
    if (align === 'left') x = minX;
    if (align === 'center') x = Math.round(midX - b.w / 2);
    if (align === 'right') x = Math.round(maxX - b.w);
    if (align === 'top') y = minY;
    if (align === 'middle') y = Math.round(midY - b.h / 2);
    if (align === 'bottom') y = Math.round(maxY - b.h);
    return { ...node, styles: { ...node.styles, x, y } };
  });
}

export function distributeSelectedNodes(
  nodes: WebStudioNode[],
  selectedIds: string[],
  axis: 'horizontal' | 'vertical'
): WebStudioNode[] {
  if (selectedIds.length < 3) return nodes;
  const selected = selectedIds
    .map((id) => findNodeById(nodes, id))
    .filter((n): n is WebStudioNode => Boolean(n));
  if (selected.length < 3) return nodes;

  const boxes = selected.map((n) => ({
    id: n.id,
    x: n.styles.x ?? 0,
    y: n.styles.y ?? 0,
    w: parsePx(n.styles.width, 160),
    h: parsePx(n.styles.height, 60),
  }));

  const updates = new Map<string, { x?: number; y?: number }>();
  if (axis === 'horizontal') {
    boxes.sort((a, b) => a.x - b.x);
    const totalW = boxes.reduce((s, b) => s + b.w, 0);
    const span = boxes[boxes.length - 1].x + boxes[boxes.length - 1].w - boxes[0].x;
    const gap = Math.max(0, (span - totalW) / (boxes.length - 1));
    let cursor = boxes[0].x;
    for (const b of boxes) {
      updates.set(b.id, { x: Math.round(cursor) });
      cursor += b.w + gap;
    }
  } else {
    boxes.sort((a, b) => a.y - b.y);
    const totalH = boxes.reduce((s, b) => s + b.h, 0);
    const span = boxes[boxes.length - 1].y + boxes[boxes.length - 1].h - boxes[0].y;
    const gap = Math.max(0, (span - totalH) / (boxes.length - 1));
    let cursor = boxes[0].y;
    for (const b of boxes) {
      updates.set(b.id, { y: Math.round(cursor) });
      cursor += b.h + gap;
    }
  }

  return mapNodes(nodes, (node) => {
    const patch = updates.get(node.id);
    if (!patch) return node;
    return { ...node, styles: { ...node.styles, ...patch } };
  });
}

/**
 * Propagates a master WebStudioComponent's props/styles/children cleanly across all instances in pages
 * while preserving each instance's unique root ID & freeform coordinates (x, y).
 */
export function syncComponentInstances(
  pages: WebStudioPage[],
  component: WebStudioComponent
): WebStudioPage[] {
  return pages.map((page) => ({
    ...page,
    nodes: mapNodes(page.nodes, (node) => {
      if (node.componentId !== component.id) return node;
      const cloned = cloneNodeWithFreshIds(component.rootNode);
      return {
        ...cloned,
        id: node.id,
        componentId: component.id,
        name: component.name,
        styles: {
          ...cloned.styles,
          x: node.styles.x ?? cloned.styles.x,
          y: node.styles.y ?? cloned.styles.y,
        },
      };
    }),
  }));
}

export function serializeSnapshot(snapshot: WebStudioSnapshot): string {
  return JSON.stringify(snapshot);
}

export function deserializeSnapshot(jsonStr: string): WebStudioSnapshot {
  const parsed = JSON.parse(jsonStr) as Partial<WebStudioSnapshot>;
  const pages = Array.isArray(parsed.pages) && parsed.pages.length > 0
    ? parsed.pages
    : [createBlankPage('Home', '/', true, 0)];
  const activePageId =
    typeof parsed.activePageId === 'string' && pages.some((p) => p.id === parsed.activePageId)
      ? parsed.activePageId
      : pages[0].id;
  return {
    activePageId,
    pages,
    components: Array.isArray(parsed.components) ? parsed.components : [],
    designSystem:
      parsed.designSystem ?? structuredClone(DEFAULT_DESIGN_SYSTEM),
    globalSettings: parsed.globalSettings ?? {
      siteTitle: 'Craftline Website',
      faviconUrl: '',
      sharedHeaderComponentId: null,
      sharedFooterComponentId: null,
    },
  };
}

export function computeAutoCanvasHeight(page: WebStudioPage): number {
  let maxBottom = 900;
  for (const node of page.nodes) {
    const y = node.styles.y ?? 0;
    const h = parsePx(node.styles.height, 120);
    if (y + h + 180 > maxBottom) {
      maxBottom = y + h + 180;
    }
  }
  return Math.max(page.canvasHeight || 1200, maxBottom);
}

export function snapshotFromProject(project: WebStudioProject): WebStudioSnapshot {
  return {
    activePageId: project.activePageId,
    pages: project.pages,
    components: project.components,
    designSystem: project.designSystem,
    globalSettings: project.globalSettings,
  };
}

export function validateProjectName(name: string): { valid: boolean; error?: string } {
  const trimmed = name.trim();
  if (!trimmed || trimmed.length < 2) {
    return { valid: false, error: 'Website name must be at least 2 characters.' };
  }
  if (trimmed.length > 100) {
    return { valid: false, error: 'Website name must be 100 characters or less.' };
  }
  return { valid: true };
}
