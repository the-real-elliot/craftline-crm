import type { ComponentType } from 'react';
import { Inbox } from 'lucide-react';
import { Button } from '@/components/ui/button';

interface EmptyStateProps {
  icon?: ComponentType<{ className?: string; 'aria-hidden'?: boolean | 'true' | 'false' }>;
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
    <div className="cl-empty-state flex flex-col items-center justify-center py-12 px-4 text-center">
      <div className="flex items-center justify-center h-11 w-11 rounded-xl bg-[#050315]/[0.03] dark:bg-white/[0.04] border border-[#050315]/[0.08] dark:border-white/[0.08] text-cl-text-secondary mb-4">
        <Icon className="h-5 w-5" aria-hidden="true" />
      </div>
      <h3 className="text-base font-semibold text-cl-text-primary mb-1">{title}</h3>
      <p className="text-sm text-cl-text-secondary max-w-sm mb-4">{description}</p>
      {actionLabel && onAction && (
        <Button variant="primary" size="sm" onClick={onAction}>
          {actionLabel}
        </Button>
      )}
    </div>
  );
}
