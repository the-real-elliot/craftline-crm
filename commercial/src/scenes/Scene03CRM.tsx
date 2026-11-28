import React from 'react';
import {
  AbsoluteFill,
  Easing,
  interpolate,
  useCurrentFrame,
} from 'remotion';
import { ArrowRight, Briefcase, CheckCircle2, Mail, TrendingUp, Users } from 'lucide-react';
import { AtmosphereBackdrop } from '../components/AtmosphereBackdrop';
import { BrowserFrame } from '../components/BrowserFrame';
import { SceneCaption } from '../components/SceneCaption';
import { CL, FONTS } from '../theme';

const STAGES = [
  { id: 'qualified', label: 'Qualified', prob: '25%' },
  { id: 'proposal', label: 'Proposal', prob: '50%' },
  { id: 'negotiation', label: 'Negotiation', prob: '75%' },
  { id: 'won', label: 'Won', prob: '100%' },
] as const;

export const Scene03CRM: React.FC = () => {
  const frame = useCurrentFrame();

  const enterOpacity = interpolate(frame, [0, 14], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  const exitOpacity = interpolate(frame, [226, 240], [1, 0], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  // Smooth zoom into pipeline board
  const boardScale = interpolate(frame, [0, 35, 240], [0.94, 0.99, 1.02], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
    easing: Easing.bezier(0.22, 1, 0.36, 1),
  });

  // Animated deal card ("Northwind Logistics — $24,500") glides from col 0 -> col 1 (frames 75-115) -> col 2 (frames 145-185)
  const move1 = interpolate(frame, [75, 115], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
    easing: Easing.bezier(0.22, 1, 0.36, 1),
  });
  const move2 = interpolate(frame, [145, 185], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
    easing: Easing.bezier(0.22, 1, 0.36, 1),
  });

  const colWidth = 318; // column width + gap
  const dealTranslateX = move1 * colWidth + move2 * colWidth;
  const dealLift =
    Math.sin(Math.PI * move1) * -14 + Math.sin(Math.PI * move2) * -14;
  const dealScale =
    1 + Math.sin(Math.PI * move1) * 0.04 + Math.sin(Math.PI * move2) * 0.04;

  // Weighted pipeline value rises as Northwind Logistics advances
  const weightedValue = Math.round(
    interpolate(frame, [75, 185], [68950, 81200], {
      extrapolateLeft: 'clamp',
      extrapolateRight: 'clamp',
    })
  );

  // Contact insight drawer slides in at frame 118
  const insightOpacity = interpolate(frame, [118, 138], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  const insightX = interpolate(frame, [118, 140], [32, 0], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
    easing: Easing.bezier(0.22, 1, 0.36, 1),
  });

  const currentStageLabel =
    move2 > 0.6 ? 'Negotiation' : move1 > 0.6 ? 'Proposal' : 'Qualified';

  return (
    <AbsoluteFill style={{ opacity: Math.min(enterOpacity, exitOpacity) }}>
      <AtmosphereBackdrop variant="light" />

      <SceneCaption
        kicker="CRM MODULE · LIVE PIPELINE"
        headline="Track leads, relationships, and deal progression."
        accentWord="deal progression."
        enterFrame={6}
        exitFrame={220}
      />

      <AbsoluteFill
        style={{
          alignItems: 'center',
          justifyContent: 'flex-end',
          paddingBottom: 60,
        }}
      >
        <div style={{ scale: boardScale, position: 'relative' }}>
          <BrowserFrame
            title="CRM · Sales Pipeline"
            url="app.craftline.io/crm/pipeline"
            width={1460}
          >
            <div
              style={{
                padding: '26px 30px 32px',
                backgroundColor: CL.bg,
                minHeight: 650,
              }}
            >
              {/* CRM Subheader */}
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  marginBottom: 22,
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                  <div
                    style={{
                      width: 44,
                      height: 44,
                      borderRadius: 12,
                      backgroundColor: CL.primaryDeep,
                      color: '#fff',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <Briefcase size={20} />
                  </div>
                  <div>
                    <div
                      style={{
                        fontFamily: FONTS.sans,
                        fontSize: 22,
                        fontWeight: 700,
                        color: CL.textPrimary,
                      }}
                    >
                      Sales Pipeline
                    </div>
                    <div
                      style={{
                        fontFamily: FONTS.sans,
                        fontSize: 14,
                        color: CL.textSecondary,
                      }}
                    >
                      Acme Operations · Main Workspace · Active Deals
                    </div>
                  </div>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                  <div
                    style={{
                      padding: '10px 18px',
                      borderRadius: 12,
                      backgroundColor: CL.surface,
                      border: `1px solid ${CL.border}`,
                      boxShadow: CL.shadowSm,
                    }}
                  >
                    <div
                      style={{
                        fontFamily: FONTS.mono,
                        fontSize: 11,
                        color: CL.textSecondary,
                        textTransform: 'uppercase',
                      }}
                    >
                      Weighted Forecast
                    </div>
                    <div
                      style={{
                        fontFamily: FONTS.mono,
                        fontSize: 22,
                        fontWeight: 600,
                        color: CL.primaryDeep,
                      }}
                    >
                      ${weightedValue.toLocaleString('en-US')}
                    </div>
                  </div>
                  <div
                    style={{
                      padding: '10px 18px',
                      borderRadius: 12,
                      backgroundColor: CL.surface,
                      border: `1px solid ${CL.border}`,
                      boxShadow: CL.shadowSm,
                    }}
                  >
                    <div
                      style={{
                        fontFamily: FONTS.mono,
                        fontSize: 11,
                        color: CL.textSecondary,
                        textTransform: 'uppercase',
                      }}
                    >
                      Total Pipeline
                    </div>
                    <div
                      style={{
                        fontFamily: FONTS.mono,
                        fontSize: 22,
                        fontWeight: 600,
                        color: CL.textPrimary,
                      }}
                    >
                      $118,400
                    </div>
                  </div>
                </div>
              </div>

              {/* 4 Pipeline Columns */}
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(4, 1fr)',
                  gap: 18,
                  position: 'relative',
                }}
              >
                {STAGES.map((stage) => (
                  <div
                    key={stage.id}
                    style={{
                      backgroundColor: 'rgba(255, 255, 255, 0.72)',
                      border: `1px solid ${CL.border}`,
                      borderRadius: 16,
                      padding: 16,
                      minHeight: 490,
                    }}
                  >
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        marginBottom: 14,
                        paddingBottom: 10,
                        borderBottom: `1px solid ${CL.border}`,
                      }}
                    >
                      <span
                        style={{
                          fontFamily: FONTS.sans,
                          fontSize: 15,
                          fontWeight: 600,
                          color: CL.textPrimary,
                        }}
                      >
                        {stage.label}
                      </span>
                      <span
                        style={{
                          fontFamily: FONTS.mono,
                          fontSize: 12,
                          color: CL.primaryDeep,
                          backgroundColor: CL.primary10,
                          padding: '2px 8px',
                          borderRadius: 999,
                        }}
                      >
                        {stage.prob}
                      </span>
                    </div>

                    {/* Static Deals in Columns */}
                    {stage.id === 'qualified' && (
                      <div style={{ height: 156 }} /> // Reserved slot for animated Northwind card
                    )}

                    {stage.id === 'proposal' && (
                      <div
                        style={{
                          padding: 16,
                          borderRadius: 12,
                          backgroundColor: CL.surface,
                          border: `1px solid ${CL.border}`,
                          boxShadow: CL.shadowSm,
                          marginTop: 156,
                        }}
                      >
                        <div
                          style={{
                            fontFamily: FONTS.sans,
                            fontSize: 15,
                            fontWeight: 600,
                            color: CL.textPrimary,
                          }}
                        >
                          Beacon Health Systems
                        </div>
                        <div
                          style={{
                            fontFamily: FONTS.sans,
                            fontSize: 13,
                            color: CL.textSecondary,
                            marginTop: 4,
                          }}
                        >
                          David Park · IT Director
                        </div>
                        <div
                          style={{
                            marginTop: 12,
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                          }}
                        >
                          <span
                            style={{
                              fontFamily: FONTS.mono,
                              fontSize: 15,
                              fontWeight: 600,
                              color: CL.textPrimary,
                            }}
                          >
                            $42,000
                          </span>
                          <span
                            style={{
                              fontFamily: FONTS.mono,
                              fontSize: 11,
                              color: CL.primaryDeep,
                            }}
                          >
                            50% prob
                          </span>
                        </div>
                      </div>
                    )}

                    {stage.id === 'negotiation' && (
                      <div
                        style={{
                          padding: 16,
                          borderRadius: 12,
                          backgroundColor: CL.surface,
                          border: `1px solid ${CL.border}`,
                          boxShadow: CL.shadowSm,
                          marginTop: 156,
                        }}
                      >
                        <div
                          style={{
                            fontFamily: FONTS.sans,
                            fontSize: 15,
                            fontWeight: 600,
                            color: CL.textPrimary,
                          }}
                        >
                          Harbor Retail Group
                        </div>
                        <div
                          style={{
                            fontFamily: FONTS.sans,
                            fontSize: 13,
                            color: CL.textSecondary,
                            marginTop: 4,
                          }}
                        >
                          Claire Moreau · Commercial
                        </div>
                        <div
                          style={{
                            marginTop: 12,
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                          }}
                        >
                          <span
                            style={{
                              fontFamily: FONTS.mono,
                              fontSize: 15,
                              fontWeight: 600,
                              color: CL.textPrimary,
                            }}
                          >
                            $31,900
                          </span>
                          <span
                            style={{
                              fontFamily: FONTS.mono,
                              fontSize: 11,
                              color: CL.warning,
                            }}
                          >
                            75% prob
                          </span>
                        </div>
                      </div>
                    )}

                    {stage.id === 'won' && (
                      <div
                        style={{
                          padding: 16,
                          borderRadius: 12,
                          backgroundColor: CL.surface,
                          border: `1px solid rgba(22, 163, 106, 0.25)`,
                          boxShadow: CL.shadowSm,
                        }}
                      >
                        <div
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                          }}
                        >
                          <span
                            style={{
                              fontFamily: FONTS.sans,
                              fontSize: 15,
                              fontWeight: 600,
                              color: CL.textPrimary,
                            }}
                          >
                            Kestrel Freight
                          </span>
                          <CheckCircle2 size={16} color={CL.success} />
                        </div>
                        <div
                          style={{
                            fontFamily: FONTS.sans,
                            fontSize: 13,
                            color: CL.textSecondary,
                            marginTop: 4,
                          }}
                        >
                          Tomás Herrera · Operations
                        </div>
                        <div
                          style={{
                            marginTop: 12,
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                          }}
                        >
                          <span
                            style={{
                              fontFamily: FONTS.mono,
                              fontSize: 15,
                              fontWeight: 600,
                              color: CL.success,
                            }}
                          >
                            $20,000
                          </span>
                          <span
                            style={{
                              fontFamily: FONTS.mono,
                              fontSize: 11,
                              color: CL.success,
                              backgroundColor: CL.success10,
                              padding: '2px 8px',
                              borderRadius: 999,
                            }}
                          >
                            Closed Won
                          </span>
                        </div>
                      </div>
                    )}
                  </div>
                ))}

                {/* Animated Hero Deal Card: Northwind Logistics */}
                <div
                  style={{
                    position: 'absolute',
                    top: 62,
                    left: 16,
                    width: 288,
                    padding: 18,
                    borderRadius: 14,
                    backgroundColor: CL.surface,
                    border: `2px solid ${CL.primary}`,
                    boxShadow:
                      '0 22px 44px -10px rgba(67, 59, 255, 0.28), 0 4px 12px rgba(67, 59, 255, 0.12)',
                    translate: `${dealTranslateX}px ${dealLift}px`,
                    scale: dealScale,
                    zIndex: 20,
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      marginBottom: 6,
                    }}
                  >
                    <span
                      style={{
                        fontFamily: FONTS.mono,
                        fontSize: 11,
                        fontWeight: 600,
                        color: CL.primary,
                        backgroundColor: CL.primary10,
                        padding: '3px 9px',
                        borderRadius: 999,
                      }}
                    >
                      {currentStageLabel}
                    </span>
                    <TrendingUp size={15} color={CL.primary} />
                  </div>
                  <div
                    style={{
                      fontFamily: FONTS.sans,
                      fontSize: 17,
                      fontWeight: 700,
                      color: CL.textPrimary,
                    }}
                  >
                    Northwind Logistics
                  </div>
                  <div
                    style={{
                      fontFamily: FONTS.sans,
                      fontSize: 13,
                      color: CL.textSecondary,
                      marginTop: 3,
                    }}
                  >
                    Hannah Lindholm · VP Ops
                  </div>
                  <div
                    style={{
                      marginTop: 14,
                      paddingTop: 10,
                      borderTop: `1px solid ${CL.border}`,
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                    }}
                  >
                    <span
                      style={{
                        fontFamily: FONTS.mono,
                        fontSize: 18,
                        fontWeight: 700,
                        color: CL.primaryDeep,
                      }}
                    >
                      $24,500
                    </span>
                    <span
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 4,
                        fontFamily: FONTS.sans,
                        fontSize: 12,
                        fontWeight: 600,
                        color: CL.primary,
                      }}
                    >
                      Advance <ArrowRight size={13} />
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </BrowserFrame>

          {/* Floating Customer Relationship Card */}
          <div
            style={{
              position: 'absolute',
              bottom: 34,
              right: -36,
              width: 390,
              padding: 20,
              borderRadius: 18,
              background: 'rgba(255, 255, 255, 0.97)',
              border: `1px solid ${CL.borderStrong}`,
              boxShadow: CL.shadowLg,
              opacity: insightOpacity,
              translate: `${insightX}px 0px`,
              zIndex: 25,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 12 }}>
              <div
                style={{
                  width: 40,
                  height: 40,
                  borderRadius: 12,
                  backgroundColor: CL.primary10,
                  color: CL.primaryDeep,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Users size={18} />
              </div>
              <div>
                <div style={{ fontFamily: FONTS.sans, fontSize: 16, fontWeight: 700, color: CL.textPrimary }}>
                  Hannah Lindholm
                </div>
                <div style={{ fontFamily: FONTS.sans, fontSize: 13, color: CL.textSecondary }}>
                  VP of Operations · Northwind Logistics
                </div>
              </div>
            </div>
            <div
              style={{
                fontFamily: FONTS.sans,
                fontSize: 13.5,
                lineHeight: 1.45,
                color: CL.textSecondary,
                padding: '10px 12px',
                borderRadius: 10,
                backgroundColor: CL.bg,
                border: `1px solid ${CL.border}`,
              }}
            >
              “Reviewed workspace role mapping for 18 regional dispatchers.”
            </div>
            <div
              style={{
                marginTop: 10,
                display: 'flex',
                alignItems: 'center',
                gap: 6,
                fontFamily: FONTS.mono,
                fontSize: 12,
                color: CL.primaryDeep,
              }}
            >
              <Mail size={13} /> hannah@northwind.example
            </div>
          </div>
        </div>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};
