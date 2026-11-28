/**
 * From Uiverse.io by kencode7 - https://uiverse.io/kencode7/perfect-puma-86
 * MIT License, Copyright (c) kencode7 (Kenneth Nwobi)
 */
import type { HTMLAttributes } from 'react';

type PerfectPumaPatternProps = HTMLAttributes<HTMLDivElement>;

export function PerfectPumaPattern({ className = '', ...props }: PerfectPumaPatternProps) {
  return <div className={`cl-perfect-puma-pattern ${className}`} aria-hidden="true" {...props} />;
}
