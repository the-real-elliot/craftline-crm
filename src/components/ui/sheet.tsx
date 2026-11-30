'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { X } from 'lucide-react';
import gsap from 'gsap';
import { useGSAP } from '@gsap/react';

gsap.registerPlugin(useGSAP);

interface SheetProps {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children: ReactNode;
}

/**
 * Right-side slide-over detail sheet with spatial enter/exit along the same path
 * (Apple Design §7 Spatial consistency).
 */
export function Sheet({ open, onClose, title, description, children }: SheetProps) {
  const [rendered, setRendered] = useState(open);
  const backdropRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (open) {
      Promise.resolve().then(() => setRendered(true));
    }
  }, [open]);

  useEffect(() => {
    if (!rendered) return;
    function handleKey(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose();
    }
    document.addEventListener('keydown', handleKey);
    return () => document.removeEventListener('keydown', handleKey);
  }, [rendered, onClose]);

  useGSAP(
    () => {
      if (!rendered || !panelRef.current || !backdropRef.current) return;
      const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

      if (open) {
        if (reduced) {
          gsap.set(backdropRef.current, { opacity: 1 });
          gsap.set(panelRef.current, { x: 0, opacity: 1 });
          return;
        }
        gsap.fromTo(
          backdropRef.current,
          { opacity: 0 },
          { opacity: 1, duration: 0.18, ease: 'power2.out' }
        );
        gsap.fromTo(
          panelRef.current,
          { x: 32, opacity: 0 },
          { x: 0, opacity: 1, duration: 0.24, ease: 'power3.out', clearProps: 'transform' }
        );
      } else {
        if (reduced) {
          setRendered(false);
          return;
        }
        gsap.to(backdropRef.current, { opacity: 0, duration: 0.16, ease: 'power2.in' });
        gsap.to(panelRef.current, {
          x: 28,
          opacity: 0,
          duration: 0.18,
          ease: 'power2.in',
          onComplete: () => setRendered(false),
        });
      }
    },
    { dependencies: [open, rendered] }
  );

  if (!rendered) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      className="fixed inset-0 z-50 flex justify-end"
    >
      <div
        ref={backdropRef}
        className="cl-modal-backdrop fixed inset-0 bg-black/35 backdrop-blur-xs"
        onClick={onClose}
        aria-hidden="true"
      />
      <div
        ref={panelRef}
        className="cl-modal-panel relative z-10 w-full max-w-lg h-full border-l border-cl-border cl-material-elevated shadow-cl-lg flex flex-col"
      >
        <div className="px-6 py-4 border-b border-cl-border flex items-start justify-between gap-4 shrink-0">
          <div className="min-w-0">
            <h2 className="text-base font-semibold tracking-[-0.01em] text-cl-text-primary truncate">
              {title}
            </h2>
            {description && (
              <p className="text-sm text-cl-text-secondary mt-0.5 truncate">{description}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-[var(--cl-radius-sm)] p-1.5 text-cl-text-secondary hover:text-cl-text-primary hover:bg-cl-primary-10 transition-colors cursor-pointer shrink-0"
            aria-label="Close panel"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto p-6">{children}</div>
      </div>
    </div>
  );
}
