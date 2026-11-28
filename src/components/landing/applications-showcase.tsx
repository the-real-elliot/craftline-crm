'use client';

import { useState, type ReactNode } from 'react';
import Link from 'next/link';
import { MODULE_REGISTRY } from '@/lib/constants/modules';
import { ROUTES } from '@/lib/constants/routes';
import { ImagineWithoutToggle } from '@/components/landing/imagine-without-toggle';
import './applications-showcase.css';

type TileVariant = 'blue' | 'light';

interface AppTileConfig {
  variant: TileVariant;
  icon: ReactNode;
  competitors: string[];
}

const APP_TILE_CONFIG: Record<string, AppTileConfig> = {
  crm: {
    variant: 'blue',
    competitors: ['Salesforce', 'HubSpot'],
    icon: (
      <svg viewBox="0 0 48 48" className="h-11 w-11" fill="none" aria-hidden="true">
        <circle cx="20" cy="17" r="6" fill="white" />
        <path
          d="M9.5 34.5C9.5 28.977 14.201 24.5 20 24.5C25.799 24.5 30.5 28.977 30.5 34.5V36H9.5V34.5Z"
          fill="white"
        />
        <circle cx="32.5" cy="18.5" r="4.5" fill="white" fillOpacity="0.92" />
        <path
          d="M31.5 25.3C35.85 25.85 39 29.4 39 33.8V36H32.5V34.2C32.5 30.8 31.1 27.7 28.9 25.6C29.75 25.35 30.62 25.25 31.5 25.3Z"
          fill="white"
          fillOpacity="0.92"
        />
      </svg>
    ),
  },
  erp: {
    variant: 'light',
    competitors: ['QuickBooks', 'Xero'],
    icon: (
      <svg viewBox="0 0 48 48" className="h-11 w-11" fill="none" aria-hidden="true">
        <path
          d="M20.8 37.5H14.5C12.291 37.5 10.5 35.709 10.5 33.5V13.5C10.5 11.291 12.291 9.5 14.5 9.5H27.5C29.709 9.5 31.5 11.291 31.5 13.5V19.6"
          stroke="#2563EB"
          strokeWidth="2.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M15.8 15.8H22.2M15.8 21.3H25.5M15.8 26.8H20.5"
          stroke="#2563EB"
          strokeWidth="2.6"
          strokeLinecap="round"
        />
        <ellipse cx="31" cy="26" rx="6.5" ry="2.2" fill="#2563EB" />
        <path
          d="M24.5 27.3C24.5 28.5 27.4 29.5 31 29.5C34.6 29.5 37.5 28.5 37.5 27.3V29.2C37.5 30.4 34.6 31.4 31 31.4C27.4 31.4 24.5 30.4 24.5 29.2Z"
          fill="#1D4ED8"
        />
        <path
          d="M24.5 30.5C24.5 31.7 27.4 32.7 31 32.7C34.6 32.7 37.5 31.7 37.5 30.5V32.4C37.5 33.6 34.6 34.6 31 34.6C27.4 34.6 24.5 33.6 24.5 32.4Z"
          fill="#1D4ED8"
        />
        <path
          d="M24.5 33.7C24.5 34.9 27.4 35.9 31 35.9C34.6 35.9 37.5 34.9 37.5 33.7V35.6C37.5 36.8 34.6 37.8 31 37.8C27.4 37.8 24.5 36.8 24.5 35.6Z"
          fill="#1D4ED8"
        />
      </svg>
    ),
  },
  portals: {
    variant: 'blue',
    competitors: ['Microsoft Power Apps'],
    icon: (
      <svg viewBox="0 0 48 48" className="h-11 w-11" fill="none" aria-hidden="true">
        <circle cx="24" cy="24" r="13.5" stroke="white" strokeWidth="2.75" />
        <ellipse cx="24" cy="24" rx="6.5" ry="13.5" stroke="white" strokeWidth="2.5" />
        <path d="M11 24H37" stroke="white" strokeWidth="2.5" />
        <path d="M13.5 16.5H34.5" stroke="white" strokeWidth="2.25" strokeLinecap="round" />
        <path d="M13.5 31.5H34.5" stroke="white" strokeWidth="2.25" strokeLinecap="round" />
      </svg>
    ),
  },
  'website-studio': {
    variant: 'light',
    competitors: ['Webflow', 'Wix'],
    icon: (
      <svg viewBox="0 0 48 48" className="h-11 w-11" fill="none" aria-hidden="true">
        <rect x="8" y="11" width="32" height="26" rx="4" fill="white" stroke="#BFDBFE" strokeWidth="1.5" />
        <path d="M8 15C8 12.791 9.791 11 12 11H36C38.209 11 40 12.791 40 15V18H8V15Z" fill="#1D4ED8" />
        <circle cx="12.5" cy="14.5" r="1.2" fill="white" />
        <circle cx="16.5" cy="14.5" r="1.2" fill="white" />
        <circle cx="20.5" cy="14.5" r="1.2" fill="white" />
        <path d="M12.5 33L20.5 24L27.5 33H12.5Z" fill="#60A5FA" />
        <path d="M22.5 33L28.5 26L35.5 33H22.5Z" fill="#2563EB" />
      </svg>
    ),
  },
  'web-analytics': {
    variant: 'light',
    competitors: ['Google Analytics', 'Mixpanel'],
    icon: (
      <svg viewBox="0 0 48 48" className="h-11 w-11" fill="none" aria-hidden="true">
        <rect x="11" y="27" width="6" height="10" rx="2" fill="#3B82F6" />
        <rect x="21" y="22" width="6" height="15" rx="2" fill="#2563EB" />
        <rect x="31" y="18" width="6" height="19" rx="2" fill="#1D4ED8" />
        <path
          d="M13 21L21 15L27 17.5L35 11"
          stroke="#2563EB"
          strokeWidth="2.75"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="13" cy="21" r="2.2" fill="#2563EB" />
        <circle cx="21" cy="15" r="2.2" fill="#2563EB" />
        <circle cx="27" cy="17.5" r="2.2" fill="#2563EB" />
        <circle cx="35" cy="11" r="2.2" fill="#1D4ED8" />
      </svg>
    ),
  },
  hosting: {
    variant: 'blue',
    competitors: ['AWS', 'DigitalOcean'],
    icon: (
      <svg viewBox="0 0 48 48" className="h-11 w-11" fill="none" aria-hidden="true">
        <rect x="10" y="13" width="28" height="9.5" rx="3" fill="white" />
        <circle cx="15" cy="17.75" r="1.6" fill="#1D4ED8" />
        <circle cx="19.5" cy="17.75" r="1.6" fill="#1D4ED8" />
        <rect x="27" y="16.5" width="7" height="2.5" rx="1.25" fill="#1D4ED8" />
        <rect x="10" y="25.5" width="28" height="9.5" rx="3" fill="white" />
        <circle cx="15" cy="30.25" r="1.6" fill="#1D4ED8" />
        <circle cx="19.5" cy="30.25" r="1.6" fill="#1D4ED8" />
        <rect x="27" y="29" width="7" height="2.5" rx="1.25" fill="#1D4ED8" />
      </svg>
    ),
  },
  backend: {
    variant: 'light',
    competitors: ['Supabase', 'Firebase'],
    icon: (
      <svg viewBox="0 0 48 48" className="h-11 w-11" fill="none" aria-hidden="true">
        <ellipse cx="21.5" cy="14" rx="10.5" ry="4" fill="#1D4ED8" />
        <path
          d="M11 14V21.5C11 23.709 15.701 25.5 21.5 25.5C27.299 25.5 32 23.709 32 21.5V14C32 16.209 27.299 18 21.5 18C15.701 18 11 16.209 11 14Z"
          fill="#2563EB"
        />
        <path
          d="M11 21.5V29.5C11 31.709 15.701 33.5 21.5 33.5C23.4 33.5 25.2 33.3 26.8 32.95V25C25.2 25.32 23.4 25.5 21.5 25.5C15.701 25.5 11 23.709 11 21.5Z"
          fill="#3B82F6"
        />
        <g transform="translate(24, 24)">
          <circle cx="8" cy="8" r="7.5" fill="white" />
          <path
            d="M8 2.2L9.2 3.8L11.1 3.5L11.4 5.4L13.2 6.2L12.3 8L13.2 9.8L11.4 10.6L11.1 12.5L9.2 12.2L8 13.8L6.8 12.2L4.9 12.5L4.6 10.6L2.8 9.8L3.7 8L2.8 6.2L4.6 5.4L4.9 3.5L6.8 3.8L8 2.2Z"
            fill="#1D4ED8"
          />
          <circle cx="8" cy="8" r="2.4" fill="white" />
        </g>
      </svg>
    ),
  },
  'api-management': {
    variant: 'blue',
    competitors: ['Postman', 'Apigee'],
    icon: (
      <svg viewBox="0 0 48 48" className="h-11 w-11" fill="none" aria-hidden="true">
        <path
          d="M18 17L11 24L18 31"
          stroke="white"
          strokeWidth="3.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M30 17L37 24L30 31"
          stroke="white"
          strokeWidth="3.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M26.5 14L21.5 34"
          stroke="white"
          strokeWidth="3.2"
          strokeLinecap="round"
        />
      </svg>
    ),
  },
};

