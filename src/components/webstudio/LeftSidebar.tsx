'use client';

import { useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Component,
  FileText,
  FolderOpen,
  Layers,
  LayoutGrid,
  LayoutTemplate,
  Plus,
  Search,
  Sparkles,
} from 'lucide-react';
import {
  ELEMENT_PALETTE,
  ELEMENT_PALETTE_CATEGORIES,
  createElementNode,
} from '@/lib/webstudio/catalog-elements';
import { SECTION_CATEGORIES, SECTION_LIBRARY } from '@/lib/webstudio/catalog-sections';
import { STARTER_TEMPLATES, TEMPLATE_CATEGORIES } from '@/lib/webstudio/catalog-templates';
import { parsePx } from '@/lib/webstudio/project-serializer';
import { clearWebStudioDragFallback, setWebStudioDragData } from './CanvasViewport';
import { SidebarManageTabs } from './SidebarManageTabs';
import { useWebStudio, type SidebarTabId } from './WebStudioContext';

const TABS: { id: SidebarTabId; label: string; icon: typeof Plus }[] = [
  { id: 'elements', label: 'Elements', icon: Plus },
  { id: 'sections', label: 'Sections', icon: LayoutGrid },
  { id: 'templates', label: 'Templates', icon: LayoutTemplate },
  { id: 'assets', label: 'Assets', icon: FolderOpen },
  { id: 'pages', label: 'Pages', icon: FileText },
  { id: 'layers', label: 'Layers', icon: Layers },
  { id: 'components', label: 'Components', icon: Component },
];

