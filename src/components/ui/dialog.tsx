'use client';

import { useEffect, useRef, type ReactNode } from 'react';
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
  const dialogRef = useRef<HTMLDialogElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    const handleClose = () => onClose();
    dialog.addEventListener('close', handleClose);
    return () => dialog.removeEventListener('close', handleClose);
  }, [onClose]);

  useGSAP(
    () => {
      if (!open || !contentRef.current) return;
      const mm = gsap.matchMedia();
      mm.add('(prefers-reduced-motion: no-preference)', () => {
        gsap.fromTo(
          contentRef.current,
          { opacity: 0, scale: 0.97, y: 4 },
          { opacity: 1, scale: 1, y: 0, duration: 0.18, ease: 'power2.out', clearProps: 'transform' }
        );
      });
      return () => mm.revert();
    },
    { dependencies: [open], scope: dialogRef }
  );

  if (!open) return null;

  return (
    <dialog
      ref={dialogRef}
      className={`${widthStyles[maxWidth]} w-full m-auto rounded-[var(--cl-radius-xl)] border border-cl-border bg-cl-surface p-0 shadow-cl-lg backdrop:bg-black/40 backdrop:backdrop-blur-xs`}
      onClick={(e) => {
        if (e.target === dialogRef.current) onClose();
      }}
    >
      <div ref={contentRef} className="p-5">
        <div className="flex items-start justify-between gap-4 mb-4">
          <div>
            <h2 className="text-base font-semibold text-cl-text-primary">{title}</h2>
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
    </dialog>
  );
}
