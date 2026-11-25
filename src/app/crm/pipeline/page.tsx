'use client';

import { useEffect, useMemo, useState, type DragEvent, type FormEvent } from 'react';
import Link from 'next/link';
import { Briefcase, Plus, Settings2 } from 'lucide-react';
import { CrmModuleGuard } from '@/components/crm/crm-module-guard';
import { CrmSubnav } from '@/components/crm/crm-subnav';
import { InteractionPanel } from '@/components/crm/interaction-panel';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Sheet } from '@/components/ui/sheet';
import { Textarea } from '@/components/ui/textarea';
import { ErrorState } from '@/components/feedback/error-state';
import { LoadingScreen } from '@/components/feedback/loading-screen';
import { useToast } from '@/components/feedback/toast';
import { useAuth } from '@/lib/hooks/use-auth';
import { useWorkspace } from '@/lib/hooks/use-workspace';
import { usePermissions } from '@/lib/hooks/use-permissions';
import { ROUTES } from '@/lib/constants/routes';
import {
  DEFAULT_PIPELINE_STAGES,
  calculateWeightedDealValue,
  deriveDealStatus,
  getStageProbability,
  isTaskOverdue,
  isValidStageTransition,
  type CrmContact,
  type CrmDeal,
  type CrmInteraction,
  type CrmTask,
  type DealStage,
  type PipelineStageConfig,
} from '@/lib/types/crm';
import type { WorkspaceMember } from '@/lib/types/member';
import {
  createDeal,
  getPipelineStages,
  getWorkspaceDeals,
  savePipelineStages,
  transitionDealStage,
} from '@/lib/services/crm-deals-service';
import { getWorkspaceContacts } from '@/lib/services/crm-contacts-service';
import { getWorkspaceTasks } from '@/lib/services/crm-tasks-service';
import { getWorkspaceMembers } from '@/lib/services/member-service';
import { getEntityInteractions } from '@/lib/services/crm-interactions-service';
import { logActivity } from '@/lib/services/activity-service';
import { validateDealInput, validatePipelineStagesInput } from '@/lib/utils/crm-validation';
import { formatDateTime } from '@/lib/utils/format';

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
  const [contacts, setContacts] = useState<CrmContact[]>([]);
  const [tasks, setTasks] = useState<CrmTask[]>([]);
  const [members, setMembers] = useState<WorkspaceMember[]>([]);
  const [reloadKey, setReloadKey] = useState(0);
  const [fetchState, setFetchState] = useState<{ key: string | null; error: string | null }>({
    key: null,
    error: null,
  });

  const expectedKey = currentWorkspace?.id ? `${currentWorkspace.id}:${reloadKey}` : null;
  const loading = Boolean(expectedKey) && fetchState.key !== expectedKey;
  const loadError = fetchState.key === expectedKey ? fetchState.error : null;

  const [search, setSearch] = useState('');
  const [assigneeFilter, setAssigneeFilter] = useState('all');

  const [draggedDealId, setDraggedDealId] = useState<string | null>(null);
  const [dragOverStage, setDragOverStage] = useState<DealStage | null>(null);

  const [pendingOutcome, setPendingOutcome] = useState<{
    deal: CrmDeal;
    nextStage: DealStage;
  } | null>(null);
  const [outcomeReason, setOutcomeReason] = useState('');
  const [submittingOutcome, setSubmittingOutcome] = useState(false);

  const [detailDealId, setDetailDealId] = useState<string | null>(null);
  const [interactionFetch, setInteractionFetch] = useState<{
    targetId: string | null;
    items: CrmInteraction[];
  }>({ targetId: null, items: [] });

  const [createOpen, setCreateOpen] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newValue, setNewValue] = useState('0');
  const [newStage, setNewStage] = useState<DealStage>('new');
  const [newCloseDate, setNewCloseDate] = useState('');
  const [newContactId, setNewContactId] = useState('');
  const [newAssignedTo, setNewAssignedTo] = useState('');
  const [newNotes, setNewNotes] = useState('');
  const [creatingDeal, setCreatingDeal] = useState(false);

  const [configOpen, setConfigOpen] = useState(false);
  const [draftStages, setDraftStages] = useState<PipelineStageConfig[]>(DEFAULT_PIPELINE_STAGES);
  const [savingConfig, setSavingConfig] = useState(false);

  useEffect(() => {
    if (!currentWorkspace?.id || !expectedKey) return;
    let mounted = true;
    const wsId = currentWorkspace.id;
    const key = expectedKey;

    Promise.all([
      getPipelineStages(wsId),
      getWorkspaceDeals(wsId),
      getWorkspaceContacts(wsId).catch(() => []),
      getWorkspaceTasks(wsId).catch(() => []),
      getWorkspaceMembers(wsId).catch(() => []),
    ])
      .then(([loadedStages, loadedDeals, loadedContacts, loadedTasks, loadedMembers]) => {
        if (!mounted) return;
        setStages(loadedStages);
        setDraftStages(loadedStages);
        setDeals(loadedDeals);
        setContacts(loadedContacts);
        setTasks(loadedTasks);
        setMembers(loadedMembers);
        setDetailDealId(null);
        setPendingOutcome(null);
        setDraggedDealId(null);
        setFetchState({ key, error: null });
      })
      .catch((err) => {
        if (!mounted) return;
        setFetchState({
          key,
          error: err instanceof Error ? err.message : 'Unable to load sales pipeline.',
        });
      });

    return () => {
      mounted = false;
    };
  }, [currentWorkspace?.id, expectedKey]);

  const memberLookup = useMemo(() => {
    const map: Record<string, string> = {};
    for (const m of members) {
      map[m.userId] = m.displayName || m.email;
    }
    return map;
  }, [members]);

  const stageLabelMap = useMemo(() => {
    const map: Record<string, string> = {};
    for (const s of stages) map[s.id] = s.label;
    return map;
  }, [stages]);

  const detailDeal = useMemo(
    () => deals.find((d) => d.id === detailDealId) ?? null,
    [deals, detailDealId]
  );

  const detailInteractions = useMemo(
    () => (detailDealId && interactionFetch.targetId === detailDealId ? interactionFetch.items : []),
    [detailDealId, interactionFetch]
  );
  const loadingInteractions = Boolean(detailDealId) && interactionFetch.targetId !== detailDealId;

  useEffect(() => {
    if (!currentWorkspace?.id || !detailDealId) return;
    let active = true;
    const targetId = detailDealId;
    getEntityInteractions(currentWorkspace.id, [targetId])
      .then((items) => {
        if (active) setInteractionFetch({ targetId, items });
      })
      .catch(() => {
        if (active) setInteractionFetch({ targetId, items: [] });
      });
    return () => {
      active = false;
    };
  }, [currentWorkspace?.id, detailDealId]);

  const filteredDeals = useMemo(() => {
    const q = search.trim().toLowerCase();
    return deals.filter((d) => {
      const matchAssignee =
        assigneeFilter === 'all' ||
        (assigneeFilter === 'unassigned' ? !d.assignedTo : d.assignedTo === assigneeFilter);
      const matchSearch =
        !q ||
        d.title.toLowerCase().includes(q) ||
        d.contactName.toLowerCase().includes(q);
      return matchAssignee && matchSearch;
    });
  }, [deals, search, assigneeFilter]);

  const pipelineForecast = useMemo(() => {
    const open = filteredDeals.filter((d) => d.status === 'open');
    return {
      openValue: open.reduce((sum, d) => sum + d.value, 0),
      weightedValue: open.reduce((sum, d) => sum + calculateWeightedDealValue(d, stages), 0),
    };
  }, [filteredDeals, stages]);

  const draggedDeal = useMemo(
    () => deals.find((d) => d.id === draggedDealId) ?? null,
    [deals, draggedDealId]
  );

  const detailTasks = useMemo(
    () => (detailDeal ? tasks.filter((t) => t.dealId === detailDeal.id) : []),
    [tasks, detailDeal]
  );

  async function executeStageMove(deal: CrmDeal, nextStage: DealStage, note?: string) {
    if (!user || !currentWorkspace || !currentOrganization) return;
    if (deal.stage === nextStage) return;

    const nextHistory = await transitionDealStage(deal, nextStage, user.uid, note);
    await logActivity({
      userId: user.uid,
      workspaceId: currentWorkspace.id,
      organizationId: currentOrganization.id,
      action: `crm.deal.stage.${nextStage}`,
      entityType: 'crmDeal',
      entityId: deal.id,
      metadata: { fromStage: deal.stage, toStage: nextStage },
    });

    const trimmedNote = note?.trim();
    setDeals((prev) =>
      prev.map((d) =>
        d.id === deal.id
          ? {
              ...d,
              stage: nextStage,
              status: deriveDealStatus(nextStage),
              outcomeNote:
                nextStage === 'won' || nextStage === 'lost'
                  ? trimmedNote || undefined
                  : undefined,
              history: nextHistory,
              updatedAt: new Date(),
            }
          : d
      )
    );
    addToast('success', `Moved "${deal.title}" to ${stageLabelMap[nextStage] ?? nextStage}.`);
  }

  function requestMoveDeal(deal: CrmDeal, nextStage: DealStage) {
    if (deal.stage === nextStage) return;
    if (!isValidStageTransition(deal.stage, nextStage)) {
      addToast(
        'error',
        `Cannot transition from "${stageLabelMap[deal.stage] ?? deal.stage}" to "${stageLabelMap[nextStage] ?? nextStage}".`
      );
      return;
    }
    if (nextStage === 'won' || nextStage === 'lost') {
      setOutcomeReason(deal.outcomeNote ?? '');
      setPendingOutcome({ deal, nextStage });
      return;
    }
    void executeStageMove(deal, nextStage).catch((err) => {
      addToast('error', err instanceof Error ? err.message : 'Unable to move deal.');
    });
  }

  async function handleOutcomeSubmit(e: FormEvent) {
    e.preventDefault();
    if (!pendingOutcome) return;
    setSubmittingOutcome(true);
    try {
      await executeStageMove(pendingOutcome.deal, pendingOutcome.nextStage, outcomeReason);
      setPendingOutcome(null);
    } catch (err) {
      addToast('error', err instanceof Error ? err.message : 'Unable to move deal.');
    } finally {
      setSubmittingOutcome(false);
    }
  }

  function handleDrop(e: DragEvent<HTMLDivElement>, targetStage: DealStage) {
    e.preventDefault();
    setDragOverStage(null);
    const dealId = draggedDealId || e.dataTransfer.getData('text/plain');
    setDraggedDealId(null);
    if (!dealId || !can('records:update')) return;
    const deal = deals.find((d) => d.id === dealId);
    if (deal) requestMoveDeal(deal, targetStage);
  }

  async function handleCreateDeal(e: FormEvent) {
    e.preventDefault();
    if (!user || !currentWorkspace || !currentOrganization) return;

    const numericValue = Number(newValue);
    const check = validateDealInput({
      title: newTitle,
      value: numericValue,
      expectedCloseDate: newCloseDate || undefined,
    });
    if (!check.valid) {
      addToast('error', check.error ?? 'Invalid deal details.');
      return;
    }

    const linkedContact = contacts.find((c) => c.id === newContactId);
    setCreatingDeal(true);
    try {
      const created = await createDeal({
        organizationId: currentOrganization.id,
        workspaceId: currentWorkspace.id,
        createdBy: user.uid,
        title: newTitle,
        value: numericValue,
        stage: newStage,
        expectedCloseDate: newCloseDate,
        contactId: newContactId || null,
        contactName: linkedContact?.fullName ?? '',
        assignedTo: newAssignedTo || null,
        notes: newNotes,
      });
      await logActivity({
        userId: user.uid,
        workspaceId: currentWorkspace.id,
        organizationId: currentOrganization.id,
        action: 'crm.deal.created',
        entityType: 'crmDeal',
        entityId: created.id,
        metadata: { title: created.title, value: created.value },
      });
      setDeals((prev) => [created, ...prev]);
      setCreateOpen(false);
      setNewTitle('');
      setNewValue('0');
      setNewStage('new');
      setNewCloseDate('');
      setNewContactId('');
      setNewAssignedTo('');
      setNewNotes('');
      addToast('success', 'Deal created.');
    } catch (err) {
      addToast('error', err instanceof Error ? err.message : 'Unable to create deal.');
    } finally {
      setCreatingDeal(false);
    }
  }

  async function handleSaveStageConfig(e: FormEvent) {
    e.preventDefault();
    if (!currentWorkspace || !currentOrganization) return;

    const check = validatePipelineStagesInput(draftStages);
    if (!check.valid) {
      addToast('error', check.error ?? 'Invalid pipeline stages.');
      return;
    }

    setSavingConfig(true);
    try {
      await savePipelineStages(currentWorkspace.id, currentOrganization.id, draftStages);
      setStages(draftStages);
      setConfigOpen(false);
      addToast('success', 'Pipeline stages and probabilities updated.');
    } catch (err) {
      addToast('error', err instanceof Error ? err.message : 'Unable to save pipeline configuration.');
    } finally {
      setSavingConfig(false);
    }
  }

  if (loading) {
    return <LoadingScreen message="Loading sales pipeline…" />;
  }

  if (loadError) {
    return (
      <div className="flex flex-col gap-6">
        <CrmSubnav />
        <ErrorState
          title="Unable to load sales pipeline"
          message={loadError}
          onRetry={() => setReloadKey((k) => k + 1)}
        />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-cl-text-primary">
            Sales Pipeline
          </h1>
          <p className="text-sm text-cl-text-secondary mt-1">
            Drag deals across stages or use card selectors · Open: {formatCurrency(pipelineForecast.openValue)} · Weighted: {formatCurrency(Math.round(pipelineForecast.weightedValue))}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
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
            <Button variant="outline" size="sm">
              Deals table
            </Button>
          </Link>
          {can('records:create') && (
            <Button size="sm" icon={<Plus className="h-4 w-4" />} onClick={() => setCreateOpen(true)}>
              New deal
            </Button>
          )}
        </div>
      </div>

      <CrmSubnav />

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="sm:col-span-2">
          <Input
            placeholder="Filter pipeline deals by title or contact…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <Select
          value={assigneeFilter}
          onChange={(e) => setAssigneeFilter(e.target.value)}
          options={[
            { value: 'all', label: 'All owners' },
            { value: 'unassigned', label: 'Unassigned' },
            ...members.map((m) => ({
              value: m.userId,
              label: m.displayName || m.email,
            })),
          ]}
        />
      </div>

      <div className="flex gap-4 overflow-x-auto pb-4">
        {stages.map((stage) => {
          const stageDeals = filteredDeals.filter((d) => d.stage === stage.id);
          const stageTotal = stageDeals.reduce((sum, d) => sum + d.value, 0);
          const stageWeighted = stageDeals.reduce(
            (sum, d) => sum + calculateWeightedDealValue(d, stages),
            0
          );
          const prob = getStageProbability(stage.id, stages);
          const canDrop =
            Boolean(draggedDeal) &&
            draggedDeal?.stage !== stage.id &&
            isValidStageTransition(draggedDeal!.stage, stage.id);

          return (
            <div
              key={stage.id}
              onDragOver={(e) => {
                if (can('records:update') && draggedDeal) {
                  e.preventDefault();
                  setDragOverStage(stage.id);
                }
              }}
              onDragLeave={() => {
                if (dragOverStage === stage.id) setDragOverStage(null);
              }}
              onDrop={(e) => handleDrop(e, stage.id)}
              className={`w-72 shrink-0 flex flex-col gap-3 rounded-[var(--cl-radius-lg)] border bg-cl-surface p-3 transition-colors ${
                dragOverStage === stage.id && canDrop
                  ? 'border-cl-primary ring-2 ring-cl-primary/30'
                  : 'border-cl-border'
              }`}
            >
              <div className="flex items-start justify-between pb-2 border-b border-cl-border">
                <div>
                  <h2 className="text-sm font-semibold text-cl-text-primary">{stage.label}</h2>
                  <p className="text-xs text-cl-text-secondary tabular-nums">
                    {formatCurrency(stageTotal)} · {prob}% ({formatCurrency(Math.round(stageWeighted))})
                  </p>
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
                    <Card
                      key={deal.id}
                      padding="sm"
                      draggable={can('records:update')}
                      onDragStart={(e) => {
                        setDraggedDealId(deal.id);
                        e.dataTransfer.setData('text/plain', deal.id);
                      }}
                      onDragEnd={() => {
                        setDraggedDealId(null);
                        setDragOverStage(null);
                      }}
                      className={`bg-cl-bg/40 transition-shadow ${
                        can('records:update') ? 'cursor-grab active:cursor-grabbing hover:shadow-cl-sm' : ''
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => setDetailDealId(deal.id)}
                        className="text-left w-full group"
                      >
                        <p className="text-sm font-medium text-cl-text-primary truncate group-hover:text-cl-primary-deep transition-colors">
                          {deal.title}
                        </p>
                      </button>
                      <p className="text-xs font-semibold text-cl-primary-deep mt-0.5 tabular-nums">
                        {formatCurrency(deal.value)}
                      </p>
                      {deal.contactName && (
                        <p className="text-xs text-cl-text-secondary mt-1 truncate">
                          Contact: {deal.contactName}
                        </p>
                      )}
                      {deal.assignedTo && (
                        <p className="text-xs text-cl-text-secondary truncate">
                          Owner: {memberLookup[deal.assignedTo] ?? 'Member'}
                        </p>
                      )}
                      {deal.expectedCloseDate && (
                        <p className="text-xs text-cl-text-secondary">
                          Close: {deal.expectedCloseDate}
                        </p>
                      )}

                      {can('records:update') && (
                        <div className="mt-2.5 pt-2 border-t border-cl-border">
                          <Select
                            aria-label={`Move ${deal.title} to stage`}
                            value={deal.stage}
                            onChange={(e) => requestMoveDeal(deal, e.target.value as DealStage)}
                            options={stages.map((s) => ({
                              value: s.id,
                              label: s.label,
                              disabled: !isValidStageTransition(deal.stage, s.id),
                            }))}
                            className="h-8 text-xs"
                          />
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

      {/* Create Deal Modal */}
      <Dialog
        open={createOpen}
        onClose={() => !creatingDeal && setCreateOpen(false)}
        title="New deal"
        maxWidth="lg"
      >
        <form onSubmit={handleCreateDeal} className="flex flex-col gap-3">
          <Input label="Deal title" value={newTitle} onChange={(e) => setNewTitle(e.target.value)} required />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input
              label="Value (USD)"
              type="number"
              min="0"
              step="1"
              value={newValue}
              onChange={(e) => setNewValue(e.target.value)}
              required
            />
            <Input
              label="Expected closing date"
              type="date"
              value={newCloseDate}
              onChange={(e) => setNewCloseDate(e.target.value)}
            />
            <Select
              label="Initial stage"
              value={newStage}
              onChange={(e) => setNewStage(e.target.value as DealStage)}
              options={stages.map((s) => ({ value: s.id, label: s.label }))}
            />
            <Select
              label="Associated contact"
              value={newContactId}
              onChange={(e) => setNewContactId(e.target.value)}
              placeholder="None"
              options={contacts.map((c) => ({ value: c.id, label: c.fullName }))}
            />
            <Select
              label="Assigned employee"
              value={newAssignedTo}
              onChange={(e) => setNewAssignedTo(e.target.value)}
              placeholder="Unassigned"
              options={members.map((m) => ({
                value: m.userId,
                label: m.displayName || m.email,
              }))}
            />
          </div>
          <Textarea label="Deal notes" value={newNotes} onChange={(e) => setNewNotes(e.target.value)} />
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setCreateOpen(false)} disabled={creatingDeal}>
              Cancel
            </Button>
            <Button type="submit" loading={creatingDeal}>
              Create deal
            </Button>
          </div>
        </form>
      </Dialog>

      {/* Won / Lost Outcome Reason Modal */}
      <Dialog
        open={Boolean(pendingOutcome)}
        onClose={() => !submittingOutcome && setPendingOutcome(null)}
        title={
          pendingOutcome?.nextStage === 'won' ? 'Mark deal as Closed Won' : 'Mark deal as Closed Lost'
        }
        description={
          pendingOutcome
            ? `Record an optional closing note for "${pendingOutcome.deal.title}".`
            : undefined
        }
      >
        {pendingOutcome && (
          <form onSubmit={handleOutcomeSubmit} className="flex flex-col gap-3">
            <Input
              label={pendingOutcome.nextStage === 'won' ? 'Win note (optional)' : 'Loss reason (optional)'}
              placeholder={
                pendingOutcome.nextStage === 'won'
                  ? 'e.g. Champion approved annual pricing'
                  : 'e.g. Selected incumbent vendor'
              }
              value={outcomeReason}
              onChange={(e) => setOutcomeReason(e.target.value)}
            />
            <div className="flex justify-end gap-2 pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setPendingOutcome(null)}
                disabled={submittingOutcome}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                variant={pendingOutcome.nextStage === 'lost' ? 'danger' : 'primary'}
                loading={submittingOutcome}
              >
                Confirm {stageLabelMap[pendingOutcome.nextStage] ?? pendingOutcome.nextStage}
              </Button>
            </div>
          </form>
        )}
      </Dialog>

      {/* Deal Detail Sheet */}
      <Sheet
        open={Boolean(detailDeal)}
        onClose={() => setDetailDealId(null)}
        title={detailDeal?.title ?? 'Deal details'}
        description={
          detailDeal
            ? `${formatCurrency(detailDeal.value)} · ${stageLabelMap[detailDeal.stage] ?? detailDeal.stage} (${getStageProbability(detailDeal.stage, stages)}%)`
            : undefined
        }
      >
        {detailDeal && (
          <div className="flex flex-col gap-5">
            <dl className="grid grid-cols-2 gap-2 text-xs border-b border-cl-border pb-3">
              <div>
                <dt className="text-cl-text-secondary">Weighted Forecast</dt>
                <dd className="text-cl-text-primary font-medium mt-0.5 tabular-nums">
                  {formatCurrency(Math.round(calculateWeightedDealValue(detailDeal, stages)))}
                </dd>
              </div>
              <div>
                <dt className="text-cl-text-secondary">Expected Close</dt>
                <dd className="text-cl-text-primary mt-0.5">{detailDeal.expectedCloseDate || '—'}</dd>
              </div>
              <div>
                <dt className="text-cl-text-secondary">Contact</dt>
                <dd className="text-cl-text-primary mt-0.5">{detailDeal.contactName || 'Unlinked'}</dd>
              </div>
              <div>
                <dt className="text-cl-text-secondary">Owner</dt>
                <dd className="text-cl-text-primary mt-0.5">
                  {detailDeal.assignedTo ? memberLookup[detailDeal.assignedTo] ?? 'Member' : 'Unassigned'}
                </dd>
              </div>
            </dl>

            {detailDeal.outcomeNote && (
              <div className="px-3 py-2 rounded-[var(--cl-radius-sm)] border border-cl-border bg-cl-bg/40 text-xs">
                <span className="font-medium text-cl-text-primary">
                  {detailDeal.status === 'won' ? 'Win note: ' : 'Loss reason: '}
                </span>
                <span className="text-cl-text-secondary">{detailDeal.outcomeNote}</span>
              </div>
            )}

            {detailDeal.notes && (
              <p className="text-sm text-cl-text-secondary whitespace-pre-wrap">{detailDeal.notes}</p>
            )}

            <div className="border-t border-cl-border pt-3">
              <p className="text-xs font-medium text-cl-text-secondary mb-2">Stage History</p>
              <ul className="space-y-1 text-xs text-cl-text-secondary max-h-36 overflow-y-auto">
                {detailDeal.history.map((h, i) => (
                  <li key={i}>
                    {h.fromStage ? `${h.fromStage} → ${h.toStage}` : `Created in ${h.toStage}`}
                    {h.note ? ` (${h.note})` : ''} — {formatDateTime(new Date(h.at))}
                  </li>
                ))}
              </ul>
            </div>

            {detailTasks.length > 0 && (
              <div className="border-t border-cl-border pt-3">
                <p className="text-xs font-medium text-cl-text-secondary mb-2">
                  Linked Tasks ({detailTasks.length})
                </p>
                <ul className="space-y-1.5">
                  {detailTasks.map((t) => (
                    <li
                      key={t.id}
                      className="flex items-center justify-between gap-2 text-xs px-2.5 py-2 rounded-[var(--cl-radius-sm)] border border-cl-border bg-cl-bg/40"
                    >
                      <span className={t.completed ? 'line-through text-cl-text-muted truncate' : 'text-cl-text-primary truncate'}>
                        {t.title}
                      </span>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <span className="text-cl-text-secondary">{t.dueDate}</span>
                        {isTaskOverdue(t) && <Badge variant="error">Overdue</Badge>}
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <div className="border-t border-cl-border pt-3">
              <p className="text-xs font-medium text-cl-text-secondary mb-2">Interactions</p>
              <InteractionPanel
                entityType="deal"
                entityId={detailDeal.id}
                entityName={detailDeal.title}
                interactions={detailInteractions}
                memberLookup={memberLookup}
                loading={loadingInteractions}
                onRecorded={(created) =>
                  setInteractionFetch((prev) => ({
                    targetId: detailDeal.id,
                    items:
                      prev.targetId === detailDeal.id ? [created, ...prev.items] : [created],
                  }))
                }
                onDeleted={(id) =>
                  setInteractionFetch((prev) => ({
                    targetId: prev.targetId,
                    items: prev.items.filter((item) => item.id !== id),
                  }))
                }
              />
            </div>
          </div>
        )}
      </Sheet>

      <Dialog
        open={configOpen}
        onClose={() => setConfigOpen(false)}
        title="Configure pipeline stages"
        description="Customize display labels and win probability weights (0–100%) for your workspace."
      >
        <form onSubmit={handleSaveStageConfig} className="flex flex-col gap-3">
          {draftStages.map((s, idx) => (
            <div key={s.id} className="grid grid-cols-3 gap-2.5 items-end">
              <div className="col-span-2">
                <Input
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
              </div>
              <Input
                label="Prob %"
                type="number"
                min="0"
                max="100"
                value={String(s.probability ?? getStageProbability(s.id))}
                onChange={(e) => {
                  const num = Number(e.target.value);
                  setDraftStages((prev) =>
                    prev.map((item) =>
                      item.id === s.id
                        ? { ...item, probability: Number.isFinite(num) ? num : 0 }
                        : item
                    )
                  );
                }}
                required
              />
            </div>
          ))}
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setConfigOpen(false)} disabled={savingConfig}>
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
