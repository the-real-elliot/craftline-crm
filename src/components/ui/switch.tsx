'use client';

interface SwitchProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
  label?: string;
  id?: string;
}

/**
 * Tactile iOS-style switch control with accessible role="switch".
 */
export function Switch({ checked, onChange, disabled = false, label, id }: SwitchProps) {
  return (
    <button
      id={id}
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-[background-color,border-color] duration-150 ease-out cursor-pointer disabled:opacity-50 disabled:pointer-events-none ${
        checked
          ? 'bg-cl-primary-solid border-cl-primary-solid'
          : 'bg-cl-border border-cl-border'
      }`}
    >
      <span
        className={`pointer-events-none inline-block h-4.5 w-4.5 rounded-full bg-white shadow-cl-sm transition-transform duration-150 ease-out ${
          checked ? 'translate-x-5.5' : 'translate-x-0.5'
        }`}
      />
    </button>
  );
}
