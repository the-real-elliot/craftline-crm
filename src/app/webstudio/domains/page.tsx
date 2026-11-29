'use client';

import { Suspense } from 'react';
import { LoadingScreen } from '@/components/feedback/loading-screen';
import { DomainManager } from '@/components/webstudio/DomainManager';

export default function WebStudioDomainsPage() {
  return (
    <Suspense fallback={<LoadingScreen message="Loading Website Studio domains…" />}>
      <DomainManager />
    </Suspense>
  );
}
