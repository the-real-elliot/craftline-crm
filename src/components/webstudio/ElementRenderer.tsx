'use client';

import { useEffect, useState, type CSSProperties, type MouseEvent } from 'react';
import { Globe, Play, Share2, Lock, Box } from 'lucide-react';
import {
  resolveNodeStyles,
  type BreakpointId,
  type NodeStyleMap,
  type WebStudioNode,
} from '@/lib/types/webstudio';
import { resolveAssetUrl } from '@/lib/webstudio/blob-store';
import { WEBSTUDIO_ICONS } from '@/lib/webstudio/catalog-elements';

function sanitizeMarkup(raw: string): string {
  return raw
    .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, '')
    .replace(/\son[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/javascript:/gi, '#');
}

function useResolvedSrc(src?: string): string {
  const [resolved, setResolved] = useState<{ key: string; url: string } | null>(null);
  const needsIdb = Boolean(src && src.startsWith('idb://'));

  useEffect(() => {
    if (!src || !src.startsWith('idb://')) return;
    let active = true;
    let createdObjectUrl = '';
    resolveAssetUrl(src).then((url) => {
      if (!active) {
        if (url.startsWith('blob:')) URL.revokeObjectURL(url);
        return;
      }
      if (url.startsWith('blob:')) createdObjectUrl = url;
      setResolved({ key: src, url });
    });
    return () => {
      active = false;
      if (createdObjectUrl) URL.revokeObjectURL(createdObjectUrl);
    };
  }, [src]);

  if (!src) return '';
  if (!needsIdb) return src;
  return resolved?.key === src ? resolved.url : '';
}

function buildContainerCss(styles: NodeStyleMap, isRootChild: boolean): CSSProperties {
  const posMode = styles.positionMode ?? (isRootChild ? 'absolute' : 'relative');
  const filters: string[] = [];
  if (typeof styles.blur === 'number' && styles.blur > 0) filters.push(`blur(${styles.blur}px)`);
  if (typeof styles.brightness === 'number' && styles.brightness !== 100) {
    filters.push(`brightness(${styles.brightness}%)`);
  }
  if (typeof styles.contrast === 'number' && styles.contrast !== 100) {
    filters.push(`contrast(${styles.contrast}%)`);
  }
  if (typeof styles.saturate === 'number' && styles.saturate !== 100) {
    filters.push(`saturate(${styles.saturate}%)`);
  }

  let displayVal: CSSProperties['display'] = styles.display;
  if (!displayVal) {
    if (styles.layoutMode === 'flex') displayVal = 'flex';
    else if (styles.layoutMode === 'grid') displayVal = 'grid';
  }

  return {
    position: posMode,
    left: posMode === 'absolute' ? `${styles.x ?? 0}px` : undefined,
    top: posMode === 'absolute' ? `${styles.y ?? 0}px` : undefined,
    width: styles.width,
    height: styles.height,
    minWidth: styles.minWidth,
    maxWidth: styles.maxWidth,
    minHeight: styles.minHeight,
    maxHeight: styles.maxHeight,
    transform: typeof styles.rotation === 'number' && styles.rotation !== 0 ? `rotate(${styles.rotation}deg)` : undefined,
    zIndex: styles.zIndex,
    display: styles.hidden ? 'none' : displayVal,
    flexDirection: styles.flexDirection,
    flexWrap: styles.flexWrap,
    justifyContent: styles.justifyContent,
    alignItems: styles.alignItems,
    gridTemplateColumns:
      typeof styles.gridColumns === 'number'
        ? `repeat(${Math.max(1, styles.gridColumns)}, minmax(0, 1fr))`
        : undefined,
    gap: typeof styles.gap === 'number' ? `${styles.gap}px` : undefined,
    paddingTop: typeof styles.paddingTop === 'number' ? `${styles.paddingTop}px` : undefined,
    paddingRight: typeof styles.paddingRight === 'number' ? `${styles.paddingRight}px` : undefined,
    paddingBottom: typeof styles.paddingBottom === 'number' ? `${styles.paddingBottom}px` : undefined,
    paddingLeft: typeof styles.paddingLeft === 'number' ? `${styles.paddingLeft}px` : undefined,
    marginTop: typeof styles.marginTop === 'number' ? `${styles.marginTop}px` : undefined,
    marginRight: typeof styles.marginRight === 'number' ? `${styles.marginRight}px` : undefined,
    marginBottom: typeof styles.marginBottom === 'number' ? `${styles.marginBottom}px` : undefined,
    marginLeft: typeof styles.marginLeft === 'number' ? `${styles.marginLeft}px` : undefined,
    fontFamily: styles.fontFamily,
    fontSize: typeof styles.fontSize === 'number' ? `${styles.fontSize}px` : undefined,
    fontWeight: styles.fontWeight as CSSProperties['fontWeight'],
    lineHeight: styles.lineHeight,
    letterSpacing: typeof styles.letterSpacing === 'number' ? `${styles.letterSpacing}em` : undefined,
    textAlign: styles.textAlign,
    color: styles.color,
    textDecoration: styles.textDecoration,
    textTransform: styles.textTransform,
    textShadow: styles.textShadow,
    backgroundColor: styles.backgroundColor,
    backgroundImage: styles.backgroundGradient,
    opacity: styles.opacity,
    borderWidth: typeof styles.borderWidth === 'number' ? `${styles.borderWidth}px` : undefined,
    borderStyle: styles.borderStyle,
    borderColor: styles.borderColor,
    borderRadius: typeof styles.borderRadius === 'number' ? `${styles.borderRadius}px` : undefined,
    boxShadow: styles.boxShadow,
    filter: filters.length > 0 ? filters.join(' ') : undefined,
    overflow: styles.overflow,
    boxSizing: 'border-box',
  };
}

