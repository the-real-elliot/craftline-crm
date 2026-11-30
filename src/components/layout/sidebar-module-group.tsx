'use client';

import { useEffect, useId, useState } from 'react';
import Link from 'next/link';
import {
  BarChart3,
  Blocks,
  ChevronRight,
  Database,
  Globe,
  Layout,
  Package,
  ReceiptText,
  Server,
  Users,
  Webhook,
} from 'lucide-react';
import type { ModuleDefinition } from '@/lib/types/module';
import { ROUTES } from '@/lib/constants/routes';

const ICON_MAP: Record<string, typeof Users> = {
  Users,
  Package,
  ReceiptText,
  Globe,
  Layout,
  BarChart3,
  Server,
  Database,
  Webhook,
};

const STORAGE_KEY = 'craftline-sidebar-modules-v1';

function readStoredExpanded(key: string): boolean | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Record<string, boolean>;
    return typeof parsed[key] === 'boolean' ? parsed[key] : null;
  } catch {
    return null;
  }
}

function writeStoredExpanded(key: string, value: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    const parsed = raw ? (JSON.parse(raw) as Record<string, boolean>) : {};
    parsed[key] = value;
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(parsed));
  } catch {
    // Ignore storage quota errors
  }
}

interface SidebarModuleGroupProps {
  module: ModuleDefinition;
  workspaceId: string;
  pathname: string;
  onNavigate?: () => void;
}

export function SidebarModuleGroup({
  module,
  workspaceId,
  pathname,
  onNavigate,
}: SidebarModuleGroupProps) {
  const Icon = ICON_MAP[module.icon] ?? Blocks;
  const isModuleRoute = module.baseHref ? pathname.startsWith(module.baseHref) : false;
  const showDropdown =
    module.id !== 'crm' &&
    Boolean(module.navItems && module.navItems.length > 1);

  if (!showDropdown) {
    return (
      <Link
        href={module.baseHref ?? ROUTES.MODULES}
        target={module.id === 'crm' ? '_blank' : undefined}
        rel={module.id === 'crm' ? 'noopener noreferrer' : undefined}
        onClick={onNavigate}
        aria-current={isModuleRoute ? 'page' : undefined}
        className={`cl-nav-link flex items-center gap-2.5 h-8 px-2.5 rounded-[var(--cl-radius-md)] text-sm transition-colors w-full ${
          isModuleRoute
            ? 'cl-nav-link-active bg-cl-primary-10 text-cl-primary-deep font-medium'
            : 'text-cl-text-secondary hover:bg-cl-primary-10/60 hover:text-cl-text-primary'
        }`}
      >
        <Icon className="h-4 w-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
        <span className="truncate">{module.name}</span>
      </Link>
    );
  }

  return (
    <ExpandableModuleGroup
      module={module}
      workspaceId={workspaceId}
      pathname={pathname}
      onNavigate={onNavigate}
    />
  );
}

function ExpandableModuleGroup({
  module,
  workspaceId,
  pathname,
  onNavigate,
}: SidebarModuleGroupProps) {
  const panelId = useId();

  const navItems = module.navItems ?? [
    { label: 'Overview', href: module.baseHref ?? ROUTES.MODULES },
  ];
  const hasActiveChild = navItems.some((item) => pathname === item.href);
  const storageKey = `${workspaceId}:${module.id}`;

  const [expanded, setExpanded] = useState<boolean>(() => {
    const stored = readStoredExpanded(storageKey);
    if (stored !== null) return stored;
    return hasActiveChild;
  });

  useEffect(() => {
    const stored = readStoredExpanded(storageKey);
    const next = stored !== null ? stored : hasActiveChild;
    Promise.resolve().then(() => setExpanded(next));
  }, [storageKey, hasActiveChild]);

  useEffect(() => {
    if (hasActiveChild) {
      Promise.resolve().then(() => setExpanded(true));
    }
  }, [hasActiveChild]);

  function handleToggle() {
    setExpanded((prev) => {
      const next = !prev;
      writeStoredExpanded(storageKey, next);
      return next;
    });
  }

  const Icon = ICON_MAP[module.icon] ?? Blocks;
  const isModuleRoute = module.baseHref ? pathname.startsWith(module.baseHref) : false;

  return (
    <div className="flex flex-col">
      <button
        type="button"
        onClick={handleToggle}
        aria-expanded={expanded}
        aria-controls={panelId}
        className={`cl-nav-link flex items-center justify-between h-8 px-2.5 rounded-[var(--cl-radius-md)] text-sm transition-colors cursor-pointer w-full text-left ${
          isModuleRoute
            ? 'cl-nav-link-active text-cl-primary-deep font-medium bg-cl-primary-10/60'
            : 'text-cl-text-secondary hover:bg-cl-primary-10/50 hover:text-cl-text-primary'
        }`}
      >
        <span className="flex items-center gap-2 min-w-0">
          <Icon className="h-4 w-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
          <span className="truncate">{module.name}</span>
        </span>
        <ChevronRight
          className={`h-3.5 w-3.5 shrink-0 text-cl-text-secondary transition-transform duration-150 ease-out ${
            expanded ? 'rotate-90' : ''
          }`}
          aria-hidden="true"
        />
      </button>

      <div id={panelId} data-open={expanded} className="cl-collapse-grid">
        <div className="cl-collapse-inner pl-6 flex flex-col gap-0.5 pt-0.5">
          {navItems.map((item) => {
            const active = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                tabIndex={expanded ? 0 : -1}
                onClick={onNavigate}
                className={`cl-nav-link h-7 px-2.5 flex items-center rounded-[var(--cl-radius-sm)] text-xs transition-colors ${
                  active
                    ? 'cl-nav-link-active text-cl-primary-deep font-medium bg-cl-primary-10'
                    : 'text-cl-text-secondary hover:text-cl-text-primary hover:bg-cl-primary-10/40'
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </div>
      </div>
    </div>
  );
}
