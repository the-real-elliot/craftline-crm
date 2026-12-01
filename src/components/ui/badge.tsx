import type { ReactNode } from 'react';

export type BadgeVariant = 'default' | 'primary' | 'success' | 'warning' | 'error' | 'outline';

interface BadgeProps {
  children: ReactNode;
  variant?: BadgeVariant;
  className?: string;
}

const variantStyles: Record<BadgeVariant, string> = {
  default: 'bg-cl-border/45 text-cl-text-secondary ring-1 ring-inset ring-cl-border/70',
  primary: 'bg-cl-primary-10 text-cl-primary-deep ring-1 ring-inset ring-cl-primary/25',
  success: 'bg-cl-success-10 text-cl-success ring-1 ring-inset ring-cl-success/25',
  warning: 'bg-cl-warning-10 text-cl-warning ring-1 ring-inset ring-cl-warning/25',
  error: 'bg-cl-error-10 text-cl-error ring-1 ring-inset ring-cl-error/25',
  outline: 'border border-cl-border text-cl-text-secondary',
};

export function Badge({ children, variant = 'default', className = '' }: BadgeProps) {
  return (
    <span
      className={`cl-badge inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${variantStyles[variant]} ${className}`}
    >
      {children}
    </span>
  );
}
