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

export const Scene01Intro: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  // Camera push-in over the full 6s intro (R3: >= 3s complete arc)
  const cameraScale = interpolate(frame, [0, 180], [0.96, 1.06], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
    easing: Easing.bezier(0.22, 1, 0.36, 1),
  });

  // Exit fade into Scene 02
  const sceneOpacity = interpolate(frame, [164, 180], [1, 0], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  // Logo spring entrance
  const logoSpring = spring({
    frame: frame - 10,
    fps,
    config: { damping: 18, stiffness: 110, mass: 0.9 },
  });
  const logoScale = interpolate(logoSpring, [0, 1], [0.78, 1]);
  const logoOpacity = interpolate(frame, [10, 28], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  // Wordmark reveal
  const brandOpacity = interpolate(frame, [26, 44], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  const brandY = interpolate(frame, [26, 46], [16, 0], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
    easing: Easing.bezier(0.22, 1, 0.36, 1),
  });

  // Tagline reveal: "Business, beautifully connected." (holds >= 2.5s per R1)
  const taglineOpacity = interpolate(frame, [50, 72], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  const taglineY = interpolate(frame, [50, 72], [22, 0], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
    easing: Easing.bezier(0.22, 1, 0.36, 1),
  });

  // Subtle orbital ring rotation
  const ringRotate = interpolate(frame, [0, 180], [-8, 14]);
  const ringOpacity = interpolate(frame, [12, 42], [0, 0.55], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  return (
    <AbsoluteFill style={{ opacity: sceneOpacity }}>
      <AtmosphereBackdrop variant="sky" gridOpacity={0.75} />

      <AbsoluteFill
        style={{
          alignItems: 'center',
          justifyContent: 'center',
          scale: cameraScale,
        }}
      >
        {/* Subtle atmospheric halo ring */}
        <div
          style={{
            position: 'absolute',
            width: 560,
            height: 560,
            borderRadius: '50%',
            border: `1px solid rgba(67, 59, 255, 0.16)`,
            boxShadow: '0 0 80px rgba(67, 59, 255, 0.10)',
            opacity: ringOpacity,
            rotate: `${ringRotate}deg`,
          }}
        />
        <div
          style={{
            position: 'absolute',
            width: 720,
            height: 720,
            borderRadius: '50%',
            border: `1px dashed rgba(2, 132, 199, 0.18)`,
            opacity: ringOpacity * 0.7,
            rotate: `${-ringRotate * 0.6}deg`,
          }}
        />

        {/* Center Logo & Typography Lockup */}
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            textAlign: 'center',
            zIndex: 10,
          }}
        >
          <div
            style={{
              width: 112,
              height: 112,
              borderRadius: 28,
              background: CL.glassBg,
              border: `1px solid ${CL.borderStrong}`,
              boxShadow: CL.glassShadow,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              opacity: logoOpacity,
              scale: logoScale,
              marginBottom: 28,
            }}
          >
            <Img
              src={staticFile('images/craftline-logo.png')}
              style={{ width: 68, height: 68, objectFit: 'contain' }}
            />
          </div>

          <div
            style={{
              fontFamily: FONTS.mono,
              fontSize: 22,
              fontWeight: 600,
              letterSpacing: '0.26em',
              color: CL.primaryDeep,
              opacity: brandOpacity,
              translate: `0px ${brandY}px`,
              marginBottom: 18,
            }}
          >
            CRAFTLINE
          </div>

          <div
            style={{
              fontFamily: FONTS.sans,
              fontSize: 76,
              fontWeight: 700,
              letterSpacing: '-0.035em',
              lineHeight: 1.06,
              color: CL.textPrimary,
              opacity: taglineOpacity,
              translate: `0px ${taglineY}px`,
            }}
          >
            Business,{' '}
            <span
              style={{
                background: `linear-gradient(135deg, ${CL.skyBlue} 0%, ${CL.primary} 100%)`,
                WebkitBackgroundClip: 'text',
                WebkitTextFillColor: 'transparent',
              }}
            >
              beautifully connected.
            </span>
          </div>
        </div>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};
