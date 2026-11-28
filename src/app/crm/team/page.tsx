'use client';

import { useMemo, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { Check, Copy, Shield, Trash2, UserPlus, Users, X } from 'lucide-react';
import { CrmModuleGuard } from '@/components/crm/crm-module-guard';
import { CrmSubnav } from '@/components/crm/crm-subnav';
import { useCrmData } from '@/components/crm/crm-data-context';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Avatar } from '@/components/ui/avatar';
import { Dialog } from '@/components/ui/dialog';
import { EmptyState } from '@/components/feedback/empty-state';
import { ErrorState } from '@/components/feedback/error-state';
import { LoadingScreen } from '@/components/feedback/loading-screen';
import { useToast } from '@/components/feedback/toast';
import { useAuth } from '@/lib/hooks/use-auth';
import { useWorkspace } from '@/lib/hooks/use-workspace';
import { usePermissions } from '@/lib/hooks/use-permissions';
import { ROLE_DEFINITIONS } from '@/lib/constants/roles';
import { ROUTES } from '@/lib/constants/routes';
import { ROLE_PERMISSIONS, type Permission } from '@/lib/types/permissions';
import type { Role, WorkspaceMember } from '@/lib/types/member';
import { formatCrmCurrency } from '@/lib/types/crm';
import {
  createInvitation,
  getInvitationWorkerUrl,
  removeWorkspaceMember,
  triggerInvitationDispatch,
  updateMemberRole,
} from '@/lib/services/member-service';
import { buildInvitationLink, canActorInviteRole } from '@/lib/utils/invitations';
import { validateEmail } from '@/lib/utils/validation';

const CRM_PERMISSION_MATRIX: { permission: Permission; label: string }[] = [
  { permission: 'records:read', label: 'View CRM records & dashboards' },
  { permission: 'reports:view', label: 'View CRM reports & analytics' },
  { permission: 'records:create', label: 'Create leads, accounts, contacts, deals, cases' },
  { permission: 'records:update', label: 'Update records & move pipeline stages' },
  { permission: 'records:delete', label: 'Delete CRM records & activities' },
  { permission: 'members:invite', label: 'Invite CRM workspace users' },
  { permission: 'members:change_role', label: 'Manage user roles' },
  { permission: 'modules:configure', label: 'Configure CRM pipeline stages & settings' },
];

