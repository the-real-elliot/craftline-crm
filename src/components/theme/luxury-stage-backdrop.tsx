'use client';

import { LuxuryEnvironmentCanvas } from '@/components/theme/luxury-environment-canvas';
import type { LuxuryThemeMode } from '@/lib/theme/theme-config';

interface LuxuryStageBackdropProps {
  theme: LuxuryThemeMode;
}

/**
 * Multi-layer visual environment for ATELIER, EPURE, and FORMA:
 * 1) Base lazy-loaded GLSL shader atmosphere (with automatic CSS fallback underneath)
 * 2) Parallax directional lighting & depth shadow layer
 * 3) Architectural drafting / geometric micro-layer
 * 4) Soft edge atmospheric dispersion veil
 */
export function LuxuryStageBackdrop({ theme }: LuxuryStageBackdropProps) {
  return (
    <div
      className="cl-luxury-atmosphere pointer-events-none fixed inset-0 z-0 overflow-hidden select-none"
      aria-hidden="true"
    >
      {/* Layer 1: Lazy WebGL fragment shader world (pauses on idle/hidden, falls back gracefully) */}
      <LuxuryEnvironmentCanvas theme={theme} />

      {/* Layer 2: Multi-speed volumetric lighting & depth gradient layer */}
      <div className="cl-lux-layer-depth" />

      {/* Layer 3: Theme-distinct architectural grid / light shaft / industrial precision plane */}
      <div className="cl-lux-layer-geometry" />

      {/* Layer 4: Edge dispersion & vignette grounding layer */}
      <div className="cl-lux-layer-veil" />
    </div>
  );
}
