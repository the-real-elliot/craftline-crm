'use client';

import { forwardRef, type InputHTMLAttributes, type ReactNode } from 'react';

interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  error?: string;
  hint?: string;
  endAdornment?: ReactNode;
}

export const Input = forwardRef<HTMLInputElement, InputProps>(function Input(
  { label, error, hint, endAdornment, id, className = '', ...props },
  ref
) {
  const inputId = id ?? label?.toLowerCase().replace(/\s+/g, '-');

  return (
    <div className="flex flex-col gap-1.5">
      {label && (
        <label htmlFor={inputId} className="text-sm font-medium text-cl-text-primary">
          {label}
        </label>
      )}
      <div className="relative flex items-center">
        <input
          ref={ref}
          id={inputId}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? `${inputId}-error` : hint ? `${inputId}-hint` : undefined}
          className={`cl-input h-9 w-full rounded-[var(--cl-radius-md)] border px-3 text-sm bg-cl-surface text-cl-text-primary placeholder:text-cl-text-secondary transition-[border-color,box-shadow,background-color] duration-150 ease-out focus:outline-none focus:ring-2 focus:ring-cl-primary focus:border-transparent disabled:opacity-50 disabled:cursor-not-allowed ${
            endAdornment ? 'pr-10' : ''
          } ${
            error ? 'border-cl-error' : 'border-cl-border hover:border-cl-text-secondary/60'
          } ${className}`}
          {...props}
        />
        {endAdornment && (
          <div className="absolute right-1.5 flex items-center">{endAdornment}</div>
        )}
      </div>
      {error && (
        <p id={`${inputId}-error`} className="text-xs text-cl-error" role="alert">
          {error}
        </p>
      )}
      {hint && !error && (
        <p id={`${inputId}-hint`} className="text-xs text-cl-text-secondary">
          {hint}
        </p>
      )}
    </div>
  );
});
