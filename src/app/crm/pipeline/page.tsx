'use client';

import { useEffect, useMemo, useState, type DragEvent, type FormEvent } from 'react';
import Link from 'next/link';
import { Briefcase, Plus, Settings2 } from 'lucide-react';
import { CrmModuleGuard } from '@/components/crm/crm-module-guard';
import { CrmSubnav } from '@/components/crm/crm-subnav';
import { useCrmData } from '@/components/crm/crm-data-context';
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
  DEAL_TYPES,
  calculateWeightedDealValue,
  deriveDealStatus,
  formatCrmCurrency,
  getStageProbability,
  isTaskOverdue,
  isValidStageTransition,
  type CrmDeal,
  type CrmInteraction,
  type DealStage,
  type DealType,
  type PipelineStageConfig,
} from '@/lib/types/crm';
import {
  createDeal,
  savePipelineStages,
  transitionDealStage,
} from '@/lib/services/crm-deals-service';
import { getEntityInteractions } from '@/lib/services/crm-interactions-service';
import { recordCrmActivity } from '@/lib/services/crm-activities-service';
import { logActivity } from '@/lib/services/activity-service';
import { validateDealInput, validatePipelineStagesInput } from '@/lib/utils/crm-validation';
import { formatDateTime } from '@/lib/utils/format';

