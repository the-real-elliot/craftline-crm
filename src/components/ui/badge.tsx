import type { ReactNode } from 'react';

export type BadgeVariant = 'default' | 'primary' | 'success' | 'warning' | 'error' | 'outline';

interface BadgeProps {
  children: ReactNode;
  variant?: BadgeVariant;
  className?: string;
}

const variantStyles: Record<BadgeVariant, string> = {
  default: 'bg-cl-border/50 text-cl-text-secondary',
  primary: 'bg-cl-primary-10 text-cl-primary-deep',
  success: 'bg-cl-success-10 text-cl-success',
  warning: 'bg-cl-warning-10 text-cl-warning',
  error: 'bg-cl-error-10 text-cl-error',
  outline: 'border border-cl-border text-cl-text-secondary',
};

export function Badge({ children, variant = 'default', className = '' }: BadgeProps) {
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${variantStyles[variant]} ${className}`}
    >
      {children}
    </span>
  );
}
