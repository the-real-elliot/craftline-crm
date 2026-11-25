'use client';

import { Suspense, useEffect, useRef, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { MailCheck, RefreshCw, LogOut } from 'lucide-react';
import { AuthGuard } from '@/components/auth/auth-guard';
import { useAuthMotion } from '@/components/auth/auth-motion';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/lib/hooks/use-auth';
import { useToast } from '@/components/feedback/toast';
import { ROUTES } from '@/lib/constants/routes';
import { resendVerificationEmail } from '@/lib/services/auth-service';
import {
  appendInviteParam,
  clearPendingInviteId,
  readPendingInviteId,
  sanitizeInviteParam,
  savePendingInviteId,
} from '@/lib/utils/invitations';

function VerifyEmailContent() {
  const { user, profile, refreshUserAndProfile, logout } = useAuth();
  const { addToast } = useToast();
  const router = useRouter();
  const searchParams = useSearchParams();
  const queryInvite = sanitizeInviteParam(searchParams.get('invite'));
  const inviteId = queryInvite ?? readPendingInviteId();

  const [checking, setChecking] = useState(false);
  const [resending, setResending] = useState(false);
  const scopeRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (queryInvite) {
      savePendingInviteId(queryInvite);
    }
  }, [queryInvite]);

  useAuthMotion(scopeRef, null);

  useEffect(() => {
    if (user?.emailVerified) {
      if (profile && !profile.onboardingComplete) {
        router.replace(appendInviteParam(ROUTES.ONBOARDING, inviteId));
      } else {
        router.replace(appendInviteParam(ROUTES.DASHBOARD, inviteId));
      }
    }
  }, [user?.emailVerified, profile, router, inviteId]);

  async function handleCheckStatus() {
    setChecking(true);
    try {
      await refreshUserAndProfile();
      addToast('info', 'Verification status refreshed.');
    } catch (err) {
      addToast('error', err instanceof Error ? err.message : 'Unable to refresh status.');
    } finally {
      setChecking(false);
    }
  }

  async function handleResend() {
    setResending(true);
    try {
      await resendVerificationEmail();
      addToast('success', 'Verification email sent. Please check your inbox.');
    } catch (err) {
      addToast('error', err instanceof Error ? err.message : 'Unable to send verification email.');
    } finally {
      setResending(false);
    }
  }

  async function handleSignOut() {
    clearPendingInviteId();
    await logout();
    router.replace(ROUTES.LOGIN);
  }

  return (
    <div ref={scopeRef} data-auth-enter>
      <Card padding="lg" className="cl-material-elevated shadow-cl-lg p-6 sm:p-7">
        <CardHeader>
          <div className="h-10 w-10 rounded-[var(--cl-radius-lg)] bg-cl-primary-10 flex items-center justify-center mb-3">
            <MailCheck className="h-5 w-5 text-cl-primary-deep" aria-hidden="true" />
          </div>
          <CardTitle className="text-xl tracking-[-0.015em] leading-[1.2]">
            Verify your email address
          </CardTitle>
          <CardDescription>
            We sent a verification link to{' '}
            <span className="font-medium text-cl-text-primary">{user?.email}</span>.{' '}
            {inviteId
              ? 'Verify your email so we can load and let you accept your workspace invitation.'
              : 'Verify your email to continue setting up your workspace'}
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          <div data-auth-stagger>
            <Button
              onClick={handleCheckStatus}
              loading={checking}
              icon={<RefreshCw className="h-4 w-4" aria-hidden="true" />}
              className="w-full"
            >
              I have verified my email
            </Button>
          </div>

          <div data-auth-stagger>
            <Button
              variant="outline"
              onClick={handleResend}
              loading={resending}
              className="w-full"
            >
              Resend verification email
            </Button>
          </div>

          <div className="pt-2 border-t border-cl-border flex items-center justify-between" data-auth-stagger>
            <Button
              variant="ghost"
              size="sm"
              onClick={handleSignOut}
              icon={<LogOut className="h-4 w-4" aria-hidden="true" />}
            >
              Sign out
            </Button>
            <span className="text-xs text-cl-text-secondary">
              Check spam folder if not received
            </span>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

export default function VerifyEmailPage() {
  return (
    <AuthGuard>
      <Suspense fallback={null}>
        <VerifyEmailContent />
      </Suspense>
    </AuthGuard>
  );
}
