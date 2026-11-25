import type { LucideIcon } from 'lucide-react';
import { Inbox } from 'lucide-react';
import { Button } from '@/components/ui/button';

interface EmptyStateProps {
  icon?: LucideIcon;
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
}

export function EmptyState({
  icon: Icon = Inbox,
  title,
  description,
  actionLabel,
  onAction,
}: EmptyStateProps) {
  return (
    <div className="relative flex flex-col items-center justify-center py-12 px-4 text-center overflow-hidden rounded-[var(--cl-radius-lg)]">
      <div
        aria-hidden="true"
        className="pointer-events-none select-none absolute inset-0 bg-center bg-no-repeat bg-contain opacity-[0.08]"
        style={{ backgroundImage: 'url("/images/backgrounds/blob-sky-accent.svg")' }}
      />
      <div className="relative z-10 flex flex-col items-center">
        <div className="flex items-center justify-center h-12 w-12 rounded-[var(--cl-radius-lg)] bg-cl-primary-10 mb-4">
          <Icon className="h-6 w-6 text-cl-primary-deep" aria-hidden="true" />
        </div>
        <h3 className="text-base font-semibold text-cl-text-primary mb-1">{title}</h3>
        <p className="text-sm text-cl-text-secondary max-w-sm mb-4">{description}</p>
        {actionLabel && onAction && (
          <Button variant="primary" size="sm" onClick={onAction}>
            {actionLabel}
          </Button>
        )}
      </div>
    </div>
  );
}
