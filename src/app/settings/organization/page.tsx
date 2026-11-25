'use client';

import { useState, type FormEvent } from 'react';
import { Building2, Plus } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Select } from '@/components/ui/select';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { EmptyState } from '@/components/feedback/empty-state';
import { useToast } from '@/components/feedback/toast';
import { useAuth } from '@/lib/hooks/use-auth';
import { useWorkspace } from '@/lib/hooks/use-workspace';
import { usePermissions } from '@/lib/hooks/use-permissions';
import { BUSINESS_TYPES } from '@/lib/types/organization';
import { createOrganization, updateOrganization } from '@/lib/services/organization-service';
import { createWorkspace } from '@/lib/services/workspace-service';
import { validateOrganizationName } from '@/lib/utils/validation';

export default function OrganizationSettingsPage() {
  const { user, profile } = useAuth();
  const { organizations, currentOrganization, switchOrganization, refreshWorkspaceData } =
    useWorkspace();
  const { can } = usePermissions();
  const { addToast } = useToast();

  const [name, setName] = useState(currentOrganization?.name ?? '');
  const [businessType, setBusinessType] = useState(currentOrganization?.businessType ?? BUSINESS_TYPES[0]);
  const [description, setDescription] = useState(currentOrganization?.description ?? '');
  const [saving, setSaving] = useState(false);

  const [newOrgOpen, setNewOrgOpen] = useState(false);
  const [newOrgName, setNewOrgName] = useState('');
  const [newOrgType, setNewOrgType] = useState<string>(BUSINESS_TYPES[0]);
  const [newOrgDesc, setNewOrgDesc] = useState('');
  const [creating, setCreating] = useState(false);

  const canEdit = Boolean(
    currentOrganization && user?.uid && currentOrganization.ownerId === user.uid && can('org:update')
  );

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    if (!currentOrganization || !canEdit) return;

    const check = validateOrganizationName(name);
    if (!check.valid) {
      addToast('error', check.error ?? 'Invalid organization name.');
      return;
    }

    setSaving(true);
    try {
      await updateOrganization(currentOrganization.id, {
        name: name.trim(),
        businessType,
        description: description.trim(),
      });
      await refreshWorkspaceData();
      addToast('success', 'Organization settings updated.');
    } catch (err) {
      addToast('error', err instanceof Error ? err.message : 'Unable to update organization.');
    } finally {
      setSaving(false);
    }
  }

  async function handleCreateOrg(e: FormEvent) {
    e.preventDefault();
    if (!user) return;
    const check = validateOrganizationName(newOrgName);
    if (!check.valid) {
      addToast('error', check.error ?? 'Invalid organization name.');
      return;
    }

    setCreating(true);
    try {
      const org = await createOrganization(user.uid, {
        name: newOrgName,
        businessType: newOrgType,
        description: newOrgDesc,
      });
      await createWorkspace(
        {
          uid: user.uid,
          displayName: profile?.displayName ?? user.displayName ?? user.email ?? 'Owner',
          email: user.email ?? '',
          photoURL: profile?.photoURL ?? user.photoURL,
        },
        {
          organizationId: org.id,
          organizationName: org.name,
          organizationBusinessType: org.businessType,
          name: 'Default Workspace',
          description: '',
        }
      );
      await refreshWorkspaceData();
      await switchOrganization(org.id);
      setNewOrgOpen(false);
      setNewOrgName('');
      setNewOrgDesc('');
      addToast('success', `Organization "${org.name}" created.`);
    } catch (err) {
      addToast('error', err instanceof Error ? err.message : 'Unable to create organization.');
    } finally {
      setCreating(false);
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <Card padding="lg">
        <CardHeader className="flex flex-row items-center justify-between gap-4">
          <div>
            <CardTitle>Organization Profile</CardTitle>
            <CardDescription>
              Top-level tenant configuration ({organizations.length} organization
              {organizations.length === 1 ? '' : 's'} accessible).
            </CardDescription>
          </div>
          <Button
            variant="outline"
            size="sm"
            icon={<Plus className="h-4 w-4" />}
            onClick={() => setNewOrgOpen(true)}
          >
            New organization
          </Button>
        </CardHeader>
        <CardContent>
          {!currentOrganization ? (
            <EmptyState
              icon={Building2}
              title="No organization selected"
              description="Create an organization to manage workspaces and teams."
              actionLabel="Create organization"
              onAction={() => setNewOrgOpen(true)}
            />
          ) : (
            <form onSubmit={handleSave} className="flex flex-col gap-4">
              <Input
                label="Organization name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                disabled={!canEdit}
                required
              />
              <Select
                label="Business type"
                value={businessType}
                onChange={(e) => setBusinessType(e.target.value)}
                disabled={!canEdit}
                options={BUSINESS_TYPES.map((t) => ({ value: t, label: t }))}
              />
              <Textarea
                label="Description"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                disabled={!canEdit}
              />
              {!canEdit && (
                <p className="text-xs text-cl-text-secondary">
                  Only Owners and Administrators can modify organization settings.
                </p>
              )}
              {canEdit && (
                <div className="flex justify-end">
                  <Button type="submit" loading={saving}>
                    Save organization
                  </Button>
                </div>
              )}
            </form>
          )}
        </CardContent>
      </Card>

      <Dialog
        open={newOrgOpen}
        onClose={() => setNewOrgOpen(false)}
        title="Create organization"
        description="A default workspace will be created automatically inside the new organization."
      >
        <form onSubmit={handleCreateOrg} className="flex flex-col gap-4">
          <Input
            label="Organization name"
            value={newOrgName}
            onChange={(e) => setNewOrgName(e.target.value)}
            placeholder="Acme Corp"
            required
          />
          <Select
            label="Business type"
            value={newOrgType}
            onChange={(e) => setNewOrgType(e.target.value)}
            options={BUSINESS_TYPES.map((t) => ({ value: t, label: t }))}
          />
          <Textarea
            label="Description (optional)"
            value={newOrgDesc}
            onChange={(e) => setNewOrgDesc(e.target.value)}
          />
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setNewOrgOpen(false)} disabled={creating}>
              Cancel
            </Button>
            <Button type="submit" loading={creating}>
              Create organization
            </Button>
          </div>
        </form>
      </Dialog>
    </div>
  );
}
