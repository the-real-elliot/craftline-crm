'use client';

import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { Loader2 } from 'lucide-react';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'outline';
export type ButtonSize = 'sm' | 'md' | 'lg';

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  icon?: ReactNode;
}

const variantStyles: Record<ButtonVariant, string> = {
  primary:
    'bg-cl-primary-solid text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.20),0_1px_2px_rgba(23,37,54,0.14)] hover:bg-cl-primary-solid-hover active:bg-cl-primary',
  secondary: 'bg-cl-primary-10 text-cl-primary-deep hover:bg-cl-primary-20',
  ghost: 'text-cl-text-secondary hover:bg-cl-primary-10 hover:text-cl-text-primary',
  danger:
    'bg-cl-error text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.16),0_1px_2px_rgba(23,37,54,0.12)] hover:opacity-90',
  outline:
    'border border-cl-border bg-cl-surface text-cl-text-primary shadow-cl-sm hover:bg-cl-primary-10/60 hover:border-cl-primary/40',
};

const sizeStyles: Record<ButtonSize, string> = {
  sm: 'h-8 px-3 text-sm gap-1.5',
  md: 'h-9 px-4 text-sm gap-2',
  lg: 'h-10 px-5 text-base gap-2',
};

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = 'primary', size = 'md', loading = false, icon, children, className = '', disabled, type = 'button', ...props },
  ref
) {
  return (
    <button
      ref={ref}
      type={type}
      className={`cl-btn ${variant === 'primary' ? 'cl-btn-primary' : ''} inline-flex items-center justify-center font-medium rounded-[var(--cl-radius-md)] transition-[background-color,color,border-color,transform] duration-100 ease-out active:scale-[0.97] disabled:opacity-50 disabled:pointer-events-none cursor-pointer ${variantStyles[variant]} ${sizeStyles[size]} ${className}`}
      disabled={disabled || loading}
      {...props}
    >
      {loading ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : icon}
      {children}
    </button>
  );
});
