'use client';

import { useState, type FormEvent } from 'react';
import { Layers } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/feedback/empty-state';
import { useToast } from '@/components/feedback/toast';
import { useWorkspace } from '@/lib/hooks/use-workspace';
import { usePermissions } from '@/lib/hooks/use-permissions';
import { updateWorkspace } from '@/lib/services/workspace-service';
import { validateWorkspaceName } from '@/lib/utils/validation';

export default function WorkspaceSettingsPage() {
  const { currentWorkspace, currentOrganization, refreshWorkspaceData } = useWorkspace();
  const { can } = usePermissions();
  const { addToast } = useToast();

  const [name, setName] = useState(currentWorkspace?.name ?? '');
  const [description, setDescription] = useState(currentWorkspace?.description ?? '');
  const [saving, setSaving] = useState(false);

  const canEdit = can('workspace:update');

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    if (!currentWorkspace || !canEdit) return;

    const check = validateWorkspaceName(name);
    if (!check.valid) {
      addToast('error', check.error ?? 'Invalid workspace name.');
      return;
    }

    setSaving(true);
    try {
      await updateWorkspace(currentWorkspace.id, {
        name: name.trim(),
        description: description.trim(),
      });
      await refreshWorkspaceData();
      addToast('success', 'Workspace settings saved.');
    } catch (err) {
      addToast('error', err instanceof Error ? err.message : 'Unable to update workspace.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card padding="lg">
      <CardHeader>
        <CardTitle>Workspace Settings</CardTitle>
        <CardDescription>
          Manage metadata for {currentWorkspace?.name ?? 'the active workspace'} inside{' '}
          {currentOrganization?.name ?? 'your organization'}.
        </CardDescription>
      </CardHeader>
      <CardContent>
        {!currentWorkspace ? (
          <EmptyState
            icon={Layers}
            title="No workspace selected"
            description="Select or create a workspace from the sidebar to configure it."
          />
        ) : (
          <form onSubmit={handleSave} className="flex flex-col gap-4">
            <Input
              label="Workspace name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              disabled={!canEdit}
              required
            />
            <Input
              label="Workspace slug"
              value={currentWorkspace.slug}
              disabled
              hint="Unique workspace identifier."
            />
            <Textarea
              label="Description"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              disabled={!canEdit}
            />
            {!canEdit && (
              <p className="text-xs text-cl-text-secondary">
                Only Owners and Administrators can modify workspace settings.
              </p>
            )}
            {canEdit && (
              <div className="flex justify-end">
                <Button type="submit" loading={saving}>
                  Save workspace
                </Button>
              </div>
            )}
          </form>
        )}
      </CardContent>
    </Card>
  );
}
