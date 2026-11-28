import React from 'react';
import { AbsoluteFill, Img, interpolate, staticFile, useCurrentFrame } from 'remotion';
import { CL } from '../theme';

interface AtmosphereBackdropProps {
  variant?: 'sky' | 'light' | 'elevated';
  gridOpacity?: number;
}

export const AtmosphereBackdrop: React.FC<AtmosphereBackdropProps> = ({
  variant = 'light',
  gridOpacity = 1,
}) => {
  const frame = useCurrentFrame();
  const driftX = interpolate(frame, [0, 240], [-18, 18], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  const driftY = interpolate(frame, [0, 240], [10, -10], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  return (
    <AbsoluteFill style={{ backgroundColor: CL.bg, overflow: 'hidden' }}>
      {variant === 'sky' && (
        <AbsoluteFill
          style={{
            opacity: 0.92,
            scale: 1.08,
            translate: `${driftX * 0.4}px ${driftY * 0.4}px`,
          }}
        >
          <Img
            src={staticFile('images/halo-ring/sky.jpg')}
            style={{ width: '100%', height: '100%', objectFit: 'cover' }}
          />
          <AbsoluteFill
            style={{
              background:
                'linear-gradient(180deg, rgba(251, 251, 254, 0.25) 0%, rgba(251, 251, 254, 0.72) 68%, rgba(251, 251, 254, 0.96) 100%)',
            }}
          />
        </AbsoluteFill>
      )}

      {/* Subtle architectural radial light bloom using exact Craftline tokens */}
      <div
        style={{
          position: 'absolute',
          top: -220 + driftY,
          left: '50%',
          width: 1400,
          height: 820,
          transform: `translateX(calc(-50% + ${driftX}px))`,
          borderRadius: '50%',
          background:
            variant === 'elevated'
              ? 'radial-gradient(ellipse at center, rgba(67, 59, 255, 0.14) 0%, rgba(137, 207, 240, 0.12) 42%, transparent 72%)'
              : 'radial-gradient(ellipse at center, rgba(67, 59, 255, 0.10) 0%, rgba(2, 132, 199, 0.07) 45%, transparent 74%)',
          filter: 'blur(40px)',
          pointerEvents: 'none',
        }}
      />

      {/* Architectural 48px grid (.cl-arch-grid) */}
      <AbsoluteFill
        style={{
          opacity: gridOpacity,
          backgroundImage: `linear-gradient(to right, ${CL.gridLine} 1px, transparent 1px), linear-gradient(to bottom, ${CL.gridLine} 1px, transparent 1px)`,
          backgroundSize: '48px 48px',
          maskImage:
            'radial-gradient(ellipse 85% 75% at 50% 50%, black 35%, transparent 100%)',
          WebkitMaskImage:
            'radial-gradient(ellipse 85% 75% at 50% 50%, black 35%, transparent 100%)',
        }}
      />
    </AbsoluteFill>
  );
};
