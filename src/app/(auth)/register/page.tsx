'use client';

import { useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { GuestGuard } from '@/components/auth/auth-guard';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { useToast } from '@/components/feedback/toast';
import { ROUTES } from '@/lib/constants/routes';
import { registerWithEmail } from '@/lib/services/auth-service';
import { validateDisplayName, validateEmail, validatePassword } from '@/lib/utils/validation';

function RegisterForm() {
  const router = useRouter();
  const { addToast } = useToast();

  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  const [errors, setErrors] = useState<{
    displayName?: string;
    email?: string;
    password?: string;
    confirmPassword?: string;
  }>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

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
      router.replace(ROUTES.VERIFY_EMAIL);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to create account.';
      setFormError(msg);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Card padding="lg">
      <CardHeader>
        <CardTitle className="text-xl">Create your Craftline account</CardTitle>
        <CardDescription>Get started with your unified business workspace.</CardDescription>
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

          <Input
            label="Work email"
            type="email"
            name="email"
            autoComplete="email"
            placeholder="you@company.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            error={errors.email}
            disabled={submitting}
            required
          />

          <Input
            label="Password"
            type="password"
            name="password"
            autoComplete="new-password"
            placeholder="At least 8 characters"
            hint="Include uppercase, lowercase, and a number."
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            error={errors.password}
            disabled={submitting}
            required
          />

          <Input
            label="Confirm password"
            type="password"
            name="confirmPassword"
            autoComplete="new-password"
            placeholder="Re-enter your password"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            error={errors.confirmPassword}
            disabled={submitting}
            required
          />

          <Button type="submit" loading={submitting} className="w-full mt-1">
            Create account
          </Button>
        </form>

        <p className="mt-5 text-center text-sm text-cl-text-secondary">
          Already have an account?{' '}
          <Link href={ROUTES.LOGIN} className="font-medium text-cl-primary-deep hover:underline">
            Sign in
          </Link>
        </p>
      </CardContent>
    </Card>
  );
}

export default function RegisterPage() {
  return (
    <GuestGuard>
      <RegisterForm />
    </GuestGuard>
  );
}
