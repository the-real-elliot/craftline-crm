'use client';

import { useEffect, type RefObject } from 'react';
import { useTheme } from '@/lib/contexts/theme-context';
import { hasActivePendingTransition } from '@/components/layout/route-transition';

const REVEAL_SELECTOR = [
  '.cl-card',
  'section',
  '[data-cl-reveal-target]',
  '.grid > div',
  '.grid > a',
].join(', ');

function collectRevealTargets(container: HTMLElement): HTMLElement[] {
  const candidates = Array.from(container.querySelectorAll<HTMLElement>(REVEAL_SELECTOR));
  if (candidates.length === 0) return [];

  // Keep distinct card/section blocks without double-animating nested grids or tiny rows
  return candidates.filter((el) => {
    if (el.closest('table, thead, tbody, [role="dialog"], [role="listbox"]')) {
      return false;
    }
    if (el.offsetHeight < 36) return false;
    return !candidates.some(
      (other) => other !== el && other.contains(el) && other.matches(REVEAL_SELECTOR)
    );
  });
}

function clearRevealState(container: HTMLElement | null): void {
  if (!container) return;
  const tagged = container.querySelectorAll<HTMLElement>('[data-cl-reveal]');
  for (const el of tagged) {
    el.removeAttribute('data-cl-reveal');
    el.style.removeProperty('--cl-reveal-delay');
  }
}

/**
 * Attaches GPU-composited single-shot IntersectionObserver scroll reveals
 * strictly when Obsidian, Porcelain, or Espresso is active and reduced motion is off.
 * Light, Dark, and System modes receive zero scroll-reveal DOM mutations.
 */
export function useCustomThemeMotion(
  containerRef: RefObject<HTMLElement | null>,
  routeKey: string
): void {
  const { isCustom, isLuxury } = useTheme();
  const enabled = isCustom || isLuxury;

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const motionQuery = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    if (!enabled || motionQuery?.matches) {
      clearRevealState(container);
      document.documentElement.style.removeProperty('--cl-lux-parallax');
      return;
    }

    const skipAboveFoldFade = hasActivePendingTransition(routeKey);

    const observed = new WeakSet<HTMLElement>();
    const io = new IntersectionObserver(
      (entries) => {
        let batchIdx = 0;
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          const el = entry.target as HTMLElement;
          if (el.getAttribute('data-cl-reveal') === 'visible') {
            io.unobserve(el);
            continue;
          }
          el.style.setProperty('--cl-reveal-delay', `${Math.min(batchIdx, 4) * 38}ms`);
          el.setAttribute('data-cl-reveal', 'visible');
          batchIdx += 1;
          io.unobserve(el);
        }
      },
      { threshold: 0.04, rootMargin: '0px 0px -12px 0px' }
    );

    const registerNewTargets = () => {
      const targets = collectRevealTargets(container);
      const viewportLimit = window.innerHeight * 0.96;
      let aboveFoldIdx = 0;

      for (const el of targets) {
        if (observed.has(el)) continue;
        observed.add(el);

        const rect = el.getBoundingClientRect();
        if (rect.top <= viewportLimit) {
          if (skipAboveFoldFade) {
            // Avoid double-fading cards above the fold while the 3D route entrance runs
            el.setAttribute('data-cl-reveal', 'shown');
          } else {
            el.style.setProperty('--cl-reveal-delay', `${Math.min(aboveFoldIdx, 5) * 32}ms`);
            el.setAttribute('data-cl-reveal', 'visible');
            aboveFoldIdx += 1;
          }
        } else {
          el.setAttribute('data-cl-reveal', 'pending');
          io.observe(el);
        }
      }
    };

    registerNewTargets();

    // Observe async data hydration inside <main> (throttled to animation frames)
    let rafId: number | null = null;
    const mo = new MutationObserver(() => {
      if (rafId !== null) return;
      rafId = window.requestAnimationFrame(() => {
        rafId = null;
        registerNewTargets();
      });
    });
    mo.observe(container, { childList: true, subtree: true });

    const handleMotionPrefChange = (e: MediaQueryListEvent) => {
      if (e.matches) {
        io.disconnect();
        mo.disconnect();
        clearRevealState(container);
      }
    };
    motionQuery?.addEventListener?.('change', handleMotionPrefChange);

    // Failsafe ensuring dynamically added off-screen items never stay hidden on short viewports
    const safetyTimer = window.setTimeout(() => {
      const pending = container.querySelectorAll<HTMLElement>('[data-cl-reveal="pending"]');
      for (const el of pending) {
        const rect = el.getBoundingClientRect();
        if (rect.top <= window.innerHeight) {
          el.setAttribute('data-cl-reveal', 'visible');
          io.unobserve(el);
        }
      }
    }, 650);

    let parallaxRaf: number | null = null;
    const handleParallaxScroll = () => {
      if (!isLuxury || parallaxRaf !== null) return;
      parallaxRaf = window.requestAnimationFrame(() => {
        parallaxRaf = null;
        const offset = -Math.min(14, Math.round(window.scrollY * 0.035));
        document.documentElement.style.setProperty('--cl-lux-parallax', `${offset}px`);
      });
    };

    if (isLuxury) {
      handleParallaxScroll();
      window.addEventListener('scroll', handleParallaxScroll, { passive: true });
    } else {
      document.documentElement.style.removeProperty('--cl-lux-parallax');
    }

    return () => {
      window.clearTimeout(safetyTimer);
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      if (parallaxRaf !== null) window.cancelAnimationFrame(parallaxRaf);
      window.removeEventListener('scroll', handleParallaxScroll);
      document.documentElement.style.removeProperty('--cl-lux-parallax');
      io.disconnect();
      mo.disconnect();
      motionQuery?.removeEventListener?.('change', handleMotionPrefChange);
      clearRevealState(container);
    };
  }, [containerRef, enabled, isLuxury, routeKey]);
}
