/**
 * CRAFTLINE — Centralized Design Tokens
 * Mirrors CSS custom properties in src/app/globals.css for programmatic access.
 */

export const DESIGN_TOKENS = {
  colors: {
    light: {
      primary: '#65B9F2',
      primaryHover: '#4DA9E8',
      primaryDeep: '#287FC1',
      background: '#F7F9FC',
      surface: '#FFFFFF',
      elevatedSurface: '#FFFFFF',
      textPrimary: '#172536',
      textSecondary: '#5B6B7F',
      border: '#E2EAF2',
      success: '#16A36A',
      warning: '#D99A32',
      error: '#DC5656',
    },
    dark: {
      primary: '#75C4FA',
      primaryHover: '#93D2FC',
      primaryDeep: '#4DA9E8',
      background: '#0E151C',
      surface: '#16212C',
      elevatedSurface: '#1E2C3A',
      textPrimary: '#F1F6FA',
      textSecondary: '#9FB0C0',
      border: '#2A3A4A',
      success: '#34D399',
      warning: '#FBBF24',
      error: '#F87171',
    },
  },
  typography: {
    fontSans: '"Inter", ui-sans-serif, system-ui, -apple-system, sans-serif',
    fontMono: '"JetBrains Mono", ui-monospace, monospace',
  },
  spacing: {
    sidebarWidth: 260,
    sidebarCollapsedWidth: 64,
    topbarHeight: 56,
  },
  radii: {
    sm: '6px',
    md: '8px',
    lg: '12px',
    xl: '16px',
  },
  transitions: {
    fast: '120ms',
    normal: '200ms',
    slow: '280ms',
  },
  breakpoints: {
    sm: '640px',
    md: '768px',
    lg: '1024px',
    xl: '1280px',
    '2xl': '1536px',
  },
} as const;
