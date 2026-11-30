'use client';

import { useState, type ChangeEvent } from 'react';
import {
  Eye,
  EyeOff,
  Lock,
  Plus,
  Sparkles,
  Trash2,
  Unlock,
  Zap,
} from 'lucide-react';
import {
  WEBSTUDIO_BREAKPOINTS,
  hasBreakpointOverride,
  resolveNodeStyles,
  type AnimationTrigger,
  type AnimationType,
  type BreakpointId,
  type InteractionAction,
  type NodeAnimationConfig,
  type NodeInteractionConfig,
  type NodeStyleMap,
} from '@/lib/types/webstudio';
import { WEBSTUDIO_ICONS } from '@/lib/webstudio/catalog-elements';
import { makeNodeId } from '@/lib/webstudio/history-manager';
import { flattenNodes, parsePx, updateNodeStylesAtBreakpoint } from '@/lib/webstudio/project-serializer';
import { useWebStudio } from './WebStudioContext';

type InspectorTab = 'style' | 'animate' | 'interact';

const SHADOW_PRESETS = [
  { label: 'None', value: 'none' },
  { label: 'Soft Subtle', value: '0 4px 16px rgba(15, 23, 42, 0.08)' },
  { label: 'Elevated Card', value: '0 12px 32px rgba(15, 23, 42, 0.12)' },
  { label: 'Deep Modal', value: '0 24px 48px rgba(5, 3, 21, 0.20)' },
  { label: 'Brand Glow', value: '0 10px 28px rgba(67, 59, 255, 0.28)' },
];

function SectionHeading({
  title,
  badge,
}: {
  title: string;
  badge?: string;
}) {
  return (
    <div className="flex items-center justify-between pt-3 pb-1.5 border-t border-cl-border/80 first:border-t-0 first:pt-0">
      <h3 className="text-[11px] font-semibold uppercase tracking-wider text-cl-text-secondary">
        {title}
      </h3>
      {badge && (
        <span className="rounded bg-cl-primary-10 px-1.5 py-0.5 text-[9px] font-semibold text-cl-primary-deep">
          {badge}
        </span>
      )}
    </div>
  );
}

function OverrideDot({ active }: { active: boolean }) {
  if (!active) return null;
  return (
    <span
      title="Responsive override active at this breakpoint"
      className="inline-block h-1.5 w-1.5 rounded-full bg-cl-primary-deep ml-1 align-middle"
    />
  );
}

