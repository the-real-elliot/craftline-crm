'use client';

import { useEffect, useRef, useState } from 'react';
import type * as THREE from 'three';
import type { LuxuryThemeMode } from '@/lib/theme/theme-config';
import {
  LUXURY_FRAGMENT_SHADER,
  LUXURY_VERTEX_SHADER,
  computeEnvironmentDpr,
  lerpValue,
  shouldAnimateEnvironment,
  themeToWorldWeights,
  type WorldWeights,
} from '@/lib/theme/luxury-shaders';

interface LuxuryEnvironmentCanvasProps {
  theme: LuxuryThemeMode;
}

/**
 * Lazy-loaded single-quad WebGL shader renderer for ATELIER, EPURE, and FORMA.
 * Renders responsive pointer/scroll/route motion with idle auto-pause, tab-visibility
 * gating, WebGL context-loss recovery, and instant cleanup back to Light/Dark themes.
 */
export function LuxuryEnvironmentCanvas({ theme }: LuxuryEnvironmentCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [contextFailed, setContextFailed] = useState(false);

  const targetWeightsRef = useRef<WorldWeights>(themeToWorldWeights(theme));
  const wakeLoopRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    targetWeightsRef.current = themeToWorldWeights(theme);
    wakeLoopRef.current?.();
  }, [theme]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || typeof window === 'undefined') return;

    const motionQuery = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    if (motionQuery?.matches) return;

    let disposed = false;
    let rafId: number | null = null;
    let renderer: THREE.WebGLRenderer | null = null;
    let geometry: THREE.PlaneGeometry | null = null;
    let material: THREE.ShaderMaterial | null = null;

    let lastActivityMs = performance.now();
    let prevFrameMs = performance.now();
    let navPulse = 0.65;
    const pointerTarget = { x: 0, y: 0 };
    const pointerCurrent = { x: 0, y: 0 };
    let scrollTarget = 0;
    let scrollCurrent = 0;
    const currentWeights: WorldWeights = [...targetWeightsRef.current];

    const readScrollRatio = () => {
      const docEl = document.documentElement;
      const maxScroll = Math.max(1, docEl.scrollHeight - window.innerHeight);
      return Math.min(1, Math.max(0, window.scrollY / maxScroll));
    };

    scrollTarget = readScrollRatio();
    scrollCurrent = scrollTarget;

    let contextLostHandler: ((e: Event) => void) | null = null;
    let contextRestoredHandler: (() => void) | null = null;

    const startEngine = async () => {
      try {
        const THREE_MOD = await import('three');
        if (disposed || !canvasRef.current) return;

        try {
          renderer = new THREE_MOD.WebGLRenderer({
            canvas: canvasRef.current,
            alpha: false,
            antialias: false,
            depth: false,
            stencil: false,
            powerPreference: 'low-power',
          });
        } catch {
          setContextFailed(true);
          return;
        }

        const scene = new THREE_MOD.Scene();
        const camera = new THREE_MOD.OrthographicCamera(-1, 1, 1, -1, 0, 1);

        const uniforms = {
          uResolution: { value: new THREE_MOD.Vector2(window.innerWidth, window.innerHeight) },
          uTime: { value: 0 },
          uPointer: { value: new THREE_MOD.Vector2(0, 0) },
          uScroll: { value: scrollCurrent },
          uNavPulse: { value: navPulse },
          uWeights: {
            value: new THREE_MOD.Vector3(
              currentWeights[0],
              currentWeights[1],
              currentWeights[2]
            ),
          },
        };

        geometry = new THREE_MOD.PlaneGeometry(2, 2);
        material = new THREE_MOD.ShaderMaterial({
          vertexShader: LUXURY_VERTEX_SHADER,
          fragmentShader: LUXURY_FRAGMENT_SHADER,
          uniforms,
          depthTest: false,
          depthWrite: false,
        });

        const quad = new THREE_MOD.Mesh(geometry, material);
        scene.add(quad);

        const syncSize = () => {
          if (!renderer || disposed) return;
          const w = Math.max(1, window.innerWidth);
          const h = Math.max(1, window.innerHeight);
          const dpr = computeEnvironmentDpr(window.devicePixelRatio || 1, w < 768);
          renderer.setPixelRatio(dpr);
          renderer.setSize(w, h, false);
          uniforms.uResolution.value.set(w * dpr, h * dpr);
        };

        syncSize();

        const renderFrame = (nowMs: number) => {
          rafId = null;
          if (disposed || !renderer) return;

          const dtSec = Math.min(0.05, Math.max(0.001, (nowMs - prevFrameMs) / 1000));
          prevFrameMs = nowMs;

          const targets = targetWeightsRef.current;
          const lerpAlpha = Math.min(1, dtSec * 6.5);
          pointerCurrent.x = lerpValue(pointerCurrent.x, pointerTarget.x, lerpAlpha);
          pointerCurrent.y = lerpValue(pointerCurrent.y, pointerTarget.y, lerpAlpha);
          scrollCurrent = lerpValue(scrollCurrent, scrollTarget, lerpAlpha);
          currentWeights[0] = lerpValue(currentWeights[0], targets[0], lerpAlpha);
          currentWeights[1] = lerpValue(currentWeights[1], targets[1], lerpAlpha);
          currentWeights[2] = lerpValue(currentWeights[2], targets[2], lerpAlpha);
          navPulse = Math.max(0, navPulse - dtSec * 1.15);

          uniforms.uTime.value = (uniforms.uTime.value + dtSec) % 1000;
          uniforms.uPointer.value.set(pointerCurrent.x, pointerCurrent.y);
          uniforms.uScroll.value = scrollCurrent;
          uniforms.uNavPulse.value = navPulse;
          uniforms.uWeights.value.set(
            currentWeights[0],
            currentWeights[1],
            currentWeights[2]
          );

          renderer.render(scene, camera);

          const hasPendingLerp =
            Math.abs(pointerCurrent.x - pointerTarget.x) > 0.003 ||
            Math.abs(pointerCurrent.y - pointerTarget.y) > 0.003 ||
            Math.abs(scrollCurrent - scrollTarget) > 0.002 ||
            Math.abs(currentWeights[0] - targets[0]) > 0.005 ||
            Math.abs(currentWeights[1] - targets[1]) > 0.005 ||
            Math.abs(currentWeights[2] - targets[2]) > 0.005 ||
            navPulse > 0.01;

          if (
            shouldAnimateEnvironment({
              isVisible: document.visibilityState === 'visible',
              reducedMotion: Boolean(motionQuery?.matches),
              msSinceActivity: nowMs - lastActivityMs,
              hasPendingLerp,
            })
          ) {
            rafId = window.requestAnimationFrame(renderFrame);
          }
        };

        const scheduleRender = () => {
          if (disposed || rafId !== null) return;
          if (document.visibilityState !== 'visible' || motionQuery?.matches) return;
          prevFrameMs = performance.now();
          rafId = window.requestAnimationFrame(renderFrame);
        };

        wakeLoopRef.current = () => {
          lastActivityMs = performance.now();
          scheduleRender();
        };

        // Render initial frame cleanly even before movement
        renderFrame(performance.now());

        const onPointerMove = (e: PointerEvent) => {
          if (e.pointerType !== 'mouse') return;
          const w = Math.max(1, window.innerWidth);
          const h = Math.max(1, window.innerHeight);
          pointerTarget.x = (e.clientX / w) * 2 - 1;
          pointerTarget.y = -((e.clientY / h) * 2 - 1);
          lastActivityMs = performance.now();
          scheduleRender();
        };

        const onScroll = () => {
          scrollTarget = readScrollRatio();
          lastActivityMs = performance.now();
          scheduleRender();
        };

        const onNavPulse = () => {
          navPulse = 1.0;
          lastActivityMs = performance.now();
          scheduleRender();
        };

        const onVisibility = () => {
          if (document.visibilityState === 'visible') {
            lastActivityMs = performance.now();
            scheduleRender();
          } else if (rafId !== null) {
            window.cancelAnimationFrame(rafId);
            rafId = null;
          }
        };

        const onResize = () => {
          syncSize();
          lastActivityMs = performance.now();
          scheduleRender();
        };

        contextLostHandler = (e: Event) => {
          e.preventDefault();
          if (rafId !== null) {
            window.cancelAnimationFrame(rafId);
            rafId = null;
          }
          setContextFailed(true);
        };

        contextRestoredHandler = () => {
          setContextFailed(false);
          lastActivityMs = performance.now();
          scheduleRender();
        };

        canvasRef.current.addEventListener('webglcontextlost', contextLostHandler);
        canvasRef.current.addEventListener('webglcontextrestored', contextRestoredHandler);
        window.addEventListener('pointermove', onPointerMove, { passive: true });
        window.addEventListener('scroll', onScroll, { passive: true });
        window.addEventListener('resize', onResize, { passive: true });
        window.addEventListener('craftline:luxury-nav', onNavPulse);
        document.addEventListener('visibilitychange', onVisibility);

        return () => {
          window.removeEventListener('pointermove', onPointerMove);
          window.removeEventListener('scroll', onScroll);
          window.removeEventListener('resize', onResize);
          window.removeEventListener('craftline:luxury-nav', onNavPulse);
          document.removeEventListener('visibilitychange', onVisibility);
        };
      } catch {
        setContextFailed(true);
      }
      return undefined;
    };

    let removeListeners: (() => void) | undefined;
    startEngine().then((cleanup) => {
      if (disposed) {
        cleanup?.();
      } else {
        removeListeners = cleanup;
      }
    });

    return () => {
      disposed = true;
      wakeLoopRef.current = null;
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      removeListeners?.();
      if (canvas && contextLostHandler) {
        canvas.removeEventListener('webglcontextlost', contextLostHandler);
      }
      if (canvas && contextRestoredHandler) {
        canvas.removeEventListener('webglcontextrestored', contextRestoredHandler);
      }
      geometry?.dispose();
      material?.dispose();
      renderer?.dispose();
    };
  }, []);

  if (contextFailed) return null;

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="cl-lux-shader-canvas pointer-events-none fixed inset-0 w-full h-full opacity-100"
    />
  );
}
