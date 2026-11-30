'use client';

import { Suspense, useEffect, useMemo, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { AlertTriangle, CheckCircle2, Edit2, Eye, LifeBuoy, Plus, Trash2 } from 'lucide-react';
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
  CRM_TICKET_CATEGORIES,
  CRM_TICKET_CHANNELS,
  CRM_TICKET_STATUSES,
  isTicketSlaBreached,
  type CrmInteraction,
  type CrmTicket,
  type CrmTicketCategory,
  type CrmTicketChannel,
  type CrmTicketPriority,
  type CrmTicketStatus,
} from '@/lib/types/crm';
import {
  createTicket,
  deleteTicket,
  updateTicket,
} from '@/lib/services/crm-tickets-service';
import { getEntityInteractions } from '@/lib/services/crm-interactions-service';
import { recordCrmActivity } from '@/lib/services/crm-activities-service';
import { createNotification } from '@/lib/services/notification-service';
import { logActivity } from '@/lib/services/activity-service';
import { validateTicketInput } from '@/lib/utils/crm-validation';
import { downloadCsvFile } from '@/lib/utils/csv';
import { formatDateTime } from '@/lib/utils/format';

const PAGE_SIZE = 10;

const TICKET_COLUMNS = [
  { id: 'subject', label: 'Case # & Subject', alwaysVisible: true },
  { id: 'customer', label: 'Account & Contact' },
  { id: 'priority', label: 'Priority & SLA' },
  { id: 'category', label: 'Category & Channel' },
  { id: 'status', label: 'Status' },
  { id: 'owner', label: 'Assignee' },
];

function SupportCasesInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user } = useAuth();
  const { currentWorkspace, currentOrganization } = useWorkspace();
  const { can, isAdminOrAbove } = usePermissions();
  const { addToast } = useToast();
  const {
    tickets,
    accounts,
    contacts,
    deals,
    members,
    crmSettings,
    loading,
    error,
    refreshCrmData,
    setTickets,
  } = useCrmData();

  const { visibleColumns, toggleColumn, isVisible } = useColumnVisibility(
    'craftline-crm-tickets-cols-v1',
    TICKET_COLUMNS,
    ['subject', 'customer', 'priority', 'category', 'status']
  );

  const [viewMode, setViewMode] = useState<'table' | 'board'>('table');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [priorityFilter, setPriorityFilter] = useState('all');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [page, setPage] = useState(1);

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<CrmTicket | null>(null);
  const [selectedTicketId, setSelectedTicketId] = useState<string | null>(null);
  const [dismissedQpId, setDismissedQpId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<CrmTicket | null>(null);
  const [deleting, setDeleting] = useState(false);

  const [subject, setSubject] = useState('');
  const [description, setDescription] = useState('');
  const [priority, setPriority] = useState<CrmTicketPriority>('medium');
  const [status, setStatus] = useState<CrmTicketStatus>('new');
  const [category, setCategory] = useState<CrmTicketCategory>('technical');
  const [channel, setChannel] = useState<CrmTicketChannel>('email');
  const [accountId, setAccountId] = useState('');
  const [contactId, setContactId] = useState('');
  const [dealId, setDealId] = useState('');
  const [assignedTo, setAssignedTo] = useState('');
  const [resolutionSummary, setResolutionSummary] = useState('');
  const [tagsInput, setTagsInput] = useState('');
  const [saving, setSaving] = useState(false);

  const [interactionFetch, setInteractionFetch] = useState<{
    targetId: string | null;
    items: CrmInteraction[];
  }>({ targetId: null, items: [] });

  const qpId = searchParams.get('id');
  const qpNew = searchParams.get('new');
  const qpAccountId = searchParams.get('accountId') ?? '';
  const qpContactId = searchParams.get('contactId') ?? '';

  const detailTicketId = useMemo(
    () =>
      selectedTicketId ??
      (qpId && dismissedQpId !== qpId && tickets.some((t) => t.id === qpId) ? qpId : null),
    [selectedTicketId, qpId, dismissedQpId, tickets]
  );

  function setDetailTicketId(id: string | null) {
    setSelectedTicketId(id);
    if (id === null && qpId) {
      setDismissedQpId(qpId);
    }
  }

  useEffect(() => {
    if (qpNew === '1' && can('records:create')) {
      openCreate(qpAccountId, qpContactId);
      router.replace(ROUTES.CRM.SUPPORT);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [qpNew]);

  const memberLookup = useMemo(() => {
    const map: Record<string, string> = {};
    for (const m of members) map[m.userId] = m.displayName || m.email;
    return map;
  }, [members]);

  const detailTicket = useMemo(
    () => tickets.find((t) => t.id === detailTicketId) ?? null,
    [tickets, detailTicketId]
  );

  const detailInteractions = useMemo(
    () => (detailTicketId && interactionFetch.targetId === detailTicketId ? interactionFetch.items : []),
    [detailTicketId, interactionFetch]
  );
  const loadingInteractions = Boolean(detailTicketId) && interactionFetch.targetId !== detailTicketId;

  useEffect(() => {
    if (!currentWorkspace?.id || !detailTicketId) return;
    let active = true;
    const targetId = detailTicketId;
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
  }, [currentWorkspace?.id, detailTicketId]);

  const summaryStats = useMemo(() => {
    const open = tickets.filter((t) => t.status !== 'resolved' && t.status !== 'closed');
    const breached = open.filter((t) => isTicketSlaBreached(t));
    const urgent = open.filter((t) => t.priority === 'urgent' || t.priority === 'high');
    const resolved = tickets.filter((t) => t.status === 'resolved' || t.status === 'closed');
    return { open: open.length, breached: breached.length, urgent: urgent.length, resolved: resolved.length };
  }, [tickets]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return tickets.filter((t) => {
      if (statusFilter !== 'all' && t.status !== statusFilter) return false;
      if (priorityFilter !== 'all' && t.priority !== priorityFilter) return false;
      if (categoryFilter !== 'all' && t.category !== categoryFilter) return false;
      if (!q) return true;
      return (
        t.subject.toLowerCase().includes(q) ||
        t.ticketNumber.toLowerCase().includes(q) ||
        t.accountName.toLowerCase().includes(q) ||
        t.contactName.toLowerCase().includes(q)
      );
    });
  }, [tickets, search, statusFilter, priorityFilter, categoryFilter]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const paginated = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return filtered.slice(start, start + PAGE_SIZE);
  }, [filtered, safePage]);

  function openCreate(prefillAccId = '', prefillConId = '') {
    setEditing(null);
    setSubject('');
    setDescription('');
    setPriority('medium');
    setStatus('new');
    setCategory('technical');
    setChannel('email');
    setAccountId(prefillAccId);
    setContactId(prefillConId);
    setDealId('');
    setAssignedTo('');
    setResolutionSummary('');
    setTagsInput('');
    setFormOpen(true);
  }

  function openEdit(ticket: CrmTicket) {
    setEditing(ticket);
    setSubject(ticket.subject);
    setDescription(ticket.description);
    setPriority(ticket.priority);
    setStatus(ticket.status);
    setCategory(ticket.category);
    setChannel(ticket.channel);
    setAccountId(ticket.accountId ?? '');
    setContactId(ticket.contactId ?? '');
    setDealId(ticket.dealId ?? '');
    setAssignedTo(ticket.assignedTo ?? '');
    setResolutionSummary(ticket.resolutionSummary);
    setTagsInput(ticket.tags.join(', '));
    setFormOpen(true);
  }

  async function handleStatusTransition(ticket: CrmTicket, nextStatus: CrmTicketStatus) {
    if (!user || !currentWorkspace || !currentOrganization || !can('records:update')) return;
    try {
      await updateTicket(ticket.id, { status: nextStatus });
      await recordCrmActivity({
        organizationId: currentOrganization.id,
        workspaceId: currentWorkspace.id,
        activityType: 'ticket_update',
        entityType: 'ticket',
        entityId: ticket.id,
        entityName: `${ticket.ticketNumber}: ${ticket.subject}`,
        subject: `Case ${ticket.ticketNumber} moved to ${nextStatus.replace('_', ' ')}`,
        actorId: user.uid,
        actorName: memberLookup[user.uid] ?? user.email ?? 'Member',
      }).catch(() => {});

      setTickets((prev) =>
        prev.map((t) =>
          t.id === ticket.id
            ? {
                ...t,
                status: nextStatus,
                resolvedAt:
                  nextStatus === 'resolved' || nextStatus === 'closed' ? new Date() : null,
                updatedAt: new Date(),
              }
            : t
        )
      );
      addToast('success', `${ticket.ticketNumber} updated to ${nextStatus.replace('_', ' ')}.`);
    } catch (err) {
      addToast('error', err instanceof Error ? err.message : 'Unable to update case status.');
    }
  }

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    if (!user || !currentWorkspace || !currentOrganization) return;

    const check = validateTicketInput({ subject, description });
    if (!check.valid) {
      addToast('error', check.error ?? 'Invalid support case details.');
      return;
    }

    const linkedAcc = accounts.find((a) => a.id === accountId);
    const linkedCon = contacts.find((c) => c.id === contactId);
    const tags = tagsInput
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean);

    setSaving(true);
    try {
      if (editing) {
        await updateTicket(editing.id, {
          subject,
          description,
          priority,
          status,
          category,
          channel,
          accountId: accountId || null,
          accountName: linkedAcc?.name ?? '',
          contactId: contactId || null,
          contactName: linkedCon?.fullName ?? '',
          dealId: dealId || null,
          assignedTo: assignedTo || null,
          resolutionSummary,
          tags,
        });
        await logActivity({
          userId: user.uid,
          workspaceId: currentWorkspace.id,
          organizationId: currentOrganization.id,
          action: 'crm.ticket.updated',
          entityType: 'crmTicket',
          entityId: editing.id,
          metadata: { ticketNumber: editing.ticketNumber, status },
        }).catch(() => {});

        setTickets((prev) =>
          prev.map((t) =>
            t.id === editing.id
              ? {
                  ...t,
                  subject: subject.trim(),
                  description: description.trim(),
                  priority,
                  status,
                  category,
                  channel,
                  accountId: accountId || null,
                  accountName: linkedAcc?.name ?? '',
                  contactId: contactId || null,
                  contactName: linkedCon?.fullName ?? '',
                  dealId: dealId || null,
                  assignedTo: assignedTo || null,
                  resolutionSummary: resolutionSummary.trim(),
                  tags,
                  resolvedAt: status === 'resolved' || status === 'closed' ? new Date() : null,
                  updatedAt: new Date(),
                }
              : t
          )
        );
        addToast('success', `Case ${editing.ticketNumber} updated.`);
      } else {
        const created = await createTicket({
          organizationId: currentOrganization.id,
          workspaceId: currentWorkspace.id,
          createdBy: user.uid,
          subject,
          description,
          priority,
          status,
          category,
          channel,
          accountId: accountId || null,
          accountName: linkedAcc?.name ?? '',
          contactId: contactId || null,
          contactName: linkedCon?.fullName ?? '',
          dealId: dealId || null,
          assignedTo: assignedTo || null,
          tags,
          slaHours: crmSettings.slaHours,
        });

        await Promise.all([
          logActivity({
            userId: user.uid,
            workspaceId: currentWorkspace.id,
            organizationId: currentOrganization.id,
            action: 'crm.ticket.created',
            entityType: 'crmTicket',
            entityId: created.id,
            metadata: { ticketNumber: created.ticketNumber, priority: created.priority },
          }).catch(() => {}),
          recordCrmActivity({
            organizationId: currentOrganization.id,
            workspaceId: currentWorkspace.id,
            activityType: 'ticket_update',
            entityType: 'ticket',
            entityId: created.id,
            entityName: `${created.ticketNumber}: ${created.subject}`,
            subject: `Support case opened: ${created.ticketNumber}`,
            actorId: user.uid,
            actorName: memberLookup[user.uid] ?? user.email ?? 'Member',
          }).catch(() => {}),
        ]);

        if (isAdminOrAbove && created.assignedTo && created.assignedTo !== user.uid) {
          await createNotification({
            userId: created.assignedTo,
            workspaceId: currentWorkspace.id,
            organizationId: currentOrganization.id,
            type: created.priority === 'urgent' ? 'warning' : 'info',
            title: `Assigned ${created.ticketNumber}: ${created.subject}`,
            message: `Priority: ${created.priority}. Channel: ${created.channel}.`,
            actionUrl: `${ROUTES.CRM.SUPPORT}?id=${created.id}`,
          }).catch(() => {});
        }

        setTickets((prev) => [created, ...prev]);
        addToast('success', `Case ${created.ticketNumber} created.`);
      }
      setFormOpen(false);
    } catch (err) {
      addToast('error', err instanceof Error ? err.message : 'Unable to save case.');
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!deleteTarget || !user || !currentWorkspace || !currentOrganization) return;
    setDeleting(true);
    try {
      await deleteTicket(deleteTarget.id);
      await logActivity({
        userId: user.uid,
        workspaceId: currentWorkspace.id,
        organizationId: currentOrganization.id,
        action: 'crm.ticket.deleted',
        entityType: 'crmTicket',
        entityId: deleteTarget.id,
        metadata: { ticketNumber: deleteTarget.ticketNumber },
      }).catch(() => {});
      setTickets((prev) => prev.filter((t) => t.id !== deleteTarget.id));
      if (detailTicketId === deleteTarget.id) setDetailTicketId(null);
      setDeleteTarget(null);
      addToast('info', 'Support case deleted.');
    } catch (err) {
      addToast('error', err instanceof Error ? err.message : 'Unable to delete case.');
    } finally {
      setDeleting(false);
    }
  }

  function handleExportCsv() {
    downloadCsvFile(
      'craftline-support-cases.csv',
      ['Case #', 'Subject', 'Status', 'Priority', 'Category', 'Channel', 'Account', 'Contact', 'SLA Due', 'Assignee'],
      filtered.map((t) => [
        t.ticketNumber,
        t.subject,
        t.status,
        t.priority,
        t.category,
        t.channel,
        t.accountName,
        t.contactName,
        t.slaDueAt ? t.slaDueAt.toISOString() : '',
        t.assignedTo ? memberLookup[t.assignedTo] ?? t.assignedTo : 'Unassigned',
      ])
    );
  }

  if (loading) {
    return <LoadingScreen message="Loading support cases…" />;
  }

  if (error) {
    return (
      <div className="flex flex-col gap-6">
        <CrmSubnav />
        <ErrorState
          title="Unable to load support cases"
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
            Service & Support Cases
          </h1>
          <p className="text-sm text-cl-text-secondary mt-1">
            Track customer issues, SLA targets, case assignments, and resolution threads.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div className="inline-flex rounded-[var(--cl-radius-md)] border border-cl-border bg-cl-surface p-0.5 text-xs">
            <button
              type="button"
              onClick={() => setViewMode('table')}
              className={`px-2.5 py-1 rounded-[var(--cl-radius-sm)] font-medium cursor-pointer ${
                viewMode === 'table' ? 'bg-cl-primary-10 text-cl-primary-deep' : 'text-cl-text-secondary'
              }`}
            >
              Table
            </button>
            <button
              type="button"
              onClick={() => setViewMode('board')}
              className={`px-2.5 py-1 rounded-[var(--cl-radius-sm)] font-medium cursor-pointer ${
                viewMode === 'board' ? 'bg-cl-primary-10 text-cl-primary-deep' : 'text-cl-text-secondary'
              }`}
            >
              Queue Board
            </button>
          </div>
          {viewMode === 'table' && (
            <CrmColumnPicker
              options={TICKET_COLUMNS}
              visibleColumns={visibleColumns}
              onToggle={toggleColumn}
            />
          )}
          {filtered.length > 0 && (
            <DocumentsButton onClick={handleExportCsv}>Export CSV</DocumentsButton>
          )}
          {can('records:create') && (
            <Button size="sm" icon={<Plus className="h-4 w-4" />} onClick={() => openCreate()}>
              New case
            </Button>
          )}
        </div>
      </div>

      <CrmSubnav />

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <Card padding="sm">
          <p className="text-xs text-cl-text-secondary">Open Cases</p>
          <p className="text-xl font-semibold text-cl-text-primary mt-0.5 tabular-nums">{summaryStats.open}</p>
        </Card>
        <Card padding="sm">
          <p className="text-xs text-cl-text-secondary">High / Urgent</p>
          <p className="text-xl font-semibold text-cl-warning mt-0.5 tabular-nums">{summaryStats.urgent}</p>
        </Card>
        <Card padding="sm">
          <p className="text-xs text-cl-text-secondary">SLA Breached</p>
          <p className="text-xl font-semibold text-cl-error mt-0.5 tabular-nums">{summaryStats.breached}</p>
        </Card>
        <Card padding="sm">
          <p className="text-xs text-cl-text-secondary">Resolved / Closed</p>
          <p className="text-xl font-semibold text-cl-success mt-0.5 tabular-nums">{summaryStats.resolved}</p>
        </Card>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-5 gap-3">
        <div className="sm:col-span-2">
          <Input
            placeholder="Search case #, subject, account, contact…"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
          />
        </div>
        <Select
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value);
            setPage(1);
          }}
          options={[{ value: 'all', label: 'All statuses' }, ...CRM_TICKET_STATUSES]}
        />
        <Select
          value={priorityFilter}
          onChange={(e) => {
            setPriorityFilter(e.target.value);
            setPage(1);
          }}
          options={[
            { value: 'all', label: 'All priorities' },
            { value: 'urgent', label: 'Urgent' },
            { value: 'high', label: 'High' },
            { value: 'medium', label: 'Medium' },
            { value: 'low', label: 'Low' },
          ]}
        />
        <Select
          value={categoryFilter}
          onChange={(e) => {
            setCategoryFilter(e.target.value);
            setPage(1);
          }}
          options={[{ value: 'all', label: 'All categories' }, ...CRM_TICKET_CATEGORIES]}
        />
      </div>

      {viewMode === 'board' ? (
        <div className="flex gap-4 overflow-x-auto pb-4">
          {CRM_TICKET_STATUSES.map((col) => {
            const colTickets = filtered.filter((t) => t.status === col.value);
            return (
              <div
                key={col.value}
                className="w-72 shrink-0 flex flex-col gap-3 rounded-[var(--cl-radius-lg)] border border-cl-border bg-cl-surface p-3"
              >
                <div className="flex items-center justify-between pb-2 border-b border-cl-border">
                  <span className="text-sm font-semibold text-cl-text-primary">{col.label}</span>
                  <Badge variant="default">{colTickets.length}</Badge>
                </div>
                <div className="flex flex-col gap-2 min-h-[100px]">
                  {colTickets.length === 0 ? (
                    <p className="text-xs text-cl-text-secondary py-6 text-center">No cases</p>
                  ) : (
                    colTickets.map((t) => {
                      const breached = isTicketSlaBreached(t);
                      return (
                        <Card key={t.id} padding="sm" className="bg-cl-bg/40">
                          <div className="flex items-center justify-between gap-2 text-[11px] font-mono text-cl-text-secondary">
                            <span>{t.ticketNumber}</span>
                            <Badge
                              variant={
                                t.priority === 'urgent'
                                  ? 'error'
                                  : t.priority === 'high'
                                    ? 'warning'
                                    : 'default'
                              }
                              className="capitalize"
                            >
                              {t.priority}
                            </Badge>
                          </div>
                          <button
                            type="button"
                            onClick={() => setDetailTicketId(t.id)}
                            className="text-left w-full mt-1 cursor-pointer"
                          >
                            <p className="text-sm font-medium text-cl-text-primary hover:text-cl-primary-deep line-clamp-2">
                              {t.subject}
                            </p>
                          </button>
                          {(t.accountName || t.contactName) && (
                            <p className="text-xs text-cl-text-secondary mt-1 truncate">
                              {t.accountName || t.contactName}
                            </p>
                          )}
                          {breached && (
                            <p className="text-[11px] text-cl-error font-medium mt-1 flex items-center gap-1">
                              <AlertTriangle className="h-3 w-3" /> SLA Breached
                            </p>
                          )}
                        </Card>
                      );
                    })
                  )}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <Card padding="none">
          <CardContent className="pt-0">
            {paginated.length === 0 ? (
              <EmptyState
                icon={LifeBuoy}
                title="No support cases found"
                description="Create a case to track customer issues, SLAs, and resolution notes."
                actionLabel={can('records:create') ? 'Create case' : undefined}
                onAction={can('records:create') ? () => openCreate() : undefined}
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead className="sticky top-0 z-10 border-b border-cl-border text-xs text-cl-text-secondary bg-cl-surface">
                    <tr>
                      <th className="px-4 py-3 font-medium">Case</th>
                      {isVisible('customer') && <th className="px-4 py-3 font-medium">Account & Contact</th>}
                      {isVisible('priority') && <th className="px-4 py-3 font-medium">Priority & SLA</th>}
                      {isVisible('category') && <th className="px-4 py-3 font-medium">Category & Channel</th>}
                      {isVisible('status') && <th className="px-4 py-3 font-medium">Status</th>}
                      {isVisible('owner') && <th className="px-4 py-3 font-medium">Assignee</th>}
                      <th className="px-4 py-3 font-medium text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-cl-border">
                    {paginated.map((t) => {
                      const breached = isTicketSlaBreached(t);
                      const assignee = t.assignedTo ? memberLookup[t.assignedTo] : undefined;
                      return (
                        <tr key={t.id} className="hover:bg-cl-primary-10/25 transition-colors">
                          <td className="px-4 py-3">
                            <button
                              type="button"
                              onClick={() => setDetailTicketId(t.id)}
                              className="text-left group cursor-pointer"
                            >
                              <p className="text-[11px] font-mono text-cl-text-secondary">{t.ticketNumber}</p>
                              <p className="font-medium text-cl-text-primary group-hover:text-cl-primary-deep">
                                {t.subject}
                              </p>
                            </button>
                          </td>
                          {isVisible('customer') && (
                            <td className="px-4 py-3">
                              <p className="text-cl-text-primary">{t.accountName || '—'}</p>
                              <p className="text-xs text-cl-text-secondary">{t.contactName || '—'}</p>
                            </td>
                          )}
                          {isVisible('priority') && (
                            <td className="px-4 py-3">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <Badge
                                  variant={
                                    t.priority === 'urgent'
                                      ? 'error'
                                      : t.priority === 'high'
                                        ? 'warning'
                                        : 'default'
                                  }
                                  className="capitalize"
                                >
                                  {t.priority}
                                </Badge>
                                {breached && <Badge variant="error">SLA Breach</Badge>}
                              </div>
                            </td>
                          )}
                          {isVisible('category') && (
                            <td className="px-4 py-3">
                              <p className="text-cl-text-primary capitalize">{t.category.replace('_', ' ')}</p>
                              <p className="text-xs text-cl-text-secondary capitalize">{t.channel}</p>
                            </td>
                          )}
                          {isVisible('status') && (
                            <td className="px-4 py-3">
                              {can('records:update') ? (
                                <Select
                                  aria-label={`Status for ${t.ticketNumber}`}
                                  value={t.status}
                                  onChange={(e) =>
                                    void handleStatusTransition(t, e.target.value as CrmTicketStatus)
                                  }
                                  options={CRM_TICKET_STATUSES}
                                  className="h-8 text-xs w-40"
                                />
                              ) : (
                                <Badge variant="primary" className="capitalize">
                                  {t.status.replace('_', ' ')}
                                </Badge>
                              )}
                            </td>
                          )}
                          {isVisible('owner') && (
                            <td className="px-4 py-3 text-xs text-cl-text-secondary">
                              {assignee ?? 'Unassigned'}
                            </td>
                          )}
                          <td className="px-4 py-3 text-right">
                            <div className="inline-flex items-center gap-1">
                              <Button
                                variant="ghost"
                                size="sm"
                                aria-label={`View ${t.ticketNumber}`}
                                onClick={() => setDetailTicketId(t.id)}
                              >
                                <Eye className="h-4 w-4" />
                              </Button>
                              {can('records:update') && (
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  aria-label={`Edit ${t.ticketNumber}`}
                                  onClick={() => openEdit(t)}
                                >
                                  <Edit2 className="h-4 w-4" />
                                </Button>
                              )}
                              {can('records:delete') && (
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  aria-label={`Delete ${t.ticketNumber}`}
                                  onClick={() => setDeleteTarget(t)}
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
      )}

      {viewMode === 'table' && totalPages > 1 && (
        <div className="flex items-center justify-between text-xs text-cl-text-secondary">
          <span>
            Page {safePage} of {totalPages} ({filtered.length} cases)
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

      {/* Create / Edit Case Modal */}
      <Dialog
        open={formOpen}
        onClose={() => !saving && setFormOpen(false)}
        title={editing ? `Edit ${editing.ticketNumber}` : 'New support case'}
        maxWidth="lg"
      >
        <form onSubmit={handleSave} className="flex flex-col gap-3">
          <Input label="Subject" value={subject} onChange={(e) => setSubject(e.target.value)} required />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Select
              label="Status"
              value={status}
              onChange={(e) => setStatus(e.target.value as CrmTicketStatus)}
              options={CRM_TICKET_STATUSES}
            />
            <Select
              label="Priority"
              value={priority}
              onChange={(e) => setPriority(e.target.value as CrmTicketPriority)}
              options={[
                { value: 'low', label: 'Low' },
                { value: 'medium', label: 'Medium' },
                { value: 'high', label: 'High' },
                { value: 'urgent', label: 'Urgent' },
              ]}
            />
            <Select
              label="Category"
              value={category}
              onChange={(e) => setCategory(e.target.value as CrmTicketCategory)}
              options={CRM_TICKET_CATEGORIES}
            />
            <Select
              label="Channel"
              value={channel}
              onChange={(e) => setChannel(e.target.value as CrmTicketChannel)}
              options={CRM_TICKET_CHANNELS}
            />
            <Select
              label="Account"
              value={accountId}
              onChange={(e) => setAccountId(e.target.value)}
              placeholder="None"
              options={accounts.map((a) => ({ value: a.id, label: a.name }))}
            />
            <Select
              label="Contact"
              value={contactId}
              onChange={(e) => setContactId(e.target.value)}
              placeholder="None"
              options={contacts.map((c) => ({ value: c.id, label: c.fullName }))}
            />
            <Select
              label="Related deal"
              value={dealId}
              onChange={(e) => setDealId(e.target.value)}
              placeholder="None"
              options={deals.map((d) => ({ value: d.id, label: d.title }))}
            />
            <Select
              label="Assigned agent"
              value={assignedTo}
              onChange={(e) => setAssignedTo(e.target.value)}
              placeholder="Unassigned"
              options={members.map((m) => ({
                value: m.userId,
                label: m.displayName || m.email,
              }))}
            />
          </div>
          <Textarea label="Description" value={description} onChange={(e) => setDescription(e.target.value)} />
          {(status === 'resolved' || status === 'closed') && (
            <Textarea
              label="Resolution summary"
              placeholder="Document root cause and customer resolution…"
              value={resolutionSummary}
              onChange={(e) => setResolutionSummary(e.target.value)}
            />
          )}
          <Input
            label="Tags (comma separated)"
            value={tagsInput}
            onChange={(e) => setTagsInput(e.target.value)}
          />
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setFormOpen(false)} disabled={saving}>
              Cancel
            </Button>
            <Button type="submit" loading={saving}>
              {editing ? 'Save case' : 'Create case'}
            </Button>
          </div>
        </form>
      </Dialog>

      {/* Case 360° Sheet */}
      <Sheet
        open={Boolean(detailTicket)}
        onClose={() => setDetailTicketId(null)}
        title={detailTicket ? `${detailTicket.ticketNumber}: ${detailTicket.subject}` : 'Case details'}
        description={
          detailTicket
            ? `${detailTicket.priority.toUpperCase()} · ${detailTicket.category.replace('_', ' ')} · ${detailTicket.channel}`
            : undefined
        }
      >
        {detailTicket && (
          <div className="flex flex-col gap-5">
            {can('records:update') && (
              <div className="flex flex-wrap gap-1.5">
                {CRM_TICKET_STATUSES.map((st) => {
                  const active = detailTicket.status === st.value;
                  return (
                    <button
                      key={st.value}
                      type="button"
                      onClick={() => void handleStatusTransition(detailTicket, st.value)}
                      className={`h-7 px-2.5 rounded-full text-xs font-medium border transition-colors cursor-pointer ${
                        active
                          ? 'bg-cl-primary-solid text-white border-cl-primary-solid'
                          : 'border-cl-border bg-cl-bg text-cl-text-secondary hover:text-cl-text-primary'
                      }`}
                    >
                      {st.label}
                    </button>
                  );
                })}
              </div>
            )}

            <dl className="grid grid-cols-2 gap-2 text-xs border-b border-cl-border pb-3">
              <div>
                <dt className="text-cl-text-secondary">Account</dt>
                <dd className="mt-0.5">
                  {detailTicket.accountId ? (
                    <Link
                      href={`${ROUTES.CRM.ACCOUNTS}?id=${detailTicket.accountId}`}
                      className="text-cl-primary-deep hover:underline font-medium"
                    >
                      {detailTicket.accountName || 'Account'}
                    </Link>
                  ) : (
                    <span className="text-cl-text-primary">—</span>
                  )}
                </dd>
              </div>
              <div>
                <dt className="text-cl-text-secondary">Contact</dt>
                <dd className="mt-0.5">
                  {detailTicket.contactId ? (
                    <Link
                      href={`${ROUTES.CRM.CONTACTS}?id=${detailTicket.contactId}`}
                      className="text-cl-primary-deep hover:underline font-medium"
                    >
                      {detailTicket.contactName}
                    </Link>
                  ) : (
                    <span className="text-cl-text-primary">—</span>
                  )}
                </dd>
              </div>
              <div>
                <dt className="text-cl-text-secondary">SLA Target</dt>
                <dd
                  className={`mt-0.5 font-medium ${
                    isTicketSlaBreached(detailTicket) ? 'text-cl-error' : 'text-cl-text-primary'
                  }`}
                >
                  {detailTicket.slaDueAt ? formatDateTime(detailTicket.slaDueAt) : '—'}
                </dd>
              </div>
              <div>
                <dt className="text-cl-text-secondary">Assigned Agent</dt>
                <dd className="text-cl-text-primary mt-0.5">
                  {detailTicket.assignedTo
                    ? memberLookup[detailTicket.assignedTo] ?? 'Member'
                    : 'Unassigned'}
                </dd>
              </div>
            </dl>

            {detailTicket.description && (
              <div>
                <p className="text-xs font-medium text-cl-text-secondary mb-1">Description</p>
                <p className="text-sm text-cl-text-primary whitespace-pre-wrap">
                  {detailTicket.description}
                </p>
              </div>
            )}

            {detailTicket.resolutionSummary && (
              <div className="p-3 rounded-[var(--cl-radius-md)] border border-cl-success/30 bg-cl-success-10 text-xs">
                <p className="font-semibold text-cl-success flex items-center gap-1.5 mb-1">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Resolution Summary
                </p>
                <p className="text-cl-text-primary whitespace-pre-wrap">
                  {detailTicket.resolutionSummary}
                </p>
              </div>
            )}

            <div className="border-t border-cl-border pt-3">
              <p className="text-xs font-medium text-cl-text-secondary mb-2">Case Activity & Notes</p>
              <InteractionPanel
                entityType="ticket"
                entityId={detailTicket.id}
                entityName={`${detailTicket.ticketNumber}: ${detailTicket.subject}`}
                interactions={detailInteractions}
                memberLookup={memberLookup}
                loading={loadingInteractions}
                onRecorded={(created) =>
                  setInteractionFetch((prev) => ({
                    targetId: detailTicket.id,
                    items:
                      prev.targetId === detailTicket.id ? [created, ...prev.items] : [created],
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
        title="Delete support case?"
        description={
          deleteTarget
            ? `Permanently delete ${deleteTarget.ticketNumber} ("${deleteTarget.subject}")?`
            : undefined
        }
      >
        <div className="flex justify-end gap-2 pt-2">
          <Button variant="outline" onClick={() => setDeleteTarget(null)} disabled={deleting}>
            Cancel
          </Button>
          <Button variant="danger" loading={deleting} onClick={() => void handleDelete()}>
            Delete case
          </Button>
        </div>
      </Dialog>
    </div>
  );
}

export default function CrmSupportPage() {
  return (
    <CrmModuleGuard>
      <Suspense fallback={<LoadingScreen message="Loading support cases…" />}>
        <SupportCasesInner />
      </Suspense>
    </CrmModuleGuard>
  );
}
