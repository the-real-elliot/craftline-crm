import React from 'react';
import { AbsoluteFill, interpolate, Sequence, staticFile, useCurrentFrame } from 'remotion';
import { Audio } from '@remotion/media';
import { Scene01Intro } from './scenes/Scene01Intro';
import { Scene02Workspace } from './scenes/Scene02Workspace';
import { Scene03CRM } from './scenes/Scene03CRM';
import { Scene04ERP } from './scenes/Scene04ERP';
import { Scene05Team } from './scenes/Scene05Team';
import { Scene06Dashboard } from './scenes/Scene06Dashboard';
import { Scene07Finale } from './scenes/Scene07Finale';
import { SFX_CUES } from './audio/cues';
import { CL, TIMELINE } from './theme';

export interface CraftlineCommercialProps {
  bgm?: boolean;
}

const BgmTrack: React.FC = () => {
  const frame = useCurrentFrame();
  const fadeIn = interpolate(frame, [0, 30], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  const fadeOut = interpolate(
    frame,
    [TIMELINE.totalFrames - 60, TIMELINE.totalFrames],
    [1, 0],
    {
      extrapolateLeft: 'clamp',
      extrapolateRight: 'clamp',
    }
  );
  const volume = 0.42 * Math.min(fadeIn, fadeOut);

  return <Audio src={staticFile('audio/craftline-theme.mp3')} volume={volume} />;
};

export const CraftlineCommercial: React.FC<CraftlineCommercialProps> = ({ bgm = true }) => {
  const { scenes } = TIMELINE;

  return (
    <AbsoluteFill style={{ backgroundColor: CL.bg }}>
      {/* Background Music */}
      {bgm && <BgmTrack />}

      {/* Synchronized SFX Cues */}
      {SFX_CUES.map((cue) => (
        <Sequence
          key={cue.id}
          from={cue.from}
          durationInFrames={cue.durationInFrames ?? 60}
        >
          <Audio src={staticFile(cue.file)} volume={cue.volume} />
        </Sequence>
      ))}

      {/* 7-Scene Commercial Sequence */}
      <Sequence from={scenes.intro.from} durationInFrames={scenes.intro.duration}>
        <Scene01Intro />
      </Sequence>

      <Sequence from={scenes.workspace.from} durationInFrames={scenes.workspace.duration}>
        <Scene02Workspace />
      </Sequence>

      <Sequence from={scenes.crm.from} durationInFrames={scenes.crm.duration}>
        <Scene03CRM />
      </Sequence>

      <Sequence from={scenes.erp.from} durationInFrames={scenes.erp.duration}>
        <Scene04ERP />
      </Sequence>

      <Sequence from={scenes.team.from} durationInFrames={scenes.team.duration}>
        <Scene05Team />
      </Sequence>

      <Sequence from={scenes.dashboard.from} durationInFrames={scenes.dashboard.duration}>
        <Scene06Dashboard />
      </Sequence>

      <Sequence from={scenes.finale.from} durationInFrames={scenes.finale.duration}>
        <Scene07Finale />
      </Sequence>
    </AbsoluteFill>
  );
};
