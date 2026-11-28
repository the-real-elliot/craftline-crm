import { WordLoader } from '@/components/ui/word-loader';

interface SpinnerProps {
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

export function Spinner({ size = 'md', className = '' }: SpinnerProps) {
  return (
    <WordLoader
      size={size === 'sm' ? 'sm' : 'md'}
      className={className}
    />
  );
}