/**
 * Clean, Odoo-style applications showcase with 3D layered icon tiles and
 * an interactive "Imagine without Craftline" annotated ecosystem mode.
 */
export function ApplicationsShowcase() {
  const [withoutCraftline, setWithoutCraftline] = useState(false);

  return (
    <div className="w-full">
      <div
        className={`relative w-full max-w-[1120px] mx-auto ${
          withoutCraftline ? 'cl-annotations-active' : ''
        }`}
      >
        {/* Desktop-only hand-drawn SVG arrows & brackets overlay */}
        <div
          aria-hidden="true"
          className="hidden lg:block pointer-events-none absolute inset-0 z-20"
        >
          <svg
            viewBox="0 0 1120 490"
            className="h-full w-full overflow-visible"
            fill="none"
          >
            {/* CRM arrow (from left) */}
            <path
              d="M 164 114 C 186 108, 202 115, 222 126"
              stroke="#433bff"
              strokeWidth="2.2"
              strokeLinecap="round"
              className="cl-draw-path"
              style={{ '--path-len': 90, '--draw-delay': '60ms' } as React.CSSProperties}
            />
            <path
              d="M 213 118 L 224 127 L 211 130"
              stroke="#433bff"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="cl-draw-path"
              style={{ '--path-len': 35, '--draw-delay': '180ms' } as React.CSSProperties}
            />

            {/* ERP arrow (from top-left) */}
            <path
              d="M 412 38 C 434 44, 448 56, 458 75"
              stroke="#433bff"
              strokeWidth="2.2"
              strokeLinecap="round"
              className="cl-draw-path"
              style={{ '--path-len': 80, '--draw-delay': '100ms' } as React.CSSProperties}
            />
            <path
              d="M 449 69 L 459 77 L 461 64"
              stroke="#433bff"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="cl-draw-path"
              style={{ '--path-len': 35, '--draw-delay': '220ms' } as React.CSSProperties}
            />

            {/* Business Portals arrow (from top-right) */}
            <path
              d="M 678 38 C 668 50, 662 60, 658 75"
              stroke="#433bff"
              strokeWidth="2.2"
              strokeLinecap="round"
              className="cl-draw-path"
              style={{ '--path-len': 70, '--draw-delay': '140ms' } as React.CSSProperties}
            />
            <path
              d="M 652 65 L 657 77 L 665 67"
              stroke="#433bff"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="cl-draw-path"
              style={{ '--path-len': 35, '--draw-delay': '260ms' } as React.CSSProperties}
            />

            {/* Website Studio arrow (from right) */}
            <path
              d="M 956 116 C 934 110, 918 117, 900 126"
              stroke="#433bff"
              strokeWidth="2.2"
              strokeLinecap="round"
              className="cl-draw-path"
              style={{ '--path-len': 90, '--draw-delay': '180ms' } as React.CSSProperties}
            />
            <path
              d="M 909 118 L 898 127 L 911 130"
              stroke="#433bff"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="cl-draw-path"
              style={{ '--path-len': 35, '--draw-delay': '300ms' } as React.CSSProperties}
            />

            {/* Web Analytics arrow (from left-bottom) */}
            <path
              d="M 168 302 C 188 296, 204 300, 222 308"
              stroke="#433bff"
              strokeWidth="2.2"
              strokeLinecap="round"
              className="cl-draw-path"
              style={{ '--path-len': 80, '--draw-delay': '140ms' } as React.CSSProperties}
            />
            <path
              d="M 213 300 L 224 309 L 211 312"
              stroke="#433bff"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="cl-draw-path"
              style={{ '--path-len': 35, '--draw-delay': '260ms' } as React.CSSProperties}
            />

            {/* Hosting arrow (from bottom-left) */}
            <path
              d="M 418 446 C 436 434, 448 424, 458 408"
              stroke="#433bff"
              strokeWidth="2.2"
              strokeLinecap="round"
              className="cl-draw-path"
              style={{ '--path-len': 80, '--draw-delay': '180ms' } as React.CSSProperties}
            />
            <path
              d="M 448 413 L 459 406 L 460 419"
              stroke="#433bff"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="cl-draw-path"
              style={{ '--path-len': 35, '--draw-delay': '300ms' } as React.CSSProperties}
            />

            {/* Backend Management arrow (from bottom-right) */}
            <path
              d="M 684 446 C 670 434, 662 424, 658 408"
              stroke="#433bff"
              strokeWidth="2.2"
              strokeLinecap="round"
              className="cl-draw-path"
              style={{ '--path-len': 80, '--draw-delay': '220ms' } as React.CSSProperties}
            />
            <path
              d="M 652 418 L 657 406 L 664 417"
              stroke="#433bff"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="cl-draw-path"
              style={{ '--path-len': 35, '--draw-delay': '340ms' } as React.CSSProperties}
            />

            {/* API Management arrow (from right-bottom) */}
            <path
              d="M 954 304 C 934 298, 916 302, 900 308"
              stroke="#433bff"
              strokeWidth="2.2"
              strokeLinecap="round"
              className="cl-draw-path"
              style={{ '--path-len': 80, '--draw-delay': '240ms' } as React.CSSProperties}
            />
            <path
              d="M 909 300 L 898 309 L 911 312"
              stroke="#433bff"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="cl-draw-path"
              style={{ '--path-len': 35, '--draw-delay': '360ms' } as React.CSSProperties}
            />

            {/* Hand-drawn bracket grouping CRM + ERP */}
            <path
              d="M 248 68 C 250 56, 356 60, 368 49 C 380 60, 486 56, 488 68"
              stroke="#433bff"
              strokeOpacity="0.6"
              strokeWidth="1.8"
              strokeLinecap="round"
              className="cl-draw-path"
              style={{ '--path-len': 260, '--draw-delay': '220ms' } as React.CSSProperties}
            />

            {/* Hand-drawn bracket grouping Hosting + Backend Management */}
            <path
              d="M 436 416 C 438 428, 548 424, 560 435 C 572 424, 682 428, 684 416"
              stroke="#433bff"
              strokeOpacity="0.6"
              strokeWidth="1.8"
              strokeLinecap="round"
              className="cl-draw-path"
              style={{ '--path-len': 270, '--draw-delay': '280ms' } as React.CSSProperties}
            />
          </svg>

          {/* Desktop handwritten competitor labels */}
          <div
            className="cl-annotation-label cl-handwritten absolute left-2 top-[88px] w-[154px] text-right leading-[1.15] text-[22px] font-semibold -rotate-2"
            style={{ '--label-delay': '100ms' } as React.CSSProperties}
          >
            Salesforce,
            <br />
            HubSpot
          </div>

          <div
            className="cl-annotation-label cl-handwritten absolute left-[295px] top-[6px] text-[22px] font-semibold -rotate-1"
            style={{ '--label-delay': '140ms' } as React.CSSProperties}
          >
            QuickBooks, Xero
          </div>

          <div
            className="cl-annotation-label cl-handwritten absolute left-[625px] top-[6px] text-[22px] font-semibold rotate-1"
            style={{ '--label-delay': '180ms' } as React.CSSProperties}
          >
            Microsoft Power Apps
          </div>

          <div
            className="cl-annotation-label cl-handwritten absolute right-3 top-[94px] w-[154px] text-left leading-[1.15] text-[22px] font-semibold rotate-2"
            style={{ '--label-delay': '220ms' } as React.CSSProperties}
          >
            Webflow, Wix
          </div>

          <div
            className="cl-annotation-label cl-handwritten absolute left-1 top-[272px] w-[160px] text-right leading-[1.15] text-[21px] font-semibold -rotate-1"
            style={{ '--label-delay': '180ms' } as React.CSSProperties}
          >
            Google Analytics,
            <br />
            Mixpanel
          </div>

          <div
            className="cl-annotation-label cl-handwritten absolute left-[292px] bottom-[8px] text-[22px] font-semibold rotate-1"
            style={{ '--label-delay': '220ms' } as React.CSSProperties}
          >
            AWS, DigitalOcean
          </div>

          <div
            className="cl-annotation-label cl-handwritten absolute left-[634px] bottom-[8px] text-[22px] font-semibold -rotate-1"
            style={{ '--label-delay': '260ms' } as React.CSSProperties}
          >
            Supabase, Firebase
          </div>

          <div
            className="cl-annotation-label cl-handwritten absolute right-2 top-[278px] w-[156px] text-left leading-[1.15] text-[22px] font-semibold rotate-2"
            style={{ '--label-delay': '280ms' } as React.CSSProperties}
          >
            Postman,
            <br />
            Apigee
          </div>
        </div>

        {/* Core 4x2 Craftline Application Grid (unchanged icons & names) */}
        <div className="relative z-10 mx-auto max-w-[720px] lg:py-20 px-2 sm:px-4">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-x-6 gap-y-10 sm:gap-x-10 sm:gap-y-12 justify-items-center">
            {MODULE_REGISTRY.map((mod, idx) => {
              const config = APP_TILE_CONFIG[mod.id] ?? APP_TILE_CONFIG.crm;
              const isBlue = config.variant === 'blue';
              const href = mod.status === 'available' ? ROUTES.REGISTER : '#modules';

              return (
                <div key={mod.id} className="flex flex-col items-center text-center">
                  <Link
                    href={href}
                    aria-label={`${mod.name} — ${mod.status === 'available' ? 'Available' : 'Coming soon'}`}
                    className="group cl-app-3d-wrap flex flex-col items-center text-center focus:outline-none"
                  >
                    <div
                      style={{ animationDelay: `${idx * -0.55}s` }}
                      className={`cl-app-3d-tile relative h-[88px] w-[88px] sm:h-[96px] sm:w-[96px] rounded-[22px] flex items-center justify-center transition-shadow duration-200 ease-out group-focus-visible:ring-2 group-focus-visible:ring-[#433bff] group-focus-visible:ring-offset-2 ${
                        isBlue
                          ? 'bg-gradient-to-br from-[#0d47e8] via-[#1d63ff] to-[#388bff] shadow-[0_14px_28px_-10px_rgba(29,99,255,0.45),inset_0_1px_1px_rgba(255,255,255,0.35)] group-hover:shadow-[0_18px_34px_-10px_rgba(29,99,255,0.55)]'
                          : 'bg-gradient-to-br from-white via-[#f7faff] to-[#e9f2ff] border border-[#2563eb]/10 shadow-[0_12px_26px_-10px_rgba(15,23,42,0.14),inset_0_1px_1px_rgba(255,255,255,0.9)] group-hover:shadow-[0_16px_32px_-10px_rgba(29,99,255,0.2)]'
                      }`}
                    >
                      <div className="pointer-events-none absolute inset-0 overflow-hidden rounded-[22px]" aria-hidden="true">
                        <span
                          className={`absolute -bottom-5 -right-5 h-16 w-16 rounded-full blur-[1px] ${
                            isBlue ? 'bg-white/15' : 'bg-[#60a5fa]/20'
                          }`}
                        />
                        <span
                          className={`absolute -bottom-2 right-2 h-10 w-14 rotate-[-18deg] rounded-full ${
                            isBlue ? 'bg-white/10' : 'bg-[#3b82f6]/10'
                          }`}
                        />
                      </div>

                      <div className="cl-app-3d-icon-back absolute inset-0 flex items-center justify-center" aria-hidden="true">
                        {config.icon}
                      </div>
                      <div className="cl-app-3d-icon-mid absolute inset-0 flex items-center justify-center" aria-hidden="true">
                        {config.icon}
                      </div>
                      <div className="cl-app-3d-icon-front relative z-10 flex items-center justify-center">
                        {config.icon}
                      </div>
                    </div>

                    <span
                      className={`mt-4 text-sm sm:text-[15px] font-semibold tracking-[-0.01em] text-[#050315] group-hover:text-[#1d63ff] transition-colors ${
                        mod.id === 'erp' ? 'max-w-[132px] leading-[1.25]' : 'whitespace-nowrap'
                      }`}
                    >
                      {mod.name}
                    </span>
                  </Link>

                  {/* Responsive Tablet/Mobile inline handwritten annotation */}
                  <div
                    aria-hidden={!withoutCraftline}
                    className={`lg:hidden grid transition-[grid-template-rows,opacity] duration-300 ease-out ${
                      withoutCraftline
                        ? 'grid-rows-[1fr] opacity-100 mt-1.5'
                        : 'grid-rows-[0fr] opacity-0'
                    }`}
                  >
                    <div className="overflow-hidden flex flex-col items-center">
                      <svg
                        viewBox="0 0 24 20"
                        className="h-4 w-5 text-[#433bff]"
                        fill="none"
                        aria-hidden="true"
                      >
                        <path
                          d="M12 18 C10 12, 11 8, 12 3 M8 7 L12 2 L16 7"
                          stroke="currentColor"
                          strokeWidth="1.8"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          className="cl-draw-path"
                          style={{ '--path-len': 40, '--draw-delay': `${idx * 45}ms` } as React.CSSProperties}
                        />
                      </svg>
                      <span className="cl-handwritten text-[17px] font-semibold leading-tight px-1">
                        {config.competitors.join(', ')}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Imagine without Craftline Toggle */}
      <ImagineWithoutToggle
        checked={withoutCraftline}
        onToggle={() => setWithoutCraftline((v) => !v)}
        className="mt-8 lg:mt-4"
      />
    </div>
  );
}
