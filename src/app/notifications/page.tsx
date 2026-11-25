'use client';

import { Suspense, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Bell, Check, CheckCheck } from 'lucide-react';
import { PlatformShell } from '@/components/layout/platform-shell';
import { PendingInvitationsPanel } from '@/components/workspace/pending-invitations-panel';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { EmptyState } from '@/components/feedback/empty-state';
import { LoadingScreen } from '@/components/feedback/loading-screen';
import { useToast } from '@/components/feedback/toast';
import { useAuth } from '@/lib/hooks/use-auth';
import { useWorkspace } from '@/lib/hooks/use-workspace';
import { ROUTES } from '@/lib/constants/routes';
import {
  getUserAllNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} from '@/lib/services/notification-service';
import type { Notification } from '@/lib/types/notification';
import { formatRelativeTime } from '@/lib/utils/format';
import { readPendingInviteId, sanitizeInviteParam } from '@/lib/utils/invitations';

function NotificationsContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const queryInvite = sanitizeInviteParam(searchParams.get('invite'));
  const inviteId = queryInvite ?? readPendingInviteId();
  const [dismissedInvite, setDismissedInvite] = useState(false);

  const { user } = useAuth();
  const { currentWorkspace } = useWorkspace();
  const { addToast } = useToast();

  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [loading, setLoading] = useState(false);
  const [filter, setFilter] = useState<'all' | 'unread'>('all');
  const [markingAll, setMarkingAll] = useState(false);

  useEffect(() => {
    if (!user?.uid) return;
    let mounted = true;
    Promise.resolve().then(() => {
      if (mounted) setLoading(true);
    });

    getUserAllNotifications(user.uid, currentWorkspace?.id ?? null)
      .then((items) => {
        if (mounted) setNotifications(items);
      })
      .catch(() => {
        if (mounted) setNotifications([]);
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });

    return () => {
      mounted = false;
    };
  }, [user?.uid, currentWorkspace?.id]);

  const unreadCount = useMemo(
    () => notifications.filter((n) => !n.isRead).length,
    [notifications]
  );

  const visibleNotifications = useMemo(
    () => (filter === 'unread' ? notifications.filter((n) => !n.isRead) : notifications),
    [notifications, filter]
  );

  async function handleMarkRead(id: string) {
    try {
      await markNotificationRead(id);
      setNotifications((prev) =>
        prev.map((n) => (n.id === id ? { ...n, isRead: true, readAt: new Date() } : n))
      );
    } catch {
      addToast('error', 'Unable to mark notification as read.');
    }
  }

  async function handleMarkAllRead() {
    setMarkingAll(true);
    try {
      await markAllNotificationsRead(notifications);
      setNotifications((prev) =>
        prev.map((n) => ({ ...n, isRead: true, readAt: n.readAt ?? new Date() }))
      );
      addToast('success', 'All notifications marked as read.');
    } catch {
      addToast('error', 'Unable to update notifications.');
    } finally {
      setMarkingAll(false);
    }
  }

  if (loading) {
    return <LoadingScreen message="Loading notifications…" />;
  }

  return (
    <div className="flex flex-col gap-6 max-w-4xl">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-cl-text-primary">
            Notifications
          </h1>
          <p className="text-sm text-cl-text-secondary mt-1">
            {currentWorkspace?.name
              ? `Updates for ${currentWorkspace.name} and your workspace invitations.`
              : 'Your workspace invitations and account notifications.'}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant={filter === 'all' ? 'primary' : 'outline'}
            size="sm"
            onClick={() => setFilter('all')}
          >
            All ({notifications.length})
          </Button>
          <Button
            variant={filter === 'unread' ? 'primary' : 'outline'}
            size="sm"
            onClick={() => setFilter('unread')}
          >
            Unread ({unreadCount})
          </Button>
          {unreadCount > 0 && (
            <Button
              variant="ghost"
              size="sm"
              loading={markingAll}
              icon={<CheckCheck className="h-4 w-4" />}
              onClick={handleMarkAllRead}
            >
              Mark all read
            </Button>
          )}
        </div>
      </div>

      <PendingInvitationsPanel
        highlightedInviteId={dismissedInvite ? null : inviteId}
        showEmptyState
        onClearHighlightedInvite={() => {
          setDismissedInvite(true);
          if (queryInvite) {
            router.replace(ROUTES.NOTIFICATIONS);
          }
        }}
      />

      <Card padding="lg">
        <CardHeader>
          <CardTitle>Notification History</CardTitle>
          <CardDescription>
            Workspace-scoped alerts, invitation notices, and system events.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {visibleNotifications.length === 0 ? (
            <EmptyState
              icon={Bell}
              title={filter === 'unread' ? 'No unread notifications' : 'No notifications yet'}
              description="You are all caught up. Workspace invitations, module events, and system alerts will appear here."
            />
          ) : (
            <ul className="divide-y divide-cl-border">
              {visibleNotifications.map((item) => (
                <li
                  key={item.id}
                  className={`py-3.5 flex items-start justify-between gap-4 ${
                    item.isRead ? 'opacity-75' : ''
                  }`}
                >
                  <div className="flex flex-col gap-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-medium text-cl-text-primary">{item.title}</span>
                      {item.type === 'invitation' && item.invitedRole && (
                        <Badge variant="default" className="capitalize">
                          {item.invitedRole}
                        </Badge>
                      )}
                      {!item.isRead && <Badge variant="primary">New</Badge>}
                    </div>
                    <p className="text-sm text-cl-text-secondary">{item.message}</p>
                    <div className="flex flex-wrap items-center gap-3 text-xs text-cl-text-secondary mt-0.5">
                      <span>{formatRelativeTime(item.createdAt)}</span>
                      {item.actionUrl && (
                        <Link
                          href={item.actionUrl}
                          className="text-cl-primary-deep font-medium hover:underline"
                        >
                          {item.type === 'invitation' ? 'Review invitation' : 'View details'}
                        </Link>
                      )}
                    </div>
                  </div>
                  {!item.isRead && (
                    <Button
                      variant="outline"
                      size="sm"
                      icon={<Check className="h-3.5 w-3.5" />}
                      onClick={() => handleMarkRead(item.id)}
                    >
                      Mark read
                    </Button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

export default function NotificationsPage() {
  return (
    <PlatformShell>
      <Suspense fallback={<LoadingScreen message="Loading notifications…" />}>
        <NotificationsContent />
      </Suspense>
    </PlatformShell>
  );
}
