'use client';

import { useEffect, useMemo, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { Briefcase, CheckSquare, Download, Edit2, Eye, Plus, Trash2, Users } from 'lucide-react';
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
  getTodayYmd,
  isTaskOverdue,
  type CrmContact,
  type CrmContactStatus,
  type CrmDeal,
  type CrmInteraction,
  type CrmSource,
  type CrmTask,
  type CrmTaskPriority,
} from '@/lib/types/crm';
import type { WorkspaceMember } from '@/lib/types/member';
import {
  bulkUpdateContactStatus,
  createContact,
  deleteContact,
  getWorkspaceContacts,
  updateContact,
} from '@/lib/services/crm-contacts-service';
import { createDeal, getWorkspaceDeals } from '@/lib/services/crm-deals-service';
import { createTask, getWorkspaceTasks } from '@/lib/services/crm-tasks-service';
import { getWorkspaceMembers } from '@/lib/services/member-service';
import { getEntityInteractions } from '@/lib/services/crm-interactions-service';
import { logActivity } from '@/lib/services/activity-service';
import {
  validateContactInput,
  validateDealInput,
  validateTaskInput,
} from '@/lib/utils/crm-validation';
import { downloadCsvFile } from '@/lib/utils/csv';
import { formatDate } from '@/lib/utils/format';

const PAGE_SIZE = 10;

function formatCurrency(val: number): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 0,
  }).format(val);
}

