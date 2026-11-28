import { Composition } from 'remotion';
import { CraftlineCommercial } from './Composition';
import { TIMELINE } from './theme';

export const RemotionRoot: React.FC = () => {
  return (
    <>
      <Composition
        id="CraftlineCommercial"
        component={CraftlineCommercial}
        durationInFrames={TIMELINE.totalFrames}
        fps={TIMELINE.fps}
        width={TIMELINE.width}
        height={TIMELINE.height}
        defaultProps={{
          bgm: true,
        }}
      />
    </>
  );
};
