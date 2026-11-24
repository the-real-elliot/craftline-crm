import { Spinner } from '@/components/ui/spinner';

interface LoadingScreenProps {
  message?: string;
}

export function LoadingScreen({ message = 'Loading…' }: LoadingScreenProps) {
  return (
    <div className="flex flex-col items-center justify-center min-h-[400px] gap-3" role="status" aria-live="polite">
      <Spinner size="lg" />
      <p className="text-sm text-cl-text-secondary">{message}</p>
    </div>
  );
}
