'use client';

import { useTheme } from '@/lib/contexts/theme-context';

interface ThemedBackgroundProps {
  variant?: 'horizon' | 'blob';
  className?: string;
  opacityClass?: string;
}

/**
 * Renders Craftline's local SVG background assets with theme-aware selection
 * and pointer-events disabled so foreground UI remains crisp and accessible.
 */
export function ThemedBackground({
  variant = 'horizon',
  className = '',
  opacityClass = 'opacity-30',
}: ThemedBackgroundProps) {
  const { resolvedTheme } = useTheme();

  const src =
    variant === 'blob'
      ? '/images/backgrounds/blob-sky-accent.svg'
      : resolvedTheme === 'dark'
        ? '/images/backgrounds/wave-dark-horizon.svg'
        : '/images/backgrounds/wave-light-horizon.svg';

  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none select-none absolute inset-0 overflow-hidden ${className}`}
    >
      <div
        className={`absolute inset-0 bg-cover bg-center bg-no-repeat ${opacityClass}`}
        style={{ backgroundImage: `url("${src}")` }}
      />
      <div className="absolute inset-0 bg-gradient-to-b from-[var(--cl-bg)] via-[var(--cl-bg)]/60 to-transparent" />
    </div>
  );
}
