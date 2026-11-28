'use client';

import { useState } from 'react';
import { History, Palette, Plus, RotateCcw, Settings, Trash2 } from 'lucide-react';
import { Dialog } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { makeNodeId } from '@/lib/webstudio/history-manager';
import { useWebStudio } from './WebStudioContext';

export function DesignSystemModal({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const { snapshot, updateDesignSystem, canEdit } = useWebStudio();
  const ds = snapshot.designSystem;

  const [newColorName, setNewColorName] = useState('');
  const [newColorValue, setNewColorValue] = useState('#433bff');
  const [fontFamily, setFontFamily] = useState('');
  const [fontUrl, setFontUrl] = useState('');

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Global Design System & Custom Fonts"
      description="Manage reusable brand colors, gradients, typography presets, and Google/custom font families."
      maxWidth="lg"
    >
      <div className="space-y-5 max-h-[65vh] overflow-y-auto pr-1 text-xs">
        {/* Colors */}
        <div>
          <h3 className="font-semibold text-cl-text-primary flex items-center gap-1.5 mb-2">
            <Palette className="h-3.5 w-3.5 text-cl-primary-deep" /> Color Tokens
          </h3>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mb-2">
            {ds.colors.map((c) => (
              <div
                key={c.id}
                className="flex items-center justify-between gap-1.5 rounded-lg border border-cl-border bg-cl-bg p-1.5"
              >
                <div className="flex items-center gap-1.5 min-w-0">
                  <span
                    className="h-4 w-4 rounded-full border border-slate-300 shrink-0"
                    style={{ backgroundColor: c.value }}
                  />
                  <span className="truncate text-[11px] font-medium">{c.name}</span>
                </div>
                {canEdit && ds.colors.length > 2 && (
                  <button
                    type="button"
                    onClick={() =>
                      updateDesignSystem((prev) => ({
                        ...prev,
                        colors: prev.colors.filter((item) => item.id !== c.id),
                      }))
                    }
                    className="text-cl-text-secondary hover:text-cl-error cursor-pointer"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                )}
              </div>
            ))}
          </div>

          {canEdit && (
            <div className="flex items-center gap-2">
              <input
                type="color"
                aria-label="New Token Color"
                value={newColorValue}
                onChange={(e) => setNewColorValue(e.target.value)}
                className="h-8 w-10 rounded border border-cl-border cursor-pointer"
              />
              <input
                type="text"
                placeholder="Token name (e.g. Coral CTA)"
                value={newColorName}
                onChange={(e) => setNewColorName(e.target.value)}
                className="flex-1 h-8 rounded-md border border-cl-border bg-cl-bg px-2 text-xs"
              />
              <Button
                size="sm"
                variant="secondary"
                disabled={!newColorName.trim()}
                icon={<Plus className="h-3.5 w-3.5" />}
                onClick={() => {
                  updateDesignSystem((prev) => ({
                    ...prev,
                    colors: [
                      ...prev.colors,
                      { id: makeNodeId('clr'), name: newColorName.trim(), value: newColorValue },
                    ],
                  }));
                  setNewColorName('');
                }}
              >
                Add Color
              </Button>
            </div>
          )}
        </div>

        {/* Custom Fonts */}
        <div className="pt-3 border-t border-cl-border">
          <h3 className="font-semibold text-cl-text-primary mb-2">
            Typography & Custom Fonts
          </h3>
          <div className="space-y-1.5 mb-2.5">
            {ds.customFonts.map((f) => (
              <div
                key={f.id}
                className="flex items-center justify-between rounded-lg border border-cl-border bg-cl-bg px-2.5 py-1.5"
              >
                <div>
                  <span className="font-semibold text-cl-text-primary">{f.family}</span>
                  <span className="ml-2 text-[10px] text-cl-text-secondary uppercase">
                    {f.format}
                  </span>
                </div>
                {canEdit && ds.customFonts.length > 1 && (
                  <button
                    type="button"
                    onClick={() =>
                      updateDesignSystem((prev) => ({
                        ...prev,
                        customFonts: prev.customFonts.filter((x) => x.id !== f.id),
                      }))
                    }
                    className="text-cl-text-secondary hover:text-cl-error cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            ))}
          </div>

          {canEdit && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <input
                type="text"
                placeholder="Font Family (e.g. Space Grotesk)"
                value={fontFamily}
                onChange={(e) => setFontFamily(e.target.value)}
                className="h-8 rounded-md border border-cl-border bg-cl-bg px-2 text-xs"
              />
              <input
                type="text"
                placeholder="Google Fonts CSS URL (optional)"
                value={fontUrl}
                onChange={(e) => setFontUrl(e.target.value)}
                className="h-8 rounded-md border border-cl-border bg-cl-bg px-2 text-xs"
              />
              <Button
                size="sm"
                variant="secondary"
                disabled={!fontFamily.trim()}
                onClick={() => {
                  const fam = fontFamily.trim();
                  const defaultCss = `https://fonts.googleapis.com/css2?family=${encodeURIComponent(fam).replace(/%20/g, '+')}:wght@400;600;700&display=swap`;
                  updateDesignSystem((prev) => ({
                    ...prev,
                    customFonts: [
                      ...prev.customFonts,
                      {
                        id: makeNodeId('fnt'),
                        family: fam,
                        sourceUrl: fontUrl.trim() || defaultCss,
                        format: 'google_css',
                      },
                    ],
                  }));
                  setFontFamily('');
                  setFontUrl('');
                }}
              >
                Add Font
              </Button>
            </div>
          )}
        </div>
      </div>
    </Dialog>
  );
}

export function VersionHistoryModal({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const { versions, loadingVersions, saveNamedVersion, restoreVersion, canEdit } = useWebStudio();
  const [label, setLabel] = useState('');
  const [saving, setSaving] = useState(false);

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Version History & Named Snapshots"
      description="Create Spark-compatible milestone snapshots and restore earlier website designs anytime."
      maxWidth="lg"
    >
      <div className="space-y-4 text-xs">
        {canEdit && (
          <div className="flex gap-2">
            <input
              type="text"
              placeholder="Milestone label (e.g. Hero v2 approved)"
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              className="flex-1 h-8 rounded-md border border-cl-border bg-cl-bg px-2.5 text-xs"
            />
            <Button
              size="sm"
              loading={saving}
              disabled={!label.trim()}
              onClick={async () => {
                setSaving(true);
                try {
                  await saveNamedVersion(label);
                  setLabel('');
                } finally {
                  setSaving(false);
                }
              }}
            >
              Save Snapshot
            </Button>
          </div>
        )}

        <div className="max-h-72 overflow-y-auto space-y-2">
          {loadingVersions && <p className="text-cl-text-secondary">Loading snapshots…</p>}
          {!loadingVersions && versions.length === 0 && (
            <div className="rounded-lg border border-dashed border-cl-border p-4 text-center text-cl-text-secondary">
              <History className="h-5 w-5 mx-auto mb-1 opacity-60" />
              No saved snapshots yet. Create one above before major redesigns.
            </div>
          )}
          {versions.map((v) => (
            <div
              key={v.id}
              className="flex items-center justify-between rounded-xl border border-cl-border bg-cl-bg p-2.5"
            >
              <div>
                <p className="font-semibold text-cl-text-primary">{v.label}</p>
                <p className="text-[11px] text-cl-text-secondary">
                  {v.summary} · {v.createdAt.toLocaleString()}
                </p>
              </div>
              {canEdit && (
                <Button
                  size="sm"
                  variant="outline"
                  icon={<RotateCcw className="h-3 w-3" />}
                  onClick={() => {
                    restoreVersion(v);
                    onClose();
                  }}
                >
                  Restore
                </Button>
              )}
            </div>
          ))}
        </div>
      </div>
    </Dialog>
  );
}

export function GlobalSiteSettingsModal({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const { snapshot, updateGlobalSettings, canEdit } = useWebStudio();
  const gs = snapshot.globalSettings;

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Global Website Settings"
      description="Configure site title, favicon URL, and global shared header/footer components."
      maxWidth="md"
    >
      <div className="space-y-3 text-xs">
        <div>
          <label className="block font-medium text-cl-text-secondary mb-1">
            Site Title
          </label>
          <input
            type="text"
            disabled={!canEdit}
            value={gs.siteTitle}
            onChange={(e) => updateGlobalSettings({ siteTitle: e.target.value })}
            className="w-full h-8 rounded-md border border-cl-border bg-cl-bg px-2.5 text-xs"
          />
        </div>

        <div>
          <label className="block font-medium text-cl-text-secondary mb-1">
            Favicon URL (optional)
          </label>
          <input
            type="text"
            disabled={!canEdit}
            placeholder="https://... or ./assets/favicon.png"
            value={gs.faviconUrl ?? ''}
            onChange={(e) => updateGlobalSettings({ faviconUrl: e.target.value })}
            className="w-full h-8 rounded-md border border-cl-border bg-cl-bg px-2.5 text-xs"
          />
        </div>

        <div>
          <label className="block font-medium text-cl-text-secondary mb-1">
            Shared Header Component (exported pages fallback)
          </label>
          <select
            disabled={!canEdit}
            value={gs.sharedHeaderComponentId ?? ''}
            onChange={(e) =>
              updateGlobalSettings({ sharedHeaderComponentId: e.target.value || null })
            }
            className="w-full h-8 rounded-md border border-cl-border bg-cl-bg px-2 text-xs"
          >
            <option value="">None (Per-page header)</option>
            {snapshot.components.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>

        <div className="pt-2 flex justify-end">
          <Button size="sm" icon={<Settings className="h-3.5 w-3.5" />} onClick={onClose}>
            Done
          </Button>
        </div>
      </div>
    </Dialog>
  );
}
