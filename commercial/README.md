# Craftline — Cinematic SaaS Product Commercial (Remotion)

Dedicated Remotion 4 project for the Craftline 1920×1080 @ 30fps (48-second) product commercial: **"Every Part of Business. One Place."**

## Render Commands

### Render Final 1080p MP4 (with BGM & SFX)
```bash
cd commercial
npx remotion render CraftlineCommercial out/craftline-commercial.mp4 --codec=h264 --crf=18
```

### Render Without BGM (SFX-only stem)
```bash
npx remotion render CraftlineCommercial out/craftline-commercial-nobgm.mp4 --codec=h264 --crf=18 --props='{"bgm":false}'
```

### Preview in Remotion Studio
```bash
cd commercial
npm run dev
```

### Regenerate 2x Live Craftline UI Captures
```bash
cd commercial
node scripts/capture-craftline.mjs
```

### Regenerate Original 120 BPM Theme BGM
```bash
cd commercial
node scripts/generate-bgm.mjs
```
