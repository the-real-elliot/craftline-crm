import React from 'react';
import {
  AbsoluteFill,
  Easing,
  Img,
  interpolate,
  spring,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from 'remotion';
import { AtmosphereBackdrop } from '../components/AtmosphereBackdrop';
import { CL, FONTS } from '../theme';

const CONVERGE_CARDS = [
  { label: 'Unified Workspace', startX: -520, startY: -260 },
  { label: 'CRM Pipeline', startX: 520, startY: -240 },
  { label: '8-Module Registry', startX: -500, startY: 260 },
  { label: '5-Role RBAC', startX: 500, startY: 250 },
];

export const Scene07Finale: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const enterOpacity = interpolate(frame, [0, 14], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  // Converging cards fly inward and dissolve into the unified Craftline mark
  const convergeProgress = interpolate(frame, [6, 54], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
    easing: Easing.bezier(0.22, 1, 0.36, 1),
  });
  const cardsOpacity = interpolate(frame, [6, 22, 46, 60], [0, 0.9, 0.85, 0], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  // Center Logo Spring
  const logoSpring = spring({
    frame: frame - 36,
    fps,
    config: { damping: 16, stiffness: 115, mass: 0.9 },
  });
  const logoScale = interpolate(logoSpring, [0, 1], [0.76, 1]);
  const logoOpacity = interpolate(frame, [36, 54], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  // Tagline: "Every Part of Business. One Place." (holds >= 2.5s per R1)
  const taglineOpacity = interpolate(frame, [58, 78], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  const taglineY = interpolate(frame, [58, 78], [20, 0], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
    easing: Easing.bezier(0.22, 1, 0.36, 1),
  });

  // CTA: "Build your workspace with Craftline."
  const ctaOpacity = interpolate(frame, [86, 106], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  const ctaY = interpolate(frame, [86, 106], [16, 0], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
    easing: Easing.bezier(0.22, 1, 0.36, 1),
  });

  return (
    <AbsoluteFill style={{ opacity: enterOpacity }}>
      <AtmosphereBackdrop variant="sky" gridOpacity={0.9} />

      <AbsoluteFill style={{ alignItems: 'center', justifyContent: 'center' }}>
        {/* Converging Ecosystem Pills (Q8 Family Photo Convergence) */}
        {CONVERGE_CARDS.map((card) => {
          const x = card.startX * (1 - convergeProgress);
          const y = card.startY * (1 - convergeProgress);
          return (
            <div
              key={card.label}
              style={{
                position: 'absolute',
                padding: '16px 28px',
                borderRadius: 16,
                backgroundColor: CL.surface,
                border: `1px solid ${CL.borderStrong}`,
                boxShadow: CL.shadowLg,
                fontFamily: FONTS.sans,
                fontSize: 20,
                fontWeight: 600,
                color: CL.primaryDeep,
                translate: `${x}px ${y}px`,
                scale: 1 - convergeProgress * 0.45,
                opacity: cardsOpacity,
              }}
            >
              {card.label}
            </div>
          );
        })}

        {/* Final Brand Lockup */}
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            textAlign: 'center',
            zIndex: 20,
            padding: '0 96px',
          }}
        >
          <div
            style={{
              width: 120,
              height: 120,
              borderRadius: 30,
              background: CL.glassBg,
              border: `1.5px solid ${CL.borderStrong}`,
              boxShadow: CL.glassShadow,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              opacity: logoOpacity,
              scale: logoScale,
              marginBottom: 32,
            }}
          >
            <Img
              src={staticFile('images/craftline-logo.png')}
              style={{ width: 74, height: 74, objectFit: 'contain' }}
            />
          </div>

          <div
            style={{
              fontFamily: FONTS.sans,
              fontSize: 72,
              fontWeight: 700,
              letterSpacing: '-0.035em',
              lineHeight: 1.08,
              color: CL.textPrimary,
              opacity: taglineOpacity,
              translate: `0px ${taglineY}px`,
              marginBottom: 28,
            }}
          >
            Every Part of Business.{' '}
            <span style={{ color: CL.primary }}>One Place.</span>
          </div>

          <div
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 12,
              padding: '16px 34px',
              borderRadius: 14,
              background: `linear-gradient(180deg, ${CL.primaryDeep} 0%, ${CL.primary} 100%)`,
              boxShadow:
                'inset 0 1px 0 rgba(255,255,255,0.28), 0 16px 36px -6px rgba(67,59,255,0.45)',
              fontFamily: FONTS.sans,
              fontSize: 28,
              fontWeight: 600,
              color: '#ffffff',
              opacity: ctaOpacity,
              translate: `0px ${ctaY}px`,
            }}
          >
            Build your workspace with Craftline.
          </div>
        </div>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};
