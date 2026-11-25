'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Briefcase, Plus, Settings2 } from 'lucide-react';
import { CrmModuleGuard } from '@/components/crm/crm-module-guard';
import { CrmSubnav } from '@/components/crm/crm-subnav';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { LoadingScreen } from '@/components/feedback/loading-screen';
import { useToast } from '@/components/feedback/toast';
import { useAuth } from '@/lib/hooks/use-auth';
import { useWorkspace } from '@/lib/hooks/use-workspace';
import { usePermissions } from '@/lib/hooks/use-permissions';
import { ROUTES } from '@/lib/constants/routes';
import {
  DEFAULT_PIPELINE_STAGES,
  deriveDealStatus,
  isValidStageTransition,
  type CrmDeal,
  type DealStage,
  type PipelineStageConfig,
} from '@/lib/types/crm';
import {
  getPipelineStages,
  getWorkspaceDeals,
  savePipelineStages,
  transitionDealStage,
} from '@/lib/services/crm-deals-service';
import { logActivity } from '@/lib/services/activity-service';

function formatCurrency(val: number): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 0,
  }).format(val);
}

function PipelineInner() {
  const { user } = useAuth();
  const { currentWorkspace, currentOrganization } = useWorkspace();
  const { can, isAdminOrAbove } = usePermissions();
  const { addToast } = useToast();

  const [stages, setStages] = useState<PipelineStageConfig[]>(DEFAULT_PIPELINE_STAGES);
  const [deals, setDeals] = useState<CrmDeal[]>([]);
  const [loading, setLoading] = useState(true);
  const [configOpen, setConfigOpen] = useState(false);
  const [draftStages, setDraftStages] = useState<PipelineStageConfig[]>(DEFAULT_PIPELINE_STAGES);
  const [savingConfig, setSavingConfig] = useState(false);

  useEffect(() => {
    if (!currentWorkspace?.id) return;
    let mounted = true;
    const wsId = currentWorkspace.id;

    Promise.all([getPipelineStages(wsId), getWorkspaceDeals(wsId)])
      .then(([loadedStages, loadedDeals]) => {
        if (!mounted) return;
        setStages(loadedStages);
        setDraftStages(loadedStages);
        setDeals(loadedDeals);
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });

    return () => {
      mounted = false;
    };
  }, [currentWorkspace?.id]);

  async function handleMoveDeal(deal: CrmDeal, nextStage: DealStage) {
    if (!user || !currentWorkspace || !currentOrganization) return;
    if (deal.stage === nextStage) return;

    try {
      await transitionDealStage(deal, nextStage, user.uid);
      await logActivity({
        userId: user.uid,
        workspaceId: currentWorkspace.id,
        organizationId: currentOrganization.id,
        action: `crm.deal.stage.${nextStage}`,
        entityType: 'crmDeal',
        entityId: deal.id,
        metadata: { fromStage: deal.stage, toStage: nextStage },
      });
      setDeals((prev) =>
        prev.map((d) =>
          d.id === deal.id
            ? { ...d, stage: nextStage, status: deriveDealStatus(nextStage), updatedAt: new Date() }
            : d
        )
      );
      addToast('success', `Moved "${deal.title}" to ${nextStage}.`);
    } catch (err) {
      addToast('error', err instanceof Error ? err.message : 'Unable to move deal.');
    }
  }

  async function handleSaveStageConfig(e: React.FormEvent) {
    e.preventDefault();
    if (!currentWorkspace || !currentOrganization) return;
    setSavingConfig(true);
    try {
      await savePipelineStages(currentWorkspace.id, currentOrganization.id, draftStages);
      setStages(draftStages);
      setConfigOpen(false);
      addToast('success', 'Pipeline stage labels updated.');
    } catch (err) {
      addToast('error', err instanceof Error ? err.message : 'Unable to save pipeline configuration.');
    } finally {
      setSavingConfig(false);
    }
  }

  if (loading) {
    return <LoadingScreen message="Loading sales pipeline…" />;
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-cl-text-primary">
            Sales Pipeline
          </h1>
          <p className="text-sm text-cl-text-secondary mt-1">
            Track and transition deals through validated sales stages.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {isAdminOrAbove && (
            <Button
              variant="outline"
              size="sm"
              icon={<Settings2 className="h-4 w-4" />}
              onClick={() => {
                setDraftStages(stages);
                setConfigOpen(true);
              }}
            >
              Configure stages
            </Button>
          )}
          <Link href={ROUTES.CRM.DEALS}>
            <Button size="sm" icon={<Plus className="h-4 w-4" />}>
              Manage deals
            </Button>
          </Link>
        </div>
      </div>

      <CrmSubnav />

      <div className="flex gap-4 overflow-x-auto pb-4">
        {stages.map((stage) => {
          const stageDeals = deals.filter((d) => d.stage === stage.id);
          const stageTotal = stageDeals.reduce((sum, d) => sum + d.value, 0);

          return (
            <div
              key={stage.id}
              className="w-72 shrink-0 flex flex-col gap-3 rounded-[var(--cl-radius-lg)] border border-cl-border bg-cl-surface p-3"
            >
              <div className="flex items-center justify-between pb-2 border-b border-cl-border">
                <div>
                  <h2 className="text-sm font-semibold text-cl-text-primary">{stage.label}</h2>
                  <p className="text-xs text-cl-text-secondary tabular-nums">{formatCurrency(stageTotal)}</p>
                </div>
                <Badge variant="default">{stageDeals.length}</Badge>
              </div>

              <div className="flex flex-col gap-2.5 min-h-[120px]">
                {stageDeals.length === 0 ? (
                  <div className="flex flex-col items-center justify-center py-8 text-center text-xs text-cl-text-secondary">
                    <Briefcase className="h-4 w-4 mb-1 opacity-60" aria-hidden="true" />
                    No deals
                  </div>
                ) : (
                  stageDeals.map((deal) => (
                    <Card key={deal.id} padding="sm" className="bg-cl-bg/40">
                      <p className="text-sm font-medium text-cl-text-primary truncate">{deal.title}</p>
                      <p className="text-xs font-semibold text-cl-primary-deep mt-0.5 tabular-nums">
                        {formatCurrency(deal.value)}
                      </p>
                      {deal.contactName && (
                        <p className="text-xs text-cl-text-secondary mt-1 truncate">
                          Contact: {deal.contactName}
                        </p>
                      )}
                      {deal.expectedCloseDate && (
                        <p className="text-xs text-cl-text-secondary">
                          Close: {deal.expectedCloseDate}
                        </p>
                      )}

                      {can('records:update') && (
                        <div className="mt-2.5 pt-2 border-t border-cl-border">
                          <select
                            aria-label={`Move ${deal.title} to stage`}
                            value={deal.stage}
                            onChange={(e) => handleMoveDeal(deal, e.target.value as DealStage)}
                            className="w-full h-7 rounded-[var(--cl-radius-sm)] border border-cl-border bg-cl-surface px-2 text-xs text-cl-text-primary"
                          >
                            {stages.map((s) => (
                              <option
                                key={s.id}
                                value={s.id}
                                disabled={!isValidStageTransition(deal.stage, s.id)}
                              >
                                {s.label}
                              </option>
                            ))}
                          </select>
                        </div>
                      )}
                    </Card>
                  ))
                )}
              </div>
            </div>
          );
        })}
      </div>

      <Dialog
        open={configOpen}
        onClose={() => setConfigOpen(false)}
        title="Configure pipeline stages"
        description="Customize display labels for your workspace's sales pipeline stages."
      >
        <form onSubmit={handleSaveStageConfig} className="flex flex-col gap-3">
          {draftStages.map((s, idx) => (
            <Input
              key={s.id}
              label={`Stage ${idx + 1} (${s.id})`}
              value={s.label}
              onChange={(e) => {
                const val = e.target.value;
                setDraftStages((prev) =>
                  prev.map((item) => (item.id === s.id ? { ...item, label: val } : item))
                );
              }}
              required
            />
          ))}
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setConfigOpen(false)} disabled={savingConfig}>
              Cancel
            </Button>
            <Button type="submit" loading={savingConfig}>
              Save pipeline
            </Button>
          </div>
        </form>
      </Dialog>
    </div>
  );
}

export default function CrmPipelinePage() {
  return (
    <CrmModuleGuard>
      <PipelineInner />
    </CrmModuleGuard>
  );
}
