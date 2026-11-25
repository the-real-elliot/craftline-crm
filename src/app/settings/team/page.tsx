'use client';

import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Check, Copy, Link2, MailPlus, Trash2, UserPlus, Users } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Avatar } from '@/components/ui/avatar';
import { Dialog } from '@/components/ui/dialog';
import { EmptyState } from '@/components/feedback/empty-state';
import { ErrorState } from '@/components/feedback/error-state';
import { useToast } from '@/components/feedback/toast';
import { useAuth } from '@/lib/hooks/use-auth';
import { useWorkspace } from '@/lib/hooks/use-workspace';
import { usePermissions } from '@/lib/hooks/use-permissions';
import { ROLE_DEFINITIONS } from '@/lib/constants/roles';
import type { Role, WorkspaceInvitation, WorkspaceMember } from '@/lib/types/member';
import {
  createInvitation,
  getWorkspaceInvitations,
  getWorkspaceMembers,
  removeWorkspaceMember,
  revokeInvitation,
  updateMemberRole,
} from '@/lib/services/member-service';
import { logActivity } from '@/lib/services/activity-service';
import { buildInvitationLink, canActorInviteRole } from '@/lib/utils/invitations';
import { formatDate } from '@/lib/utils/format';
import { validateEmail } from '@/lib/utils/validation';

function invitationBadgeVariant(
  status: WorkspaceInvitation['status']
): 'primary' | 'success' | 'warning' | 'default' {
  if (status === 'pending') return 'primary';
  if (status === 'accepted') return 'success';
  if (status === 'expired') return 'warning';
  return 'default';
}

