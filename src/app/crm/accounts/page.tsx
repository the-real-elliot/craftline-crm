'use client';

import { Suspense, useEffect, useMemo, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  Briefcase,
  Building2,
  Edit2,
  ExternalLink,
  Eye,
  LifeBuoy,
  Plus,
  Trash2,
  Users,
} from 'lucide-react';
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
  CRM_ACCOUNT_STATUSES,
  CRM_ACCOUNT_TIERS,
  formatCrmCurrency,
  type CrmAccount,
  type CrmAccountStatus,
  type CrmAccountTier,
  type CrmInteraction,
} from '@/lib/types/crm';
import {
  bulkUpdateAccountStatus,
  createAccount,
  deleteAccount,
  updateAccount,
} from '@/lib/services/crm-accounts-service';
import { createContact } from '@/lib/services/crm-contacts-service';
import { createDeal } from '@/lib/services/crm-deals-service';
import { getEntityInteractions } from '@/lib/services/crm-interactions-service';
import { recordCrmActivity } from '@/lib/services/crm-activities-service';
import { logActivity } from '@/lib/services/activity-service';
import {
  validateAccountInput,
  validateContactInput,
  validateDealInput,
} from '@/lib/utils/crm-validation';
import { downloadCsvFile } from '@/lib/utils/csv';

const PAGE_SIZE = 10;

const ACCOUNT_COLUMNS = [
  { id: 'name', label: 'Account', alwaysVisible: true },
  { id: 'industry', label: 'Industry & Tier' },
  { id: 'contact', label: 'Website & Contact' },
  { id: 'metrics', label: 'Pipeline & Relations' },
  { id: 'status', label: 'Status' },
  { id: 'owner', label: 'Account Owner' },
];

