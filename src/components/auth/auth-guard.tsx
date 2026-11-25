'use client';

import { useEffect, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/lib/hooks/use-auth';
import { ROUTES } from '@/lib/constants/routes';
import { LoadingScreen } from '@/components/feedback/loading-screen';

interface AuthGuardProps {
  children: ReactNode;
  requireVerified?: boolean;
}

export function AuthGuard({ children, requireVerified = false }: AuthGuardProps) {
  const { user, loading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (loading) return;
    if (!user) {
      router.replace(ROUTES.LOGIN);
      return;
    }
    if (requireVerified && !user.emailVerified) {
      router.replace(ROUTES.VERIFY_EMAIL);
    }
  }, [user, loading, requireVerified, router]);

  if (loading) {
    return <LoadingScreen message="Verifying session…" />;
  }

  if (!user || (requireVerified && !user.emailVerified)) {
    return <LoadingScreen message="Redirecting…" />;
  }

  return <>{children}</>;
}

/**
 * Renders guest auth forms immediately without blocking on a loading spinner
 * (Apple Design §1: kill perceived latency), redirecting once a session resolves.
 */
export function GuestGuard({ children }: { children: ReactNode }) {
  const { user, profile, loading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (loading || !user) return;
    if (!user.emailVerified) {
      router.replace(ROUTES.VERIFY_EMAIL);
    } else if (profile && !profile.onboardingComplete) {
      router.replace(ROUTES.ONBOARDING);
    } else {
      router.replace(ROUTES.DASHBOARD);
    }
  }, [user, profile, loading, router]);

  if (!loading && user) {
    return <LoadingScreen message="Redirecting…" />;
  }

  return <>{children}</>;
}
