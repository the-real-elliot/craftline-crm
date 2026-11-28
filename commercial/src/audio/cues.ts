export interface SfxCue {
  id: string;
  file: string;
  from: number;
  volume: number;
  durationInFrames?: number;
  note: string;
}

/**
 * Declarative SFX cue sheet locked to the 1440-frame (48s @ 30fps, 120 BPM) timeline.
 * Every transition and key UI interaction has an intentional, restrained audio cue.
 */
export const SFX_CUES: SfxCue[] = [
  // Scene 01: Intro logo settle & tagline
  {
    id: 's1-logo-settle',
    file: 'audio/sfx/transition-soft.mp3',
    from: 18,
    volume: 0.35,
    note: 'Scene 01: Soft atmospheric air swell as Craftline logo enters',
  },
  // Scene 02: Workspace transition + workspace switch click
  {
    id: 's2-enter',
    file: 'audio/sfx/whoosh-fast.mp3',
    from: 176,
    volume: 0.38,
    note: 'Scene 02: Smooth camera transition into Unified Workspace',
  },
  {
    id: 's2-ws-click',
    file: 'audio/sfx/click-camera.mp3',
    from: 268,
    volume: 0.42,
    note: 'Scene 02: Tactile click switching workspace view',
  },
  // Scene 03: CRM pipeline transition + deal stage progression clicks
  {
    id: 's3-enter',
    file: 'audio/sfx/transition-snap.mp3',
    from: 386,
    volume: 0.36,
    note: 'Scene 03: Transition into CRM Pipeline',
  },
  {
    id: 's3-deal-move-1',
    file: 'audio/sfx/swoosh-quick.mp3',
    from: 465,
    volume: 0.32,
    note: 'Scene 03: Deal card lifts and glides from Qualified to Proposal',
  },
  {
    id: 's3-deal-land-1',
    file: 'audio/sfx/click-camera.mp3',
    from: 505,
    volume: 0.38,
    note: 'Scene 03: Deal card settles into Proposal column',
  },
  {
    id: 's3-deal-move-2',
    file: 'audio/sfx/swoosh-quick.mp3',
    from: 540,
    volume: 0.34,
    note: 'Scene 03: Deal advances to Negotiation / Won',
  },
  // Scene 04: ERP & Modular Ecosystem
  {
    id: 's4-enter',
    file: 'audio/sfx/transition-soft.mp3',
    from: 626,
    volume: 0.38,
    note: 'Scene 04: Transition into 8-Module Ecosystem & ERP spotlight',
  },
  {
    id: 's4-erp-focus',
    file: 'audio/sfx/click-camera.mp3',
    from: 705,
    volume: 0.36,
    note: 'Scene 04: ERP module card spotlight focus',
  },
  // Scene 05: Team Collaboration & RBAC
  {
    id: 's5-enter',
    file: 'audio/sfx/whoosh-fast.mp3',
    from: 836,
    volume: 0.35,
    note: 'Scene 05: Transition into Team Collaboration & RBAC',
  },
  {
    id: 's5-invite-send',
    file: 'audio/sfx/click-camera.mp3',
    from: 915,
    volume: 0.44,
    note: 'Scene 05: Send workspace invitation action',
  },
  {
    id: 's5-role-select',
    file: 'audio/sfx/swoosh-quick.mp3',
    from: 960,
    volume: 0.3,
    note: 'Scene 05: RBAC role matrix switch',
  },
  // Scene 06: Central Dashboard
  {
    id: 's6-enter',
    file: 'audio/sfx/transition-snap.mp3',
    from: 1046,
    volume: 0.38,
    note: 'Scene 06: Pull-back to Central Dashboard',
  },
  // Scene 07: Final Reveal
  {
    id: 's7-converge',
    file: 'audio/sfx/impact-cine.mp3',
    from: 1258,
    volume: 0.45,
    note: 'Scene 07: Unified convergence & Craftline logo final focus',
  },
];
