'use client';

import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type ChangeEvent,
  type KeyboardEvent,
} from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown } from 'lucide-react';

interface SelectOption {
  value: string;
  label: string;
  disabled?: boolean;
}

interface SelectProps {
  label?: string;
  error?: string;
  options: SelectOption[];
  placeholder?: string;
  value?: string;
  onChange?: (e: ChangeEvent<HTMLSelectElement>) => void;
  disabled?: boolean;
  id?: string;
  name?: string;
  className?: string;
  'aria-label'?: string;
}

interface MenuCoords {
  top: number;
  bottom: number;
  left: number;
  width: number;
  maxHeight: number;
  openUpward: boolean;
}

/**
 * Custom accessible popover select that preserves standard HTMLSelectElement
 * `value` + `onChange` ergonomics while rendering an Apple-style menu surface
 * via a viewport-positioned portal so scrollable tables, Kanban boards, and dialogs never clip options.
 */
export function Select({
  label,
  error,
  options,
  placeholder,
  value = '',
  onChange,
  disabled = false,
  id,
  name,
  className = '',
  'aria-label': ariaLabel,
}: SelectProps) {
  const generatedId = useId();
  const selectId = id ?? label?.toLowerCase().replace(/\s+/g, '-') ?? generatedId;
  const listboxId = `${selectId}-listbox`;

  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const [coords, setCoords] = useState<MenuCoords | null>(null);
  const [portalTarget, setPortalTarget] = useState<Element | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const listboxRef = useRef<HTMLUListElement>(null);

  const selectedOption = options.find((o) => o.value === value);
  const displayLabel = selectedOption?.label ?? placeholder ?? 'Select…';

  const measureCoords = useCallback((): MenuCoords | null => {
    const el = triggerRef.current;
    if (!el || typeof window === 'undefined') return null;
    const rect = el.getBoundingClientRect();
    const spaceBelow = window.innerHeight - rect.bottom - 12;
    const spaceAbove = rect.top - 12;
    const openUpward = spaceBelow < 180 && spaceAbove > spaceBelow;
    const maxHeight = Math.min(240, Math.max(120, openUpward ? spaceAbove : spaceBelow));
    const width = Math.max(rect.width, 130);
    const left = Math.min(rect.left, Math.max(8, window.innerWidth - width - 8));
    return {
      top: rect.bottom + 6,
      bottom: window.innerHeight - rect.top + 6,
      left,
      width,
      maxHeight,
      openUpward,
    };
  }, []);

  const openMenu = useCallback(
    (initialIdx: number) => {
      setCoords(measureCoords());
      setPortalTarget(
        triggerRef.current?.closest('.crm-workspace') ??
          (typeof document !== 'undefined' ? document.body : null)
      );
      setActiveIndex(initialIdx);
      setOpen(true);
    },
    [measureCoords]
  );

  useEffect(() => {
    if (!open) return;
    function handleOutside(e: MouseEvent) {
      const target = e.target as Node;
      if (
        containerRef.current &&
        !containerRef.current.contains(target) &&
        (!listboxRef.current || !listboxRef.current.contains(target))
      ) {
        setOpen(false);
      }
    }
    function handleReposition() {
      setCoords(measureCoords());
    }
    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('scroll', handleReposition, true);
    window.addEventListener('resize', handleReposition);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('scroll', handleReposition, true);
      window.removeEventListener('resize', handleReposition);
    };
  }, [open, measureCoords]);

  function commitValue(nextValue: string) {
    setOpen(false);
    if (onChange) {
      const syntheticEvent = {
        target: { value: nextValue, name: name ?? '' },
        currentTarget: { value: nextValue, name: name ?? '' },
      } as ChangeEvent<HTMLSelectElement>;
      onChange(syntheticEvent);
    }
  }

  function handleKeyDown(e: KeyboardEvent<HTMLButtonElement>) {
    if (disabled) return;
    if (e.key === 'Escape') {
      setOpen(false);
      return;
    }
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      if (!open) {
        const idx = options.findIndex((o) => o.value === value);
        openMenu(idx >= 0 ? idx : 0);
      } else if (activeIndex >= 0 && options[activeIndex] && !options[activeIndex].disabled) {
        commitValue(options[activeIndex].value);
      }
      return;
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (!open) {
        openMenu(0);
      } else {
        setActiveIndex((prev) => Math.min(options.length - 1, prev + 1));
      }
      return;
    }
    if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (open) {
        setActiveIndex((prev) => Math.max(0, prev - 1));
      }
    }
  }

  const listboxEl =
    open && coords && portalTarget ? (
      <ul
        ref={listboxRef}
        id={listboxId}
        role="listbox"
        style={{
          position: 'fixed',
          left: coords.left,
          width: coords.width,
          maxHeight: coords.maxHeight,
          zIndex: 90,
          ...(coords.openUpward ? { bottom: coords.bottom } : { top: coords.top }),
        }}
        className="cl-popover-surface overflow-y-auto rounded-[var(--cl-radius-lg)] border border-cl-border cl-material-elevated p-1 shadow-cl-lg origin-top"
      >
        {placeholder && (
          <li role="option" aria-selected={value === ''}>
            <button
              type="button"
              onClick={() => commitValue('')}
              className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-[var(--cl-radius-sm)] text-sm text-cl-text-secondary hover:bg-cl-primary-10 cursor-pointer text-left"
            >
              <span className="truncate">{placeholder}</span>
              {value === '' && <Check className="h-3.5 w-3.5 text-cl-primary-deep shrink-0" />}
            </button>
          </li>
        )}
        {options.map((opt, idx) => {
          const isSelected = opt.value === value;
          const isHighlighted = idx === activeIndex;
          return (
            <li key={opt.value} role="option" aria-selected={isSelected}>
              <button
                type="button"
                disabled={opt.disabled}
                onClick={() => !opt.disabled && commitValue(opt.value)}
                className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-[var(--cl-radius-sm)] text-sm text-left transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                  isSelected
                    ? 'bg-cl-primary-10 text-cl-primary-deep font-medium'
                    : isHighlighted
                      ? 'bg-cl-primary-10/60 text-cl-text-primary'
                      : 'text-cl-text-primary hover:bg-cl-primary-10/60'
                }`}
              >
                <span className="truncate">{opt.label}</span>
                {isSelected && (
                  <Check className="h-3.5 w-3.5 text-cl-primary-deep shrink-0" aria-hidden="true" />
                )}
              </button>
            </li>
          );
        })}
      </ul>
    ) : null;

  return (
    <div ref={containerRef} className="relative flex flex-col gap-1.5">
      {label && (
        <label htmlFor={selectId} className="text-sm font-medium text-cl-text-primary">
          {label}
        </label>
      )}

      <button
        ref={triggerRef}
        id={selectId}
        type="button"
        disabled={disabled}
        aria-label={ariaLabel ?? label}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listboxId : undefined}
        onClick={() => {
          if (disabled) return;
          if (open) {
            setOpen(false);
          } else {
            const idx = options.findIndex((o) => o.value === value);
            openMenu(idx >= 0 ? idx : 0);
          }
        }}
        onKeyDown={handleKeyDown}
        className={`cl-input cl-select-trigger h-9 w-full flex items-center justify-between gap-2 rounded-[var(--cl-radius-md)] border bg-cl-surface px-3 text-sm text-left transition-[border-color,box-shadow,background-color] duration-150 ease-out focus:outline-none focus:ring-2 focus:ring-cl-primary focus:border-transparent disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer ${
          error ? 'border-cl-error' : 'border-cl-border hover:border-cl-text-secondary/60'
        } ${selectedOption ? 'text-cl-text-primary' : 'text-cl-text-secondary'} ${className}`}
      >
        <span className="truncate">{displayLabel}</span>
        <ChevronDown
          className={`h-4 w-4 shrink-0 text-cl-text-secondary transition-transform duration-150 ease-out ${
            open ? 'rotate-180' : ''
          }`}
          aria-hidden="true"
        />
      </button>

      {listboxEl && createPortal(listboxEl, portalTarget!)}

      {error && (
        <p className="text-xs text-cl-error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