function ContactsInner() {
  const { user } = useAuth();
  const { currentWorkspace, currentOrganization } = useWorkspace();
  const { can } = usePermissions();
  const { addToast } = useToast();

  const [contacts, setContacts] = useState<CrmContact[]>([]);
  const [deals, setDeals] = useState<CrmDeal[]>([]);
  const [tasks, setTasks] = useState<CrmTask[]>([]);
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
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [sortBy, setSortBy] = useState<'updatedAt' | 'fullName' | 'company'>('updatedAt');
  const [page, setPage] = useState(1);

  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkSaving, setBulkSaving] = useState(false);

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<CrmContact | null>(null);
  const [detailContactId, setDetailContactId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<CrmContact | null>(null);
  const [deleting, setDeleting] = useState(false);

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [company, setCompany] = useState('');
  const [jobTitle, setJobTitle] = useState('');
  const [source, setSource] = useState<CrmSource>('website');
  const [tagsInput, setTagsInput] = useState('');
  const [status, setStatus] = useState<CrmContactStatus>('active');
  const [assignedTo, setAssignedTo] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  // Quick Deal & Task modals from Contact 360 drawer
  const [quickDealFor, setQuickDealFor] = useState<CrmContact | null>(null);
  const [quickDealTitle, setQuickDealTitle] = useState('');
  const [quickDealValue, setQuickDealValue] = useState('0');
  const [quickDealCloseDate, setQuickDealCloseDate] = useState('');
  const [savingQuickDeal, setSavingQuickDeal] = useState(false);

  const [quickTaskFor, setQuickTaskFor] = useState<CrmContact | null>(null);
  const [quickTaskTitle, setQuickTaskTitle] = useState('');
  const [quickTaskDueDate, setQuickTaskDueDate] = useState('');
  const [quickTaskPriority, setQuickTaskPriority] = useState<CrmTaskPriority>('medium');
  const [savingQuickTask, setSavingQuickTask] = useState(false);

  useEffect(() => {
    if (!currentWorkspace?.id || !expectedKey) return;
    let mounted = true;
    const wsId = currentWorkspace.id;
    const key = expectedKey;

    Promise.all([
      getWorkspaceContacts(wsId),
      getWorkspaceDeals(wsId).catch(() => []),
      getWorkspaceTasks(wsId).catch(() => []),
      getWorkspaceMembers(wsId).catch(() => []),
    ])
      .then(([c, d, t, m]) => {
        if (!mounted) return;
        setContacts(c);
        setDeals(d);
        setTasks(t);
        setMembers(m);
        setDetailContactId(null);
        setDeleteTarget(null);
        setSelectedIds([]);
        setPage(1);
        setFetchState({ key, error: null });
      })
      .catch((err) => {
        if (!mounted) return;
        setFetchState({
          key,
          error: err instanceof Error ? err.message : 'Unable to load workspace contacts.',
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

  const detailContact = useMemo(
    () => contacts.find((c) => c.id === detailContactId) ?? null,
    [contacts, detailContactId]
  );

  const detailInteractions = useMemo(
    () => (detailContact && interactionFetch.targetId === detailContact.id ? interactionFetch.items : []),
    [detailContact, interactionFetch]
  );
  const loadingInteractions = Boolean(detailContact) && interactionFetch.targetId !== detailContact?.id;

  useEffect(() => {
    if (!currentWorkspace?.id || !detailContact) return;
    let active = true;
    const targetId = detailContact.id;
    const entityIds = detailContact.originLeadId
      ? [detailContact.id, detailContact.originLeadId]
      : [detailContact.id];

    getEntityInteractions(currentWorkspace.id, entityIds)
      .then((items) => {
        if (active) setInteractionFetch({ targetId, items });
      })
      .catch(() => {
        if (active) setInteractionFetch({ targetId, items: [] });
      });

    return () => {
      active = false;
    };
  }, [currentWorkspace?.id, detailContact]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return contacts
      .filter((c) => {
        const matchStatus = statusFilter === 'all' || c.status === statusFilter;
        const matchQuery =
          !q ||
          c.fullName.toLowerCase().includes(q) ||
          c.email.toLowerCase().includes(q) ||
          c.company.toLowerCase().includes(q) ||
          c.tags.some((t) => t.toLowerCase().includes(q));
        return matchStatus && matchQuery;
      })
      .sort((a, b) => {
        if (sortBy === 'fullName') return a.fullName.localeCompare(b.fullName);
        if (sortBy === 'company') return a.company.localeCompare(b.company);
        return b.updatedAt.getTime() - a.updatedAt.getTime();
      });
  }, [contacts, search, statusFilter, sortBy]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const paginated = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return filtered.slice(start, start + PAGE_SIZE);
  }, [filtered, safePage]);

  const linkedDeals = useMemo(
    () => (detailContact ? deals.filter((d) => d.contactId === detailContact.id) : []),
    [deals, detailContact]
  );

  const linkedTasks = useMemo(
    () => (detailContact ? tasks.filter((t) => t.contactId === detailContact.id) : []),
    [tasks, detailContact]
  );

  const allPageSelected =
    paginated.length > 0 && paginated.every((c) => selectedIds.includes(c.id));

  function togglePageSelection() {
    if (allPageSelected) {
      const pageSet = new Set(paginated.map((c) => c.id));
      setSelectedIds((prev) => prev.filter((id) => !pageSet.has(id)));
    } else {
      setSelectedIds((prev) => Array.from(new Set([...prev, ...paginated.map((c) => c.id)])));
    }
  }

  function toggleOneSelection(contactId: string) {
    setSelectedIds((prev) =>
      prev.includes(contactId) ? prev.filter((id) => id !== contactId) : [...prev, contactId]
    );
  }

  function openCreate() {
    setEditing(null);
    setFullName('');
    setEmail('');
    setPhone('');
    setCompany('');
    setJobTitle('');
    setSource('website');
    setTagsInput('');
    setStatus('active');
    setAssignedTo('');
    setNotes('');
    setFormOpen(true);
  }

  function openEdit(c: CrmContact) {
    setEditing(c);
    setFullName(c.fullName);
    setEmail(c.email);
    setPhone(c.phone);
    setCompany(c.company);
    setJobTitle(c.jobTitle);
    setSource(c.source);
    setTagsInput(c.tags.join(', '));
    setStatus(c.status);
    setAssignedTo(c.assignedTo ?? '');
    setNotes(c.notes);
    setFormOpen(true);
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!user || !currentWorkspace || !currentOrganization) return;

    const check = validateContactInput({ fullName, email, phone });
    if (!check.valid) {
      addToast('error', check.error ?? 'Invalid contact details.');
      return;
    }

    const tags = tagsInput
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean);

    setSaving(true);
    try {
      if (editing) {
        const trimmedName = fullName.trim();
        await updateContact(
          editing.id,
          {
            fullName: trimmedName,
            email,
            phone: phone.trim(),
            company: company.trim(),
            jobTitle: jobTitle.trim(),
            source,
            tags,
            status,
            assignedTo: assignedTo || null,
            notes: notes.trim(),
          },
          {
            workspaceId: currentWorkspace.id,
            previousFullName: editing.fullName,
          }
        );
        await logActivity({
          userId: user.uid,
          workspaceId: currentWorkspace.id,
          organizationId: currentOrganization.id,
          action: 'crm.contact.updated',
          entityType: 'crmContact',
          entityId: editing.id,
          metadata: { fullName: trimmedName },
        });
        setContacts((prev) =>
          prev.map((c) =>
            c.id === editing.id
              ? {
                  ...c,
                  fullName: trimmedName,
                  email: email.trim().toLowerCase(),
                  phone: phone.trim(),
                  company: company.trim(),
                  jobTitle: jobTitle.trim(),
                  source,
                  tags,
                  status,
                  assignedTo: assignedTo || null,
                  notes: notes.trim(),
                  updatedAt: new Date(),
                }
              : c
          )
        );
        if (trimmedName !== editing.fullName) {
          setDeals((prev) =>
            prev.map((d) => (d.contactId === editing.id ? { ...d, contactName: trimmedName } : d))
          );
        }
        addToast('success', 'Contact updated.');
      } else {
        const created = await createContact({
          organizationId: currentOrganization.id,
          workspaceId: currentWorkspace.id,
          createdBy: user.uid,
          fullName,
          email,
          phone,
          company,
          jobTitle,
          source,
          tags,
          status,
          assignedTo: assignedTo || null,
          notes,
        });
        await logActivity({
          userId: user.uid,
          workspaceId: currentWorkspace.id,
          organizationId: currentOrganization.id,
          action: 'crm.contact.created',
          entityType: 'crmContact',
          entityId: created.id,
          metadata: { fullName: created.fullName },
        });
        setContacts((prev) => [created, ...prev]);
        addToast('success', 'Contact created.');
      }
      setFormOpen(false);
    } catch (err) {
      addToast('error', err instanceof Error ? err.message : 'Unable to save contact.');
    } finally {
      setSaving(false);
    }
  }

  async function handleBulkStatus(nextStatus: CrmContactStatus) {
    if (!user || !currentWorkspace || !currentOrganization || selectedIds.length === 0) return;
    setBulkSaving(true);
    try {
      await bulkUpdateContactStatus(selectedIds, nextStatus);
      const idSet = new Set(selectedIds);
      setContacts((prev) =>
        prev.map((c) => (idSet.has(c.id) ? { ...c, status: nextStatus, updatedAt: new Date() } : c))
      );
      await logActivity({
        userId: user.uid,
        workspaceId: currentWorkspace.id,
        organizationId: currentOrganization.id,
        action: 'crm.contact.bulk_status',
        entityType: 'crmContact',
        entityId: selectedIds[0],
        metadata: { count: selectedIds.length, status: nextStatus },
      });
      addToast('success', `Updated ${selectedIds.length} contacts to ${nextStatus}.`);
      setSelectedIds([]);
    } catch (err) {
      addToast('error', err instanceof Error ? err.message : 'Unable to run bulk update.');
    } finally {
      setBulkSaving(false);
    }
  }

  async function handleDelete() {
    if (!deleteTarget || !currentWorkspace || !currentOrganization || !user) return;
    setDeleting(true);
    try {
      await deleteContact(deleteTarget.id, currentWorkspace.id);
      await logActivity({
        userId: user.uid,
        workspaceId: currentWorkspace.id,
        organizationId: currentOrganization.id,
        action: 'crm.contact.deleted',
        entityType: 'crmContact',
        entityId: deleteTarget.id,
        metadata: { fullName: deleteTarget.fullName },
      });
      const deletedId = deleteTarget.id;
      setContacts((prev) => prev.filter((c) => c.id !== deletedId));
      setDeals((prev) =>
        prev.map((d) => (d.contactId === deletedId ? { ...d, contactId: null, contactName: '' } : d))
      );
      setTasks((prev) =>
        prev.map((t) => (t.contactId === deletedId ? { ...t, contactId: null } : t))
      );
      setSelectedIds((prev) => prev.filter((id) => id !== deletedId));
      if (detailContactId === deletedId) setDetailContactId(null);
      setDeleteTarget(null);
      addToast('info', 'Contact deleted and linked records unlinked.');
    } catch (err) {
      addToast('error', err instanceof Error ? err.message : 'Unable to delete contact.');
    } finally {
      setDeleting(false);
    }
  }

  async function handleQuickDealSubmit(e: FormEvent) {
    e.preventDefault();
    if (!quickDealFor || !user || !currentWorkspace || !currentOrganization) return;

    const numericValue = Number(quickDealValue);
    const check = validateDealInput({
      title: quickDealTitle,
      value: numericValue,
      expectedCloseDate: quickDealCloseDate || undefined,
    });
    if (!check.valid) {
      addToast('error', check.error ?? 'Invalid deal details.');
      return;
    }

    setSavingQuickDeal(true);
    try {
      const created = await createDeal({
        organizationId: currentOrganization.id,
        workspaceId: currentWorkspace.id,
        createdBy: user.uid,
        title: quickDealTitle,
        value: numericValue,
        stage: 'qualified',
        expectedCloseDate: quickDealCloseDate,
        contactId: quickDealFor.id,
        contactName: quickDealFor.fullName,
        assignedTo: quickDealFor.assignedTo,
        notes: '',
      });
      await logActivity({
        userId: user.uid,
        workspaceId: currentWorkspace.id,
        organizationId: currentOrganization.id,
        action: 'crm.deal.created',
        entityType: 'crmDeal',
        entityId: created.id,
        metadata: { title: created.title, contactId: quickDealFor.id },
      });
      setDeals((prev) => [created, ...prev]);
      setQuickDealFor(null);
      addToast('success', `Deal created for ${quickDealFor.fullName}.`);
    } catch (err) {
      addToast('error', err instanceof Error ? err.message : 'Unable to create deal.');
    } finally {
      setSavingQuickDeal(false);
    }
  }

  async function handleQuickTaskSubmit(e: FormEvent) {
    e.preventDefault();
    if (!quickTaskFor || !user || !currentWorkspace || !currentOrganization) return;

    const check = validateTaskInput({ title: quickTaskTitle, dueDate: quickTaskDueDate });
    if (!check.valid) {
      addToast('error', check.error ?? 'Invalid task details.');
      return;
    }

    setSavingQuickTask(true);
    try {
      const created = await createTask({
        organizationId: currentOrganization.id,
        workspaceId: currentWorkspace.id,
        createdBy: user.uid,
        title: quickTaskTitle,
        priority: quickTaskPriority,
        dueDate: quickTaskDueDate,
        assignedTo: quickTaskFor.assignedTo,
        contactId: quickTaskFor.id,
      });
      await logActivity({
        userId: user.uid,
        workspaceId: currentWorkspace.id,
        organizationId: currentOrganization.id,
        action: 'crm.task.created',
        entityType: 'crmTask',
        entityId: created.id,
        metadata: { title: created.title, contactId: quickTaskFor.id },
      });
      setTasks((prev) => [...prev, created].sort((a, b) => a.dueDate.localeCompare(b.dueDate)));
      setQuickTaskFor(null);
      addToast('success', `Follow-up task added for ${quickTaskFor.fullName}.`);
    } catch (err) {
      addToast('error', err instanceof Error ? err.message : 'Unable to create task.');
    } finally {
      setSavingQuickTask(false);
    }
  }

  function handleExportCsv() {
    downloadCsvFile(
      'craftline-contacts.csv',
      ['Full Name', 'Email', 'Phone', 'Company', 'Job Title', 'Source', 'Status', 'Tags', 'Assignee'],
      filtered.map((c) => [
        c.fullName,
        c.email,
        c.phone,
        c.company,
        c.jobTitle,
        c.source,
        c.status,
        c.tags.join('; '),
        c.assignedTo ? memberLookup[c.assignedTo] ?? c.assignedTo : 'Unassigned',
      ])
    );
  }

  if (loading) {
    return <LoadingScreen message="Loading contacts…" />;
  }

  if (loadError) {
    return (
      <div className="flex flex-col gap-6">
        <CrmSubnav />
        <ErrorState
          title="Unable to load contacts"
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
          <h1 className="text-2xl font-semibold tracking-tight text-cl-text-primary">Contacts</h1>
          <p className="text-sm text-cl-text-secondary mt-1">
            Customer and stakeholder directory ({contacts.length} total).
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
              New contact
            </Button>
          )}
        </div>
      </div>

      <CrmSubnav />

      {/* Search & Filters */}
      <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
        <div className="sm:col-span-2">
          <Input
            placeholder="Search name, email, company, tag…"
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
            { value: 'active', label: 'Active' },
            { value: 'inactive', label: 'Inactive' },
            { value: 'archived', label: 'Archived' },
          ]}
        />
        <Select
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value as 'updatedAt' | 'fullName' | 'company')}
          options={[
            { value: 'updatedAt', label: 'Sort: Recently updated' },
            { value: 'fullName', label: 'Sort: Name (A–Z)' },
            { value: 'company', label: 'Sort: Company' },
          ]}
        />
      </div>

      {selectedIds.length > 0 && can('records:update') && (
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 rounded-[var(--cl-radius-md)] border border-cl-primary/40 bg-cl-primary-soft/60 text-sm">
          <span className="font-medium text-cl-text-primary">
            {selectedIds.length} contact{selectedIds.length === 1 ? '' : 's'} selected
          </span>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              loading={bulkSaving}
              onClick={() => handleBulkStatus('active')}
            >
              Mark Active
            </Button>
            <Button
              variant="outline"
              size="sm"
              loading={bulkSaving}
              onClick={() => handleBulkStatus('inactive')}
            >
              Mark Inactive
            </Button>
            <Button
              variant="outline"
              size="sm"
              loading={bulkSaving}
              onClick={() => handleBulkStatus('archived')}
            >
              Archive
            </Button>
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
              icon={Users}
              title="No contacts found"
              description="Add your first contact or adjust your search filters."
              actionLabel={can('records:create') ? 'Create contact' : undefined}
              onAction={can('records:create') ? openCreate : undefined}
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="sticky top-0 z-10 border-b border-cl-border text-xs text-cl-text-secondary bg-cl-surface/95 backdrop-blur-xs">
                  <tr>
                    {can('records:update') && (
                      <th className="pl-4 pr-2 py-3 w-8">
                        <input
                          type="checkbox"
                          checked={allPageSelected}
                          onChange={togglePageSelection}
                          aria-label="Select all contacts on page"
                          className="h-4 w-4 rounded border-cl-border accent-cl-primary"
                        />
                      </th>
                    )}
                    <th className="px-4 py-3 font-medium">Name</th>
                    <th className="px-4 py-3 font-medium">Company</th>
                    <th className="px-4 py-3 font-medium">Email / Phone</th>
                    <th className="px-4 py-3 font-medium">Status</th>
                    <th className="px-4 py-3 font-medium text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-cl-border">
                  {paginated.map((c) => {
                    const assigneeName = c.assignedTo ? memberLookup[c.assignedTo] : undefined;
                    return (
                      <tr key={c.id} className="hover:bg-cl-primary-10/25 transition-colors">
                        {can('records:update') && (
                          <td className="pl-4 pr-2 py-3">
                            <input
                              type="checkbox"
                              checked={selectedIds.includes(c.id)}
                              onChange={() => toggleOneSelection(c.id)}
                              aria-label={`Select ${c.fullName}`}
                              className="h-4 w-4 rounded border-cl-border accent-cl-primary"
                            />
                          </td>
                        )}
                        <td className="px-4 py-3">
                          <p className="font-medium text-cl-text-primary">{c.fullName}</p>
                          <p className="text-xs text-cl-text-secondary">
                            {c.jobTitle || '—'}
                            {assigneeName ? ` · ${assigneeName}` : ''}
                          </p>
                        </td>
                        <td className="px-4 py-3 text-cl-text-primary">{c.company || '—'}</td>
                        <td className="px-4 py-3">
                          <p className="text-cl-text-primary">{c.email || '—'}</p>
                          <p className="text-xs text-cl-text-secondary">{c.phone || '—'}</p>
                        </td>
                        <td className="px-4 py-3">
                          <Badge
                            variant={
                              c.status === 'active'
                                ? 'success'
                                : c.status === 'inactive'
                                  ? 'warning'
                                  : 'default'
                            }
                            className="capitalize"
                          >
                            {c.status}
                          </Badge>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="inline-flex items-center gap-1">
                            <Button
                              variant="ghost"
                              size="sm"
                              aria-label={`View ${c.fullName}`}
                              onClick={() => setDetailContactId(c.id)}
                            >
                              <Eye className="h-4 w-4" />
                            </Button>
                            {can('records:update') && (
                              <Button
                                variant="ghost"
                                size="sm"
                                aria-label={`Edit ${c.fullName}`}
                                onClick={() => openEdit(c)}
                              >
                                <Edit2 className="h-4 w-4" />
                              </Button>
                            )}
                            {can('records:delete') && (
                              <Button
                                variant="ghost"
                                size="sm"
                                aria-label={`Delete ${c.fullName}`}
                                onClick={() => setDeleteTarget(c)}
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
            Page {safePage} of {totalPages} ({filtered.length} contacts)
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

      {/* Create / Edit Modal */}
      <Dialog
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editing ? 'Edit contact' : 'New contact'}
        maxWidth="lg"
      >
        <form onSubmit={handleSubmit} className="flex flex-col gap-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input label="Full name" value={fullName} onChange={(e) => setFullName(e.target.value)} required />
            <Input label="Email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
            <Input label="Phone" value={phone} onChange={(e) => setPhone(e.target.value)} />
            <Input label="Company" value={company} onChange={(e) => setCompany(e.target.value)} />
            <Input label="Job title" value={jobTitle} onChange={(e) => setJobTitle(e.target.value)} />
            <Select
              label="Source"
              value={source}
              onChange={(e) => setSource(e.target.value as CrmSource)}
              options={CRM_SOURCES}
            />
            <Select
              label="Status"
              value={status}
              onChange={(e) => setStatus(e.target.value as CrmContactStatus)}
              options={[
                { value: 'active', label: 'Active' },
                { value: 'inactive', label: 'Inactive' },
                { value: 'archived', label: 'Archived' },
              ]}
            />
            <Select
              label="Assigned member"
              value={assignedTo}
              onChange={(e) => setAssignedTo(e.target.value)}
              placeholder="Unassigned"
              options={members.map((m) => ({
                value: m.userId,
                label: m.displayName || m.email,
              }))}
            />
          </div>
          <Input
            label="Tags (comma-separated)"
            placeholder="enterprise, q4, vip"
            value={tagsInput}
            onChange={(e) => setTagsInput(e.target.value)}
          />
          <Textarea label="Notes" value={notes} onChange={(e) => setNotes(e.target.value)} />
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setFormOpen(false)} disabled={saving}>
              Cancel
            </Button>
            <Button type="submit" loading={saving}>
              {editing ? 'Save changes' : 'Create contact'}
            </Button>
          </div>
        </form>
      </Dialog>

      {/* Contact 360 Details + Linked Deals/Tasks + Interaction History */}
      <Sheet
        open={Boolean(detailContact)}
        onClose={() => setDetailContactId(null)}
        title={detailContact?.fullName ?? 'Contact'}
        description={
          detailContact
            ? `${detailContact.jobTitle || 'Role N/A'} at ${detailContact.company || 'Company N/A'}`
            : undefined
        }
      >
        {detailContact && (
          <div className="flex flex-col gap-5">
            <div className="flex flex-wrap items-center gap-1.5">
              <Badge
                variant={
                  detailContact.status === 'active'
                    ? 'success'
                    : detailContact.status === 'inactive'
                      ? 'warning'
                      : 'default'
                }
                className="capitalize"
              >
                {detailContact.status}
              </Badge>
              <Badge variant="default" className="capitalize">
                {detailContact.source}
              </Badge>
              {detailContact.originLeadId && (
                <Badge variant="primary">Converted from Lead</Badge>
              )}
              {detailContact.tags.map((tag) => (
                <Badge key={tag} variant="default">
                  #{tag}
                </Badge>
              ))}
            </div>

            <div className="grid grid-cols-2 gap-2 text-xs border-b border-cl-border pb-3">
              <div>
                <span className="text-cl-text-secondary">Email: </span>
                <span className="text-cl-text-primary">{detailContact.email || '—'}</span>
              </div>
              <div>
                <span className="text-cl-text-secondary">Phone: </span>
                <span className="text-cl-text-primary">{detailContact.phone || '—'}</span>
              </div>
              <div>
                <span className="text-cl-text-secondary">Assigned: </span>
                <span className="text-cl-text-primary">
                  {detailContact.assignedTo
                    ? memberLookup[detailContact.assignedTo] ?? 'Member'
                    : 'Unassigned'}
                </span>
              </div>
              <div>
                <span className="text-cl-text-secondary">Updated: </span>
                <span className="text-cl-text-primary">{formatDate(detailContact.updatedAt)}</span>
              </div>
            </div>

            {detailContact.notes && (
              <p className="text-sm text-cl-text-secondary whitespace-pre-wrap">{detailContact.notes}</p>
            )}

            {/* Linked Deals */}
            <div className="border-t border-cl-border pt-3">
              <div className="flex items-center justify-between mb-2">
                <p className="text-xs font-medium text-cl-text-secondary flex items-center gap-1.5">
                  <Briefcase className="h-3.5 w-3.5" aria-hidden="true" />
                  Linked Deals ({linkedDeals.length})
                </p>
                {can('records:create') && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setQuickDealFor(detailContact);
                      setQuickDealTitle(`${detailContact.company || detailContact.fullName} — Deal`);
                      setQuickDealValue('0');
                      setQuickDealCloseDate('');
                    }}
                  >
                    + New deal
                  </Button>
                )}
              </div>
              {linkedDeals.length === 0 ? (
                <p className="text-xs text-cl-text-muted">No deals linked to this contact.</p>
              ) : (
                <ul className="space-y-1.5">
                  {linkedDeals.map((d) => (
                    <li
                      key={d.id}
                      className="flex items-center justify-between gap-2 text-xs px-2.5 py-2 rounded-[var(--cl-radius-sm)] border border-cl-border bg-cl-bg/40"
                    >
                      <Link href="/crm/deals" className="font-medium text-cl-text-primary hover:underline truncate">
                        {d.title}
                      </Link>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <span className="tabular-nums text-cl-primary-deep font-semibold">
                          {formatCurrency(d.value)}
                        </span>
                        <Badge variant="default" className="capitalize">
                          {d.stage}
                        </Badge>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {/* Linked Tasks */}
            <div className="border-t border-cl-border pt-3">
              <div className="flex items-center justify-between mb-2">
                <p className="text-xs font-medium text-cl-text-secondary flex items-center gap-1.5">
                  <CheckSquare className="h-3.5 w-3.5" aria-hidden="true" />
                  Follow-up Tasks ({linkedTasks.length})
                </p>
                {can('records:create') && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setQuickTaskFor(detailContact);
                      setQuickTaskTitle(`Follow up with ${detailContact.fullName}`);
                      setQuickTaskDueDate(getTodayYmd());
                      setQuickTaskPriority('medium');
                    }}
                  >
                    + Add task
                  </Button>
                )}
              </div>
              {linkedTasks.length === 0 ? (
                <p className="text-xs text-cl-text-muted">No follow-up tasks scheduled.</p>
              ) : (
                <ul className="space-y-1.5">
                  {linkedTasks.map((t) => {
                    const overdue = isTaskOverdue(t);
                    return (
                      <li
                        key={t.id}
                        className="flex items-center justify-between gap-2 text-xs px-2.5 py-2 rounded-[var(--cl-radius-sm)] border border-cl-border bg-cl-bg/40"
                      >
                        <Link
                          href="/crm/tasks"
                          className={`font-medium truncate hover:underline ${
                            t.completed ? 'line-through text-cl-text-muted' : 'text-cl-text-primary'
                          }`}
                        >
                          {t.title}
                        </Link>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <span className="text-cl-text-secondary">{t.dueDate}</span>
                          {overdue && <Badge variant="error">Overdue</Badge>}
                          {t.completed && <Badge variant="success">Done</Badge>}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>

            {/* Unified Interaction Timeline */}
            <div className="border-t border-cl-border pt-3">
              <p className="text-xs font-medium text-cl-text-secondary mb-2">
                Unified Activity Timeline
              </p>
              <InteractionPanel
                entityType="contact"
                entityId={detailContact.id}
                entityName={detailContact.fullName}
                originEntity={
                  detailContact.originLeadId
                    ? { entityType: 'lead', entityId: detailContact.originLeadId, label: 'From Lead' }
                    : undefined
                }
                interactions={detailInteractions}
                memberLookup={memberLookup}
                loading={loadingInteractions}
                onRecorded={(created) =>
                  setInteractionFetch((prev) => ({
                    targetId: detailContact.id,
                    items:
                      prev.targetId === detailContact.id ? [created, ...prev.items] : [created],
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

      {/* Quick Create Deal for Contact */}
      <Dialog
        open={Boolean(quickDealFor)}
        onClose={() => !savingQuickDeal && setQuickDealFor(null)}
        title={quickDealFor ? `New deal for ${quickDealFor.fullName}` : 'New deal'}
      >
        <form onSubmit={handleQuickDealSubmit} className="flex flex-col gap-3">
          <Input
            label="Deal title"
            value={quickDealTitle}
            onChange={(e) => setQuickDealTitle(e.target.value)}
            required
          />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input
              label="Value (USD)"
              type="number"
              min="0"
              step="1"
              value={quickDealValue}
              onChange={(e) => setQuickDealValue(e.target.value)}
              required
            />
            <Input
              label="Expected closing date"
              type="date"
              value={quickDealCloseDate}
              onChange={(e) => setQuickDealCloseDate(e.target.value)}
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setQuickDealFor(null)}
              disabled={savingQuickDeal}
            >
              Cancel
            </Button>
            <Button type="submit" loading={savingQuickDeal}>
              Create deal
            </Button>
          </div>
        </form>
      </Dialog>

      {/* Quick Create Task for Contact */}
      <Dialog
        open={Boolean(quickTaskFor)}
        onClose={() => !savingQuickTask && setQuickTaskFor(null)}
        title={quickTaskFor ? `New follow-up for ${quickTaskFor.fullName}` : 'New task'}
      >
        <form onSubmit={handleQuickTaskSubmit} className="flex flex-col gap-3">
          <Input
            label="Task title"
            value={quickTaskTitle}
            onChange={(e) => setQuickTaskTitle(e.target.value)}
            required
          />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input
              label="Due date"
              type="date"
              value={quickTaskDueDate}
              onChange={(e) => setQuickTaskDueDate(e.target.value)}
              required
            />
            <Select
              label="Priority"
              value={quickTaskPriority}
              onChange={(e) => setQuickTaskPriority(e.target.value as CrmTaskPriority)}
              options={[
                { value: 'low', label: 'Low' },
                { value: 'medium', label: 'Medium' },
                { value: 'high', label: 'High' },
                { value: 'urgent', label: 'Urgent' },
              ]}
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setQuickTaskFor(null)}
              disabled={savingQuickTask}
            >
              Cancel
            </Button>
            <Button type="submit" loading={savingQuickTask}>
              Add task
            </Button>
          </div>
        </form>
      </Dialog>

      {/* Delete Confirmation */}
      <Dialog
        open={Boolean(deleteTarget)}
        onClose={() => !deleting && setDeleteTarget(null)}
        title="Delete contact?"
        description={`Permanently remove ${deleteTarget?.fullName ?? 'this contact'} from the workspace? Linked deals, tasks, and converted leads will be unlinked cleanly.`}
      >
        <div className="flex justify-end gap-2 pt-2">
          <Button variant="outline" onClick={() => setDeleteTarget(null)} disabled={deleting}>
            Cancel
          </Button>
          <Button variant="danger" onClick={handleDelete} loading={deleting}>
            Delete contact
          </Button>
        </div>
      </Dialog>
    </div>
  );
}

export default function CrmContactsPage() {
  return (
    <CrmModuleGuard>
      <ContactsInner />
    </CrmModuleGuard>
  );
}
