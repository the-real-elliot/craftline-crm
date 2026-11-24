'use client';

import { useEffect, useId, useRef, useState } from 'react';
import Link from 'next/link';
import {
  BarChart3,
  Blocks,
  ChevronRight,
  Database,
  Globe,
  Layout,
  Package,
  Server,
  Users,
  Webhook,
} from 'lucide-react';
import gsap from 'gsap';
import { useGSAP } from '@gsap/react';
import type { ModuleDefinition } from '@/lib/types/module';
import { ROUTES } from '@/lib/constants/routes';

gsap.registerPlugin(useGSAP);

const ICON_MAP: Record<string, typeof Users> = {
  Users,
  Package,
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
  const panelId = useId();
  const containerRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const chevronRef = useRef<SVGSVGElement>(null);
  const isFirstRender = useRef(true);

  const navItems = module.navItems ?? [
    { label: 'Overview', href: module.baseHref ?? ROUTES.MODULES },
  ];
  const hasActiveChild = navItems.some((item) => pathname === item.href);
  const storageKey = `${workspaceId}:${module.id}`;

  const [expanded, setExpanded] = useState<boolean>(() => {
    const stored = readStoredExpanded(storageKey);
    if (stored !== null) return stored;
    return hasActiveChild || module.id === 'crm';
  });

  // Sync if workspace switches
  useEffect(() => {
    const stored = readStoredExpanded(storageKey);
    const next = stored !== null ? stored : hasActiveChild || module.id === 'crm';
    Promise.resolve().then(() => setExpanded(next));
  }, [storageKey, hasActiveChild, module.id]);

  // Auto-expand when navigating directly to a child route
  useEffect(() => {
    if (hasActiveChild) {
      Promise.resolve().then(() => setExpanded(true));
    }
  }, [hasActiveChild]);

  useGSAP(
    () => {
      const panel = panelRef.current;
      const chevron = chevronRef.current;
      if (!panel || !chevron) return;

      // Set initial state without animation on mount
      if (isFirstRender.current) {
        isFirstRender.current = false;
        gsap.set(panel, {
          height: expanded ? 'auto' : 0,
          opacity: expanded ? 1 : 0,
          display: expanded ? 'block' : 'none',
        });
        gsap.set(chevron, { rotation: expanded ? 90 : 0 });
        return;
      }

      const mm = gsap.matchMedia();
      mm.add('(prefers-reduced-motion: no-preference)', () => {
        gsap.to(chevron, {
          rotation: expanded ? 90 : 0,
          duration: 0.18,
          ease: 'power2.out',
        });

        if (expanded) {
          gsap.set(panel, { display: 'block', overflow: 'hidden' });
          gsap.fromTo(
            panel,
            { height: 0, opacity: 0 },
            {
              height: 'auto',
              opacity: 1,
              duration: 0.22,
              ease: 'power2.out',
              onComplete: () => {
                gsap.set(panel, { overflow: 'visible' });
              },
            }
          );
        } else {
          gsap.set(panel, { overflow: 'hidden' });
          gsap.to(panel, {
            height: 0,
            opacity: 0,
            duration: 0.16,
            ease: 'power2.in',
            onComplete: () => {
              gsap.set(panel, { display: 'none' });
            },
          });
        }
      });

      mm.add('(prefers-reduced-motion: reduce)', () => {
        gsap.set(chevron, { rotation: expanded ? 90 : 0 });
        gsap.set(panel, {
          height: expanded ? 'auto' : 0,
          opacity: expanded ? 1 : 0,
          display: expanded ? 'block' : 'none',
        });
      });

      return () => mm.revert();
    },
    { dependencies: [expanded], scope: containerRef }
  );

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
    <div ref={containerRef} className="flex flex-col">
      <button
        type="button"
        onClick={handleToggle}
        aria-expanded={expanded}
        aria-controls={panelId}
        className={`flex items-center justify-between h-8 px-2.5 rounded-[var(--cl-radius-md)] text-sm transition-colors cursor-pointer w-full text-left ${
          isModuleRoute
            ? 'text-cl-primary-deep font-medium bg-cl-primary-10/60'
            : 'text-cl-text-secondary hover:bg-cl-primary-10/50 hover:text-cl-text-primary'
        }`}
      >
        <span className="flex items-center gap-2 min-w-0">
          <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span className="truncate">{module.name}</span>
        </span>
        <ChevronRight
          ref={chevronRef}
          className="h-3.5 w-3.5 shrink-0 text-cl-text-secondary"
          aria-hidden="true"
        />
      </button>

      <div ref={panelRef} id={panelId} className="pl-5 flex flex-col gap-0.5 mt-0.5">
        {navItems.map((item) => {
          const active = pathname === item.href;
          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={onNavigate}
              className={`h-7 px-2.5 flex items-center rounded-[var(--cl-radius-sm)] text-xs transition-colors ${
                active
                  ? 'text-cl-primary-deep font-medium bg-cl-primary-10'
                  : 'text-cl-text-secondary hover:text-cl-text-primary hover:bg-cl-primary-10/40'
              }`}
            >
              {item.label}
            </Link>
          );
        })}
      </div>
    </div>
  );
}
