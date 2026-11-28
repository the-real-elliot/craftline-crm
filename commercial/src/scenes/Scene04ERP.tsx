import React from 'react';
import {
  AbsoluteFill,
  Easing,
  Img,
  interpolate,
  staticFile,
  useCurrentFrame,
} from 'remotion';
import {
  BarChart3,
  CheckCircle2,
  Database,
  Globe,
  Layout,
  Package,
  Server,
  Users,
  Webhook,
} from 'lucide-react';
import { AtmosphereBackdrop } from '../components/AtmosphereBackdrop';
import { SceneCaption } from '../components/SceneCaption';
import { CL, FONTS } from '../theme';

const MODULES = [
  { id: 'crm', name: 'CRM', desc: 'Contacts, leads & pipeline tracking', icon: Users, live: true },
  { id: 'erp', name: 'ERP', desc: 'Inventory, procurement & operations', icon: Package, live: false, next: true },
  { id: 'portals', name: 'Business Portals', desc: 'Client & vendor collaboration', icon: Globe, live: false },
  { id: 'website', name: 'Website Studio', desc: 'Visual builder & custom domains', icon: Layout, live: false },
  { id: 'analytics', name: 'Web Analytics', desc: 'Traffic & conversion insights', icon: BarChart3, live: false },
  { id: 'hosting', name: 'Hosting', desc: 'Domains & SSL management', icon: Server, live: false },
  { id: 'backend', name: 'Backend Management', desc: 'API endpoints & serverless', icon: Database, live: false },
  { id: 'api', name: 'API Management', desc: 'Gateway, docs & key control', icon: Webhook, live: false },
] as const;

export const Scene04ERP: React.FC = () => {
  const frame = useCurrentFrame();

  const enterOpacity = interpolate(frame, [0, 14], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  const exitOpacity = interpolate(frame, [196, 210], [1, 0], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  // Left: Real Craftline ModuleEcosystem screenshot in subtle 2.5D depth
  const leftOpacity = interpolate(frame, [14, 34], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  const leftX = interpolate(frame, [14, 42], [-40, 0], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
    easing: Easing.bezier(0.22, 1, 0.36, 1),
  });

  // Right: ERP Spotlight card rises into focus
  const erpScale = interpolate(frame, [62, 88], [0.92, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
    easing: Easing.bezier(0.22, 1, 0.36, 1),
  });
  const erpOpacity = interpolate(frame, [62, 84], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  return (
    <AbsoluteFill style={{ opacity: Math.min(enterOpacity, exitOpacity) }}>
      <AtmosphereBackdrop variant="elevated" />

      <SceneCaption
        kicker="MODULAR ECOSYSTEM · STAGE 11 ERP ROADMAP"
        headline="Built to expand across your entire operation."
        accentWord="entire operation."
        enterFrame={6}
        exitFrame={190}
      />

      <AbsoluteFill
        style={{
          padding: '215px 96px 68px',
          display: 'grid',
          gridTemplateColumns: '1.15fr 0.85fr',
          gap: 36,
          alignItems: 'center',
        }}
      >
        {/* Left: Real Craftline Ecosystem Capture */}
        <div
          style={{
            opacity: leftOpacity,
            translate: `${leftX}px 0px`,
            borderRadius: 20,
            overflow: 'hidden',
            border: `1px solid ${CL.borderStrong}`,
            boxShadow: CL.glassShadow,
            backgroundColor: CL.surface,
            height: 560,
          }}
        >
          <Img
            src={staticFile('captures/modules-ecosystem.png')}
            style={{
              width: '100%',
              height: 625,
              marginTop: -62,
              objectFit: 'cover',
              objectPosition: 'center top',
              display: 'block',
            }}
          />
        </div>

        {/* Right: ERP Spotlight + 8-Module Registry */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
          {/* ERP Module Spotlight Card */}
          <div
            style={{
              padding: 28,
              borderRadius: 20,
              background: CL.surface,
              border: `2px solid ${CL.primary}`,
              boxShadow: CL.shadowLg,
              opacity: erpOpacity,
              scale: erpScale,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                <div
                  style={{
                    width: 50,
                    height: 50,
                    borderRadius: 14,
                    backgroundColor: CL.primary,
                    color: '#fff',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Package size={24} />
                </div>
                <div>
                  <div style={{ fontFamily: FONTS.sans, fontSize: 24, fontWeight: 700, color: CL.textPrimary }}>
                    ERP Module
                  </div>
                  <div style={{ fontFamily: FONTS.mono, fontSize: 13, color: CL.primaryDeep }}>
                    Operations Category · Next Module (Stage 11)
                  </div>
                </div>
              </div>
              <span
                style={{
                  padding: '5px 12px',
                  borderRadius: 999,
                  backgroundColor: CL.primary10,
                  color: CL.primaryDeep,
                  fontFamily: FONTS.mono,
                  fontSize: 12,
                  fontWeight: 600,
                }}
              >
                Coming Next
              </span>
            </div>

            <div
              style={{
                fontFamily: FONTS.sans,
                fontSize: 17,
                lineHeight: 1.5,
                color: CL.textSecondary,
                marginBottom: 16,
              }}
            >
              Enterprise resource planning for inventory, procurement, and operations — activating inside the same shared organization shell as CRM.
            </div>

            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
              {['Inventory', 'Procurement', 'Operations'].map((tag) => (
                <span
                  key={tag}
                  style={{
                    padding: '6px 14px',
                    borderRadius: 10,
                    backgroundColor: CL.bg,
                    border: `1px solid ${CL.border}`,
                    fontFamily: FONTS.sans,
                    fontSize: 14,
                    fontWeight: 600,
                    color: CL.textPrimary,
                  }}
                >
                  {tag}
                </span>
              ))}
            </div>
          </div>

          {/* Compact 8-Module Grid */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: '1fr 1fr',
              gap: 10,
            }}
          >
            {MODULES.map((mod, idx) => {
              const Icon = mod.icon;
              const delay = 30 + idx * 5;
              const itemOpacity = interpolate(frame, [delay, delay + 14], [0, 1], {
                extrapolateLeft: 'clamp',
                extrapolateRight: 'clamp',
              });
              const itemY = interpolate(frame, [delay, delay + 14], [12, 0], {
                extrapolateLeft: 'clamp',
                extrapolateRight: 'clamp',
                easing: Easing.bezier(0.22, 1, 0.36, 1),
              });

              return (
                <div
                  key={mod.id}
                  style={{
                    padding: '12px 14px',
                    borderRadius: 12,
                    backgroundColor: CL.surface,
                    border: `1px solid ${mod.live ? 'rgba(22, 163, 106, 0.35)' : CL.border}`,
                    boxShadow: CL.shadowSm,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 10,
                    opacity: itemOpacity,
                    translate: `0px ${itemY}px`,
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                    <Icon size={16} color={mod.live ? CL.success : CL.primaryDeep} />
                    <span
                      style={{
                        fontFamily: FONTS.sans,
                        fontSize: 14,
                        fontWeight: 600,
                        color: CL.textPrimary,
                        whiteSpace: 'nowrap',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                      }}
                    >
                      {mod.name}
                    </span>
                  </div>
                  {mod.live ? (
                    <CheckCircle2 size={15} color={CL.success} />
                  ) : (
                    <span
                      style={{
                        fontFamily: FONTS.mono,
                        fontSize: 11,
                        color: CL.textMuted,
                      }}
                    >
                      Planned
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};
