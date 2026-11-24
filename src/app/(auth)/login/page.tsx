'use client';

import { useState, type FormEvent } from 'react';
import Link from 'next/link';
import { GuestGuard } from '@/components/auth/auth-guard';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { useToast } from '@/components/feedback/toast';
import { ROUTES } from '@/lib/constants/routes';
import { loginWithEmail } from '@/lib/services/auth-service';
import { validateEmail } from '@/lib/utils/validation';

function LoginForm() {
  const { addToast } = useToast();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [emailError, setEmailError] = useState<string | undefined>();
  const [passwordError, setPasswordError] = useState<string | undefined>();
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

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
    <Card padding="lg">
      <CardHeader>
        <CardTitle className="text-xl">Sign in to Craftline</CardTitle>
        <CardDescription>Enter your credentials to access your workspace.</CardDescription>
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

          <Button type="submit" loading={submitting} className="w-full mt-1">
            Sign in
          </Button>
        </form>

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
