'use client';

import { Suspense, useEffect, type ReactNode } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useAuth } from '@/lib/hooks/use-auth';
import { ROUTES } from '@/lib/constants/routes';
import { LoadingScreen } from '@/components/feedback/loading-screen';
import {
  appendInviteParam,
  readPendingInviteId,
  sanitizeInviteParam,
  savePendingInviteId,
} from '@/lib/utils/invitations';

interface AuthGuardProps {
  children: ReactNode;
  requireVerified?: boolean;
}

function AuthGuardInner({ children, requireVerified = false }: AuthGuardProps) {
  const { user, loading } = useAuth();
  const router = useRouter();
  const searchParams = useSearchParams();
  const queryInvite = sanitizeInviteParam(searchParams.get('invite'));
  const inviteId = queryInvite ?? readPendingInviteId();

  useEffect(() => {
    if (queryInvite) {
      savePendingInviteId(queryInvite);
    }
  }, [queryInvite]);

  useEffect(() => {
    if (loading) return;
    if (!user) {
      router.replace(appendInviteParam(ROUTES.LOGIN, inviteId));
      return;
    }
    if (requireVerified && !user.emailVerified) {
      router.replace(appendInviteParam(ROUTES.VERIFY_EMAIL, inviteId));
    }
  }, [user, loading, requireVerified, router, inviteId]);

  if (loading) {
    return <LoadingScreen message="Verifying session…" />;
  }

  if (!user || (requireVerified && !user.emailVerified)) {
    return <LoadingScreen message="Redirecting…" />;
  }

  return <>{children}</>;
}

export function AuthGuard(props: AuthGuardProps) {
  return (
    <Suspense fallback={<LoadingScreen message="Verifying session…" />}>
      <AuthGuardInner {...props} />
    </Suspense>
  );
}

function GuestGuardInner({ children }: { children: ReactNode }) {
  const { user, profile, loading } = useAuth();
  const router = useRouter();
  const searchParams = useSearchParams();
  const queryInvite = sanitizeInviteParam(searchParams.get('invite'));
  const inviteId = queryInvite ?? readPendingInviteId();

  useEffect(() => {
    if (queryInvite) {
      savePendingInviteId(queryInvite);
    }
  }, [queryInvite]);

  useEffect(() => {
    if (loading || !user) return;
    if (!user.emailVerified) {
      router.replace(appendInviteParam(ROUTES.VERIFY_EMAIL, inviteId));
    } else if (profile && !profile.onboardingComplete) {
      router.replace(appendInviteParam(ROUTES.ONBOARDING, inviteId));
    } else {
      router.replace(appendInviteParam(ROUTES.DASHBOARD, inviteId));
    }
  }, [user, profile, loading, router, inviteId]);

  if (!loading && user) {
    return <LoadingScreen message="Redirecting…" />;
  }

  return <>{children}</>;
}

/**
 * Renders guest auth forms immediately without blocking on a loading spinner
 * (Apple Design §1: kill perceived latency), redirecting once a session resolves.
 */
export function GuestGuard({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={children}>
      <GuestGuardInner>{children}</GuestGuardInner>
    </Suspense>
  );
}
