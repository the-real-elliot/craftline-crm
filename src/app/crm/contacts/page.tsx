'use client';

import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Edit2, Eye, Plus, Trash2, Users } from 'lucide-react';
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
import { LoadingScreen } from '@/components/feedback/loading-screen';
import { useToast } from '@/components/feedback/toast';
import { useAuth } from '@/lib/hooks/use-auth';
import { useWorkspace } from '@/lib/hooks/use-workspace';
import { usePermissions } from '@/lib/hooks/use-permissions';
import {
  CRM_SOURCES,
  type CrmContact,
  type CrmContactStatus,
  type CrmInteraction,
  type CrmSource,
} from '@/lib/types/crm';
import type { WorkspaceMember } from '@/lib/types/member';
import {
  createContact,
  deleteContact,
  getWorkspaceContacts,
  updateContact,
} from '@/lib/services/crm-contacts-service';
import { getWorkspaceMembers } from '@/lib/services/member-service';
import { getWorkspaceInteractions } from '@/lib/services/crm-interactions-service';
import { logActivity } from '@/lib/services/activity-service';
import { validateContactInput } from '@/lib/utils/crm-validation';
import { formatDate } from '@/lib/utils/format';

const PAGE_SIZE = 10;

function ContactsInner() {
  const { user } = useAuth();
  const { currentWorkspace, currentOrganization } = useWorkspace();
  const { can } = usePermissions();
  const { addToast } = useToast();

  const [contacts, setContacts] = useState<CrmContact[]>([]);
  const [members, setMembers] = useState<WorkspaceMember[]>([]);
  const [interactions, setInteractions] = useState<CrmInteraction[]>([]);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [sortBy, setSortBy] = useState<'updatedAt' | 'fullName' | 'company'>('updatedAt');
  const [page, setPage] = useState(1);

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<CrmContact | null>(null);
  const [detailContact, setDetailContact] = useState<CrmContact | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<CrmContact | null>(null);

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

  useEffect(() => {
    if (!currentWorkspace?.id) return;
    let mounted = true;
    const wsId = currentWorkspace.id;

    Promise.all([
      getWorkspaceContacts(wsId),
      getWorkspaceMembers(wsId).catch(() => []),
      getWorkspaceInteractions(wsId, 50).catch(() => []),
    ])
      .then(([c, m, i]) => {
        if (!mounted) return;
        setContacts(c);
        setMembers(m);
        setInteractions(i);
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });

    return () => {
      mounted = false;
    };
  }, [currentWorkspace?.id]);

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
  const paginated = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE;
    return filtered.slice(start, start + PAGE_SIZE);
  }, [filtered, page]);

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
        await updateContact(editing.id, {
          fullName: fullName.trim(),
          email,
          phone: phone.trim(),
          company: company.trim(),
          jobTitle: jobTitle.trim(),
          source,
          tags,
          status,
          assignedTo: assignedTo || null,
          notes: notes.trim(),
        });
        setContacts((prev) =>
          prev.map((c) =>
            c.id === editing.id
              ? {
                  ...c,
                  fullName: fullName.trim(),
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

  async function handleDelete() {
    if (!deleteTarget) return;
    try {
      await deleteContact(deleteTarget.id);
      setContacts((prev) => prev.filter((c) => c.id !== deleteTarget.id));
      setDeleteTarget(null);
      addToast('info', 'Contact deleted.');
    } catch (err) {
      addToast('error', err instanceof Error ? err.message : 'Unable to delete contact.');
    }
  }

  if (loading) {
    return <LoadingScreen message="Loading contacts…" />;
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
        {can('records:create') && (
          <Button size="sm" icon={<Plus className="h-4 w-4" />} onClick={openCreate}>
            New contact
          </Button>
        )}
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
                    <th className="px-4 py-3 font-medium">Name</th>
                    <th className="px-4 py-3 font-medium">Company</th>
                    <th className="px-4 py-3 font-medium">Email / Phone</th>
                    <th className="px-4 py-3 font-medium">Status</th>
                    <th className="px-4 py-3 font-medium text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-cl-border">
                  {paginated.map((c) => (
                    <tr key={c.id} className="hover:bg-cl-primary-10/25 transition-colors">
                      <td className="px-4 py-3">
                        <p className="font-medium text-cl-text-primary">{c.fullName}</p>
                        <p className="text-xs text-cl-text-secondary">{c.jobTitle || '—'}</p>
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
                            onClick={() => setDetailContact(c)}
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
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      {totalPages > 1 && (
        <div className="flex items-center justify-between text-xs text-cl-text-secondary">
          <span>
            Page {page} of {totalPages} ({filtered.length} contacts)
          </span>
          <div className="flex gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={page <= 1}
              onClick={() => setPage((p) => p - 1)}
            >
              Previous
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => p + 1)}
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
            <Button variant="outline" onClick={() => setFormOpen(false)} disabled={saving}>
              Cancel
            </Button>
            <Button type="submit" loading={saving}>
              {editing ? 'Save changes' : 'Create contact'}
            </Button>
          </div>
        </form>
      </Dialog>

      {/* Contact Details + Interaction History */}
      <Sheet
        open={Boolean(detailContact)}
        onClose={() => setDetailContact(null)}
        title={detailContact?.fullName ?? 'Contact'}
        description={
          detailContact
            ? `${detailContact.jobTitle || 'Role N/A'} at ${detailContact.company || 'Company N/A'}`
            : undefined
        }
      >
        {detailContact && (
          <div className="flex flex-col gap-4">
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
                <span className="text-cl-text-secondary">Created: </span>
                <span className="text-cl-text-primary">{formatDate(detailContact.createdAt)}</span>
              </div>
              <div>
                <span className="text-cl-text-secondary">Updated: </span>
                <span className="text-cl-text-primary">{formatDate(detailContact.updatedAt)}</span>
              </div>
            </div>
            {detailContact.notes && (
              <p className="text-sm text-cl-text-secondary">{detailContact.notes}</p>
            )}
            <InteractionPanel
              entityType="contact"
              entityId={detailContact.id}
              entityName={detailContact.fullName}
              interactions={interactions}
              onRecorded={(created) => setInteractions((prev) => [created, ...prev])}
            />
          </div>
        )}
      </Sheet>

      {/* Delete Confirmation */}
      <Dialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Delete contact?"
        description={`Permanently remove ${deleteTarget?.fullName ?? 'this contact'} from the workspace?`}
      >
        <div className="flex justify-end gap-2 pt-2">
          <Button variant="outline" onClick={() => setDeleteTarget(null)}>
            Cancel
          </Button>
          <Button variant="danger" onClick={handleDelete}>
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
