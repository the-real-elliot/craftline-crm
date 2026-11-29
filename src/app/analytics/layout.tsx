import type { ReactNode } from 'react';
import { AuthGuard } from '@/components/auth/auth-guard';
import { ModuleAccessGuard } from '@/components/modules/module-access-guard';

export default function AnalyticsLayout({ children }: { children: ReactNode }) {
  return (
    <AuthGuard>
      <ModuleAccessGuard moduleId="web-analytics">{children}</ModuleAccessGuard>
    </AuthGuard>
  );
}
