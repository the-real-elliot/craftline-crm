import { Suspense } from 'react';
import { LoadingScreen } from '@/components/feedback/loading-screen';
import { ExternalPortalLoginView } from '@/components/portals/ExternalPortalLoginView';

export default function ExternalPortalLoginPage() {
  return (
    <Suspense fallback={<LoadingScreen message="Loading Partner Portal login…" />}>
      <ExternalPortalLoginView />
    </Suspense>
  );
}
