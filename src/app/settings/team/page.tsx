'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { Trash2, UserPlus, Users } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Avatar } from '@/components/ui/avatar';
import { Dialog } from '@/components/ui/dialog';
import { EmptyState } from '@/components/feedback/empty-state';
import { useToast } from '@/components/feedback/toast';
import { useAuth } from '@/lib/hooks/use-auth';
import { useWorkspace } from '@/lib/hooks/use-workspace';
import { usePermissions } from '@/lib/hooks/use-permissions';
import { ROLE_DEFINITIONS } from '@/lib/constants/roles';
import type { Role, WorkspaceMember } from '@/lib/types/member';
import {
  createInvitation,
  getWorkspaceInvitations,
  getWorkspaceMembers,
  removeWorkspaceMember,
  revokeInvitation,
  updateMemberRole,
  type WorkspaceInvitation,
} from '@/lib/services/member-service';
import { validateEmail } from '@/lib/utils/validation';

export default function TeamSettingsPage() {
  const { user } = useAuth();
  const { currentWorkspace, currentOrganization } = useWorkspace();
  const { role: actorRole, can, canManage } = usePermissions();
  const { addToast } = useToast();

  const [members, setMembers] = useState<WorkspaceMember[]>([]);
  const [invitations, setInvitations] = useState<WorkspaceInvitation[]>([]);
  const [loading, setLoading] = useState(false);

  const [inviteOpen, setInviteOpen] = useState(false);
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState<Role>('member');
  const [inviting, setInviting] = useState(false);

  useEffect(() => {
    if (!currentWorkspace?.id) return;
    let mounted = true;
    Promise.resolve().then(() => {
      if (mounted) setLoading(true);
    });

    Promise.all([
      getWorkspaceMembers(currentWorkspace.id),
      getWorkspaceInvitations(currentWorkspace.id),
    ])
      .then(([loadedMembers, loadedInvites]) => {
        if (!mounted) return;
        setMembers(loadedMembers);
        setInvitations(loadedInvites);
      })
      .catch(() => {
        if (!mounted) return;
        setMembers([]);
        setInvitations([]);
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });

    return () => {
      mounted = false;
    };
  }, [currentWorkspace?.id]);

  const assignableRoles = ROLE_DEFINITIONS.filter((r) => {
    if (!actorRole) return false;
    if (actorRole === 'owner') return r.id !== 'owner';
    return canManage(r.id);
  });

  async function handleInvite(e: FormEvent) {
    e.preventDefault();
    if (!user || !currentWorkspace || !currentOrganization) return;

    const check = validateEmail(inviteEmail);
    if (!check.valid) {
      addToast('error', check.error ?? 'Invalid email.');
      return;
    }

    setInviting(true);
    try {
      const created = await createInvitation(user.uid, {
        email: inviteEmail,
        role: inviteRole,
        workspaceId: currentWorkspace.id,
        organizationId: currentOrganization.id,
      });
      setInvitations((prev) => [created, ...prev]);
      setInviteEmail('');
      setInviteOpen(false);
      addToast('success', `Invitation recorded for ${created.email}.`);
    } catch (err) {
      addToast('error', err instanceof Error ? err.message : 'Unable to send invitation.');
    } finally {
      setInviting(false);
    }
  }

  async function handleRoleChange(member: WorkspaceMember, nextRole: Role) {
    if (member.userId === user?.uid) {
      addToast('error', 'You cannot change your own role.');
      return;
    }
    try {
      await updateMemberRole(member.id, nextRole);
      setMembers((prev) => prev.map((m) => (m.id === member.id ? { ...m, role: nextRole } : m)));
      addToast('success', `Updated role for ${member.displayName}.`);
    } catch (err) {
      addToast('error', err instanceof Error ? err.message : 'Unable to update role.');
    }
  }

  async function handleRemoveMember(member: WorkspaceMember) {
    if (member.userId === user?.uid) return;
    try {
      await removeWorkspaceMember(member.id);
      setMembers((prev) => prev.filter((m) => m.id !== member.id));
      addToast('info', `Removed ${member.displayName} from workspace.`);
    } catch (err) {
      addToast('error', err instanceof Error ? err.message : 'Unable to remove member.');
    }
  }

  async function handleRevokeInvite(inviteId: string) {
    try {
      await revokeInvitation(inviteId);
      setInvitations((prev) => prev.filter((i) => i.id !== inviteId));
      addToast('info', 'Invitation revoked.');
    } catch {
      addToast('error', 'Unable to revoke invitation.');
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <Card padding="lg">
        <CardHeader className="flex flex-row items-center justify-between gap-4">
          <div>
            <CardTitle>Workspace Members</CardTitle>
            <CardDescription>
              Role-based access control for {currentWorkspace?.name ?? 'this workspace'}.
            </CardDescription>
          </div>
          {can('members:invite') && currentWorkspace && (
            <Button
              size="sm"
              icon={<UserPlus className="h-4 w-4" />}
              onClick={() => setInviteOpen(true)}
            >
              Invite member
            </Button>
          )}
        </CardHeader>
        <CardContent>
          {loading ? (
            <p className="text-sm text-cl-text-secondary py-4">Loading members…</p>
          ) : members.length === 0 ? (
            <EmptyState
              icon={Users}
              title="No members found"
              description="Workspace memberships will appear here."
            />
          ) : (
            <div className="divide-y divide-cl-border">
              {members.map((member) => {
                const isSelf = member.userId === user?.uid;
                const canEditThisMember =
                  !isSelf && can('members:change_role') && canManage(member.role);

                return (
                  <div
                    key={member.id}
                    className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <Avatar src={member.photoURL} name={member.displayName || member.email} />
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-cl-text-primary truncate">
                          {member.displayName || 'User'}
                          {isSelf && <span className="text-xs text-cl-text-secondary"> (you)</span>}
                        </p>
                        <p className="text-xs text-cl-text-secondary truncate">{member.email}</p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      {canEditThisMember ? (
                        <select
                          aria-label={`Role for ${member.displayName}`}
                          value={member.role}
                          onChange={(e) => handleRoleChange(member, e.target.value as Role)}
                          className="h-8 rounded-[var(--cl-radius-md)] border border-cl-border bg-cl-surface px-2.5 text-xs font-medium text-cl-text-primary"
                        >
                          {assignableRoles.map((r) => (
                            <option key={r.id} value={r.id}>
                              {r.label}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <Badge variant="primary" className="capitalize">
                          {member.role}
                        </Badge>
                      )}

                      {!isSelf && can('members:remove') && canManage(member.role) && (
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => handleRemoveMember(member)}
                          aria-label={`Remove ${member.displayName}`}
                        >
                          <Trash2 className="h-4 w-4 text-cl-error" />
                        </Button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Pending Invitations */}
      <Card padding="lg">
        <CardHeader>
          <CardTitle>Pending Invitations</CardTitle>
          <CardDescription>Invitations awaiting acceptance.</CardDescription>
        </CardHeader>
        <CardContent>
          {invitations.length === 0 ? (
            <p className="text-sm text-cl-text-secondary py-2">No pending invitations.</p>
          ) : (
            <div className="divide-y divide-cl-border">
              {invitations.map((inv) => (
                <div key={inv.id} className="py-3 flex items-center justify-between gap-4 text-sm">
                  <div>
                    <p className="font-medium text-cl-text-primary">{inv.email}</p>
                    <p className="text-xs text-cl-text-secondary capitalize">
                      Role: {inv.role} · Status: {inv.status}
                    </p>
                  </div>
                  {can('members:invite') && (
                    <Button variant="outline" size="sm" onClick={() => handleRevokeInvite(inv.id)}>
                      Revoke
                    </Button>
                  )}
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <Dialog
        open={inviteOpen}
        onClose={() => setInviteOpen(false)}
        title="Invite team member"
        description="Record an invitation for a colleague to join this workspace."
      >
        <form onSubmit={handleInvite} className="flex flex-col gap-4">
          <Input
            label="Email address"
            type="email"
            placeholder="colleague@company.com"
            value={inviteEmail}
            onChange={(e) => setInviteEmail(e.target.value)}
            required
          />
          <Select
            label="Role"
            value={inviteRole}
            onChange={(e) => setInviteRole(e.target.value as Role)}
            options={assignableRoles.map((r) => ({ value: r.id, label: r.label }))}
          />
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setInviteOpen(false)} disabled={inviting}>
              Cancel
            </Button>
            <Button type="submit" loading={inviting}>
              Send invitation
            </Button>
          </div>
        </form>
      </Dialog>
    </div>
  );
}
