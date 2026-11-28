import React from 'react';
import {
  AbsoluteFill,
  Easing,
  interpolate,
  useCurrentFrame,
} from 'remotion';
import { Check, MailPlus, Shield, UserPlus, Users } from 'lucide-react';
import { AtmosphereBackdrop } from '../components/AtmosphereBackdrop';
import { SceneCaption } from '../components/SceneCaption';
import { CL, FONTS } from '../theme';

const ROLES = [
  { id: 'owner', label: 'Owner', desc: 'Full organization & billing control' },
  { id: 'admin', label: 'Administrator', desc: 'Manage workspaces, modules & team' },
  { id: 'manager', label: 'Manager', desc: 'Lead CRM pipeline & team operations' },
  { id: 'member', label: 'Member', desc: 'Create & update assigned records' },
  { id: 'viewer', label: 'Viewer', desc: 'Read-only workspace visibility' },
] as const;

const TEAM_MEMBERS = [
  { initials: 'HL', name: 'Hannah Lindholm', role: 'Owner', status: 'Active' },
  { initials: 'DP', name: 'David Park', role: 'Administrator', status: 'Active' },
  { initials: 'CM', name: 'Claire Moreau', role: 'Manager', status: 'Active' },
  { initials: 'SC', name: 'Sarah Chen', role: 'Manager', status: 'Joined', isNew: true },
] as const;

