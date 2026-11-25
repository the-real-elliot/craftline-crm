'use client';

import { useEffect, useMemo, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { ArrowRightCircle, Download, Eye, Pencil, Plus, Trash2, UserCheck } from 'lucide-react';
import { CrmModuleGuard } from '@/components/crm/crm-module-guard';
import { CrmSubnav } from '@/components/crm/crm-subnav';
import { InteractionPanel } from '@/components/crm/interaction-panel';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { Button } from '@/components/ui/button';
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
import {
  CRM_SOURCES,
  calculateLeadScore,
  type CrmInteraction,
  type CrmLead,
  type CrmLeadStatus,
  type CrmSource,
} from '@/lib/types/crm';
import type { WorkspaceMember } from '@/lib/types/member';
import {
  convertLeadToContact,
  createLead,
  deleteLead,
  getWorkspaceLeads,
  updateLead,
} from '@/lib/services/crm-leads-service';
import { getWorkspaceMembers } from '@/lib/services/member-service';
import { getEntityInteractions } from '@/lib/services/crm-interactions-service';
import { logActivity } from '@/lib/services/activity-service';
import { validateLeadInput } from '@/lib/utils/crm-validation';
import { downloadCsvFile } from '@/lib/utils/csv';
import { formatDateTime } from '@/lib/utils/format';

function scoreBadgeVariant(score: number): 'success' | 'primary' | 'default' {
  if (score >= 75) return 'success';
  if (score >= 50) return 'primary';
  return 'default';
}

function LeadsInner() {
  const { user } = useAuth();
  const { currentWorkspace, currentOrganization } = useWorkspace();
  const { can } = usePermissions();
  const { addToast } = useToast();

  const [leads, setLeads] = useState<CrmLead[]>([]);
  const [members, setMembers] = useState<WorkspaceMember[]>([]);
  const [interactionFetch, setInteractionFetch] = useState<{
    targetId: string | null;
    items: CrmInteraction[];
  }>({ targetId: null, items: [] });
  const [reloadKey, setReloadKey] = useState(0);
  const [fetchState, setFetchState] = useState<{ key: string | null; error: string | null }>({
    key: null,
    error: null,
  });

  const expectedKey = currentWorkspace?.id ? `${currentWorkspace.id}:${reloadKey}` : null;
  const loading = Boolean(expectedKey) && fetchState.key !== expectedKey;
  const loadError = fetchState.key === expectedKey ? fetchState.error : null;

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');

  const [formOpen, setFormOpen] = useState(false);
  const [editingLead, setEditingLead] = useState<CrmLead | null>(null);
  const [detailLeadId, setDetailLeadId] = useState<string | null>(null);
  const [convertingLead, setConvertingLead] = useState<CrmLead | null>(null);

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [company, setCompany] = useState('');
  const [jobTitle, setJobTitle] = useState('');
  const [source, setSource] = useState<CrmSource>('inbound');
  const [assignedTo, setAssignedTo] = useState('');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const [createInitialDeal, setCreateInitialDeal] = useState(true);
  const [dealTitle, setDealTitle] = useState('');
  const [dealValue, setDealValue] = useState('0');
  const [dealCloseDate, setDealCloseDate] = useState('');
  const [converting, setConverting] = useState(false);

  useEffect(() => {
    if (!currentWorkspace?.id || !expectedKey) return;
    let mounted = true;
    const wsId = currentWorkspace.id;
    const key = expectedKey;

    Promise.all([
      getWorkspaceLeads(wsId),
      getWorkspaceMembers(wsId).catch(() => []),
    ])
      .then(([l, m]) => {
        if (!mounted) return;
        setLeads(l);
        setMembers(m);
        setDetailLeadId(null);
        setEditingLead(null);
        setConvertingLead(null);
        setFetchState({ key, error: null });
      })
      .catch((err) => {
        if (!mounted) return;
        setFetchState({
          key,
          error: err instanceof Error ? err.message : 'Unable to load workspace leads.',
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
    return leads.filter((l) => {
      const matchStatus = statusFilter === 'all' || l.status === statusFilter;
      const matchQ =
        !q ||
        l.fullName.toLowerCase().includes(q) ||
        l.email.toLowerCase().includes(q) ||
        l.company.toLowerCase().includes(q);
      return matchStatus && matchQ;
    });
  }, [leads, search, statusFilter]);

  function openCreate() {
    setEditingLead(null);
    setFullName('');
    setEmail('');
    setPhone('');
    setCompany('');
    setJobTitle('');
    setSource('inbound');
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
    setAssignedTo(lead.assignedTo ?? '');
    setNotes(lead.notes);
    setFormOpen(true);
  }

  function openConvertModal(lead: CrmLead) {
    setConvertingLead(lead);
    setCreateInitialDeal(true);
    setDealTitle(`${lead.company || lead.fullName} — Opportunity`);
    setDealValue('0');
    setDealCloseDate('');
  }

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    if (!user || !currentWorkspace || !currentOrganization) return;

    const check = validateLeadInput({ fullName, email, phone });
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
        });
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
        });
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
      const result = await convertLeadToContact(
        convertingLead,
        user.uid,
        createInitialDeal
          ? {
              deal: {
                title: dealTitle.trim(),
                value: numericDealValue,
                expectedCloseDate: dealCloseDate || undefined,
              },
            }
          : undefined
      );

      await logActivity({
        userId: user.uid,
        workspaceId: currentWorkspace.id,
        organizationId: currentOrganization.id,
        action: 'crm.lead.converted',
        entityType: 'crmLead',
        entityId: convertingLead.id,
        metadata: {
          contactId: result.contactId,
          ...(result.dealId ? { dealId: result.dealId } : {}),
        },
      });

      setLeads((prev) =>
        prev.map((l) =>
          l.id === convertingLead.id
            ? {
                ...l,
                status: 'converted',
                convertedContactId: result.contactId,
                convertedAt: new Date(),
                history: result.history,
                updatedAt: new Date(),
              }
            : l
        )
      );
      addToast(
        'success',
        `${convertingLead.fullName} converted${
          result.dealId ? ' with initial deal' : ''
        }${result.reusedExistingContact ? ' (linked existing contact)' : ''}.`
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
      ['Full Name', 'Email', 'Phone', 'Company', 'Job Title', 'Source', 'Status', 'Score', 'Assignee'],
      filtered.map((l) => [
        l.fullName,
        l.email,
        l.phone,
        l.company,
        l.jobTitle,
        l.source,
        l.status,
        calculateLeadScore(l),
        l.assignedTo ? memberLookup[l.assignedTo] ?? l.assignedTo : 'Unassigned',
      ])
    );
  }

  if (loading) {
    return <LoadingScreen message="Loading leads…" />;
  }

  if (loadError) {
    return (
      <div className="flex flex-col gap-6">
        <CrmSubnav />
        <ErrorState
          title="Unable to load leads"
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
          <h1 className="text-2xl font-semibold tracking-tight text-cl-text-primary">Leads</h1>
          <p className="text-sm text-cl-text-secondary mt-1">
            Qualify inbound and outbound prospects, score readiness, and convert them into contacts and deals.
          </p>
        </div>
        <div className="flex items-center gap-2">
          {filtered.length > 0 && (
            <Button
              variant="outline"
              size="sm"
              icon={<Download className="h-4 w-4" />}
              onClick={handleExportCsv}
            >
              Export CSV
            </Button>
          )}
          {can('records:create') && (
            <Button size="sm" icon={<Plus className="h-4 w-4" />} onClick={openCreate}>
              New lead
            </Button>
          )}
        </div>
      </div>

      <CrmSubnav />

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="sm:col-span-2">
          <Input
            placeholder="Search leads by name, email, or company…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <Select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          options={[
            { value: 'all', label: 'All statuses' },
            { value: 'new', label: 'New' },
            { value: 'contacted', label: 'Contacted' },
            { value: 'qualified', label: 'Qualified' },
            { value: 'unqualified', label: 'Unqualified' },
            { value: 'converted', label: 'Converted' },
          ]}
        />
      </div>

      <Card padding="none">
        <CardContent className="pt-0">
          {filtered.length === 0 ? (
            <EmptyState
              icon={UserCheck}
              title="No leads found"
              description="Capture leads to track qualification and convert them into CRM contacts."
              actionLabel={can('records:create') ? 'Create lead' : undefined}
              onAction={can('records:create') ? openCreate : undefined}
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="sticky top-0 z-10 border-b border-cl-border text-xs text-cl-text-secondary bg-cl-surface/95 backdrop-blur-xs">
                  <tr>
                    <th className="px-4 py-3 font-medium">Lead</th>
                    <th className="px-4 py-3 font-medium">Company & Source</th>
                    <th className="px-4 py-3 font-medium">Score</th>
                    <th className="px-4 py-3 font-medium">Status</th>
                    <th className="px-4 py-3 font-medium text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-cl-border">
                  {filtered.map((lead) => {
                    const score = calculateLeadScore(lead);
                    const assigneeName = lead.assignedTo ? memberLookup[lead.assignedTo] : undefined;
                    return (
                      <tr key={lead.id} className="hover:bg-cl-primary-10/25 transition-colors">
                        <td className="px-4 py-3">
                          <p className="font-medium text-cl-text-primary">{lead.fullName}</p>
                          <p className="text-xs text-cl-text-secondary">
                            {lead.email}
                            {assigneeName ? ` · ${assigneeName}` : ''}
                          </p>
                        </td>
                        <td className="px-4 py-3">
                          <p className="text-cl-text-primary">{lead.company || '—'}</p>
                          <p className="text-xs text-cl-text-secondary capitalize">{lead.source}</p>
                        </td>
                        <td className="px-4 py-3">
                          <Badge variant={scoreBadgeVariant(score)}>{score}</Badge>
                        </td>
                        <td className="px-4 py-3">
                          {lead.status === 'converted' ? (
                            <div className="flex items-center gap-2">
                              <Badge variant="success">Converted</Badge>
                              {lead.convertedContactId && (
                                <Link
                                  href="/crm/contacts"
                                  className="text-xs text-cl-primary-deep hover:underline"
                                >
                                  View contact
                                </Link>
                              )}
                            </div>
                          ) : can('records:update') ? (
                            <Select
                              aria-label={`Status for ${lead.fullName}`}
                              value={lead.status}
                              onChange={(e) =>
                                handleStatusChange(lead, e.target.value as CrmLeadStatus)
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
                                onClick={() => handleDelete(lead.id)}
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

      <Dialog
        open={formOpen}
        onClose={() => setFormOpen(false)}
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

      <Dialog
        open={Boolean(convertingLead)}
        onClose={() => !converting && setConvertingLead(null)}
        title={convertingLead ? `Convert ${convertingLead.fullName}` : 'Convert lead'}
        description="Promotes this qualified lead into a workspace contact with complete history."
      >
        {convertingLead && (
          <form onSubmit={handleConvertSubmit} className="flex flex-col gap-4">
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
                    label="Deal value (USD)"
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
                {createInitialDeal ? 'Convert & create deal' : 'Convert to contact'}
              </Button>
            </div>
          </form>
        )}
      </Dialog>

      <Sheet
        open={Boolean(detailLead)}
        onClose={() => setDetailLeadId(null)}
        title={detailLead?.fullName ?? 'Lead details'}
        description={detailLead ? `${detailLead.email} · ${detailLead.company || 'No company'}` : undefined}
      >
        {detailLead && (
          <div className="flex flex-col gap-4">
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
                <dt className="text-cl-text-secondary">Converted contact</dt>
                <dd className="mt-0.5">
                  {detailLead.convertedContactId ? (
                    <Link href="/crm/contacts" className="text-cl-primary-deep hover:underline">
                      Open Contacts
                    </Link>
                  ) : (
                    <span className="text-cl-text-secondary">—</span>
                  )}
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
      <LeadsInner />
    </CrmModuleGuard>
  );
}
