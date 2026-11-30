import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  CUSTOM_THEMES,
  VALID_THEMES,
  isCustomTheme,
  isValidTheme,
  normalizeThemePreference,
  resolveColorMode,
} from '../src/lib/theme/theme-config.ts';

describe('Custom Themes & Isolation Guards', () => {
  it('supports Light, Dark, System plus Obsidian, Porcelain, and Espresso', () => {
    assert.deepEqual(VALID_THEMES, [
      'light',
      'dark',
      'system',
      'obsidian',
      'porcelain',
      'espresso',
    ]);
    assert.deepEqual(CUSTOM_THEMES, ['obsidian', 'porcelain', 'espresso']);

    for (const t of CUSTOM_THEMES) {
      assert.equal(isValidTheme(t), true);
      assert.equal(isCustomTheme(t), true);
    }

    assert.equal(isCustomTheme('light'), false);
    assert.equal(isCustomTheme('dark'), false);
    assert.equal(isCustomTheme('system'), false);
  });

  it('migrates legacy custom theme identifiers cleanly and resolves color modes', () => {
    assert.equal(normalizeThemePreference('graphite'), 'obsidian');
    assert.equal(normalizeThemePreference('warmStone'), 'porcelain');
    assert.equal(normalizeThemePreference('midnight'), 'espresso');
    assert.equal(normalizeThemePreference('unknown-theme'), null);

    assert.equal(resolveColorMode('obsidian', false), 'dark');
    assert.equal(resolveColorMode('espresso', false), 'dark');
    assert.equal(resolveColorMode('porcelain', true), 'light');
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

    // Every custom visual effect selector uses the strict three-theme guard
    const customSection = css.split('IMMERSIVE CUSTOM THEMES')[1] ?? '';
    assert.ok(customSection.length > 200);
    assert.ok(customSection.includes('prefers-reduced-motion: reduce'));
    assert.ok(customSection.includes('prefers-reduced-transparency: reduce'));
    assert.equal(customSection.includes('cursor: url('), false);

    // Every custom theme defines zero purple/navy/bright-blue/neon tokens and supports reduced motion & 3D transitions
    assert.ok(css.includes('clRoute3dBlurEnter'));
    assert.ok(css.includes('clTab3dBlurEnter'));
    assert.ok(css.includes('perspective('));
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
});
