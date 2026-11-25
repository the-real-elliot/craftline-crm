'use client';

import { useState, type FormEvent } from 'react';
import Link from 'next/link';
import { GuestGuard } from '@/components/auth/auth-guard';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { useToast } from '@/components/feedback/toast';
import { ROUTES } from '@/lib/constants/routes';
import { loginWithEmail, loginWithGoogle } from '@/lib/services/auth-service';
import { validateEmail } from '@/lib/utils/validation';

function LoginForm() {
  const { addToast } = useToast();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [emailError, setEmailError] = useState<string | undefined>();
  const [passwordError, setPasswordError] = useState<string | undefined>();
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [googleSubmitting, setGoogleSubmitting] = useState(false);

  async function handleGoogleSignIn() {
    setFormError(null);
    setGoogleSubmitting(true);
    try {
      await loginWithGoogle();
      addToast('success', 'Signed in with Google.');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to sign in with Google.';
      setFormError(msg);
    } finally {
      setGoogleSubmitting(false);
    }
  }

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setFormError(null);

    const emailCheck = validateEmail(email);
    setEmailError(emailCheck.error);

    const passErr = password ? undefined : 'Password is required.';
    setPasswordError(passErr);

    if (!emailCheck.valid || passErr) return;

    setSubmitting(true);
    try {
      await loginWithEmail(email, password);
      addToast('success', 'Signed in successfully.');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to sign in.';
      setFormError(msg);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Card padding="lg" className="cl-material-elevated shadow-cl-lg p-6 sm:p-7">
      <CardHeader>
        <CardTitle className="text-xl tracking-[-0.015em] leading-[1.2]">
          Sign in to Craftline
        </CardTitle>
        <CardDescription>Enter your credentials to access your workspace</CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit} className="flex flex-col gap-4" noValidate>
          {formError && (
            <div
              className="rounded-[var(--cl-radius-md)] border border-cl-error/40 bg-cl-error-10 px-3 py-2.5 text-sm text-cl-error"
              role="alert"
            >
              {formError}
            </div>
          )}

          <Input
            label="Email address"
            type="email"
            name="email"
            autoComplete="email"
            placeholder="you@company.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            error={emailError}
            disabled={submitting}
            required
          />

          <div className="flex flex-col gap-1.5">
            <Input
              label="Password"
              type="password"
              name="password"
              autoComplete="current-password"
              placeholder="Enter your password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              error={passwordError}
              disabled={submitting}
              required
            />
            <div className="flex justify-end">
              <Link
                href={ROUTES.FORGOT_PASSWORD}
                className="text-xs font-medium text-cl-primary-deep hover:underline"
              >
                Forgot password?
              </Link>
            </div>
          </div>

          <Button type="submit" loading={submitting} disabled={googleSubmitting} className="w-full mt-1">
            Sign in
          </Button>
        </form>

        <div className="my-4 flex items-center gap-3">
          <div className="h-px flex-1 bg-cl-border" />
          <span className="text-xs text-cl-text-secondary">or</span>
          <div className="h-px flex-1 bg-cl-border" />
        </div>

        <Button
          variant="outline"
          onClick={handleGoogleSignIn}
          loading={googleSubmitting}
          disabled={submitting}
          className="w-full"
          icon={
            <svg className="h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="#4285F4"
                d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
              />
              <path
                fill="#34A853"
                d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
              />
              <path
                fill="#FBBC05"
                d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
              />
              <path
                fill="#EA4335"
                d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
              />
            </svg>
          }
        >
          Continue with Google
        </Button>

        <p className="mt-5 text-center text-sm text-cl-text-secondary">
          New to Craftline?{' '}
          <Link href={ROUTES.REGISTER} className="font-medium text-cl-primary-deep hover:underline">
            Create an account
          </Link>
        </p>
      </CardContent>
    </Card>
  );
}

export default function LoginPage() {
  return (
    <GuestGuard>
      <LoginForm />
    </GuestGuard>
  );
}
