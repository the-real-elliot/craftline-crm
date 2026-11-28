'use client';

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type DragEvent,
  type MouseEvent,
} from 'react';
import { Grid, Magnet, Ruler, ZoomIn, ZoomOut, Maximize2 } from 'lucide-react';
import {
  WEBSTUDIO_BREAKPOINTS,
  resolveNodeStyles,
  type ElementType,
  type WebStudioAsset,
  type WebStudioNode,
} from '@/lib/types/webstudio';
import { createElementNode } from '@/lib/webstudio/catalog-elements';
import { SECTION_LIBRARY } from '@/lib/webstudio/catalog-sections';
import type { WebStudioSnapshot } from '@/lib/webstudio/history-manager';
import {
  findNodeById,
  mapNodes,
  parsePx,
  updateNodeStylesAtBreakpoint,
} from '@/lib/webstudio/project-serializer';
import { ElementRenderer } from './ElementRenderer';
import {
  TransformControls,
  type ResizeHandleDirection,
  type SelectionBoxRect,
} from './TransformControls';
import { useWebStudio } from './WebStudioContext';

export type WebStudioDragPayload =
  | { kind: 'element'; elementType: ElementType; label: string }
  | { kind: 'section'; sectionId: string; name: string }
  | {
      kind: 'asset';
      assetId: string;
      assetKind: WebStudioAsset['kind'];
      name: string;
      src: string;
      width: number | null;
      height: number | null;
    }
  | { kind: 'component'; componentId: string };

let pendingDragPayloadFallback: WebStudioDragPayload | null = null;

export function setWebStudioDragData(
  dt: DataTransfer,
  payload: WebStudioDragPayload
): void {
  pendingDragPayloadFallback = payload;
  const serialized = JSON.stringify(payload);
  dt.effectAllowed = 'copy';
  dt.setData('application/x-craftline-ws', serialized);
  dt.setData('text/plain', serialized);
}

export function clearWebStudioDragFallback(): void {
  pendingDragPayloadFallback = null;
}

function readWebStudioDragData(dt: DataTransfer | null): WebStudioDragPayload | null {
  if (dt) {
    const raw =
      dt.getData('application/x-craftline-ws') || dt.getData('text/plain');
    if (raw) {
      try {
        const parsed = JSON.parse(raw) as WebStudioDragPayload;
        if (parsed && typeof parsed === 'object' && 'kind' in parsed) {
          return parsed;
        }
      } catch {
        // fallback below
      }
    }
  }
  return pendingDragPayloadFallback;
}

interface SnapGuide {
  axis: 'x' | 'y';
  pos: number;
}

interface MarqueeBox {
  startX: number;
  startY: number;
  curX: number;
  curY: number;
}

type ActiveGesture =
  | {
      type: 'move';
      beforeSnapshot: WebStudioSnapshot;
      startClientX: number;
      startClientY: number;
      moved: boolean;
      initialPositions: Map<string, { x: number; y: number; width: number; height: number }>;
      siblingBoxes: { id: string; x: number; y: number; w: number; h: number }[];
    }
  | {
      type: 'resize';
      nodeId: string;
      dir: ResizeHandleDirection;
      beforeSnapshot: WebStudioSnapshot;
      startClientX: number;
      startClientY: number;
      startX: number;
      startY: number;
      startW: number;
      startH: number;
      moved: boolean;
    }
  | {
      type: 'rotate';
      nodeId: string;
      beforeSnapshot: WebStudioSnapshot;
      centerX: number;
      centerY: number;
      startAngle: number;
      initialRotation: number;
      moved: boolean;
    }
  | {
      type: 'marquee';
      startX: number;
      startY: number;
    };

function measureNodeRectInArtboard(
  artboardEl: HTMLElement,
  nodeId: string,
  zoom: number
): SelectionBoxRect | null {
  const el = artboardEl.querySelector<HTMLElement>(`[data-ws-node-id="${nodeId}"]`);
  if (!el) return null;

  // Walk offset chain while inside artboard for unrotated local dimensions when top-level
  if (el.offsetParent === artboardEl) {
    return {
      x: el.offsetLeft,
      y: el.offsetTop,
      width: el.offsetWidth,
      height: el.offsetHeight,
      rotation: 0,
    };
  }

  const artRect = artboardEl.getBoundingClientRect();
  const nodeRect = el.getBoundingClientRect();
  return {
    x: (nodeRect.left - artRect.left) / zoom,
    y: (nodeRect.top - artRect.top) / zoom,
    width: nodeRect.width / zoom,
    height: nodeRect.height / zoom,
    rotation: 0,
  };
}

