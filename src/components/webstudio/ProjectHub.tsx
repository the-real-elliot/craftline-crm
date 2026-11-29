'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
  CopyPlus,
  ExternalLink,
  FolderUp,
  Globe,
  Layout,
  Plus,
  Search,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { PlatformShell } from '@/components/layout/platform-shell';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Dialog } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { EmptyState } from '@/components/feedback/empty-state';
import { ErrorState } from '@/components/feedback/error-state';
import { LoadingScreen } from '@/components/feedback/loading-screen';
import { useToast } from '@/components/feedback/toast';
import { useAuth } from '@/lib/hooks/use-auth';
import { useWorkspace } from '@/lib/hooks/use-workspace';
import { usePermissions } from '@/lib/hooks/use-permissions';
import { ROUTES } from '@/lib/constants/routes';
import type { WebStudioProject } from '@/lib/types/webstudio';
import { STARTER_TEMPLATES, TEMPLATE_CATEGORIES } from '@/lib/webstudio/catalog-templates';
import {
  createWebStudioProject,
  deleteWebStudioProject,
  duplicateWebStudioProject,
  getWorkspaceWebStudioProjects,
} from '@/lib/services/webstudio-service';
import { deserializeSnapshot } from '@/lib/webstudio/project-serializer';

export function ProjectHub({
  onOpenProject,
}: {
  onOpenProject: (project: WebStudioProject) => void;
}) {
  const { user } = useAuth();
  const { currentWorkspace, currentOrganization } = useWorkspace();
  const { can } = usePermissions();
  const { addToast } = useToast();

  const workspaceId = currentWorkspace?.id ?? '';
  const orgId = currentOrganization?.id ?? '';
  const canCreate = can('records:create');
  const canDelete = can('records:delete');

  const [loadedState, setLoadedState] = useState<{
    workspaceId: string;
    items: WebStudioProject[];
    error: string | null;
  } | null>(null);
  const [search, setSearch] = useState('');
  const [createOpen, setCreateOpen] = useState(false);
  const [newName, setNewName] = useState('');
  const [newDescription, setNewDescription] = useState('');
  const [selectedTemplateId, setSelectedTemplateId] = useState<string>('blank');
  const [templateCat, setTemplateCat] = useState<string>('all');
  const [creating, setCreating] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<WebStudioProject | null>(null);
  const importInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!workspaceId) return;
    let active = true;
    getWorkspaceWebStudioProjects(workspaceId)
      .then((items) => {
        if (active) setLoadedState({ workspaceId, items, error: null });
      })
      .catch((err) => {
        if (active) {
          setLoadedState({
            workspaceId,
            items: [],
            error: err instanceof Error ? err.message : 'Unable to load website projects.',
          });
        }
      });
    return () => {
      active = false;
    };
  }, [workspaceId]);

  const loading = Boolean(workspaceId && loadedState?.workspaceId !== workspaceId);
  const loadError = loadedState?.workspaceId === workspaceId ? loadedState.error : null;
  const projects = useMemo(
    () => (loadedState?.workspaceId === workspaceId ? loadedState.items : []),
    [loadedState, workspaceId]
  );

  const filteredProjects = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return projects;
    return projects.filter(
      (p) =>
        p.name.toLowerCase().includes(q) || p.description.toLowerCase().includes(q)
    );
  }, [projects, search]);

  async function handleCreateWebsite() {
    if (!user?.uid || !workspaceId || !orgId) return;
    const tpl =
      selectedTemplateId === 'blank'
        ? null
        : STARTER_TEMPLATES.find((t) => t.id === selectedTemplateId) ?? null;
    const resolvedName =
      newName.trim() || (tpl ? `${tpl.name} Site` : 'Untitled Website');

    setCreating(true);
    try {
      const created = await createWebStudioProject({
        organizationId: orgId,
        workspaceId,
        createdBy: user.uid,
        name: resolvedName,
        description: newDescription.trim() || (tpl ? tpl.tagline : 'Custom website built in Craftline WebStudio'),
        templateId: tpl?.id ?? null,
        initialSnapshot: tpl ? tpl.buildSnapshot() : undefined,
      });
      setLoadedState((prev) => ({
        workspaceId,
        items: [created, ...(prev?.workspaceId === workspaceId ? prev.items : [])],
        error: null,
      }));
      setCreateOpen(false);
      setNewName('');
      setNewDescription('');
      setSelectedTemplateId('blank');
      addToast('success', `Website "${created.name}" created.`);
      onOpenProject(created);
    } catch (err) {
      addToast('error', err instanceof Error ? err.message : 'Unable to create website.');
    } finally {
      setCreating(false);
    }
  }

  async function handleImportJson(file: File) {
    if (!user?.uid || !workspaceId || !orgId) return;
    try {
      const raw = await file.text();
      const snapshot = deserializeSnapshot(raw);
      const created = await createWebStudioProject({
        organizationId: orgId,
        workspaceId,
        createdBy: user.uid,
        name: snapshot.globalSettings.siteTitle || file.name.replace(/\.json$/i, ''),
        description: 'Imported from WebStudio project.json',
        initialSnapshot: snapshot,
      });
      setLoadedState((prev) => ({
        workspaceId,
        items: [created, ...(prev?.workspaceId === workspaceId ? prev.items : [])],
        error: null,
      }));
      addToast('success', `Imported "${created.name}".`);
      onOpenProject(created);
    } catch {
      addToast('error', 'Invalid project.json file.');
    }
  }

  return (
    <PlatformShell>
      <div className="max-w-6xl mx-auto space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-1.5 rounded-full bg-cl-primary-10 px-2.5 py-0.5 text-xs font-semibold text-cl-primary-deep mb-2">
              <Layout className="h-3.5 w-3.5" />
              Craftline WebStudio — Visual Website Builder
            </div>
            <h1 className="text-2xl font-bold tracking-tight text-cl-text-primary">
              Website Projects
            </h1>
            <p className="text-sm text-cl-text-secondary mt-0.5">
              Design responsive multi-page websites with freeform canvas controls, Flex/Grid layouts, interactive animations, and clean HTML/CSS/JS ZIP export.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <Link
              href={ROUTES.WEBSTUDIO.DOMAINS}
              className="inline-flex items-center justify-center h-9 px-4 text-sm gap-2 font-medium rounded-[var(--cl-radius-md)] border border-cl-border bg-cl-surface text-cl-text-primary shadow-cl-sm hover:bg-cl-primary-10/60 hover:border-cl-primary/40 transition-colors"
            >
              <Globe className="h-4 w-4" />
              Manage Domains
            </Link>
            {canCreate && (
              <div className="flex items-center gap-2 shrink-0">
                <Button
                  variant="outline"
                  size="md"
                  icon={<FolderUp className="h-4 w-4" />}
                  onClick={() => importInputRef.current?.click()}
                >
                  Import JSON
                </Button>
              <input
                ref={importInputRef}
                type="file"
                accept="application/json,.json"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  e.target.value = '';
                  if (file) void handleImportJson(file);
                }}
              />
              <Button
                variant="primary"
                size="md"
                icon={<Plus className="h-4 w-4" />}
                onClick={() => setCreateOpen(true)}
              >
                New Website
              </Button>
            </div>
          )}
          </div>
        </div>

        {/* Filter Bar */}
        <div className="flex items-center gap-3">
          <div className="relative flex-1 max-w-sm">
            <Search className="h-4 w-4 text-cl-text-secondary absolute left-3 top-2.5" />
            <input
              type="text"
              placeholder="Search website projects…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full h-9 pl-9 pr-3 rounded-[var(--cl-radius-md)] border border-cl-border bg-cl-surface text-sm text-cl-text-primary"
            />
          </div>
        </div>

        {loading ? (
          <LoadingScreen message="Loading WebStudio projects…" />
        ) : loadError ? (
          <Card padding="lg">
            <ErrorState
              title="Unable to load WebStudio projects"
              message={loadError}
              onRetry={() => window.location.reload()}
            />
          </Card>
        ) : filteredProjects.length === 0 ? (
          <Card padding="lg">
            <EmptyState
              icon={Layout}
              title={search ? 'No matching websites' : 'Create your first visual website'}
              description="Start from a blank Photoshop-style canvas or choose from 11 multi-page starter templates."
              actionLabel={canCreate ? 'New Website' : undefined}
              onAction={canCreate ? () => setCreateOpen(true) : undefined}
            />
          </Card>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredProjects.map((proj) => (
              <Card key={proj.id} className="flex flex-col justify-between gap-4 hover:border-cl-primary/40 transition-colors">
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <h2 className="text-base font-semibold text-cl-text-primary line-clamp-1">
                      {proj.name}
                    </h2>
                    <span className="rounded-full bg-cl-primary-10 px-2 py-0.5 text-[11px] font-medium text-cl-primary-deep shrink-0">
                      {proj.pages.length} page{proj.pages.length === 1 ? '' : 's'}
                    </span>
                  </div>
                  <p className="text-xs text-cl-text-secondary mt-1 line-clamp-2 min-h-[32px]">
                    {proj.description || 'Multi-page website project'}
                  </p>
                  <p className="text-[11px] text-cl-text-secondary mt-3">
                    Updated {proj.updatedAt.toLocaleDateString()} at {proj.updatedAt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                  </p>
                </div>

                <div className="flex items-center justify-between gap-2 pt-3 border-t border-cl-border">
                  <div className="flex items-center gap-1.5">
                    <Button
                      size="sm"
                      variant="primary"
                      icon={<ExternalLink className="h-3.5 w-3.5" />}
                      onClick={() => onOpenProject(proj)}
                    >
                      Open Studio
                    </Button>
                    <Link
                      href={`${ROUTES.WEBSTUDIO.DOMAINS}?websiteId=${encodeURIComponent(proj.id)}`}
                      className="inline-flex items-center justify-center h-8 px-2.5 text-xs gap-1 font-medium rounded-[var(--cl-radius-md)] border border-cl-border bg-cl-surface text-cl-text-secondary hover:text-cl-text-primary hover:bg-cl-primary-10/60 transition-colors"
                    >
                      <Globe className="h-3.5 w-3.5" />
                      Domains
                    </Link>
                  </div>

                  <div className="flex items-center gap-1">
                    {canCreate && (
                      <button
                        type="button"
                        title="Duplicate Website"
                        aria-label={`Duplicate ${proj.name}`}
                        onClick={async () => {
                          if (!user?.uid) return;
                          const dup = await duplicateWebStudioProject(proj, user.uid);
                          setLoadedState((prev) => ({
                            workspaceId,
                            items: [dup, ...(prev?.workspaceId === workspaceId ? prev.items : [])],
                            error: null,
                          }));
                          addToast('success', `Duplicated "${proj.name}".`);
                        }}
                        className="p-1.5 rounded-md border border-cl-border text-cl-text-secondary hover:text-cl-text-primary cursor-pointer"
                      >
                        <CopyPlus className="h-3.5 w-3.5" />
                      </button>
                    )}
                    {canDelete && (
                      <button
                        type="button"
                        title="Delete Website"
                        aria-label={`Delete ${proj.name}`}
                        onClick={() => setDeleteTarget(proj)}
                        className="p-1.5 rounded-md border border-cl-border text-cl-text-secondary hover:text-cl-error hover:border-red-300 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              </Card>
            ))}
          </div>
        )}
      </div>

      {/* Create New Website Modal */}
      <Dialog
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Create New Website"
        description="Start from a blank canvas or launch with an editable multi-page starter template."
        maxWidth="lg"
      >
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input
              label="Website Name"
              placeholder="e.g. Acme Studio Showcase"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
            />
            <Input
              label="Short Description (optional)"
              placeholder="Company marketing & portfolio site"
              value={newDescription}
              onChange={(e) => setNewDescription(e.target.value)}
            />
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <label className="text-xs font-semibold text-cl-text-primary">
                Starting Canvas or Template
              </label>
              <select
                aria-label="Filter starter template category"
                value={templateCat}
                onChange={(e) => setTemplateCat(e.target.value)}
                className="h-7 rounded-md border border-cl-border bg-cl-bg px-2 text-xs"
              >
                <option value="all">All 11 Categories</option>
                {TEMPLATE_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-60 overflow-y-auto pr-1">
              <button
                type="button"
                onClick={() => setSelectedTemplateId('blank')}
                className={`rounded-xl border p-3 text-left cursor-pointer transition-colors ${
                  selectedTemplateId === 'blank'
                    ? 'border-cl-primary bg-cl-primary-10/60'
                    : 'border-cl-border bg-cl-bg hover:border-cl-primary/40'
                }`}
              >
                <div className="text-xs font-semibold text-cl-text-primary">
                  Blank Freeform Canvas
                </div>
                <div className="text-[11px] text-cl-text-secondary mt-0.5">
                  Start completely fresh with full layer & layout control.
                </div>
              </button>

              {STARTER_TEMPLATES.filter(
                (t) => templateCat === 'all' || t.category === templateCat
              ).map((tpl) => (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => setSelectedTemplateId(tpl.id)}
                  className={`rounded-xl border p-3 text-left cursor-pointer transition-colors ${
                    selectedTemplateId === tpl.id
                      ? 'border-cl-primary bg-cl-primary-10/60'
                      : 'border-cl-border bg-cl-bg hover:border-cl-primary/40'
                  }`}
                >
                  <div className="flex items-center gap-1.5 mb-0.5">
                    <span
                      className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-semibold text-white"
                      style={{ backgroundColor: tpl.accentColor }}
                    >
                      <Sparkles className="h-2.5 w-2.5" />
                      {tpl.category}
                    </span>
                  </div>
                  <div className="text-xs font-semibold text-cl-text-primary">
                    {tpl.name}
                  </div>
                  <div className="text-[11px] text-cl-text-secondary mt-0.5 line-clamp-2">
                    {tpl.tagline}
                  </div>
                </button>
              ))}
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-cl-border">
            <Button variant="outline" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" loading={creating} onClick={() => void handleCreateWebsite()}>
              Create & Open Editor
            </Button>
          </div>
        </div>
      </Dialog>

      {/* Safe Delete Confirmation Modal */}
      <Dialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Delete Website Project?"
        description="This permanently removes the project from your workspace."
        maxWidth="sm"
      >
        <div className="space-y-4">
          <p className="text-sm text-cl-text-secondary">
            Delete <strong className="text-cl-text-primary">{deleteTarget?.name}</strong>? Export your ZIP archive first if you want a backup copy.
          </p>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setDeleteTarget(null)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              onClick={async () => {
                if (!deleteTarget) return;
                await deleteWebStudioProject(deleteTarget.id);
                setLoadedState((prev) => ({
                  workspaceId,
                  items: (prev?.items ?? []).filter((item) => item.id !== deleteTarget.id),
                  error: null,
                }));
                addToast('info', `Deleted "${deleteTarget.name}".`);
                setDeleteTarget(null);
              }}
            >
              Delete Project
            </Button>
          </div>
        </div>
      </Dialog>
    </PlatformShell>
  );
}
