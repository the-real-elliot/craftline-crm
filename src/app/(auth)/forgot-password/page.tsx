'use client';

import { useRef, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { CheckCircle2 } from 'lucide-react';
import { GuestGuard } from '@/components/auth/auth-guard';
import { useAuthMotion } from '@/components/auth/auth-motion';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { ROUTES } from '@/lib/constants/routes';
import { sendPasswordReset } from '@/lib/services/auth-service';
import { validateEmail } from '@/lib/utils/validation';

function ForgotPasswordForm() {
  const [email, setEmail] = useState('');
  const [emailError, setEmailError] = useState<string | undefined>();
  const [formError, setFormError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const scopeRef = useRef<HTMLDivElement>(null);

  useAuthMotion(scopeRef, formError);

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setFormError(null);

    const check = validateEmail(email);
    setEmailError(check.error);
    if (!check.valid) return;

    setSubmitting(true);
    try {
      await sendPasswordReset(email);
      setSent(true);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to send reset email.';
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
            Reset your password
          </CardTitle>
          <CardDescription>
            Enter your account email and we will send you a password reset link
          </CardDescription>
        </CardHeader>
        <CardContent>
          {sent ? (
            <div className="flex flex-col items-center text-center py-4 gap-3">
              <div className="h-10 w-10 rounded-full bg-cl-success-10 flex items-center justify-center">
                <CheckCircle2 className="h-5 w-5 text-cl-success" aria-hidden="true" />
              </div>
              <div className="space-y-1">
                <p className="text-sm font-medium text-cl-text-primary">Check your inbox</p>
                <p className="text-sm text-cl-text-secondary">
                  If an account exists for <span className="font-medium text-cl-text-primary">{email}</span>,
                  a password reset link has been sent.
                </p>
              </div>
              <Link
                href={ROUTES.LOGIN}
                className="mt-2 text-sm font-medium text-cl-primary-deep hover:underline"
              >
                Return to sign in
              </Link>
            </div>
          ) : (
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
                  label="Email address"
                  type="email"
                  name="email"
                  autoComplete="email"
                  spellCheck={false}
                  placeholder="you@company.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  error={emailError}
                  disabled={submitting}
                  required
                />
              </div>

              <div data-auth-stagger>
                <Button type="submit" loading={submitting} className="w-full">
                  Send reset link
                </Button>
              </div>

              <div className="text-center" data-auth-stagger>
                <Link
                  href={ROUTES.LOGIN}
                  className="text-sm font-medium text-cl-text-secondary hover:text-cl-text-primary transition-colors duration-150"
                >
                  Back to sign in
                </Link>
              </div>
            </form>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

export default function ForgotPasswordPage() {
  return (
    <GuestGuard>
      <ForgotPasswordForm />
    </GuestGuard>
  );
}
