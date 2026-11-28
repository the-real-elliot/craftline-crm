/**
 * From Uiverse.io by TCdesign-dev - https://uiverse.io/TCdesign-dev/strange-zebra-89
 * MIT License, Copyright (c) TCdesign-dev (Custyyyy)
 */
'use client';

import { useId } from 'react';
import './face-switch.css';

interface FaceSwitchProps {
  id?: string;
  checked: boolean;
  onChange: () => void;
  ariaLabel?: string;
  className?: string;
}

export function FaceSwitch({
  id,
  checked,
  onChange,
  ariaLabel,
  className = '',
}: FaceSwitchProps) {
  const generatedId = useId();
  const inputId = id ?? `cl-face-switch-${generatedId}`;

  return (
    <div className={`cl-face-switch ${className}`}>
      <input
        id={inputId}
        type="checkbox"
        role="switch"
        checked={checked}
        onChange={onChange}
        aria-label={ariaLabel}
      />
      <label htmlFor={inputId} />
    </div>
  );
}
