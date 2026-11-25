'use client';

import { useRef, useState } from 'react';
import { Check, Minus, Shield } from 'lucide-react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { useGSAP } from '@gsap/react';
import { ROLE_DEFINITIONS } from '@/lib/constants/roles';
import { hasPermission, type Permission } from '@/lib/types/permissions';
import type { Role } from '@/lib/types/member';

gsap.registerPlugin(useGSAP, ScrollTrigger);

const CAPABILITY_ROWS: {
  permission: Permission;
  label: string;
  scope: string;
}[] = [
  { permission: 'org:delete', label: 'Delete organization or transfer ownership', scope: 'Organization' },
  { permission: 'workspace:create', label: 'Create and update workspaces', scope: 'Workspace' },
  { permission: 'members:change_role', label: 'Invite members and assign workspace roles', scope: 'Team' },
  { permission: 'modules:activate', label: 'Activate or deactivate business modules', scope: 'Modules' },
  { permission: 'records:create', label: 'Create and update CRM contacts, leads, and deals', scope: 'CRM Write' },
  { permission: 'records:delete', label: 'Delete CRM records across workspace', scope: 'CRM Admin' },
  { permission: 'records:read', label: 'Inspect pipeline stages, tasks, and analytics', scope: 'Read' },
];

export function PermissionsShowcase() {
  const sectionRef = useRef<HTMLElement>(null);
  const matrixRef = useRef<HTMLDivElement>(null);
  const [selectedRole, setSelectedRole] = useState<Role>('owner');

  const activeDef =
    ROLE_DEFINITIONS.find((r) => r.id === selectedRole) ?? ROLE_DEFINITIONS[0];

  const allowedCount = CAPABILITY_ROWS.filter((row) =>
    hasPermission(selectedRole, row.permission)
  ).length;

  useGSAP(
    () => {
      if (!sectionRef.current) return;
      const mm = gsap.matchMedia();
      mm.add('(prefers-reduced-motion: no-preference)', () => {
        gsap.from('[data-perm-reveal]', {
          opacity: 0,
          y: 14,
          duration: 0.45,
          stagger: 0.08,
          ease: 'power3.out',
          clearProps: 'opacity,transform',
          scrollTrigger: {
            trigger: sectionRef.current,
            start: 'top 82%',
            once: true,
          },
        });
      });
      return () => mm.revert();
    },
    { scope: sectionRef }
  );

  useGSAP(
    () => {
      if (!matrixRef.current) return;
      const mm = gsap.matchMedia();
      mm.add('(prefers-reduced-motion: no-preference)', () => {
        gsap.from('[data-perm-row]', {
          opacity: 0.35,
          x: -4,
          duration: 0.18,
          stagger: 0.025,
          ease: 'power2.out',
          clearProps: 'opacity,transform',
        });
      });
      return () => mm.revert();
    },
    { dependencies: [selectedRole], scope: matrixRef }
  );

  return (
    <section
      id="permissions"
      ref={sectionRef}
      aria-labelledby="permissions-heading"
      className="scroll-mt-24 border-b border-cl-border bg-cl-surface/55"
    >
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-20 lg:py-24">
        <div
          className="flex flex-col xl:flex-row xl:items-end justify-between gap-6 pb-8 border-b border-cl-border"
          data-perm-reveal
        >
          <div className="max-w-xl">
            <p className="font-mono text-xs text-cl-primary-deep mb-2.5">Five-Role RBAC Matrix</p>
            <h2
              id="permissions-heading"
              className="text-2xl sm:text-3xl font-semibold tracking-[-0.025em] text-cl-text-primary leading-[1.15]"
            >
              Deterministic permissions from Owner to Viewer
            </h2>
            <p className="mt-3 text-sm sm:text-base text-cl-text-secondary leading-relaxed">
              Select a workspace role below to inspect the exact actions permitted by Craftline’s
              permission matrix before team invitations go out.
            </p>
          </div>

          {/* Role Switcher */}
          <div
            role="tablist"
            aria-label="Inspect Craftline roles"
            className="inline-flex items-center gap-1 p-1 rounded-[var(--cl-radius-lg)] border border-cl-border bg-cl-bg/80 overflow-x-auto max-w-full shrink-0"
          >
            {ROLE_DEFINITIONS.map((roleDef) => {
              const active = roleDef.id === selectedRole;
              return (
                <button
                  key={roleDef.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setSelectedRole(roleDef.id)}
                  className={`h-8 px-3 rounded-[var(--cl-radius-md)] text-xs sm:text-sm font-medium whitespace-nowrap shrink-0 transition-[background-color,color,box-shadow] duration-150 cursor-pointer ${
                    active
                      ? 'bg-cl-surface text-cl-text-primary shadow-cl-sm border border-cl-border/80'
                      : 'text-cl-text-secondary hover:text-cl-text-primary'
                  }`}
                >
                  {roleDef.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Role Summary + Live Capability Table */}
        <div
          ref={matrixRef}
          className="mt-8 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start"
          data-perm-reveal
        >
          <div className="lg:col-span-4 rounded-[var(--cl-radius-xl)] border border-cl-border bg-cl-surface p-5 shadow-cl-sm">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-2 text-sm font-semibold text-cl-text-primary">
                <Shield className="h-4 w-4 text-cl-primary-deep" aria-hidden="true" />
                {activeDef.label}
              </span>
              <span className="font-mono text-xs text-cl-primary-deep tabular-nums">
                {allowedCount} / {CAPABILITY_ROWS.length} scopes
              </span>
            </div>
            <p className="mt-3 text-sm text-cl-text-secondary leading-relaxed">
              {activeDef.description}
            </p>
            <div className="mt-5 pt-4 border-t border-cl-border flex items-center justify-between text-xs text-cl-text-secondary">
              <span>Role identifier</span>
              <code className="font-mono text-cl-text-primary">{activeDef.id}</code>
            </div>
          </div>

          <div className="lg:col-span-8 rounded-[var(--cl-radius-xl)] border border-cl-border bg-cl-surface shadow-cl-sm overflow-hidden">
            <div className="px-4 sm:px-5 py-3 border-b border-cl-border bg-cl-bg/60 flex items-center justify-between text-xs font-medium text-cl-text-secondary">
              <span>Capability</span>
              <span>Access for {activeDef.label}</span>
            </div>
            <ul className="divide-y divide-cl-border">
              {CAPABILITY_ROWS.map((row) => {
                const permitted = hasPermission(selectedRole, row.permission);
                return (
                  <li
                    key={row.permission}
                    data-perm-row
                    className="px-4 sm:px-5 py-3.5 flex items-center justify-between gap-4"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-cl-text-primary">{row.label}</p>
                      <p className="text-xs font-mono text-cl-text-secondary mt-0.5">
                        {row.scope} · {row.permission}
                      </p>
                    </div>
                    {permitted ? (
                      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-cl-success shrink-0">
                        <Check className="h-3.5 w-3.5" aria-hidden="true" />
                        Allowed
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 text-xs text-cl-text-secondary shrink-0">
                        <Minus className="h-3.5 w-3.5" aria-hidden="true" />
                        Restricted
                      </span>
                    )}
                  </li>
                );
              })}
            </ul>
          </div>
        </div>
      </div>
    </section>
  );
}
