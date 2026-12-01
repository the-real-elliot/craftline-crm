import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import { Caveat, Inter, JetBrains_Mono } from 'next/font/google';
import { ThemeProvider } from '@/lib/contexts/theme-context';
import { AuthProvider } from '@/lib/contexts/auth-context';
import { WorkspaceProvider } from '@/lib/contexts/workspace-context';
import { ToastProvider } from '@/components/feedback/toast';
import { ThemedToaster } from '@/components/feedback/themed-toaster';
import { RouteTransitionCoordinator } from '@/components/layout/route-transition';
import './globals.css';
import './luxury-themes.css';

const inter = Inter({
  variable: '--font-inter',
  subsets: ['latin'],
  display: 'swap',
});

const jetbrainsMono = JetBrains_Mono({
  variable: '--font-jetbrains-mono',
  subsets: ['latin'],
  display: 'swap',
});

const caveat = Caveat({
  variable: '--font-handwriting',
  subsets: ['latin'],
  weight: ['500', '600', '700'],
  display: 'swap',
});

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  colorScheme: 'light dark',
};

export const metadata: Metadata = {
  title: {
    default: 'Craftline — The unified operating platform for growing businesses',
    template: '%s | Craftline',
  },
  description:
    'Modular business operating ecosystem uniting CRM, operations, portals, analytics, and team management in one cohesive platform.',
};

const ANTI_FLASH_THEME_SCRIPT = `(function(){try{var legacy={graphite:'obsidian',warmStone:'porcelain',midnight:'espresso'};var v=['light','dark','system','obsidian','porcelain','espresso','atelier','epure','forma'];var c=['obsidian','porcelain','espresso'];var l=['atelier','epure','forma'];var raw=localStorage.getItem('craftline-theme');var t=(raw&&legacy[raw])?legacy[raw]:raw;if(!t||v.indexOf(t)===-1)t='system';var d=t==='dark'||t==='obsidian'||t==='espresso'||t==='atelier'||t==='forma'||(t==='system'&&window.matchMedia&&window.matchMedia('(prefers-color-scheme: dark)').matches);var m=d?'dark':'light';var el=document.documentElement;el.setAttribute('data-theme',t);el.setAttribute('data-color-mode',m);if(l.indexOf(t)!==-1){el.setAttribute('data-theme-variant','luxury');}else if(c.indexOf(t)!==-1){el.setAttribute('data-theme-variant','custom');}else{el.removeAttribute('data-theme-variant');}el.style.colorScheme=m;}catch(e){}})();`;

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html
      lang="en"
      className={`${inter.variable} ${jetbrainsMono.variable} ${caveat.variable} h-full antialiased`}
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: ANTI_FLASH_THEME_SCRIPT }} />
      </head>
      <body className="min-h-full flex flex-col bg-cl-bg text-cl-text-primary">
        <ThemeProvider>
          <AuthProvider>
            <WorkspaceProvider>
              <ToastProvider>
                <RouteTransitionCoordinator>{children}</RouteTransitionCoordinator>
                <ThemedToaster />
              </ToastProvider>
            </WorkspaceProvider>
          </AuthProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
