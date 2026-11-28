'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  AlertCircle,
  Building2,
  Check,
  Clock,
  Layers,
  MailWarning,
  ShieldCheck,
  X,
} from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { JellyButton } from '@/components/ui/jelly-button';
import { ErrorState } from '@/components/feedback/error-state';
import { useToast } from '@/components/feedback/toast';
import { useAuth } from '@/lib/hooks/use-auth';
import { useWorkspace } from '@/lib/hooks/use-workspace';
import { ROUTES } from '@/lib/constants/routes';
import { getRoleDefinition } from '@/lib/constants/roles';
import type { WorkspaceInvitation } from '@/lib/types/member';
import {
  acceptInvitation,
  declineInvitation,
  getInvitationById,
  getPendingInvitationsForEmail,
} from '@/lib/services/member-service';
import { updateUserPreferences, updateUserProfile } from '@/lib/services/user-service';
import { logActivity } from '@/lib/services/activity-service';
import { markInvitationNotificationRead } from '@/lib/services/notification-service';
import {
  appendInviteParam,
  clearPendingInviteId,
  getEffectiveInvitationStatus,
  normalizeInviteEmail,
  sanitizeInviteParam,
} from '@/lib/utils/invitations';
import { formatDate, formatRelativeTime } from '@/lib/utils/format';

interface PendingInvitationsPanelProps {
  highlightedInviteId?: string | null;
  onAccepted?: (invitation: WorkspaceInvitation) => Promise<void> | void;
  onClearHighlightedInvite?: () => void;
  showEmptyState?: boolean;
  title?: string;
  description?: string;
}

