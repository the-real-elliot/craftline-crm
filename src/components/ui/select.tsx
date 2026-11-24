'use client';

import { forwardRef, type SelectHTMLAttributes } from 'react';
import { ChevronDown } from 'lucide-react';

interface SelectProps extends SelectHTMLAttributes<HTMLSelectElement> {
  label?: string;
  error?: string;
  options: { value: string; label: string }[];
  placeholder?: string;
}

export const Select = forwardRef<HTMLSelectElement, SelectProps>(function Select(
  { label, error, options, placeholder, id, className = '', ...props },
  ref
) {
  const selectId = id ?? label?.toLowerCase().replace(/\s+/g, '-');

  return (
    <div className="flex flex-col gap-1.5">
      {label && (
        <label htmlFor={selectId} className="text-sm font-medium text-cl-text-primary">
          {label}
        </label>
      )}
      <div className="relative">
        <select
          ref={ref}
          id={selectId}
          aria-invalid={Boolean(error)}
          className={`h-9 w-full appearance-none rounded-[var(--cl-radius-md)] border border-cl-border bg-cl-surface px-3 pr-8 text-sm text-cl-text-primary transition-colors duration-[var(--cl-duration-fast)] hover:border-cl-text-secondary focus:outline-none focus:ring-2 focus:ring-cl-primary focus:border-transparent disabled:opacity-50 disabled:cursor-not-allowed ${
            error ? 'border-cl-error' : ''
          } ${className}`}
          {...props}
        >
          {placeholder && <option value="">{placeholder}</option>}
          {options.map(opt => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>
        <ChevronDown
          className="pointer-events-none absolute right-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-cl-text-secondary"
          aria-hidden="true"
        />
      </div>
      {error && (
        <p className="text-xs text-cl-error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
});
