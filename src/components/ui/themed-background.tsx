interface ThemedBackgroundProps {
  variant?: 'horizon' | 'architectural' | 'blob';
  className?: string;
  opacityClass?: string;
}

/**
 * Quiet architectural background atmosphere using Craftline's hairline
 * drafting grid and subtle upper-zenith tonal wash instead of loud decorative blobs.
 */
export function ThemedBackground({
  variant = 'architectural',
  className = '',
  opacityClass = 'opacity-100',
}: ThemedBackgroundProps) {
  const showGrid = variant !== 'blob';

  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none select-none absolute inset-0 overflow-hidden ${opacityClass} ${className}`}
    >
      {/* Subtle architectural coordinate grid faded smoothly at all edges */}
      {showGrid && (
        <div
          className="absolute inset-0 cl-arch-grid"
          style={{
            maskImage: 'radial-gradient(ellipse 85% 75% at 50% 28%, #000 35%, transparent 100%)',
            WebkitMaskImage:
              'radial-gradient(ellipse 85% 75% at 50% 28%, #000 35%, transparent 100%)',
          }}
        />
      )}

      {/* Controlled Craftline sky zenith wash — stays calm behind content */}
      <div
        className="absolute inset-x-0 top-0 h-[520px]"
        style={{
          background:
            'radial-gradient(ellipse 75% 60% at 50% -10%, var(--cl-atmosphere-tint) 0%, transparent 72%)',
        }}
      />

      {/* Bottom fade into page canvas */}
      <div className="absolute inset-x-0 bottom-0 h-32 bg-gradient-to-t from-[var(--cl-bg)] to-transparent" />
    </div>
  );
}
