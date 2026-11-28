'use client';

import { Suspense, useEffect, useMemo, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Briefcase, Building2, CheckSquare, Edit2, Eye, LifeBuoy, Plus, Trash2, Users } from 'lucide-react';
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
  formatCrmCurrency,
  getTodayYmd,
  isTaskOverdue,
  type CrmContact,
  type CrmContactStatus,
  type CrmInteraction,
  type CrmSource,
  type CrmTaskPriority,
} from '@/lib/types/crm';
import {
  bulkUpdateContactStatus,
  createContact,
  deleteContact,
  updateContact,
} from '@/lib/services/crm-contacts-service';
import { createDeal } from '@/lib/services/crm-deals-service';
import { createTask } from '@/lib/services/crm-tasks-service';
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

const CONTACT_COLUMNS = [
  { id: 'name', label: 'Name', alwaysVisible: true },
  { id: 'company', label: 'Account / Company' },
  { id: 'contact', label: 'Email & Phone' },
  { id: 'source', label: 'Source & Tags' },
  { id: 'status', label: 'Status' },
  { id: 'owner', label: 'Owner' },
];

function ContactsInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user } = useAuth();
  const { currentWorkspace, currentOrganization } = useWorkspace();
  const { can } = usePermissions();
  const { addToast } = useToast();
  const {
    accounts,
    contacts,
    deals,
    tasks,
    tickets,
    members,
    crmSettings,
    loading,
    error,
    refreshCrmData,
    setContacts,
    setDeals,
    setTasks,
  } = useCrmData();

  const fmtCurrency = (v: number) => formatCrmCurrency(v, crmSettings.currency);
  const { visibleColumns, toggleColumn, isVisible } = useColumnVisibility(
    'craftline-crm-contacts-cols-v1',
    CONTACT_COLUMNS,
    ['name', 'company', 'contact', 'status']
  );

  const [interactionFetch, setInteractionFetch] = useState<{
    targetId: string | null;
    items: CrmInteraction[];
  }>({ targetId: null, items: [] });

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [accountFilter, setAccountFilter] = useState<string>('all');
  const [sortBy, setSortBy] = useState<'updatedAt' | 'fullName' | 'company'>('updatedAt');
  const [page, setPage] = useState(1);

  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkSaving, setBulkSaving] = useState(false);

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<CrmContact | null>(null);
  const [selectedContactId, setSelectedContactId] = useState<string | null>(null);
  const [dismissedQpId, setDismissedQpId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<CrmContact | null>(null);
  const [deleting, setDeleting] = useState(false);

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [accountId, setAccountId] = useState('');
  const [company, setCompany] = useState('');
  const [department, setDepartment] = useState('');
  const [jobTitle, setJobTitle] = useState('');
  const [linkedinUrl, setLinkedinUrl] = useState('');
  const [source, setSource] = useState<CrmSource>('website');
  const [tagsInput, setTagsInput] = useState('');
  const [status, setStatus] = useState<CrmContactStatus>('active');
  const [assignedTo, setAssignedTo] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  // Quick Deal & Task modals from Contact 360° drawer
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

  const qpId = searchParams.get('id');
  const qpNew = searchParams.get('new');

  const detailContactId = useMemo(
    () =>
      selectedContactId ??
      (qpId && dismissedQpId !== qpId && contacts.some((c) => c.id === qpId) ? qpId : null),
    [selectedContactId, qpId, dismissedQpId, contacts]
  );

  function setDetailContactId(id: string | null) {
    setSelectedContactId(id);
    if (id === null && qpId) {
      setDismissedQpId(qpId);
    }
  }

  useEffect(() => {
    if (qpNew === '1' && can('records:create')) {
      openCreate();
      router.replace(ROUTES.CRM.CONTACTS);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [qpNew]);

  const memberLookup = useMemo(() => {
    const map: Record<string, string> = {};
    for (const m of members) map[m.userId] = m.displayName || m.email;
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
        const matchAccount =
          accountFilter === 'all' ||
          (accountFilter === 'none' ? !c.accountId : c.accountId === accountFilter);
        const matchQuery =
          !q ||
          c.fullName.toLowerCase().includes(q) ||
          c.email.toLowerCase().includes(q) ||
          c.company.toLowerCase().includes(q) ||
          (c.accountName ?? '').toLowerCase().includes(q) ||
          c.tags.some((t) => t.toLowerCase().includes(q));
        return matchStatus && matchAccount && matchQuery;
      })
      .sort((a, b) => {
        if (sortBy === 'fullName') return a.fullName.localeCompare(b.fullName);
        if (sortBy === 'company') return (a.accountName || a.company).localeCompare(b.accountName || b.company);
        return b.updatedAt.getTime() - a.updatedAt.getTime();
      });
  }, [contacts, search, statusFilter, accountFilter, sortBy]);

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

  const linkedTickets = useMemo(
    () => (detailContact ? tickets.filter((t) => t.contactId === detailContact.id) : []),
    [tickets, detailContact]
  );

  const allPageSelected =
    paginated.length > 0 && paginated.every((c) => selectedIds.includes(c.id));

  function openCreate() {
    setEditing(null);
    setFullName('');
    setEmail('');
    setPhone('');
    setAccountId('');
    setCompany('');
    setDepartment('');
    setJobTitle('');
    setLinkedinUrl('');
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
    setAccountId(c.accountId ?? '');
    setCompany(c.company);
    setDepartment(c.department ?? '');
    setJobTitle(c.jobTitle);
    setLinkedinUrl(c.linkedinUrl ?? '');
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

    const check = validateContactInput({ fullName, email, phone, linkedinUrl });
    if (!check.valid) {
      addToast('error', check.error ?? 'Invalid contact details.');
      return;
    }

    const tags = tagsInput
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean);

    const linkedAcc = accounts.find((a) => a.id === accountId);
    const resolvedAccountName = linkedAcc?.name ?? '';
    const resolvedCompany = resolvedAccountName || company.trim();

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
            company: resolvedCompany,
            accountId: accountId || null,
            accountName: resolvedAccountName,
            department: department.trim(),
            linkedinUrl: linkedinUrl.trim(),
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
        }).catch(() => {});
        setContacts((prev) =>
          prev.map((c) =>
            c.id === editing.id
              ? {
                  ...c,
                  fullName: trimmedName,
                  email: email.trim().toLowerCase(),
                  phone: phone.trim(),
                  company: resolvedCompany,
                  accountId: accountId || null,
                  accountName: resolvedAccountName,
                  department: department.trim(),
                  linkedinUrl: linkedinUrl.trim(),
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
          company: resolvedCompany,
          accountId: accountId || null,
          accountName: resolvedAccountName,
          department,
          linkedinUrl,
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
        }).catch(() => {});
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
      }).catch(() => {});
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
      }).catch(() => {});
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
        accountId: quickDealFor.accountId ?? null,
        accountName: quickDealFor.accountName || quickDealFor.company,
        contactId: quickDealFor.id,
        contactName: quickDealFor.fullName,
        assignedTo: quickDealFor.assignedTo,
        notes: '',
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
        accountId: quickTaskFor.accountId ?? null,
        contactId: quickTaskFor.id,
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
      ['Full Name', 'Email', 'Phone', 'Account / Company', 'Department', 'Job Title', 'Source', 'Status', 'Tags', 'Assignee'],
      filtered.map((c) => [
        c.fullName,
        c.email,
        c.phone,
        c.accountName || c.company,
        c.department ?? '',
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

  if (error) {
    return (
      <div className="flex flex-col gap-6">
        <CrmSubnav />
        <ErrorState
          title="Unable to load contacts"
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
          <h1 className="text-2xl font-semibold tracking-tight text-cl-text-primary">Contacts</h1>
          <p className="text-sm text-cl-text-secondary mt-1">
            Customer and stakeholder directory ({contacts.length} total).
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <CrmColumnPicker
            options={CONTACT_COLUMNS}
            visibleColumns={visibleColumns}
            onToggle={toggleColumn}
          />
          {filtered.length > 0 && (
            <DocumentsButton onClick={handleExportCsv}>Export CSV</DocumentsButton>
          )}
          {can('records:create') && (
            <Button size="sm" icon={<Plus className="h-4 w-4" />} onClick={openCreate}>
              New contact
            </Button>
          )}
        </div>
      </div>

      <CrmSubnav />

      <div className="grid grid-cols-1 sm:grid-cols-5 gap-3">
        <div className="sm:col-span-2">
          <Input
            placeholder="Search name, email, account, tag…"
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
          value={accountFilter}
          onChange={(e) => {
            setAccountFilter(e.target.value);
            setPage(1);
          }}
          options={[
            { value: 'all', label: 'All accounts' },
            { value: 'none', label: 'No linked account' },
            ...accounts.map((a) => ({ value: a.id, label: a.name })),
          ]}
        />
        <Select
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value as 'updatedAt' | 'fullName' | 'company')}
          options={[
            { value: 'updatedAt', label: 'Sort: Recently updated' },
            { value: 'fullName', label: 'Sort: Name (A–Z)' },
            { value: 'company', label: 'Sort: Account' },
          ]}
        />
      </div>

      {selectedIds.length > 0 && can('records:update') && (
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 rounded-[var(--cl-radius-md)] border border-cl-primary/40 bg-cl-primary-10 text-sm">
          <span className="font-medium text-cl-text-primary">
            {selectedIds.length} contact{selectedIds.length === 1 ? '' : 's'} selected
          </span>
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" size="sm" loading={bulkSaving} onClick={() => void handleBulkStatus('active')}>
              Mark Active
            </Button>
            <Button variant="outline" size="sm" loading={bulkSaving} onClick={() => void handleBulkStatus('inactive')}>
              Mark Inactive
            </Button>
            <Button variant="outline" size="sm" loading={bulkSaving} onClick={() => void handleBulkStatus('archived')}>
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
                <thead className="sticky top-0 z-10 border-b border-cl-border text-xs text-cl-text-secondary bg-cl-surface">
                  <tr>
                    {can('records:update') && (
                      <th className="pl-4 pr-2 py-3 w-8">
                        <input
                          type="checkbox"
                          checked={allPageSelected}
                          onChange={() => {
                            if (allPageSelected) {
                              const s = new Set(paginated.map((c) => c.id));
                              setSelectedIds((prev) => prev.filter((id) => !s.has(id)));
                            } else {
                              setSelectedIds((prev) =>
                                Array.from(new Set([...prev, ...paginated.map((c) => c.id)]))
                              );
                            }
                          }}
                          aria-label="Select all contacts on page"
                          className="h-4 w-4 rounded border-cl-border accent-cl-primary"
                        />
                      </th>
                    )}
                    <th className="px-4 py-3 font-medium">Name</th>
                    {isVisible('company') && <th className="px-4 py-3 font-medium">Account / Company</th>}
                    {isVisible('contact') && <th className="px-4 py-3 font-medium">Email / Phone</th>}
                    {isVisible('source') && <th className="px-4 py-3 font-medium">Source & Tags</th>}
                    {isVisible('status') && <th className="px-4 py-3 font-medium">Status</th>}
                    {isVisible('owner') && <th className="px-4 py-3 font-medium">Owner</th>}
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
                              onChange={() =>
                                setSelectedIds((prev) =>
                                  prev.includes(c.id) ? prev.filter((id) => id !== c.id) : [...prev, c.id]
                                )
                              }
                              aria-label={`Select ${c.fullName}`}
                              className="h-4 w-4 rounded border-cl-border accent-cl-primary"
                            />
                          </td>
                        )}
                        <td className="px-4 py-3">
                          <button
                            type="button"
                            onClick={() => setDetailContactId(c.id)}
                            className="text-left group cursor-pointer"
                          >
                            <p className="font-medium text-cl-text-primary group-hover:text-cl-primary-deep">
                              {c.fullName}
                            </p>
                          </button>
                          <p className="text-xs text-cl-text-secondary">
                            {c.jobTitle || '—'}
                            {assigneeName ? ` · ${assigneeName}` : ''}
                          </p>
                        </td>
                        {isVisible('company') && (
                          <td className="px-4 py-3">
                            {c.accountId ? (
                              <Link
                                href={`${ROUTES.CRM.ACCOUNTS}?id=${c.accountId}`}
                                className="inline-flex items-center gap-1 text-cl-primary-deep hover:underline font-medium"
                              >
                                <Building2 className="h-3.5 w-3.5" />
                                {c.accountName || c.company}
                              </Link>
                            ) : (
                              <span className="text-cl-text-primary">{c.company || '—'}</span>
                            )}
                          </td>
                        )}
                        {isVisible('contact') && (
                          <td className="px-4 py-3">
                            <p className="text-cl-text-primary">{c.email || '—'}</p>
                            <p className="text-xs text-cl-text-secondary">{c.phone || '—'}</p>
                          </td>
                        )}
                        {isVisible('source') && (
                          <td className="px-4 py-3">
                            <p className="text-xs text-cl-text-secondary capitalize">{c.source}</p>
                            {c.tags.length > 0 && (
                              <div className="flex flex-wrap gap-1 mt-1">
                                {c.tags.slice(0, 2).map((t) => (
                                  <Badge key={t} variant="default">{t}</Badge>
                                ))}
                              </div>
                            )}
                          </td>
                        )}
                        {isVisible('status') && (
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
                        )}
                        {isVisible('owner') && (
                          <td className="px-4 py-3 text-xs text-cl-text-secondary">
                            {assigneeName ?? 'Unassigned'}
                          </td>
                        )}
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

      {/* Create / Edit Contact Dialog */}
      <Dialog
        open={formOpen}
        onClose={() => !saving && setFormOpen(false)}
        title={editing ? 'Edit contact' : 'New contact'}
        maxWidth="lg"
      >
        <form onSubmit={handleSubmit} className="flex flex-col gap-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input label="Full name" value={fullName} onChange={(e) => setFullName(e.target.value)} required />
            <Input label="Email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
            <Input label="Phone" value={phone} onChange={(e) => setPhone(e.target.value)} />
            <Select
              label="Linked account"
              value={accountId}
              onChange={(e) => setAccountId(e.target.value)}
              placeholder="No linked account"
              options={accounts.map((a) => ({ value: a.id, label: a.name }))}
            />
            {!accountId && (
              <Input label="Company (free text)" value={company} onChange={(e) => setCompany(e.target.value)} />
            )}
            <Input label="Job title" value={jobTitle} onChange={(e) => setJobTitle(e.target.value)} />
            <Input label="Department" value={department} onChange={(e) => setDepartment(e.target.value)} />
            <Input
              label="LinkedIn URL"
              placeholder="https://linkedin.com/in/..."
              value={linkedinUrl}
              onChange={(e) => setLinkedinUrl(e.target.value)}
            />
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
          </div>
          <Select
            label="Assigned owner"
            value={assignedTo}
            onChange={(e) => setAssignedTo(e.target.value)}
            placeholder="Unassigned"
            options={members.map((m) => ({
              value: m.userId,
              label: m.displayName || m.email,
            }))}
          />
          <Input
            label="Tags (comma separated)"
            placeholder="VIP, Decision Maker"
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

      {/* Contact 360° Sheet */}
      <Sheet
        open={Boolean(detailContact)}
        onClose={() => setDetailContactId(null)}
        title={detailContact?.fullName ?? 'Contact 360°'}
        description={
          detailContact
            ? [detailContact.jobTitle, detailContact.accountName || detailContact.company]
                .filter(Boolean)
                .join(' · ') || 'Contact details'
            : undefined
        }
      >
        {detailContact && (
          <div className="flex flex-col gap-5">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant={detailContact.status === 'active' ? 'success' : 'default'} className="capitalize">
                {detailContact.status}
              </Badge>
              <Badge variant="default" className="capitalize">
                {detailContact.source}
              </Badge>
              {detailContact.originLeadId && <Badge variant="primary">Converted Lead</Badge>}
              {detailContact.tags.map((t) => (
                <Badge key={t} variant="outline">{t}</Badge>
              ))}
            </div>

            <dl className="grid grid-cols-2 gap-2.5 text-xs border-b border-cl-border pb-4">
              <div>
                <dt className="text-cl-text-secondary">Email</dt>
                <dd className="text-cl-text-primary mt-0.5 truncate">{detailContact.email || '—'}</dd>
              </div>
              <div>
                <dt className="text-cl-text-secondary">Phone</dt>
                <dd className="text-cl-text-primary mt-0.5">{detailContact.phone || '—'}</dd>
              </div>
              <div>
                <dt className="text-cl-text-secondary">Account</dt>
                <dd className="mt-0.5">
                  {detailContact.accountId ? (
                    <Link
                      href={`${ROUTES.CRM.ACCOUNTS}?id=${detailContact.accountId}`}
                      className="text-cl-primary-deep hover:underline font-medium"
                    >
                      {detailContact.accountName || detailContact.company}
                    </Link>
                  ) : (
                    <span className="text-cl-text-primary">{detailContact.company || '—'}</span>
                  )}
                </dd>
              </div>
              <div>
                <dt className="text-cl-text-secondary">Owner</dt>
                <dd className="text-cl-text-primary mt-0.5">
                  {detailContact.assignedTo
                    ? memberLookup[detailContact.assignedTo] ?? 'Member'
                    : 'Unassigned'}
                </dd>
              </div>
              <div>
                <dt className="text-cl-text-secondary">Added</dt>
                <dd className="text-cl-text-primary mt-0.5">{formatDate(detailContact.createdAt)}</dd>
              </div>
            </dl>

            {can('records:create') && (
              <div className="flex flex-wrap gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  icon={<Briefcase className="h-3.5 w-3.5" />}
                  onClick={() => {
                    setQuickDealFor(detailContact);
                    setQuickDealTitle(`${detailContact.accountName || detailContact.company || detailContact.fullName} — Deal`);
                    setQuickDealValue('0');
                    setQuickDealCloseDate('');
                  }}
                >
                  New Deal
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  icon={<CheckSquare className="h-3.5 w-3.5" />}
                  onClick={() => {
                    setQuickTaskFor(detailContact);
                    setQuickTaskTitle(`Follow up with ${detailContact.fullName}`);
                    setQuickTaskDueDate(getTodayYmd());
                    setQuickTaskPriority('medium');
                  }}
                >
                  New Task
                </Button>
                <Link href={`${ROUTES.CRM.SUPPORT}?new=1&contactId=${detailContact.id}`}>
                  <Button size="sm" variant="outline" icon={<LifeBuoy className="h-3.5 w-3.5" />}>
                    Open Case
                  </Button>
                </Link>
              </div>
            )}

            <div className="border-t border-cl-border pt-3">
              <p className="text-xs font-medium text-cl-text-secondary mb-2">
                Linked Deals ({linkedDeals.length})
              </p>
              {linkedDeals.length === 0 ? (
                <p className="text-xs text-cl-text-secondary">No deals linked to this contact.</p>
              ) : (
                <ul className="space-y-1.5">
                  {linkedDeals.map((d) => (
                    <li
                      key={d.id}
                      className="flex items-center justify-between gap-2 text-xs px-2.5 py-2 rounded-[var(--cl-radius-sm)] border border-cl-border bg-cl-bg/40"
                    >
                      <Link
                        href={`${ROUTES.CRM.DEALS}?id=${d.id}`}
                        className="font-medium text-cl-text-primary hover:text-cl-primary-deep truncate"
                      >
                        {d.title}
                      </Link>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <Badge variant={d.status === 'won' ? 'success' : d.status === 'lost' ? 'error' : 'primary'}>
                          {d.stage}
                        </Badge>
                        <span className="font-medium tabular-nums">{fmtCurrency(d.value)}</span>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {linkedTickets.length > 0 && (
              <div className="border-t border-cl-border pt-3">
                <p className="text-xs font-medium text-cl-text-secondary mb-2">
                  Support Cases ({linkedTickets.length})
                </p>
                <ul className="space-y-1.5">
                  {linkedTickets.map((t) => (
                    <li
                      key={t.id}
                      className="flex items-center justify-between gap-2 text-xs px-2.5 py-2 rounded-[var(--cl-radius-sm)] border border-cl-border bg-cl-bg/40"
                    >
                      <Link
                        href={`${ROUTES.CRM.SUPPORT}?id=${t.id}`}
                        className="font-medium text-cl-text-primary hover:text-cl-primary-deep truncate"
                      >
                        {t.ticketNumber}: {t.subject}
                      </Link>
                      <Badge variant="default" className="capitalize">{t.status.replace('_', ' ')}</Badge>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <div className="border-t border-cl-border pt-3">
              <p className="text-xs font-medium text-cl-text-secondary mb-2">
                Follow-up Tasks ({linkedTasks.length})
              </p>
              {linkedTasks.length === 0 ? (
                <p className="text-xs text-cl-text-secondary">No tasks linked to this contact.</p>
              ) : (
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
              )}
            </div>

            <div className="border-t border-cl-border pt-3">
              <p className="text-xs font-medium text-cl-text-secondary mb-2">Interactions Timeline</p>
              <InteractionPanel
                entityType="contact"
                entityId={detailContact.id}
                entityName={detailContact.fullName}
                originEntity={
                  detailContact.originLeadId
                    ? { entityType: 'lead', entityId: detailContact.originLeadId, label: 'Pre-Conversion Lead' }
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

      {/* Quick Deal Modal */}
      <Dialog
        open={Boolean(quickDealFor)}
        onClose={() => !savingQuickDeal && setQuickDealFor(null)}
        title={quickDealFor ? `New deal for ${quickDealFor.fullName}` : 'New deal'}
      >
        <form onSubmit={handleQuickDealSubmit} className="flex flex-col gap-3">
          <Input label="Deal title" value={quickDealTitle} onChange={(e) => setQuickDealTitle(e.target.value)} required />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input
              label={`Value (${crmSettings.currency})`}
              type="number"
              min="0"
              value={quickDealValue}
              onChange={(e) => setQuickDealValue(e.target.value)}
              required
            />
            <Input
              label="Expected close date"
              type="date"
              value={quickDealCloseDate}
              onChange={(e) => setQuickDealCloseDate(e.target.value)}
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setQuickDealFor(null)} disabled={savingQuickDeal}>
              Cancel
            </Button>
            <Button type="submit" loading={savingQuickDeal}>
              Create deal
            </Button>
          </div>
        </form>
      </Dialog>

      {/* Quick Task Modal */}
      <Dialog
        open={Boolean(quickTaskFor)}
        onClose={() => !savingQuickTask && setQuickTaskFor(null)}
        title={quickTaskFor ? `New task for ${quickTaskFor.fullName}` : 'New task'}
      >
        <form onSubmit={handleQuickTaskSubmit} className="flex flex-col gap-3">
          <Input label="Task title" value={quickTaskTitle} onChange={(e) => setQuickTaskTitle(e.target.value)} required />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input label="Due date" type="date" value={quickTaskDueDate} onChange={(e) => setQuickTaskDueDate(e.target.value)} required />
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
            <Button type="button" variant="outline" onClick={() => setQuickTaskFor(null)} disabled={savingQuickTask}>
              Cancel
            </Button>
            <Button type="submit" loading={savingQuickTask}>
              Add task
            </Button>
          </div>
        </form>
      </Dialog>

      {/* Delete Contact Confirmation */}
      <Dialog
        open={Boolean(deleteTarget)}
        onClose={() => !deleting && setDeleteTarget(null)}
        title="Delete contact?"
        description={
          deleteTarget
            ? `Delete "${deleteTarget.fullName}"? Linked deals, tasks, and support cases will be cleanly unlinked.`
            : undefined
        }
      >
        <div className="flex justify-end gap-2 pt-2">
          <Button variant="outline" onClick={() => setDeleteTarget(null)} disabled={deleting}>
            Cancel
          </Button>
          <Button variant="danger" loading={deleting} onClick={() => void handleDelete()}>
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
      <Suspense fallback={<LoadingScreen message="Loading contacts…" />}>
        <ContactsInner />
      </Suspense>
    </CrmModuleGuard>
  );
}
