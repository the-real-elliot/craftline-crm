'use client';

import { Toaster } from 'sonner';
import { useTheme } from '@/lib/contexts/theme-context';

export function ThemedToaster() {
  const { resolvedTheme } = useTheme();
  return <Toaster richColors position="bottom-right" theme={resolvedTheme} />;
}
