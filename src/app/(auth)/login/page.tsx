'use client';

import { Suspense, useEffect, useRef, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import gsap from 'gsap';
import { useGSAP } from '@gsap/react';
import { toast } from 'sonner';
import { Building2, CheckCircle2, Eye, EyeOff, Lock, Mail, ShieldCheck, Users } from 'lucide-react';
import { GuestGuard } from '@/components/auth/auth-guard';
import { useAuthMotion } from '@/components/auth/auth-motion';
import { ROUTES } from '@/lib/constants/routes';
import { loginWithEmail, loginWithGoogle } from '@/lib/services/auth-service';
import { appendInviteParam, sanitizeInviteParam, savePendingInviteId } from '@/lib/utils/invitations';
import { validateEmail } from '@/lib/utils/validation';

gsap.registerPlugin(useGSAP);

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
  const [emailFocused, setEmailFocused] = useState(false);
  const [passwordFocused, setPasswordFocused] = useState(false);
  const lumenActive = emailFocused || passwordFocused;

  useEffect(() => {
    if (inviteId) {
      savePendingInviteId(inviteId);
    }
  }, [inviteId]);

  useAuthMotion(scopeRef, formError);

  useGSAP(
    () => {
      if (!scopeRef.current) return;
      const mm = gsap.matchMedia();

      mm.add('(prefers-reduced-motion: no-preference)', () => {
        gsap.to('[data-login-float="primary"]', {
          y: -10,
          rotation: 1.5,
          duration: 6.5,
          repeat: -1,
          yoyo: true,
          ease: 'sine.inOut',
        });

        gsap.to('[data-login-float="secondary"]', {
          y: 8,
          rotation: -1.5,
          duration: 8,
          repeat: -1,
          yoyo: true,
          ease: 'sine.inOut',
        });
      });

      return () => mm.revert();
    },
    { scope: scopeRef }
  );

  async function handleGoogleSignIn() {
    setFormError(null);
    setGoogleSubmitting(true);
    const toastId = toast.loading('Connecting with Google…');
    try {
      await loginWithGoogle();
      toast.success('Signed in with Google.', { id: toastId });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to sign in with Google.';
      setFormError(msg);
      toast.error(msg, { id: toastId });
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
    const toastId = toast.loading('Signing in…');
    try {
      await loginWithEmail(email, password);
      toast.success('Signed in successfully.', { id: toastId });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to sign in.';
      setFormError(msg);
      toast.error(msg, { id: toastId });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      ref={scopeRef}
      style={
        {
          '--cl-bg': '#fbfbfe',
          '--cl-surface': '#ffffff',
          '--cl-text-primary': '#050315',
          '--cl-text-secondary': 'rgba(5, 3, 21, 0.65)',
          '--cl-primary': '#2f27ce',
          '--cl-primary-deep': '#2f27ce',
          '--cl-border': 'rgba(47, 39, 206, 0.12)',
        } as React.CSSProperties
      }
      className="w-full rounded-3xl bg-[#fbfbfe] text-[#050315] p-2 sm:p-4 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center"
    >
      {/* Left Soft Lavender-to-White Brand & Material Canvas */}
      <div
        className="hidden lg:flex lg:col-span-6 relative overflow-hidden rounded-3xl p-8 xl:p-10 min-h-[540px] flex-col justify-between bg-gradient-to-br from-[#dedcff] via-[#efeeff] to-[#fbfbfe] text-[#050315] ring-1 ring-inset ring-[#2f27ce]/12 shadow-[inset_0_1px_0_rgba(255,255,255,0.85),0_20px_48px_-16px_rgba(47,39,206,0.12)]"
        data-auth-enter
      >
        {/* Subtle architectural grid overlay */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-40 [background-image:linear-gradient(to_right,rgba(47,39,206,0.06)_1px,transparent_1px),linear-gradient(to_bottom,rgba(47,39,206,0.06)_1px,transparent_1px)] [background-size:36px_36px]"
        />

        {/* Floating abstract Apple-material glass shapes */}
        <div
          aria-hidden="true"
          data-login-float="primary"
          className="pointer-events-none absolute -top-14 -right-12 h-64 w-64 rounded-full bg-gradient-to-br from-[#433bff]/20 via-[#dedcff]/60 to-transparent blur-2xl"
        />
        <div
          aria-hidden="true"
          data-login-float="secondary"
          className="pointer-events-none absolute -bottom-16 -left-12 h-60 w-60 rounded-full bg-gradient-to-tr from-[#2f27ce]/15 via-[#dedcff]/70 to-transparent blur-2xl"
        />

        <div className="relative z-10 space-y-4">
          <span className="inline-flex items-center gap-2 rounded-full bg-white/75 px-3 py-1 text-[11px] font-medium tracking-[0.01em] text-[#2f27ce] ring-1 ring-inset ring-[#2f27ce]/15 backdrop-blur-md shadow-[inset_0_1px_0_rgba(255,255,255,0.9)]">
            <Lock className="h-3 w-3 text-[#2f27ce]" aria-hidden="true" />
            End-to-end workspace isolation
          </span>

          <h2 className="text-[30px] font-semibold tracking-[-0.03em] leading-[1.12] text-[#050315]">
            Your workspace, ready where you left it
          </h2>
          <p className="text-[13.5px] text-[#050315]/70 leading-relaxed max-w-md">
            Sign in to manage active modules, review CRM pipeline movement, and collaborate across
            your organization.
          </p>
        </div>

        {/* Layered Glass Feature Stack */}
        <div className="relative z-10 flex flex-col gap-3 my-6">
          {WORKSPACE_HIGHLIGHTS.map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.title}
                data-auth-stagger
                className="flex items-start gap-3.5 rounded-2xl bg-white/70 p-3.5 backdrop-blur-xl ring-1 ring-inset ring-[#2f27ce]/10 shadow-[inset_0_1px_0_rgba(255,255,255,0.9),0_4px_16px_-6px_rgba(47,39,206,0.08)]"
              >
                <span className="h-9 w-9 rounded-xl bg-[#dedcff]/75 ring-1 ring-inset ring-[#2f27ce]/15 flex items-center justify-center shrink-0">
                  <Icon className="h-4 w-4 text-[#2f27ce]" strokeWidth={1.75} aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <p className="text-[13.5px] font-medium tracking-[-0.01em] text-[#050315]">
                    {item.title}
                  </p>
                  <p className="text-xs text-[#050315]/65 mt-0.5 leading-relaxed">{item.detail}</p>
                </div>
              </div>
            );
          })}
        </div>

        {/* Floating Status Bar */}
        <div
          data-auth-stagger
          className="relative z-10 rounded-2xl bg-white/80 px-4 py-3 backdrop-blur-xl ring-1 ring-inset ring-[#2f27ce]/12 shadow-[inset_0_1px_0_rgba(255,255,255,0.95),0_6px_18px_-6px_rgba(47,39,206,0.1)] flex items-center justify-between gap-4"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="h-2 w-2 rounded-full bg-emerald-500 shrink-0" aria-hidden="true" />
            <div className="min-w-0">
              <p className="text-xs font-mono font-medium text-[#050315] truncate">
                org/acme/main-workspace
              </p>
              <p className="text-[11px] text-[#050315]/60">CRM active · Sample workspace</p>
            </div>
          </div>
          <span className="inline-flex items-center gap-1.5 text-xs font-mono font-medium text-[#2f27ce] tabular-nums shrink-0">
            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" aria-hidden="true" />
            $118,400
          </span>
        </div>
      </div>

      {/* Right Soft UI / Neumorphic Sign-In Card with Luminous Lighting & Switch */}
      <div className="lg:col-span-6 w-full max-w-[390px] mx-auto" data-auth-enter>
        <div
          className={`relative overflow-hidden rounded-[40px] bg-[linear-gradient(0deg,#ffffff_0%,#f8f9fd_100%)] px-8 py-7 border-[5px] border-white transition-shadow duration-500 ${
            lumenActive
              ? 'shadow-[inset_0_18px_28px_-14px_rgba(67,59,255,0.38),0_30px_40px_-18px_rgba(67,59,255,0.28)]'
              : 'shadow-[0_30px_30px_-20px_rgba(47,39,206,0.15)]'
          }`}
        >
          {/* Luminous Lighting Layer (slit + volumetric lumen cone) */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 overflow-hidden rounded-[35px] [perspective:400px]"
          >
            {/* Top light slit */}
            <div
              className={`mx-auto mt-3.5 h-2.5 w-[54%] rounded-full [transform:rotateX(-72deg)] transition-all duration-500 ${
                lumenActive
                  ? 'bg-white shadow-[0_0_16px_4px_rgba(67,59,255,0.55),0_0_6px_1px_#ffffff]'
                  : 'bg-[#2f27ce]/15 shadow-none'
              }`}
            />

            {/* Volumetric lumen beams */}
            <div
              className={`pointer-events-none absolute inset-x-0 top-0 h-56 transition-opacity duration-500 [perspective:400px] ${
                lumenActive ? 'opacity-100' : 'opacity-0'
              }`}
            >
              <div className="mx-auto mt-4 h-10 w-[58%] bg-gradient-to-b from-[#433bff]/30 via-[#818cf8]/15 to-transparent [transform:rotateX(-38deg)]" />
              <div className="mx-auto -mt-8 h-40 w-[72%] rounded-b-full bg-gradient-to-b from-[#433bff]/22 via-[#dedcff]/35 to-transparent blur-xl [transform:rotateX(-30deg)]" />
              <div className="mx-auto -mt-36 h-36 w-[46%] rounded-b-full bg-gradient-to-b from-white/70 via-[#818cf8]/20 to-transparent blur-lg [transform:rotateX(18deg)]" />
            </div>
          </div>

          {/* Card Header */}
          <h1 className="relative z-10 text-center font-black text-[30px] tracking-[-0.02em] text-[#2f27ce] pt-2">
            Sign In
          </h1>

          {inviteId && (
            <div
              className="mt-4 rounded-[16px] bg-[#dedcff]/45 px-3.5 py-2.5 text-xs text-[#050315] ring-1 ring-inset ring-[#2f27ce]/20 flex items-start gap-2.5"
              role="status"
            >
              <Mail className="h-4 w-4 text-[#2f27ce] shrink-0 mt-0.5" aria-hidden="true" />
              <span className="leading-relaxed">
                Workspace invitation detected. Sign in with your invited email to review it.
              </span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-5 flex flex-col" noValidate>
            {formError && (
              <div
                data-auth-alert
                className="mb-2 rounded-[16px] bg-red-500/10 px-3.5 py-2.5 text-[12px] text-red-600 ring-1 ring-inset ring-red-500/25"
                role="alert"
              >
                {formError}
              </div>
            )}

            <div data-auth-stagger>
              <input
                type="email"
                name="email"
                autoComplete="email"
                spellCheck={false}
                placeholder="E-mail"
                aria-label="Email address"
                aria-invalid={Boolean(emailError)}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                onFocus={() => setEmailFocused(true)}
                onBlur={() => setEmailFocused(false)}
                disabled={submitting}
                required
                className="w-full bg-white border-y-0 border-x-2 border-transparent px-5 py-3.5 rounded-[20px] mt-3.5 text-sm text-[#050315] placeholder:text-[#aaaaaa] shadow-[0_10px_10px_-5px_rgba(222,220,255,0.9)] focus:outline-none focus:border-x-[#433bff] disabled:opacity-50 transition-[border-color,box-shadow] duration-150"
              />
              {emailError && (
                <p className="mt-1.5 ml-3 text-[11px] text-red-600" role="alert">
                  {emailError}
                </p>
              )}
            </div>

            <div data-auth-stagger>
              <div className="relative mt-3.5">
                <input
                  type={showPassword ? 'text' : 'password'}
                  name="password"
                  autoComplete="current-password"
                  placeholder="Password"
                  aria-label="Password"
                  aria-invalid={Boolean(passwordError)}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  onFocus={() => setPasswordFocused(true)}
                  onBlur={() => setPasswordFocused(false)}
                  disabled={submitting}
                  required
                  className="w-full bg-white border-y-0 border-x-2 border-transparent pl-5 pr-11 py-3.5 rounded-[20px] text-sm text-[#050315] placeholder:text-[#aaaaaa] shadow-[0_10px_10px_-5px_rgba(222,220,255,0.9)] focus:outline-none focus:border-x-[#433bff] disabled:opacity-50 transition-[border-color,box-shadow] duration-150"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-3 top-1/2 -translate-y-1/2 h-7 w-7 inline-flex items-center justify-center rounded-full text-[#050315]/45 hover:text-[#433bff] active:scale-[0.92] transition-[color,transform] duration-150 cursor-pointer"
                >
                  {showPassword ? (
                    <EyeOff className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <Eye className="h-4 w-4" aria-hidden="true" />
                  )}
                </button>
              </div>
              {passwordError && (
                <p className="mt-1.5 ml-3 text-[11px] text-red-600" role="alert">
                  {passwordError}
                </p>
              )}
            </div>

            <span className="block mt-2.5 ml-2.5" data-auth-stagger>
              <Link
                href={ROUTES.FORGOT_PASSWORD}
                className="text-[11px] font-medium text-[#433bff] hover:text-[#2f27ce] transition-colors"
              >
                Forgot Password ?
              </Link>
            </span>

            <div data-auth-stagger className="my-5 flex justify-center">
              <button
                type="submit"
                disabled={submitting || googleSubmitting}
                className="w-full text-[16px] px-[3.3em] py-[1em] cursor-pointer [transform:perspective(200px)_rotateX(15deg)] hover:[transform:perspective(180px)_rotateX(30deg)_translateY(2px)] active:[transform:perspective(170px)_rotateX(36deg)_translateY(5px)] text-white font-black border-0 border-b-2 border-b-[rgba(70,135,252,1)] rounded-[5px] bg-[linear-gradient(0deg,rgba(63,94,251,1)_0%,rgba(70,135,252,1)_100%)] shadow-[0_40px_29px_0_rgba(63,94,251,0.2)] will-change-transform transition-[transform,opacity] duration-300 disabled:opacity-55 disabled:pointer-events-none"
              >
                {submitting ? 'Signing In…' : 'Sign In'}
              </button>
            </div>
          </form>

          <div className="mt-2" data-auth-stagger>
            <span className="block text-center text-[10px] text-[#aaaaaa]">Or Sign in with</span>
            <div className="w-full flex justify-center mt-2">
              <button
                type="button"
                onClick={handleGoogleSignIn}
                disabled={submitting || googleSubmitting}
                aria-label="Sign in with Google"
                className="w-10 h-10 aspect-square rounded-full border-[5px] border-white p-1 grid place-content-center bg-[linear-gradient(45deg,#050315_0%,#4e4c66_100%)] shadow-[0_12px_10px_-8px_rgba(47,39,206,0.22)] hover:scale-[1.2] active:scale-[0.9] disabled:opacity-50 transition-transform duration-200 ease-in-out cursor-pointer"
              >
                <svg className="h-[1em] w-[1em] fill-white m-auto" viewBox="0 0 488 512" aria-hidden="true">
                  <path d="M488 261.8C488 403.3 391.1 504 248 504 110.8 504 0 393.2 0 256S110.8 8 248 8c66.8 0 123 24.5 166.3 64.9l-67.5 64.9C258.5 52.6 94.3 116.6 94.3 256c0 86.5 69.1 156.6 153.7 156.6 98.2 0 135-70.4 140.8-106.9H248v-85.3h236.1c2.3 12.7 3.9 24.9 3.9 41.4z" />
                </svg>
              </button>
            </div>
          </div>

          <span className="block text-center mt-4" data-auth-stagger>
            <Link
              href={appendInviteParam(ROUTES.REGISTER, inviteId)}
              className="text-[11px] font-medium text-[#433bff] hover:text-[#2f27ce] transition-colors"
            >
              New to Craftline? Create an account
            </Link>
          </span>
        </div>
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
