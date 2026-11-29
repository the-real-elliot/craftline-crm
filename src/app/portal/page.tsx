import { Suspense } from 'react';
import { LoadingScreen } from '@/components/feedback/loading-screen';
import { ExternalPortalWorkspace } from '@/components/portals/ExternalPortalWorkspace';

export default function ExternalPortalPage() {
  return (
    <Suspense fallback={<LoadingScreen message="Loading Partner Portal…" />}>
      <ExternalPortalWorkspace />
    </Suspense>
  );
}
