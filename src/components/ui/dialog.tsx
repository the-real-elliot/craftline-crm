'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { X } from 'lucide-react';
import gsap from 'gsap';
import { useGSAP } from '@gsap/react';

gsap.registerPlugin(useGSAP);

interface DialogProps {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children: ReactNode;
  maxWidth?: 'sm' | 'md' | 'lg';
}

const widthStyles = {
  sm: 'max-w-sm',
  md: 'max-w-md',
  lg: 'max-w-lg',
};

export function Dialog({
  open,
  onClose,
  title,
  description,
  children,
  maxWidth = 'md',
}: DialogProps) {
  const [rendered, setRendered] = useState(open);
  const backdropRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);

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
      if (!rendered || !contentRef.current || !backdropRef.current) return;
      const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

      if (open) {
        if (reduced) {
          gsap.set(backdropRef.current, { opacity: 1 });
          gsap.set(contentRef.current, { opacity: 1, scale: 1, y: 0 });
          return;
        }
        gsap.fromTo(
          backdropRef.current,
          { opacity: 0 },
          { opacity: 1, duration: 0.16, ease: 'power2.out' }
        );
        gsap.fromTo(
          contentRef.current,
          { opacity: 0, scale: 0.96, y: 6 },
          { opacity: 1, scale: 1, y: 0, duration: 0.2, ease: 'power2.out', clearProps: 'transform' }
        );
      } else {
        if (reduced) {
          setRendered(false);
          return;
        }
        gsap.to(backdropRef.current, { opacity: 0, duration: 0.14, ease: 'power2.in' });
        gsap.to(contentRef.current, {
          opacity: 0,
          scale: 0.97,
          y: 4,
          duration: 0.14,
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
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
    >
      <div
        ref={backdropRef}
        className="cl-modal-backdrop fixed inset-0 bg-black/40 backdrop-blur-xs"
        onClick={onClose}
        aria-hidden="true"
      />
      <div
        ref={contentRef}
        className={`cl-modal-panel relative z-10 ${widthStyles[maxWidth]} w-full rounded-[var(--cl-radius-xl)] border border-cl-border cl-material-elevated p-5 shadow-cl-lg max-h-[90vh] overflow-y-auto`}
      >
        <div className="flex items-start justify-between gap-4 mb-4">
          <div>
            <h2 className="text-base font-semibold tracking-[-0.01em] text-cl-text-primary">
              {title}
            </h2>
            {description && (
              <p className="text-sm text-cl-text-secondary mt-0.5">{description}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-[var(--cl-radius-sm)] p-1 text-cl-text-secondary hover:text-cl-text-primary hover:bg-cl-primary-10 transition-colors cursor-pointer"
            aria-label="Close dialog"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}
