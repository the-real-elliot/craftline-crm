'use client';

import { useId } from 'react';
import { FaceSwitch } from '@/components/ui/face-switch';

interface ImagineWithoutToggleProps {
  checked: boolean;
  onToggle: () => void;
  label?: string;
  className?: string;
}

/**
 * Reusable accessible switch for toggling the "Imagine without Craftline"
 * fragmented-ecosystem annotation overlay.
 */
export function ImagineWithoutToggle({
  checked,
  onToggle,
  label = 'Imagine without Craftline',
  className = '',
}: ImagineWithoutToggleProps) {
  const switchId = useId();

  return (
    <div className={`flex flex-col items-center gap-2.5 ${className}`}>
      <label
        htmlFor={switchId}
        className="group inline-flex items-center gap-3 rounded-full border border-[#2f27ce]/15 bg-white/90 px-4 py-2 shadow-[0_4px_16px_-6px_rgba(47,39,206,0.14)] backdrop-blur-sm transition-[border-color,box-shadow,background-color] duration-300 hover:border-[#433bff]/40 hover:shadow-[0_8px_22px_-6px_rgba(67,59,255,0.24)] focus-within:ring-2 focus-within:ring-[#433bff] focus-within:ring-offset-2 cursor-pointer"
      >
        <FaceSwitch
          id={switchId}
          checked={checked}
          onChange={onToggle}
          ariaLabel={label}
        />

        <span
          className={`text-sm font-medium tracking-[-0.01em] transition-colors duration-300 ${
            checked ? 'text-[#2f27ce]' : 'text-[#050315]/80'
          }`}
        >
          {label}
        </span>
      </label>

      <p
        aria-live="polite"
        className={`text-xs text-[#2f27ce]/80 transition-opacity duration-300 ${
          checked ? 'opacity-100' : 'opacity-0 pointer-events-none select-none'
        }`}
      >
        Multiple disconnected tools required to replace one Craftline workspace
      </p>
    </div>
  );
}
