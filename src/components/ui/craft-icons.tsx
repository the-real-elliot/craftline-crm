import type { SVGProps } from 'react';

type IconProps = SVGProps<SVGSVGElement>;

/** Architectural headquarters mark for Organization cards. */
export function OrgMarkIcon({ className = 'h-[18px] w-[18px]', ...props }: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
      {...props}
    >
      <path d="M4 20h16" />
      <path d="M6 20V6.5A1.5 1.5 0 0 1 7.5 5h6A1.5 1.5 0 0 1 15 6.5V20" />
      <path d="M15 10h2.5A1.5 1.5 0 0 1 19 11.5V20" />
      <path d="M9.5 9h2" />
      <path d="M9.5 12.5h2" />
      <path d="M9.5 20v-3.5a1 1 0 0 1 1-1h0a1 1 0 0 1 1 1V20" />
    </svg>
  );
}

/** Stacked workspace planes mark for Active Workspace cards. */
export function WorkspaceMarkIcon({ className = 'h-[18px] w-[18px]', ...props }: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
      {...props}
    >
      <rect x="4" y="4.5" width="16" height="6" rx="1.5" />
      <path d="M7.5 7.5h3" />
      <path d="M4 14.5h16" />
      <path d="M6 18.5h12" />
    </svg>
  );
}

/** Modular grid mark with one docking tile for Active Modules cards. */
export function ModulesMarkIcon({ className = 'h-[18px] w-[18px]', ...props }: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
      {...props}
    >
      <rect x="4" y="4" width="6.5" height="6.5" rx="1.5" />
      <rect x="4" y="13.5" width="6.5" height="6.5" rx="1.5" />
      <rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.5" />
      <rect x="14.5" y="3.5" width="6" height="6" rx="1.5" />
    </svg>
  );
}

/** Three-stage pipeline board mark for Sales Pipeline empty state. */
export function PipelineMarkIcon({ className = 'h-5 w-5', ...props }: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
      {...props}
    >
      <rect x="3.5" y="4.5" width="4.5" height="15" rx="1.25" />
      <rect x="9.75" y="4.5" width="4.5" height="10.5" rx="1.25" />
      <rect x="16" y="4.5" width="4.5" height="7" rx="1.25" />
    </svg>
  );
}
