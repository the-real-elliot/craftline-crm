import type { LuxuryThemeMode } from '@/lib/theme/theme-config';

export type WorldWeights = [number, number, number];

export function themeToWorldWeights(theme: LuxuryThemeMode): WorldWeights {
  if (theme === 'atelier') return [1, 0, 0];
  if (theme === 'epure') return [0, 1, 0];
  return [0, 0, 1];
}

export function lerpValue(current: number, target: number, alpha: number): number {
  return current + (target - current) * Math.min(1, Math.max(0, alpha));
}

export function computeEnvironmentDpr(devicePixelRatio: number, isMobileViewport: boolean): number {
  const safe = Number.isFinite(devicePixelRatio) && devicePixelRatio > 0 ? devicePixelRatio : 1;
  return isMobileViewport ? Math.min(safe, 1.2) : Math.min(safe, 1.5);
}

export function shouldAnimateEnvironment(params: {
  isVisible: boolean;
  reducedMotion: boolean;
  msSinceActivity: number;
  hasPendingLerp: boolean;
  idleCutoffMs?: number;
}): boolean {
  if (!params.isVisible || params.reducedMotion) return false;
  if (params.hasPendingLerp) return true;
  const cutoff = params.idleCutoffMs ?? 12_000;
  return params.msSinceActivity < cutoff;
}

export const LUXURY_VERTEX_SHADER = `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;

export const LUXURY_FRAGMENT_SHADER = `
#ifdef GL_ES
precision highp float;
#endif

varying vec2 vUv;

uniform vec2 uResolution;
uniform float uTime;
uniform vec2 uPointer;
uniform float uScroll;
uniform float uNavPulse;
uniform vec3 uWeights;

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float vnoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  float a = hash21(i);
  float b = hash21(i + vec2(1.0, 0.0));
  float c = hash21(i + vec2(0.0, 1.0));
  float d = hash21(i + vec2(1.0, 1.0));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

float fbm(vec2 p) {
  float value = 0.0;
  float amp = 0.5;
  mat2 rot = mat2(0.80, -0.60, 0.60, 0.80);
  for (int i = 0; i < 3; i++) {
    value += amp * vnoise(p);
    p = rot * p * 2.03 + vec2(13.1, 7.7);
    amp *= 0.5;
  }
  return value;
}

vec3 renderAtelier(vec2 uv, vec2 aspectUv, float t, float grain) {
  vec3 baseDark = vec3(0.047, 0.043, 0.039);
  vec3 warmSmoke = vec3(0.115, 0.095, 0.078);
  vec3 bronzeRay = vec3(0.773, 0.608, 0.427);
  vec3 champagne = vec3(0.925, 0.855, 0.745);

  vec2 scrollShift = vec2(0.0, uScroll * 0.22);
  float haze = fbm(aspectUv * 1.45 + scrollShift + vec2(t * 0.035, -t * 0.02));

  // Diagonal volumetric light shafts descending from top-left gallery source
  vec2 origin = vec2(-0.55 + uPointer.x * 0.14, 1.12 - uPointer.y * 0.08 - uScroll * 0.18);
  vec2 toFrag = aspectUv - origin;
  float dist = length(toFrag);
  vec2 dir = toFrag / max(dist, 0.001);
  float rayCoord = dot(dir, vec2(0.82, 0.57)) * 7.5;
  float shafts = 0.5 + 0.5 * sin(rayCoord + fbm(vec2(rayCoord * 0.45, t * 0.08)) * 2.8);
  shafts = pow(clamp(shafts, 0.0, 1.0), 2.6) * smoothstep(2.4, 0.15, dist);

  float upperZenith = exp(-length((uv - vec2(0.24 + uPointer.x * 0.06, 0.94 - uScroll * 0.12)) * vec2(1.1, 1.8)));
  float navBloom = uNavPulse * 0.24 * exp(-dist * 0.85);

  vec3 col = mix(baseDark, warmSmoke, smoothstep(0.22, 0.85, haze) * 0.62);
  col += bronzeRay * (upperZenith * 0.14 + shafts * 0.12 + navBloom * 0.18);
  col += champagne * (shafts * 0.045 + navBloom * 0.06);

  // Subtle perimeter vignette grounding dark UI readability
  float vig = smoothstep(1.35, 0.28, length(uv - 0.5) * 1.35);
  col *= 0.82 + 0.18 * vig;
  return col + (grain - 0.5) * 0.016;
}