export function LeftSidebar() {
  const {
    activePage,
    sidebarCollapsed,
    setSidebarCollapsed,
    sidebarTab,
    setSidebarTab,
    insertNode,
    replaceProjectSnapshot,
    canEdit,
  } = useWebStudio();

  const [elementSearch, setElementSearch] = useState('');
  const [sectionCategory, setSectionCategory] = useState<string>('all');
  const [templateCategory, setTemplateCategory] = useState<string>('all');
  const [pendingTemplateId, setPendingTemplateId] = useState<string | null>(null);

  const getNextSectionY = () => {
    let maxY = 20;
    for (const n of activePage.nodes) {
      const y = n.styles.y ?? 0;
      const h = parsePx(n.styles.height ?? n.styles.minHeight, 320);
      maxY = Math.max(maxY, y + h + 28);
    }
    return maxY;
  };

  const applyTemplateById = (tplId: string) => {
    const tpl = STARTER_TEMPLATES.find((t) => t.id === tplId);
    if (!tpl) return;
    replaceProjectSnapshot(tpl.buildSnapshot());
    setPendingTemplateId(null);
  };

  return (
    <aside className="flex shrink-0 border-r border-cl-border bg-cl-surface z-20">
      {/* Vertical Icon Rail */}
      <nav
        aria-label="WebStudio Sidebar Tabs"
        className="w-16 shrink-0 border-r border-cl-border bg-cl-bg flex flex-col items-center py-2 gap-1"
      >
        {TABS.map((t) => {
          const Icon = t.icon;
          const active = !sidebarCollapsed && sidebarTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => {
                if (sidebarTab === t.id && !sidebarCollapsed) {
                  setSidebarCollapsed(true);
                } else {
                  setSidebarTab(t.id);
                  setSidebarCollapsed(false);
                }
              }}
              aria-label={t.label}
              aria-current={active ? 'page' : undefined}
              className={`w-14 py-2 rounded-lg flex flex-col items-center justify-center gap-1 text-[10px] font-medium transition-colors cursor-pointer ${
                active
                  ? 'bg-cl-primary-solid text-white shadow-sm'
                  : 'text-cl-text-secondary hover:bg-cl-primary-10/70 hover:text-cl-text-primary'
              }`}
            >
              <Icon className="h-4 w-4" />
              <span>{t.label}</span>
            </button>
          );
        })}

        <div className="mt-auto pt-2">
          <button
            type="button"
            onClick={() => setSidebarCollapsed(!sidebarCollapsed)}
            title={sidebarCollapsed ? 'Expand Sidebar' : 'Collapse Sidebar'}
            aria-label={sidebarCollapsed ? 'Expand Sidebar' : 'Collapse Sidebar'}
            className="p-2 rounded-lg text-cl-text-secondary hover:bg-cl-primary-10 hover:text-cl-text-primary cursor-pointer"
          >
            {sidebarCollapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
          </button>
        </div>
      </nav>

      {/* Active Drawer Content */}
      {!sidebarCollapsed && (
        <div className="w-72 shrink-0 flex flex-col bg-cl-surface overflow-hidden">
          {sidebarTab === 'elements' && (
            <div className="flex flex-col h-full">
              <div className="p-3 border-b border-cl-border">
                <h2 className="text-xs font-semibold uppercase tracking-wider text-cl-text-secondary mb-2">
                  Elements (28)
                </h2>
                <div className="relative">
                  <Search className="h-3.5 w-3.5 text-cl-text-secondary absolute left-2.5 top-2.5" />
                  <input
                    type="text"
                    placeholder="Search elements…"
                    value={elementSearch}
                    onChange={(e) => setElementSearch(e.target.value)}
                    className="w-full h-8 pl-8 pr-2.5 rounded-md border border-cl-border bg-cl-bg text-xs text-cl-text-primary focus:outline-none focus:ring-1 focus:ring-cl-primary"
                  />
                </div>
              </div>
              <div className="flex-1 overflow-y-auto p-3 space-y-4">
                {ELEMENT_PALETTE_CATEGORIES.map((cat) => {
                  const items = ELEMENT_PALETTE.filter(
                    (item) =>
                      item.category === cat.id &&
                      (!elementSearch.trim() ||
                        item.label.toLowerCase().includes(elementSearch.toLowerCase()) ||
                        item.description.toLowerCase().includes(elementSearch.toLowerCase()))
                  );
                  if (items.length === 0) return null;
                  return (
                    <div key={cat.id}>
                      <h3 className="text-[11px] font-semibold text-cl-text-secondary mb-2">
                        {cat.label}
                      </h3>
                      <div className="grid grid-cols-2 gap-1.5">
                        {items.map((el) => (
                          <button
                            key={el.type}
                            type="button"
                            draggable={canEdit}
                            onDragStart={(e) =>
                              setWebStudioDragData(e.dataTransfer, {
                                kind: 'element',
                                elementType: el.type,
                                label: el.label,
                              })
                            }
                            onDragEnd={() => clearWebStudioDragFallback()}
                            onClick={() => {
                              if (!canEdit) return;
                              const node = createElementNode(el.type, {
                                x: 80 + ((activePage.nodes.length * 24) % 160),
                                y: Math.min(getNextSectionY(), 240 + activePage.nodes.length * 40),
                              });
                              insertNode(node, null);
                            }}
                            title={el.description}
                            data-ws-palette-element={el.type}
                            className="flex flex-col items-start gap-1 rounded-lg border border-cl-border bg-cl-bg px-2.5 py-2 text-left hover:border-cl-primary/50 hover:bg-cl-primary-10/40 cursor-grab active:cursor-grabbing transition-colors"
                          >
                            <span className="text-xs font-medium text-cl-text-primary">
                              {el.label}
                            </span>
                            <span className="text-[10px] text-cl-text-secondary line-clamp-1">
                              {el.description}
                            </span>
                          </button>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {sidebarTab === 'sections' && (
            <div className="flex flex-col h-full">
              <div className="p-3 border-b border-cl-border space-y-2">
                <h2 className="text-xs font-semibold uppercase tracking-wider text-cl-text-secondary">
                  Ready-Made Sections ({SECTION_LIBRARY.length})
                </h2>
                <select
                  aria-label="Filter Section Category"
                  value={sectionCategory}
                  onChange={(e) => setSectionCategory(e.target.value)}
                  className="w-full h-8 rounded-md border border-cl-border bg-cl-bg px-2 text-xs text-cl-text-primary"
                >
                  <option value="all">All 16 Section Categories</option>
                  {SECTION_CATEGORIES.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex-1 overflow-y-auto p-3 space-y-2.5">
                {SECTION_LIBRARY.filter(
                  (s) => sectionCategory === 'all' || s.category === sectionCategory
                ).map((sec) => (
                  <div
                    key={sec.id}
                    draggable={canEdit}
                    onDragStart={(e) =>
                      setWebStudioDragData(e.dataTransfer, {
                        kind: 'section',
                        sectionId: sec.id,
                        name: sec.name,
                      })
                    }
                    onDragEnd={() => clearWebStudioDragFallback()}
                    className="rounded-xl border border-cl-border bg-cl-bg p-3 hover:border-cl-primary/50 transition-colors cursor-grab active:cursor-grabbing"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className="inline-block rounded bg-cl-primary-10 px-1.5 py-0.5 text-[10px] font-semibold text-cl-primary-deep mb-1">
                          {sec.variation}
                        </span>
                        <h3 className="text-xs font-semibold text-cl-text-primary">{sec.name}</h3>
                        <p className="text-[11px] text-cl-text-secondary mt-0.5">{sec.description}</p>
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={!canEdit}
                      onClick={() => insertNode(sec.build(getNextSectionY()), null)}
                      className="mt-2.5 w-full h-7 rounded-md border border-cl-border bg-cl-surface text-[11px] font-medium text-cl-text-primary hover:bg-cl-primary-10/60 cursor-pointer"
                    >
                      + Insert Section
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {sidebarTab === 'templates' && (
            <div className="flex flex-col h-full">
              <div className="p-3 border-b border-cl-border space-y-2">
                <h2 className="text-xs font-semibold uppercase tracking-wider text-cl-text-secondary">
                  Starter Templates ({STARTER_TEMPLATES.length})
                </h2>
                <select
                  aria-label="Filter Template Category"
                  value={templateCategory}
                  onChange={(e) => setTemplateCategory(e.target.value)}
                  className="w-full h-8 rounded-md border border-cl-border bg-cl-bg px-2 text-xs text-cl-text-primary"
                >
                  <option value="all">All 11 Categories</option>
                  {TEMPLATE_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex-1 overflow-y-auto p-3 space-y-2.5">
                {STARTER_TEMPLATES.filter(
                  (t) => templateCategory === 'all' || t.category === templateCategory
                ).map((tpl) => {
                  const confirming = pendingTemplateId === tpl.id;
                  return (
                    <div
                      key={tpl.id}
                      className="rounded-xl border border-cl-border bg-cl-bg p-3 space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold text-white"
                          style={{ backgroundColor: tpl.accentColor }}
                        >
                          <Sparkles className="h-2.5 w-2.5" />
                          {tpl.category}
                        </span>
                      </div>
                      <h3 className="text-xs font-semibold text-cl-text-primary">{tpl.name}</h3>
                      <p className="text-[11px] text-cl-text-secondary">{tpl.tagline}</p>
                      {confirming ? (
                        <div className="rounded-lg border border-amber-300 bg-amber-50 p-2 space-y-1.5">
                          <p className="text-[11px] text-amber-900">
                            Replace current pages with this starter template? (Undoable with Ctrl+Z)
                          </p>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => applyTemplateById(tpl.id)}
                              className="flex-1 h-7 rounded bg-cl-primary-solid text-white text-[11px] font-medium cursor-pointer"
                            >
                              Apply Template
                            </button>
                            <button
                              type="button"
                              onClick={() => setPendingTemplateId(null)}
                              className="h-7 px-2 rounded border border-cl-border bg-cl-surface text-cl-text-primary text-[11px] cursor-pointer"
                            >
                              Cancel
                            </button>
                          </div>
                        </div>
                      ) : (
                        <button
                          type="button"
                          disabled={!canEdit}
                          onClick={() => {
                            if (activePage.nodes.length === 0) {
                              applyTemplateById(tpl.id);
                            } else {
                              setPendingTemplateId(tpl.id);
                            }
                          }}
                          className="w-full h-7 rounded-md bg-cl-primary-10 text-cl-primary-deep hover:bg-cl-primary-20 text-[11px] font-semibold cursor-pointer"
                        >
                          Use Template
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {(sidebarTab === 'assets' ||
            sidebarTab === 'pages' ||
            sidebarTab === 'layers' ||
            sidebarTab === 'components') && <SidebarManageTabs tab={sidebarTab} />}
        </div>
      )}
    </aside>
  );
}