export function CanvasViewport() {
  const {
    snapshot,
    activePage,
    canEdit,
    selectedIds,
    editingTextId,
    setEditingTextId,
    selectNode,
    setSelectedIds,
    clearSelection,
    breakpoint,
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
    insertNode,
    insertComponentInstance,
    updateNode,
    previewActivePageNodes,
    commitTransientSnapshot,
    duplicateSelected,
    deleteSelected,
    reorderSelectedLayer,
    groupSelected,
    ungroupSelected,
    alignSelected,
  } = useWebStudio();

  const viewportRef = useRef<HTMLDivElement>(null);
  const artboardRef = useRef<HTMLDivElement>(null);
  const gestureRef = useRef<ActiveGesture | null>(null);
  const spacePanRef = useRef(false);
  const panDragRef = useRef<{ startX: number; startY: number; initPanX: number; initPanY: number } | null>(
    null
  );

  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [dropTargetId, setDropTargetId] = useState<string | null>(null);
  const [isDraggingOverCanvas, setIsDraggingOverCanvas] = useState(false);
  const [guides, setGuides] = useState<SnapGuide[]>([]);
  const [marquee, setMarquee] = useState<MarqueeBox | null>(null);
  const [boxRect, setBoxRect] = useState<SelectionBoxRect | null>(null);
  const [spacePressed, setSpacePressed] = useState(false);

  const bpConfig = useMemo(
    () => WEBSTUDIO_BREAKPOINTS.find((b) => b.id === breakpoint) ?? WEBSTUDIO_BREAKPOINTS[0],
    [breakpoint]
  );
  const canvasWidth = bpConfig.width;
  const canvasHeight = Math.max(900, activePage.canvasHeight || 1600);

  const selectedNodes = useMemo(
    () =>
      selectedIds
        .map((id) => findNodeById(activePage.nodes, id))
        .filter((n): n is WebStudioNode => Boolean(n)),
    [activePage.nodes, selectedIds]
  );

  // Measure selection bounding box asynchronously via rAF
  useEffect(() => {
    const rafId = window.requestAnimationFrame(() => {
      const artboardEl = artboardRef.current;
      if (!artboardEl || selectedIds.length === 0 || editingTextId) {
        setBoxRect(null);
        return;
      }

      if (selectedIds.length === 1) {
        const single = findNodeById(activePage.nodes, selectedIds[0]);
        const rect = measureNodeRectInArtboard(artboardEl, selectedIds[0], zoom);
        if (rect && single) {
          const st = resolveNodeStyles(single, breakpoint);
          setBoxRect({ ...rect, rotation: st.rotation ?? 0 });
        } else {
          setBoxRect(null);
        }
        return;
      }

      let minX = Infinity;
      let minY = Infinity;
      let maxX = -Infinity;
      let maxY = -Infinity;
      for (const id of selectedIds) {
        const r = measureNodeRectInArtboard(artboardEl, id, zoom);
        if (!r) continue;
        minX = Math.min(minX, r.x);
        minY = Math.min(minY, r.y);
        maxX = Math.max(maxX, r.x + r.width);
        maxY = Math.max(maxY, r.y + r.height);
      }
      if (minX === Infinity) {
        setBoxRect(null);
      } else {
        setBoxRect({
          x: minX,
          y: minY,
          width: Math.max(16, maxX - minX),
          height: Math.max(16, maxY - minY),
          rotation: 0,
        });
      }
    });

    return () => window.cancelAnimationFrame(rafId);
  }, [activePage.nodes, selectedIds, editingTextId, zoom, breakpoint]);

  // Spacebar panning + Ctrl/Cmd wheel zoom
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)
      ) {
        return;
      }
      if (e.code === 'Space' && !e.repeat) {
        e.preventDefault();
        spacePanRef.current = true;
        setSpacePressed(true);
      }
    };
    const up = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        spacePanRef.current = false;
        setSpacePressed(false);
      }
    };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
    };
  }, []);

  const toCanvasCoords = useCallback(
    (clientX: number, clientY: number) => {
      const rect = artboardRef.current?.getBoundingClientRect();
      if (!rect) return { x: 0, y: 0 };
      return {
        x: (clientX - rect.left) / zoom,
        y: (clientY - rect.top) / zoom,
      };
    },
    [zoom]
  );

  // Global window pointermove / pointerup for move, resize, rotate, marquee, pan
  useEffect(() => {
    function onPointerMove(e: PointerEvent) {
      if (panDragRef.current) {
        const p = panDragRef.current;
        setPan({
          x: p.initPanX + (e.clientX - p.startX),
          y: p.initPanY + (e.clientY - p.startY),
        });
        return;
      }

      const g = gestureRef.current;
      if (!g) return;

      if (g.type === 'marquee') {
        const pt = toCanvasCoords(e.clientX, e.clientY);
        setMarquee({ startX: g.startX, startY: g.startY, curX: pt.x, curY: pt.y });
        return;
      }

      if (g.type === 'move') {
        const rawDx = (e.clientX - g.startClientX) / zoom;
        const rawDy = (e.clientY - g.startClientY) / zoom;
        if (!g.moved && Math.hypot(rawDx, rawDy) < 3) return;
        g.moved = true;

        let dx = rawDx;
        let dy = rawDy;
        const activeGuides: SnapGuide[] = [];

        if (g.initialPositions.size === 1) {
          const [[singleId, init]] = Array.from(g.initialPositions.entries());
          let targetX = init.x + rawDx;
          let targetY = init.y + rawDy;

          if (snapToGrid && !e.altKey) {
            targetX = Math.round(targetX / 8) * 8;
            targetY = Math.round(targetY / 8) * 8;
          }

          // Smart alignment snapping (6px tolerance)
          const candX = [0, canvasWidth / 2 - init.width / 2, canvasWidth - init.width];
          const candY: number[] = [];
          for (const sib of g.siblingBoxes) {
            if (sib.id === singleId) continue;
            candX.push(sib.x, sib.x + sib.w / 2 - init.width / 2, sib.x + sib.w - init.width);
            candY.push(sib.y, sib.y + sib.h / 2 - init.height / 2, sib.y + sib.h - init.height);
          }

          for (const cx of candX) {
            if (Math.abs(targetX - cx) <= 6) {
              targetX = Math.round(cx);
              activeGuides.push({ axis: 'x', pos: Math.round(cx === canvasWidth / 2 - init.width / 2 ? canvasWidth / 2 : cx) });
              break;
            }
          }
          for (const cy of candY) {
            if (Math.abs(targetY - cy) <= 6) {
              targetY = Math.round(cy);
              activeGuides.push({ axis: 'y', pos: Math.round(cy) });
              break;
            }
          }

          dx = targetX - init.x;
          dy = targetY - init.y;
        } else if (snapToGrid && !e.altKey) {
          dx = Math.round(dx / 8) * 8;
          dy = Math.round(dy / 8) * 8;
        }

        setGuides(activeGuides);
        previewActivePageNodes((nodes) =>
          mapNodes(nodes, (n) => {
            const init = g.initialPositions.get(n.id);
            if (!init) return n;
            return updateNodeStylesAtBreakpoint(n, breakpoint, {
              positionMode: 'absolute',
              x: Math.round(init.x + dx),
              y: Math.round(init.y + dy),
            });
          })
        );
        return;
      }

      if (g.type === 'resize') {
        const dx = (e.clientX - g.startClientX) / zoom;
        const dy = (e.clientY - g.startClientY) / zoom;
        if (!g.moved && Math.hypot(dx, dy) < 2) return;
        g.moved = true;

        let nextX = g.startX;
        let nextY = g.startY;
        let nextW = g.startW;
        let nextH = g.startH;

        if (g.dir.includes('e')) nextW = Math.max(16, g.startW + dx);
        if (g.dir.includes('s')) nextH = Math.max(16, g.startH + dy);
        if (g.dir.includes('w')) {
          const clampedDx = Math.min(dx, g.startW - 16);
          nextW = g.startW - clampedDx;
          nextX = g.startX + clampedDx;
        }
        if (g.dir.includes('n')) {
          const clampedDy = Math.min(dy, g.startH - 16);
          nextH = g.startH - clampedDy;
          nextY = g.startY + clampedDy;
        }

        if (e.shiftKey && g.startH > 0) {
          const ratio = g.startW / g.startH;
          nextH = Math.max(16, nextW / ratio);
        }

        if (snapToGrid && !e.altKey) {
          nextW = Math.round(nextW / 4) * 4;
          nextH = Math.round(nextH / 4) * 4;
          nextX = Math.round(nextX / 4) * 4;
          nextY = Math.round(nextY / 4) * 4;
        }

        previewActivePageNodes((nodes) =>
          mapNodes(nodes, (n) => {
            if (n.id !== g.nodeId) return n;
            const patch: Record<string, unknown> = {
              width: `${Math.round(nextW)}px`,
              height: `${Math.round(nextH)}px`,
            };
            const resolved = resolveNodeStyles(n, breakpoint);
            if ((resolved.positionMode ?? 'absolute') === 'absolute') {
              patch.x = Math.round(nextX);
              patch.y = Math.round(nextY);
            }
            return updateNodeStylesAtBreakpoint(n, breakpoint, patch);
          })
        );
        return;
      }

      if (g.type === 'rotate') {
        const angle =
          Math.atan2(e.clientY - g.centerY, e.clientX - g.centerX) * (180 / Math.PI);
        g.moved = true;
        let nextDeg = Math.round(g.initialRotation + (angle - g.startAngle));
        if (e.shiftKey) {
          nextDeg = Math.round(nextDeg / 15) * 15;
        }
        while (nextDeg > 180) nextDeg -= 360;
        while (nextDeg < -180) nextDeg += 360;

        previewActivePageNodes((nodes) =>
          mapNodes(nodes, (n) =>
            n.id === g.nodeId
              ? updateNodeStylesAtBreakpoint(n, breakpoint, { rotation: nextDeg })
              : n
          )
        );
      }
    }

    function onPointerUp(e: PointerEvent) {
      if (panDragRef.current) {
        panDragRef.current = null;
        return;
      }

      const g = gestureRef.current;
      gestureRef.current = null;
      setGuides([]);

      if (!g) return;

      if (g.type === 'marquee') {
        const pt = toCanvasCoords(e.clientX, e.clientY);
        const minX = Math.min(g.startX, pt.x);
        const minY = Math.min(g.startY, pt.y);
        const maxX = Math.max(g.startX, pt.x);
        const maxY = Math.max(g.startY, pt.y);
        setMarquee(null);
        if (maxX - minX > 6 && maxY - minY > 6 && artboardRef.current) {
          const hits: string[] = [];
          for (const n of activePage.nodes) {
            if (!n.visible) continue;
            const rect = measureNodeRectInArtboard(artboardRef.current, n.id, zoom);
            if (!rect) continue;
            const overlaps =
              rect.x < maxX &&
              rect.x + rect.width > minX &&
              rect.y < maxY &&
              rect.y + rect.height > minY;
            if (overlaps) hits.push(n.id);
          }
          setSelectedIds(hits);
        } else {
          clearSelection();
        }
        return;
      }

      if (g.moved) {
        commitTransientSnapshot(g.beforeSnapshot);
      }
    }

    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    return () => {
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
    };
  }, [
    zoom,
    snapToGrid,
    canvasWidth,
    breakpoint,
    activePage.nodes,
    previewActivePageNodes,
    commitTransientSnapshot,
    toCanvasCoords,
    setSelectedIds,
    clearSelection,
    setPan,
  ]);

  const handlePointerDownNode = useCallback(
    (e: React.PointerEvent<HTMLElement>, node: WebStudioNode) => {
      if (e.button !== 0 || spacePanRef.current) return;

      if (e.shiftKey) {
        selectNode(node.id, true);
        return;
      }

      const activeIds = selectedIds.includes(node.id) ? selectedIds : [node.id];
      if (!selectedIds.includes(node.id)) {
        setSelectedIds([node.id]);
      }

      if (!canEdit || node.locked || !artboardRef.current) return;

      const styles = resolveNodeStyles(node, breakpoint);
      if (styles.positionMode === 'relative') {
        // In-flow child still supports resize/rotate/selection; skip freeform XY drag
        return;
      }

      const initialPositions = new Map<
        string,
        { x: number; y: number; width: number; height: number }
      >();

      for (const id of activeIds) {
        const target = findNodeById(activePage.nodes, id);
        if (!target || target.locked) continue;
        const st = resolveNodeStyles(target, breakpoint);
        const r = measureNodeRectInArtboard(artboardRef.current, id, zoom);
        initialPositions.set(id, {
          x: st.x ?? r?.x ?? 0,
          y: st.y ?? r?.y ?? 0,
          width: r?.width ?? parsePx(st.width, 200),
          height: r?.height ?? parsePx(st.height, 80),
        });
      }

      if (initialPositions.size === 0) return;

      const siblingBoxes: { id: string; x: number; y: number; w: number; h: number }[] = [];
      for (const n of activePage.nodes) {
        const r = measureNodeRectInArtboard(artboardRef.current, n.id, zoom);
        if (r) siblingBoxes.push({ id: n.id, x: r.x, y: r.y, w: r.width, h: r.height });
      }

      gestureRef.current = {
        type: 'move',
        beforeSnapshot: structuredClone(snapshot),
        startClientX: e.clientX,
        startClientY: e.clientY,
        moved: false,
        initialPositions,
        siblingBoxes,
      };
    },
    [selectedIds, canEdit, breakpoint, activePage.nodes, zoom, snapshot, selectNode, setSelectedIds]
  );

  const handleStartResize = useCallback(
    (e: React.PointerEvent<HTMLButtonElement>, dir: ResizeHandleDirection) => {
      e.stopPropagation();
      if (!canEdit || selectedIds.length !== 1 || !artboardRef.current) return;
      const node = findNodeById(activePage.nodes, selectedIds[0]);
      if (!node || node.locked) return;
      const r = measureNodeRectInArtboard(artboardRef.current, node.id, zoom);
      const st = resolveNodeStyles(node, breakpoint);
      gestureRef.current = {
        type: 'resize',
        nodeId: node.id,
        dir,
        beforeSnapshot: structuredClone(snapshot),
        startClientX: e.clientX,
        startClientY: e.clientY,
        startX: st.x ?? r?.x ?? 0,
        startY: st.y ?? r?.y ?? 0,
        startW: r?.width ?? parsePx(st.width, 200),
        startH: r?.height ?? parsePx(st.height, 100),
        moved: false,
      };
    },
    [canEdit, selectedIds, activePage.nodes, zoom, breakpoint, snapshot]
  );

  const handleStartRotate = useCallback(
    (e: React.PointerEvent<HTMLButtonElement>) => {
      e.stopPropagation();
      if (!canEdit || selectedIds.length !== 1 || !artboardRef.current) return;
      const node = findNodeById(activePage.nodes, selectedIds[0]);
      const el = artboardRef.current.querySelector<HTMLElement>(`[data-ws-node-id="${selectedIds[0]}"]`);
      if (!node || !el || node.locked) return;
      const rect = el.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      const st = resolveNodeStyles(node, breakpoint);
      gestureRef.current = {
        type: 'rotate',
        nodeId: node.id,
        beforeSnapshot: structuredClone(snapshot),
        centerX: cx,
        centerY: cy,
        startAngle: Math.atan2(e.clientY - cy, e.clientX - cx) * (180 / Math.PI),
        initialRotation: st.rotation ?? 0,
        moved: false,
      };
    },
    [canEdit, selectedIds, activePage.nodes, breakpoint, snapshot]
  );

  const handleArtboardPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button === 1 || (e.button === 0 && spacePanRef.current)) {
      e.preventDefault();
      panDragRef.current = {
        startX: e.clientX,
        startY: e.clientY,
        initPanX: pan.x,
        initPanY: pan.y,
      };
      return;
    }

    if (e.button !== 0) return;
    if (editingTextId) {
      setEditingTextId(null);
    }
    const pt = toCanvasCoords(e.clientX, e.clientY);
    gestureRef.current = {
      type: 'marquee',
      startX: pt.x,
      startY: pt.y,
    };
  };

  const handleDoubleClickNode = useCallback(
    (_e: MouseEvent<HTMLElement>, node: WebStudioNode) => {
      if (!canEdit || node.locked) return;
      if (
        node.type === 'heading' ||
        node.type === 'paragraph' ||
        node.type === 'richtext' ||
        node.type === 'button' ||
        node.type === 'link'
      ) {
        setSelectedIds([node.id]);
        setEditingTextId(node.id);
      }
    },
    [canEdit, setSelectedIds, setEditingTextId]
  );

  const handleCommitInlineText = useCallback(
    (nodeId: string, nextText: string) => {
      updateNode(nodeId, (n) => ({
        ...n,
        props: { ...n.props, text: nextText },
      }));
      setEditingTextId(null);
    },
    [updateNode, setEditingTextId]
  );

  const resolveContainerDropTarget = (target: EventTarget | null): string | null => {
    let el = target as HTMLElement | null;
    while (el && el !== artboardRef.current) {
      if (el.dataset.wsContainer === 'true' && el.dataset.wsNodeId) {
        return el.dataset.wsNodeId;
      }
      el = el.parentElement;
    }
    return null;
  };

  const handleDragOver = (e: DragEvent<HTMLDivElement>) => {
    if (!canEdit) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'copy';
    setIsDraggingOverCanvas(true);
    const containerId = resolveContainerDropTarget(e.target);
    setDropTargetId(containerId);
  };

  const handleDragLeave = (e: DragEvent<HTMLDivElement>) => {
    if (!artboardRef.current?.contains(e.relatedTarget as Node | null)) {
      setIsDraggingOverCanvas(false);
      setDropTargetId(null);
    }
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDraggingOverCanvas(false);
    const targetContainerId = resolveContainerDropTarget(e.target);
    setDropTargetId(null);
    if (!canEdit) return;

    const payload = readWebStudioDragData(e.dataTransfer);
    clearWebStudioDragFallback();
    if (!payload) return;

    const pt = toCanvasCoords(e.clientX, e.clientY);
    const rawX = Math.max(0, Math.min(canvasWidth - 60, Math.round(pt.x - 40)));
    const rawY = Math.max(0, Math.round(pt.y - 24));
    const snapX = snapToGrid ? Math.round(rawX / 8) * 8 : rawX;
    const snapY = snapToGrid ? Math.round(rawY / 8) * 8 : rawY;

    if (payload.kind === 'element') {
      const parentNode = targetContainerId ? findNodeById(activePage.nodes, targetContainerId) : null;
      const inFlowParent = Boolean(
        parentNode && (parentNode.styles.layoutMode === 'flex' || parentNode.styles.layoutMode === 'grid' || parentNode.type === 'form' || parentNode.type === 'card')
      );
      const node = createElementNode(
        payload.elementType,
        { x: inFlowParent ? 0 : snapX, y: inFlowParent ? 0 : snapY },
        { inFlowParent }
      );
      insertNode(node, parentNode ? parentNode.id : null);
      return;
    }

    if (payload.kind === 'section') {
      const def = SECTION_LIBRARY.find((s) => s.id === payload.sectionId);
      if (def) {
        const node = def.build(snapY);
        insertNode(node, null);
      }
      return;
    }

    if (payload.kind === 'component') {
      const comp = snapshot.components.find((c) => c.id === payload.componentId);
      if (comp) {
        insertComponentInstance(comp, { x: snapX, y: snapY });
      }
      return;
    }

    if (payload.kind === 'asset') {
      const elType: ElementType =
        payload.assetKind === 'video'
          ? 'video'
          : payload.assetKind === 'svg'
            ? 'svg'
            : 'image';
      const parentNode = targetContainerId ? findNodeById(activePage.nodes, targetContainerId) : null;
      const inFlowParent = Boolean(
        parentNode && (parentNode.styles.layoutMode === 'flex' || parentNode.styles.layoutMode === 'grid' || parentNode.type === 'card')
      );
      const node = createElementNode(
        elType,
        { x: inFlowParent ? 0 : snapX, y: inFlowParent ? 0 : snapY },
        { inFlowParent, name: payload.name }
      );
      if (payload.assetKind === 'svg' && payload.src.startsWith('<svg')) {
        node.props.svgMarkup = payload.src;
      } else {
        node.props.src = payload.src;
        node.props.assetId = payload.assetId;
        node.props.alt = payload.name;
      }
      insertNode(node, parentNode ? parentNode.id : null);
    }
  };

  // Custom Google Fonts CSS link & @font-face style for live canvas rendering
  const fontFaceCss = useMemo(() => {
    const faceRules = snapshot.designSystem.customFonts
      .filter((f) => f.format !== 'google_css' && f.sourceUrl)
      .map(
        (f) =>
          `@font-face { font-family: '${f.family}'; src: url('${f.sourceUrl}'); font-display: swap; }`
      )
      .join('\n');
    return faceRules;
  }, [snapshot.designSystem.customFonts]);

  const googleFontLinks = useMemo(
    () =>
      snapshot.designSystem.customFonts
        .filter((f) => f.format === 'google_css' && f.sourceUrl)
        .map((f) => f.sourceUrl),
    [snapshot.designSystem.customFonts]
  );

  const singleSelectedNode = selectedNodes.length === 1 ? selectedNodes[0] : null;
  const anySelectedLocked = selectedNodes.some((n) => n.locked);

  const gridBgCss: CSSProperties = showGrid
    ? {
        backgroundImage:
          'linear-gradient(to right, rgba(67, 59, 255, 0.05) 1px, transparent 1px), linear-gradient(to bottom, rgba(67, 59, 255, 0.05) 1px, transparent 1px)',
        backgroundSize: '24px 24px',
      }
    : {};

  // Generate ruler ticks every 100px
  const horizontalTicks = useMemo(() => {
    const ticks: number[] = [];
    for (let x = 0; x <= canvasWidth; x += 100) ticks.push(x);
    return ticks;
  }, [canvasWidth]);

  const verticalTicks = useMemo(() => {
    const ticks: number[] = [];
    for (let y = 0; y <= canvasHeight; y += 200) ticks.push(y);
    return ticks;
  }, [canvasHeight]);

  return (
    <div className="relative flex-1 flex flex-col min-w-0 bg-[#eef0f6] select-none overflow-hidden">
      {googleFontLinks.map((href) => (
        <link key={href} rel="stylesheet" href={href} />
      ))}
      {fontFaceCss && <style>{fontFaceCss}</style>}

      {/* Canvas Sub-header Bar */}
      <div className="h-9 shrink-0 border-b border-cl-border bg-cl-surface/95 px-2.5 flex items-center justify-between gap-2 text-xs text-cl-text-secondary">
        <div className="flex items-center gap-2 min-w-0">
          <span className="font-semibold text-cl-text-primary whitespace-nowrap truncate">
            {bpConfig.label} · {canvasWidth}px
          </span>
          <span className="hidden 2xl:inline text-[11px] text-cl-text-secondary truncate">
            Double-click text to edit inline · Hold Space + drag to pan
          </span>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => setShowGrid(!showGrid)}
            title="Toggle Canvas Grid"
            className={`inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] font-medium cursor-pointer ${
              showGrid ? 'bg-cl-primary-10 text-cl-primary-deep' : 'hover:bg-slate-100'
            }`}
          >
            <Grid className="h-3.5 w-3.5" />
            Grid
          </button>
          <button
            type="button"
            onClick={() => setSnapToGrid(!snapToGrid)}
            title="Toggle Smart Snap"
            className={`inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] font-medium cursor-pointer ${
              snapToGrid ? 'bg-cl-primary-10 text-cl-primary-deep' : 'hover:bg-slate-100'
            }`}
          >
            <Magnet className="h-3.5 w-3.5" />
            Snap
          </button>
          <button
            type="button"
            onClick={() => setShowRulers(!showRulers)}
            title="Toggle Rulers"
            className={`inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] font-medium cursor-pointer ${
              showRulers ? 'bg-cl-primary-10 text-cl-primary-deep' : 'hover:bg-slate-100'
            }`}
          >
            <Ruler className="h-3.5 w-3.5" />
            Rulers
          </button>

          <span className="h-4 w-px bg-cl-border mx-1" />

          <button
            type="button"
            aria-label="Zoom out"
            onClick={() => setZoom((z) => Math.max(0.25, Number((z - 0.1).toFixed(2))))}
            className="p-1 rounded hover:bg-slate-100 cursor-pointer"
          >
            <ZoomOut className="h-3.5 w-3.5" />
          </button>
          <span className="w-11 text-center font-mono text-[11px] text-cl-text-primary">
            {Math.round(zoom * 100)}%
          </span>
          <button
            type="button"
            aria-label="Zoom in"
            onClick={() => setZoom((z) => Math.min(2, Number((z + 0.1).toFixed(2))))}
            className="p-1 rounded hover:bg-slate-100 cursor-pointer"
          >
            <ZoomIn className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            title="Reset View (Fit & Center)"
            onClick={() => {
              setZoom(breakpoint === 'desktop' ? 0.78 : breakpoint === 'laptop' ? 0.85 : 1);
              setPan({ x: 0, y: 0 });
            }}
            className="p-1 rounded hover:bg-slate-100 cursor-pointer"
          >
            <Maximize2 className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Scrollable Workspace Area */}
      <div
        ref={viewportRef}
        className={`relative flex-1 overflow-auto p-10 ${
          spacePressed ? 'cursor-grab active:cursor-grabbing' : ''
        }`}
        onWheel={(e) => {
          if (e.ctrlKey || e.metaKey) {
            e.preventDefault();
            const delta = e.deltaY < 0 ? 0.08 : -0.08;
            setZoom((z) => Math.max(0.25, Math.min(2, Number((z + delta).toFixed(2)))));
          }
        }}
        onPointerDown={(e) => {
          if (e.target === viewportRef.current) {
            if (spacePanRef.current || e.button === 1) {
              panDragRef.current = {
                startX: e.clientX,
                startY: e.clientY,
                initPanX: pan.x,
                initPanY: pan.y,
              };
            } else {
              clearSelection();
            }
          }
        }}
      >
        <div
          className="relative mx-auto"
          style={{
            width: `${canvasWidth * zoom}px`,
            minHeight: `${canvasHeight * zoom}px`,
            transform: `translate(${pan.x}px, ${pan.y}px)`,
          }}
        >
          {/* Optional Top & Left Pixel Rulers */}
          {showRulers && (
            <>
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -top-6 left-0 right-0 h-5 bg-white/90 border border-slate-200 rounded-t text-[9px] font-mono text-slate-500 overflow-hidden"
              >
                {horizontalTicks.map((x) => (
                  <span
                    key={x}
                    className="absolute top-0 bottom-0 border-l border-slate-300 pl-1"
                    style={{ left: `${x * zoom}px` }}
                  >
                    {x}
                  </span>
                ))}
              </div>
              <div
                aria-hidden="true"
                className="pointer-events-none absolute top-0 -left-7 bottom-0 w-6 bg-white/90 border border-slate-200 rounded-l text-[9px] font-mono text-slate-500 overflow-hidden"
              >
                {verticalTicks.map((y) => (
                  <span
                    key={y}
                    className="absolute left-0 right-0 border-t border-slate-300 px-0.5 leading-none pt-0.5"
                    style={{ top: `${y * zoom}px` }}
                  >
                    {y}
                  </span>
                ))}
              </div>
            </>
          )}

          {/* Scaled Live Interactive Artboard */}
          <div
            ref={artboardRef}
            data-ws-artboard="true"
            onPointerDown={handleArtboardPointerDown}
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            onDrop={handleDrop}
            style={{
              width: `${canvasWidth}px`,
              minHeight: `${canvasHeight}px`,
              transform: `scale(${zoom})`,
              transformOrigin: 'top left',
              backgroundColor: activePage.backgroundColor || '#ffffff',
              ...gridBgCss,
            }}
            className={`relative rounded-b-md shadow-[0_12px_40px_rgba(5,3,21,0.12)] border transition-shadow ${
              isDraggingOverCanvas ? 'ring-2 ring-[#433bff]' : 'border-slate-300/80'
            }`}
          >
            {activePage.nodes.length === 0 && (
              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center p-10">
                <div className="rounded-2xl border-2 border-dashed border-slate-300 bg-white/80 px-10 py-12 max-w-md">
                  <p className="text-base font-semibold text-cl-text-primary">
                    Drop elements or sections onto your canvas
                  </p>
                  <p className="text-sm text-cl-text-secondary mt-1.5">
                    Drag headings, images, forms, or ready-made hero sections from the left panel — or load a full starter template in one click.
                  </p>
                </div>
              </div>
            )}

            {activePage.nodes.map((node) => (
              <ElementRenderer
                key={node.id}
                node={node}
                breakpoint={breakpoint}
                isRootChild
                selectedIds={selectedIds}
                hoveredId={hoveredId}
                dropTargetId={dropTargetId}
                editingTextId={editingTextId}
                onPointerDownNode={handlePointerDownNode}
                onDoubleClickNode={handleDoubleClickNode}
                onHoverNode={setHoveredId}
                onCommitInlineText={handleCommitInlineText}
                onCancelInlineText={() => setEditingTextId(null)}
              />
            ))}

            {/* Smart Alignment Guides */}
            {guides.map((g, i) =>
              g.axis === 'x' ? (
                <div
                  key={`gx-${i}`}
                  className="pointer-events-none absolute top-0 bottom-0 w-px bg-pink-500 z-50"
                  style={{ left: `${g.pos}px` }}
                />
              ) : (
                <div
                  key={`gy-${i}`}
                  className="pointer-events-none absolute left-0 right-0 h-px bg-pink-500 z-50"
                  style={{ top: `${g.pos}px` }}
                />
              )
            )}

            {/* Marquee Selection Rect */}
            {marquee && (
              <div
                className="pointer-events-none absolute border border-[#433bff] bg-[#433bff]/10 z-50"
                style={{
                  left: `${Math.min(marquee.startX, marquee.curX)}px`,
                  top: `${Math.min(marquee.startY, marquee.curY)}px`,
                  width: `${Math.abs(marquee.curX - marquee.startX)}px`,
                  height: `${Math.abs(marquee.curY - marquee.startY)}px`,
                }}
              />
            )}

            {/* Transform Box, Resize Handles, Rotation & Contextual Quick Actions */}
            {boxRect && selectedNodes.length > 0 && (
              <TransformControls
                selectedNodes={selectedNodes}
                boxRect={boxRect}
                breakpoint={breakpoint}
                zoom={zoom}
                onStartResize={handleStartResize}
                onStartRotate={handleStartRotate}
                onDuplicate={duplicateSelected}
                onDelete={deleteSelected}
                onToggleLock={() => {
                  const nextLocked = !anySelectedLocked;
                  for (const n of selectedNodes) {
                    updateNode(n.id, (prev) => ({ ...prev, locked: nextLocked }));
                  }
                }}
                onBringForward={() => singleSelectedNode && reorderSelectedLayer('up')}
                onSendBackward={() => singleSelectedNode && reorderSelectedLayer('down')}
                onGroup={groupSelected}
                onUngroup={ungroupSelected}
                onAlignCenterH={() => alignSelected('center')}
                onAlignCenterV={() => alignSelected('middle')}
              />
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
