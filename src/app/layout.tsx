import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import { Caveat, Inter, JetBrains_Mono } from 'next/font/google';
import { ThemeProvider } from '@/lib/contexts/theme-context';
import { AuthProvider } from '@/lib/contexts/auth-context';
import { WorkspaceProvider } from '@/lib/contexts/workspace-context';
import { ToastProvider } from '@/components/feedback/toast';
import { Toaster } from 'sonner';
import './globals.css';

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
  colorScheme: 'light',
  themeColor: '#fbfbfe',
};

export const metadata: Metadata = {
  title: {
    default: 'Craftline — The unified operating platform for growing businesses',
    template: '%s | Craftline',
  },
  description:
    'Modular business operating ecosystem uniting CRM, operations, portals, analytics, and team management in one cohesive platform.',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html
      lang="en"
      className={`${inter.variable} ${jetbrainsMono.variable} ${caveat.variable} h-full antialiased`}
      suppressHydrationWarning
    >
      {/* Anti-flash script: reads saved theme from localStorage before first paint */}
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){try{var t=localStorage.getItem('craftline-theme');if(t)document.documentElement.setAttribute('data-theme',t);}catch(e){}})();`,
          }}
        />
      </head>
      <body className="min-h-full flex flex-col bg-cl-bg text-cl-text-primary">
        <ThemeProvider>
          <AuthProvider>
            <WorkspaceProvider>
              <ToastProvider>
                {children}
                <Toaster richColors position="bottom-right" theme="light" />
              </ToastProvider>
            </WorkspaceProvider>
          </AuthProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
