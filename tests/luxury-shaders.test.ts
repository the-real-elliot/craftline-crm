import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  LUXURY_FRAGMENT_SHADER,
  LUXURY_VERTEX_SHADER,
  computeEnvironmentDpr,
  lerpValue,
  shouldAnimateEnvironment,
  themeToWorldWeights,
} from '../src/lib/theme/luxury-shaders.ts';

describe('Luxury Shader Environment Math & Performance Guards', () => {
  it('maps each luxury world to orthogonal blend weights', () => {
    assert.deepEqual(themeToWorldWeights('atelier'), [1, 0, 0]);
    assert.deepEqual(themeToWorldWeights('epure'), [0, 1, 0]);
    assert.deepEqual(themeToWorldWeights('forma'), [0, 0, 1]);
  });

  it('clamps lerp factor between 0 and 1 cleanly', () => {
    assert.equal(lerpValue(0, 10, 0), 0);
    assert.equal(lerpValue(0, 10, 1), 10);
    assert.equal(lerpValue(2, 6, 0.5), 4);
    assert.equal(lerpValue(2, 6, -3), 2);
    assert.equal(lerpValue(2, 6, 5), 6);
  });

  it('caps environment DPR for mobile and desktop GPU budgets', () => {
    assert.equal(computeEnvironmentDpr(3, true), 1.2);
    assert.equal(computeEnvironmentDpr(1, true), 1);
    assert.equal(computeEnvironmentDpr(3, false), 1.5);
    assert.equal(computeEnvironmentDpr(1.25, false), 1.25);
    assert.equal(computeEnvironmentDpr(Number.NaN, false), 1);
    assert.equal(computeEnvironmentDpr(-2, true), 1);
  });

  it('enforces visibility, reduced motion, and 12s idle auto-pause rules', () => {
    // Hidden tab never renders
    assert.equal(
      shouldAnimateEnvironment({
        isVisible: false,
        reducedMotion: false,
        msSinceActivity: 100,
        hasPendingLerp: true,
      }),
      false,
    );

    // Reduced motion never runs animation loop
    assert.equal(
      shouldAnimateEnvironment({
        isVisible: true,
        reducedMotion: true,
        msSinceActivity: 100,
        hasPendingLerp: true,
      }),
      false,
    );

    // Active pointer/scroll runs below idle cutoff
    assert.equal(
      shouldAnimateEnvironment({
        isVisible: true,
        reducedMotion: false,
        msSinceActivity: 11_999,
        hasPendingLerp: false,
      }),
      true,
    );

    // Pauses after 12s idle once uniform lerps have settled
    assert.equal(
      shouldAnimateEnvironment({
        isVisible: true,
        reducedMotion: false,
        msSinceActivity: 12_000,
        hasPendingLerp: false,
      }),
      false,
    );

    // Continues until pending uniform crossfade/pulse finishes even past idle cutoff
    assert.equal(
      shouldAnimateEnvironment({
        isVisible: true,
        reducedMotion: false,
        msSinceActivity: 30_000,
        hasPendingLerp: true,
      }),
      true,
    );
  });

  it('defines all uniforms and isolated world shader routines in GLSL sources', () => {
    assert.ok(LUXURY_VERTEX_SHADER.includes('varying vec2 vUv;'));
    assert.ok(LUXURY_VERTEX_SHADER.includes('gl_Position = vec4(position.xy, 0.0, 1.0);'));

    for (const uniformName of ['uResolution', 'uTime', 'uPointer', 'uScroll', 'uNavPulse', 'uWeights']) {
      assert.ok(
        LUXURY_FRAGMENT_SHADER.includes(`uniform`) && LUXURY_FRAGMENT_SHADER.includes(uniformName),
        `Missing uniform ${uniformName}`,
      );
    }

    for (const routine of ['renderAtelier', 'renderEpure', 'renderForma']) {
      assert.ok(LUXURY_FRAGMENT_SHADER.includes(routine), `Missing shader routine ${routine}`);
    }
  });
});
