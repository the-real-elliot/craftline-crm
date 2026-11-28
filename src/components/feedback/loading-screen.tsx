import { WordLoader } from '@/components/ui/word-loader';

interface LoadingScreenProps {
  message?: string;
}

export function LoadingScreen({ message = 'Loading…' }: LoadingScreenProps) {
  return (
    <div
      className="flex w-full min-h-[50vh] items-center justify-center"
      role="status"
      aria-live="polite"
      aria-label={message}
    >
      <WordLoader />
    </div>
  );
}