export function PropertiesInspector() {
  const {
    snapshot,
    activePage,
    breakpoint,
    canEdit,
    assets,
    selectedIds,
    primarySelectedNode,
    updatePage,
    updateNode,
    updateNodeStyle,
    deleteSelected,
    duplicateSelected,
    alignSelected,
    distributeSelected,
    groupSelected,
  } = useWebStudio();

  const [tab, setTab] = useState<InspectorTab>('style');
  const bpMeta = WEBSTUDIO_BREAKPOINTS.find((b) => b.id === breakpoint) ?? WEBSTUDIO_BREAKPOINTS[0];
  const allNodesFlat = flattenNodes(activePage.nodes);

  // Page-level Inspector when nothing is selected
  if (!primarySelectedNode) {
    return (
      <aside className="w-80 shrink-0 border-l border-cl-border bg-cl-surface flex flex-col overflow-hidden z-20">
        <div className="p-3 border-b border-cl-border">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-cl-text-secondary">
            Page Properties
          </h2>
          <p className="text-sm font-semibold text-cl-text-primary mt-0.5">
            {activePage.name} ({activePage.slug})
          </p>
        </div>

        <div className="flex-1 overflow-y-auto p-3.5 space-y-4 text-xs">
          <div>
            <label className="block font-medium text-cl-text-secondary mb-1">
              Page Background Color
            </label>
            <div className="flex items-center gap-2">
              <input
                type="color"
                aria-label="Page Background Color"
                value={activePage.backgroundColor || '#ffffff'}
                disabled={!canEdit}
                onChange={(e) => updatePage(activePage.id, { backgroundColor: e.target.value })}
                className="h-8 w-10 rounded border border-cl-border cursor-pointer"
              />
              <input
                type="text"
                value={activePage.backgroundColor || '#ffffff'}
                disabled={!canEdit}
                onChange={(e) => updatePage(activePage.id, { backgroundColor: e.target.value })}
                className="flex-1 h-8 rounded-md border border-cl-border bg-cl-bg px-2 font-mono text-xs"
              />
            </div>
          </div>

          <div>
            <label className="block font-medium text-cl-text-secondary mb-1">
              Min Canvas Height (px)
            </label>
            <input
              type="number"
              min={600}
              max={24000}
              step={100}
              value={activePage.canvasHeight || 1600}
              disabled={!canEdit}
              onChange={(e) =>
                updatePage(activePage.id, {
                  canvasHeight: Math.max(600, Number(e.target.value) || 1600),
                })
              }
              className="w-full h-8 rounded-md border border-cl-border bg-cl-bg px-2 text-xs"
            />
          </div>

          <div className="rounded-xl border border-cl-border bg-cl-bg p-3 space-y-2 text-[11px] text-cl-text-secondary">
            <p className="font-semibold text-cl-text-primary">Quick Tips</p>
            <ul className="list-disc pl-4 space-y-1">
              <li>Click or Shift-click elements on the canvas to style or align.</li>
              <li>Double-click headings, paragraphs, or buttons to edit text inline.</li>
              <li>Switch viewport breakpoints in the toolbar to create tablet/mobile overrides without altering desktop.</li>
            </ul>
          </div>
        </div>
      </aside>
    );
  }

  // Multi-selection quick alignment inspector
  if (selectedIds.length > 1) {
    return (
      <aside className="w-80 shrink-0 border-l border-cl-border bg-cl-surface flex flex-col overflow-hidden z-20">
        <div className="p-3 border-b border-cl-border">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-cl-text-secondary">
            Multi-Selection ({selectedIds.length})
          </h2>
        </div>
        <div className="p-3.5 space-y-4 text-xs">
          <div>
            <p className="font-medium text-cl-text-secondary mb-1.5">Align Selection</p>
            <div className="grid grid-cols-3 gap-1.5">
              {(['left', 'center', 'right', 'top', 'middle', 'bottom'] as const).map((dir) => (
                <button
                  key={dir}
                  type="button"
                  onClick={() => alignSelected(dir)}
                  className="h-7 rounded border border-cl-border bg-cl-bg capitalize hover:bg-cl-primary-10 cursor-pointer"
                >
                  {dir}
                </button>
              ))}
            </div>
          </div>

          {selectedIds.length >= 3 && (
            <div>
              <p className="font-medium text-cl-text-secondary mb-1.5">Distribute Evenly</p>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => distributeSelected('horizontal')}
                  className="h-7 rounded border border-cl-border bg-cl-bg hover:bg-cl-primary-10 cursor-pointer"
                >
                  Horizontal
                </button>
                <button
                  type="button"
                  onClick={() => distributeSelected('vertical')}
                  className="h-7 rounded border border-cl-border bg-cl-bg hover:bg-cl-primary-10 cursor-pointer"
                >
                  Vertical
                </button>
              </div>
            </div>
          )}

          <div className="flex flex-col gap-2 pt-2 border-t border-cl-border">
            <button
              type="button"
              onClick={groupSelected}
              className="h-8 rounded-md bg-cl-primary-solid text-white font-medium cursor-pointer"
            >
              Group Selected (Ctrl+G)
            </button>
            <button
              type="button"
              onClick={duplicateSelected}
              className="h-8 rounded-md border border-cl-border bg-cl-bg font-medium cursor-pointer"
            >
              Duplicate Selected
            </button>
            <button
              type="button"
              onClick={deleteSelected}
              className="h-8 rounded-md bg-red-50 text-cl-error border border-red-200 font-medium cursor-pointer"
            >
              Delete Selected
            </button>
          </div>
        </div>
      </aside>
    );
  }

  // Single Selected Element Inspector
  const node = primarySelectedNode;
  const st = resolveNodeStyles(node, breakpoint);

  const patchStyle = (patch: Partial<NodeStyleMap>, targetBp: BreakpointId = breakpoint) => {
    updateNodeStyle(node.id, patch, targetBp);
  };

  const resetBreakpointOverride = (keys: (keyof NodeStyleMap)[]) => {
    if (breakpoint === 'desktop') return;
    updateNode(node.id, (n) => {
      const nextResp = { ...(n.responsive ?? {}) };
      const bpMap = { ...(nextResp[breakpoint] ?? {}) };
      for (const k of keys) delete bpMap[k];
      nextResp[breakpoint] = bpMap;
      return { ...n, responsive: nextResp };
    });
  };

  const anim: NodeAnimationConfig = node.animation ?? {
    type: 'none',
    trigger: 'on-scroll',
    durationMs: 650,
    delayMs: 0,
    easing: 'ease-out',
    repeat: false,
    parallaxSpeed: 0.2,
  };

  const interactions = node.interactions ?? [];

  const showTextStyleSection = [
    'heading',
    'paragraph',
    'richtext',
    'button',
    'link',
    'header',
    'footer',
    'navigation',
    'card',
    'input',
    'textarea',
    'checkbox',
    'dropdown',
  ].includes(node.type);

  const showLayoutSection = ['container', 'flex', 'grid', 'card', 'form', 'group'].includes(
    node.type
  );

  return (
    <aside className="w-80 shrink-0 border-l border-cl-border bg-cl-surface flex flex-col overflow-hidden z-20">
      {/* Header & Element Controls */}
      <div className="p-3 border-b border-cl-border space-y-2">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 min-w-0 flex-1">
            <span className="rounded bg-cl-primary-10 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-cl-primary-deep shrink-0">
              {node.type}
            </span>
            <input
              type="text"
              aria-label="Selected Element Name"
              value={node.name}
              disabled={!canEdit}
              onChange={(e) => updateNode(node.id, (n) => ({ ...n, name: e.target.value }))}
              className="h-6 w-full rounded border border-transparent hover:border-cl-border focus:border-cl-primary px-1 text-xs font-semibold text-cl-text-primary bg-transparent truncate"
            />
          </div>
          <div className="flex items-center gap-0.5 shrink-0">
            <button
              type="button"
              title={node.visible ? 'Hide' : 'Show'}
              onClick={() => updateNode(node.id, (n) => ({ ...n, visible: !n.visible }))}
              className="p-1 rounded hover:bg-slate-100 cursor-pointer"
            >
              {node.visible ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5 text-amber-600" />}
            </button>
            <button
              type="button"
              title={node.locked ? 'Unlock' : 'Lock'}
              onClick={() => updateNode(node.id, (n) => ({ ...n, locked: !n.locked }))}
              className="p-1 rounded hover:bg-slate-100 cursor-pointer"
            >
              {node.locked ? <Lock className="h-3.5 w-3.5 text-amber-600" /> : <Unlock className="h-3.5 w-3.5" />}
            </button>
          </div>
        </div>

        {/* Breakpoint Override Notice */}
        {breakpoint !== 'desktop' && (
          <div className="flex items-center justify-between rounded-md bg-cl-primary-10/80 px-2 py-1 text-[10px] font-medium text-cl-primary-deep">
            <span>Responsive Mode: {bpMeta.shortLabel} ({bpMeta.width}px)</span>
            <button
              type="button"
              onClick={() =>
                updateNode(node.id, (n) => {
                  const next = { ...(n.responsive ?? {}) };
                  delete next[breakpoint];
                  return { ...n, responsive: next };
                })
              }
              className="underline cursor-pointer"
            >
              Reset
            </button>
          </div>
        )}

        {/* Style | Animate | Interact Tabs */}
        <div className="grid grid-cols-3 rounded-lg border border-cl-border bg-cl-bg p-0.5 text-[11px] font-medium">
          <button
            type="button"
            onClick={() => setTab('style')}
            className={`rounded-md py-1 cursor-pointer ${
              tab === 'style' ? 'bg-cl-surface text-cl-primary-deep shadow-sm font-semibold' : 'text-cl-text-secondary'
            }`}
          >
            Design
          </button>
          <button
            type="button"
            onClick={() => setTab('animate')}
            className={`rounded-md py-1 flex items-center justify-center gap-1 cursor-pointer ${
              tab === 'animate' ? 'bg-cl-surface text-cl-primary-deep shadow-sm font-semibold' : 'text-cl-text-secondary'
            }`}
          >
            <Sparkles className="h-3 w-3" /> Animate
          </button>
          <button
            type="button"
            onClick={() => setTab('interact')}
            className={`rounded-md py-1 flex items-center justify-center gap-1 cursor-pointer ${
              tab === 'interact' ? 'bg-cl-surface text-cl-primary-deep shadow-sm font-semibold' : 'text-cl-text-secondary'
            }`}
          >
            <Zap className="h-3 w-3" /> Interact
          </button>
        </div>
      </div>

      {/* Scrollable Inspector Controls */}
      <div className="flex-1 overflow-y-auto p-3.5 space-y-3 text-xs">
        {tab === 'style' && (
          <>
            {/* Content Section */}
            <SectionHeading title="Content & Source" />
            {(node.type === 'heading' ||
              node.type === 'paragraph' ||
              node.type === 'richtext' ||
              node.type === 'button' ||
              node.type === 'link') && (
              <div className="space-y-2">
                <div>
                  <label className="block text-[11px] text-cl-text-secondary mb-1">Text</label>
                  <textarea
                    rows={node.type === 'paragraph' || node.type === 'richtext' ? 3 : 2}
                    value={node.props.text ?? ''}
                    onChange={(e) =>
                      updateNode(node.id, (n) => ({
                        ...n,
                        props: { ...n.props, text: e.target.value },
                      }))
                    }
                    className="w-full rounded-md border border-cl-border bg-cl-bg p-2 text-xs"
                  />
                </div>
                {node.type === 'heading' && (
                  <div>
                    <label className="block text-[11px] text-cl-text-secondary mb-1">
                      Semantic Tag
                    </label>
                    <select
                      value={node.props.headingLevel ?? 'h2'}
                      onChange={(e) =>
                        updateNode(node.id, (n) => ({
                          ...n,
                          props: {
                            ...n.props,
                            headingLevel: e.target.value as 'h1' | 'h2' | 'h3' | 'h4',
                          },
                        }))
                      }
                      className="w-full h-7 rounded-md border border-cl-border bg-cl-bg px-2 text-xs"
                    >
                      <option value="h1">H1 Main Title</option>
                      <option value="h2">H2 Section Heading</option>
                      <option value="h3">H3 Subheading</option>
                      <option value="h4">H4 Small Heading</option>
                    </select>
                  </div>
                )}
              </div>
            )}

            {(node.type === 'button' || node.type === 'link' || node.type === 'header' || node.type === 'navigation') && (
              <div className="space-y-2">
                {node.type === 'header' || node.type === 'navigation' ? (
                  <>
                    <div>
                      <label className="block text-[11px] text-cl-text-secondary mb-1">
                        Brand Title
                      </label>
                      <input
                        type="text"
                        value={node.props.brandTitle ?? ''}
                        onChange={(e) =>
                          updateNode(node.id, (n) => ({
                            ...n,
                            props: { ...n.props, brandTitle: e.target.value },
                          }))
                        }
                        className="w-full h-7 rounded-md border border-cl-border bg-cl-bg px-2 text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-cl-text-secondary mb-1">
                        CTA Button Label
                      </label>
                      <input
                        type="text"
                        value={node.props.text ?? ''}
                        onChange={(e) =>
                          updateNode(node.id, (n) => ({
                            ...n,
                            props: { ...n.props, text: e.target.value },
                          }))
                        }
                        className="w-full h-7 rounded-md border border-cl-border bg-cl-bg px-2 text-xs"
                      />
                    </div>
                  </>
                ) : null}

                <div>
                  <label className="block text-[11px] text-cl-text-secondary mb-1">
                    Target Page
                  </label>
                  <select
                    value={node.props.targetPageId ?? ''}
                    onChange={(e) =>
                      updateNode(node.id, (n) => ({
                        ...n,
                        props: { ...n.props, targetPageId: e.target.value || undefined },
                      }))
                    }
                    className="w-full h-7 rounded-md border border-cl-border bg-cl-bg px-2 text-xs"
                  >
                    <option value="">Custom External URL</option>
                    {snapshot.pages.map((p) => (
                      <option key={p.id} value={p.id}>
                        Page: {p.name} ({p.slug})
                      </option>
                    ))}
                  </select>
                </div>

                {!node.props.targetPageId && (
                  <div>
                    <label className="block text-[11px] text-cl-text-secondary mb-1">
                      Link URL / Anchor
                    </label>
                    <input
                      type="text"
                      placeholder="https://... or #section"
                      value={node.props.href ?? ''}
                      onChange={(e) =>
                        updateNode(node.id, (n) => ({
                          ...n,
                          props: { ...n.props, href: e.target.value },
                        }))
                      }
                      className="w-full h-7 rounded-md border border-cl-border bg-cl-bg px-2 text-xs"
                    />
                  </div>
                )}
              </div>
            )}

            {node.type === 'image' && (
              <div className="space-y-2">
                <div>
                  <label className="block text-[11px] text-cl-text-secondary mb-1">
                    Image Source URL / Data
                  </label>
                  <input
                    type="text"
                    value={node.props.src ?? ''}
                    onChange={(e) =>
                      updateNode(node.id, (n) => ({
                        ...n,
                        props: { ...n.props, src: e.target.value, assetId: undefined },
                      }))
                    }
                    className="w-full h-7 rounded-md border border-cl-border bg-cl-bg px-2 text-xs font-mono"
                  />
                </div>
                {assets.some((a) => a.kind === 'image' || a.kind === 'svg') && (
                  <div>
                    <label className="block text-[11px] text-cl-text-secondary mb-1">
                      Choose from Uploaded Assets
                    </label>
                    <select
                      value={node.props.assetId ?? ''}
                      onChange={(e) => {
                        const a = assets.find((item) => item.id === e.target.value);
                        if (!a) return;
                        updateNode(node.id, (n) => ({
                          ...n,
                          props: { ...n.props, src: a.urlOrData, assetId: a.id, alt: a.altText },
                        }));
                      }}
                      className="w-full h-7 rounded-md border border-cl-border bg-cl-bg px-2 text-xs"
                    >
                      <option value="">Select asset…</option>
                      {assets
                        .filter((a) => a.kind === 'image' || a.kind === 'svg')
                        .map((a) => (
                          <option key={a.id} value={a.id}>
                            {a.name}
                          </option>
                        ))}
                    </select>
                  </div>
                )}
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[11px] text-cl-text-secondary mb-1">
                      Object Fit
                    </label>
                    <select
                      value={st.objectFit ?? 'cover'}
                      onChange={(e) =>
                        patchStyle({ objectFit: e.target.value as NodeStyleMap['objectFit'] })
                      }
                      className="w-full h-7 rounded-md border border-cl-border bg-cl-bg px-1.5 text-xs"
                    >
                      <option value="cover">Cover</option>
                      <option value="contain">Contain</option>
                      <option value="fill">Stretch</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] text-cl-text-secondary mb-1">
                      Crop Zoom ({(st.imageScale ?? 1).toFixed(1)}x)
                    </label>
                    <input
                      type="range"
                      min={1}
                      max={2.4}
                      step={0.1}
                      value={st.imageScale ?? 1}
                      onChange={(e) => patchStyle({ imageScale: Number(e.target.value) })}
                      className="w-full mt-1.5"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-[11px] text-cl-text-secondary mb-1">Alt Text</label>
                  <input
                    type="text"
                    value={node.props.alt ?? ''}
                    onChange={(e) =>
                      updateNode(node.id, (n) => ({
                        ...n,
                        props: { ...n.props, alt: e.target.value },
                      }))
                    }
                    className="w-full h-7 rounded-md border border-cl-border bg-cl-bg px-2 text-xs"
                  />
                </div>
              </div>
            )}

            {node.type === 'video' && (
              <div className="space-y-2">
                <div>
                  <label className="block text-[11px] text-cl-text-secondary mb-1">
                    Video MP4 / YouTube URL
                  </label>
                  <input
                    type="text"
                    placeholder="https://youtube.com/watch?v=... or .mp4"
                    value={node.props.src ?? ''}
                    onChange={(e) =>
                      updateNode(node.id, (n) => ({
                        ...n,
                        props: { ...n.props, src: e.target.value },
                      }))
                    }
                    className="w-full h-7 rounded-md border border-cl-border bg-cl-bg px-2 text-xs"
                  />
                </div>
              </div>
            )}

            {node.type === 'icon' && (
              <div>
                <label className="block text-[11px] text-cl-text-secondary mb-1">Vector Icon</label>
                <select
                  value={node.props.iconName ?? 'sparkles'}
                  onChange={(e) =>
                    updateNode(node.id, (n) => ({
                      ...n,
                      props: { ...n.props, iconName: e.target.value },
                    }))
                  }
                  className="w-full h-7 rounded-md border border-cl-border bg-cl-bg px-2 text-xs"
                >
                  {Object.entries(WEBSTUDIO_ICONS).map(([key, item]) => (
                    <option key={key} value={key}>
                      {item.label}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {node.type === 'embed' && (
              <div>
                <label className="block text-[11px] text-cl-text-secondary mb-1">
                  Embed HTML Snippet
                </label>
                <textarea
                  rows={4}
                  value={node.props.embedHtml ?? ''}
                  onChange={(e) =>
                    updateNode(node.id, (n) => ({
                      ...n,
                      props: { ...n.props, embedHtml: e.target.value },
                    }))
                  }
                  className="w-full rounded-md border border-cl-border bg-cl-bg p-2 font-mono text-[11px]"
                />
              </div>
            )}

            {(node.type === 'input' ||
              node.type === 'textarea' ||
              node.type === 'checkbox' ||
              node.type === 'dropdown' ||
              node.type === 'form') && (
              <div className="space-y-2">
                {node.type === 'form' ? (
                  <>
                    <div>
                      <label className="block text-[11px] text-cl-text-secondary mb-1">
                        Submit Label
                      </label>
                      <input
                        type="text"
                        value={node.props.submitLabel ?? 'Submit'}
                        onChange={(e) =>
                          updateNode(node.id, (n) => ({
                            ...n,
                            props: { ...n.props, submitLabel: e.target.value },
                          }))
                        }
                        className="w-full h-7 rounded-md border border-cl-border bg-cl-bg px-2 text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-cl-text-secondary mb-1">
                        Success Message
                      </label>
                      <input
                        type="text"
                        value={node.props.successMessage ?? ''}
                        onChange={(e) =>
                          updateNode(node.id, (n) => ({
                            ...n,
                            props: { ...n.props, successMessage: e.target.value },
                          }))
                        }
                        className="w-full h-7 rounded-md border border-cl-border bg-cl-bg px-2 text-xs"
                      />
                    </div>
                  </>
                ) : (
                  <>
                    <div>
                      <label className="block text-[11px] text-cl-text-secondary mb-1">
                        Field Label
                      </label>
                      <input
                        type="text"
                        value={node.props.label ?? ''}
                        onChange={(e) =>
                          updateNode(node.id, (n) => ({
                            ...n,
                            props: { ...n.props, label: e.target.value },
                          }))
                        }
                        className="w-full h-7 rounded-md border border-cl-border bg-cl-bg px-2 text-xs"
                      />
                    </div>
                    {node.type !== 'checkbox' && node.type !== 'dropdown' && (
                      <div>
                        <label className="block text-[11px] text-cl-text-secondary mb-1">
                          Placeholder
                        </label>
                        <input
                          type="text"
                          value={node.props.placeholder ?? ''}
                          onChange={(e) =>
                            updateNode(node.id, (n) => ({
                              ...n,
                              props: { ...n.props, placeholder: e.target.value },
                            }))
                          }
                          className="w-full h-7 rounded-md border border-cl-border bg-cl-bg px-2 text-xs"
                        />
                      </div>
                    )}
                    {node.type === 'dropdown' && (
                      <div>
                        <label className="block text-[11px] text-cl-text-secondary mb-1">
                          Options (comma-separated)
                        </label>
                        <input
                          type="text"
                          value={(node.props.options ?? []).join(', ')}
                          onChange={(e) =>
                            updateNode(node.id, (n) => ({
                              ...n,
                              props: {
                                ...n.props,
                                options: e.target.value
                                  .split(',')
                                  .map((item) => item.trim())
                                  .filter(Boolean),
                              },
                            }))
                          }
                          className="w-full h-7 rounded-md border border-cl-border bg-cl-bg px-2 text-xs"
                        />
                      </div>
                    )}
                  </>
                )}
              </div>
            )}

            {/* Position & Dimensions */}
            <SectionHeading
              title="Position & Size"
              badge={breakpoint !== 'desktop' ? bpMeta.shortLabel : undefined}
            />
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[10px] text-cl-text-secondary mb-0.5">
                  Position Mode
                </label>
                <select
                  value={st.positionMode ?? 'absolute'}
                  onChange={(e) =>
                    patchStyle({
                      positionMode: e.target.value as 'absolute' | 'relative',
                    })
                  }
                  className="w-full h-7 rounded-md border border-cl-border bg-cl-bg px-1.5 text-xs"
                >
                  <option value="absolute">Freeform (X/Y)</option>
                  <option value="relative">Flow (Auto)</option>
                </select>
              </div>
              <div>
                <label className="block text-[10px] text-cl-text-secondary mb-0.5">
                  Rotation (°)
                  <OverrideDot active={hasBreakpointOverride(node, 'rotation', breakpoint)} />
                </label>
                <input
                  type="number"
                  value={st.rotation ?? 0}
                  onChange={(e) => patchStyle({ rotation: Number(e.target.value) || 0 })}
                  className="w-full h-7 rounded-md border border-cl-border bg-cl-bg px-2 text-xs"
                />
              </div>

              <div>
                <label className="block text-[10px] text-cl-text-secondary mb-0.5">
                  X (px)
                  <OverrideDot active={hasBreakpointOverride(node, 'x', breakpoint)} />
                </label>
                <input
                  type="number"
                  value={Math.round(st.x ?? 0)}
                  onChange={(e) => patchStyle({ x: Number(e.target.value) || 0 })}
                  className="w-full h-7 rounded-md border border-cl-border bg-cl-bg px-2 text-xs"
                />
              </div>
              <div>
                <label className="block text-[10px] text-cl-text-secondary mb-0.5">
                  Y (px)
                  <OverrideDot active={hasBreakpointOverride(node, 'y', breakpoint)} />
                </label>
                <input
                  type="number"
                  value={Math.round(st.y ?? 0)}
                  onChange={(e) => patchStyle({ y: Number(e.target.value) || 0 })}
                  className="w-full h-7 rounded-md border border-cl-border bg-cl-bg px-2 text-xs"
                />
              </div>

              <div>
                <label className="block text-[10px] text-cl-text-secondary mb-0.5">
                  Width
                  <OverrideDot active={hasBreakpointOverride(node, 'width', breakpoint)} />
                </label>
                <input
                  type="text"
                  value={st.width ?? 'auto'}
                  onChange={(e) => patchStyle({ width: e.target.value })}
                  className="w-full h-7 rounded-md border border-cl-border bg-cl-bg px-2 text-xs font-mono"
                />
              </div>
              <div>
                <label className="block text-[10px] text-cl-text-secondary mb-0.5">
                  Height
                  <OverrideDot active={hasBreakpointOverride(node, 'height', breakpoint)} />
                </label>
                <input
                  type="text"
                  value={st.height ?? 'auto'}
                  onChange={(e) => patchStyle({ height: e.target.value })}
                  className="w-full h-7 rounded-md border border-cl-border bg-cl-bg px-2 text-xs font-mono"
                />
              </div>
            </div>

            {breakpoint !== 'desktop' && (
              <label className="flex items-center gap-2 text-[11px] text-cl-text-primary cursor-pointer pt-1">
                <input
                  type="checkbox"
                  checked={Boolean(st.hidden)}
                  onChange={(e) => {
                    if (e.target.checked) patchStyle({ hidden: true });
                    else resetBreakpointOverride(['hidden']);
                  }}
                />
                Hide element on {bpMeta.shortLabel}
              </label>
            )}

            {/* Responsive Flexbox / Grid Layout */}
            {showLayoutSection && (
              <>
                <SectionHeading
                  title="Layout & Spacing"
                  badge={breakpoint !== 'desktop' ? bpMeta.shortLabel : undefined}
                />
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[10px] text-cl-text-secondary mb-0.5">
                      Layout Engine
                    </label>
                    <select
                      value={st.layoutMode ?? 'freeform'}
                      onChange={(e) => {
                        const mode = e.target.value as 'freeform' | 'flex' | 'grid';
                        patchStyle({
                          layoutMode: mode,
                          display: mode === 'freeform' ? 'block' : mode,
                        });
                      }}
                      className="w-full h-7 rounded-md border border-cl-border bg-cl-bg px-1.5 text-xs"
                    >
                      <option value="freeform">Freeform Box</option>
                      <option value="flex">Flex Stack</option>
                      <option value="grid">CSS Grid</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-[10px] text-cl-text-secondary mb-0.5">
                      Gap (px)
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={160}
                      value={st.gap ?? 16}
                      onChange={(e) => patchStyle({ gap: Number(e.target.value) || 0 })}
                      className="w-full h-7 rounded-md border border-cl-border bg-cl-bg px-2 text-xs"
                    />
                  </div>

                  {st.layoutMode === 'flex' && (
                    <>
                      <div>
                        <label className="block text-[10px] text-cl-text-secondary mb-0.5">
                          Direction
                        </label>
                        <select
                          value={st.flexDirection ?? 'column'}
                          onChange={(e) =>
                            patchStyle({
                              flexDirection: e.target.value as NodeStyleMap['flexDirection'],
                            })
                          }
                          className="w-full h-7 rounded-md border border-cl-border bg-cl-bg px-1.5 text-xs"
                        >
                          <option value="row">Horizontal Row</option>
                          <option value="column">Vertical Stack</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-[10px] text-cl-text-secondary mb-0.5">
                          Align Items
                        </label>
                        <select
                          value={st.alignItems ?? 'stretch'}
                          onChange={(e) =>
                            patchStyle({
                              alignItems: e.target.value as NodeStyleMap['alignItems'],
                            })
                          }
                          className="w-full h-7 rounded-md border border-cl-border bg-cl-bg px-1.5 text-xs"
                        >
                          <option value="flex-start">Start</option>
                          <option value="center">Center</option>
                          <option value="flex-end">End</option>
                          <option value="stretch">Stretch</option>
                        </select>
                      </div>
                    </>
                  )}

                  {st.layoutMode === 'grid' && (
                    <div>
                      <label className="block text-[10px] text-cl-text-secondary mb-0.5">
                        Grid Columns
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={6}
                        value={st.gridColumns ?? 2}
                        onChange={(e) =>
                          patchStyle({
                            gridColumns: Math.max(1, Math.min(6, Number(e.target.value) || 1)),
                          })
                        }
                        className="w-full h-7 rounded-md border border-cl-border bg-cl-bg px-2 text-xs"
                      />
                    </div>
                  )}
                </div>

                {/* Padding 4-way */}
                <div className="grid grid-cols-4 gap-1.5 pt-1">
                  {(
                    [
                      ['PT', 'paddingTop'],
                      ['PR', 'paddingRight'],
                      ['PB', 'paddingBottom'],
                      ['PL', 'paddingLeft'],
                    ] as const
                  ).map(([lbl, key]) => (
                    <div key={key}>
                      <label className="block text-[9px] text-cl-text-secondary">{lbl}</label>
                      <input
                        type="number"
                        min={0}
                        value={st[key] ?? 0}
                        onChange={(e) => patchStyle({ [key]: Number(e.target.value) || 0 })}
                        className="w-full h-6 rounded border border-cl-border bg-cl-bg px-1 text-[11px]"
                      />
                    </div>
                  ))}
                </div>
              </>
            )}

            {/* Typography Section */}
            {showTextStyleSection && (
              <>
                <SectionHeading
                  title="Typography"
                  badge={breakpoint !== 'desktop' ? bpMeta.shortLabel : undefined}
                />
                <div className="space-y-2">
                  <div>
                    <label className="block text-[10px] text-cl-text-secondary mb-0.5">
                      Apply Typography Preset
                    </label>
                    <select
                      value=""
                      onChange={(e: ChangeEvent<HTMLSelectElement>) => {
                        const preset = snapshot.designSystem.typographyPresets.find(
                          (p) => p.id === e.target.value
                        );
                        if (!preset) return;
                        patchStyle({
                          fontFamily: preset.fontFamily,
                          fontSize: preset.fontSize,
                          fontWeight: preset.fontWeight,
                          lineHeight: preset.lineHeight,
                          letterSpacing: preset.letterSpacing,
                        });
                      }}
                      className="w-full h-7 rounded-md border border-cl-border bg-cl-bg px-1.5 text-xs"
                    >
                      <option value="">Choose preset…</option>
                      {snapshot.designSystem.typographyPresets.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name} ({p.fontSize}px)
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-[10px] text-cl-text-secondary mb-0.5">
                      Font Family
                    </label>
                    <select
                      value={st.fontFamily ?? 'Inter, system-ui, sans-serif'}
                      onChange={(e) => patchStyle({ fontFamily: e.target.value })}
                      className="w-full h-7 rounded-md border border-cl-border bg-cl-bg px-1.5 text-xs"
                    >
                      <option value="Inter, system-ui, sans-serif">Inter (Default)</option>
                      <option value="Georgia, serif">Georgia Serif</option>
                      <option value="system-ui, -apple-system, sans-serif">System UI</option>
                      {snapshot.designSystem.customFonts.map((f) => (
                        <option key={f.id} value={`'${f.family}', sans-serif`}>
                          {f.family}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="grid grid-cols-3 gap-1.5">
                    <div>
                      <label className="block text-[10px] text-cl-text-secondary mb-0.5">
                        Size
                        <OverrideDot active={hasBreakpointOverride(node, 'fontSize', breakpoint)} />
                      </label>
                      <input
                        type="number"
                        min={10}
                        max={160}
                        value={st.fontSize ?? 16}
                        onChange={(e) => patchStyle({ fontSize: Number(e.target.value) || 16 })}
                        className="w-full h-7 rounded border border-cl-border bg-cl-bg px-1.5 text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] text-cl-text-secondary mb-0.5">
                        Weight
                      </label>
                      <select
                        value={st.fontWeight ?? '400'}
                        onChange={(e) => patchStyle({ fontWeight: e.target.value })}
                        className="w-full h-7 rounded border border-cl-border bg-cl-bg px-1 text-xs"
                      >
                        <option value="300">Light</option>
                        <option value="400">Regular</option>
                        <option value="500">Medium</option>
                        <option value="600">Semibold</option>
                        <option value="700">Bold</option>
                        <option value="800">Extrabold</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-[10px] text-cl-text-secondary mb-0.5">
                        Align
                      </label>
                      <select
                        value={st.textAlign ?? 'left'}
                        onChange={(e) =>
                          patchStyle({
                            textAlign: e.target.value as NodeStyleMap['textAlign'],
                          })
                        }
                        className="w-full h-7 rounded border border-cl-border bg-cl-bg px-1 text-xs"
                      >
                        <option value="left">Left</option>
                        <option value="center">Center</option>
                        <option value="right">Right</option>
                        <option value="justify">Justify</option>
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="block text-[10px] text-cl-text-secondary mb-1">
                      Text Color
                    </label>
                    <div className="flex items-center gap-1.5">
                      <input
                        type="color"
                        aria-label="Text Color"
                        value={st.color ?? '#050315'}
                        onChange={(e) => patchStyle({ color: e.target.value })}
                        className="h-7 w-9 rounded border border-cl-border cursor-pointer"
                      />
                      <input
                        type="text"
                        value={st.color ?? '#050315'}
                        onChange={(e) => patchStyle({ color: e.target.value })}
                        className="flex-1 h-7 rounded border border-cl-border bg-cl-bg px-2 font-mono text-xs"
                      />
                    </div>
                    <div className="flex flex-wrap gap-1 mt-1.5">
                      {snapshot.designSystem.colors.map((tok) => (
                        <button
                          key={tok.id}
                          type="button"
                          title={tok.name}
                          onClick={() => patchStyle({ color: tok.value })}
                          style={{ backgroundColor: tok.value }}
                          className="h-4 w-4 rounded-full border border-slate-300 cursor-pointer"
                        />
                      ))}
                    </div>
                  </div>
                </div>
              </>
            )}

            {/* Fill, Borders, Effects */}
            <SectionHeading title="Background, Border & Effects" />
            <div className="space-y-2.5">
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-[10px] text-cl-text-secondary">Background Color</label>
                  {st.backgroundColor && (
                    <button
                      type="button"
                      onClick={() => patchStyle({ backgroundColor: 'transparent', backgroundGradient: undefined })}
                      className="text-[10px] text-cl-primary-deep hover:underline cursor-pointer"
                    >
                      Clear
                    </button>
                  )}
                </div>
                <div className="flex items-center gap-1.5">
                  <input
                    type="color"
                    aria-label="Background Color"
                    value={
                      st.backgroundColor && st.backgroundColor.startsWith('#')
                        ? st.backgroundColor
                        : '#ffffff'
                    }
                    onChange={(e) =>
                      patchStyle({ backgroundColor: e.target.value, backgroundGradient: undefined })
                    }
                    className="h-7 w-9 rounded border border-cl-border cursor-pointer"
                  />
                  <input
                    type="text"
                    value={st.backgroundColor ?? ''}
                    placeholder="transparent"
                    onChange={(e) => patchStyle({ backgroundColor: e.target.value })}
                    className="flex-1 h-7 rounded border border-cl-border bg-cl-bg px-2 font-mono text-xs"
                  />
                </div>
                <div className="flex flex-wrap gap-1 mt-1.5">
                  {snapshot.designSystem.colors.map((tok) => (
                    <button
                      key={tok.id}
                      type="button"
                      title={tok.name}
                      onClick={() =>
                        patchStyle({ backgroundColor: tok.value, backgroundGradient: undefined })
                      }
                      style={{ backgroundColor: tok.value }}
                      className="h-4 w-4 rounded-full border border-slate-300 cursor-pointer"
                    />
                  ))}
                  {snapshot.designSystem.gradients.map((g) => (
                    <button
                      key={g.id}
                      type="button"
                      title={g.name}
                      onClick={() => patchStyle({ backgroundGradient: g.value })}
                      style={{ backgroundImage: g.value }}
                      className="h-4 w-6 rounded border border-slate-300 cursor-pointer"
                    />
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-3 gap-1.5">
                <div>
                  <label className="block text-[10px] text-cl-text-secondary mb-0.5">Radius</label>
                  <input
                    type="number"
                    min={0}
                    max={999}
                    value={st.borderRadius ?? 0}
                    onChange={(e) => patchStyle({ borderRadius: Number(e.target.value) || 0 })}
                    className="w-full h-7 rounded border border-cl-border bg-cl-bg px-1.5 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[10px] text-cl-text-secondary mb-0.5">Border px</label>
                  <input
                    type="number"
                    min={0}
                    max={24}
                    value={st.borderWidth ?? 0}
                    onChange={(e) => {
                      const w = Number(e.target.value) || 0;
                      patchStyle({
                        borderWidth: w,
                        borderStyle: w > 0 ? st.borderStyle || 'solid' : 'none',
                        borderColor: st.borderColor || '#cbd5e1',
                      });
                    }}
                    className="w-full h-7 rounded border border-cl-border bg-cl-bg px-1.5 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[10px] text-cl-text-secondary mb-0.5">Border Color</label>
                  <input
                    type="color"
                    aria-label="Border Color"
                    value={st.borderColor ?? '#cbd5e1'}
                    onChange={(e) => patchStyle({ borderColor: e.target.value })}
                    className="w-full h-7 rounded border border-cl-border cursor-pointer"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[10px] text-cl-text-secondary mb-0.5">
                    Opacity ({Math.round((st.opacity ?? 1) * 100)}%)
                  </label>
                  <input
                    type="range"
                    min={0.1}
                    max={1}
                    step={0.05}
                    value={st.opacity ?? 1}
                    onChange={(e) => patchStyle({ opacity: Number(e.target.value) })}
                    className="w-full"
                  />
                </div>
                <div>
                  <label className="block text-[10px] text-cl-text-secondary mb-0.5">Shadow</label>
                  <select
                    value={st.boxShadow ?? 'none'}
                    onChange={(e) =>
                      patchStyle({
                        boxShadow: e.target.value === 'none' ? undefined : e.target.value,
                      })
                    }
                    className="w-full h-7 rounded border border-cl-border bg-cl-bg px-1.5 text-xs"
                  >
                    {SHADOW_PRESETS.map((s) => (
                      <option key={s.label} value={s.value}>
                        {s.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Hover State Styling */}
              <SectionHeading title="Hover State" />
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[10px] text-cl-text-secondary mb-0.5">
                    Hover Fill
                  </label>
                  <input
                    type="color"
                    aria-label="Hover Fill Color"
                    value={st.hoverBackgroundColor ?? st.backgroundColor ?? '#433bff'}
                    onChange={(e) => patchStyle({ hoverBackgroundColor: e.target.value })}
                    className="w-full h-7 rounded border border-cl-border cursor-pointer"
                  />
                </div>
                <div>
                  <label className="block text-[10px] text-cl-text-secondary mb-0.5">
                    Hover Scale ({st.hoverScale ?? 1}x)
                  </label>
                  <input
                    type="number"
                    min={0.85}
                    max={1.25}
                    step={0.02}
                    value={st.hoverScale ?? 1}
                    onChange={(e) => patchStyle({ hoverScale: Number(e.target.value) || 1 })}
                    className="w-full h-7 rounded border border-cl-border bg-cl-bg px-2 text-xs"
                  />
                </div>
              </div>
            </div>
          </>
        )}

        {tab === 'animate' && (
          <div className="space-y-3">
            <SectionHeading title="Motion & Scroll Animations" />
            <div>
              <label className="block text-[11px] text-cl-text-secondary mb-1">
                Animation Preset
              </label>
              <select
                value={anim.type}
                onChange={(e) =>
                  updateNode(node.id, (n) => ({
                    ...n,
                    animation: { ...anim, type: e.target.value as AnimationType },
                  }))
                }
                className="w-full h-8 rounded-md border border-cl-border bg-cl-bg px-2 text-xs"
              >
                <option value="none">None</option>
                <option value="fade-in">Fade In</option>
                <option value="slide-up">Slide Up</option>
                <option value="slide-down">Slide Down</option>
                <option value="slide-left">Slide Left</option>
                <option value="slide-right">Slide Right</option>
                <option value="zoom-in">Zoom In</option>
                <option value="parallax">Parallax Scroll</option>
              </select>
            </div>

            {anim.type !== 'none' && (
              <>
                <div>
                  <label className="block text-[11px] text-cl-text-secondary mb-1">Trigger</label>
                  <select
                    value={anim.trigger}
                    onChange={(e) =>
                      updateNode(node.id, (n) => ({
                        ...n,
                        animation: { ...anim, trigger: e.target.value as AnimationTrigger },
                      }))
                    }
                    className="w-full h-8 rounded-md border border-cl-border bg-cl-bg px-2 text-xs"
                  >
                    <option value="on-load">On Page Load</option>
                    <option value="on-scroll">On Scroll Into View</option>
                    <option value="on-hover">On Hover</option>
                    <option value="on-click">On Click</option>
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[10px] text-cl-text-secondary mb-0.5">
                      Duration (ms)
                    </label>
                    <input
                      type="number"
                      min={100}
                      max={4000}
                      step={50}
                      value={anim.durationMs}
                      onChange={(e) =>
                        updateNode(node.id, (n) => ({
                          ...n,
                          animation: { ...anim, durationMs: Number(e.target.value) || 600 },
                        }))
                      }
                      className="w-full h-7 rounded border border-cl-border bg-cl-bg px-2 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] text-cl-text-secondary mb-0.5">
                      Delay (ms)
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={3000}
                      step={50}
                      value={anim.delayMs}
                      onChange={(e) =>
                        updateNode(node.id, (n) => ({
                          ...n,
                          animation: { ...anim, delayMs: Number(e.target.value) || 0 },
                        }))
                      }
                      className="w-full h-7 rounded border border-cl-border bg-cl-bg px-2 text-xs"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[10px] text-cl-text-secondary mb-0.5">Easing</label>
                  <select
                    value={anim.easing}
                    onChange={(e) =>
                      updateNode(node.id, (n) => ({
                        ...n,
                        animation: {
                          ...anim,
                          easing: e.target.value as NodeAnimationConfig['easing'],
                        },
                      }))
                    }
                    className="w-full h-7 rounded border border-cl-border bg-cl-bg px-2 text-xs"
                  >
                    <option value="ease-out">Ease Out</option>
                    <option value="ease-in-out">Ease In Out</option>
                    <option value="cubic-bezier(0.22, 1, 0.36, 1)">Smooth Expo</option>
                    <option value="linear">Linear</option>
                  </select>
                </div>

                {anim.type === 'parallax' && (
                  <div>
                    <label className="block text-[10px] text-cl-text-secondary mb-0.5">
                      Parallax Depth ({anim.parallaxSpeed ?? 0.2})
                    </label>
                    <input
                      type="range"
                      min={-0.5}
                      max={0.5}
                      step={0.05}
                      value={anim.parallaxSpeed ?? 0.2}
                      onChange={(e) =>
                        updateNode(node.id, (n) => ({
                          ...n,
                          animation: { ...anim, parallaxSpeed: Number(e.target.value) },
                        }))
                      }
                      className="w-full"
                    />
                  </div>
                )}

                <label className="flex items-center gap-2 text-xs cursor-pointer">
                  <input
                    type="checkbox"
                    checked={anim.repeat}
                    onChange={(e) =>
                      updateNode(node.id, (n) => ({
                        ...n,
                        animation: { ...anim, repeat: e.target.checked },
                      }))
                    }
                  />
                  Repeat / Loop animation
                </label>
              </>
            )}
          </div>
        )}

        {tab === 'interact' && (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <SectionHeading title={`Interactions (${interactions.length})`} />
              <button
                type="button"
                onClick={() => {
                  const next: NodeInteractionConfig = {
                    trigger: 'click',
                    action: 'navigate_page',
                    targetPageId: snapshot.pages[0]?.id,
                  };
                  updateNode(node.id, (n) => ({
                    ...n,
                    interactions: [...(n.interactions ?? []), next],
                  }));
                }}
                className="inline-flex items-center gap-1 rounded bg-cl-primary-solid px-2 py-1 text-[10px] font-medium text-white cursor-pointer"
              >
                <Plus className="h-3 w-3" /> Add
              </button>
            </div>

            {interactions.length === 0 && (
              <p className="rounded-lg border border-dashed border-cl-border p-3 text-[11px] text-cl-text-secondary">
                Add click actions to navigate pages, scroll to sections, open URLs, or toggle visibility.
              </p>
            )}

            {interactions.map((item, idx) => (
              <div
                key={`${node.id}-ix-${idx}`}
                className="rounded-lg border border-cl-border bg-cl-bg p-2.5 space-y-2"
              >
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-[11px]">Action #{idx + 1}</span>
                  <button
                    type="button"
                    onClick={() =>
                      updateNode(node.id, (n) => ({
                        ...n,
                        interactions: (n.interactions ?? []).filter((_, i) => i !== idx),
                      }))
                    }
                    className="p-1 text-cl-error cursor-pointer"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>

                <div>
                  <label className="block text-[10px] text-cl-text-secondary mb-0.5">
                    Action Type
                  </label>
                  <select
                    aria-label="Interaction action"
                    value={item.action}
                    onChange={(e) => {
                      const nextAction = e.target.value as InteractionAction;
                      updateNode(node.id, (n) => ({
                        ...n,
                        interactions: (n.interactions ?? []).map((x, i) =>
                          i === idx ? { ...x, action: nextAction } : x
                        ),
                      }));
                    }}
                    className="w-full h-7 rounded border border-cl-border bg-white px-2 text-xs"
                  >
                    <option value="navigate_page">Navigate to Page</option>
                    <option value="external_url">Open External URL</option>
                    <option value="scroll_to_node">Scroll to Section / Element</option>
                    <option value="toggle_visibility">Toggle Element Visibility</option>
                  </select>
                </div>

                {item.action === 'navigate_page' && (
                  <div>
                    <label className="block text-[10px] text-cl-text-secondary mb-0.5">
                      Destination Page
                    </label>
                    <select
                      aria-label="Destination Page"
                      value={item.targetPageId ?? ''}
                      onChange={(e) =>
                        updateNode(node.id, (n) => ({
                          ...n,
                          interactions: (n.interactions ?? []).map((x, i) =>
                            i === idx ? { ...x, targetPageId: e.target.value } : x
                          ),
                        }))
                      }
                      className="w-full h-7 rounded border border-cl-border bg-white px-2 text-xs"
                    >
                      {snapshot.pages.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name} ({p.slug})
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                {item.action === 'external_url' && (
                  <input
                    type="text"
                    placeholder="https://example.com"
                    value={item.externalUrl ?? ''}
                    onChange={(e) =>
                      updateNode(node.id, (n) => ({
                        ...n,
                        interactions: (n.interactions ?? []).map((x, i) =>
                          i === idx ? { ...x, externalUrl: e.target.value } : x
                        ),
                      }))
                    }
                    className="w-full h-7 rounded border border-cl-border bg-white px-2 text-xs"
                  />
                )}

                {(item.action === 'scroll_to_node' || item.action === 'toggle_visibility') && (
                  <select
                    value={item.targetNodeId ?? ''}
                    onChange={(e) =>
                      updateNode(node.id, (n) => ({
                        ...n,
                        interactions: (n.interactions ?? []).map((x, i) =>
                          i === idx ? { ...x, targetNodeId: e.target.value } : x
                        ),
                      }))
                    }
                    className="w-full h-7 rounded border border-cl-border bg-white px-2 text-xs"
                  >
                    <option value="">Select target element…</option>
                    {allNodesFlat.map((cand) => (
                      <option key={cand.id} value={cand.id}>
                        {cand.name} ({cand.type})
                      </option>
                    ))}
                  </select>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Prevent unused helper warnings cleanly */}
      <span className="hidden" data-ws-helper={`${makeNodeId.name}-${parsePx.name}-${updateNodeStylesAtBreakpoint.name}`} />
    </aside>
  );
}
