import React from 'react';
import {
  AbsoluteFill,
  Easing,
  Img,
  interpolate,
  staticFile,
  useCurrentFrame,
} from 'remotion';
import { Building2, CheckCircle2, Layers, ShieldCheck, Users } from 'lucide-react';
import { AtmosphereBackdrop } from '../components/AtmosphereBackdrop';
import { BrowserFrame } from '../components/BrowserFrame';
import { SceneCaption } from '../components/SceneCaption';
import { CL, FONTS } from '../theme';

export const Scene02Workspace: React.FC = () => {
  const frame = useCurrentFrame();

  const enterOpacity = interpolate(frame, [0, 14], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  const exitOpacity = interpolate(frame, [196, 210], [1, 0], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  // Smooth 2.5D perspective settle
  const rotX = interpolate(frame, [0, 48], [10, 1.5], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
    easing: Easing.bezier(0.22, 1, 0.36, 1),
  });
  const rotY = interpolate(frame, [0, 210], [-3.5, 2.0], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  const frameScale = interpolate(frame, [0, 45, 210], [0.9, 0.96, 1.0], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
    easing: Easing.bezier(0.22, 1, 0.36, 1),
  });

  // Floating callout pills arriving sequentially
  const pill1Opacity = interpolate(frame, [42, 58], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  const pill1Y = interpolate(frame, [42, 60], [18, 0], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
    easing: Easing.bezier(0.22, 1, 0.36, 1),
  });

  const pill2Opacity = interpolate(frame, [68, 84], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  const pill2Y = interpolate(frame, [68, 86], [18, 0], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
    easing: Easing.bezier(0.22, 1, 0.36, 1),
  });

  // Switcher highlight pulse at frame 88 (matches click-camera.mp3 at global 268)
  const switchHighlight = interpolate(frame, [84, 96, 128], [0, 1, 0.85], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  return (
    <AbsoluteFill style={{ opacity: Math.min(enterOpacity, exitOpacity) }}>
      <AtmosphereBackdrop variant="light" />

      <SceneCaption
        kicker="UNIFIED WORKSPACE"
        headline="One centralized workspace for every operation."
        accentWord="every operation."
        enterFrame={6}
        exitFrame={190}
      />

      {/* Main 2.5D Craftline Workspace Capture */}
      <AbsoluteFill
        style={{
          alignItems: 'center',
          justifyContent: 'flex-end',
          paddingBottom: 62,
          perspective: 1800,
        }}
      >
        <div
          style={{
            transform: `rotateX(${rotX}deg) rotateY(${rotY}deg) scale(${frameScale})`,
            transformStyle: 'preserve-3d',
            position: 'relative',
          }}
        >
          <BrowserFrame
            title="Acme Operations · Main Workspace"
            url="app.craftline.io/dashboard"
            width={1420}
          >
            <div style={{ position: 'relative', backgroundColor: CL.bg, height: 640, overflow: 'hidden' }}>
              <Img
                src={staticFile('captures/showcase-pipeline.png')}
                style={{
                  width: '100%',
                  height: '100%',
                  objectFit: 'cover',
                  objectPosition: 'center 48%',
                  display: 'block',
                }}
              />
            </div>
          </BrowserFrame>

          {/* Floating Workspace Switcher Pill (Top Right) */}
          <div
            style={{
              position: 'absolute',
              top: -24,
              right: -46,
              padding: '14px 20px',
              borderRadius: 16,
              background: 'rgba(255, 255, 255, 0.96)',
              border: `1.5px solid ${
                switchHighlight > 0.3 ? CL.primary : CL.borderStrong
              }`,
              boxShadow: CL.shadowLg,
              display: 'flex',
              alignItems: 'center',
              gap: 14,
              opacity: pill1Opacity,
              translate: `0px ${pill1Y}px`,
            }}
          >
            <div
              style={{
                width: 42,
                height: 42,
                borderRadius: 12,
                backgroundColor: CL.primary10,
                color: CL.primaryDeep,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Building2 size={20} />
            </div>
            <div>
              <div
                style={{
                  fontFamily: FONTS.sans,
                  fontSize: 16,
                  fontWeight: 600,
                  color: CL.textPrimary,
                }}
              >
                Acme Operations
              </div>
              <div
                style={{
                  fontFamily: FONTS.mono,
                  fontSize: 13,
                  color: CL.textSecondary,
                }}
              >
                Main Workspace · 14 members
              </div>
            </div>
            <span
              style={{
                marginLeft: 8,
                padding: '4px 10px',
                borderRadius: 999,
                backgroundColor: CL.success10,
                color: CL.success,
                fontFamily: FONTS.mono,
                fontSize: 12,
                fontWeight: 600,
                display: 'inline-flex',
                alignItems: 'center',
                gap: 5,
              }}
            >
              <CheckCircle2 size={13} />
              CRM Live
            </span>
          </div>

          {/* Floating Architecture Summary Pill (Bottom Left) */}
          <div
            style={{
              position: 'absolute',
              bottom: -30,
              left: -44,
              padding: '14px 20px',
              borderRadius: 16,
              background: 'rgba(255, 255, 255, 0.96)',
              border: `1px solid ${CL.borderStrong}`,
              boxShadow: CL.shadowLg,
              display: 'flex',
              alignItems: 'center',
              gap: 22,
              opacity: pill2Opacity,
              translate: `0px ${pill2Y}px`,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
              <Layers size={18} color={CL.primary} />
              <span
                style={{
                  fontFamily: FONTS.sans,
                  fontSize: 15,
                  fontWeight: 600,
                  color: CL.textPrimary,
                }}
              >
                Multi-tenant Org Scope
              </span>
            </div>
            <div style={{ width: 1, height: 20, backgroundColor: CL.border }} />
            <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
              <ShieldCheck size={18} color={CL.success} />
              <span
                style={{
                  fontFamily: FONTS.sans,
                  fontSize: 15,
                  fontWeight: 600,
                  color: CL.textPrimary,
                }}
              >
                5-Role RBAC
              </span>
            </div>
            <div style={{ width: 1, height: 20, backgroundColor: CL.border }} />
            <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
              <Users size={18} color={CL.skyBlue} />
              <span
                style={{
                  fontFamily: FONTS.sans,
                  fontSize: 15,
                  fontWeight: 600,
                  color: CL.textPrimary,
                }}
              >
                Shared Team Access
              </span>
            </div>
          </div>
        </div>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};
