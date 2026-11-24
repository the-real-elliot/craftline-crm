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
      background: '#F5F8FC',
      surface: '#FFFFFF',
      elevatedSurface: '#FFFFFF',
      textPrimary: '#172536',
      textSecondary: '#64748B',
      border: '#E2EAF2',
      success: '#16A36A',
      warning: '#D99A32',
      error: '#DC5656',
    },
    dark: {
      primary: '#75C4FA',
      primaryHover: '#93D2FC',
      primaryDeep: '#4DA9E8',
      background: '#101820',
      surface: '#182430',
      elevatedSurface: '#202F3D',
      textPrimary: '#F1F6FA',
      textSecondary: '#A5B4C2',
      border: '#304151',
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
    sm: '4px',
    md: '6px',
    lg: '8px',
    xl: '12px',
  },
  transitions: {
    fast: '150ms',
    normal: '200ms',
    slow: '300ms',
  },
  breakpoints: {
    sm: '640px',
    md: '768px',
    lg: '1024px',
    xl: '1280px',
    '2xl': '1536px',
  },
} as const;
