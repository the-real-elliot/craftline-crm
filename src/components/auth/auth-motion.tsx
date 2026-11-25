'use client';

import { useEffect, type RefObject } from 'react';
import gsap from 'gsap';
import { useGSAP } from '@gsap/react';

gsap.registerPlugin(useGSAP);

/**
 * Shared composite-only entrance and error-shake motion for auth screens.
 * Uses transform + opacity only, never starts from scale(0), never leaves
 * content stuck hidden under prefers-reduced-motion, and cleans up via useGSAP.
 */
export function useAuthMotion(
  scopeRef: RefObject<HTMLElement | null>,
  errorTrigger: string | null | undefined
) {
  useGSAP(
    () => {
      if (!scopeRef.current) return;
      const mm = gsap.matchMedia();

      mm.add('(prefers-reduced-motion: no-preference)', () => {
        const cards = scopeRef.current?.querySelectorAll('[data-auth-enter]');
        const items = scopeRef.current?.querySelectorAll('[data-auth-stagger]');

        const tl = gsap.timeline({ defaults: { ease: 'power3.out' } });

        if (cards && cards.length > 0) {
          tl.from(cards, {
            opacity: 0,
            y: 10,
            scale: 0.97,
            duration: 0.28,
            stagger: 0.05,
            clearProps: 'opacity,transform',
          });
        }

        if (items && items.length > 0) {
          tl.from(
            items,
            {
              opacity: 0,
              y: 6,
              duration: 0.2,
              stagger: 0.03,
              clearProps: 'opacity,transform',
            },
            cards && cards.length > 0 ? '-=0.18' : 0
          );
        }
      });

      return () => mm.revert();
    },
    { scope: scopeRef }
  );

  useEffect(() => {
    if (!errorTrigger || !scopeRef.current) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const alertEl = scopeRef.current.querySelector('[data-auth-alert]');
    if (!alertEl) return;

    const tween = gsap.fromTo(
      alertEl,
      { opacity: 0, y: -4, x: -5 },
      {
        opacity: 1,
        y: 0,
        x: 0,
        duration: 0.24,
        ease: 'power3.out',
        keyframes: [
          { x: -5, duration: 0.05 },
          { x: 5, duration: 0.05 },
          { x: -3, duration: 0.05 },
          { x: 2, duration: 0.05 },
          { x: 0, duration: 0.04 },
        ],
        clearProps: 'transform',
      }
    );

    return () => {
      tween.kill();
    };
  }, [errorTrigger, scopeRef]);
}