function TeamInner() {
  const { user, profile } = useAuth();
  const { currentWorkspace, currentOrganization } = useWorkspace();
  const { role: actorRole, can, canManage } = usePermissions();
  const { addToast } = useToast();
  const {
    members,
    leads,
    deals,
    tickets,
    tasks,
    crmSettings,
    loading,
    error,
    refreshCrmData,
    setMembers,
  } = useCrmData();

  const fmtCurrency = (v: number) => formatCrmCurrency(v, crmSettings.currency);
  const workerConfigured = Boolean(getInvitationWorkerUrl());

  const [inviteOpen, setInviteOpen] = useState(false);
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState<Role>('member');
  const [inviting, setInviting] = useState(false);
  const [inviteLink, setInviteLink] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [removeTarget, setRemoveTarget] = useState<WorkspaceMember | null>(null);
  const [removing, setRemoving] = useState(false);

  const assignableRoles = useMemo(
    () => ROLE_DEFINITIONS.filter((r) => canActorInviteRole(actorRole, r.id)),
    [actorRole]
  );

  const workloadByUser = useMemo(() => {
    const map: Record<
      string,
      { leads: number; openDeals: number; pipeline: number; openTickets: number; openTasks: number }
    > = {};
    for (const m of members) {
      map[m.userId] = { leads: 0, openDeals: 0, pipeline: 0, openTickets: 0, openTasks: 0 };
    }
    for (const l of leads) {
      if (l.assignedTo && map[l.assignedTo]) map[l.assignedTo].leads += 1;
    }
    for (const d of deals) {
      if (d.assignedTo && map[d.assignedTo] && d.status === 'open') {
        map[d.assignedTo].openDeals += 1;
        map[d.assignedTo].pipeline += d.value;
      }
    }
    for (const t of tickets) {
      if (t.assignedTo && map[t.assignedTo] && t.status !== 'resolved' && t.status !== 'closed') {
        map[t.assignedTo].openTickets += 1;
      }
    }
    for (const ts of tasks) {
      if (ts.assignedTo && map[ts.assignedTo] && !ts.completed) {
        map[ts.assignedTo].openTasks += 1;
      }
    }
    return map;
  }, [members, leads, deals, tickets, tasks]);

  async function handleInvite(e: FormEvent) {
    e.preventDefault();
    if (!user || !actorRole || !currentWorkspace || !currentOrganization) return;

    const check = validateEmail(inviteEmail);
    if (!check.valid) {
      addToast('error', check.error ?? 'Invalid email address.');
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
        invitedByName: profile?.displayName ?? user.displayName ?? user.email ?? 'Admin',
        invitedByEmail: user.email ?? undefined,
      });

      if (workerConfigured) {
        await triggerInvitationDispatch(created.id).catch(() => {});
      }

      setInviteLink(buildInvitationLink(created.id));
      setInviteEmail('');
      addToast('success', `Invitation created for ${created.email}.`);
    } catch (err) {
      addToast('error', err instanceof Error ? err.message : 'Unable to create invitation.');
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
      addToast('success', `Updated ${member.displayName} to ${nextRole}.`);
    } catch (err) {
      addToast('error', err instanceof Error ? err.message : 'Unable to change role.');
    }
  }

  async function handleRemoveMember() {
    if (!removeTarget || removeTarget.userId === user?.uid) return;
    setRemoving(true);
    try {
      await removeWorkspaceMember(removeTarget.id);
      setMembers((prev) => prev.filter((m) => m.id !== removeTarget.id));
      setRemoveTarget(null);
      addToast('info', `Removed ${removeTarget.displayName || removeTarget.email}.`);
    } catch (err) {
      addToast('error', err instanceof Error ? err.message : 'Unable to remove member.');
    } finally {
      setRemoving(false);
    }
  }

  if (loading) {
    return <LoadingScreen message="Loading CRM team & permissions…" />;
  }

  if (error) {
    return (
      <div className="flex flex-col gap-6">
        <CrmSubnav />
        <ErrorState
          title="Unable to load team & roles"
          message={error}
          onRetry={() => void refreshCrmData(true)}
        />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-cl-text-primary">
            Team, Roles & Permissions
          </h1>
          <p className="text-sm text-cl-text-secondary mt-1">
            Manage CRM team members, inspect rep workload, and review database-enforced RBAC roles.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <Link href={ROUTES.SETTINGS.TEAM}>
            <Button variant="outline" size="sm">
              Full Invitations Panel
            </Button>
          </Link>
          {can('members:invite') && assignableRoles.length > 0 && (
            <Button
              size="sm"
              icon={<UserPlus className="h-4 w-4" />}
              onClick={() => {
                setInviteLink(null);
                setInviteEmail('');
                setInviteOpen(true);
              }}
            >
              Invite user
            </Button>
          )}
        </div>
      </div>

      <CrmSubnav />

      <Card padding="lg">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Users className="h-4 w-4 text-cl-primary-deep" />
            Workspace CRM Team ({members.length})
          </CardTitle>
          <CardDescription>
            Active members of {currentWorkspace?.name} with live CRM assignment load.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {members.length === 0 ? (
            <EmptyState
              icon={Users}
              title="No members found"
              description="Invite colleagues to collaborate across leads, deals, and support cases."
            />
          ) : (
            <div className="divide-y divide-cl-border">
              {members.map((member) => {
                const isSelf = member.userId === user?.uid;
                const canEditRole = !isSelf && can('members:change_role') && canManage(member.role);
                const wl = workloadByUser[member.userId] ?? {
                  leads: 0,
                  openDeals: 0,
                  pipeline: 0,
                  openTickets: 0,
                  openTasks: 0,
                };
                return (
                  <div
                    key={member.id}
                    className="py-3.5 flex flex-col lg:flex-row lg:items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <Avatar src={member.photoURL} name={member.displayName || member.email} />
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-cl-text-primary truncate">
                          {member.displayName || 'User'}
                          {isSelf && <span className="text-xs text-cl-text-secondary"> (you)</span>}
                        </p>
                        <p className="text-xs text-cl-text-secondary truncate">{member.email}</p>
                        <p className="text-[11px] text-cl-text-secondary mt-0.5 tabular-nums">
                          {wl.leads} leads · {wl.openDeals} open deals ({fmtCurrency(wl.pipeline)}) ·{' '}
                          {wl.openTickets} open cases · {wl.openTasks} open tasks
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {canEditRole ? (
                        <Select
                          aria-label={`Role for ${member.displayName}`}
                          value={member.role}
                          onChange={(e) => void handleRoleChange(member, e.target.value as Role)}
                          options={ROLE_DEFINITIONS.filter(
                            (r) =>
                              r.id !== 'owner' &&
                              (actorRole === 'owner' || canManage(r.id))
                          ).map((r) => ({ value: r.id, label: r.label }))}
                          className="h-8 text-xs w-36"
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

      {/* Role Permissions Matrix */}
      <Card padding="lg">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Shield className="h-4 w-4 text-cl-primary-deep" />
            Role-Based Access Control (RBAC) Matrix
          </CardTitle>
          <CardDescription>
            Permissions enforced by both the CRM UI and Cloud Firestore Security Rules.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="border-b border-cl-border text-cl-text-secondary">
                <tr>
                  <th className="py-2.5 pr-4 font-medium">Capability</th>
                  {ROLE_DEFINITIONS.map((r) => (
                    <th key={r.id} className="py-2.5 px-3 font-medium text-center capitalize">
                      {r.label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-cl-border">
                {CRM_PERMISSION_MATRIX.map((row) => (
                  <tr key={row.permission}>
                    <td className="py-2.5 pr-4 font-medium text-cl-text-primary">{row.label}</td>
                    {ROLE_DEFINITIONS.map((r) => {
                      const allowed = ROLE_PERMISSIONS[r.id].includes(row.permission);
                      return (
                        <td key={r.id} className="py-2.5 px-3 text-center">
                          {allowed ? (
                            <Check className="h-4 w-4 text-cl-success inline" aria-label="Allowed" />
                          ) : (
                            <X className="h-4 w-4 text-cl-text-secondary/40 inline" aria-label="Denied" />
                          )}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      {/* Invite User Modal */}
      <Dialog
        open={inviteOpen}
        onClose={() => !inviting && setInviteOpen(false)}
        title={inviteLink ? 'Invitation link ready' : 'Invite CRM team member'}
      >
        {inviteLink ? (
          <div className="flex flex-col gap-3">
            <Input aria-label="Invitation URL" value={inviteLink} readOnly />
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setInviteOpen(false)}>
                Done
              </Button>
              <Button
                icon={copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                onClick={async () => {
                  await navigator.clipboard.writeText(inviteLink);
                  setCopied(true);
                  addToast('success', 'Invitation link copied.');
                }}
              >
                {copied ? 'Copied' : 'Copy link'}
              </Button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleInvite} className="flex flex-col gap-3">
            <Input
              label="Work email"
              type="email"
              placeholder="teammate@company.com"
              value={inviteEmail}
              onChange={(e) => setInviteEmail(e.target.value)}
              required
            />
            <Select
              label="CRM role"
              value={inviteRole}
              onChange={(e) => setInviteRole(e.target.value as Role)}
              options={assignableRoles.map((r) => ({ value: r.id, label: r.label }))}
            />
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => setInviteOpen(false)} disabled={inviting}>
                Cancel
              </Button>
              <Button type="submit" loading={inviting}>
                Create invitation
              </Button>
            </div>
          </form>
        )}
      </Dialog>

      <Dialog
        open={Boolean(removeTarget)}
        onClose={() => !removing && setRemoveTarget(null)}
        title="Remove member?"
        description={
          removeTarget
            ? `Remove ${removeTarget.displayName || removeTarget.email} from ${currentWorkspace?.name}?`
            : undefined
        }
      >
        <div className="flex justify-end gap-2 pt-2">
          <Button variant="outline" onClick={() => setRemoveTarget(null)} disabled={removing}>
            Cancel
          </Button>
          <Button variant="danger" loading={removing} onClick={() => void handleRemoveMember()}>
            Remove member
          </Button>
        </div>
      </Dialog>
    </div>
  );
}

export default function CrmTeamPage() {
  return (
    <CrmModuleGuard>
      <TeamInner />
    </CrmModuleGuard>
  );
}
