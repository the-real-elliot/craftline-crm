import { loadFont as loadInter } from '@remotion/google-fonts/Inter';
import { loadFont as loadJetBrainsMono } from '@remotion/google-fonts/JetBrainsMono';

const inter = loadInter('normal', {
  weights: ['400', '500', '600', '700'],
  subsets: ['latin'],
});

const jetbrains = loadJetBrainsMono('normal', {
  weights: ['400', '500', '600'],
  subsets: ['latin'],
});

export const FONTS = {
  sans: `${inter.fontFamily}, "Inter", system-ui, -apple-system, sans-serif`,
  mono: `${jetbrains.fontFamily}, "JetBrains Mono", ui-monospace, monospace`,
} as const;

/**
 * Exact Craftline Design Tokens from src/app/globals.css and src/app/(marketing)/page.tsx
 * Preserves the exact blue-and-white visual identity.
 */
export const CL = {
  primary: '#433bff',
  primaryHover: '#362ee6',
  primaryDeep: '#2f27ce',
  bg: '#fbfbfe',
  surface: '#ffffff',
  textPrimary: '#050315',
  textSecondary: 'rgba(5, 3, 21, 0.65)',
  textMuted: 'rgba(5, 3, 21, 0.45)',
  border: 'rgba(47, 39, 206, 0.12)',
  borderStrong: 'rgba(47, 39, 206, 0.22)',
  primary10: 'rgba(222, 220, 255, 0.55)',
  primary20: 'rgba(222, 220, 255, 0.85)',
  success: '#16A36A',
  success10: 'rgba(22, 163, 106, 0.12)',
  warning: '#D99A32',
  warning10: 'rgba(217, 154, 50, 0.12)',
  error: '#DC5656',
  error10: 'rgba(220, 86, 86, 0.12)',
  skyLight: '#89CFF0',
  skyBlue: '#0284c7',
  glassBg:
    'linear-gradient(180deg, rgba(255, 255, 255, 0.88) 0%, rgba(222, 220, 255, 0.28) 100%)',
  glassShadow:
    'inset 0 1px 0 rgba(255, 255, 255, 0.94), 0 28px 70px -14px rgba(47, 39, 206, 0.16), 0 8px 24px -6px rgba(47, 39, 206, 0.08)',
  shadowSm: '0 1px 3px rgba(47, 39, 206, 0.06)',
  shadowMd:
    '0 10px 28px -6px rgba(47, 39, 206, 0.12), 0 3px 10px -2px rgba(47, 39, 206, 0.06)',
  shadowLg:
    '0 24px 60px -12px rgba(47, 39, 206, 0.18), 0 8px 20px -4px rgba(47, 39, 206, 0.08)',
  gridLine: 'rgba(47, 39, 206, 0.055)',
} as const;

export const TIMELINE = {
  fps: 30,
  width: 1920,
  height: 1080,
  totalFrames: 1440, // 48.0 seconds
  scenes: {
    intro: { from: 0, duration: 180 },        // 0.0s - 6.0s
    workspace: { from: 180, duration: 210 },  // 6.0s - 13.0s
    crm: { from: 390, duration: 240 },        // 13.0s - 21.0s
    erp: { from: 630, duration: 210 },        // 21.0s - 28.0s
    team: { from: 840, duration: 210 },       // 28.0s - 35.0s
    dashboard: { from: 1050, duration: 210 }, // 35.0s - 42.0s
    finale: { from: 1260, duration: 180 },    // 42.0s - 48.0s
  },
} as const;
