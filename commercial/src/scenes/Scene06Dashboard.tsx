import React from 'react';
import {
  AbsoluteFill,
  Easing,
  Img,
  interpolate,
  staticFile,
  useCurrentFrame,
} from 'remotion';
import { Activity, BarChart3, Blocks, CheckCircle2, LayoutDashboard, Users } from 'lucide-react';
import { AtmosphereBackdrop } from '../components/AtmosphereBackdrop';
import { BrowserFrame } from '../components/BrowserFrame';
import { SceneCaption } from '../components/SceneCaption';
import { CL, FONTS } from '../theme';

const REVENUE_BARS = [42, 58, 52, 74, 68, 92, 86, 100];

const ACTIVITY_ITEMS = [
  { title: 'Northwind Logistics moved to Negotiation', time: '2m ago', tag: 'CRM' },
  { title: 'Sarah Chen joined Main Workspace as Manager', time: '14m ago', tag: 'Team' },
  { title: 'Kestrel Freight closed won ($20,000)', time: '1h ago', tag: 'Deals' },
  { title: 'CRM Module active across Acme Operations', time: '3h ago', tag: 'Modules' },
];

export const Scene06Dashboard: React.FC = () => {
  const frame = useCurrentFrame();

  const enterOpacity = interpolate(frame, [0, 14], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  const exitOpacity = interpolate(frame, [194, 210], [1, 0], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  const frameScale = interpolate(frame, [0, 40, 210], [0.94, 0.99, 1.01], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
    easing: Easing.bezier(0.22, 1, 0.36, 1),
  });

  return (
    <AbsoluteFill style={{ opacity: Math.min(enterOpacity, exitOpacity) }}>
      <AtmosphereBackdrop variant="elevated" />

      <SceneCaption
        kicker="CENTRAL DASHBOARD"
        headline="Real-time visibility across your entire organization."
        accentWord="entire organization."
        enterFrame={6}
        exitFrame={190}
      />

      <AbsoluteFill
        style={{
          alignItems: 'center',
          justifyContent: 'flex-end',
          paddingBottom: 56,
        }}
      >
        <div style={{ scale: frameScale }}>
          <BrowserFrame
            title="Craftline · Workspace Overview"
            url="app.craftline.io/dashboard"
            width={1480}
          >
            <div style={{ display: 'grid', gridTemplateColumns: '250px 1fr', minHeight: 650, backgroundColor: CL.bg }}>
              {/* PlatformShell Sidebar */}
              <div
                style={{
                  backgroundColor: CL.surface,
                  borderRight: `1px solid ${CL.border}`,
                  padding: '22px 18px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 8,
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '0 8px 16px' }}>
                  <Img
                    src={staticFile('images/craftline-logo.png')}
                    style={{ width: 28, height: 28, objectFit: 'contain' }}
                  />
                  <span style={{ fontFamily: FONTS.sans, fontSize: 17, fontWeight: 700, color: CL.textPrimary }}>
                    Craftline
                  </span>
                </div>

                {[
                  { label: 'Overview', icon: LayoutDashboard, active: true },
                  { label: 'CRM Pipeline', icon: BarChart3, active: false },
                  { label: 'Modules (1/8)', icon: Blocks, active: false },
                  { label: 'Team & RBAC', icon: Users, active: false },
                ].map((item) => {
                  const Icon = item.icon;
                  return (
                    <div
                      key={item.label}
                      style={{
                        padding: '10px 12px',
                        borderRadius: 10,
                        backgroundColor: item.active ? CL.primary10 : 'transparent',
                        color: item.active ? CL.primaryDeep : CL.textSecondary,
                        display: 'flex',
                        alignItems: 'center',
                        gap: 10,
                        fontFamily: FONTS.sans,
                        fontSize: 14,
                        fontWeight: item.active ? 600 : 500,
                      }}
                    >
                      <Icon size={17} />
                      {item.label}
                    </div>
                  );
                })}
              </div>

              {/* Main Dashboard Canvas */}
              <div style={{ padding: '26px 32px' }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 22 }}>
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                      <span style={{ fontFamily: FONTS.sans, fontSize: 28, fontWeight: 700, color: CL.textPrimary }}>
                        Main Workspace
                      </span>
                      <span
                        style={{
                          padding: '3px 10px',
                          borderRadius: 999,
                          backgroundColor: CL.primary10,
                          color: CL.primaryDeep,
                          fontFamily: FONTS.mono,
                          fontSize: 12,
                          fontWeight: 600,
                        }}
                      >
                        Owner
                      </span>
                    </div>
                    <div style={{ fontFamily: FONTS.sans, fontSize: 14, color: CL.textSecondary, marginTop: 4 }}>
                      Acme Operations · Multi-tenant workspace active
                    </div>
                  </div>
                </div>

                {/* Top KPI Row */}
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 18, marginBottom: 22 }}>
                  {[
                    { label: 'CRM Pipeline Value', value: '$118,400', sub: '4 active deals · 1 closed won' },
                    { label: 'Active Modules', value: 'CRM Live', sub: '7 planned modules in registry' },
                    { label: 'Workspace Members', value: '14 Active', sub: '5-role database RBAC' },
                  ].map((kpi, i) => {
                    const kpiOpacity = interpolate(frame, [16 + i * 8, 34 + i * 8], [0, 1], {
                      extrapolateLeft: 'clamp',
                      extrapolateRight: 'clamp',
                    });
                    return (
                      <div
                        key={kpi.label}
                        style={{
                          padding: 20,
                          borderRadius: 16,
                          backgroundColor: CL.surface,
                          border: `1px solid ${CL.border}`,
                          boxShadow: CL.shadowSm,
                          opacity: kpiOpacity,
                        }}
                      >
                        <div style={{ fontFamily: FONTS.sans, fontSize: 13, color: CL.textSecondary }}>{kpi.label}</div>
                        <div style={{ fontFamily: FONTS.mono, fontSize: 28, fontWeight: 700, color: CL.textPrimary, marginTop: 6 }}>
                          {kpi.value}
                        </div>
                        <div style={{ fontFamily: FONTS.sans, fontSize: 13, color: CL.success, marginTop: 6, display: 'flex', alignItems: 'center', gap: 5 }}>
                          <CheckCircle2 size={14} /> {kpi.sub}
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Bottom Grid: Revenue Analytics & Recent Activity */}
                <div style={{ display: 'grid', gridTemplateColumns: '1.1fr 0.9fr', gap: 20 }}>
                  {/* Pipeline Velocity / Revenue Chart */}
                  <div
                    style={{
                      padding: 22,
                      borderRadius: 16,
                      backgroundColor: CL.surface,
                      border: `1px solid ${CL.border}`,
                      boxShadow: CL.shadowSm,
                    }}
                  >
                    <div style={{ fontFamily: FONTS.sans, fontSize: 16, fontWeight: 700, color: CL.textPrimary, marginBottom: 18 }}>
                      CRM Revenue & Pipeline Velocity
                    </div>
                    <div style={{ display: 'flex', alignItems: 'flex-end', gap: 14, height: 220, paddingTop: 12 }}>
                      {REVENUE_BARS.map((val, idx) => {
                        const barGrow = interpolate(frame, [28 + idx * 5, 58 + idx * 5], [0, 1], {
                          extrapolateLeft: 'clamp',
                          extrapolateRight: 'clamp',
                          easing: Easing.bezier(0.22, 1, 0.36, 1),
                        });
                        return (
                          <div
                            key={idx}
                            style={{
                              flex: 1,
                              height: `${val * barGrow}%`,
                              borderRadius: '8px 8px 4px 4px',
                              background:
                                idx >= 6
                                  ? `linear-gradient(180deg, ${CL.primary} 0%, ${CL.primaryDeep} 100%)`
                                  : `linear-gradient(180deg, ${CL.skyLight} 0%, ${CL.primary10} 100%)`,
                            }}
                          />
                        );
                      })}
                    </div>
                  </div>

                  {/* Recent Workspace Activity */}
                  <div
                    style={{
                      padding: 22,
                      borderRadius: 16,
                      backgroundColor: CL.surface,
                      border: `1px solid ${CL.border}`,
                      boxShadow: CL.shadowSm,
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 14 }}>
                      <Activity size={17} color={CL.primary} />
                      <span style={{ fontFamily: FONTS.sans, fontSize: 16, fontWeight: 700, color: CL.textPrimary }}>
                        Recent Workspace Activity
                      </span>
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 11 }}>
                      {ACTIVITY_ITEMS.map((act, idx) => {
                        const rowOpacity = interpolate(frame, [34 + idx * 7, 50 + idx * 7], [0, 1], {
                          extrapolateLeft: 'clamp',
                          extrapolateRight: 'clamp',
                        });
                        return (
                          <div
                            key={act.title}
                            style={{
                              padding: '10px 12px',
                              borderRadius: 10,
                              backgroundColor: CL.bg,
                              border: `1px solid ${CL.border}`,
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                              gap: 10,
                              opacity: rowOpacity,
                            }}
                          >
                            <span style={{ fontFamily: FONTS.sans, fontSize: 13.5, fontWeight: 500, color: CL.textPrimary }}>
                              {act.title}
                            </span>
                            <span style={{ fontFamily: FONTS.mono, fontSize: 11, color: CL.textSecondary, flexShrink: 0 }}>
                              {act.time}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </BrowserFrame>
        </div>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};
