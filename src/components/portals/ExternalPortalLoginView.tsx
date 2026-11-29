'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { ArrowRight, CheckCircle2, Globe, Lock, ShieldCheck } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { LoadingScreen } from '@/components/feedback/loading-screen';
import { useToast } from '@/components/feedback/toast';
import { useAuth } from '@/lib/hooks/use-auth';
import { ROUTES } from '@/lib/constants/routes';
import { loginWithEmail, loginWithGoogle, registerWithEmail } from '@/lib/services/auth-service';
import { acceptPortalInvitation } from '@/lib/services/portals-service';

export function ExternalPortalLoginView() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user, profile, loading, logout } = useAuth();
  const { addToast } = useToast();

  const inviteId = searchParams.get('invite') ?? '';
  const rawToken = searchParams.get('token') ?? '';
  const workspaceHint = searchParams.get('ws') ?? '';
  const hasInviteParams = Boolean(inviteId && rawToken);

  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const finalizePortalAccess = async (uid: string, userEmail: string, userName: string) => {
    if (hasInviteParams) {
      await acceptPortalInvitation({
        inviteId,
        rawToken,
        uid,
        email: userEmail,
        displayName: userName,
      });
      addToast('success', 'Portal invitation accepted! Opening your portal...');
    }
    router.push(
      workspaceHint
        ? `${ROUTES.PORTALS.EXTERNAL}?ws=${encodeURIComponent(workspaceHint)}`
        : ROUTES.PORTALS.EXTERNAL
    );
  };

  const handleEmailAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setErrorMsg(null);
    try {
      if (mode === 'register') {
        const res = await registerWithEmail(email, password, displayName || email.split('@')[0]);
        await finalizePortalAccess(
          res.user.uid,
          res.user.email ?? email,
          displayName || res.user.displayName || email
        );
      } else {
        const signedIn = await loginWithEmail(email, password);
        await finalizePortalAccess(
          signedIn.uid,
          signedIn.email ?? email,
          signedIn.displayName ?? email
        );
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to authenticate.';
      setErrorMsg(msg);
      addToast('error', msg);
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogleAuth = async () => {
    setSubmitting(true);
    setErrorMsg(null);
    try {
      const signedIn = await loginWithGoogle();
      await finalizePortalAccess(
        signedIn.uid,
        signedIn.email ?? '',
        signedIn.displayName ?? signedIn.email ?? 'Partner'
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to sign in with Google.';
      setErrorMsg(msg);
      addToast('error', msg);
    } finally {
      setSubmitting(false);
    }
  };

  const handleAcceptWithCurrentSession = async () => {
    if (!user) return;
    setSubmitting(true);
    setErrorMsg(null);
    try {
      await finalizePortalAccess(
        user.uid,
        user.email ?? '',
        profile?.displayName ?? user.displayName ?? user.email ?? 'Partner'
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to accept portal invitation.';
      setErrorMsg(msg);
      addToast('error', msg);
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return <LoadingScreen message="Checking portal authentication…" />;
  }

  return (
    <div className="min-h-screen bg-cl-bg flex flex-col justify-center items-center p-4">
      <div className="w-full max-w-md space-y-5">
        <div className="text-center space-y-2">
          <div className="inline-flex h-11 w-11 items-center justify-center rounded-[var(--cl-radius-lg)] bg-cl-primary-10 text-cl-primary-deep">
            <Globe className="h-5 w-5" />
          </div>
          <h1 className="text-xl font-semibold text-cl-text-primary tracking-tight">
            Client & Vendor External Portal
          </h1>
          <p className="text-xs text-cl-text-secondary max-w-sm mx-auto">
            Dedicated external workspace for viewing your invoices, quotations, purchase orders, and
            shared files — isolated from internal ERP records.
          </p>
        </div>

        <Card padding="lg">
          {hasInviteParams && (
            <div className="mb-4 flex items-start gap-2 rounded-[var(--cl-radius-md)] border border-cl-primary/30 bg-cl-primary-10/50 p-3 text-xs">
              <ShieldCheck className="h-4 w-4 text-cl-primary-deep shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold text-cl-text-primary">Invitation Token Detected</p>
                <p className="text-cl-text-secondary">
                  Sign in or create an account with the exact email address named on your invitation.
                </p>
              </div>
            </div>
          )}

          {errorMsg && (
            <div className="mb-4 rounded-[var(--cl-radius-md)] border border-cl-error/30 bg-cl-error-10/60 p-3 text-xs text-cl-error">
              {errorMsg}
            </div>
          )}

          {user ? (
            <div className="space-y-4">
              <div className="rounded-[var(--cl-radius-md)] border border-cl-border bg-cl-bg p-3 text-xs space-y-1">
                <div className="flex items-center justify-between">
                  <span className="text-cl-text-secondary">Signed in as</span>
                  <Badge variant="success">Authenticated</Badge>
                </div>
                <p className="font-semibold text-cl-text-primary">{user.email}</p>
              </div>

              <Button
                className="w-full"
                loading={submitting}
                icon={hasInviteParams ? <CheckCircle2 className="h-4 w-4" /> : <ArrowRight className="h-4 w-4" />}
                onClick={() => void handleAcceptWithCurrentSession()}
              >
                {hasInviteParams ? 'Accept Invitation & Enter Portal' : 'Continue to External Portal'}
              </Button>

              <Button
                variant="outline"
                className="w-full"
                onClick={() => void logout()}
              >
                Sign Out & Switch Email
              </Button>
            </div>
          ) : (
            <div className="space-y-4">
              <CardHeader className="pb-2">
                <CardTitle className="text-base">
                  {mode === 'login' ? 'External Partner Sign In' : 'Create Partner Account'}
                </CardTitle>
                <CardDescription className="text-xs">
                  {mode === 'login'
                    ? 'Use your invited customer or supplier email'
                    : 'Register the invited email to activate portal access'}
                </CardDescription>
              </CardHeader>

              <CardContent className="pt-2 space-y-3">
                <form onSubmit={handleEmailAuth} className="space-y-3">
                  {mode === 'register' && (
                    <Input
                      label="Full Name"
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      required
                    />
                  )}
                  <Input
                    label="Email Address"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                  />
                  <Input
                    label="Password"
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                  />
                  <Button type="submit" className="w-full" loading={submitting} icon={<Lock className="h-4 w-4" />}>
                    {mode === 'login' ? 'Sign In to Portal' : 'Create Account & Join Portal'}
                  </Button>
                </form>

                <div className="relative py-1">
                  <div className="absolute inset-0 flex items-center">
                    <span className="w-full border-t border-cl-border" />
                  </div>
                  <div className="relative flex justify-center text-[11px] uppercase">
                    <span className="bg-cl-surface px-2 text-cl-text-secondary">Or</span>
                  </div>
                </div>

                <Button
                  variant="outline"
                  className="w-full"
                  loading={submitting}
                  onClick={() => void handleGoogleAuth()}
                >
                  Continue with Google
                </Button>

                <div className="text-center text-xs text-cl-text-secondary pt-1">
                  {mode === 'login' ? (
                    <button
                      type="button"
                      className="text-cl-primary-deep hover:underline cursor-pointer"
                      onClick={() => setMode('register')}
                    >
                      First time accepting an invite? Create portal account
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="text-cl-primary-deep hover:underline cursor-pointer"
                      onClick={() => setMode('login')}
                    >
                      Already registered? Sign in instead
                    </button>
                  )}
                </div>
              </CardContent>
            </div>
          )}
        </Card>

        <div className="text-center text-[11px] text-cl-text-secondary">
          Craftline Business Portals · Strictly Isolated Session ·{' '}
          <Link href={ROUTES.LOGIN} className="hover:underline">
            Internal Staff Login
          </Link>
        </div>
      </div>
    </div>
  );
}
