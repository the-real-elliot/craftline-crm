'use client';

import { useEffect, useRef, type ReactNode, type RefObject } from 'react';
import { usePathname } from 'next/navigation';

export type ShellGroup = 'platform' | 'crm' | 'auth' | 'unwrapped';

export function classifyShellGroup(pathname: string): ShellGroup {
  if (pathname.startsWith('/crm')) return 'crm';
  if (
    pathname === '/login' ||
    pathname === '/register' ||
    pathname === '/forgot-password' ||
    pathname === '/verify-email'
  ) {
    return 'auth';
  }
  if (
    pathname === '/dashboard' ||
    pathname === '/modules' ||
    pathname === '/notifications' ||
    pathname.startsWith('/settings') ||
    pathname.startsWith('/hosting') ||
    pathname.startsWith('/analytics') ||
    pathname.startsWith('/backend') ||
    pathname.startsWith('/api-management') ||
    pathname.startsWith('/finance') ||
    pathname.startsWith('/portals') ||
    pathname.startsWith('/webstudio/domains')
  ) {
    return 'platform';
  }
  return 'unwrapped';
}

interface PendingTransition {
  targetPath: string;
  crossShell: boolean;
  animated: boolean;
}

let pendingTransition: PendingTransition | null = null;
const cleanupTimers = new WeakMap<HTMLElement, number>();
const listenerAbort = new WeakMap<HTMLElement, () => void>();

const STAGE_CONFIG = {
  page: {
    className: 'cl-page-3d-enter',
    animationName: 'clRoute3dBlurEnter',
    timeoutMs: 460,
  },
  tab: {
    className: 'cl-tab-3d-enter',
    animationName: 'clTab3dBlurEnter',
    timeoutMs: 340,
  },
} as const;

export function triggerStage3dEntrance(
  el: HTMLElement | null,
  variant: keyof typeof STAGE_CONFIG = 'page'
): void {
  if (!el || typeof window === 'undefined') return;
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;

  const cfg = STAGE_CONFIG[variant];
  const existingTimer = cleanupTimers.get(el);
  if (existingTimer !== undefined) {
    window.clearTimeout(existingTimer);
    cleanupTimers.delete(el);
  }
  const existingCleanup = listenerAbort.get(el);
  if (existingCleanup) {
    existingCleanup();
    listenerAbort.delete(el);
  }

  el.classList.remove(STAGE_CONFIG.page.className, STAGE_CONFIG.tab.className);
  // Force style flush cleanly so rapid sequential page/tab switches always restart the transition
  void el.offsetWidth;
  el.classList.add(cfg.className);

  const finish = () => {
    el.classList.remove(cfg.className);
    const timer = cleanupTimers.get(el);
    if (timer !== undefined) {
      window.clearTimeout(timer);
      cleanupTimers.delete(el);
    }
    listenerAbort.delete(el);
    el.removeEventListener('animationend', handleEnd);
  };

  const handleEnd = (e: AnimationEvent) => {
    if (e.target === el && e.animationName === cfg.animationName) {
      finish();
    }
  };

  el.addEventListener('animationend', handleEnd);
  listenerAbort.set(el, () => el.removeEventListener('animationend', handleEnd));
  const timerId = window.setTimeout(finish, cfg.timeoutMs);
  cleanupTimers.set(el, timerId);
}

/**
 * Triggers a 3D depth + focal blur transition on an intra-page tab container
 * whenever the active tab changes (without double-animating on initial mount).
 */
export function useTabStageTransition(
  stageRef: RefObject<HTMLElement | null>,
  activeKey: string
): void {
  const prevKeyRef = useRef<string | null>(null);

  useEffect(() => {
    const prev = prevKeyRef.current;
    prevKeyRef.current = activeKey;
    if (prev !== null && prev !== activeKey) {
      window.dispatchEvent(
        new CustomEvent('craftline:luxury-nav', { detail: { pathname: activeKey } })
      );
      triggerStage3dEntrance(stageRef.current, 'tab');
    }
  }, [stageRef, activeKey]);
}

export function hasActivePendingTransition(pathname: string): boolean {
  return Boolean(pendingTransition && pendingTransition.targetPath === pathname);
}

/**
 * Fallback hook for lazy-mounted shell stages (e.g. routes wrapped in <Suspense>)
 * that commit slightly after RouteTransitionCoordinator's pathname effect runs.
 */
export function usePendingStageTransition(
  stageRef: RefObject<HTMLElement | null>,
  pathname: string
): void {
  useEffect(() => {
    const el = stageRef.current;
    if (!el || !pendingTransition) return;
    if (
      pendingTransition.targetPath === pathname &&
      !pendingTransition.animated &&
      !pendingTransition.crossShell
    ) {
      pendingTransition.animated = true;
      triggerStage3dEntrance(el);
    }
  }, [stageRef, pathname]);
}

export function RouteTransitionCoordinator({ children }: { children: ReactNode }) {
  const pathname = usePathname() ?? '/';
  const wrapperRef = useRef<HTMLDivElement>(null);
  const prevPathRef = useRef<string | null>(null);

  useEffect(() => {
    const prev = prevPathRef.current;
    prevPathRef.current = pathname;
    if (!prev || prev === pathname) return;

    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      pendingTransition = null;
      return;
    }

    // Intra-settings tab hops are animated directly by SettingsLayout's .cl-tab-stage
    if (prev.startsWith('/settings') && pathname.startsWith('/settings')) {
      pendingTransition = null;
      return;
    }

    const prevGroup = classifyShellGroup(prev);
    const nextGroup = classifyShellGroup(pathname);
    const crossShell = prevGroup !== nextGroup || nextGroup === 'unwrapped';

    pendingTransition = {
      targetPath: pathname,
      crossShell,
      animated: false,
    };

    const wrapper = wrapperRef.current;
    if (wrapper) {
      window.dispatchEvent(
        new CustomEvent('craftline:luxury-nav', { detail: { pathname } })
      );
    }
    if (!wrapper) return;

    if (crossShell) {
      pendingTransition.animated = true;
      triggerStage3dEntrance(wrapper);
      return;
    }

    const stage = wrapper.querySelector<HTMLElement>('[data-cl-page-stage="true"]');
    if (stage && stage.dataset.clPathname === pathname) {
      pendingTransition.animated = true;
      triggerStage3dEntrance(stage);
    }
  }, [pathname]);

  return (
    <div ref={wrapperRef} className="cl-route-root flex-1 flex flex-col min-h-full">
      {children}
    </div>
  );
}