function PipelineInner() {
  const { user } = useAuth();
  const { currentWorkspace, currentOrganization } = useWorkspace();
  const { can, isAdminOrAbove } = usePermissions();
  const { addToast } = useToast();
  const {
    accounts,
    contacts,
    deals,
    tasks,
    members,
    stages,
    crmSettings,
    loading,
    error,
    refreshCrmData,
    setDeals,
    setStages,
  } = useCrmData();

  const fmtCurrency = (v: number) => formatCrmCurrency(v, crmSettings.currency);

  const [search, setSearch] = useState('');
  const [assigneeFilter, setAssigneeFilter] = useState('all');
  const [accountFilter, setAccountFilter] = useState('all');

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
  const [newDealType, setNewDealType] = useState<DealType>('new_business');
  const [newNextStep, setNewNextStep] = useState('');
  const [newCloseDate, setNewCloseDate] = useState('');
  const [newAccountId, setNewAccountId] = useState('');
  const [newContactId, setNewContactId] = useState('');
  const [newAssignedTo, setNewAssignedTo] = useState('');
  const [newNotes, setNewNotes] = useState('');
  const [creatingDeal, setCreatingDeal] = useState(false);

  const [configOpen, setConfigOpen] = useState(false);
  const [draftStages, setDraftStages] = useState<PipelineStageConfig[]>(DEFAULT_PIPELINE_STAGES);
  const [savingConfig, setSavingConfig] = useState(false);

  const memberLookup = useMemo(() => {
    const map: Record<string, string> = {};
    for (const m of members) map[m.userId] = m.displayName || m.email;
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
      const matchAccount = accountFilter === 'all' || d.accountId === accountFilter;
      const matchSearch =
        !q ||
        d.title.toLowerCase().includes(q) ||
        d.contactName.toLowerCase().includes(q) ||
        (d.accountName ?? '').toLowerCase().includes(q);
      return matchAssignee && matchAccount && matchSearch;
    });
  }, [deals, search, assigneeFilter, accountFilter]);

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
    await Promise.all([
      logActivity({
        userId: user.uid,
        workspaceId: currentWorkspace.id,
        organizationId: currentOrganization.id,
        action: `crm.deal.stage.${nextStage}`,
        entityType: 'crmDeal',
        entityId: deal.id,
        metadata: { fromStage: deal.stage, toStage: nextStage },
      }).catch(() => {}),
      recordCrmActivity({
        organizationId: currentOrganization.id,
        workspaceId: currentWorkspace.id,
        activityType: 'deal_stage',
        entityType: 'deal',
        entityId: deal.id,
        entityName: deal.title,
        subject: `Deal moved: ${deal.stage} → ${nextStage}`,
        details: note?.trim() || undefined,
        actorId: user.uid,
        actorName: memberLookup[user.uid] ?? user.email ?? 'Member',
      }).catch(() => {}),
    ]);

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
    const linkedAccount = accounts.find((a) => a.id === newAccountId);
    setCreatingDeal(true);
    try {
      const created = await createDeal({
        organizationId: currentOrganization.id,
        workspaceId: currentWorkspace.id,
        createdBy: user.uid,
        title: newTitle,
        value: numericValue,
        stage: newStage,
        dealType: newDealType,
        nextStep: newNextStep,
        expectedCloseDate: newCloseDate,
        accountId: newAccountId || linkedContact?.accountId || null,
        accountName: linkedAccount?.name || linkedContact?.accountName || '',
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
      }).catch(() => {});
      setDeals((prev) => [created, ...prev]);
      setCreateOpen(false);
      setNewTitle('');
      setNewValue('0');
      setNewStage('new');
      setNewDealType('new_business');
      setNewNextStep('');
      setNewCloseDate('');
      setNewAccountId('');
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

  if (error) {
    return (
      <div className="flex flex-col gap-6">
        <CrmSubnav />
        <ErrorState
          title="Unable to load sales pipeline"
          message={error}
          onRetry={() => void refreshCrmData(true)}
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
            Drag deals across stages · Open: {fmtCurrency(pipelineForecast.openValue)} · Weighted: {fmtCurrency(Math.round(pipelineForecast.weightedValue))}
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

      <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
        <div className="sm:col-span-2">
          <Input
            placeholder="Filter pipeline deals by title, account, or contact…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <Select
          value={accountFilter}
          onChange={(e) => setAccountFilter(e.target.value)}
          options={[
            { value: 'all', label: 'All accounts' },
            ...accounts.map((a) => ({ value: a.id, label: a.name })),
          ]}
        />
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
                    {fmtCurrency(stageTotal)} · {prob}% ({fmtCurrency(Math.round(stageWeighted))})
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
                        className="text-left w-full group cursor-pointer"
                      >
                        <p className="text-sm font-medium text-cl-text-primary truncate group-hover:text-cl-primary-deep transition-colors">
                          {deal.title}
                        </p>
                      </button>
                      <p className="text-xs font-semibold text-cl-primary-deep mt-0.5 tabular-nums">
                        {fmtCurrency(deal.value)}
                      </p>
                      {deal.accountName && (
                        <p className="text-xs text-cl-text-secondary mt-1 truncate">
                          Account: {deal.accountName}
                        </p>
                      )}
                      {deal.contactName && (
                        <p className="text-xs text-cl-text-secondary truncate">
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
              label={`Value (${crmSettings.currency})`}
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
              label="Opportunity type"
              value={newDealType}
              onChange={(e) => setNewDealType(e.target.value as DealType)}
              options={DEAL_TYPES}
            />
            <Select
              label="Account"
              value={newAccountId}
              onChange={(e) => setNewAccountId(e.target.value)}
              placeholder="None"
              options={accounts.map((a) => ({ value: a.id, label: a.name }))}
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
            <Input
              label="Next step"
              placeholder="e.g. Legal review of MSA"
              value={newNextStep}
              onChange={(e) => setNewNextStep(e.target.value)}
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

      {/* Configure Pipeline Stages Modal */}
      <Dialog
        open={configOpen}
        onClose={() => !savingConfig && setConfigOpen(false)}
        title="Configure pipeline stages & win probabilities"
        description="Customize stage names and probability percentages used for weighted forecasting."
        maxWidth="lg"
      >
        <form onSubmit={handleSaveStageConfig} className="flex flex-col gap-3">
          <div className="divide-y divide-cl-border max-h-80 overflow-y-auto">
            {draftStages.map((s, idx) => (
              <div key={s.id} className="py-2.5 grid grid-cols-12 gap-2 items-end">
                <div className="col-span-3 text-xs font-mono text-cl-text-secondary pb-2">
                  {s.id}
                </div>
                <div className="col-span-6">
                  <Input
                    label={idx === 0 ? 'Stage label' : undefined}
                    value={s.label}
                    onChange={(e) =>
                      setDraftStages((prev) =>
                        prev.map((item) =>
                          item.id === s.id ? { ...item, label: e.target.value } : item
                        )
                      )
                    }
                    required
                  />
                </div>
                <div className="col-span-3">
                  <Input
                    label={idx === 0 ? 'Prob %' : undefined}
                    type="number"
                    min="0"
                    max="100"
                    value={String(s.probability ?? 0)}
                    onChange={(e) =>
                      setDraftStages((prev) =>
                        prev.map((item) =>
                          item.id === s.id
                            ? { ...item, probability: Number(e.target.value) }
                            : item
                        )
                      )
                    }
                    required
                  />
                </div>
              </div>
            ))}
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setConfigOpen(false)} disabled={savingConfig}>
              Cancel
            </Button>
            <Button type="submit" loading={savingConfig}>
              Save pipeline config
            </Button>
          </div>
        </form>
      </Dialog>

      {/* Deal Detail Sheet */}
      <Sheet
        open={Boolean(detailDeal)}
        onClose={() => setDetailDealId(null)}
        title={detailDeal?.title ?? 'Deal details'}
        description={
          detailDeal
            ? `${fmtCurrency(detailDeal.value)} · ${stageLabelMap[detailDeal.stage] ?? detailDeal.stage} (${getStageProbability(detailDeal.stage, stages)}%)`
            : undefined
        }
      >
        {detailDeal && (
          <div className="flex flex-col gap-5">
            {can('records:update') && (
              <div className="flex flex-wrap gap-1.5">
                {stages.map((s) => {
                  const active = detailDeal.stage === s.id;
                  const allowed = isValidStageTransition(detailDeal.stage, s.id);
                  return (
                    <button
                      key={s.id}
                      type="button"
                      disabled={!allowed && !active}
                      onClick={() => requestMoveDeal(detailDeal, s.id)}
                      className={`h-7 px-2.5 rounded-full text-xs font-medium border transition-colors ${
                        active
                          ? 'bg-cl-primary-solid text-white border-cl-primary-solid'
                          : allowed
                            ? 'border-cl-border bg-cl-bg text-cl-text-secondary hover:text-cl-text-primary cursor-pointer'
                            : 'border-cl-border/40 text-cl-text-secondary/40 cursor-not-allowed'
                      }`}
                    >
                      {s.label}
                    </button>
                  );
                })}
              </div>
            )}

            <dl className="grid grid-cols-2 gap-2 text-xs border-b border-cl-border pb-3">
              <div>
                <dt className="text-cl-text-secondary">Weighted Forecast</dt>
                <dd className="text-cl-text-primary font-medium mt-0.5 tabular-nums">
                  {fmtCurrency(Math.round(calculateWeightedDealValue(detailDeal, stages)))}
                </dd>
              </div>
              <div>
                <dt className="text-cl-text-secondary">Expected Close</dt>
                <dd className="text-cl-text-primary mt-0.5">{detailDeal.expectedCloseDate || '—'}</dd>
              </div>
              <div>
                <dt className="text-cl-text-secondary">Account</dt>
                <dd className="mt-0.5">
                  {detailDeal.accountId ? (
                    <Link
                      href={`${ROUTES.CRM.ACCOUNTS}?id=${detailDeal.accountId}`}
                      className="text-cl-primary-deep hover:underline font-medium"
                    >
                      {detailDeal.accountName || 'Account'}
                    </Link>
                  ) : (
                    <span className="text-cl-text-primary">Unlinked</span>
                  )}
                </dd>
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
              <div>
                <dt className="text-cl-text-secondary">Next Step</dt>
                <dd className="text-cl-text-primary mt-0.5">{detailDeal.nextStep || '—'}</dd>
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
                      <span className={t.completed ? 'line-through text-cl-text-secondary truncate' : 'text-cl-text-primary truncate'}>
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
