'use client';

import { useState } from 'react';
import { History } from 'lucide-react';
import type { WebStudioProject } from '@/lib/types/webstudio';
import { CanvasViewport } from './CanvasViewport';
import { LeftSidebar } from './LeftSidebar';
import { ExportModal, PreviewModal } from './PreviewExportModals';
import { PropertiesInspector } from './PropertiesInspector';
import {
  DesignSystemModal,
  GlobalSiteSettingsModal,
  VersionHistoryModal,
} from './StudioModals';
import { TopToolbar } from './TopToolbar';
import { WebStudioProvider, useWebStudio } from './WebStudioContext';

function EditorWorkspaceInner({ onExitToHub }: { onExitToHub: () => void }) {
  const { draftRecovery, restoreDraftRecovery, dismissDraftRecovery } = useWebStudio();

  const [previewOpen, setPreviewOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [designOpen, setDesignOpen] = useState(false);
  const [versionsOpen, setVersionsOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);

  return (
    <div className="h-screen w-screen flex flex-col overflow-hidden bg-cl-bg text-cl-text-primary">
      <TopToolbar
        onExitToHub={onExitToHub}
        onOpenPreview={() => setPreviewOpen(true)}
        onOpenExport={() => setExportOpen(true)}
        onOpenDesignSystem={() => setDesignOpen(true)}
        onOpenVersions={() => setVersionsOpen(true)}
        onOpenSiteSettings={() => setSettingsOpen(true)}
      />

      {draftRecovery && (
        <div className="shrink-0 bg-amber-50 border-b border-amber-200 px-4 py-1.5 flex items-center justify-between text-xs text-amber-900">
          <div className="flex items-center gap-2">
            <History className="h-3.5 w-3.5 text-amber-700" />
            <span>
              A newer local autosave draft from{' '}
              <strong>{new Date(draftRecovery.savedAt).toLocaleTimeString()}</strong> was found.
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={restoreDraftRecovery}
              className="rounded bg-amber-600 px-2.5 py-0.5 text-[11px] font-semibold text-white cursor-pointer"
            >
              Restore Draft
            </button>
            <button
              type="button"
              onClick={dismissDraftRecovery}
              className="rounded border border-amber-300 bg-white px-2 py-0.5 text-[11px] cursor-pointer"
            >
              Discard
            </button>
          </div>
        </div>
      )}

      <div className="flex-1 flex min-h-0 overflow-hidden">
        <LeftSidebar />
        <CanvasViewport />
        <PropertiesInspector />
      </div>

      <PreviewModal open={previewOpen} onClose={() => setPreviewOpen(false)} />
      <ExportModal open={exportOpen} onClose={() => setExportOpen(false)} />
      <DesignSystemModal open={designOpen} onClose={() => setDesignOpen(false)} />
      <VersionHistoryModal open={versionsOpen} onClose={() => setVersionsOpen(false)} />
      <GlobalSiteSettingsModal open={settingsOpen} onClose={() => setSettingsOpen(false)} />
    </div>
  );
}

export function EditorShell({
  project,
  onExitToHub,
  onProjectSaved,
}: {
  project: WebStudioProject;
  onExitToHub: () => void;
  onProjectSaved?: (updated: Partial<WebStudioProject> & { id: string }) => void;
}) {
  return (
    <WebStudioProvider initialProject={project} onProjectSaved={onProjectSaved}>
      <EditorWorkspaceInner onExitToHub={onExitToHub} />
    </WebStudioProvider>
  );
}