export const Scene05Team: React.FC = () => {
  const frame = useCurrentFrame();

  const enterOpacity = interpolate(frame, [0, 14], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  const exitOpacity = interpolate(frame, [196, 210], [1, 0], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  // Typewriter for invite email: frames 28..68
  const emailText = 'sarah.chen@acme.io';
  const charCount = Math.floor(
    interpolate(frame, [28, 66], [0, emailText.length], {
      extrapolateLeft: 'clamp',
      extrapolateRight: 'clamp',
    })
  );
  const typedEmail = emailText.slice(0, charCount);

  // Send button click at frame 75 (matches global 915 click-camera.mp3)
  const sent = frame >= 75;
  const btnScale =
    frame >= 72 && frame <= 80
      ? interpolate(frame, [72, 75, 80], [1, 0.95, 1], {
          extrapolateLeft: 'clamp',
          extrapolateRight: 'clamp',
        })
      : 1;

  // Sarah Chen joins team list at frame 92
  const newMemberOpacity = interpolate(frame, [92, 112], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  const newMemberY = interpolate(frame, [92, 112], [18, 0], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
    easing: Easing.bezier(0.22, 1, 0.36, 1),
  });

  // Connection line draw from Invite card to Team list
  const lineProgress = interpolate(frame, [80, 108], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
    easing: Easing.bezier(0.22, 1, 0.36, 1),
  });

  return (
    <AbsoluteFill style={{ opacity: Math.min(enterOpacity, exitOpacity) }}>
      <AtmosphereBackdrop variant="light" />

      <SceneCaption
        kicker="TEAM COLLABORATION · 5-ROLE RBAC"
        headline="Invite your team with five-role access control."
        accentWord="five-role access control."
        enterFrame={6}
        exitFrame={190}
      />

      <AbsoluteFill
        style={{
          padding: '220px 104px 72px',
          display: 'grid',
          gridTemplateColumns: '1fr 1.15fr',
          gap: 56,
          alignItems: 'center',
          position: 'relative',
        }}
      >
        {/* Connecting SVG Arc */}
        <svg
          width="1920"
          height="1080"
          viewBox="0 0 1920 1080"
          style={{
            position: 'absolute',
            inset: 0,
            pointerEvents: 'none',
            zIndex: 1,
          }}
        >
          <path
            d="M 850 560 C 920 560, 940 690, 1015 690"
            fill="none"
            stroke={CL.primary}
            strokeWidth="3"
            strokeDasharray="280"
            strokeDashoffset={280 * (1 - lineProgress)}
            strokeLinecap="round"
            opacity={0.65}
          />
        </svg>

        {/* Left: Invite Workspace Member Card */}
        <div
          style={{
            padding: 34,
            borderRadius: 22,
            backgroundColor: CL.surface,
            border: `1px solid ${CL.borderStrong}`,
            boxShadow: CL.glassShadow,
            zIndex: 5,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 14, marginBottom: 24 }}>
            <div
              style={{
                width: 46,
                height: 46,
                borderRadius: 13,
                backgroundColor: CL.primary10,
                color: CL.primaryDeep,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <UserPlus size={22} />
            </div>
            <div>
              <div style={{ fontFamily: FONTS.sans, fontSize: 22, fontWeight: 700, color: CL.textPrimary }}>
                Invite Team Member
              </div>
              <div style={{ fontFamily: FONTS.sans, fontSize: 14, color: CL.textSecondary }}>
                Acme Operations · Main Workspace
              </div>
            </div>
          </div>

          <div style={{ marginBottom: 18 }}>
            <div style={{ fontFamily: FONTS.sans, fontSize: 13, fontWeight: 600, color: CL.textSecondary, marginBottom: 8 }}>
              Work email address
            </div>
            <div
              style={{
                height: 50,
                padding: '0 16px',
                borderRadius: 12,
                border: `1.5px solid ${charCount > 0 ? CL.primary : CL.border}`,
                backgroundColor: CL.bg,
                display: 'flex',
                alignItems: 'center',
                fontFamily: FONTS.mono,
                fontSize: 17,
                color: CL.textPrimary,
              }}
            >
              {typedEmail}
              {frame < 72 && (
                <span
                  style={{
                    display: 'inline-block',
                    width: 2,
                    height: 20,
                    backgroundColor: CL.primary,
                    marginLeft: 2,
                    opacity: Math.floor(frame / 8) % 2 === 0 ? 1 : 0,
                  }}
                />
              )}
            </div>
          </div>

          <div style={{ marginBottom: 24 }}>
            <div style={{ fontFamily: FONTS.sans, fontSize: 13, fontWeight: 600, color: CL.textSecondary, marginBottom: 8 }}>
              Assign workspace role
            </div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              {ROLES.map((r) => {
                const selected = r.id === 'manager';
                return (
                  <div
                    key={r.id}
                    style={{
                      padding: '8px 14px',
                      borderRadius: 999,
                      backgroundColor: selected ? CL.primary : CL.bg,
                      color: selected ? '#fff' : CL.textSecondary,
                      border: `1px solid ${selected ? CL.primary : CL.border}`,
                      fontFamily: FONTS.sans,
                      fontSize: 14,
                      fontWeight: 600,
                    }}
                  >
                    {r.label}
                  </div>
                );
              })}
            </div>
          </div>

          <div
            style={{
              height: 52,
              borderRadius: 12,
              background: sent
                ? CL.success
                : `linear-gradient(180deg, ${CL.primaryDeep} 0%, ${CL.primary} 100%)`,
              color: '#fff',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 10,
              fontFamily: FONTS.sans,
              fontSize: 16,
              fontWeight: 600,
              scale: btnScale,
              boxShadow: CL.shadowMd,
            }}
          >
            {sent ? (
              <>
                <Check size={19} /> Invitation Sent to sarah.chen@acme.io
              </>
            ) : (
              <>
                <MailPlus size={19} /> Send Workspace Invitation
              </>
            )}
          </div>
        </div>

        {/* Right: Connected Workspace Members & Permission Matrix */}
        <div
          style={{
            padding: 32,
            borderRadius: 22,
            backgroundColor: CL.surface,
            border: `1px solid ${CL.borderStrong}`,
            boxShadow: CL.glassShadow,
            zIndex: 5,
          }}
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              paddingBottom: 16,
              borderBottom: `1px solid ${CL.border}`,
              marginBottom: 16,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <Users size={20} color={CL.primaryDeep} />
              <span style={{ fontFamily: FONTS.sans, fontSize: 19, fontWeight: 700, color: CL.textPrimary }}>
                Workspace Members
              </span>
            </div>
            <span
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                fontFamily: FONTS.mono,
                fontSize: 13,
                color: CL.primaryDeep,
              }}
            >
              <Shield size={14} /> Database RBAC Enforced
            </span>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {TEAM_MEMBERS.map((m) => {
              const isNew = 'isNew' in m && m.isNew;
              return (
                <div
                  key={m.name}
                  style={{
                    padding: '14px 16px',
                    borderRadius: 14,
                    backgroundColor: isNew ? 'rgba(222, 220, 255, 0.35)' : CL.bg,
                    border: `1px solid ${isNew ? CL.primary : CL.border}`,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    opacity: isNew ? newMemberOpacity : 1,
                    translate: isNew ? `0px ${newMemberY}px` : '0px 0px',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                    <div
                      style={{
                        width: 40,
                        height: 40,
                        borderRadius: '50%',
                        backgroundColor: isNew ? CL.primary : CL.primary10,
                        color: isNew ? '#fff' : CL.primaryDeep,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontFamily: FONTS.mono,
                        fontSize: 14,
                        fontWeight: 700,
                      }}
                    >
                      {m.initials}
                    </div>
                    <div>
                      <div style={{ fontFamily: FONTS.sans, fontSize: 16, fontWeight: 600, color: CL.textPrimary }}>
                        {m.name}
                      </div>
                      <div style={{ fontFamily: FONTS.mono, fontSize: 12, color: CL.textSecondary }}>
                        Role: {m.role}
                      </div>
                    </div>
                  </div>
                  <span
                    style={{
                      padding: '4px 12px',
                      borderRadius: 999,
                      backgroundColor: CL.success10,
                      color: CL.success,
                      fontFamily: FONTS.mono,
                      fontSize: 12,
                      fontWeight: 600,
                    }}
                  >
                    {m.status}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};
