import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  CUSTOM_THEMES,
  LUXURY_THEMES,
  VALID_THEMES,
  isCustomTheme,
  isEnhancedTheme,
  isLuxuryTheme,
  isValidTheme,
  normalizeThemePreference,
  resolveColorMode,
} from '../src/lib/theme/theme-config.ts';

describe('Custom & Luxury Themes & Isolation Guards', () => {
  it('supports Light, Dark, System, Obsidian/Porcelain/Espresso, and Atelier/Epure/Forma', () => {
    assert.deepEqual(VALID_THEMES, [
      'light',
      'dark',
      'system',
      'obsidian',
      'porcelain',
      'espresso',
      'atelier',
      'epure',
      'forma',
    ]);
    assert.deepEqual(CUSTOM_THEMES, ['obsidian', 'porcelain', 'espresso']);
    assert.deepEqual(LUXURY_THEMES, ['atelier', 'epure', 'forma']);

    for (const t of CUSTOM_THEMES) {
      assert.equal(isValidTheme(t), true);
      assert.equal(isCustomTheme(t), true);
      assert.equal(isLuxuryTheme(t), false);
      assert.equal(isEnhancedTheme(t), true);
    }

    for (const t of LUXURY_THEMES) {
      assert.equal(isValidTheme(t), true);
      assert.equal(isLuxuryTheme(t), true);
      assert.equal(isCustomTheme(t), false);
      assert.equal(isEnhancedTheme(t), true);
    }

    assert.equal(isCustomTheme('light'), false);
    assert.equal(isCustomTheme('dark'), false);
    assert.equal(isLuxuryTheme('light'), false);
    assert.equal(isLuxuryTheme('dark'), false);
    assert.equal(isEnhancedTheme('system'), false);
  });

  it('migrates legacy custom theme identifiers cleanly and resolves color modes', () => {
    assert.equal(normalizeThemePreference('graphite'), 'obsidian');
    assert.equal(normalizeThemePreference('warmStone'), 'porcelain');
    assert.equal(normalizeThemePreference('midnight'), 'espresso');
    assert.equal(normalizeThemePreference('atelier'), 'atelier');
    assert.equal(normalizeThemePreference('epure'), 'epure');
    assert.equal(normalizeThemePreference('forma'), 'forma');
    assert.equal(normalizeThemePreference('unknown-theme'), null);

    assert.equal(resolveColorMode('obsidian', false), 'dark');
    assert.equal(resolveColorMode('espresso', false), 'dark');
    assert.equal(resolveColorMode('porcelain', true), 'light');
    assert.equal(resolveColorMode('atelier', false), 'dark');
    assert.equal(resolveColorMode('forma', false), 'dark');
    assert.equal(resolveColorMode('epure', true), 'light');
    assert.equal(resolveColorMode('system', true), 'dark');
    assert.equal(resolveColorMode('system', false), 'light');
  });

  it('keeps Light and Dark palette tokens untouched and isolates custom effects', () => {
    const cssPath = path.join(process.cwd(), 'src', 'app', 'globals.css');
    const css = fs.readFileSync(cssPath, 'utf8');

    // Light and Dark core tokens preserved verbatim
    assert.match(css, /:root,\s*html\[data-theme="light"\]\s*\{[\s\S]*--cl-primary:\s*#433bff;/);
    assert.match(css, /html\[data-theme="dark"\]\s*\{[\s\S]*--cl-bg:\s*#0b101b;/);

    // Custom themes defined and legacy names removed from CSS
    assert.ok(css.includes('html[data-theme="obsidian"]'));
    assert.ok(css.includes('html[data-theme="porcelain"]'));
    assert.ok(css.includes('html[data-theme="espresso"]'));
    assert.equal(css.includes('html[data-theme="graphite"]'), false);
    assert.equal(css.includes('html[data-theme="midnight"]'), false);
    assert.equal(css.includes('html[data-theme="warmStone"]'), false);

    // Custom visual effects remain isolated
    const customSection = css.split('IMMERSIVE CUSTOM THEMES')[1] ?? '';
    assert.ok(customSection.length > 200);
    assert.ok(customSection.includes('prefers-reduced-motion: reduce'));
    assert.ok(customSection.includes('prefers-reduced-transparency: reduce'));
    assert.equal(customSection.includes('cursor: url('), false);
    assert.ok(css.includes('clRoute3dBlurEnter'));
    assert.ok(css.includes('clTab3dBlurEnter'));

    for (const themeName of ['obsidian', 'porcelain', 'espresso']) {
      const match = css.match(new RegExp(`html\\[data-theme="${themeName}"\\]\\s*\\{([\\s\\S]*?)\\}`));
      assert.ok(match, `Missing block for ${themeName}`);
      const block = match[1].toLowerCase();
      assert.equal(block.includes('#6366f1'), false);
      assert.equal(block.includes('#3b82f6'), false);
      assert.equal(block.includes('#2563eb'), false);
      assert.equal(block.includes('#956afa'), false);
    }
  });

  it('defines isolated Awwwards-inspired Atelier, Epure, and Forma themes without neon/blue/cursors', () => {
    const luxPath = path.join(process.cwd(), 'src', 'app', 'luxury-themes.css');
    const luxCss = fs.readFileSync(luxPath, 'utf8');
    const layoutPath = path.join(process.cwd(), 'src', 'app', 'layout.tsx');
    const layoutSrc = fs.readFileSync(layoutPath, 'utf8');

    assert.ok(layoutSrc.includes("'atelier'"));
    assert.ok(layoutSrc.includes("'epure'"));
    assert.ok(layoutSrc.includes("'forma'"));
    assert.ok(layoutSrc.includes('luxury-themes.css'));

    assert.ok(luxCss.includes('html[data-theme="atelier"]'));
    assert.ok(luxCss.includes('html[data-theme="epure"]'));
    assert.ok(luxCss.includes('html[data-theme="forma"]'));
    assert.ok(luxCss.includes('prefers-reduced-motion: reduce'));
    assert.ok(luxCss.includes('prefers-reduced-transparency: reduce'));
    assert.ok(luxCss.includes('.cl-chart-line'));
    assert.ok(luxCss.includes('.cl-chart-area'));
    assert.ok(luxCss.includes('.cl-chart-bar'));
    assert.ok(luxCss.includes('.cl-lux-layer-depth'));
    assert.ok(luxCss.includes('.cl-lux-layer-geometry'));
    assert.ok(luxCss.includes('.cl-card::after'));
    assert.ok(luxCss.includes('clAtelierCinematicEnter'));
    assert.ok(luxCss.includes('clEpureArchitecturalEnter'));
    assert.ok(luxCss.includes('clFormaPrecisionEnter'));
    assert.ok(luxCss.includes('.cl-preview-ray'));
    assert.equal(luxCss.includes('cursor: url('), false);
    assert.equal(luxCss.toLowerCase().includes(':root'), false);
    assert.equal(luxCss.includes('html[data-theme="light"]'), false);
    assert.equal(luxCss.includes('html[data-theme="dark"]'), false);

    for (const themeName of LUXURY_THEMES) {
      const match = luxCss.match(new RegExp(`html\\[data-theme="${themeName}"\\]\\s*\\{([\\s\\S]*?)\\}`));
      assert.ok(match, `Missing luxury token block for ${themeName}`);
      const block = match[1].toLowerCase();
      assert.equal(block.includes('#6366f1'), false);
      assert.equal(block.includes('#433bff'), false);
      assert.equal(block.includes('#3b82f6'), false);
      assert.equal(block.includes('#0000ff'), false);
      assert.equal(block.includes('#956afa'), false);
    }
  });
});