export interface ElementRendererProps {
  node: WebStudioNode;
  breakpoint: BreakpointId;
  isRootChild?: boolean;
  selectedIds: string[];
  hoveredId: string | null;
  dropTargetId: string | null;
  editingTextId: string | null;
  onPointerDownNode: (e: React.PointerEvent<HTMLElement>, node: WebStudioNode) => void;
  onDoubleClickNode: (e: MouseEvent<HTMLElement>, node: WebStudioNode) => void;
  onHoverNode: (nodeId: string | null) => void;
  onCommitInlineText: (nodeId: string, nextText: string) => void;
  onCancelInlineText: () => void;
}

const CONTAINER_TYPES = new Set(['container', 'flex', 'grid', 'card', 'form', 'group']);
const INLINE_TEXT_TYPES = new Set(['heading', 'paragraph', 'richtext', 'button', 'link']);

export function ElementRenderer({
  node,
  breakpoint,
  isRootChild = false,
  selectedIds,
  hoveredId,
  dropTargetId,
  editingTextId,
  onPointerDownNode,
  onDoubleClickNode,
  onHoverNode,
  onCommitInlineText,
  onCancelInlineText,
}: ElementRendererProps) {
  const styles = resolveNodeStyles(node, breakpoint);
  const resolvedMedia = useResolvedSrc(node.props.src);
  const [draftText, setDraftText] = useState(node.props.text ?? '');

  if (!node.visible) return null;

  const isSelected = selectedIds.includes(node.id);
  const isHovered = hoveredId === node.id && !isSelected;
  const isDropTarget = dropTargetId === node.id;
  const isEditing = editingTextId === node.id;
  const isContainer = CONTAINER_TYPES.has(node.type);

  const inlineCss = buildContainerCss(styles, isRootChild);
  if (styles.hidden) {
    inlineCss.display = inlineCss.display === 'none' ? undefined : inlineCss.display;
    inlineCss.opacity = 0.28;
    inlineCss.outline = '1px dashed #f59e0b';
  }

  const stateOutline = isDropTarget
    ? '2px dashed #433bff'
    : isSelected
      ? '1.5px solid #433bff'
      : isHovered
        ? '1px solid rgba(67, 59, 255, 0.55)'
        : undefined;

  const wrapperCss: CSSProperties = {
    ...inlineCss,
    outline: stateOutline ?? undefined,
    outlineOffset: isSelected || isDropTarget ? '0px' : undefined,
    cursor: isEditing ? 'text' : node.locked ? 'not-allowed' : 'move',
    userSelect: isEditing ? 'text' : 'none',
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLElement>) => {
    if (isEditing) {
      e.stopPropagation();
      return;
    }
    e.stopPropagation();
    onPointerDownNode(e, node);
  };

  const handleDoubleClick = (e: MouseEvent<HTMLElement>) => {
    e.stopPropagation();
    if (INLINE_TEXT_TYPES.has(node.type)) {
      setDraftText(node.props.text ?? '');
    }
    onDoubleClickNode(e, node);
  };

  const renderInlineEditor = (singleLine = false) => (
    <textarea
      autoFocus
      rows={singleLine ? 1 : Math.max(2, Math.min(8, draftText.split('\n').length))}
      value={draftText}
      onChange={(e) => setDraftText(e.target.value)}
      onPointerDown={(e) => e.stopPropagation()}
      onMouseDown={(e) => e.stopPropagation()}
      onClick={(e) => e.stopPropagation()}
      onBlur={() => onCommitInlineText(node.id, draftText)}
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.key === 'Escape') {
          e.preventDefault();
          onCancelInlineText();
        } else if ((singleLine && e.key === 'Enter') || ((e.metaKey || e.ctrlKey) && e.key === 'Enter')) {
          e.preventDefault();
          onCommitInlineText(node.id, draftText);
        }
      }}
      style={{
        width: '100%',
        height: singleLine ? '100%' : 'auto',
        minHeight: singleLine ? '1em' : '2.2em',
        font: 'inherit',
        color: 'inherit',
        letterSpacing: 'inherit',
        textAlign: 'inherit',
        lineHeight: 'inherit',
        background: 'rgba(255,255,255,0.12)',
        border: '1px dashed #433bff',
        borderRadius: '4px',
        padding: '2px 4px',
        resize: 'none',
        outline: 'none',
      }}
    />
  );

  const renderChildNodes = () =>
    node.children.map((child) => (
      <ElementRenderer
        key={child.id}
        node={child}
        breakpoint={breakpoint}
        isRootChild={false}
        selectedIds={selectedIds}
        hoveredId={hoveredId}
        dropTargetId={dropTargetId}
        editingTextId={editingTextId}
        onPointerDownNode={onPointerDownNode}
        onDoubleClickNode={onDoubleClickNode}
        onHoverNode={onHoverNode}
        onCommitInlineText={onCommitInlineText}
        onCancelInlineText={onCancelInlineText}
      />
    ));

  const commonAttrs = {
    'data-ws-node-id': node.id,
    'data-ws-node-type': node.type,
    'data-ws-container': isContainer ? 'true' : undefined,
    onPointerDown: handlePointerDown,
    onDoubleClick: handleDoubleClick,
    onMouseEnter: (e: MouseEvent<HTMLElement>) => {
      e.stopPropagation();
      onHoverNode(node.id);
    },
    onMouseLeave: (e: MouseEvent<HTMLElement>) => {
      e.stopPropagation();
      onHoverNode(null);
    },
    style: wrapperCss,
  };

  const lockBadge = node.locked && isSelected && (
    <span
      className="pointer-events-none absolute -top-2.5 right-1 z-20 inline-flex items-center gap-0.5 rounded bg-amber-500 px-1 py-0.5 text-[9px] font-semibold text-white shadow"
      aria-label="Locked"
    >
      <Lock className="h-2.5 w-2.5" /> Locked
    </span>
  );

  switch (node.type) {
    case 'heading': {
      const Tag = node.props.headingLevel ?? 'h2';
      return (
        <Tag {...commonAttrs} className="break-words m-0">
          {lockBadge}
          {isEditing ? renderInlineEditor(false) : node.props.text || 'Heading'}
        </Tag>
      );
    }

    case 'paragraph':
      return (
        <p {...commonAttrs} className="break-words whitespace-pre-wrap m-0">
          {lockBadge}
          {isEditing ? renderInlineEditor(false) : node.props.text || 'Paragraph text'}
        </p>
      );

    case 'richtext':
      return (
        <div {...commonAttrs} className="break-words">
          {lockBadge}
          {isEditing ? (
            renderInlineEditor(false)
          ) : node.props.html && !node.props.text ? (
            <div dangerouslySetInnerHTML={{ __html: sanitizeMarkup(node.props.html) }} />
          ) : node.props.html && node.props.text === 'Build faster with reusable design tokens, responsive breakpoints, and instant multi-page exports.' ? (
            <div dangerouslySetInnerHTML={{ __html: sanitizeMarkup(node.props.html) }} />
          ) : (
            <span>{node.props.text || 'Rich text block'}</span>
          )}
        </div>
      );

    case 'button':
      return (
        <div
          {...commonAttrs}
          role="button"
          className="inline-flex items-center justify-center select-none font-medium"
        >
          {lockBadge}
          {isEditing ? renderInlineEditor(true) : node.props.text || 'Button'}
        </div>
      );

    case 'link':
      return (
        <span {...commonAttrs} className="inline-flex items-center underline-offset-4">
          {lockBadge}
          {isEditing ? renderInlineEditor(true) : node.props.text || 'Learn more ->'}
        </span>
      );

    case 'image': {
      const scale = styles.imageScale && styles.imageScale !== 1 ? `scale(${styles.imageScale})` : undefined;
      return (
        <div {...commonAttrs} className="overflow-hidden relative">
          {lockBadge}
          {resolvedMedia ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={resolvedMedia}
              alt={node.props.alt ?? ''}
              draggable={false}
              style={{
                width: '100%',
                height: '100%',
                display: 'block',
                objectFit: styles.objectFit ?? 'cover',
                objectPosition: styles.objectPosition ?? 'center',
                transform: scale,
                pointerEvents: 'none',
              }}
            />
          ) : (
            <div className="w-full h-full flex items-center justify-center bg-slate-100 text-slate-400 text-xs">
              No Image
            </div>
          )}
        </div>
      );
    }

    case 'video': {
      const rawUrl = resolvedMedia || node.props.src || '';
      const ytMatch = rawUrl.match(/(?:youtube\.com\/watch\?v=|youtu\.be\/)([A-Za-z0-9_-]{6,})/);
      return (
        <div {...commonAttrs} className="overflow-hidden relative flex items-center justify-center">
          {lockBadge}
          {ytMatch ? (
            <iframe
              src={`https://www.youtube.com/embed/${ytMatch[1]}`}
              title={node.name}
              className="w-full h-full border-0 pointer-events-none"
            />
          ) : rawUrl ? (
            <video
              src={rawUrl}
              poster={node.props.videoPoster}
              controls={node.props.controls ?? true}
              muted
              className="w-full h-full object-cover pointer-events-none"
            />
          ) : (
            <div className="flex flex-col items-center gap-2 text-slate-300 pointer-events-none">
              <div className="h-10 w-10 rounded-full bg-white/15 flex items-center justify-center">
                <Play className="h-5 w-5" />
              </div>
              <span className="text-xs">Video Player — Paste MP4/YouTube URL or drop Video Asset</span>
            </div>
          )}
        </div>
      );
    }

    case 'icon': {
      const iconDef = WEBSTUDIO_ICONS[node.props.iconName ?? 'sparkles'] ?? WEBSTUDIO_ICONS.sparkles;
      return (
        <div {...commonAttrs} className="inline-flex items-center justify-center">
          {lockBadge}
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth={2}
            strokeLinecap="round"
            strokeLinejoin="round"
            className="w-full h-full pointer-events-none"
          >
            {iconDef.paths.map((d, idx) => (
              <path key={idx} d={d} />
            ))}
          </svg>
        </div>
      );
    }

    case 'svg':
      return (
        <div {...commonAttrs} className="flex items-center justify-center overflow-hidden">
          {lockBadge}
          {node.props.svgMarkup ? (
            <div
              className="w-full h-full flex items-center justify-center pointer-events-none [&>svg]:w-full [&>svg]:h-full"
              dangerouslySetInnerHTML={{ __html: sanitizeMarkup(node.props.svgMarkup) }}
            />
          ) : (
            <Box className="w-8 h-8 text-slate-400" />
          )}
        </div>
      );

    case 'rectangle':
    case 'circle':
    case 'line':
    case 'divider':
      return <div {...commonAttrs}>{lockBadge}</div>;

    case 'navigation':
    case 'header': {
      const items = node.props.navItems ?? [];
      return (
        <header {...commonAttrs}>
          {lockBadge}
          <div className="flex items-center justify-between w-full gap-4 flex-wrap pointer-events-none">
            <span className="font-bold text-base tracking-tight">{node.props.brandTitle || 'Brand'}</span>
            <nav className="flex items-center gap-5 flex-wrap text-sm opacity-90">
              {items.map((item) => (
                <span key={item.id}>{item.label}</span>
              ))}
            </nav>
            {node.props.text && (
              <span className="px-3.5 py-1.5 rounded-lg bg-[#433bff] text-white text-xs font-semibold">
                {node.props.text}
              </span>
            )}
          </div>
          {node.children.length > 0 && renderChildNodes()}
        </header>
      );
    }

    case 'footer': {
      const items = node.props.navItems ?? [];
      return (
        <footer {...commonAttrs}>
          {lockBadge}
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 w-full pointer-events-none">
            <div>
              <div className="font-bold text-sm">{node.props.brandTitle || 'Craftline Studio'}</div>
              <p className="text-xs opacity-75 mt-1">{node.props.text || '© All rights reserved.'}</p>
            </div>
            <div className="flex items-center gap-4 text-xs opacity-85 flex-wrap">
              {items.map((item) => (
                <span key={item.id}>{item.label}</span>
              ))}
            </div>
          </div>
          {node.children.length > 0 && renderChildNodes()}
        </footer>
      );
    }

    case 'input':
      return (
        <div {...commonAttrs} className="flex flex-col gap-1.5">
          {lockBadge}
          {node.props.label && <span className="text-xs font-medium text-slate-700 pointer-events-none">{node.props.label}</span>}
          <div className="w-full h-10 rounded-lg border border-slate-300 bg-white px-3 flex items-center text-sm text-slate-400 pointer-events-none">
            {node.props.placeholder || 'Enter text...'}
          </div>
        </div>
      );

    case 'textarea':
      return (
        <div {...commonAttrs} className="flex flex-col gap-1.5">
          {lockBadge}
          {node.props.label && <span className="text-xs font-medium text-slate-700 pointer-events-none">{node.props.label}</span>}
          <div className="w-full flex-1 min-h-[82px] rounded-lg border border-slate-300 bg-white p-3 text-sm text-slate-400 pointer-events-none">
            {node.props.placeholder || 'Write your message...'}
          </div>
        </div>
      );

    case 'checkbox':
      return (
        <div {...commonAttrs} className="inline-flex items-center gap-2">
          {lockBadge}
          <span
            className={`w-4 h-4 rounded border flex items-center justify-center text-[10px] pointer-events-none ${
              node.props.checked ? 'bg-[#433bff] border-[#433bff] text-white' : 'border-slate-400 bg-white'
            }`}
          >
            {node.props.checked ? '✓' : ''}
          </span>
          <span className="text-sm pointer-events-none">{node.props.label || 'Accept terms'}</span>
        </div>
      );

    case 'dropdown':
      return (
        <div {...commonAttrs} className="flex flex-col gap-1.5">
          {lockBadge}
          {node.props.label && <span className="text-xs font-medium text-slate-700 pointer-events-none">{node.props.label}</span>}
          <div className="w-full h-10 rounded-lg border border-slate-300 bg-white px-3 flex items-center justify-between text-sm text-slate-600 pointer-events-none">
            <span>{node.props.options?.[0] ?? 'Choose an option'}</span>
            <span className="text-xs text-slate-400">▼</span>
          </div>
        </div>
      );

    case 'gallery': {
      const imgs = node.props.galleryItems ?? [];
      return (
        <div {...commonAttrs}>
          {lockBadge}
          {imgs.map((img) => (
            <div key={img.id} className="overflow-hidden rounded-lg bg-slate-100 h-44 pointer-events-none">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={img.src} alt={img.alt} className="w-full h-full object-cover" />
            </div>
          ))}
        </div>
      );
    }

    case 'social': {
      const links = node.props.socialLinks ?? [];
      return (
        <div {...commonAttrs} className="flex items-center gap-2.5">
          {lockBadge}
          {links.map((s) => (
            <span
              key={s.id}
              className="h-8 w-8 rounded-full border border-slate-300 bg-white flex items-center justify-center text-slate-700 text-xs font-semibold uppercase pointer-events-none"
            >
              {s.network === 'globe' ? <Globe className="h-3.5 w-3.5" /> : s.network.slice(0, 2)}
            </span>
          ))}
          {links.length === 0 && <Share2 className="h-4 w-4 text-slate-400" />}
        </div>
      );
    }

    case 'embed':
      return (
        <div {...commonAttrs} className="overflow-hidden">
          {lockBadge}
          {node.props.embedHtml ? (
            <div
              className="w-full h-full pointer-events-none"
              dangerouslySetInnerHTML={{ __html: sanitizeMarkup(node.props.embedHtml) }}
            />
          ) : (
            <div className="h-full flex items-center justify-center text-xs text-slate-500">HTML / Embed Widget</div>
          )}
        </div>
      );

    case 'container':
    case 'flex':
    case 'grid':
    case 'card':
    case 'form':
    case 'group':
    default: {
      const emptyContainer = node.children.length === 0;
      return (
        <div {...commonAttrs} className="relative">
          {lockBadge}
          {renderChildNodes()}
          {node.type === 'form' && node.props.submitLabel && (
            <button
              type="button"
              className="pointer-events-none mt-2 px-4 py-2 rounded-lg bg-[#433bff] text-white text-sm font-medium self-start"
            >
              {node.props.submitLabel}
            </button>
          )}
          {emptyContainer && (
            <div className="w-full h-full min-h-[60px] flex items-center justify-center text-[11px] font-medium text-slate-400 border border-dashed border-slate-300 rounded-md pointer-events-none">
              Drop elements into {node.name}
            </div>
          )}
        </div>
      );
    }
  }
}
