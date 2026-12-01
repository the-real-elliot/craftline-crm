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
function clearLuxuryMotionVars(container: HTMLElement | null): void {
  if (typeof document !== 'undefined') {
    const rootStyle = document.documentElement.style;
    rootStyle.removeProperty('--cl-lux-parallax');
    rootStyle.removeProperty('--cl-lux-parallax-far');
    rootStyle.removeProperty('--cl-lux-parallax-mid');
    rootStyle.removeProperty('--cl-lux-scroll-ratio');
    rootStyle.removeProperty('--cl-lux-tilt-x');
    rootStyle.removeProperty('--cl-lux-tilt-y');
  }
  if (container) {
    const cards = container.querySelectorAll<HTMLElement>('.cl-card');
    for (const c of cards) {
      c.style.removeProperty('--cl-card-mx');
      c.style.removeProperty('--cl-card-my');
    }
  }
}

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
      clearLuxuryMotionVars(container);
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

    let motionRaf: number | null = null;
    let lastCardEl: HTMLElement | null = null;
    let pendingScrollUpdate = false;
    let pendingPointerUpdate = false;
    const pointerClient = { x: 0, y: 0, nx: 0, ny: 0 };

    const flushMotionFrame = () => {
      motionRaf = null;
      if (!isLuxury) return;

      if (pendingScrollUpdate) {
        pendingScrollUpdate = false;
        const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
        const ratio = Math.min(1, Math.max(0, window.scrollY / maxScroll));
        const far = -(ratio * 18);
        const mid = -(ratio * 34);
        const rootStyle = document.documentElement.style;
        rootStyle.setProperty('--cl-lux-scroll-ratio', ratio.toFixed(4));
        rootStyle.setProperty('--cl-lux-parallax', `${far.toFixed(1)}px`);
        rootStyle.setProperty('--cl-lux-parallax-far', `${far.toFixed(1)}px`);
        rootStyle.setProperty('--cl-lux-parallax-mid', `${mid.toFixed(1)}px`);
      }

      if (pendingPointerUpdate) {
        pendingPointerUpdate = false;
        const rootStyle = document.documentElement.style;
        rootStyle.setProperty('--cl-lux-tilt-x', `${(pointerClient.nx * 7).toFixed(2)}px`);
        rootStyle.setProperty('--cl-lux-tilt-y', `${(pointerClient.ny * 5).toFixed(2)}px`);

        if (lastCardEl && container.contains(lastCardEl)) {
          const rect = lastCardEl.getBoundingClientRect();
          if (rect.width > 0 && rect.height > 0) {
            const mx = Math.min(100, Math.max(0, ((pointerClient.x - rect.left) / rect.width) * 100));
            const my = Math.min(100, Math.max(0, ((pointerClient.y - rect.top) / rect.height) * 100));
            lastCardEl.style.setProperty('--cl-card-mx', `${mx.toFixed(1)}%`);
            lastCardEl.style.setProperty('--cl-card-my', `${my.toFixed(1)}%`);
          }
        }
      }
    };

    const queueMotionFrame = () => {
      if (motionRaf === null) {
        motionRaf = window.requestAnimationFrame(flushMotionFrame);
      }
    };

    const handleScroll = () => {
      if (!isLuxury) return;
      pendingScrollUpdate = true;
      queueMotionFrame();
    };

    const finePointer = window.matchMedia?.('(hover: hover) and (pointer: fine)').matches;
    const handlePointerMove = (e: PointerEvent) => {
      if (!isLuxury || e.pointerType !== 'mouse') return;
      const w = Math.max(1, window.innerWidth);
      const h = Math.max(1, window.innerHeight);
      pointerClient.x = e.clientX;
      pointerClient.y = e.clientY;
      pointerClient.nx = (e.clientX / w) * 2 - 1;
      pointerClient.ny = (e.clientY / h) * 2 - 1;
      const targetEl = e.target instanceof Element ? e.target.closest<HTMLElement>('.cl-card') : null;
      lastCardEl = targetEl;
      pendingPointerUpdate = true;
      queueMotionFrame();
    };

    if (isLuxury) {
      pendingScrollUpdate = true;
      queueMotionFrame();
      window.dispatchEvent(
        new CustomEvent('craftline:luxury-nav', { detail: { pathname: routeKey } })
      );
      window.addEventListener('scroll', handleScroll, { passive: true });
      if (finePointer) {
        container.addEventListener('pointermove', handlePointerMove, { passive: true });
      }
    } else {
      clearLuxuryMotionVars(container);
    }

    return () => {
      window.clearTimeout(safetyTimer);
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      if (motionRaf !== null) window.cancelAnimationFrame(motionRaf);
      window.removeEventListener('scroll', handleScroll);
      container.removeEventListener('pointermove', handlePointerMove);
      clearLuxuryMotionVars(container);
      io.disconnect();
      mo.disconnect();
      motionQuery?.removeEventListener?.('change', handleMotionPrefChange);
      clearRevealState(container);
    };
  }, [containerRef, enabled, isLuxury, routeKey]);
}
