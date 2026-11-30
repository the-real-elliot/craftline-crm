'use client';

import { useEffect, useRef, useState } from 'react';
import { Columns3 } from 'lucide-react';
import { Button } from '@/components/ui/button';

export interface ColumnOption {
  id: string;
  label: string;
  alwaysVisible?: boolean;
}

export function useColumnVisibility(storageKey: string, options: ColumnOption[], defaultIds: string[]) {
  const [visibleColumns, setVisibleColumns] = useState<string[]>(() => {
    if (typeof window === 'undefined') return defaultIds;
    try {
      const raw = window.localStorage.getItem(storageKey);
      if (!raw) return defaultIds;
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed.map(String);
      }
    } catch {
      // Ignore invalid localStorage state
    }
    return defaultIds;
  });

  function toggleColumn(id: string) {
    const opt = options.find((o) => o.id === id);
    if (opt?.alwaysVisible) return;
    setVisibleColumns((prev) => {
      const next = prev.includes(id) ? prev.filter((c) => c !== id) : [...prev, id];
      const safeNext = next.length > 0 ? next : defaultIds;
      try {
        window.localStorage.setItem(storageKey, JSON.stringify(safeNext));
      } catch {
        // Ignore storage errors
      }
      return safeNext;
    });
  }

  function isVisible(id: string): boolean {
    const opt = options.find((o) => o.id === id);
    if (opt?.alwaysVisible) return true;
    return visibleColumns.includes(id);
  }

  return { visibleColumns, toggleColumn, isVisible };
}

export function CrmColumnPicker({
  options,
  visibleColumns,
  onToggle,
}: {
  options: ColumnOption[];
  visibleColumns: string[];
  onToggle: (id: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    function handleClickOutside(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [open]);

  return (
    <div ref={ref} className="relative">
      <Button
        type="button"
        variant="outline"
        size="sm"
        icon={<Columns3 className="h-3.5 w-3.5" />}
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
      >
        Columns
      </Button>
      {open && (
        <div className="cl-popover-surface absolute right-0 top-full mt-1.5 z-40 w-52 rounded-[var(--cl-radius-lg)] border border-cl-border cl-material-elevated p-2 shadow-cl-lg">
          <p className="px-2 py-1 text-[11px] font-semibold uppercase tracking-wider text-cl-text-secondary">
            Visible columns
          </p>
          <div className="mt-1 flex flex-col gap-0.5">
            {options.map((opt) => {
              const checked = opt.alwaysVisible || visibleColumns.includes(opt.id);
              return (
                <label
                  key={opt.id}
                  className={`flex items-center gap-2 px-2 py-1.5 rounded-[var(--cl-radius-sm)] text-xs ${
                    opt.alwaysVisible
                      ? 'text-cl-text-secondary opacity-70 cursor-not-allowed'
                      : 'text-cl-text-primary hover:bg-cl-primary-10/60 cursor-pointer'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    disabled={opt.alwaysVisible}
                    onChange={() => onToggle(opt.id)}
                    className="h-3.5 w-3.5 rounded border-cl-border accent-cl-primary"
                  />
                  <span>{opt.label}</span>
                </label>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
