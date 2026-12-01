import type { ReactNode } from 'react';
import { PublicWebsiteTracker } from '@/components/analytics/PublicWebsiteTracker';
import { PublicNavbar } from '@/components/landing/public-navbar';
import { PublicFooter } from '@/components/landing/public-footer';
import { PerfectPumaPattern } from '@/components/ui/perfect-puma-pattern';

export default function MarketingLayout({ children }: { children: ReactNode }) {
  return (
    <div
      style={
        {
          '--cl-bg': '#fbfbfe',
          '--cl-surface': '#ffffff',
          '--cl-surface-elevated': '#ffffff',
          '--cl-text-primary': '#050315',
          '--cl-text-secondary': 'rgba(5, 3, 21, 0.65)',
          '--cl-primary': '#433bff',
          '--cl-primary-hover': '#362ee6',
          '--cl-primary-deep': '#2f27ce',
          '--cl-primary-10': 'rgba(222, 220, 255, 0.55)',
          '--cl-primary-20': 'rgba(222, 220, 255, 0.85)',
          '--cl-border': 'rgba(47, 39, 206, 0.12)',
          '--cl-chrome-bg': 'rgba(251, 251, 254, 0.78)',
          '--cl-glass-border': 'rgba(47, 39, 206, 0.12)',
          '--cl-glass-shadow':
            'inset 0 1px 0 rgba(255, 255, 255, 0.9), 0 10px 30px -10px rgba(47, 39, 206, 0.12)',
          '--cl-atmosphere-tint': 'rgba(222, 220, 255, 0.55)',
          '--cl-grid-line': 'rgba(47, 39, 206, 0.055)',
        } as React.CSSProperties
      }
      className="relative min-h-screen flex flex-col bg-[#fbfbfe] text-[#050315] overflow-x-hidden"
    >
      <PublicWebsiteTracker />
      <PerfectPumaPattern className="pointer-events-none !absolute inset-0 z-0 opacity-75" />
      <PublicNavbar />
      <main className="relative z-10 flex-1">{children}</main>
      <div className="relative z-10">
        <PublicFooter />
      </div>
    </div>
  );
}
