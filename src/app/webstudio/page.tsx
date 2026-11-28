'use client';

import { Suspense, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { LoadingScreen } from '@/components/feedback/loading-screen';
import { ErrorState } from '@/components/feedback/error-state';
import { EditorShell } from '@/components/webstudio/EditorShell';
import { ProjectHub } from '@/components/webstudio/ProjectHub';
import { getWebStudioProjectById } from '@/lib/services/webstudio-service';
import type { WebStudioProject } from '@/lib/types/webstudio';
import { ROUTES } from '@/lib/constants/routes';

function WebStudioPageInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const projectId = searchParams.get('projectId');

  const [loadedProject, setLoadedProject] = useState<{
    id: string;
    data: WebStudioProject | null;
    error: string | null;
  } | null>(null);

  useEffect(() => {
    if (!projectId) return;
    let active = true;
    getWebStudioProjectById(projectId)
      .then((proj) => {
        if (!active) return;
        if (!proj) {
          setLoadedProject({ id: projectId, data: null, error: 'Website project not found.' });
        } else {
          setLoadedProject({ id: projectId, data: proj, error: null });
        }
      })
      .catch((err) => {
        if (!active) return;
        setLoadedProject({
          id: projectId,
          data: null,
          error: err instanceof Error ? err.message : 'Unable to load website project.',
        });
      });
    return () => {
      active = false;
    };
  }, [projectId]);

  if (!projectId) {
    return (
      <ProjectHub
        onOpenProject={(proj) => {
          setLoadedProject({ id: proj.id, data: proj, error: null });
          router.push(`${ROUTES.WEBSTUDIO.ROOT}?projectId=${encodeURIComponent(proj.id)}`);
        }}
      />
    );
  }

  const isLoading = loadedProject?.id !== projectId;
  if (isLoading) {
    return <LoadingScreen message="Opening Craftline WebStudio canvas…" />;
  }

  if (loadedProject.error || !loadedProject.data) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-cl-bg p-6">
        <ErrorState
          title="Unable to Open Website Project"
          message={loadedProject.error ?? 'Project does not exist or access was denied.'}
          onRetry={() => router.push(ROUTES.WEBSTUDIO.ROOT)}
        />
      </div>
    );
  }

  return (
    <EditorShell
      key={loadedProject.data.id}
      project={loadedProject.data}
      onExitToHub={() => router.push(ROUTES.WEBSTUDIO.ROOT)}
      onProjectSaved={(updated) => {
        setLoadedProject((prev) =>
          prev?.data && prev.data.id === updated.id
            ? { ...prev, data: { ...prev.data, ...updated } }
            : prev
        );
      }}
    />
  );
}

export default function WebStudioPage() {
  return (
    <Suspense fallback={<LoadingScreen message="Loading Craftline WebStudio…" />}>
      <WebStudioPageInner />
    </Suspense>
  );
}
