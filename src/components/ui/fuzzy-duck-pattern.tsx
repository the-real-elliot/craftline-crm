/**
 * From Uiverse.io by MikeAndrewDesigner - https://uiverse.io/MikeAndrewDesigner/fuzzy-duck-40
 * MIT License, Copyright (c) MikeAndrewDesigner (Mike Andrew)
 */
import type { HTMLAttributes } from 'react';

type FuzzyDuckPatternProps = HTMLAttributes<HTMLDivElement>;

export function FuzzyDuckPattern({ className = '', ...props }: FuzzyDuckPatternProps) {
  return <div className={`cl-fuzzy-duck-pattern ${className}`} aria-hidden="true" {...props} />;
}
