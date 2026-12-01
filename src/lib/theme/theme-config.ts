export type CustomThemeMode = 'obsidian' | 'porcelain' | 'espresso';

export type LuxuryThemeMode = 'atelier' | 'epure' | 'forma';

export type ThemeMode =
  | 'light'
  | 'dark'
  | 'system'
  | CustomThemeMode
  | LuxuryThemeMode;

export const VALID_THEMES: readonly ThemeMode[] = [
  'light',
  'dark',
  'system',
  'obsidian',
  'porcelain',
  'espresso',
  'atelier',
  'epure',
  'forma',
];

export const CUSTOM_THEMES: readonly CustomThemeMode[] = [
  'obsidian',
  'porcelain',
  'espresso',
];

export const LUXURY_THEMES: readonly LuxuryThemeMode[] = [
  'atelier',
  'epure',
  'forma',
];

export const LEGACY_THEME_MAP: Record<string, CustomThemeMode> = {
  graphite: 'obsidian',
  warmStone: 'porcelain',
  midnight: 'espresso',
};

export const THEME_STORAGE_KEY = 'craftline-theme';

export function isValidTheme(value: unknown): value is ThemeMode {
  return typeof value === 'string' && VALID_THEMES.includes(value as ThemeMode);
}

export function normalizeThemePreference(value: unknown): ThemeMode | null {
  if (typeof value !== 'string') return null;
  if (isValidTheme(value)) return value;
  if (value in LEGACY_THEME_MAP) return LEGACY_THEME_MAP[value];
  return null;
}

export function isCustomTheme(theme: ThemeMode): theme is CustomThemeMode {
  return CUSTOM_THEMES.includes(theme as CustomThemeMode);
}

export function isLuxuryTheme(theme: ThemeMode): theme is LuxuryThemeMode {
  return LUXURY_THEMES.includes(theme as LuxuryThemeMode);
}

export function isEnhancedTheme(theme: ThemeMode): boolean {
  return isCustomTheme(theme) || isLuxuryTheme(theme);
}

export function resolveColorMode(
  theme: ThemeMode,
  systemPrefersDark: boolean
): 'light' | 'dark' {
  if (theme === 'system') return systemPrefersDark ? 'dark' : 'light';
  if (
    theme === 'dark' ||
    theme === 'obsidian' ||
    theme === 'espresso' ||
    theme === 'atelier' ||
    theme === 'forma'
  ) {
    return 'dark';
  }
  return 'light';
}
