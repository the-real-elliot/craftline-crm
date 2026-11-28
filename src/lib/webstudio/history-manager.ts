import type { WebStudioNode, WebStudioPage, WebStudioComponent, WebStudioDesignSystem, WebStudioGlobalSettings } from '../types/webstudio.ts';

export interface WebStudioSnapshot {
  activePageId: string;
  pages: WebStudioPage[];
  components: WebStudioComponent[];
  designSystem: WebStudioDesignSystem;
  globalSettings: WebStudioGlobalSettings;
}

export interface HistoryState {
  past: WebStudioSnapshot[];
  present: WebStudioSnapshot;
  future: WebStudioSnapshot[];
}

const MAX_HISTORY_ENTRIES = 60;

export function cloneSnapshot(snapshot: WebStudioSnapshot): WebStudioSnapshot {
  return structuredClone(snapshot);
}

export function createHistoryState(initial: WebStudioSnapshot): HistoryState {
  return {
    past: [],
    present: cloneSnapshot(initial),
    future: [],
  };
}

export function pushHistorySnapshot(
  state: HistoryState,
  nextPresent: WebStudioSnapshot
): HistoryState {
  const nextPast = [...state.past, cloneSnapshot(state.present)];
  if (nextPast.length > MAX_HISTORY_ENTRIES) {
    nextPast.splice(0, nextPast.length - MAX_HISTORY_ENTRIES);
  }
  return {
    past: nextPast,
    present: cloneSnapshot(nextPresent),
    future: [],
  };
}

export function undoHistory(state: HistoryState): HistoryState {
  if (state.past.length === 0) return state;
  const previous = state.past[state.past.length - 1];
  return {
    past: state.past.slice(0, -1),
    present: cloneSnapshot(previous),
    future: [cloneSnapshot(state.present), ...state.future].slice(0, MAX_HISTORY_ENTRIES),
  };
}

export function redoHistory(state: HistoryState): HistoryState {
  if (state.future.length === 0) return state;
  const [next, ...rest] = state.future;
  return {
    past: [...state.past, cloneSnapshot(state.present)].slice(-MAX_HISTORY_ENTRIES),
    present: cloneSnapshot(next),
    future: rest,
  };
}

export function makeNodeId(prefix: string = 'el'): string {
  const rand =
    typeof globalThis.crypto !== 'undefined' && typeof globalThis.crypto.randomUUID === 'function'
      ? globalThis.crypto.randomUUID().slice(0, 8)
      : Math.random().toString(36).slice(2, 10);
  return `${prefix}_${rand}`;
}

/**
 * Deep-clones a WebStudio node subtree with fresh IDs and optional freeform coordinate offset.
 */
export function cloneNodeWithFreshIds(
  node: WebStudioNode,
  offsetPx: { x?: number; y?: number } = {}
): WebStudioNode {
  const copy = structuredClone(node);
  const assignIds = (n: WebStudioNode, isRoot: boolean): WebStudioNode => ({
    ...n,
    id: makeNodeId(n.type),
    name: isRoot && (offsetPx.x || offsetPx.y) ? `${n.name} Copy` : n.name,
    styles: isRoot
      ? {
          ...n.styles,
          ...(typeof n.styles.x === 'number' && offsetPx.x
            ? { x: n.styles.x + offsetPx.x }
            : {}),
          ...(typeof n.styles.y === 'number' && offsetPx.y
            ? { y: n.styles.y + offsetPx.y }
            : {}),
        }
      : n.styles,
    children: n.children.map((child) => assignIds(child, false)),
  });
  return assignIds(copy, true);
}
