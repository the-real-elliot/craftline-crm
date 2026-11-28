import type { ReactNode } from 'react';
import { AuthGuard } from '@/components/auth/auth-guard';
import { WebStudioModuleGuard } from '@/components/webstudio/WebStudioModuleGuard';

export default function WebStudioLayout({ children }: { children: ReactNode }) {
  return (
    <AuthGuard>
      <WebStudioModuleGuard>{children}</WebStudioModuleGuard>
    </AuthGuard>
  );
}
