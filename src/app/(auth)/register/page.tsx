'use client';

import { Suspense, useEffect, useRef, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Eye, EyeOff, Mail } from 'lucide-react';
import { GuestGuard } from '@/components/auth/auth-guard';
import { GoogleSignInButton } from '@/components/auth/google-sign-in-button';
import { useAuthMotion } from '@/components/auth/auth-motion';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { useToast } from '@/components/feedback/toast';
import { ROUTES } from '@/lib/constants/routes';
import { loginWithGoogle, registerWithEmail } from '@/lib/services/auth-service';
import { appendInviteParam, sanitizeInviteParam, savePendingInviteId } from '@/lib/utils/invitations';
import { validateDisplayName, validateEmail, validatePassword } from '@/lib/utils/validation';

function RegisterForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const inviteId = sanitizeInviteParam(searchParams.get('invite'));
  const { addToast } = useToast();
  const scopeRef = useRef<HTMLDivElement>(null);
  const googleInFlightRef = useRef(false);

  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const [errors, setErrors] = useState<{
    displayName?: string;
    email?: string;
    password?: string;
    confirmPassword?: string;
  }>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [googleSubmitting, setGoogleSubmitting] = useState(false);

  useEffect(() => {
    if (inviteId) {
      savePendingInviteId(inviteId);
    }
  }, [inviteId]);

  useAuthMotion(scopeRef, formError);

  async function handleGoogleSignUp() {
    if (googleInFlightRef.current || submitting) return;
    googleInFlightRef.current = true;
    setFormError(null);
    setGoogleSubmitting(true);
    try {
      await loginWithGoogle();
      addToast('success', 'Signed in with Google.');
    } catch (err) {
      const code = (err as { code?: string } | null)?.code;
      const msg = err instanceof Error ? err.message : 'Unable to sign in with Google.';
      if (code === 'auth/popup-closed-by-user') {
        addToast('info', msg);
      } else {
        setFormError(msg);
      }
    } finally {
      googleInFlightRef.current = false;
      setGoogleSubmitting(false);
    }
  }

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setFormError(null);

    const nameCheck = validateDisplayName(displayName);
    const emailCheck = validateEmail(email);
    const passCheck = validatePassword(password);
    const confirmErr =
      confirmPassword !== password ? 'Passwords do not match.' : undefined;

    setErrors({
      displayName: nameCheck.error,
      email: emailCheck.error,
      password: passCheck.error,
      confirmPassword: confirmErr,
    });

    if (!nameCheck.valid || !emailCheck.valid || !passCheck.valid || confirmErr) {
      return;
    }

    setSubmitting(true);
    try {
      const result = await registerWithEmail(email, password, displayName);
      if (result.verificationSent) {
        addToast('success', 'Account created. Verification email sent.');
      } else {
        addToast('info', 'Account created. You can request a verification email below.');
      }
      router.replace(appendInviteParam(ROUTES.VERIFY_EMAIL, inviteId));
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to create account.';
      setFormError(msg);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div ref={scopeRef} data-auth-enter>
      <Card padding="lg" className="cl-material-elevated shadow-cl-lg p-6 sm:p-7">
        <CardHeader>
          <CardTitle className="text-xl tracking-[-0.015em] leading-[1.2]">
            Create your Craftline account
          </CardTitle>
          <CardDescription>
            {inviteId
              ? 'Register with your invited work email to review your workspace invitation'
              : 'Get started with your unified business workspace'}
          </CardDescription>
        </CardHeader>
        <CardContent>
          {inviteId && (
            <div
              className="mb-4 rounded-[var(--cl-radius-md)] border border-cl-primary/35 bg-cl-primary-10/60 px-3 py-2.5 text-xs text-cl-text-primary flex items-start gap-2"
              role="status"
            >
              <Mail className="h-4 w-4 text-cl-primary-deep shrink-0 mt-0.5" aria-hidden="true" />
              <span>
                Use the same email address that received the workspace invitation, then verify your email to join.
              </span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="flex flex-col gap-4" noValidate>
            {formError && (
              <div
                data-auth-alert
                className="rounded-[var(--cl-radius-md)] border border-cl-error/40 bg-cl-error-10 px-3 py-2.5 text-sm text-cl-error"
                role="alert"
              >
                {formError}
              </div>
            )}

            <div data-auth-stagger>
              <Input
                label="Full name"
                type="text"
                name="displayName"
                autoComplete="name"
                placeholder="Alex Morgan"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                error={errors.displayName}
                disabled={submitting}
                required
              />
            </div>

            <div data-auth-stagger>
              <Input
                label="Work email"
                type="email"
                name="email"
                autoComplete="email"
                spellCheck={false}
                placeholder="you@company.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                error={errors.email}
                disabled={submitting}
                required
              />
            </div>

            <div data-auth-stagger>
              <Input
                label="Password"
                type={showPassword ? 'text' : 'password'}
                name="password"
                autoComplete="new-password"
                placeholder="At least 8 characters"
                hint="Include uppercase, lowercase, and a number."
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                error={errors.password}
                disabled={submitting}
                required
                endAdornment={
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="h-7 w-7 inline-flex items-center justify-center rounded-[var(--cl-radius-sm)] text-cl-text-secondary hover:text-cl-text-primary hover:bg-cl-primary-10/60 active:scale-[0.95] transition-[color,background-color,transform] duration-100 ease-out cursor-pointer"
                  >
                    {showPassword ? (
                      <EyeOff className="h-4 w-4" aria-hidden="true" />
                    ) : (
                      <Eye className="h-4 w-4" aria-hidden="true" />
                    )}
                  </button>
                }
              />
            </div>

            <div data-auth-stagger>
              <Input
                label="Confirm password"
                type={showConfirmPassword ? 'text' : 'password'}
                name="confirmPassword"
                autoComplete="new-password"
                placeholder="Re-enter your password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                error={errors.confirmPassword}
                disabled={submitting}
                required
                endAdornment={
                  <button
                    type="button"
                    onClick={() => setShowConfirmPassword((v) => !v)}
                    aria-label={showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'}
                    className="h-7 w-7 inline-flex items-center justify-center rounded-[var(--cl-radius-sm)] text-cl-text-secondary hover:text-cl-text-primary hover:bg-cl-primary-10/60 active:scale-[0.95] transition-[color,background-color,transform] duration-100 ease-out cursor-pointer"
                  >
                    {showConfirmPassword ? (
                      <EyeOff className="h-4 w-4" aria-hidden="true" />
                    ) : (
                      <Eye className="h-4 w-4" aria-hidden="true" />
                    )}
                  </button>
                }
              />
            </div>

            <div data-auth-stagger>
              <Button type="submit" loading={submitting} disabled={googleSubmitting} className="w-full mt-1">
                Create account
              </Button>
            </div>
          </form>

          <div className="my-4 flex items-center gap-3" data-auth-stagger>
            <div className="h-px flex-1 bg-cl-border" />
            <span className="text-xs text-cl-text-secondary">or</span>
            <div className="h-px flex-1 bg-cl-border" />
          </div>

          <div data-auth-stagger>
            <GoogleSignInButton
              onClick={handleGoogleSignUp}
              loading={googleSubmitting}
              disabled={submitting}
              label="Continue with Google"
              loadingLabel="Signing in with Google…"
            />
          </div>

          <p className="mt-5 text-center text-sm text-cl-text-secondary" data-auth-stagger>
            Already have an account?{' '}
            <Link
              href={appendInviteParam(ROUTES.LOGIN, inviteId)}
              className="font-medium text-cl-primary-deep hover:underline"
            >
              Sign in
            </Link>
          </p>
        </CardContent>
      </Card>
    </div>
  );
}

export default function RegisterPage() {
  return (
    <GuestGuard>
      <Suspense fallback={null}>
        <RegisterForm />
      </Suspense>
    </GuestGuard>
  );
}
