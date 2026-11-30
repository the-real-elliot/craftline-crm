'use client';

import { Suspense, useEffect, useMemo, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Briefcase, Building2, Edit2, Eye, Plus, Trash2 } from 'lucide-react';
import { CrmModuleGuard } from '@/components/crm/crm-module-guard';
import { CrmSubnav } from '@/components/crm/crm-subnav';
import { useCrmData } from '@/components/crm/crm-data-context';
import { CrmColumnPicker, useColumnVisibility } from '@/components/crm/crm-column-picker';
import { InteractionPanel } from '@/components/crm/interaction-panel';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { Button } from '@/components/ui/button';
import { DocumentsButton } from '@/components/ui/documents-button';
import { Badge } from '@/components/ui/badge';
import { Dialog } from '@/components/ui/dialog';
import { Sheet } from '@/components/ui/sheet';
import { EmptyState } from '@/components/feedback/empty-state';
import { ErrorState } from '@/components/feedback/error-state';
import { LoadingScreen } from '@/components/feedback/loading-screen';
import { useToast } from '@/components/feedback/toast';
import { useAuth } from '@/lib/hooks/use-auth';
import { useWorkspace } from '@/lib/hooks/use-workspace';
import { usePermissions } from '@/lib/hooks/use-permissions';
import { ROUTES } from '@/lib/constants/routes';
import {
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
} from '@/lib/types/crm';
import {
  createDeal,
  deleteDeal,
  transitionDealStage,
  updateDeal,
} from '@/lib/services/crm-deals-service';
import { getEntityInteractions } from '@/lib/services/crm-interactions-service';
import { recordCrmActivity } from '@/lib/services/crm-activities-service';
import { logActivity } from '@/lib/services/activity-service';
import { validateDealInput } from '@/lib/utils/crm-validation';
import { downloadCsvFile } from '@/lib/utils/csv';
import { formatDateTime } from '@/lib/utils/format';

const PAGE_SIZE = 10;

const DEAL_COLUMNS = [
  { id: 'deal', label: 'Deal', alwaysVisible: true },
  { id: 'account', label: 'Account' },
  { id: 'value', label: 'Value (Weighted)' },
  { id: 'stage', label: 'Stage & Status' },
  { id: 'type', label: 'Type & Next Step' },
  { id: 'close', label: 'Close Date' },
];

function DealsInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user } = useAuth();
  const { currentWorkspace, currentOrganization } = useWorkspace();
  const { can } = usePermissions();
  const { addToast } = useToast();
  const {
    deals,
    stages,
    accounts,
    contacts,
    tasks,
    members,
    crmSettings,
    loading,
    error,
    refreshCrmData,
    setDeals,
    setTasks,
  } = useCrmData();

  const fmtCurrency = (v: number) => formatCrmCurrency(v, crmSettings.currency);
  const { visibleColumns, toggleColumn, isVisible } = useColumnVisibility(
    'craftline-crm-deals-cols-v1',
    DEAL_COLUMNS,
    ['deal', 'account', 'value', 'stage', 'close']
  );

  const [interactionFetch, setInteractionFetch] = useState<{
    targetId: string | null;
    items: CrmInteraction[];
  }>({ targetId: null, items: [] });

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [stageFilter, setStageFilter] = useState('all');
  const [accountFilter, setAccountFilter] = useState('all');
  const [sortBy, setSortBy] = useState<'updatedAt' | 'value_desc' | 'closeDate'>('updatedAt');
  const [page, setPage] = useState(1);

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<CrmDeal | null>(null);
  const [selectedDealId, setSelectedDealId] = useState<string | null>(null);
  const [dismissedQpId, setDismissedQpId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<CrmDeal | null>(null);
  const [deleting, setDeleting] = useState(false);

  const [title, setTitle] = useState('');
  const [value, setValue] = useState('0');
  const [stage, setStage] = useState<DealStage>('new');
  const [dealType, setDealType] = useState<DealType>('new_business');
  const [nextStep, setNextStep] = useState('');
  const [outcomeNote, setOutcomeNote] = useState('');
  const [expectedCloseDate, setExpectedCloseDate] = useState('');
  const [accountId, setAccountId] = useState('');
  const [contactId, setContactId] = useState('');
  const [assignedTo, setAssignedTo] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  const qpId = searchParams.get('id');
  const qpNew = searchParams.get('new');

  const detailDealId = useMemo(
    () =>
      selectedDealId ??
      (qpId && dismissedQpId !== qpId && deals.some((d) => d.id === qpId) ? qpId : null),
    [selectedDealId, qpId, dismissedQpId, deals]
  );

  function setDetailDealId(id: string | null) {
    setSelectedDealId(id);
    if (id === null && qpId) {
      setDismissedQpId(qpId);
    }
  }

  useEffect(() => {
    if (qpNew === '1' && can('records:create')) {
      openCreate();
      router.replace(ROUTES.CRM.DEALS);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [qpNew]);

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

  const forecastSummary = useMemo(() => {
    const openDeals = deals.filter((d) => d.status === 'open');
    const openTotal = openDeals.reduce((sum, d) => sum + d.value, 0);
    const weightedTotal = openDeals.reduce(
      (sum, d) => sum + calculateWeightedDealValue(d, stages),
      0
    );
    const wonTotal = deals.filter((d) => d.status === 'won').reduce((sum, d) => sum + d.value, 0);
    return { openTotal, weightedTotal, wonTotal };
  }, [deals, stages]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return deals
      .filter((d) => {
        const matchStatus = statusFilter === 'all' || d.status === statusFilter;
        const matchStage = stageFilter === 'all' || d.stage === stageFilter;
        const matchAccount = accountFilter === 'all' || d.accountId === accountFilter;
        const matchQ =
          !q ||
          d.title.toLowerCase().includes(q) ||
          d.contactName.toLowerCase().includes(q) ||
          (d.accountName ?? '').toLowerCase().includes(q);
        return matchStatus && matchStage && matchAccount && matchQ;
      })
      .sort((a, b) => {
        if (sortBy === 'value_desc') return b.value - a.value;
        if (sortBy === 'closeDate') {
          if (!a.expectedCloseDate && !b.expectedCloseDate) return 0;
          if (!a.expectedCloseDate) return 1;
          if (!b.expectedCloseDate) return -1;
          return a.expectedCloseDate.localeCompare(b.expectedCloseDate);
        }
        return b.updatedAt.getTime() - a.updatedAt.getTime();
      });
  }, [deals, search, statusFilter, stageFilter, accountFilter, sortBy]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const paginated = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return filtered.slice(start, start + PAGE_SIZE);
  }, [filtered, safePage]);

  const linkedTasks = useMemo(
    () => (detailDeal ? tasks.filter((t) => t.dealId === detailDeal.id) : []),
    [tasks, detailDeal]
  );

  function openCreate() {
    setEditing(null);
    setTitle('');
    setValue('0');
    setStage('new');
    setDealType('new_business');
    setNextStep('');
    setOutcomeNote('');
    setExpectedCloseDate('');
    setAccountId('');
    setContactId('');
    setAssignedTo('');
    setNotes('');
    setFormOpen(true);
  }

  function openEdit(d: CrmDeal) {
    setEditing(d);
    setTitle(d.title);
    setValue(String(d.value));
    setStage(d.stage);
    setDealType(d.dealType ?? 'new_business');
    setNextStep(d.nextStep ?? '');
    setOutcomeNote(d.outcomeNote ?? '');
    setExpectedCloseDate(d.expectedCloseDate);
    setAccountId(d.accountId ?? '');
    setContactId(d.contactId ?? '');
    setAssignedTo(d.assignedTo ?? '');
    setNotes(d.notes);
    setFormOpen(true);
  }

  async function handleStagePathClick(deal: CrmDeal, nextStage: DealStage) {
    if (!user || !currentWorkspace || !currentOrganization) return;
    if (deal.stage === nextStage || !isValidStageTransition(deal.stage, nextStage)) return;
    try {
      const nextHistory = await transitionDealStage(deal, nextStage, user.uid);
      await recordCrmActivity({
        organizationId: currentOrganization.id,
        workspaceId: currentWorkspace.id,
        activityType: 'deal_stage',
        entityType: 'deal',
        entityId: deal.id,
        entityName: deal.title,
        subject: `Deal moved: ${deal.stage} → ${nextStage}`,
        actorId: user.uid,
        actorName: memberLookup[user.uid] ?? user.email ?? 'Member',
      }).catch(() => {});
      setDeals((prev) =>
        prev.map((d) =>
          d.id === deal.id
            ? {
                ...d,
                stage: nextStage,
                status: deriveDealStatus(nextStage),
                history: nextHistory,
                updatedAt: new Date(),
              }
            : d
        )
      );
      addToast('success', `Moved "${deal.title}" to ${stageLabelMap[nextStage] ?? nextStage}.`);
    } catch (err) {
      addToast('error', err instanceof Error ? err.message : 'Unable to transition stage.');
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!user || !currentWorkspace || !currentOrganization) return;

    const numericValue = Number(value);
    const check = validateDealInput({
      title,
      value: numericValue,
      expectedCloseDate: expectedCloseDate || undefined,
    });
    if (!check.valid) {
      addToast('error', check.error ?? 'Invalid deal details.');
      return;
    }

    const linkedContact = contacts.find((c) => c.id === contactId);
    const linkedAccount = accounts.find((a) => a.id === accountId);
    const contactName = linkedContact?.fullName ?? '';
    const resolvedAccountId = accountId || linkedContact?.accountId || null;
    const resolvedAccountName = linkedAccount?.name || linkedContact?.accountName || '';

    setSaving(true);
    try {
      if (editing) {
        await updateDeal(editing.id, {
          title: title.trim(),
          value: numericValue,
          dealType,
          nextStep,
          expectedCloseDate,
          accountId: resolvedAccountId,
          accountName: resolvedAccountName,
          contactId: contactId || null,
          contactName,
          assignedTo: assignedTo || null,
          notes: notes.trim(),
        });

        let nextHistory = editing.history;
        const nextStatus = deriveDealStatus(stage);
        let nextOutcomeNote = editing.outcomeNote;
        if (stage !== editing.stage) {
          nextHistory = await transitionDealStage(
            { ...editing, title: title.trim() },
            stage,
            user.uid,
            outcomeNote
          );
          nextOutcomeNote =
            stage === 'won' || stage === 'lost' ? outcomeNote.trim() || undefined : undefined;
          await logActivity({
            userId: user.uid,
            workspaceId: currentWorkspace.id,
            organizationId: currentOrganization.id,
            action: `crm.deal.stage.${stage}`,
            entityType: 'crmDeal',
            entityId: editing.id,
            metadata: { fromStage: editing.stage, toStage: stage },
          }).catch(() => {});
        } else {
          await logActivity({
            userId: user.uid,
            workspaceId: currentWorkspace.id,
            organizationId: currentOrganization.id,
            action: 'crm.deal.updated',
            entityType: 'crmDeal',
            entityId: editing.id,
            metadata: { title: title.trim() },
          }).catch(() => {});
        }

        setDeals((prev) =>
          prev.map((d) =>
            d.id === editing.id
              ? {
                  ...d,
                  title: title.trim(),
                  value: numericValue,
                  stage,
                  status: nextStatus,
                  dealType,
                  nextStep: nextStep.trim(),
                  outcomeNote: nextOutcomeNote,
                  expectedCloseDate,
                  accountId: resolvedAccountId,
                  accountName: resolvedAccountName,
                  contactId: contactId || null,
                  contactName,
                  assignedTo: assignedTo || null,
                  notes: notes.trim(),
                  history: nextHistory,
                  updatedAt: new Date(),
                }
              : d
          )
        );
        addToast('success', 'Deal updated.');
      } else {
        const created = await createDeal({
          organizationId: currentOrganization.id,
          workspaceId: currentWorkspace.id,
          createdBy: user.uid,
          title,
          value: numericValue,
          stage,
          dealType,
          nextStep,
          expectedCloseDate,
          accountId: resolvedAccountId,
          accountName: resolvedAccountName,
          contactId: contactId || null,
          contactName,
          assignedTo: assignedTo || null,
          notes,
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
        addToast('success', 'Deal created.');
      }
      setFormOpen(false);
    } catch (err) {
      addToast('error', err instanceof Error ? err.message : 'Unable to save deal.');
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!deleteTarget || !currentWorkspace || !currentOrganization || !user) return;
    setDeleting(true);
    try {
      const deletedId = deleteTarget.id;
      await deleteDeal(deletedId, currentWorkspace.id);
      await logActivity({
        userId: user.uid,
        workspaceId: currentWorkspace.id,
        organizationId: currentOrganization.id,
        action: 'crm.deal.deleted',
        entityType: 'crmDeal',
        entityId: deletedId,
        metadata: { title: deleteTarget.title },
      }).catch(() => {});
      setDeals((prev) => prev.filter((d) => d.id !== deletedId));
      setTasks((prev) =>
        prev.map((t) => (t.dealId === deletedId ? { ...t, dealId: null } : t))
      );
      if (detailDealId === deletedId) setDetailDealId(null);
      setDeleteTarget(null);
      addToast('info', 'Deal deleted.');
    } catch (err) {
      addToast('error', err instanceof Error ? err.message : 'Unable to delete deal.');
    } finally {
      setDeleting(false);
    }
  }

  function handleExportCsv() {
    downloadCsvFile(
      'craftline-deals.csv',
      ['Title', 'Account', 'Contact', `Value (${crmSettings.currency})`, 'Weighted Value', 'Stage', 'Probability %', 'Status', 'Type', 'Next Step', 'Expected Close', 'Assignee', 'Outcome Note'],
      filtered.map((d) => [
        d.title,
        d.accountName ?? '',
        d.contactName,
        d.value,
        Math.round(calculateWeightedDealValue(d, stages)),
        stageLabelMap[d.stage] ?? d.stage,
        getStageProbability(d.stage, stages),
        d.status,
        d.dealType ?? 'new_business',
        d.nextStep ?? '',
        d.expectedCloseDate,
        d.assignedTo ? memberLookup[d.assignedTo] ?? d.assignedTo : 'Unassigned',
        d.outcomeNote ?? '',
      ])
    );
  }

  if (loading) {
    return <LoadingScreen message="Loading deals…" />;
  }

  if (error) {
    return (
      <div className="flex flex-col gap-6">
        <CrmSubnav />
        <ErrorState
          title="Unable to load deals"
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
          <h1 className="text-2xl font-semibold tracking-tight text-cl-text-primary">Deals & Opportunities</h1>
          <p className="text-sm text-cl-text-secondary mt-1">
            Manage opportunities, probability-weighted forecasts, and closing milestones.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <CrmColumnPicker
            options={DEAL_COLUMNS}
            visibleColumns={visibleColumns}
            onToggle={toggleColumn}
          />
          {filtered.length > 0 && (
            <DocumentsButton onClick={handleExportCsv}>Export CSV</DocumentsButton>
          )}
          {can('records:create') && (
            <Button size="sm" icon={<Plus className="h-4 w-4" />} onClick={openCreate}>
              New deal
            </Button>
          )}
        </div>
      </div>

      <CrmSubnav />

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <Card padding="sm">
          <p className="text-xs text-cl-text-secondary">Open Pipeline</p>
          <p className="text-xl font-semibold text-cl-text-primary mt-0.5 tabular-nums">
            {fmtCurrency(forecastSummary.openTotal)}
          </p>
        </Card>
        <Card padding="sm">
          <p className="text-xs text-cl-text-secondary">Weighted Forecast</p>
          <p className="text-xl font-semibold text-cl-primary-deep mt-0.5 tabular-nums">
            {fmtCurrency(Math.round(forecastSummary.weightedTotal))}
          </p>
        </Card>
        <Card padding="sm">
          <p className="text-xs text-cl-text-secondary">Closed Won</p>
          <p className="text-xl font-semibold text-cl-success mt-0.5 tabular-nums">
            {fmtCurrency(forecastSummary.wonTotal)}
          </p>
        </Card>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-6 gap-3">
        <div className="sm:col-span-2">
          <Input
            placeholder="Search deals by title, account, or contact…"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
          />
        </div>
        <Select
          value={stageFilter}
          onChange={(e) => {
            setStageFilter(e.target.value);
            setPage(1);
          }}
          options={[
            { value: 'all', label: 'All stages' },
            ...stages.map((s) => ({ value: s.id, label: s.label })),
          ]}
        />
        <Select
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value);
            setPage(1);
          }}
          options={[
            { value: 'all', label: 'All statuses' },
            { value: 'open', label: 'Open' },
            { value: 'won', label: 'Won' },
            { value: 'lost', label: 'Lost' },
          ]}
        />
        <Select
          value={accountFilter}
          onChange={(e) => {
            setAccountFilter(e.target.value);
            setPage(1);
          }}
          options={[
            { value: 'all', label: 'All accounts' },
            ...accounts.map((a) => ({ value: a.id, label: a.name })),
          ]}
        />
        <Select
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value as 'updatedAt' | 'value_desc' | 'closeDate')}
          options={[
            { value: 'updatedAt', label: 'Sort: Recently updated' },
            { value: 'value_desc', label: 'Sort: Highest value' },
            { value: 'closeDate', label: 'Sort: Closing soonest' },
          ]}
        />
      </div>

      <Card padding="none">
        <CardContent className="pt-0">
          {paginated.length === 0 ? (
            <EmptyState
              icon={Briefcase}
              title="No deals found"
              description="Create a deal to track pipeline value and closing milestones."
              actionLabel={can('records:create') ? 'Create deal' : undefined}
              onAction={can('records:create') ? openCreate : undefined}
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="sticky top-0 z-10 border-b border-cl-border text-xs text-cl-text-secondary bg-cl-surface">
                  <tr>
                    <th className="px-4 py-3 font-medium">Deal</th>
                    {isVisible('account') && <th className="px-4 py-3 font-medium">Account</th>}
                    {isVisible('value') && <th className="px-4 py-3 font-medium text-right">Value (Weighted)</th>}
                    {isVisible('stage') && <th className="px-4 py-3 font-medium">Stage & Status</th>}
                    {isVisible('type') && <th className="px-4 py-3 font-medium">Type & Next Step</th>}
                    {isVisible('close') && <th className="px-4 py-3 font-medium">Close Date</th>}
                    <th className="px-4 py-3 font-medium text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-cl-border">
                  {paginated.map((deal) => {
                    const prob = getStageProbability(deal.stage, stages);
                    const weighted = Math.round(calculateWeightedDealValue(deal, stages));
                    const assigneeName = deal.assignedTo ? memberLookup[deal.assignedTo] : undefined;
                    return (
                      <tr key={deal.id} className="hover:bg-cl-primary-10/25 transition-colors">
                        <td className="px-4 py-3">
                          <button
                            type="button"
                            onClick={() => setDetailDealId(deal.id)}
                            className="text-left group cursor-pointer"
                          >
                            <p className="font-medium text-cl-text-primary group-hover:text-cl-primary-deep">
                              {deal.title}
                            </p>
                          </button>
                          <p className="text-xs text-cl-text-secondary">
                            {deal.contactName ? `Contact: ${deal.contactName}` : 'No linked contact'}
                            {assigneeName ? ` · ${assigneeName}` : ''}
                          </p>
                        </td>
                        {isVisible('account') && (
                          <td className="px-4 py-3">
                            {deal.accountId ? (
                              <Link
                                href={`${ROUTES.CRM.ACCOUNTS}?id=${deal.accountId}`}
                                className="inline-flex items-center gap-1 text-cl-primary-deep hover:underline font-medium"
                              >
                                <Building2 className="h-3.5 w-3.5" />
                                {deal.accountName || 'Account'}
                              </Link>
                            ) : (
                              <span className="text-cl-text-secondary">—</span>
                            )}
                          </td>
                        )}
                        {isVisible('value') && (
                          <td className="px-4 py-3 text-right tabular-nums">
                            <p className="font-medium text-cl-text-primary">{fmtCurrency(deal.value)}</p>
                            <p className="text-xs text-cl-text-secondary">
                              {prob}% · {fmtCurrency(weighted)}
                            </p>
                          </td>
                        )}
                        {isVisible('stage') && (
                          <td className="px-4 py-3">
                            <div className="flex items-center gap-1.5">
                              <Badge variant="primary">
                                {stageLabelMap[deal.stage] ?? deal.stage}
                              </Badge>
                              <Badge
                                variant={
                                  deal.status === 'won'
                                    ? 'success'
                                    : deal.status === 'lost'
                                      ? 'error'
                                      : 'default'
                                }
                                className="capitalize"
                              >
                                {deal.status}
                              </Badge>
                            </div>
                          </td>
                        )}
                        {isVisible('type') && (
                          <td className="px-4 py-3">
                            <p className="text-xs font-medium text-cl-text-primary capitalize">
                              {(deal.dealType ?? 'new_business').replace('_', ' ')}
                            </p>
                            <p className="text-xs text-cl-text-secondary truncate max-w-[180px]">
                              {deal.nextStep || '—'}
                            </p>
                          </td>
                        )}
                        {isVisible('close') && (
                          <td className="px-4 py-3 text-cl-text-secondary">
                            {deal.expectedCloseDate || '—'}
                          </td>
                        )}
                        <td className="px-4 py-3 text-right">
                          <div className="inline-flex items-center gap-1">
                            <Button
                              variant="ghost"
                              size="sm"
                              aria-label={`View ${deal.title}`}
                              onClick={() => setDetailDealId(deal.id)}
                            >
                              <Eye className="h-4 w-4" />
                            </Button>
                            {can('records:update') && (
                              <Button
                                variant="ghost"
                                size="sm"
                                aria-label={`Edit ${deal.title}`}
                                onClick={() => openEdit(deal)}
                              >
                                <Edit2 className="h-4 w-4" />
                              </Button>
                            )}
                            {can('records:delete') && (
                              <Button
                                variant="ghost"
                                size="sm"
                                aria-label={`Delete ${deal.title}`}
                                onClick={() => setDeleteTarget(deal)}
                              >
                                <Trash2 className="h-4 w-4 text-cl-error" />
                              </Button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      {totalPages > 1 && (
        <div className="flex items-center justify-between text-xs text-cl-text-secondary">
          <span>
            Page {safePage} of {totalPages} ({filtered.length} deals)
          </span>
          <div className="flex gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={safePage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              Previous
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={safePage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            >
              Next
            </Button>
          </div>
        </div>
      )}

      {/* Create / Edit Deal Modal */}
      <Dialog
        open={formOpen}
        onClose={() => !saving && setFormOpen(false)}
        title={editing ? 'Edit deal' : 'New deal'}
        maxWidth="lg"
      >
        <form onSubmit={handleSubmit} className="flex flex-col gap-3">
          <Input label="Deal title" value={title} onChange={(e) => setTitle(e.target.value)} required />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input
              label={`Value (${crmSettings.currency})`}
              type="number"
              min="0"
              step="1"
              value={value}
              onChange={(e) => setValue(e.target.value)}
              required
            />
            <Input
              label="Expected closing date"
              type="date"
              value={expectedCloseDate}
              onChange={(e) => setExpectedCloseDate(e.target.value)}
            />
            <Select
              label={editing ? 'Stage' : 'Initial stage'}
              value={stage}
              onChange={(e) => setStage(e.target.value as DealStage)}
              options={stages.map((s) => ({
                value: s.id,
                label: `${s.label} (${s.probability ?? getStageProbability(s.id)}%)`,
                disabled: editing
                  ? s.id !== editing.stage && !isValidStageTransition(editing.stage, s.id)
                  : false,
              }))}
            />
            <Select
              label="Opportunity type"
              value={dealType}
              onChange={(e) => setDealType(e.target.value as DealType)}
              options={DEAL_TYPES}
            />
            <Select
              label="Account"
              value={accountId}
              onChange={(e) => setAccountId(e.target.value)}
              placeholder="None"
              options={accounts.map((a) => ({ value: a.id, label: a.name }))}
            />
            <Select
              label="Associated contact"
              value={contactId}
              onChange={(e) => setContactId(e.target.value)}
              placeholder="None"
              options={contacts.map((c) => ({ value: c.id, label: c.fullName }))}
            />
            <Select
              label="Assigned employee"
              value={assignedTo}
              onChange={(e) => setAssignedTo(e.target.value)}
              placeholder="Unassigned"
              options={members.map((m) => ({
                value: m.userId,
                label: m.displayName || m.email,
              }))}
            />
            <Input
              label="Next step"
              placeholder="e.g. Executive sponsor call"
              value={nextStep}
              onChange={(e) => setNextStep(e.target.value)}
            />
          </div>
          {editing && editing.stage !== stage && (stage === 'won' || stage === 'lost') && (
            <Input
              label={stage === 'won' ? 'Win reason / closing note' : 'Loss reason'}
              placeholder={
                stage === 'won'
                  ? 'e.g. Multi-year enterprise sign-off'
                  : 'e.g. Budget deferred until Q3'
              }
              value={outcomeNote}
              onChange={(e) => setOutcomeNote(e.target.value)}
            />
          )}
          <Textarea label="Deal notes" value={notes} onChange={(e) => setNotes(e.target.value)} />
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setFormOpen(false)} disabled={saving}>
              Cancel
            </Button>
            <Button type="submit" loading={saving}>
              {editing ? 'Save changes' : 'Create deal'}
            </Button>
          </div>
        </form>
      </Dialog>

      {/* Deal 360° Sheet */}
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
                      onClick={() => void handleStagePathClick(detailDeal, s.id)}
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
                <dt className="text-cl-text-secondary">Weighted Value</dt>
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
                <dd className="mt-0.5">
                  {detailDeal.contactId ? (
                    <Link
                      href={`${ROUTES.CRM.CONTACTS}?id=${detailDeal.contactId}`}
                      className="text-cl-primary-deep hover:underline font-medium"
                    >
                      {detailDeal.contactName}
                    </Link>
                  ) : (
                    <span className="text-cl-text-primary">Unlinked</span>
                  )}
                </dd>
              </div>
              <div>
                <dt className="text-cl-text-secondary">Assigned</dt>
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

            {linkedTasks.length > 0 && (
              <div className="border-t border-cl-border pt-3">
                <p className="text-xs font-medium text-cl-text-secondary mb-2">
                  Linked Tasks ({linkedTasks.length})
                </p>
                <ul className="space-y-1.5">
                  {linkedTasks.map((t) => (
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

      <Dialog
        open={Boolean(deleteTarget)}
        onClose={() => !deleting && setDeleteTarget(null)}
        title="Delete deal?"
        description={
          deleteTarget
            ? `Delete "${deleteTarget.title}"? Linked follow-up tasks will remain in your task queue unlinked.`
            : undefined
        }
      >
        <div className="flex justify-end gap-2 pt-2">
          <Button variant="outline" onClick={() => setDeleteTarget(null)} disabled={deleting}>
            Cancel
          </Button>
          <Button variant="danger" loading={deleting} onClick={() => void handleDelete()}>
            Delete deal
          </Button>
        </div>
      </Dialog>
    </div>
  );
}

export default function CrmDealsPage() {
  return (
    <CrmModuleGuard>
      <Suspense fallback={<LoadingScreen message="Loading deals…" />}>
        <DealsInner />
      </Suspense>
    </CrmModuleGuard>
  );
}