export default function TeamSettingsPage() {
  const { user, profile } = useAuth();
  const { currentWorkspace, currentOrganization } = useWorkspace();
  const { role: actorRole, can, canManage, isAdminOrAbove } = usePermissions();
  const { addToast } = useToast();

  const [members, setMembers] = useState<WorkspaceMember[]>([]);
  const [invitations, setInvitations] = useState<WorkspaceInvitation[]>([]);
  const [reloadKey, setReloadKey] = useState(0);
  const [fetchState, setFetchState] = useState<{ key: string | null; error: string | null }>({
    key: null,
    error: null,
  });

  const expectedKey = currentWorkspace?.id ? `${currentWorkspace.id}:${reloadKey}` : null;
  const loading = Boolean(expectedKey) && fetchState.key !== expectedKey;
  const loadError = fetchState.key === expectedKey ? fetchState.error : null;

  const [inviteOpen, setInviteOpen] = useState(false);
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState<Role>('member');
  const [inviteError, setInviteError] = useState<string | null>(null);
  const [inviting, setInviting] = useState(false);
  const [createdInvite, setCreatedInvite] = useState<WorkspaceInvitation | null>(null);

  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [revokeTarget, setRevokeTarget] = useState<WorkspaceInvitation | null>(null);
  const [revoking, setRevoking] = useState(false);
  const [removeTarget, setRemoveTarget] = useState<WorkspaceMember | null>(null);
  const [removing, setRemoving] = useState(false);

  useEffect(() => {
    if (!currentWorkspace?.id || !expectedKey) return;
    let mounted = true;
    const wsId = currentWorkspace.id;
    const key = expectedKey;

    Promise.all([getWorkspaceMembers(wsId), getWorkspaceInvitations(wsId)])
      .then(([loadedMembers, loadedInvites]) => {
        if (!mounted) return;
        setMembers(loadedMembers);
        setInvitations(loadedInvites);
        setRevokeTarget(null);
        setRemoveTarget(null);
        setFetchState({ key, error: null });
      })
      .catch((err) => {
        if (!mounted) return;
        setFetchState({
          key,
          error: err instanceof Error ? err.message : 'Unable to load team members and invitations.',
        });
      });

    return () => {
      mounted = false;
    };
  }, [currentWorkspace?.id, expectedKey]);

  const memberLookup = useMemo(() => {
    const map: Record<string, string> = {};
    for (const m of members) {
      map[m.userId] = m.displayName || m.email;
    }
    return map;
  }, [members]);

  const assignableRoles = useMemo(
    () => ROLE_DEFINITIONS.filter((r) => canActorInviteRole(actorRole, r.id)),
    [actorRole]
  );

  function openInviteModal() {
    setInviteEmail('');
    setInviteRole(assignableRoles.find((r) => r.id === 'member')?.id ?? assignableRoles[0]?.id ?? 'viewer');
    setInviteError(null);
    setCreatedInvite(null);
    setInviteOpen(true);
  }

  async function copyInviteLink(inv: WorkspaceInvitation) {
    const link = buildInvitationLink(inv.id);
    if (!navigator?.clipboard?.writeText) {
      addToast('error', 'Clipboard unavailable. Copy the link directly from the field.');
      return;
    }
    try {
      await navigator.clipboard.writeText(link);
      setCopiedId(inv.id);
      addToast('success', `Invitation link copied. Share it directly with ${inv.email}.`);
      setTimeout(() => {
        setCopiedId((prev) => (prev === inv.id ? null : prev));
      }, 2500);
    } catch {
      addToast('error', 'Unable to write to clipboard. Check browser clipboard permissions.');
    }
  }

  async function handleInvite(e: FormEvent) {
    e.preventDefault();
    if (!user || !actorRole || !currentWorkspace || !currentOrganization) return;
    setInviteError(null);

    const check = validateEmail(inviteEmail);
    if (!check.valid) {
      setInviteError(check.error ?? 'Please enter a valid email address.');
      return;
    }

    setInviting(true);
    try {
      const created = await createInvitation(user.uid, actorRole, {
        email: inviteEmail,
        role: inviteRole,
        workspaceId: currentWorkspace.id,
        organizationId: currentOrganization.id,
        workspaceName: currentWorkspace.name,
        organizationName: currentOrganization.name,
        invitedByName: profile?.displayName ?? user.displayName ?? user.email ?? 'Workspace administrator',
        invitedByEmail: user.email ?? undefined,
      });

      await logActivity({
        userId: user.uid,
        workspaceId: currentWorkspace.id,
        organizationId: currentOrganization.id,
        action: 'workspace.invitation.created',
        entityType: 'workspaceInvitation',
        entityId: created.id,
        metadata: { email: created.email, role: created.role },
      }).catch(() => {
        // Non-fatal audit write
      });

      setInvitations((prev) => [created, ...prev]);
      setCreatedInvite(created);
      setInviteEmail('');
      addToast('success', `Invitation created for ${created.email}. Copy and share the link.`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to create invitation.';
      setInviteError(msg);
      addToast('error', msg);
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

  async function handleConfirmRemoveMember() {
    if (!removeTarget || removeTarget.userId === user?.uid) return;
    setRemoving(true);
    try {
      await removeWorkspaceMember(removeTarget.id);
      setMembers((prev) => prev.filter((m) => m.id !== removeTarget.id));
      addToast('info', `Removed ${removeTarget.displayName} from workspace.`);
      setRemoveTarget(null);
    } catch (err) {
      addToast('error', err instanceof Error ? err.message : 'Unable to remove member.');
    } finally {
      setRemoving(false);
    }
  }

  async function handleConfirmRevokeInvite() {
    if (!revokeTarget) return;
    setRevoking(true);
    try {
      await revokeInvitation(revokeTarget.id);
      setInvitations((prev) => prev.filter((i) => i.id !== revokeTarget.id));
      addToast('info', `Invitation for ${revokeTarget.email} revoked.`);
      setRevokeTarget(null);
    } catch (err) {
      addToast(
        'error',
        err instanceof Error ? err.message : 'Unable to revoke invitation. Admin permission is required.'
      );
    } finally {
      setRevoking(false);
    }
  }

  if (loadError) {
    return (
      <ErrorState
        title="Unable to load team settings"
        message={loadError}
        onRetry={() => setReloadKey((k) => k + 1)}
      />
    );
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
          {can('members:invite') && currentWorkspace && assignableRoles.length > 0 && (
            <Button size="sm" icon={<UserPlus className="h-4 w-4" />} onClick={openInviteModal}>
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
                        <Select
                          aria-label={`Role for ${member.displayName}`}
                          value={member.role}
                          onChange={(e) => handleRoleChange(member, e.target.value as Role)}
                          options={ROLE_DEFINITIONS.filter(
                            (r) =>
                              r.id !== 'owner' &&
                              (actorRole === 'owner' || canManage(r.id))
                          ).map((r) => ({ value: r.id, label: r.label }))}
                          className="h-8 text-xs w-32"
                        />
                      ) : (
                        <Badge variant="primary" className="capitalize">
                          {member.role}
                        </Badge>
                      )}

                      {!isSelf && can('members:remove') && canManage(member.role) && (
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => setRemoveTarget(member)}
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

      {/* Workspace Invitations */}
      <Card padding="lg">
        <CardHeader>
          <CardTitle>Invitations</CardTitle>
          <CardDescription>
            Share generated 7-day invitation links manually with recipients. Automated email delivery is not configured on this deployment.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {loading ? (
            <p className="text-sm text-cl-text-secondary py-2">Loading invitations…</p>
          ) : invitations.length === 0 ? (
            <EmptyState
              icon={MailPlus}
              title="No workspace invitations"
              description="Invite teammates to generate a secure, role-scoped join link for this workspace."
              actionLabel={
                can('members:invite') && assignableRoles.length > 0 ? 'Invite member' : undefined
              }
              onAction={
                can('members:invite') && assignableRoles.length > 0 ? openInviteModal : undefined
              }
            />
          ) : (
            <div className="divide-y divide-cl-border">
              {invitations.map((inv) => {
                const inviterLabel = inv.invitedByName || memberLookup[inv.invitedBy] || 'Administrator';
                const isPending = inv.status === 'pending';
                const copied = copiedId === inv.id;

                return (
                  <div
                    key={inv.id}
                    className="py-3.5 flex flex-col lg:flex-row lg:items-center justify-between gap-3 text-sm"
                  >
                    <div className="min-w-0 flex flex-col gap-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-medium text-cl-text-primary truncate">{inv.email}</span>
                        <Badge variant="default" className="capitalize">
                          {inv.role}
                        </Badge>
                        <Badge variant={invitationBadgeVariant(inv.status)} className="capitalize">
                          {inv.status}
                        </Badge>
                      </div>
                      <p className="text-xs text-cl-text-secondary">
                        Invited by {inviterLabel} · Created {formatDate(inv.createdAt)} · Expires{' '}
                        {formatDate(inv.expiresAt)}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {isPending && (
                        <Button
                          variant="outline"
                          size="sm"
                          icon={
                            copied ? (
                              <Check className="h-3.5 w-3.5 text-cl-success" />
                            ) : (
                              <Copy className="h-3.5 w-3.5" />
                            )
                          }
                          onClick={() => void copyInviteLink(inv)}
                        >
                          {copied ? 'Copied' : 'Copy link'}
                        </Button>
                      )}
                      {isAdminOrAbove && (
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => setRevokeTarget(inv)}
                        >
                          Revoke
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

      {/* Invite Member Dialog */}
      <Dialog
        open={inviteOpen}
        onClose={() => !inviting && setInviteOpen(false)}
        title={createdInvite ? 'Invitation link ready' : 'Invite team member'}
        description={
          createdInvite
            ? `Share this link directly with ${createdInvite.email}. Automated email delivery is not configured.`
            : 'Generate a 7-day invitation link for a teammate to sign in, verify their email, and accept access.'
        }
      >
        {createdInvite ? (
          <div className="flex flex-col gap-4">
            <div className="rounded-[var(--cl-radius-md)] border border-cl-border bg-cl-bg/50 p-3 flex flex-col gap-2">
              <div className="flex items-center justify-between text-xs text-cl-text-secondary">
                <span>Invitation link ({createdInvite.role})</span>
                <span>Expires {formatDate(createdInvite.expiresAt)}</span>
              </div>
              <Input
                aria-label="Shareable invitation link"
                value={buildInvitationLink(createdInvite.id)}
                readOnly
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setInviteOpen(false)}>
                Done
              </Button>
              <Button
                icon={
                  copiedId === createdInvite.id ? (
                    <Check className="h-4 w-4" />
                  ) : (
                    <Link2 className="h-4 w-4" />
                  )
                }
                onClick={() => void copyInviteLink(createdInvite)}
              >
                {copiedId === createdInvite.id ? 'Link copied' : 'Copy link'}
              </Button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleInvite} className="flex flex-col gap-4">
            {inviteError && (
              <div
                className="rounded-[var(--cl-radius-md)] border border-cl-error/40 bg-cl-error-10 px-3 py-2 text-xs text-cl-error"
                role="alert"
              >
                {inviteError}
              </div>
            )}
            <Input
              label="Email address"
              type="email"
              placeholder="colleague@company.com"
              value={inviteEmail}
              onChange={(e) => setInviteEmail(e.target.value)}
              disabled={inviting}
              required
            />
            <Select
              label="Assigned role"
              value={inviteRole}
              onChange={(e) => setInviteRole(e.target.value as Role)}
              disabled={inviting}
              options={assignableRoles.map((r) => ({ value: r.id, label: r.label }))}
            />
            <p className="text-xs text-cl-text-secondary">
              Inviting creates a pending link you will copy and share manually. The recipient must sign in and verify this exact email before joining.
            </p>
            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setInviteOpen(false)}
                disabled={inviting}
              >
                Cancel
              </Button>
              <Button type="submit" loading={inviting}>
                Create invitation
              </Button>
            </div>
          </form>
        )}
      </Dialog>

      {/* Confirm Revoke Dialog */}
      <Dialog
        open={Boolean(revokeTarget)}
        onClose={() => !revoking && setRevokeTarget(null)}
        title="Revoke invitation?"
        description={`Revoking removes the invitation for ${revokeTarget?.email ?? ''}. The shareable link will stop working immediately.`}
      >
        <div className="flex justify-end gap-2 pt-2">
          <Button variant="outline" onClick={() => setRevokeTarget(null)} disabled={revoking}>
            Cancel
          </Button>
          <Button variant="danger" onClick={handleConfirmRevokeInvite} loading={revoking}>
            Revoke invitation
          </Button>
        </div>
      </Dialog>

      {/* Confirm Remove Member Dialog */}
      <Dialog
        open={Boolean(removeTarget)}
        onClose={() => !removing && setRemoveTarget(null)}
        title="Remove workspace member?"
        description={`Remove ${removeTarget?.displayName || removeTarget?.email || 'this user'} from ${currentWorkspace?.name ?? 'this workspace'}?`}
      >
        <div className="flex justify-end gap-2 pt-2">
          <Button variant="outline" onClick={() => setRemoveTarget(null)} disabled={removing}>
            Cancel
          </Button>
          <Button variant="danger" onClick={handleConfirmRemoveMember} loading={removing}>
            Remove member
          </Button>
        </div>
      </Dialog>
    </div>
  );
}
