'use client';

import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { ArrowRightCircle, Eye, Plus, Trash2, UserCheck } from 'lucide-react';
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
import { getWorkspaceInteractions } from '@/lib/services/crm-interactions-service';
import { logActivity } from '@/lib/services/activity-service';
import { validateLeadInput } from '@/lib/utils/crm-validation';

function LeadsInner() {
  const { user } = useAuth();
  const { currentWorkspace, currentOrganization } = useWorkspace();
  const { can } = usePermissions();
  const { addToast } = useToast();

  const [leads, setLeads] = useState<CrmLead[]>([]);
  const [members, setMembers] = useState<WorkspaceMember[]>([]);
  const [interactions, setInteractions] = useState<CrmInteraction[]>([]);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');

  const [createOpen, setCreateOpen] = useState(false);
  const [detailLead, setDetailLead] = useState<CrmLead | null>(null);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [company, setCompany] = useState('');
  const [jobTitle, setJobTitle] = useState('');
  const [source, setSource] = useState<CrmSource>('inbound');
  const [assignedTo, setAssignedTo] = useState('');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!currentWorkspace?.id) return;
    let mounted = true;
    const wsId = currentWorkspace.id;

    Promise.all([
      getWorkspaceLeads(wsId),
      getWorkspaceMembers(wsId).catch(() => []),
      getWorkspaceInteractions(wsId, 50).catch(() => []),
    ])
      .then(([l, m, i]) => {
        if (!mounted) return;
        setLeads(l);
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

  async function handleCreate(e: FormEvent) {
    e.preventDefault();
    if (!user || !currentWorkspace || !currentOrganization) return;

    const check = validateLeadInput({ fullName, email });
    if (!check.valid) {
      addToast('error', check.error ?? 'Invalid lead details.');
      return;
    }

    setSubmitting(true);
    try {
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
      setCreateOpen(false);
      setFullName('');
      setEmail('');
      setPhone('');
      setCompany('');
      setJobTitle('');
      setNotes('');
      addToast('success', 'Lead created.');
    } catch (err) {
      addToast('error', err instanceof Error ? err.message : 'Unable to create lead.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleStatusChange(lead: CrmLead, nextStatus: CrmLeadStatus) {
    if (!user) return;
    try {
      await updateLead(lead, user.uid, { status: nextStatus });
      setLeads((prev) =>
        prev.map((l) => (l.id === lead.id ? { ...l, status: nextStatus, updatedAt: new Date() } : l))
      );
      addToast('success', `Lead marked as ${nextStatus}.`);
    } catch (err) {
      addToast('error', err instanceof Error ? err.message : 'Unable to update lead.');
    }
  }

  async function handleConvert(lead: CrmLead) {
    if (!user || !currentWorkspace || !currentOrganization) return;
    try {
      const contactId = await convertLeadToContact(lead, user.uid);
      await logActivity({
        userId: user.uid,
        workspaceId: currentWorkspace.id,
        organizationId: currentOrganization.id,
        action: 'crm.lead.converted',
        entityType: 'crmLead',
        entityId: lead.id,
        metadata: { contactId },
      });
      setLeads((prev) =>
        prev.map((l) =>
          l.id === lead.id
            ? { ...l, status: 'converted', convertedContactId: contactId, convertedAt: new Date() }
            : l
        )
      );
      addToast('success', `${lead.fullName} converted to Contact.`);
    } catch (err) {
      addToast('error', err instanceof Error ? err.message : 'Unable to convert lead.');
    }
  }

  async function handleDelete(leadId: string) {
    try {
      await deleteLead(leadId);
      setLeads((prev) => prev.filter((l) => l.id !== leadId));
      addToast('info', 'Lead deleted.');
    } catch (err) {
      addToast('error', err instanceof Error ? err.message : 'Unable to delete lead.');
    }
  }

  if (loading) {
    return <LoadingScreen message="Loading leads…" />;
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-cl-text-primary">Leads</h1>
          <p className="text-sm text-cl-text-secondary mt-1">
            Qualify inbound and outbound prospects, then convert them to contacts.
          </p>
        </div>
        {can('records:create') && (
          <Button size="sm" icon={<Plus className="h-4 w-4" />} onClick={() => setCreateOpen(true)}>
            New lead
          </Button>
        )}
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
              onAction={can('records:create') ? () => setCreateOpen(true) : undefined}
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="sticky top-0 z-10 border-b border-cl-border text-xs text-cl-text-secondary bg-cl-surface/95 backdrop-blur-xs">
                  <tr>
                    <th className="px-4 py-3 font-medium">Lead</th>
                    <th className="px-4 py-3 font-medium">Company & Source</th>
                    <th className="px-4 py-3 font-medium">Status</th>
                    <th className="px-4 py-3 font-medium text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-cl-border">
                  {filtered.map((lead) => (
                    <tr key={lead.id} className="hover:bg-cl-primary-10/25 transition-colors">
                      <td className="px-4 py-3">
                        <p className="font-medium text-cl-text-primary">{lead.fullName}</p>
                        <p className="text-xs text-cl-text-secondary">{lead.email}</p>
                      </td>
                      <td className="px-4 py-3">
                        <p className="text-cl-text-primary">{lead.company || '—'}</p>
                        <p className="text-xs text-cl-text-secondary capitalize">{lead.source}</p>
                      </td>
                      <td className="px-4 py-3">
                        {lead.status === 'converted' ? (
                          <Badge variant="success">Converted</Badge>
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
                              onClick={() => handleConvert(lead)}
                            >
                              Convert
                            </Button>
                          )}
                          <Button
                            variant="ghost"
                            size="sm"
                            aria-label={`View ${lead.fullName}`}
                            onClick={() => setDetailLead(lead)}
                          >
                            <Eye className="h-4 w-4" />
                          </Button>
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
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      <Dialog open={createOpen} onClose={() => setCreateOpen(false)} title="New lead" maxWidth="lg">
        <form onSubmit={handleCreate} className="flex flex-col gap-3">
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
            <Button variant="outline" onClick={() => setCreateOpen(false)} disabled={submitting}>
              Cancel
            </Button>
            <Button type="submit" loading={submitting}>
              Create lead
            </Button>
          </div>
        </form>
      </Dialog>

      <Sheet
        open={Boolean(detailLead)}
        onClose={() => setDetailLead(null)}
        title={detailLead?.fullName ?? 'Lead details'}
        description={detailLead ? `${detailLead.email} · ${detailLead.company || 'No company'}` : undefined}
      >
        {detailLead && (
          <div className="flex flex-col gap-4">
            {detailLead.notes && (
              <p className="text-sm text-cl-text-secondary">{detailLead.notes}</p>
            )}
            <div className="border-t border-cl-border pt-3">
              <p className="text-xs font-medium text-cl-text-secondary mb-2">Lead History</p>
              <ul className="space-y-1 text-xs text-cl-text-secondary">
                {detailLead.history.map((h, i) => (
                  <li key={i}>
                    {h.action} — {new Date(h.at).toLocaleString()}
                  </li>
                ))}
              </ul>
            </div>
            <InteractionPanel
              entityType="lead"
              entityId={detailLead.id}
              entityName={detailLead.fullName}
              interactions={interactions}
              onRecorded={(created) => setInteractions((prev) => [created, ...prev])}
            />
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
