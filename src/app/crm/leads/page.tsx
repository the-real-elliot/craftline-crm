'use client';

import { Suspense, useEffect, useMemo, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { ArrowRightCircle, Eye, Pencil, Plus, Trash2, UserCheck } from 'lucide-react';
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
  CRM_SOURCES,
  calculateLeadScore,
  formatCrmCurrency,
  type CrmInteraction,
  type CrmLead,
  type CrmLeadRating,
  type CrmLeadStatus,
  type CrmSource,
} from '@/lib/types/crm';
import {
  bulkUpdateLeadStatus,
  convertLeadToContact,
  createLead,
  deleteLead,
  updateLead,
} from '@/lib/services/crm-leads-service';
import { getEntityInteractions } from '@/lib/services/crm-interactions-service';
import { recordCrmActivity } from '@/lib/services/crm-activities-service';
import { logActivity } from '@/lib/services/activity-service';
import { validateLeadInput } from '@/lib/utils/crm-validation';
import { downloadCsvFile } from '@/lib/utils/csv';
import { formatDateTime } from '@/lib/utils/format';

const PAGE_SIZE = 10;

const LEAD_COLUMNS = [
  { id: 'lead', label: 'Lead', alwaysVisible: true },
  { id: 'company', label: 'Company & Source' },
  { id: 'value', label: 'Est. Value & Rating' },
  { id: 'score', label: 'Score' },
  { id: 'status', label: 'Status' },
  { id: 'owner', label: 'Assignee' },
];

function scoreBadgeVariant(score: number): 'success' | 'primary' | 'default' {
  if (score >= 75) return 'success';
  if (score >= 50) return 'primary';
  return 'default';
}

function LeadsInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user } = useAuth();
  const { currentWorkspace, currentOrganization } = useWorkspace();
  const { can } = usePermissions();
  const { addToast } = useToast();
  const {
    leads,
    members,
    crmSettings,
    loading,
    error,
    refreshCrmData,
    setLeads,
  } = useCrmData();

  const fmtCurrency = (v: number) => formatCrmCurrency(v, crmSettings.currency);
  const { visibleColumns, toggleColumn, isVisible } = useColumnVisibility(
    'craftline-crm-leads-cols-v1',
    LEAD_COLUMNS,
    ['lead', 'company', 'value', 'score', 'status']
  );

  const [interactionFetch, setInteractionFetch] = useState<{
    targetId: string | null;
    items: CrmInteraction[];
  }>({ targetId: null, items: [] });

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [sourceFilter, setSourceFilter] = useState('all');
  const [ownerFilter, setOwnerFilter] = useState('all');
  const [sortBy, setSortBy] = useState<'updatedAt' | 'score' | 'value'>('updatedAt');
  const [page, setPage] = useState(1);

  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkSaving, setBulkSaving] = useState(false);

  const [formOpen, setFormOpen] = useState(false);
  const [editingLead, setEditingLead] = useState<CrmLead | null>(null);
  const [selectedLeadId, setSelectedLeadId] = useState<string | null>(null);
  const [dismissedQpId, setDismissedQpId] = useState<string | null>(null);
  const [convertingLead, setConvertingLead] = useState<CrmLead | null>(null);

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [company, setCompany] = useState('');
  const [jobTitle, setJobTitle] = useState('');
  const [source, setSource] = useState<CrmSource>('inbound');
  const [rating, setRating] = useState<CrmLeadRating>('warm');
  const [estimatedValue, setEstimatedValue] = useState('0');
  const [assignedTo, setAssignedTo] = useState('');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const [createAccount, setCreateAccount] = useState(true);
  const [accountName, setAccountName] = useState('');
  const [createInitialDeal, setCreateInitialDeal] = useState(true);
  const [dealTitle, setDealTitle] = useState('');
  const [dealValue, setDealValue] = useState('0');
  const [dealCloseDate, setDealCloseDate] = useState('');
  const [converting, setConverting] = useState(false);

  const qpId = searchParams.get('id');
  const qpNew = searchParams.get('new');

  const detailLeadId = useMemo(
    () =>
      selectedLeadId ??
      (qpId && dismissedQpId !== qpId && leads.some((l) => l.id === qpId) ? qpId : null),
    [selectedLeadId, qpId, dismissedQpId, leads]
  );

  function setDetailLeadId(id: string | null) {
    setSelectedLeadId(id);
    if (id === null && qpId) {
      setDismissedQpId(qpId);
    }
  }

  useEffect(() => {
    if (qpNew === '1' && can('records:create')) {
      openCreate();
      router.replace(ROUTES.CRM.LEADS);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [qpNew]);

  const memberLookup = useMemo(() => {
    const map: Record<string, string> = {};
    for (const m of members) map[m.userId] = m.displayName || m.email;
    return map;
  }, [members]);

  const detailLead = useMemo(
    () => leads.find((l) => l.id === detailLeadId) ?? null,
    [leads, detailLeadId]
  );

  const detailInteractions = useMemo(
    () => (detailLeadId && interactionFetch.targetId === detailLeadId ? interactionFetch.items : []),
    [detailLeadId, interactionFetch]
  );
  const loadingInteractions = Boolean(detailLeadId) && interactionFetch.targetId !== detailLeadId;

  useEffect(() => {
    if (!currentWorkspace?.id || !detailLeadId) return;
    let active = true;
    const targetId = detailLeadId;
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
  }, [currentWorkspace?.id, detailLeadId]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return leads
      .filter((l) => {
        if (statusFilter !== 'all' && l.status !== statusFilter) return false;
        if (sourceFilter !== 'all' && l.source !== sourceFilter) return false;
        if (
          ownerFilter !== 'all' &&
          (ownerFilter === 'unassigned' ? Boolean(l.assignedTo) : l.assignedTo !== ownerFilter)
        ) {
          return false;
        }
        if (!q) return true;
        return (
          l.fullName.toLowerCase().includes(q) ||
          l.email.toLowerCase().includes(q) ||
          l.company.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        if (sortBy === 'score') return calculateLeadScore(b) - calculateLeadScore(a);
        if (sortBy === 'value') return (b.estimatedValue ?? 0) - (a.estimatedValue ?? 0);
        return b.updatedAt.getTime() - a.updatedAt.getTime();
      });
  }, [leads, search, statusFilter, sourceFilter, ownerFilter, sortBy]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const paginated = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return filtered.slice(start, start + PAGE_SIZE);
  }, [filtered, safePage]);

  function openCreate() {
    setEditingLead(null);
    setFullName('');
    setEmail('');
    setPhone('');
    setCompany('');
    setJobTitle('');
    setSource('inbound');
    setRating('warm');
    setEstimatedValue('0');
    setAssignedTo('');
    setNotes('');
    setFormOpen(true);
  }

  function openEdit(lead: CrmLead) {
    setEditingLead(lead);
    setFullName(lead.fullName);
    setEmail(lead.email);
    setPhone(lead.phone);
    setCompany(lead.company);
    setJobTitle(lead.jobTitle);
    setSource(lead.source);
    setRating(lead.rating ?? 'warm');
    setEstimatedValue(String(lead.estimatedValue ?? 0));
    setAssignedTo(lead.assignedTo ?? '');
    setNotes(lead.notes);
    setFormOpen(true);
  }

  function openConvertModal(lead: CrmLead) {
    setConvertingLead(lead);
    setCreateAccount(Boolean(lead.company.trim()));
    setAccountName(lead.company.trim());
    setCreateInitialDeal(true);
    setDealTitle(`${lead.company || lead.fullName} — Opportunity`);
    setDealValue(String(lead.estimatedValue ?? 0));
    setDealCloseDate('');
  }

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    if (!user || !currentWorkspace || !currentOrganization) return;

    const estVal = Number(estimatedValue || 0);
    const check = validateLeadInput({ fullName, email, phone, estimatedValue: estVal });
    if (!check.valid) {
      addToast('error', check.error ?? 'Invalid lead details.');
      return;
    }

    setSubmitting(true);
    try {
      if (editingLead) {
        const nextHistory = await updateLead(editingLead, user.uid, {
          fullName,
          email,
          phone,
          company,
          jobTitle,
          source,
          rating,
          estimatedValue: estVal,
          assignedTo: assignedTo || null,
          notes,
        });
        await logActivity({
          userId: user.uid,
          workspaceId: currentWorkspace.id,
          organizationId: currentOrganization.id,
          action: 'crm.lead.updated',
          entityType: 'crmLead',
          entityId: editingLead.id,
          metadata: { fullName: fullName.trim() },
        }).catch(() => {});
        setLeads((prev) =>
          prev.map((l) =>
            l.id === editingLead.id
              ? {
                  ...l,
                  fullName: fullName.trim(),
                  email: email.trim().toLowerCase(),
                  phone: phone.trim(),
                  company: company.trim(),
                  jobTitle: jobTitle.trim(),
                  source,
                  rating,
                  estimatedValue: estVal,
                  assignedTo: assignedTo || null,
                  notes: notes.trim(),
                  history: nextHistory,
                  updatedAt: new Date(),
                }
              : l
          )
        );
        addToast('success', 'Lead updated.');
      } else {
        const created = await createLead({
          organizationId: currentOrganization.id,
          workspaceId: currentWorkspace.id,
          createdBy: user.uid,
          fullName,
          email,
          phone,
          company,
          jobTitle,
          source,
          rating,
          estimatedValue: estVal,
          assignedTo: assignedTo || null,
          notes,
        });
        await logActivity({
          userId: user.uid,
          workspaceId: currentWorkspace.id,
          organizationId: currentOrganization.id,
          action: 'crm.lead.created',
          entityType: 'crmLead',
          entityId: created.id,
          metadata: { fullName: created.fullName },
        }).catch(() => {});
        setLeads((prev) => [created, ...prev]);
        addToast('success', 'Lead created.');
      }
      setFormOpen(false);
    } catch (err) {
      addToast('error', err instanceof Error ? err.message : 'Unable to save lead.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleStatusChange(lead: CrmLead, nextStatus: CrmLeadStatus) {
    if (!user || lead.status === 'converted') return;
    try {
      const nextHistory = await updateLead(lead, user.uid, { status: nextStatus });
      setLeads((prev) =>
        prev.map((l) =>
          l.id === lead.id
            ? { ...l, status: nextStatus, history: nextHistory, updatedAt: new Date() }
            : l
        )
      );
      addToast('success', `Lead marked as ${nextStatus}.`);
    } catch (err) {
      addToast('error', err instanceof Error ? err.message : 'Unable to update lead.');
    }
  }

  async function handleBulkStatus(nextStatus: Exclude<CrmLeadStatus, 'converted'>) {
    if (!user || selectedIds.length === 0) return;
    setBulkSaving(true);
    try {
      const targets = leads.filter((l) => selectedIds.includes(l.id));
      await bulkUpdateLeadStatus(targets, user.uid, nextStatus);
      const idSet = new Set(targets.filter((l) => l.status !== 'converted').map((l) => l.id));
      setLeads((prev) =>
        prev.map((l) => (idSet.has(l.id) ? { ...l, status: nextStatus, updatedAt: new Date() } : l))
      );
      setSelectedIds([]);
      addToast('success', `Updated ${idSet.size} leads to ${nextStatus}.`);
    } catch (err) {
      addToast('error', err instanceof Error ? err.message : 'Unable to bulk update leads.');
    } finally {
      setBulkSaving(false);
    }
  }

  async function handleConvertSubmit(e: FormEvent) {
    e.preventDefault();
    if (!convertingLead || !user || !currentWorkspace || !currentOrganization) return;

    const numericDealValue = Number(dealValue);
    if (createInitialDeal) {
      if (dealTitle.trim().length < 2) {
        addToast('error', 'Deal title must be at least 2 characters.');
        return;
      }
      if (!Number.isFinite(numericDealValue) || numericDealValue < 0) {
        addToast('error', 'Deal value must be zero or positive.');
        return;
      }
    }

    setConverting(true);
    try {
      const result = await convertLeadToContact(convertingLead, user.uid, {
        createAccount,
        accountName: accountName.trim() || convertingLead.company.trim(),
        deal: createInitialDeal
          ? {
              title: dealTitle.trim(),
              value: numericDealValue,
              expectedCloseDate: dealCloseDate || undefined,
            }
          : undefined,
      });

      await Promise.all([
        logActivity({
          userId: user.uid,
          workspaceId: currentWorkspace.id,
          organizationId: currentOrganization.id,
          action: 'crm.lead.converted',
          entityType: 'crmLead',
          entityId: convertingLead.id,
          metadata: {
            contactId: result.contactId,
            ...(result.accountId ? { accountId: result.accountId } : {}),
            ...(result.dealId ? { dealId: result.dealId } : {}),
          },
        }).catch(() => {}),
        recordCrmActivity({
          organizationId: currentOrganization.id,
          workspaceId: currentWorkspace.id,
          activityType: 'lead_converted',
          entityType: 'lead',
          entityId: convertingLead.id,
          entityName: convertingLead.fullName,
          subject: `Lead converted: ${convertingLead.fullName}`,
          details: [
            result.accountName ? `Account: ${result.accountName}` : null,
            result.dealId ? `Deal created` : null,
          ]
            .filter(Boolean)
            .join(' · '),
          actorId: user.uid,
          actorName: memberLookup[user.uid] ?? user.email ?? 'Member',
        }).catch(() => {}),
      ]);

      setLeads((prev) =>
        prev.map((l) =>
          l.id === convertingLead.id
            ? {
                ...l,
                status: 'converted',
                convertedContactId: result.contactId,
                convertedAccountId: result.accountId ?? null,
                convertedDealId: result.dealId ?? null,
                convertedAt: new Date(),
                history: result.history,
                updatedAt: new Date(),
              }
            : l
        )
      );
      await refreshCrmData(true);
      addToast(
        'success',
        `${convertingLead.fullName} converted${result.accountName ? ` to ${result.accountName}` : ''}${
          result.dealId ? ' with opening deal' : ''
        }.`
      );
      setConvertingLead(null);
    } catch (err) {
      addToast('error', err instanceof Error ? err.message : 'Unable to convert lead.');
    } finally {
      setConverting(false);
    }
  }

  async function handleDelete(leadId: string) {
    try {
      await deleteLead(leadId);
      setLeads((prev) => prev.filter((l) => l.id !== leadId));
      if (detailLeadId === leadId) setDetailLeadId(null);
      addToast('info', 'Lead deleted.');
    } catch (err) {
      addToast('error', err instanceof Error ? err.message : 'Unable to delete lead.');
    }
  }

  function handleExportCsv() {
    downloadCsvFile(
      'craftline-leads.csv',
      ['Full Name', 'Email', 'Phone', 'Company', 'Job Title', 'Source', 'Rating', 'Est. Value', 'Status', 'Score', 'Assignee'],
      filtered.map((l) => [
        l.fullName,
        l.email,
        l.phone,
        l.company,
        l.jobTitle,
        l.source,
        l.rating ?? 'warm',
        l.estimatedValue ?? 0,
        l.status,
        calculateLeadScore(l),
        l.assignedTo ? memberLookup[l.assignedTo] ?? l.assignedTo : 'Unassigned',
      ])
    );
  }

  if (loading) {
    return <LoadingScreen message="Loading leads…" />;
  }

  if (error) {
    return (
      <div className="flex flex-col gap-6">
        <CrmSubnav />
        <ErrorState
          title="Unable to load leads"
          message={error}
          onRetry={() => void refreshCrmData(true)}
        />
      </div>
    );
  }

  const allPageSelected =
    paginated.length > 0 && paginated.every((l) => selectedIds.includes(l.id));

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-cl-text-primary">Leads</h1>
          <p className="text-sm text-cl-text-secondary mt-1">
            Qualify inbound and outbound prospects, score readiness, and convert into Accounts, Contacts, and Deals.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <CrmColumnPicker
            options={LEAD_COLUMNS}
            visibleColumns={visibleColumns}
            onToggle={toggleColumn}
          />
          {filtered.length > 0 && (
            <DocumentsButton onClick={handleExportCsv}>Export CSV</DocumentsButton>
          )}
          {can('records:create') && (
            <Button size="sm" icon={<Plus className="h-4 w-4" />} onClick={openCreate}>
              New lead
            </Button>
          )}
        </div>
      </div>

      <CrmSubnav />

      <div className="grid grid-cols-1 sm:grid-cols-5 gap-3">
        <div className="sm:col-span-2">
          <Input
            placeholder="Search leads by name, email, or company…"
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
          options={[
            { value: 'all', label: 'All statuses' },
            { value: 'new', label: 'New' },
            { value: 'contacted', label: 'Contacted' },
            { value: 'qualified', label: 'Qualified' },
            { value: 'unqualified', label: 'Unqualified' },
            { value: 'converted', label: 'Converted' },
          ]}
        />
        <Select
          value={sourceFilter}
          onChange={(e) => {
            setSourceFilter(e.target.value);
            setPage(1);
          }}
          options={[{ value: 'all', label: 'All sources' }, ...CRM_SOURCES]}
        />
        <Select
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value as 'updatedAt' | 'score' | 'value')}
          options={[
            { value: 'updatedAt', label: 'Sort: Recently updated' },
            { value: 'score', label: 'Sort: Highest score' },
            { value: 'value', label: 'Sort: Highest est. value' },
          ]}
        />
      </div>

      <div className="flex items-center justify-between gap-3">
        <div className="w-52">
          <Select
            aria-label="Filter by lead owner"
            value={ownerFilter}
            onChange={(e) => {
              setOwnerFilter(e.target.value);
              setPage(1);
            }}
            options={[
              { value: 'all', label: 'All owners' },
              { value: 'unassigned', label: 'Unassigned' },
              ...members.map((m) => ({ value: m.userId, label: m.displayName || m.email })),
            ]}
          />
        </div>
        <span className="text-xs text-cl-text-secondary tabular-nums">
          Showing {filtered.length} of {leads.length} leads
        </span>
      </div>

      {selectedIds.length > 0 && can('records:update') && (
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 rounded-[var(--cl-radius-md)] border border-cl-primary/40 bg-cl-primary-10 text-sm">
          <span className="font-medium text-cl-text-primary">
            {selectedIds.length} lead{selectedIds.length === 1 ? '' : 's'} selected
          </span>
          <div className="flex flex-wrap items-center gap-2">
            {(['contacted', 'qualified', 'unqualified'] as const).map((st) => (
              <Button
                key={st}
                variant="outline"
                size="sm"
                loading={bulkSaving}
                onClick={() => void handleBulkStatus(st)}
                className="capitalize"
              >
                Mark {st}
              </Button>
            ))}
            <Button variant="ghost" size="sm" onClick={() => setSelectedIds([])}>
              Clear
            </Button>
          </div>
        </div>
      )}

      <Card padding="none">
        <CardContent className="pt-0">
          {paginated.length === 0 ? (
            <EmptyState
              icon={UserCheck}
              title="No leads found"
              description="Capture leads to track qualification and convert them into CRM accounts, contacts, and deals."
              actionLabel={can('records:create') ? 'Create lead' : undefined}
              onAction={can('records:create') ? openCreate : undefined}
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="sticky top-0 z-10 border-b border-cl-border text-xs text-cl-text-secondary bg-cl-surface">
                  <tr>
                    {can('records:update') && (
                      <th className="pl-4 pr-2 py-3 w-8">
                        <input
                          type="checkbox"
                          checked={allPageSelected}
                          onChange={() => {
                            if (allPageSelected) {
                              const s = new Set(paginated.map((x) => x.id));
                              setSelectedIds((prev) => prev.filter((id) => !s.has(id)));
                            } else {
                              setSelectedIds((prev) =>
                                Array.from(new Set([...prev, ...paginated.map((x) => x.id)]))
                              );
                            }
                          }}
                          aria-label="Select all leads on page"
                          className="h-4 w-4 rounded border-cl-border accent-cl-primary"
                        />
                      </th>
                    )}
                    <th className="px-4 py-3 font-medium">Lead</th>
                    {isVisible('company') && <th className="px-4 py-3 font-medium">Company & Source</th>}
                    {isVisible('value') && <th className="px-4 py-3 font-medium">Est. Value & Rating</th>}
                    {isVisible('score') && <th className="px-4 py-3 font-medium">Score</th>}
                    {isVisible('status') && <th className="px-4 py-3 font-medium">Status</th>}
                    {isVisible('owner') && <th className="px-4 py-3 font-medium">Owner</th>}
                    <th className="px-4 py-3 font-medium text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-cl-border">
                  {paginated.map((lead) => {
                    const score = calculateLeadScore(lead);
                    const assigneeName = lead.assignedTo ? memberLookup[lead.assignedTo] : undefined;
                    return (
                      <tr key={lead.id} className="hover:bg-cl-primary-10/25 transition-colors">
                        {can('records:update') && (
                          <td className="pl-4 pr-2 py-3">
                            <input
                              type="checkbox"
                              checked={selectedIds.includes(lead.id)}
                              onChange={() =>
                                setSelectedIds((prev) =>
                                  prev.includes(lead.id)
                                    ? prev.filter((x) => x !== lead.id)
                                    : [...prev, lead.id]
                                )
                              }
                              aria-label={`Select ${lead.fullName}`}
                              className="h-4 w-4 rounded border-cl-border accent-cl-primary"
                            />
                          </td>
                        )}
                        <td className="px-4 py-3">
                          <button
                            type="button"
                            onClick={() => setDetailLeadId(lead.id)}
                            className="text-left group cursor-pointer"
                          >
                            <p className="font-medium text-cl-text-primary group-hover:text-cl-primary-deep">
                              {lead.fullName}
                            </p>
                          </button>
                          <p className="text-xs text-cl-text-secondary">
                            {lead.email}
                            {assigneeName ? ` · ${assigneeName}` : ''}
                          </p>
                        </td>
                        {isVisible('company') && (
                          <td className="px-4 py-3">
                            <p className="text-cl-text-primary">{lead.company || '—'}</p>
                            <p className="text-xs text-cl-text-secondary capitalize">{lead.source}</p>
                          </td>
                        )}
                        {isVisible('value') && (
                          <td className="px-4 py-3">
                            <p className="text-cl-text-primary font-medium tabular-nums">
                              {lead.estimatedValue ? fmtCurrency(lead.estimatedValue) : '—'}
                            </p>
                            <Badge
                              variant={
                                lead.rating === 'hot'
                                  ? 'error'
                                  : lead.rating === 'warm'
                                    ? 'warning'
                                    : 'default'
                              }
                              className="capitalize mt-0.5"
                            >
                              {lead.rating ?? 'warm'}
                            </Badge>
                          </td>
                        )}
                        {isVisible('score') && (
                          <td className="px-4 py-3">
                            <Badge variant={scoreBadgeVariant(score)}>{score}</Badge>
                          </td>
                        )}
                        {isVisible('status') && (
                          <td className="px-4 py-3">
                            {lead.status === 'converted' ? (
                              <div className="flex items-center gap-2">
                                <Badge variant="success">Converted</Badge>
                                {lead.convertedContactId && (
                                  <Link
                                    href={`${ROUTES.CRM.CONTACTS}?id=${lead.convertedContactId}`}
                                    className="text-xs text-cl-primary-deep hover:underline"
                                  >
                                    Contact
                                  </Link>
                                )}
                              </div>
                            ) : can('records:update') ? (
                              <Select
                                aria-label={`Status for ${lead.fullName}`}
                                value={lead.status}
                                onChange={(e) =>
                                  void handleStatusChange(lead, e.target.value as CrmLeadStatus)
                                }
                                options={[
                                  { value: 'new', label: 'New' },
                                  { value: 'contacted', label: 'Contacted' },
                                  { value: 'qualified', label: 'Qualified' },
                                  { value: 'unqualified', label: 'Unqualified' },
                                ]}
                                className="h-8 text-xs w-36"
                              />
                            ) : (
                              <Badge variant="primary" className="capitalize">
                                {lead.status}
                              </Badge>
                            )}
                          </td>
                        )}
                        {isVisible('owner') && (
                          <td className="px-4 py-3 text-xs text-cl-text-secondary">
                            {assigneeName ?? 'Unassigned'}
                          </td>
                        )}
                        <td className="px-4 py-3 text-right">
                          <div className="inline-flex items-center gap-1">
                            {lead.status === 'qualified' && can('records:create') && (
                              <Button
                                variant="secondary"
                                size="sm"
                                icon={<ArrowRightCircle className="h-3.5 w-3.5" />}
                                onClick={() => openConvertModal(lead)}
                              >
                                Convert
                              </Button>
                            )}
                            <Button
                              variant="ghost"
                              size="sm"
                              aria-label={`View ${lead.fullName}`}
                              onClick={() => setDetailLeadId(lead.id)}
                            >
                              <Eye className="h-4 w-4" />
                            </Button>
                            {can('records:update') && (
                              <Button
                                variant="ghost"
                                size="sm"
                                aria-label={`Edit ${lead.fullName}`}
                                onClick={() => openEdit(lead)}
                              >
                                <Pencil className="h-4 w-4" />
                              </Button>
                            )}
                            {can('records:delete') && (
                              <Button
                                variant="ghost"
                                size="sm"
                                aria-label={`Delete ${lead.fullName}`}
                                onClick={() => void handleDelete(lead.id)}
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
            Page {safePage} of {totalPages} ({filtered.length} leads)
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

      {/* Create / Edit Lead Dialog */}
      <Dialog
        open={formOpen}
        onClose={() => !submitting && setFormOpen(false)}
        title={editingLead ? 'Edit lead' : 'New lead'}
        maxWidth="lg"
      >
        <form onSubmit={handleSave} className="flex flex-col gap-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input label="Full name" value={fullName} onChange={(e) => setFullName(e.target.value)} required />
            <Input label="Email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
            <Input label="Phone" value={phone} onChange={(e) => setPhone(e.target.value)} />
            <Input label="Company" value={company} onChange={(e) => setCompany(e.target.value)} />
            <Input label="Job title" value={jobTitle} onChange={(e) => setJobTitle(e.target.value)} />
            <Select
              label="Lead source"
              value={source}
              onChange={(e) => setSource(e.target.value as CrmSource)}
              options={CRM_SOURCES}
            />
            <Select
              label="Lead rating"
              value={rating}
              onChange={(e) => setRating(e.target.value as CrmLeadRating)}
              options={[
                { value: 'hot', label: 'Hot' },
                { value: 'warm', label: 'Warm' },
                { value: 'cold', label: 'Cold' },
              ]}
            />
            <Input
              label={`Estimated deal value (${crmSettings.currency})`}
              type="number"
              min="0"
              value={estimatedValue}
              onChange={(e) => setEstimatedValue(e.target.value)}
            />
          </div>
          <Select
            label="Assign to"
            value={assignedTo}
            onChange={(e) => setAssignedTo(e.target.value)}
            placeholder="Unassigned"
            options={members.map((m) => ({
              value: m.userId,
              label: m.displayName || m.email,
            }))}
          />
          <Textarea label="Notes" value={notes} onChange={(e) => setNotes(e.target.value)} />
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setFormOpen(false)} disabled={submitting}>
              Cancel
            </Button>
            <Button type="submit" loading={submitting}>
              {editingLead ? 'Save changes' : 'Create lead'}
            </Button>
          </div>
        </form>
      </Dialog>

      {/* Convert Lead Dialog */}
      <Dialog
        open={Boolean(convertingLead)}
        onClose={() => !converting && setConvertingLead(null)}
        title={convertingLead ? `Convert ${convertingLead.fullName}` : 'Convert lead'}
        description="Promotes this qualified lead into a workspace Contact, optional Account, and optional opening Opportunity."
      >
        {convertingLead && (
          <form onSubmit={handleConvertSubmit} className="flex flex-col gap-4">
            <label className="flex items-center gap-2.5 text-sm text-cl-text-primary cursor-pointer">
              <input
                type="checkbox"
                checked={createAccount}
                onChange={(e) => setCreateAccount(e.target.checked)}
                className="h-4 w-4 rounded border-cl-border accent-cl-primary"
              />
              Link or create Account (company record)
            </label>

            {createAccount && (
              <Input
                label="Account / Company name"
                value={accountName}
                onChange={(e) => setAccountName(e.target.value)}
                placeholder="e.g. Acme Corp"
                required
              />
            )}

            <label className="flex items-center gap-2.5 text-sm text-cl-text-primary cursor-pointer">
              <input
                type="checkbox"
                checked={createInitialDeal}
                onChange={(e) => setCreateInitialDeal(e.target.checked)}
                className="h-4 w-4 rounded border-cl-border accent-cl-primary"
              />
              Also create an initial qualified deal linked to this contact
            </label>

            {createInitialDeal && (
              <div className="flex flex-col gap-3 p-3 rounded-[var(--cl-radius-md)] border border-cl-border bg-cl-bg/40">
                <Input
                  label="Deal title"
                  value={dealTitle}
                  onChange={(e) => setDealTitle(e.target.value)}
                  required
                />
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <Input
                    label={`Deal value (${crmSettings.currency})`}
                    type="number"
                    min="0"
                    step="0.01"
                    value={dealValue}
                    onChange={(e) => setDealValue(e.target.value)}
                  />
                  <Input
                    label="Expected close date"
                    type="date"
                    value={dealCloseDate}
                    onChange={(e) => setDealCloseDate(e.target.value)}
                  />
                </div>
              </div>
            )}

            <div className="flex justify-end gap-2 pt-1">
              <Button
                type="button"
                variant="outline"
                onClick={() => setConvertingLead(null)}
                disabled={converting}
              >
                Cancel
              </Button>
              <Button type="submit" loading={converting}>
                {createInitialDeal ? 'Convert & create deal' : 'Convert lead'}
              </Button>
            </div>
          </form>
        )}
      </Dialog>

      {/* Lead 360° Sheet */}
      <Sheet
        open={Boolean(detailLead)}
        onClose={() => setDetailLeadId(null)}
        title={detailLead?.fullName ?? 'Lead details'}
        description={detailLead ? `${detailLead.email} · ${detailLead.company || 'No company'}` : undefined}
      >
        {detailLead && (
          <div className="flex flex-col gap-4">
            {/* Salesforce-style Lead Path */}
            {detailLead.status !== 'converted' && (
              <div className="flex flex-wrap gap-1.5">
                {(['new', 'contacted', 'qualified', 'unqualified'] as const).map((step) => {
                  const active = detailLead.status === step;
                  return (
                    <button
                      key={step}
                      type="button"
                      disabled={!can('records:update')}
                      onClick={() => void handleStatusChange(detailLead, step)}
                      className={`h-7 px-3 rounded-full text-xs font-medium capitalize border transition-colors cursor-pointer disabled:cursor-default ${
                        active
                          ? 'bg-cl-primary-solid text-white border-cl-primary-solid'
                          : 'border-cl-border bg-cl-bg text-cl-text-secondary hover:text-cl-text-primary'
                      }`}
                    >
                      {step}
                    </button>
                  );
                })}
                {detailLead.status === 'qualified' && can('records:create') && (
                  <Button
                    size="sm"
                    variant="secondary"
                    icon={<ArrowRightCircle className="h-3.5 w-3.5" />}
                    onClick={() => openConvertModal(detailLead)}
                  >
                    Convert
                  </Button>
                )}
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2">
              <Badge variant={scoreBadgeVariant(calculateLeadScore(detailLead))}>
                Score: {calculateLeadScore(detailLead)}
              </Badge>
              <Badge variant={detailLead.status === 'converted' ? 'success' : 'primary'} className="capitalize">
                {detailLead.status}
              </Badge>
              <Badge variant="default" className="capitalize">
                {detailLead.source}
              </Badge>
              {detailLead.estimatedValue ? (
                <Badge variant="outline">{fmtCurrency(detailLead.estimatedValue)}</Badge>
              ) : null}
            </div>

            <dl className="grid grid-cols-2 gap-2 text-xs">
              <div>
                <dt className="text-cl-text-secondary">Phone</dt>
                <dd className="text-cl-text-primary mt-0.5">{detailLead.phone || '—'}</dd>
              </div>
              <div>
                <dt className="text-cl-text-secondary">Job title</dt>
                <dd className="text-cl-text-primary mt-0.5">{detailLead.jobTitle || '—'}</dd>
              </div>
              <div>
                <dt className="text-cl-text-secondary">Assigned to</dt>
                <dd className="text-cl-text-primary mt-0.5">
                  {detailLead.assignedTo ? memberLookup[detailLead.assignedTo] ?? 'Member' : 'Unassigned'}
                </dd>
              </div>
              <div>
                <dt className="text-cl-text-secondary">Converted records</dt>
                <dd className="mt-0.5 flex flex-wrap gap-2">
                  {detailLead.convertedContactId ? (
                    <Link
                      href={`${ROUTES.CRM.CONTACTS}?id=${detailLead.convertedContactId}`}
                      className="text-cl-primary-deep hover:underline"
                    >
                      Contact
                    </Link>
                  ) : null}
                  {detailLead.convertedAccountId ? (
                    <Link
                      href={`${ROUTES.CRM.ACCOUNTS}?id=${detailLead.convertedAccountId}`}
                      className="text-cl-primary-deep hover:underline"
                    >
                      Account
                    </Link>
                  ) : null}
                  {detailLead.convertedDealId ? (
                    <Link
                      href={`${ROUTES.CRM.DEALS}?id=${detailLead.convertedDealId}`}
                      className="text-cl-primary-deep hover:underline"
                    >
                      Deal
                    </Link>
                  ) : null}
                  {!detailLead.convertedContactId && <span className="text-cl-text-secondary">—</span>}
                </dd>
              </div>
            </dl>

            {detailLead.notes && (
              <p className="text-sm text-cl-text-secondary whitespace-pre-wrap">{detailLead.notes}</p>
            )}

            <div className="border-t border-cl-border pt-3">
              <p className="text-xs font-medium text-cl-text-secondary mb-2">Lead History</p>
              <ul className="space-y-1 text-xs text-cl-text-secondary max-h-36 overflow-y-auto">
                {detailLead.history.map((h, i) => (
                  <li key={i}>
                    {h.action} — {formatDateTime(new Date(h.at))}
                  </li>
                ))}
              </ul>
            </div>

            <div className="border-t border-cl-border pt-3">
              <p className="text-xs font-medium text-cl-text-secondary mb-2">Interactions</p>
              <InteractionPanel
                entityType="lead"
                entityId={detailLead.id}
                entityName={detailLead.fullName}
                interactions={detailInteractions}
                memberLookup={memberLookup}
                loading={loadingInteractions}
                onRecorded={(created) =>
                  setInteractionFetch((prev) => ({
                    targetId: detailLead.id,
                    items:
                      prev.targetId === detailLead.id ? [created, ...prev.items] : [created],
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

export default function CrmLeadsPage() {
  return (
    <CrmModuleGuard>
      <Suspense fallback={<LoadingScreen message="Loading leads…" />}>
        <LeadsInner />
      </Suspense>
    </CrmModuleGuard>
  );
}
