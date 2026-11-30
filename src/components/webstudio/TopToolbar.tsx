'use client';

import { useState } from 'react';
import {
  ArrowLeft,
  Check,
  ChevronDown,
  ClipboardPaste,
  Copy,
  CopyPlus,
  Download,
  Eye,
  History,
  Laptop,
  Loader2,
  Monitor,
  Palette,
  Redo2,
  Save,
  Settings,
  Smartphone,
  Tablet,
  Undo2,
  AlertCircle,
} from 'lucide-react';
import { BrandLogo } from '@/components/ui/brand-logo';
import { Button } from '@/components/ui/button';
import { WEBSTUDIO_BREAKPOINTS, type BreakpointId } from '@/lib/types/webstudio';
import { useWebStudio } from './WebStudioContext';

interface TopToolbarProps {
  onExitToHub: () => void;
  onOpenPreview: () => void;
  onOpenExport: () => void;
  onOpenDesignSystem: () => void;
  onOpenVersions: () => void;
  onOpenSiteSettings: () => void;
}

const BP_ICONS: Record<BreakpointId, typeof Monitor> = {
  desktop: Monitor,
  laptop: Laptop,
  tablet: Tablet,
  mobile_landscape: Smartphone,
  mobile_portrait: Smartphone,
};

export function TopToolbar({
  onExitToHub,
  onOpenPreview,
  onOpenExport,
  onOpenDesignSystem,
  onOpenVersions,
  onOpenSiteSettings,
}: TopToolbarProps) {
  const {
    projectName,
    renameProject,
    snapshot,
    activePage,
    switchPage,
    saveStatus,
    manualSave,
    canUndo,
    canRedo,
    undo,
    redo,
    selectedIds,
    copySelected,
    pasteClipboard,
    hasClipboard,
    duplicateSelected,
    breakpoint,
    setBreakpoint,
    zoom,
    setZoom,
    canEdit,
  } = useWebStudio();

  const [moreOpen, setMoreOpen] = useState(false);

  return (
    <header className="h-12 shrink-0 border-b border-cl-border bg-cl-surface px-3 flex items-center justify-between gap-2 z-30">
      {/* Left: Brand, Exit, Project Name, Page Pill, Save Status */}
      <div className="flex items-center gap-2 min-w-0">
        <button
          type="button"
          onClick={onExitToHub}
          title="Back to WebStudio Projects"
          className="inline-flex items-center gap-1.5 rounded-lg border border-cl-border px-2 py-1 text-xs font-medium text-cl-text-secondary hover:text-cl-text-primary hover:bg-cl-primary-10/60 cursor-pointer shrink-0"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <BrandLogo size={18} />
          <span className="hidden lg:inline font-semibold text-cl-text-primary">WebStudio</span>
        </button>

        <input
          type="text"
          aria-label="Website project name"
          value={projectName}
          disabled={!canEdit}
          onChange={(e) => renameProject(e.target.value)}
          className="h-7 w-36 sm:w-44 rounded-md border border-transparent bg-transparent px-2 text-xs font-semibold text-cl-text-primary hover:border-cl-border focus:border-cl-primary focus:bg-cl-surface focus:outline-none truncate"
        />

        {/* Quick Current Page Switcher */}
        <div className="hidden md:flex items-center gap-1 rounded-md border border-cl-border bg-cl-bg px-2 h-7 text-xs">
          <span className="text-[10px] uppercase tracking-wider text-cl-text-secondary font-medium">
            Page:
          </span>
          <select
            aria-label="Current Page"
            value={activePage.id}
            onChange={(e) => switchPage(e.target.value)}
            className="bg-transparent font-medium text-cl-text-primary focus:outline-none cursor-pointer max-w-[120px]"
          >
            {snapshot.pages.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} ({p.slug})
              </option>
            ))}
          </select>
        </div>

        {/* Save Status */}
        <button
          type="button"
          onClick={() => void manualSave()}
          disabled={!canEdit || saveStatus === 'saving'}
          title="Save Project (Ctrl+S)"
          className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium text-cl-text-secondary hover:bg-cl-primary-10/60 cursor-pointer shrink-0"
        >
          {saveStatus === 'saving' ? (
            <>
              <Loader2 className="h-3 w-3 animate-spin text-cl-primary-deep" />
              <span className="hidden sm:inline">Saving…</span>
            </>
          ) : saveStatus === 'error' ? (
            <>
              <AlertCircle className="h-3 w-3 text-cl-error" />
              <span className="hidden sm:inline text-cl-error">Save error</span>
            </>
          ) : saveStatus === 'unsaved' ? (
            <>
              <Save className="h-3 w-3 text-amber-600" />
              <span className="hidden sm:inline text-amber-700">Unsaved</span>
            </>
          ) : (
            <>
              <Check className="h-3 w-3 text-emerald-600" />
              <span className="hidden sm:inline text-emerald-700">Saved</span>
            </>
          )}
        </button>
      </div>

      {/* Center: History, Clipboard, Breakpoints, Zoom */}
      <div className="flex items-center gap-1 overflow-x-auto">
        <div className="flex items-center rounded-md border border-cl-border bg-cl-bg p-0.5">
          <button
            type="button"
            onClick={undo}
            disabled={!canUndo}
            title="Undo (Ctrl+Z)"
            aria-label="Undo"
            className="p-1.5 rounded hover:bg-cl-surface disabled:opacity-35 cursor-pointer"
          >
            <Undo2 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={redo}
            disabled={!canRedo}
            title="Redo (Ctrl+Y / Ctrl+Shift+Z)"
            aria-label="Redo"
            className="p-1.5 rounded hover:bg-cl-surface disabled:opacity-35 cursor-pointer"
          >
            <Redo2 className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="hidden sm:flex items-center rounded-md border border-cl-border bg-cl-bg p-0.5">
          <button
            type="button"
            onClick={copySelected}
            disabled={selectedIds.length === 0}
            title="Copy (Ctrl+C)"
            aria-label="Copy"
            className="p-1.5 rounded hover:bg-cl-surface disabled:opacity-35 cursor-pointer"
          >
            <Copy className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={pasteClipboard}
            disabled={!hasClipboard || !canEdit}
            title="Paste (Ctrl+V)"
            aria-label="Paste"
            className="p-1.5 rounded hover:bg-cl-surface disabled:opacity-35 cursor-pointer"
          >
            <ClipboardPaste className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={duplicateSelected}
            disabled={selectedIds.length === 0 || !canEdit}
            title="Duplicate (Ctrl+D)"
            aria-label="Duplicate"
            className="p-1.5 rounded hover:bg-cl-surface disabled:opacity-35 cursor-pointer"
          >
            <CopyPlus className="h-3.5 w-3.5" />
          </button>
        </div>

        {/* 5 Device Viewports */}
        <div
          className="flex items-center rounded-md border border-cl-border bg-cl-bg p-0.5"
          role="group"
          aria-label="Device viewport selector"
        >
          {WEBSTUDIO_BREAKPOINTS.map((bp) => {
            const Icon = BP_ICONS[bp.id];
            const active = breakpoint === bp.id;
            return (
              <button
                key={bp.id}
                type="button"
                onClick={() => setBreakpoint(bp.id)}
                title={`${bp.label} (${bp.width}px)`}
                aria-label={bp.label}
                aria-pressed={active}
                className={`inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] font-medium cursor-pointer transition-colors ${
                  active
                    ? 'bg-cl-primary-solid text-white shadow-sm'
                    : 'text-cl-text-secondary hover:text-cl-text-primary'
                }`}
              >
                <Icon className={`h-3.5 w-3.5 ${bp.id === 'mobile_landscape' ? 'rotate-90' : ''}`} />
                <span className="hidden xl:inline">{bp.shortLabel}</span>
              </button>
            );
          })}
        </div>

        {/* Zoom Selector */}
        <select
          aria-label="Canvas Zoom"
          value={String(Math.round(zoom * 100))}
          onChange={(e) => setZoom(Number(e.target.value) / 100)}
          className="hidden lg:block h-7 rounded-md border border-cl-border bg-cl-bg px-1.5 text-[11px] font-mono text-cl-text-primary cursor-pointer"
        >
          <option value="50">50%</option>
          <option value="75">75%</option>
          <option value="85">85%</option>
          <option value="100">100%</option>
          <option value="125">125%</option>
          <option value="150">150%</option>
        </select>
      </div>

      {/* Right: Preview, Export Project, More Settings */}
      <div className="flex items-center gap-1.5 shrink-0">
        <Button
          size="sm"
          variant="outline"
          icon={<Eye className="h-3.5 w-3.5" />}
          onClick={onOpenPreview}
          className="h-8 px-2.5 text-xs"
        >
          Preview
        </Button>

        <Button
          size="sm"
          variant="primary"
          icon={<Download className="h-3.5 w-3.5" />}
          onClick={onOpenExport}
          className="h-8 px-3 text-xs"
        >
          Export
        </Button>

        <div className="relative">
          <button
            type="button"
            onClick={() => setMoreOpen((v) => !v)}
            aria-label="More settings"
            className="inline-flex items-center gap-1 h-8 rounded-md border border-cl-border bg-cl-surface px-2 text-xs font-medium text-cl-text-secondary hover:text-cl-text-primary hover:bg-cl-primary-10/50 cursor-pointer"
          >
            <Settings className="h-3.5 w-3.5" />
            <ChevronDown className="h-3 w-3" />
          </button>

          {moreOpen && (
            <>
              <div
                className="fixed inset-0 z-40"
                onClick={() => setMoreOpen(false)}
              />
              <div className="absolute right-0 mt-1.5 w-56 rounded-xl border border-cl-border bg-cl-surface p-1.5 shadow-xl z-50 text-xs">
                <button
                  type="button"
                  onClick={() => {
                    setMoreOpen(false);
                    onOpenDesignSystem();
                  }}
                  className="w-full flex items-center gap-2 rounded-lg px-2.5 py-2 text-left text-cl-text-primary hover:bg-cl-primary-10/60 cursor-pointer"
                >
                  <Palette className="h-3.5 w-3.5 text-cl-primary-deep" />
                  Design System & Fonts
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMoreOpen(false);
                    onOpenVersions();
                  }}
                  className="w-full flex items-center gap-2 rounded-lg px-2.5 py-2 text-left text-cl-text-primary hover:bg-cl-primary-10/60 cursor-pointer"
                >
                  <History className="h-3.5 w-3.5 text-cl-primary-deep" />
                  Version History & Snapshots
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMoreOpen(false);
                    onOpenSiteSettings();
                  }}
                  className="w-full flex items-center gap-2 rounded-lg px-2.5 py-2 text-left text-cl-text-primary hover:bg-cl-primary-10/60 cursor-pointer"
                >
                  <Settings className="h-3.5 w-3.5 text-cl-primary-deep" />
                  Global Site & Header/Footer
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