vec3 renderEpure(vec2 uv, vec2 aspectUv, float t, float grain) {
  vec3 limestone = vec3(0.937, 0.922, 0.890);
  vec3 warmIvory = vec3(0.988, 0.980, 0.962);
  vec3 taupeShadow = vec3(0.842, 0.812, 0.768);

  vec2 drift = vec2(t * 0.022, uScroll * 0.28);
  float plaster = fbm(aspectUv * 2.1 + drift * 0.45);

  // Architectural skylight caustic & angled louver shadow bands
  vec2 sunAngle = vec2(aspectUv.x * 0.78 + aspectUv.y * 0.56 - uPointer.x * 0.10, aspectUv.y * 0.5 - uScroll * 0.24);
  float sunBand = sin(sunAngle.x * 4.4 + fbm(sunAngle * 1.4 + vec2(t * 0.04, 0.0)) * 1.9);
  float daylight = smoothstep(-0.35, 0.88, sunBand) * smoothstep(0.05, 0.95, uv.y + 0.18);

  float zenithGlow = exp(-length((uv - vec2(0.5 + uPointer.x * 0.08, 0.98 - uPointer.y * 0.05)) * vec2(0.85, 1.45)));
  float navWash = uNavPulse * 0.08 * exp(-length(uv - vec2(0.5, 0.5)) * 1.1);

  vec3 col = mix(taupeShadow, limestone, 0.65 + 0.35 * plaster);
  col = mix(col, warmIvory, clamp(daylight * 0.46 + zenithGlow * 0.42 + navWash, 0.0, 0.88));
  return col + (grain - 0.5) * 0.011;
}

vec3 renderForma(vec2 uv, vec2 aspectUv, float t, float grain) {
  vec3 concrete = vec3(0.067, 0.075, 0.082);
  vec3 brushedSteel = vec3(0.118, 0.129, 0.141);
  vec3 titaniumWarm = vec3(0.768, 0.710, 0.616);

  // Anisotropic brushed metal striations + subtle calibrated depth planes
  float brush = fbm(vec2(aspectUv.x * 2.2 + t * 0.018, aspectUv.y * 36.0 + uScroll * 1.8));
  float planeWave = smoothstep(0.15, 0.85, fbm(aspectUv * 1.8 + vec2(0.0, uScroll * 0.3)));

  // Calibrated directional grazing beam driven by pointer & navigation pulse
  float beamCenter = 0.5 + uPointer.x * 0.22 - uScroll * 0.12;
  float grazing = exp(-pow((uv.x - beamCenter) * 1.65, 2.0)) * smoothstep(0.0, 0.95, uv.y);
  float navSweep = uNavPulse * exp(-pow((uv.y - (0.85 - uNavPulse * 0.55)) * 3.8, 2.0));

  // Soft perimeter ambient occlusion
  vec2 edge = abs(uv - 0.5) * 2.0;
  float ao = 1.0 - smoothstep(0.42, 1.12, max(edge.x, edge.y));

  vec3 col = mix(concrete, brushedSteel, brush * 0.55 + planeWave * 0.45);
  col += titaniumWarm * (grazing * 0.085 + navSweep * 0.095);
  col *= 0.86 + 0.14 * ao;
  return col + (grain - 0.5) * 0.014;
}

void main() {
  vec2 uv = vUv;
  float aspect = uResolution.x / max(uResolution.y, 1.0);
  vec2 aspectUv = vec2((uv.x - 0.5) * aspect + 0.5, uv.y);
  float grain = hash21(gl_FragCoord.xy + fract(uTime * 0.13) * 17.0);

  vec3 cAtelier = renderAtelier(uv, aspectUv, uTime, grain) * step(0.001, uWeights.x);
  vec3 cEpure = renderEpure(uv, aspectUv, uTime, grain) * step(0.001, uWeights.y);
  vec3 cForma = renderForma(uv, aspectUv, uTime, grain) * step(0.001, uWeights.z);

  vec3 finalColor = cAtelier * uWeights.x + cEpure * uWeights.y + cForma * uWeights.z;
  gl_FragColor = vec4(finalColor, 1.0);
}
`;
