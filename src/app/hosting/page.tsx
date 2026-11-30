'use client';

import { Suspense } from 'react';
import { LoadingScreen } from '@/components/feedback/loading-screen';
import { HostingConsole } from '@/components/hosting/HostingConsole';

export default function HostingPage() {
  return (
    <Suspense fallback={<LoadingScreen message="Loading Craftline Hosting…" />}>
      <HostingConsole />
    </Suspense>
  );
}
