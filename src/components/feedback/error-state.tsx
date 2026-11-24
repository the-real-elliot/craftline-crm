import { AlertTriangle } from 'lucide-react';
import { Button } from '@/components/ui/button';

interface ErrorStateProps {
  title?: string;
  message: string;
  onRetry?: () => void;
}

export function ErrorState({
  title = 'Something went wrong',
  message,
  onRetry,
}: ErrorStateProps) {
  return (
    <div className="flex flex-col items-center justify-center py-12 px-4 text-center" role="alert">
      <div className="flex items-center justify-center h-12 w-12 rounded-[var(--cl-radius-lg)] bg-cl-error-10 mb-4">
        <AlertTriangle className="h-6 w-6 text-cl-error" aria-hidden="true" />
      </div>
      <h3 className="text-base font-semibold text-cl-text-primary mb-1">{title}</h3>
      <p className="text-sm text-cl-text-secondary max-w-sm mb-4">{message}</p>
      {onRetry && (
        <Button variant="outline" size="sm" onClick={onRetry}>
          Try again
        </Button>
      )}
    </div>
  );
}
