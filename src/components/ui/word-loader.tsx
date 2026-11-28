'use client';

interface WordLoaderProps {
  size?: 'sm' | 'md';
  className?: string;
}

const WORDS = ['buttons', 'forms', 'switches', 'cards', 'buttons'] as const;

export function WordLoader({ size = 'md', className = '' }: WordLoaderProps) {
  return (
    <div
      className={`cl-word-loader-card inline-flex items-center justify-center ${
        size === 'sm' ? 'cl-word-loader-card--sm' : ''
      } ${className}`}
    >
      <div className="cl-word-loader">
        <p className="m-0">loading</p>
        <div className="cl-word-loader-words" aria-hidden="true">
          {WORDS.map((word, index) => (
            <span key={`${word}-${index}`} className="cl-word-loader-word">
              {word}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}
