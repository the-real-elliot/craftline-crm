import React from 'react';
import { Easing, interpolate, useCurrentFrame } from 'remotion';
import { CL, FONTS } from '../theme';

interface SceneCaptionProps {
  kicker?: string;
  headline: string;
  accentWord?: string;
  align?: 'left' | 'center';
  position?: 'top' | 'bottom';
  enterFrame?: number;
  exitFrame?: number;
}

export const SceneCaption: React.FC<SceneCaptionProps> = ({
  kicker,
  headline,
  accentWord,
  align = 'left',
  position = 'top',
  enterFrame = 8,
  exitFrame = 185,
}) => {
  const frame = useCurrentFrame();

  const enterOpacity = interpolate(frame, [enterFrame, enterFrame + 16], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
    easing: Easing.bezier(0.22, 1, 0.36, 1),
  });
  const exitOpacity = interpolate(frame, [exitFrame, exitFrame + 14], [1, 0], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  const opacity = Math.min(enterOpacity, exitOpacity);

  const translateY = interpolate(frame, [enterFrame, enterFrame + 18], [18, 0], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
    easing: Easing.bezier(0.22, 1, 0.36, 1),
  });

  const parts = accentWord ? headline.split(accentWord) : [headline];

  return (
    <div
      style={{
        position: 'absolute',
        left: 96,
        right: 96,
        top: position === 'top' ? 68 : undefined,
        bottom: position === 'bottom' ? 68 : undefined,
        textAlign: align,
        opacity,
        translate: `0px ${translateY}px`,
        pointerEvents: 'none',
        zIndex: 30,
      }}
    >
      {kicker && (
        <div
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 10,
            padding: '6px 14px',
            borderRadius: 999,
            backgroundColor: 'rgba(255, 255, 255, 0.85)',
            border: `1px solid ${CL.border}`,
            boxShadow: CL.shadowSm,
            marginBottom: 14,
          }}
        >
          <span
            style={{
              width: 8,
              height: 8,
              borderRadius: '50%',
              backgroundColor: CL.primary,
            }}
          />
          <span
            style={{
              fontFamily: FONTS.mono,
              fontSize: 20,
              fontWeight: 500,
              letterSpacing: '0.02em',
              color: CL.primaryDeep,
            }}
          >
            {kicker}
          </span>
        </div>
      )}

      <div
        style={{
          fontFamily: FONTS.sans,
          fontSize: 58,
          fontWeight: 700,
          letterSpacing: '-0.03em',
          lineHeight: 1.1,
          color: CL.textPrimary,
          textShadow: '0 2px 18px rgba(251, 251, 254, 0.9)',
        }}
      >
        {accentWord && parts.length === 2 ? (
          <>
            {parts[0]}
            <span style={{ color: CL.primary }}>{accentWord}</span>
            {parts[1]}
          </>
        ) : (
          headline
        )}
      </div>
    </div>
  );
};
