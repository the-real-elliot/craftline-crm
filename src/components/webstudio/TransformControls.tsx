'use client';

import {
  AlignCenterHorizontal,
  AlignCenterVertical,
  ArrowDownToLine,
  ArrowUpToLine,
  Copy,
  Group,
  Lock,
  RotateCw,
  Trash2,
  Ungroup,
  Unlock,
} from 'lucide-react';
import type { BreakpointId, WebStudioNode } from '@/lib/types/webstudio';
import { resolveNodeStyles } from '@/lib/types/webstudio';

export type ResizeHandleDirection = 'nw' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w';

export interface SelectionBoxRect {
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: number;
}

interface TransformControlsProps {
  selectedNodes: WebStudioNode[];
  boxRect: SelectionBoxRect;
  breakpoint: BreakpointId;
  zoom: number;
  onStartResize: (e: React.PointerEvent<HTMLButtonElement>, dir: ResizeHandleDirection) => void;
  onStartRotate: (e: React.PointerEvent<HTMLButtonElement>) => void;
  onDuplicate: () => void;
  onDelete: () => void;
  onToggleLock: () => void;
  onBringForward: () => void;
  onSendBackward: () => void;
  onGroup: () => void;
  onUngroup: () => void;
  onAlignCenterH: () => void;
  onAlignCenterV: () => void;
}

const HANDLES: { dir: ResizeHandleDirection; className: string; cursor: string }[] = [
  { dir: 'nw', className: '-top-1.5 -left-1.5', cursor: 'nwse-resize' },
  { dir: 'n', className: '-top-1.5 left-1/2 -translate-x-1/2', cursor: 'ns-resize' },
  { dir: 'ne', className: '-top-1.5 -right-1.5', cursor: 'nesw-resize' },
  { dir: 'e', className: 'top-1/2 -right-1.5 -translate-y-1/2', cursor: 'ew-resize' },
  { dir: 'se', className: '-bottom-1.5 -right-1.5', cursor: 'nwse-resize' },
  { dir: 's', className: '-bottom-1.5 left-1/2 -translate-x-1/2', cursor: 'ns-resize' },
  { dir: 'sw', className: '-bottom-1.5 -left-1.5', cursor: 'nesw-resize' },
  { dir: 'w', className: 'top-1/2 -left-1.5 -translate-y-1/2', cursor: 'ew-resize' },
];