export function PendingInvitationsPanel({
  highlightedInviteId,
  onAccepted,
  onClearHighlightedInvite,
  showEmptyState = false,
  title = 'Workspace Invitations',
  description = 'Review and explicitly accept or decline workspace invitations sent to your verified email.',
}: PendingInvitationsPanelProps) {
  const router = useRouter();
  const { user, profile, refreshUserAndProfile } = useAuth();
  const { memberships, workspaces, switchWorkspace, refreshWorkspaceData } = useWorkspace();
  const { addToast } = useToast();

  const cleanHighlightId = sanitizeInviteParam(highlightedInviteId);

  const [invitations, setInvitations] = useState<WorkspaceInvitation[]>([]);
  const [highlightedResult, setHighlightedResult] = useState<{
    id: string;
    invitation: WorkspaceInvitation | null;
  } | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [fetchState, setFetchState] = useState<{ key: string | null; error: string | null }>({
    key: null,
    error: null,
  });

  const [actingId, setActingId] = useState<string | null>(null);
  const [actingMode, setActingMode] = useState<'accept' | 'decline' | null>(null);

  const expectedKey =
    user?.uid && user.emailVerified && user.email
      ? `${user.uid}:${normalizeInviteEmail(user.email)}:${cleanHighlightId ?? ''}:${reloadKey}`
      : null;

  const loading = Boolean(expectedKey) && fetchState.key !== expectedKey;
  const loadError = fetchState.key === expectedKey ? fetchState.error : null;

  useEffect(() => {
    if (!expectedKey || !user?.email || !user.emailVerified) return;
    let active = true;
    const key = expectedKey;
    const email = user.email;
    const highlight = cleanHighlightId;

    Promise.all([
      getPendingInvitationsForEmail(email),
      highlight ? getInvitationById(highlight) : Promise.resolve(null),
    ])
      .then(([pendingList, lookup]) => {
        if (!active) return;
        setInvitations(pendingList);
        if (highlight && lookup) {
          setHighlightedResult({
            id: highlight,
            invitation: lookup.status === 'found' ? lookup.invitation : null,
          });
        } else {
          setHighlightedResult(null);
        }
        setFetchState({ key, error: null });
      })
      .catch((err) => {
        if (!active) return;
        setFetchState({
          key,
          error: err instanceof Error ? err.message : 'Unable to check workspace invitations.',
        });
      });

    return () => {
      active = false;
    };
  }, [expectedKey, user?.email, user?.emailVerified, cleanHighlightId]);

  const memberWorkspaceIds = useMemo(
    () => new Set(memberships.map((m) => m.workspaceId)),
    [memberships]
  );

  const userEmail = user?.email ?? null;

  const eligibleInvitations = useMemo(() => {
    const map = new Map<string, WorkspaceInvitation>();
    for (const inv of invitations) {
      if (inv.status === 'pending' && !memberWorkspaceIds.has(inv.workspaceId)) {
        map.set(inv.id, inv);
      }
    }
    if (
      highlightedResult?.invitation &&
      highlightedResult.invitation.status === 'pending' &&
      !memberWorkspaceIds.has(highlightedResult.invitation.workspaceId) &&
      userEmail &&
      normalizeInviteEmail(highlightedResult.invitation.email) === normalizeInviteEmail(userEmail)
    ) {
      map.set(highlightedResult.invitation.id, highlightedResult.invitation);
    }
    return Array.from(map.values()).sort(
      (a, b) => b.createdAt.getTime() - a.createdAt.getTime()
    );
  }, [invitations, highlightedResult, memberWorkspaceIds, userEmail]);

  // Determine if a specific highlighted invite needs an explanatory status banner
  const highlightNotice = useMemo(() => {
    if (!cleanHighlightId || !highlightedResult || highlightedResult.id !== cleanHighlightId) {
      return null;
    }
    const inv = highlightedResult.invitation;
    if (!inv) {
      return {
        tone: 'error' as const,
        message: `This invitation link is invalid, has been revoked, or belongs to a different email address than ${userEmail ?? 'your signed-in account'}.`,
        workspaceId: null as string | null,
      };
    }
    const status = getEffectiveInvitationStatus(inv);
    if (status === 'expired') {
      return {
        tone: 'warning' as const,
        message: `The invitation to "${inv.workspaceName}" (${inv.organizationName}) expired on ${formatDate(inv.expiresAt)}. Ask an administrator to send a new invitation.`,
        workspaceId: null,
      };
    }
    if (status === 'declined') {
      return {
        tone: 'neutral' as const,
        message: `You previously declined the invitation to "${inv.workspaceName}".`,
        workspaceId: null,
      };
    }
    if (status === 'accepted' || memberWorkspaceIds.has(inv.workspaceId)) {
      const hasWorkspace = workspaces.some((w) => w.id === inv.workspaceId);
      return {
        tone: 'success' as const,
        message: `You are already a member of "${inv.workspaceName}".`,
        workspaceId: hasWorkspace ? inv.workspaceId : null,
      };
    }
    return null;
  }, [cleanHighlightId, highlightedResult, memberWorkspaceIds, userEmail, workspaces]);

  function clearInviteContext() {
    clearPendingInviteId();
    onClearHighlightedInvite?.();
  }

  async function handleAccept(inv: WorkspaceInvitation) {
    if (!user) return;
    setActingId(inv.id);
    setActingMode('accept');
    try {
      await acceptInvitation({
        invitation: inv,
        user: {
          uid: user.uid,
          email: user.email,
          emailVerified: user.emailVerified,
          displayName: profile?.displayName ?? user.displayName ?? undefined,
          photoURL: profile?.photoURL ?? user.photoURL,
        },
      });

      await updateUserPreferences(user.uid, {
        lastWorkspaceId: inv.workspaceId,
        lastOrganizationId: inv.organizationId,
      }).catch(() => {
        // Non-fatal preference update
      });

      if (!profile?.onboardingComplete) {
        await updateUserProfile(user.uid, {
          onboardingComplete: true,
          onboardingStep: 5,
        });
      }

      await logActivity({
        userId: user.uid,
        workspaceId: inv.workspaceId,
        organizationId: inv.organizationId,
        action: 'workspace.invitation.accepted',
        entityType: 'workspaceInvitation',
        entityId: inv.id,
        metadata: { role: inv.role, workspaceName: inv.workspaceName },
      }).catch(() => {
        // Non-fatal audit write
      });

      await markInvitationNotificationRead(inv.id, user.uid).catch(() => {
        // Non-fatal notification state sync
      });

      setInvitations((prev) => prev.filter((item) => item.id !== inv.id));
      clearInviteContext();

      await Promise.all([refreshUserAndProfile(), refreshWorkspaceData()]);
      addToast('success', `Joined "${inv.workspaceName}" as ${inv.role}.`);

      if (onAccepted) {
        await onAccepted(inv);
      } else {
        router.replace(ROUTES.DASHBOARD);
      }
    } catch (err) {
      addToast('error', err instanceof Error ? err.message : 'Unable to accept invitation.');
      setReloadKey((k) => k + 1);
    } finally {
      setActingId(null);
      setActingMode(null);
    }
  }

  async function handleDecline(inv: WorkspaceInvitation) {
    if (!user) return;
    setActingId(inv.id);
    setActingMode('decline');
    try {
      await declineInvitation(inv.id, {
        uid: user.uid,
        email: user.email,
        emailVerified: user.emailVerified,
      });
      await markInvitationNotificationRead(inv.id, user.uid).catch(() => {
        // Non-fatal notification state sync
      });
      setInvitations((prev) => prev.filter((item) => item.id !== inv.id));
      if (cleanHighlightId === inv.id) {
        clearInviteContext();
      }
      addToast('info', `Declined invitation to "${inv.workspaceName}".`);
    } catch (err) {
      addToast('error', err instanceof Error ? err.message : 'Unable to decline invitation.');
      setReloadKey((k) => k + 1);
    } finally {
      setActingId(null);
      setActingMode(null);
    }
  }

  if (!user) return null;

  if (!user.emailVerified) {
    if (!cleanHighlightId && !showEmptyState) return null;
    return (
      <Card padding="lg" className="border-cl-warning/40 bg-cl-warning-10/30">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <MailWarning className="h-5 w-5 text-cl-warning shrink-0 mt-0.5" aria-hidden="true" />
            <div>
              <p className="text-sm font-semibold text-cl-text-primary">
                Email verification required for invitations
              </p>
              <p className="text-xs text-cl-text-secondary mt-1">
                Verify <span className="font-medium text-cl-text-primary">{user.email}</span> before reviewing or accepting workspace invitations.
              </p>
            </div>
          </div>
          <Link href={appendInviteParam(ROUTES.VERIFY_EMAIL, cleanHighlightId)}>
            <Button size="sm" variant="outline">
              Verify email
            </Button>
          </Link>
        </div>
      </Card>
    );
  }

  if (loadError) {
    return (
      <ErrorState
        title="Unable to check workspace invitations"
        message={loadError}
        onRetry={() => setReloadKey((k) => k + 1)}
      />
    );
  }

  if (loading && !showEmptyState && !cleanHighlightId) {
    return null;
  }

  const hasContent = eligibleInvitations.length > 0 || Boolean(highlightNotice);
  if (!hasContent && !showEmptyState && !loading) {
    return null;
  }

  return (
    <Card
      padding="lg"
      className="border-0 rounded-2xl bg-gradient-to-b from-white/85 to-white/65 dark:from-white/[0.06] dark:to-white/[0.025] backdrop-blur-xl ring-1 ring-inset ring-cl-primary/20 dark:ring-white/[0.09] shadow-[inset_0_1px_0_rgba(255,255,255,0.85),0_14px_34px_-10px_rgba(40,127,193,0.16)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.08),0_18px_40px_-12px_rgba(0,0,0,0.6)]"
    >
      <CardHeader className="border-cl-border/50 dark:border-white/[0.07] pb-4">
        <div className="flex items-center justify-between gap-3">
          <div>
            <CardTitle className="flex items-center gap-2.5 text-[15px] font-semibold tracking-[-0.015em]">
              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-gradient-to-br from-sky-400/25 to-blue-600/20 ring-1 ring-inset ring-sky-400/30 shadow-[inset_0_1px_0_rgba(255,255,255,0.4)]">
                <ShieldCheck className="h-3.5 w-3.5 text-sky-600 dark:text-sky-300" aria-hidden="true" />
              </span>
              {title}
              {eligibleInvitations.length > 0 && (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-500/12 px-2.5 py-0.5 text-[11px] font-medium text-amber-700 dark:text-amber-300 ring-1 ring-inset ring-amber-500/25 tabular-nums">
                  <span className="h-1.5 w-1.5 rounded-full bg-amber-500" aria-hidden="true" />
                  {eligibleInvitations.length} pending
                </span>
              )}
            </CardTitle>
            <CardDescription className="mt-1 text-[13px] text-cl-text-secondary/90">
              {description}
            </CardDescription>
          </div>
        </div>
      </CardHeader>

      <CardContent className="flex flex-col gap-3 pt-4">
        {highlightNotice && (
          <div
            role="status"
            className={`flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl px-3.5 py-3 text-sm backdrop-blur-md ring-1 ring-inset ${
              highlightNotice.tone === 'error'
                ? 'ring-cl-error/30 bg-cl-error-10/40 text-cl-error'
                : highlightNotice.tone === 'success'
                  ? 'ring-cl-success/30 bg-cl-success-10/40 text-cl-text-primary'
                  : 'ring-cl-border/60 dark:ring-white/[0.08] bg-cl-bg/60 dark:bg-white/[0.03] text-cl-text-secondary'
            }`}
          >
            <div className="flex items-start gap-2.5">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{highlightNotice.message}</span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {highlightNotice.workspaceId && (
                <Button
                  size="sm"
                  className="h-8 rounded-lg border-0 bg-gradient-to-b from-[#4FA8E8] to-[#2374B5] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.32),0_2px_8px_-2px_rgba(40,127,193,0.4)] hover:brightness-105 active:scale-[0.97] transition-[transform,filter] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)]"
                  onClick={async () => {
                    await switchWorkspace(highlightNotice.workspaceId!);
                    clearInviteContext();
                    router.replace(ROUTES.DASHBOARD);
                  }}
                >
                  Open workspace
                </Button>
              )}
              <Button variant="ghost" size="sm" onClick={clearInviteContext}>
                Dismiss
              </Button>
            </div>
          </div>
        )}

        {loading ? (
          <p className="text-sm text-cl-text-secondary py-2">Checking pending invitations…</p>
        ) : eligibleInvitations.length === 0 ? (
          showEmptyState && !highlightNotice ? (
            <p className="text-sm text-cl-text-secondary py-1">
              No pending workspace invitations for {user.email}.
            </p>
          ) : null
        ) : (
          <div className="flex flex-col gap-3">
            {eligibleInvitations.map((inv) => {
              const roleInfo = getRoleDefinition(inv.role);
              const isBusy = actingId === inv.id;
              return (
                <div
                  key={inv.id}
                  className="rounded-xl bg-cl-bg/55 dark:bg-white/[0.035] p-4 ring-1 ring-inset ring-cl-border/60 dark:ring-white/[0.07] shadow-[inset_0_1px_0_rgba(255,255,255,0.6),0_4px_16px_-6px_rgba(15,23,42,0.06)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.05),0_8px_24px_-8px_rgba(0,0,0,0.4)] flex flex-col md:flex-row md:items-center justify-between gap-4 transition-[background-color,box-shadow] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] hover:bg-cl-surface/75 dark:hover:bg-white/[0.05]"
                >
                  <div className="flex flex-col gap-1.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center gap-1.5 text-[14px] font-semibold tracking-[-0.01em] text-cl-text-primary">
                        <Layers className="h-4 w-4 text-cl-primary-deep dark:text-sky-300 shrink-0" aria-hidden="true" />
                        {inv.workspaceName}
                      </span>
                      <span className="text-xs text-cl-text-secondary inline-flex items-center gap-1">
                        <Building2 className="h-3.5 w-3.5" aria-hidden="true" />
                        {inv.organizationName}
                      </span>
                      <span className="inline-flex items-center rounded-full bg-sky-500/12 px-2.5 py-0.5 text-[11px] font-medium text-sky-700 dark:text-sky-300 ring-1 ring-inset ring-sky-500/20 capitalize">
                        {inv.role}
                      </span>
                    </div>

                    <p className="text-xs leading-relaxed text-cl-text-secondary">
                      Invited by <span className="font-medium text-cl-text-primary">{inv.invitedByName}</span>
                      {inv.invitedByEmail ? ` (${inv.invitedByEmail})` : ''}
                      {roleInfo ? ` · ${roleInfo.description}` : ''}
                    </p>

                    <div className="flex flex-wrap items-center gap-3 text-[11px] text-cl-text-secondary/80 tabular-nums">
                      <span>Sent {formatRelativeTime(inv.createdAt)}</span>
                      <span className="inline-flex items-center gap-1">
                        <Clock className="h-3 w-3" aria-hidden="true" />
                        Expires {formatDate(inv.expiresAt)}
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <Button
                      variant="ghost"
                      size="sm"
                      icon={<X className="h-3.5 w-3.5" />}
                      loading={isBusy && actingMode === 'decline'}
                      disabled={Boolean(actingId)}
                      onClick={() => handleDecline(inv)}
                      className="h-8 rounded-lg px-3 text-xs font-medium text-cl-text-secondary hover:text-cl-text-primary hover:bg-black/[0.04] dark:hover:bg-white/[0.07] active:scale-[0.97] transition-[transform,background-color,color] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)]"
                    >
                      Decline
                    </Button>
                    <JellyButton
                      disabled={Boolean(actingId)}
                      onClick={() => handleAccept(inv)}
                      className="justify-center gap-1 px-2.5 text-[11px] font-medium leading-none whitespace-nowrap disabled:opacity-50 disabled:pointer-events-none"
                    >
                      <Check className="h-3 w-3 shrink-0" aria-hidden="true" />
                      <span>{isBusy && actingMode === 'accept' ? 'Accepting…' : 'Accept invitation'}</span>
                    </JellyButton>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
