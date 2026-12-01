'use client';

import type { ButtonHTMLAttributes } from 'react';
import { Loader2 } from 'lucide-react';
import { GoogleIcon } from '@/components/auth/google-icon';

interface GoogleSignInButtonProps
  extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children'> {
  loading?: boolean;
  label?: string;
  loadingLabel?: string;
}

/**
 * Enterprise Google Sign-In button aligned with Google Identity branding guidelines:
 * official four-color G mark, neutral crisp surface with hairline border,
 * accessible focus indicator, and subtle press/hover states without decorative glow.
 */
export function GoogleSignInButton({
  loading = false,
  disabled = false,
  label = 'Continue with Google',
  loadingLabel = 'Signing in with Google…',
  className = '',
  type = 'button',
  ...props
}: GoogleSignInButtonProps) {
  const isDisabled = disabled || loading;

  return (
    <button
      type={type}
      disabled={isDisabled}
      aria-busy={loading}
      className={`group relative inline-flex w-full min-h-[44px] h-11 items-center justify-center gap-3 rounded-xl border border-[#dadce0] bg-white px-4 text-[14px] font-medium tracking-[0.01em] text-[#1f1f1f] shadow-[0_1px_2px_rgba(16,24,40,0.05)] transition-[background-color,border-color,box-shadow,transform] duration-150 ease-out hover:bg-[#f8f9fa] hover:border-[#c6c9ce] hover:shadow-[0_1px_3px_rgba(16,24,40,0.08)] active:bg-[#eef0f3] active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#433bff]/40 focus-visible:ring-offset-2 disabled:opacity-60 disabled:pointer-events-none cursor-pointer ${className}`}
      {...props}
    >
      {loading ? (
        <Loader2
          className="h-[18px] w-[18px] shrink-0 animate-spin text-[#5f6368]"
          aria-hidden="true"
        />
      ) : (
        <GoogleIcon className="h-[18px] w-[18px] shrink-0" />
      )}
      <span className="truncate">{loading ? loadingLabel : label}</span>
    </button>
  );
}
