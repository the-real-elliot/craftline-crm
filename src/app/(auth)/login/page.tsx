'use client';

import { Suspense, useEffect, useRef, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Building2, CheckCircle2, Eye, EyeOff, Mail, ShieldCheck, Users } from 'lucide-react';
import { GuestGuard } from '@/components/auth/auth-guard';
import { GoogleIcon } from '@/components/auth/google-icon';
import { useAuthMotion } from '@/components/auth/auth-motion';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { useToast } from '@/components/feedback/toast';
import { ROUTES } from '@/lib/constants/routes';
import { loginWithEmail, loginWithGoogle } from '@/lib/services/auth-service';
import { appendInviteParam, sanitizeInviteParam, savePendingInviteId } from '@/lib/utils/invitations';
import { validateEmail } from '@/lib/utils/validation';

const WORKSPACE_HIGHLIGHTS = [
  {
    icon: Building2,
    title: 'Multi-tenant workspaces',
    detail: 'Isolated organization boundaries with instant workspace switching',
  },
  {
    icon: ShieldCheck,
    title: 'Role-based permissions',
    detail: 'Five-tier access control enforced at the database layer',
  },
  {
    icon: Users,
    title: 'Live CRM pipeline',
    detail: 'Track contacts, qualified leads, deals, and follow-ups in one shell',
  },
];

function LoginForm() {
  const { addToast } = useToast();
  const scopeRef = useRef<HTMLDivElement>(null);
  const searchParams = useSearchParams();
  const inviteId = sanitizeInviteParam(searchParams.get('invite'));

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [emailError, setEmailError] = useState<string | undefined>();
  const [passwordError, setPasswordError] = useState<string | undefined>();
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [googleSubmitting, setGoogleSubmitting] = useState(false);

  useEffect(() => {
    if (inviteId) {
      savePendingInviteId(inviteId);
    }
  }, [inviteId]);

  useAuthMotion(scopeRef, formError);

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
    <div
      ref={scopeRef}
      className="w-full grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center"
    >
      {/* Left editorial & workspace summary column */}
      <div className="hidden lg:flex lg:col-span-6 flex-col gap-6" data-auth-enter>
        <div>
          <p className="font-mono text-xs text-cl-primary-deep mb-2.5">Workspace Sign-In</p>
          <h1 className="text-3xl font-semibold tracking-[-0.025em] text-cl-text-primary leading-[1.12]">
            Your workspace, ready where you left it
          </h1>
          <p className="mt-3 text-sm text-cl-text-secondary leading-relaxed max-w-md">
            Sign in to manage active modules, review CRM pipeline movement, and collaborate across
            your organization.
          </p>
        </div>

        <ul className="flex flex-col gap-3">
          {WORKSPACE_HIGHLIGHTS.map((item) => {
            const Icon = item.icon;
            return (
              <li
                key={item.title}
                data-auth-stagger
                className="flex items-start gap-3 p-3.5 rounded-[var(--cl-radius-lg)] border border-cl-border bg-cl-surface/85 shadow-cl-sm"
              >
                <span className="h-8 w-8 rounded-[var(--cl-radius-md)] bg-cl-primary-10 flex items-center justify-center shrink-0">
                  <Icon className="h-4 w-4 text-cl-primary-deep" strokeWidth={1.75} aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-medium text-cl-text-primary">{item.title}</p>
                  <p className="text-xs text-cl-text-secondary mt-0.5">{item.detail}</p>
                </div>
              </li>
            );
          })}
        </ul>

        <div
          data-auth-stagger
          className="rounded-[var(--cl-radius-lg)] border border-cl-border bg-cl-surface p-3.5 shadow-cl-sm flex items-center justify-between gap-4"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="h-2 w-2 rounded-full bg-cl-success shrink-0" aria-hidden="true" />
            <div className="min-w-0">
              <p className="text-xs font-mono font-medium text-cl-text-primary truncate">
                org/acme/main-workspace
              </p>
              <p className="text-[11px] text-cl-text-secondary">CRM active · Sample workspace</p>
            </div>
          </div>
          <span className="inline-flex items-center gap-1 text-xs font-mono font-medium text-cl-primary-deep tabular-nums shrink-0">
            <CheckCircle2 className="h-3.5 w-3.5 text-cl-success" aria-hidden="true" />
            $118,400
          </span>
        </div>
      </div>

      {/* Right elevated sign-in card */}
      <div className="lg:col-span-6 w-full max-w-md mx-auto lg:ml-auto lg:mr-0" data-auth-enter>
        <Card padding="lg" className="cl-material-elevated shadow-cl-lg p-6 sm:p-7">
          <CardHeader>
            <CardTitle className="text-xl tracking-[-0.015em] leading-[1.2]">
              Sign in to Craftline
            </CardTitle>
            <CardDescription>
              {inviteId
                ? 'Sign in with your invited email address to review and join the workspace'
                : 'Enter your credentials to access your workspace'}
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
                  Workspace invitation detected. Sign in or create an account matching the invited email to review it.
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

              <div className="flex flex-col gap-1.5" data-auth-stagger>
                <Input
                  label="Password"
                  type={showPassword ? 'text' : 'password'}
                  name="password"
                  autoComplete="current-password"
                  placeholder="Enter your password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  error={passwordError}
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
                <div className="flex justify-end">
                  <Link
                    href={ROUTES.FORGOT_PASSWORD}
                    className="text-xs font-medium text-cl-primary-deep hover:underline"
                  >
                    Forgot password?
                  </Link>
                </div>
              </div>

              <div data-auth-stagger>
                <Button type="submit" loading={submitting} disabled={googleSubmitting} className="w-full mt-1">
                  Sign in
                </Button>
              </div>
            </form>

            <div className="my-4 flex items-center gap-3" data-auth-stagger>
              <div className="h-px flex-1 bg-cl-border" />
              <span className="text-xs text-cl-text-secondary">or</span>
              <div className="h-px flex-1 bg-cl-border" />
            </div>

            <div data-auth-stagger>
              <Button
                variant="outline"
                onClick={handleGoogleSignIn}
                loading={googleSubmitting}
                disabled={submitting}
                className="w-full"
                icon={<GoogleIcon />}
              >
                Continue with Google
              </Button>
            </div>

            <p className="mt-5 text-center text-sm text-cl-text-secondary" data-auth-stagger>
              New to Craftline?{' '}
              <Link
                href={appendInviteParam(ROUTES.REGISTER, inviteId)}
                className="font-medium text-cl-primary-deep hover:underline"
              >
                Create an account
              </Link>
            </p>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <GuestGuard>
      <Suspense fallback={null}>
        <LoginForm />
      </Suspense>
    </GuestGuard>
  );
}
