'use client';

import { forwardRef, type TextareaHTMLAttributes } from 'react';

interface TextareaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  label?: string;
  error?: string;
  hint?: string;
}

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaProps>(function Textarea(
  { label, error, hint, id, className = '', ...props },
  ref
) {
  const textareaId = id ?? label?.toLowerCase().replace(/\s+/g, '-');

  return (
    <div className="flex flex-col gap-1.5">
      {label && (
        <label htmlFor={textareaId} className="text-sm font-medium text-cl-text-primary">
          {label}
        </label>
      )}
      <textarea
        ref={ref}
        id={textareaId}
        aria-invalid={Boolean(error)}
        className={`cl-input w-full min-h-[84px] rounded-[var(--cl-radius-md)] border px-3 py-2 text-sm bg-cl-surface text-cl-text-primary placeholder:text-cl-text-secondary transition-[border-color,box-shadow,background-color] duration-150 ease-out focus:outline-none focus:ring-2 focus:ring-cl-primary focus:border-transparent resize-y disabled:opacity-50 disabled:cursor-not-allowed ${
          error ? 'border-cl-error' : 'border-cl-border hover:border-cl-text-secondary/60'
        } ${className}`}
        {...props}
      />
      {error && (
        <p className="text-xs text-cl-error" role="alert">
          {error}
        </p>
      )}
      {hint && !error && <p className="text-xs text-cl-text-secondary">{hint}</p>}
    </div>
  );
});