export function TransformControls({
  selectedNodes,
  boxRect,
  breakpoint,
  zoom,
  onStartResize,
  onStartRotate,
  onDuplicate,
  onDelete,
  onToggleLock,
  onBringForward,
  onSendBackward,
  onGroup,
  onUngroup,
  onAlignCenterH,
  onAlignCenterV,
}: TransformControlsProps) {
  if (selectedNodes.length === 0 || boxRect.width <= 0 || boxRect.height <= 0) {
    return null;
  }

  const singleNode = selectedNodes.length === 1 ? selectedNodes[0] : null;
  const anyLocked = selectedNodes.some((n) => n.locked);
  const resolvedStyles = singleNode ? resolveNodeStyles(singleNode, breakpoint) : null;
  const invScale = Math.min(1.35, Math.max(0.75, 1 / zoom));

  return (
    <div
      className="pointer-events-none absolute z-40"
      style={{
        left: `${boxRect.x}px`,
        top: `${boxRect.y}px`,
        width: `${boxRect.width}px`,
        height: `${boxRect.height}px`,
        transform: boxRect.rotation !== 0 ? `rotate(${boxRect.rotation}deg)` : undefined,
        transformOrigin: 'center center',
      }}
    >
      {/* Crisp selection border */}
      <div className="absolute inset-0 border-[1.5px] border-[#433bff] rounded-[2px] shadow-[0_0_0_1px_rgba(255,255,255,0.65)]" />

      {/* Contextual Quick Toolbar above selection */}
      <div
        className="pointer-events-auto absolute left-0 flex items-center gap-0.5 rounded-lg border border-cl-border bg-[#050315] text-white px-1.5 py-1 shadow-lg whitespace-nowrap"
        style={{
          bottom: `calc(100% + ${Math.round(10 * invScale)}px)`,
          transform: `scale(${invScale})`,
          transformOrigin: 'bottom left',
        }}
        onPointerDown={(e) => e.stopPropagation()}
      >
        <span className="px-1.5 text-[10px] font-medium text-indigo-200 max-w-[120px] truncate">
          {singleNode ? singleNode.name : `${selectedNodes.length} selected`}
        </span>
        <span className="h-3.5 w-px bg-white/15 mx-0.5" />

        {singleNode && (
          <>
            <button
              type="button"
              onClick={onBringForward}
              title="Bring Forward"
              className="p-1 rounded hover:bg-white/15 cursor-pointer"
            >
              <ArrowUpToLine className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={onSendBackward}
              title="Send Backward"
              className="p-1 rounded hover:bg-white/15 cursor-pointer"
            >
              <ArrowDownToLine className="h-3.5 w-3.5" />
            </button>
          </>
        )}

        <button
          type="button"
          onClick={onAlignCenterH}
          title="Center Horizontally"
          className="p-1 rounded hover:bg-white/15 cursor-pointer"
        >
          <AlignCenterHorizontal className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={onAlignCenterV}
          title="Align Middle"
          className="p-1 rounded hover:bg-white/15 cursor-pointer"
        >
          <AlignCenterVertical className="h-3.5 w-3.5" />
        </button>

        {selectedNodes.length >= 2 && (
          <button
            type="button"
            onClick={onGroup}
            title="Group Selection (Ctrl+G)"
            className="p-1 rounded hover:bg-white/15 cursor-pointer"
          >
            <Group className="h-3.5 w-3.5" />
          </button>
        )}
        {singleNode?.type === 'group' && (
          <button
            type="button"
            onClick={onUngroup}
            title="Ungroup (Ctrl+Shift+G)"
            className="p-1 rounded hover:bg-white/15 cursor-pointer"
          >
            <Ungroup className="h-3.5 w-3.5" />
          </button>
        )}

        <button
          type="button"
          onClick={onToggleLock}
          title={anyLocked ? 'Unlock' : 'Lock'}
          className="p-1 rounded hover:bg-white/15 cursor-pointer"
        >
          {anyLocked ? <Lock className="h-3.5 w-3.5 text-amber-300" /> : <Unlock className="h-3.5 w-3.5" />}
        </button>
        <button
          type="button"
          onClick={onDuplicate}
          title="Duplicate (Ctrl+D)"
          className="p-1 rounded hover:bg-white/15 cursor-pointer"
        >
          <Copy className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={onDelete}
          title="Delete"
          className="p-1 rounded hover:bg-red-500/80 cursor-pointer text-red-300 hover:text-white"
        >
          <Trash2 className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Size / Rotation Pill at bottom */}
      <div
        className="pointer-events-none absolute left-1/2 -translate-x-1/2 rounded bg-[#433bff] px-1.5 py-0.5 text-[10px] font-mono text-white shadow whitespace-nowrap"
        style={{
          top: `calc(100% + ${Math.round(8 * invScale)}px)`,
          transform: `translateX(-50%) scale(${invScale})`,
          transformOrigin: 'top center',
        }}
      >
        {Math.round(boxRect.width)} × {Math.round(boxRect.height)}
        {resolvedStyles?.rotation ? ` · ${Math.round(resolvedStyles.rotation)}°` : ''}
      </div>

      {/* Single-node 8-handle Resize + Top Rotation handle */}
      {singleNode && !singleNode.locked && (
        <>
          <div className="pointer-events-none absolute -top-7 left-1/2 -translate-x-1/2 h-5 w-px bg-[#433bff]" />
          <button
            type="button"
            aria-label="Rotate element"
            title="Drag to rotate (Hold Shift for 15° snap)"
            onPointerDown={onStartRotate}
            className="pointer-events-auto absolute -top-10 left-1/2 -translate-x-1/2 h-5 w-5 rounded-full border border-[#433bff] bg-white text-[#433bff] flex items-center justify-center shadow cursor-grab active:cursor-grabbing hover:bg-[#433bff] hover:text-white"
          >
            <RotateCw className="h-3 w-3" />
          </button>

          {HANDLES.map((h) => (
            <button
              key={h.dir}
              type="button"
              aria-label={`Resize ${h.dir}`}
              onPointerDown={(e) => onStartResize(e, h.dir)}
              style={{ cursor: h.cursor }}
              className={`pointer-events-auto absolute h-3 w-3 rounded-[3px] border-[1.5px] border-[#433bff] bg-white shadow-sm hover:scale-125 transition-transform ${h.className}`}
            />
          ))}
        </>
      )}
    </div>
  );
}
