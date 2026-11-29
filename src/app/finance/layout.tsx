import type { ReactNode } from 'react';
import { AuthGuard } from '@/components/auth/auth-guard';
import { ModuleAccessGuard } from '@/components/modules/module-access-guard';

export default function FinanceLayout({ children }: { children: ReactNode }) {
  return (
    <AuthGuard>
      <ModuleAccessGuard moduleId="erp">{children}</ModuleAccessGuard>
    </AuthGuard>
  );
}