function AccountsInner() {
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
    tickets,
    meetings,
    members,
    crmSettings,
    loading,
    error,
    refreshCrmData,
    setAccounts,
    setContacts,
    setDeals,
    setTickets,
    setMeetings,
  } = useCrmData();

  const fmtCurrency = (v: number) => formatCrmCurrency(v, crmSettings.currency);
  const { visibleColumns, toggleColumn, isVisible } = useColumnVisibility(
    'craftline-crm-accounts-cols-v1',
    ACCOUNT_COLUMNS,
    ['name', 'industry', 'contact', 'metrics', 'status']
  );

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [tierFilter, setTierFilter] = useState('all');
  const [industryFilter, setIndustryFilter] = useState('all');
  const [sortBy, setSortBy] = useState<'updatedAt' | 'name' | 'revenue'>('updatedAt');
  const [page, setPage] = useState(1);

  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkSaving, setBulkSaving] = useState(false);

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<CrmAccount | null>(null);
  const [selectedAccountId, setSelectedAccountId] = useState<string | null>(null);
  const [dismissedQpId, setDismissedQpId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<CrmAccount | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Account Form fields
  const [name, setName] = useState('');
  const [industry, setIndustry] = useState('');
  const [accountTier, setAccountTier] = useState<CrmAccountTier>('smb');
  const [status, setStatus] = useState<CrmAccountStatus>('prospect');
  const [website, setWebsite] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [city, setCity] = useState('');
  const [country, setCountry] = useState('');
  const [billingAddress, setBillingAddress] = useState('');
  const [employeeCount, setEmployeeCount] = useState('');
  const [annualRevenue, setAnnualRevenue] = useState('');
  const [assignedTo, setAssignedTo] = useState('');
  const [tagsInput, setTagsInput] = useState('');
  const [description, setDescription] = useState('');
  const [saving, setSaving] = useState(false);

  // Detail Interactions
  const [interactionFetch, setInteractionFetch] = useState<{
    targetId: string | null;
    items: CrmInteraction[];
  }>({ targetId: null, items: [] });

  // Quick Contact & Quick Deal from Account 360°
  const [quickContactOpen, setQuickContactOpen] = useState(false);
  const [qcName, setQcName] = useState('');
  const [qcEmail, setQcEmail] = useState('');
  const [qcTitle, setQcTitle] = useState('');
  const [qcSaving, setQcSaving] = useState(false);

  const [quickDealOpen, setQuickDealOpen] = useState(false);
  const [qdTitle, setQdTitle] = useState('');
  const [qdValue, setQdValue] = useState('0');
  const [qdCloseDate, setQdCloseDate] = useState('');
  const [qdSaving, setQdSaving] = useState(false);

  const qpId = searchParams.get('id');
  const qpNew = searchParams.get('new');

  const detailAccountId = useMemo(
    () =>
      selectedAccountId ??
      (qpId && dismissedQpId !== qpId && accounts.some((a) => a.id === qpId) ? qpId : null),
    [selectedAccountId, qpId, dismissedQpId, accounts]
  );

  function setDetailAccountId(id: string | null) {
    setSelectedAccountId(id);
    if (id === null && qpId) {
      setDismissedQpId(qpId);
    }
  }

  useEffect(() => {
    if (qpNew === '1' && can('records:create')) {
      openCreate();
      router.replace(ROUTES.CRM.ACCOUNTS);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [qpNew]);

  const memberLookup = useMemo(() => {
    const map: Record<string, string> = {};
    for (const m of members) map[m.userId] = m.displayName || m.email;
    return map;
  }, [members]);

  const detailAccount = useMemo(
    () => accounts.find((a) => a.id === detailAccountId) ?? null,
    [accounts, detailAccountId]
  );

  const detailInteractions = useMemo(
    () =>
      detailAccount && interactionFetch.targetId === detailAccount.id
        ? interactionFetch.items
        : [],
    [detailAccount, interactionFetch]
  );
  const loadingInteractions =
    Boolean(detailAccount) && interactionFetch.targetId !== detailAccount?.id;

  useEffect(() => {
    if (!currentWorkspace?.id || !detailAccount) return;
    let active = true;
    const targetId = detailAccount.id;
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
  }, [currentWorkspace?.id, detailAccount]);

  const industryOptions = useMemo(() => {
    const set = new Set<string>(crmSettings.customIndustries);
    for (const a of accounts) {
      if (a.industry) set.add(a.industry);
    }
    return Array.from(set);
  }, [crmSettings.customIndustries, accounts]);

  const metricsByAccount = useMemo(() => {
    const map: Record<string, { contacts: number; openDeals: number; openValue: number; tickets: number }> = {};
    for (const a of accounts) {
      map[a.id] = { contacts: 0, openDeals: 0, openValue: 0, tickets: 0 };
    }
    for (const c of contacts) {
      if (c.accountId && map[c.accountId]) map[c.accountId].contacts += 1;
    }
    for (const d of deals) {
      if (d.accountId && map[d.accountId] && d.status === 'open') {
        map[d.accountId].openDeals += 1;
        map[d.accountId].openValue += d.value;
      }
    }
    for (const t of tickets) {
      if (t.accountId && map[t.accountId] && t.status !== 'resolved' && t.status !== 'closed') {
        map[t.accountId].tickets += 1;
      }
    }
    return map;
  }, [accounts, contacts, deals, tickets]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return accounts
      .filter((a) => {
        if (statusFilter !== 'all' && a.status !== statusFilter) return false;
        if (tierFilter !== 'all' && a.accountTier !== tierFilter) return false;
        if (industryFilter !== 'all' && a.industry !== industryFilter) return false;
        if (!q) return true;
        return (
          a.name.toLowerCase().includes(q) ||
          a.industry.toLowerCase().includes(q) ||
          a.city.toLowerCase().includes(q) ||
          a.country.toLowerCase().includes(q) ||
          a.tags.some((t) => t.toLowerCase().includes(q))
        );
      })
      .sort((a, b) => {
        if (sortBy === 'name') return a.name.localeCompare(b.name);
        if (sortBy === 'revenue') return (b.annualRevenue ?? 0) - (a.annualRevenue ?? 0);
        return b.updatedAt.getTime() - a.updatedAt.getTime();
      });
  }, [accounts, search, statusFilter, tierFilter, industryFilter, sortBy]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const paginated = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return filtered.slice(start, start + PAGE_SIZE);
  }, [filtered, safePage]);

  const accountContacts = useMemo(
    () => (detailAccount ? contacts.filter((c) => c.accountId === detailAccount.id) : []),
    [contacts, detailAccount]
  );
  const accountDeals = useMemo(
    () => (detailAccount ? deals.filter((d) => d.accountId === detailAccount.id) : []),
    [deals, detailAccount]
  );
  const accountTickets = useMemo(
    () => (detailAccount ? tickets.filter((t) => t.accountId === detailAccount.id) : []),
    [tickets, detailAccount]
  );
  const accountMeetings = useMemo(
    () => (detailAccount ? meetings.filter((m) => m.accountId === detailAccount.id) : []),
    [meetings, detailAccount]
  );

  function openCreate() {
    setEditing(null);
    setName('');
    setIndustry(crmSettings.customIndustries[0] ?? 'Technology & SaaS');
    setAccountTier('smb');
    setStatus('prospect');
    setWebsite('');
    setPhone('');
    setEmail('');
    setCity('');
    setCountry('');
    setBillingAddress('');
    setEmployeeCount('');
    setAnnualRevenue('');
    setAssignedTo('');
    setTagsInput('');
    setDescription('');
    setFormOpen(true);
  }

  function openEdit(acc: CrmAccount) {
    setEditing(acc);
    setName(acc.name);
    setIndustry(acc.industry);
    setAccountTier(acc.accountTier);
    setStatus(acc.status);
    setWebsite(acc.website);
    setPhone(acc.phone);
    setEmail(acc.email);
    setCity(acc.city);
    setCountry(acc.country);
    setBillingAddress(acc.billingAddress);
    setEmployeeCount(acc.employeeCount !== null ? String(acc.employeeCount) : '');
    setAnnualRevenue(acc.annualRevenue !== null ? String(acc.annualRevenue) : '');
    setAssignedTo(acc.assignedTo ?? '');
    setTagsInput(acc.tags.join(', '));
    setDescription(acc.description);
    setFormOpen(true);
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!user || !currentWorkspace || !currentOrganization) return;

    const empNum = employeeCount.trim() ? Number(employeeCount) : null;
    const revNum = annualRevenue.trim() ? Number(annualRevenue) : null;
    const check = validateAccountInput({
      name,
      email,
      website,
      phone,
      employeeCount: empNum,
      annualRevenue: revNum,
    });
    if (!check.valid) {
      addToast('error', check.error ?? 'Invalid account details.');
      return;
    }

    const tags = tagsInput
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean);

    setSaving(true);
    try {
      if (editing) {
        const trimmedName = name.trim();
        await updateAccount(
          editing.id,
          {
            name: trimmedName,
            industry,
            accountTier,
            status,
            website,
            phone,
            email,
            city,
            country,
            billingAddress,
            employeeCount: empNum,
            annualRevenue: revNum,
            assignedTo: assignedTo || null,
            tags,
            description,
          },
          { workspaceId: currentWorkspace.id, previousName: editing.name }
        );
        await logActivity({
          userId: user.uid,
          workspaceId: currentWorkspace.id,
          organizationId: currentOrganization.id,
          action: 'crm.account.updated',
          entityType: 'crmAccount',
          entityId: editing.id,
          metadata: { name: trimmedName },
        }).catch(() => {});

        setAccounts((prev) =>
          prev.map((a) =>
            a.id === editing.id
              ? {
                  ...a,
                  name: trimmedName,
                  industry: industry.trim(),
                  accountTier,
                  status,
                  website: website.trim(),
                  phone: phone.trim(),
                  email: email.trim().toLowerCase(),
                  city: city.trim(),
                  country: country.trim(),
                  billingAddress: billingAddress.trim(),
                  employeeCount: empNum,
                  annualRevenue: revNum,
                  assignedTo: assignedTo || null,
                  tags,
                  description: description.trim(),
                  updatedAt: new Date(),
                }
              : a
          )
        );
        if (trimmedName !== editing.name) {
          setContacts((prev) =>
            prev.map((c) =>
              c.accountId === editing.id ? { ...c, accountName: trimmedName, company: trimmedName } : c
            )
          );
          setDeals((prev) =>
            prev.map((d) => (d.accountId === editing.id ? { ...d, accountName: trimmedName } : d))
          );
          setTickets((prev) =>
            prev.map((t) => (t.accountId === editing.id ? { ...t, accountName: trimmedName } : t))
          );
        }
        addToast('success', 'Account updated.');
      } else {
        const created = await createAccount({
          organizationId: currentOrganization.id,
          workspaceId: currentWorkspace.id,
          createdBy: user.uid,
          name,
          industry,
          accountTier,
          status,
          website,
          phone,
          email,
          city,
          country,
          billingAddress,
          employeeCount: empNum,
          annualRevenue: revNum,
          assignedTo: assignedTo || null,
          tags,
          description,
        });
        await Promise.all([
          logActivity({
            userId: user.uid,
            workspaceId: currentWorkspace.id,
            organizationId: currentOrganization.id,
            action: 'crm.account.created',
            entityType: 'crmAccount',
            entityId: created.id,
            metadata: { name: created.name },
          }).catch(() => {}),
          recordCrmActivity({
            organizationId: currentOrganization.id,
            workspaceId: currentWorkspace.id,
            activityType: 'account_update',
            entityType: 'account',
            entityId: created.id,
            entityName: created.name,
            subject: `Account created: ${created.name}`,
            actorId: user.uid,
            actorName: memberLookup[user.uid] ?? user.email ?? 'Member',
          }).catch(() => {}),
        ]);
        setAccounts((prev) => [created, ...prev]);
        addToast('success', 'Account created.');
      }
      setFormOpen(false);
    } catch (err) {
      addToast('error', err instanceof Error ? err.message : 'Unable to save account.');
    } finally {
      setSaving(false);
    }
  }

  async function handleBulkStatus(nextStatus: CrmAccountStatus) {
    if (!user || !currentWorkspace || !currentOrganization || selectedIds.length === 0) return;
    setBulkSaving(true);
    try {
      await bulkUpdateAccountStatus(selectedIds, nextStatus);
      const idSet = new Set(selectedIds);
      setAccounts((prev) =>
        prev.map((a) => (idSet.has(a.id) ? { ...a, status: nextStatus, updatedAt: new Date() } : a))
      );
      setSelectedIds([]);
      addToast('success', `Updated ${idSet.size} accounts to ${nextStatus}.`);
    } catch (err) {
      addToast('error', err instanceof Error ? err.message : 'Unable to update accounts.');
    } finally {
      setBulkSaving(false);
    }
  }

  async function handleDelete() {
    if (!deleteTarget || !currentWorkspace || !currentOrganization || !user) return;
    setDeleting(true);
    try {
      const deletedId = deleteTarget.id;
      await deleteAccount(deletedId, currentWorkspace.id);
      await logActivity({
        userId: user.uid,
        workspaceId: currentWorkspace.id,
        organizationId: currentOrganization.id,
        action: 'crm.account.deleted',
        entityType: 'crmAccount',
        entityId: deletedId,
        metadata: { name: deleteTarget.name },
      }).catch(() => {});

      setAccounts((prev) => prev.filter((a) => a.id !== deletedId));
      setContacts((prev) =>
        prev.map((c) => (c.accountId === deletedId ? { ...c, accountId: null, accountName: '' } : c))
      );
      setDeals((prev) =>
        prev.map((d) => (d.accountId === deletedId ? { ...d, accountId: null, accountName: '' } : d))
      );
      setTickets((prev) =>
        prev.map((t) => (t.accountId === deletedId ? { ...t, accountId: null, accountName: '' } : t))
      );
      setMeetings((prev) =>
        prev.map((m) => (m.accountId === deletedId ? { ...m, accountId: null, accountName: '' } : m))
      );
      setSelectedIds((prev) => prev.filter((id) => id !== deletedId));
      if (detailAccountId === deletedId) setDetailAccountId(null);
      setDeleteTarget(null);
      addToast('info', 'Account deleted and linked records unlinked.');
    } catch (err) {
      addToast('error', err instanceof Error ? err.message : 'Unable to delete account.');
    } finally {
      setDeleting(false);
    }
  }

  async function handleQuickContact(e: FormEvent) {
    e.preventDefault();
    if (!detailAccount || !user || !currentWorkspace || !currentOrganization) return;
    const check = validateContactInput({ fullName: qcName, email: qcEmail });
    if (!check.valid) {
      addToast('error', check.error ?? 'Invalid contact.');
      return;
    }
    setQcSaving(true);
    try {
      const created = await createContact({
        organizationId: currentOrganization.id,
        workspaceId: currentWorkspace.id,
        createdBy: user.uid,
        fullName: qcName,
        email: qcEmail,
        jobTitle: qcTitle,
        company: detailAccount.name,
        accountId: detailAccount.id,
        accountName: detailAccount.name,
        assignedTo: detailAccount.assignedTo,
      });
      setContacts((prev) => [created, ...prev]);
      setQuickContactOpen(false);
      setQcName('');
      setQcEmail('');
      setQcTitle('');
      addToast('success', `Contact added to ${detailAccount.name}.`);
    } catch (err) {
      addToast('error', err instanceof Error ? err.message : 'Unable to create contact.');
    } finally {
      setQcSaving(false);
    }
  }

  async function handleQuickDeal(e: FormEvent) {
    e.preventDefault();
    if (!detailAccount || !user || !currentWorkspace || !currentOrganization) return;
    const val = Number(qdValue);
    const check = validateDealInput({
      title: qdTitle,
      value: val,
      expectedCloseDate: qdCloseDate || undefined,
    });
    if (!check.valid) {
      addToast('error', check.error ?? 'Invalid deal.');
      return;
    }
    setQdSaving(true);
    try {
      const created = await createDeal({
        organizationId: currentOrganization.id,
        workspaceId: currentWorkspace.id,
        createdBy: user.uid,
        title: qdTitle,
        value: val,
        stage: 'qualified',
        expectedCloseDate: qdCloseDate,
        accountId: detailAccount.id,
        accountName: detailAccount.name,
        assignedTo: detailAccount.assignedTo,
      });
      setDeals((prev) => [created, ...prev]);
      setQuickDealOpen(false);
      setQdTitle('');
      setQdValue('0');
      setQdCloseDate('');
      addToast('success', `Deal created for ${detailAccount.name}.`);
    } catch (err) {
      addToast('error', err instanceof Error ? err.message : 'Unable to create deal.');
    } finally {
      setQdSaving(false);
    }
  }

  function handleExportCsv() {
    downloadCsvFile(
      'craftline-accounts.csv',
      ['Account Name', 'Industry', 'Tier', 'Status', 'Website', 'Phone', 'Email', 'Annual Revenue', 'Employees', 'City', 'Country', 'Owner'],
      filtered.map((a) => [
        a.name,
        a.industry,
        a.accountTier,
        a.status,
        a.website,
        a.phone,
        a.email,
        a.annualRevenue ?? '',
        a.employeeCount ?? '',
        a.city,
        a.country,
        a.assignedTo ? memberLookup[a.assignedTo] ?? a.assignedTo : 'Unassigned',
      ])
    );
  }

  if (loading) {
    return <LoadingScreen message="Loading accounts…" />;
  }

  if (error) {
    return (
      <div className="flex flex-col gap-6">
        <CrmSubnav />
        <ErrorState
          title="Unable to load accounts"
          message={error}
          onRetry={() => void refreshCrmData(true)}
        />
      </div>
    );
  }

  const allPageSelected =
    paginated.length > 0 && paginated.every((a) => selectedIds.includes(a.id));

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-cl-text-primary">Accounts</h1>
          <p className="text-sm text-cl-text-secondary mt-1">
            Companies, B2B customer accounts, revenue rollups, and 360° relationship views ({accounts.length} total).
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <CrmColumnPicker
            options={ACCOUNT_COLUMNS}
            visibleColumns={visibleColumns}
            onToggle={toggleColumn}
          />
          {filtered.length > 0 && (
            <DocumentsButton onClick={handleExportCsv}>Export CSV</DocumentsButton>
          )}
          {can('records:create') && (
            <Button size="sm" icon={<Plus className="h-4 w-4" />} onClick={openCreate}>
              New account
            </Button>
          )}
        </div>
      </div>

      <CrmSubnav />

      <div className="grid grid-cols-1 sm:grid-cols-5 gap-3">
        <div className="sm:col-span-2">
          <Input
            placeholder="Search accounts by name, industry, city, tag…"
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
            ...CRM_ACCOUNT_STATUSES,
          ]}
        />
        <Select
          value={tierFilter}
          onChange={(e) => {
            setTierFilter(e.target.value);
            setPage(1);
          }}
          options={[
            { value: 'all', label: 'All tiers' },
            ...CRM_ACCOUNT_TIERS,
          ]}
        />
        <Select
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value as 'updatedAt' | 'name' | 'revenue')}
          options={[
            { value: 'updatedAt', label: 'Sort: Recently updated' },
            { value: 'name', label: 'Sort: Name (A–Z)' },
            { value: 'revenue', label: 'Sort: Annual revenue' },
          ]}
        />
      </div>

      {industryOptions.length > 0 && (
        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          <span className="text-xs text-cl-text-secondary shrink-0">Industry:</span>
          <button
            type="button"
            onClick={() => {
              setIndustryFilter('all');
              setPage(1);
            }}
            className={`h-7 px-2.5 rounded-full text-xs font-medium whitespace-nowrap cursor-pointer border ${
              industryFilter === 'all'
                ? 'bg-cl-primary-10 text-cl-primary-deep border-cl-primary/30'
                : 'border-cl-border text-cl-text-secondary hover:text-cl-text-primary'
            }`}
          >
            All
          </button>
          {industryOptions.map((ind) => (
            <button
              key={ind}
              type="button"
              onClick={() => {
                setIndustryFilter(ind);
                setPage(1);
              }}
              className={`h-7 px-2.5 rounded-full text-xs font-medium whitespace-nowrap cursor-pointer border ${
                industryFilter === ind
                  ? 'bg-cl-primary-10 text-cl-primary-deep border-cl-primary/30'
                  : 'border-cl-border text-cl-text-secondary hover:text-cl-text-primary'
              }`}
            >
              {ind}
            </button>
          ))}
        </div>
      )}

      {selectedIds.length > 0 && can('records:update') && (
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 rounded-[var(--cl-radius-md)] border border-cl-primary/40 bg-cl-primary-10 text-sm">
          <span className="font-medium text-cl-text-primary">
            {selectedIds.length} account{selectedIds.length === 1 ? '' : 's'} selected
          </span>
          <div className="flex flex-wrap items-center gap-2">
            {(['customer', 'prospect', 'partner', 'inactive'] as CrmAccountStatus[]).map((st) => (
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
              icon={Building2}
              title="No accounts found"
              description="Add customer and prospect companies to group contacts, deals, meetings, and support cases."
              actionLabel={can('records:create') ? 'Create account' : undefined}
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
                          aria-label="Select all accounts on page"
                          className="h-4 w-4 rounded border-cl-border accent-cl-primary"
                        />
                      </th>
                    )}
                    <th className="px-4 py-3 font-medium">Account</th>
                    {isVisible('industry') && <th className="px-4 py-3 font-medium">Industry & Tier</th>}
                    {isVisible('contact') && <th className="px-4 py-3 font-medium">Website & Contact</th>}
                    {isVisible('metrics') && <th className="px-4 py-3 font-medium">Open Pipeline</th>}
                    {isVisible('status') && <th className="px-4 py-3 font-medium">Status</th>}
                    {isVisible('owner') && <th className="px-4 py-3 font-medium">Owner</th>}
                    <th className="px-4 py-3 font-medium text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-cl-border">
                  {paginated.map((acc) => {
                    const stats = metricsByAccount[acc.id] ?? {
                      contacts: 0,
                      openDeals: 0,
                      openValue: 0,
                      tickets: 0,
                    };
                    return (
                      <tr key={acc.id} className="hover:bg-cl-primary-10/25 transition-colors">
                        {can('records:update') && (
                          <td className="pl-4 pr-2 py-3">
                            <input
                              type="checkbox"
                              checked={selectedIds.includes(acc.id)}
                              onChange={() =>
                                setSelectedIds((prev) =>
                                  prev.includes(acc.id)
                                    ? prev.filter((x) => x !== acc.id)
                                    : [...prev, acc.id]
                                )
                              }
                              aria-label={`Select ${acc.name}`}
                              className="h-4 w-4 rounded border-cl-border accent-cl-primary"
                            />
                          </td>
                        )}
                        <td className="px-4 py-3">
                          <button
                            type="button"
                            onClick={() => setDetailAccountId(acc.id)}
                            className="text-left group cursor-pointer"
                          >
                            <p className="font-medium text-cl-text-primary group-hover:text-cl-primary-deep">
                              {acc.name}
                            </p>
                          </button>
                          <p className="text-xs text-cl-text-secondary">
                            {[acc.city, acc.country].filter(Boolean).join(', ') || 'No location'}
                          </p>
                        </td>
                        {isVisible('industry') && (
                          <td className="px-4 py-3">
                            <p className="text-cl-text-primary">{acc.industry || '—'}</p>
                            <p className="text-xs text-cl-text-secondary capitalize">
                              {acc.accountTier.replace('_', ' ')}
                              {acc.employeeCount ? ` · ${acc.employeeCount} emp` : ''}
                            </p>
                          </td>
                        )}
                        {isVisible('contact') && (
                          <td className="px-4 py-3">
                            <p className="text-cl-text-primary truncate max-w-[180px]">
                              {acc.website || acc.email || '—'}
                            </p>
                            <p className="text-xs text-cl-text-secondary">{acc.phone || '—'}</p>
                          </td>
                        )}
                        {isVisible('metrics') && (
                          <td className="px-4 py-3 tabular-nums">
                            <p className="font-medium text-cl-text-primary">
                              {fmtCurrency(stats.openValue)}
                            </p>
                            <p className="text-xs text-cl-text-secondary">
                              {stats.contacts} contacts · {stats.openDeals} deals
                              {stats.tickets > 0 ? ` · ${stats.tickets} cases` : ''}
                            </p>
                          </td>
                        )}
                        {isVisible('status') && (
                          <td className="px-4 py-3">
                            <Badge
                              variant={
                                acc.status === 'customer'
                                  ? 'success'
                                  : acc.status === 'prospect' || acc.status === 'partner'
                                    ? 'primary'
                                    : acc.status === 'churned'
                                      ? 'error'
                                      : 'default'
                              }
                              className="capitalize"
                            >
                              {acc.status}
                            </Badge>
                          </td>
                        )}
                        {isVisible('owner') && (
                          <td className="px-4 py-3 text-xs text-cl-text-secondary">
                            {acc.assignedTo ? memberLookup[acc.assignedTo] ?? 'Member' : 'Unassigned'}
                          </td>
                        )}
                        <td className="px-4 py-3 text-right">
                          <div className="inline-flex items-center gap-1">
                            <Button
                              variant="ghost"
                              size="sm"
                              aria-label={`View ${acc.name}`}
                              onClick={() => setDetailAccountId(acc.id)}
                            >
                              <Eye className="h-4 w-4" />
                            </Button>
                            {can('records:update') && (
                              <Button
                                variant="ghost"
                                size="sm"
                                aria-label={`Edit ${acc.name}`}
                                onClick={() => openEdit(acc)}
                              >
                                <Edit2 className="h-4 w-4" />
                              </Button>
                            )}
                            {can('records:delete') && (
                              <Button
                                variant="ghost"
                                size="sm"
                                aria-label={`Delete ${acc.name}`}
                                onClick={() => setDeleteTarget(acc)}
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
            Page {safePage} of {totalPages} ({filtered.length} accounts)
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

      {/* Create / Edit Account Dialog */}
      <Dialog
        open={formOpen}
        onClose={() => !saving && setFormOpen(false)}
        title={editing ? 'Edit account' : 'New account'}
        maxWidth="lg"
      >
        <form onSubmit={handleSubmit} className="flex flex-col gap-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input
              label="Account / Company name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
            />
            <Select
              label="Industry"
              value={industry}
              onChange={(e) => setIndustry(e.target.value)}
              options={industryOptions.map((ind) => ({ value: ind, label: ind }))}
            />
            <Select
              label="Account tier"
              value={accountTier}
              onChange={(e) => setAccountTier(e.target.value as CrmAccountTier)}
              options={CRM_ACCOUNT_TIERS}
            />
            <Select
              label="Status"
              value={status}
              onChange={(e) => setStatus(e.target.value as CrmAccountStatus)}
              options={CRM_ACCOUNT_STATUSES}
            />
            <Input
              label="Website"
              placeholder="https://acme.com"
              value={website}
              onChange={(e) => setWebsite(e.target.value)}
            />
            <Input label="Phone" value={phone} onChange={(e) => setPhone(e.target.value)} />
            <Input label="Billing / Main email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
            <Select
              label="Account owner"
              value={assignedTo}
              onChange={(e) => setAssignedTo(e.target.value)}
              placeholder="Unassigned"
              options={members.map((m) => ({
                value: m.userId,
                label: m.displayName || m.email,
              }))}
            />
            <Input
              label="Employees"
              type="number"
              min="0"
              value={employeeCount}
              onChange={(e) => setEmployeeCount(e.target.value)}
            />
            <Input
              label={`Annual revenue (${crmSettings.currency})`}
              type="number"
              min="0"
              value={annualRevenue}
              onChange={(e) => setAnnualRevenue(e.target.value)}
            />
            <Input label="City" value={city} onChange={(e) => setCity(e.target.value)} />
            <Input label="Country" value={country} onChange={(e) => setCountry(e.target.value)} />
          </div>
          <Input
            label="Billing address"
            value={billingAddress}
            onChange={(e) => setBillingAddress(e.target.value)}
          />
          <Input
            label="Tags (comma separated)"
            placeholder="Enterprise, Strategic, Q4"
            value={tagsInput}
            onChange={(e) => setTagsInput(e.target.value)}
          />
          <Textarea label="Account notes" value={description} onChange={(e) => setDescription(e.target.value)} />
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setFormOpen(false)} disabled={saving}>
              Cancel
            </Button>
            <Button type="submit" loading={saving}>
              {editing ? 'Save changes' : 'Create account'}
            </Button>
          </div>
        </form>
      </Dialog>

      {/* Account 360° Customer Profile Sheet */}
      <Sheet
        open={Boolean(detailAccount)}
        onClose={() => setDetailAccountId(null)}
        title={detailAccount?.name ?? 'Account 360°'}
        description={
          detailAccount
            ? `${detailAccount.industry || 'Company'} · ${detailAccount.accountTier.replace('_', ' ')} · ${detailAccount.status}`
            : undefined
        }
      >
        {detailAccount && (
          <div className="flex flex-col gap-5">
            <div className="grid grid-cols-3 gap-2">
              <div className="p-2.5 rounded-[var(--cl-radius-md)] border border-cl-border bg-cl-bg/40">
                <p className="text-[11px] text-cl-text-secondary">Open Pipeline</p>
                <p className="text-sm font-semibold text-cl-text-primary tabular-nums mt-0.5">
                  {fmtCurrency(
                    accountDeals.filter((d) => d.status === 'open').reduce((s, d) => s + d.value, 0)
                  )}
                </p>
              </div>
              <div className="p-2.5 rounded-[var(--cl-radius-md)] border border-cl-border bg-cl-bg/40">
                <p className="text-[11px] text-cl-text-secondary">Won Revenue</p>
                <p className="text-sm font-semibold text-cl-success tabular-nums mt-0.5">
                  {fmtCurrency(
                    accountDeals.filter((d) => d.status === 'won').reduce((s, d) => s + d.value, 0)
                  )}
                </p>
              </div>
              <div className="p-2.5 rounded-[var(--cl-radius-md)] border border-cl-border bg-cl-bg/40">
                <p className="text-[11px] text-cl-text-secondary">Open Cases</p>
                <p className="text-sm font-semibold text-cl-text-primary tabular-nums mt-0.5">
                  {accountTickets.filter((t) => t.status !== 'resolved' && t.status !== 'closed').length}
                </p>
              </div>
            </div>

            <dl className="grid grid-cols-2 gap-2.5 text-xs border-b border-cl-border pb-4">
              <div>
                <dt className="text-cl-text-secondary">Website</dt>
                <dd className="text-cl-text-primary mt-0.5">
                  {detailAccount.website ? (
                    <a
                      href={detailAccount.website}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-cl-primary-deep hover:underline"
                    >
                      {detailAccount.website}
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  ) : (
                    '—'
                  )}
                </dd>
              </div>
              <div>
                <dt className="text-cl-text-secondary">Phone / Email</dt>
                <dd className="text-cl-text-primary mt-0.5">
                  {[detailAccount.phone, detailAccount.email].filter(Boolean).join(' · ') || '—'}
                </dd>
              </div>
              <div>
                <dt className="text-cl-text-secondary">Location</dt>
                <dd className="text-cl-text-primary mt-0.5">
                  {[detailAccount.city, detailAccount.country].filter(Boolean).join(', ') || '—'}
                </dd>
              </div>
              <div>
                <dt className="text-cl-text-secondary">Account Owner</dt>
                <dd className="text-cl-text-primary mt-0.5">
                  {detailAccount.assignedTo
                    ? memberLookup[detailAccount.assignedTo] ?? 'Member'
                    : 'Unassigned'}
                </dd>
              </div>
            </dl>

            {can('records:create') && (
              <div className="flex flex-wrap gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  icon={<Users className="h-3.5 w-3.5" />}
                  onClick={() => {
                    setQcName('');
                    setQcEmail('');
                    setQcTitle('');
                    setQuickContactOpen(true);
                  }}
                >
                  Add Contact
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  icon={<Briefcase className="h-3.5 w-3.5" />}
                  onClick={() => {
                    setQdTitle(`${detailAccount.name} — Expansion`);
                    setQdValue('0');
                    setQdCloseDate('');
                    setQuickDealOpen(true);
                  }}
                >
                  New Deal
                </Button>
                <Link href={`${ROUTES.CRM.SUPPORT}?new=1&accountId=${detailAccount.id}`}>
                  <Button size="sm" variant="outline" icon={<LifeBuoy className="h-3.5 w-3.5" />}>
                    Open Case
                  </Button>
                </Link>
              </div>
            )}

            <div className="border-t border-cl-border pt-3">
              <p className="text-xs font-medium text-cl-text-secondary mb-2">
                Contacts ({accountContacts.length})
              </p>
              {accountContacts.length === 0 ? (
                <p className="text-xs text-cl-text-secondary">No linked contacts.</p>
              ) : (
                <ul className="space-y-1.5">
                  {accountContacts.map((c) => (
                    <li
                      key={c.id}
                      className="flex items-center justify-between gap-2 text-xs px-2.5 py-2 rounded-[var(--cl-radius-sm)] border border-cl-border bg-cl-bg/40"
                    >
                      <Link
                        href={`${ROUTES.CRM.CONTACTS}?id=${c.id}`}
                        className="font-medium text-cl-text-primary hover:text-cl-primary-deep truncate"
                      >
                        {c.fullName}
                      </Link>
                      <span className="text-cl-text-secondary truncate">{c.jobTitle || c.email}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="border-t border-cl-border pt-3">
              <p className="text-xs font-medium text-cl-text-secondary mb-2">
                Deals & Opportunities ({accountDeals.length})
              </p>
              {accountDeals.length === 0 ? (
                <p className="text-xs text-cl-text-secondary">No deals associated with this account.</p>
              ) : (
                <ul className="space-y-1.5">
                  {accountDeals.map((d) => (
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

            {accountTickets.length > 0 && (
              <div className="border-t border-cl-border pt-3">
                <p className="text-xs font-medium text-cl-text-secondary mb-2">
                  Support Cases ({accountTickets.length})
                </p>
                <ul className="space-y-1.5">
                  {accountTickets.map((t) => (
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
                      <Badge variant={t.priority === 'urgent' ? 'error' : 'default'} className="capitalize">
                        {t.status.replace('_', ' ')}
                      </Badge>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {accountMeetings.length > 0 && (
              <div className="border-t border-cl-border pt-3">
                <p className="text-xs font-medium text-cl-text-secondary mb-2">
                  Meetings ({accountMeetings.length})
                </p>
                <ul className="space-y-1.5">
                  {accountMeetings.map((m) => (
                    <li
                      key={m.id}
                      className="flex items-center justify-between gap-2 text-xs px-2.5 py-2 rounded-[var(--cl-radius-sm)] border border-cl-border bg-cl-bg/40"
                    >
                      <span className="font-medium text-cl-text-primary truncate">{m.title}</span>
                      <Badge variant="default" className="capitalize">
                        {m.status}
                      </Badge>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <div className="border-t border-cl-border pt-3">
              <p className="text-xs font-medium text-cl-text-secondary mb-2">Account Activity</p>
              <InteractionPanel
                entityType="account"
                entityId={detailAccount.id}
                entityName={detailAccount.name}
                interactions={detailInteractions}
                memberLookup={memberLookup}
                loading={loadingInteractions}
                onRecorded={(created) =>
                  setInteractionFetch((prev) => ({
                    targetId: detailAccount.id,
                    items:
                      prev.targetId === detailAccount.id ? [created, ...prev.items] : [created],
                  }))
                }
                onDeleted={(id) =>
                  setInteractionFetch((prev) => ({
                    targetId: prev.targetId,
                    items: prev.items.filter((i) => i.id !== id),
                  }))
                }
              />
            </div>
          </div>
        )}
      </Sheet>

      {/* Quick Contact Dialog */}
      <Dialog
        open={quickContactOpen}
        onClose={() => !qcSaving && setQuickContactOpen(false)}
        title={`Add contact to ${detailAccount?.name ?? 'account'}`}
      >
        <form onSubmit={handleQuickContact} className="flex flex-col gap-3">
          <Input label="Full name" value={qcName} onChange={(e) => setQcName(e.target.value)} required />
          <Input label="Email" type="email" value={qcEmail} onChange={(e) => setQcEmail(e.target.value)} required />
          <Input label="Job title" value={qcTitle} onChange={(e) => setQcTitle(e.target.value)} />
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setQuickContactOpen(false)} disabled={qcSaving}>
              Cancel
            </Button>
            <Button type="submit" loading={qcSaving}>
              Add contact
            </Button>
          </div>
        </form>
      </Dialog>

      {/* Quick Deal Dialog */}
      <Dialog
        open={quickDealOpen}
        onClose={() => !qdSaving && setQuickDealOpen(false)}
        title={`New deal for ${detailAccount?.name ?? 'account'}`}
      >
        <form onSubmit={handleQuickDeal} className="flex flex-col gap-3">
          <Input label="Deal title" value={qdTitle} onChange={(e) => setQdTitle(e.target.value)} required />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input
              label={`Value (${crmSettings.currency})`}
              type="number"
              min="0"
              value={qdValue}
              onChange={(e) => setQdValue(e.target.value)}
              required
            />
            <Input
              label="Expected close date"
              type="date"
              value={qdCloseDate}
              onChange={(e) => setQdCloseDate(e.target.value)}
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setQuickDealOpen(false)} disabled={qdSaving}>
              Cancel
            </Button>
            <Button type="submit" loading={qdSaving}>
              Create deal
            </Button>
          </div>
        </form>
      </Dialog>

      {/* Delete Confirmation */}
      <Dialog
        open={Boolean(deleteTarget)}
        onClose={() => !deleting && setDeleteTarget(null)}
        title="Delete account?"
        description={
          deleteTarget
            ? `Delete "${deleteTarget.name}"? Linked contacts, deals, support cases, and meetings will be unlinked rather than deleted.`
            : undefined
        }
      >
        <div className="flex justify-end gap-2 pt-2">
          <Button variant="outline" onClick={() => setDeleteTarget(null)} disabled={deleting}>
            Cancel
          </Button>
          <Button variant="danger" loading={deleting} onClick={() => void handleDelete()}>
            Delete account
          </Button>
        </div>
      </Dialog>
    </div>
  );
}

export default function CrmAccountsPage() {
  return (
    <CrmModuleGuard>
      <Suspense fallback={<LoadingScreen message="Loading accounts…" />}>
        <AccountsInner />
      </Suspense>
    </CrmModuleGuard>
  );
}
