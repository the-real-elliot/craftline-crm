'use client';

import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Briefcase, Edit2, Eye, Plus, Trash2 } from 'lucide-react';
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
  DEFAULT_PIPELINE_STAGES,
  type CrmContact,
  type CrmDeal,
  type CrmInteraction,
  type DealStage,
} from '@/lib/types/crm';
import type { WorkspaceMember } from '@/lib/types/member';
import {
  createDeal,
  deleteDeal,
  getWorkspaceDeals,
  updateDeal,
} from '@/lib/services/crm-deals-service';
import { getWorkspaceContacts } from '@/lib/services/crm-contacts-service';
import { getWorkspaceMembers } from '@/lib/services/member-service';
import { getWorkspaceInteractions } from '@/lib/services/crm-interactions-service';
import { logActivity } from '@/lib/services/activity-service';
import { validateDealInput } from '@/lib/utils/crm-validation';

function formatCurrency(val: number): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 0,
  }).format(val);
}

function DealsInner() {
  const { user } = useAuth();
  const { currentWorkspace, currentOrganization } = useWorkspace();
  const { can } = usePermissions();
  const { addToast } = useToast();

  const [deals, setDeals] = useState<CrmDeal[]>([]);
  const [contacts, setContacts] = useState<CrmContact[]>([]);
  const [members, setMembers] = useState<WorkspaceMember[]>([]);
  const [interactions, setInteractions] = useState<CrmInteraction[]>([]);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<CrmDeal | null>(null);
  const [detailDeal, setDetailDeal] = useState<CrmDeal | null>(null);

  const [title, setTitle] = useState('');
  const [value, setValue] = useState('0');
  const [stage, setStage] = useState<DealStage>('new');
  const [expectedCloseDate, setExpectedCloseDate] = useState('');
  const [contactId, setContactId] = useState('');
  const [assignedTo, setAssignedTo] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!currentWorkspace?.id) return;
    let mounted = true;
    const wsId = currentWorkspace.id;

    Promise.all([
      getWorkspaceDeals(wsId),
      getWorkspaceContacts(wsId).catch(() => []),
      getWorkspaceMembers(wsId).catch(() => []),
      getWorkspaceInteractions(wsId, 50).catch(() => []),
    ])
      .then(([d, c, m, i]) => {
        if (!mounted) return;
        setDeals(d);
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
    return deals.filter((d) => {
      const matchStatus = statusFilter === 'all' || d.status === statusFilter;
      const matchQ =
        !q ||
        d.title.toLowerCase().includes(q) ||
        d.contactName.toLowerCase().includes(q);
      return matchStatus && matchQ;
    });
  }, [deals, search, statusFilter]);

  function openCreate() {
    setEditing(null);
    setTitle('');
    setValue('0');
    setStage('new');
    setExpectedCloseDate('');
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
    setExpectedCloseDate(d.expectedCloseDate);
    setContactId(d.contactId ?? '');
    setAssignedTo(d.assignedTo ?? '');
    setNotes(d.notes);
    setFormOpen(true);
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
    const contactName = linkedContact?.fullName ?? '';

    setSaving(true);
    try {
      if (editing) {
        await updateDeal(editing.id, {
          title: title.trim(),
          value: numericValue,
          expectedCloseDate,
          contactId: contactId || null,
          contactName,
          assignedTo: assignedTo || null,
          notes: notes.trim(),
        });
        setDeals((prev) =>
          prev.map((d) =>
            d.id === editing.id
              ? {
                  ...d,
                  title: title.trim(),
                  value: numericValue,
                  expectedCloseDate,
                  contactId: contactId || null,
                  contactName,
                  assignedTo: assignedTo || null,
                  notes: notes.trim(),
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
          expectedCloseDate,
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
        });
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

  async function handleDelete(dealId: string) {
    try {
      await deleteDeal(dealId);
      setDeals((prev) => prev.filter((d) => d.id !== dealId));
      addToast('info', 'Deal deleted.');
    } catch (err) {
      addToast('error', err instanceof Error ? err.message : 'Unable to delete deal.');
    }
  }

  if (loading) {
    return <LoadingScreen message="Loading deals…" />;
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-cl-text-primary">Deals</h1>
          <p className="text-sm text-cl-text-secondary mt-1">
            Manage opportunities, deal values, and expected closing dates.
          </p>
        </div>
        {can('records:create') && (
          <Button size="sm" icon={<Plus className="h-4 w-4" />} onClick={openCreate}>
            New deal
          </Button>
        )}
      </div>

      <CrmSubnav />

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="sm:col-span-2">
          <Input
            placeholder="Search deals by title or contact…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <Select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          options={[
            { value: 'all', label: 'All statuses' },
            { value: 'open', label: 'Open' },
            { value: 'won', label: 'Won' },
            { value: 'lost', label: 'Lost' },
          ]}
        />
      </div>

      <Card padding="none">
        <CardContent className="pt-0">
          {filtered.length === 0 ? (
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
                <thead className="sticky top-0 z-10 border-b border-cl-border text-xs text-cl-text-secondary bg-cl-surface/95 backdrop-blur-xs">
                  <tr>
                    <th className="px-4 py-3 font-medium">Deal</th>
                    <th className="px-4 py-3 font-medium text-right">Value</th>
                    <th className="px-4 py-3 font-medium">Stage & Status</th>
                    <th className="px-4 py-3 font-medium">Close Date</th>
                    <th className="px-4 py-3 font-medium text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-cl-border">
                  {filtered.map((deal) => (
                    <tr key={deal.id} className="hover:bg-cl-primary-10/25 transition-colors">
                      <td className="px-4 py-3">
                        <p className="font-medium text-cl-text-primary">{deal.title}</p>
                        <p className="text-xs text-cl-text-secondary">
                          {deal.contactName ? `Contact: ${deal.contactName}` : 'No linked contact'}
                        </p>
                      </td>
                      <td className="px-4 py-3 font-medium text-cl-text-primary text-right tabular-nums">
                        {formatCurrency(deal.value)}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-1.5">
                          <Badge variant="primary" className="capitalize">
                            {deal.stage}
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
                      <td className="px-4 py-3 text-cl-text-secondary">
                        {deal.expectedCloseDate || '—'}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1">
                          <Button
                            variant="ghost"
                            size="sm"
                            aria-label={`View ${deal.title}`}
                            onClick={() => setDetailDeal(deal)}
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
                              onClick={() => handleDelete(deal.id)}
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

      <Dialog
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editing ? 'Edit deal' : 'New deal'}
        maxWidth="lg"
      >
        <form onSubmit={handleSubmit} className="flex flex-col gap-3">
          <Input label="Deal title" value={title} onChange={(e) => setTitle(e.target.value)} required />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input
              label="Value (USD)"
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
            {!editing && (
              <Select
                label="Initial stage"
                value={stage}
                onChange={(e) => setStage(e.target.value as DealStage)}
                options={DEFAULT_PIPELINE_STAGES.map((s) => ({ value: s.id, label: s.label }))}
              />
            )}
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
          </div>
          <Textarea label="Deal notes" value={notes} onChange={(e) => setNotes(e.target.value)} />
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setFormOpen(false)} disabled={saving}>
              Cancel
            </Button>
            <Button type="submit" loading={saving}>
              {editing ? 'Save changes' : 'Create deal'}
            </Button>
          </div>
        </form>
      </Dialog>

      <Sheet
        open={Boolean(detailDeal)}
        onClose={() => setDetailDeal(null)}
        title={detailDeal?.title ?? 'Deal details'}
        description={detailDeal ? `${formatCurrency(detailDeal.value)} · Stage: ${detailDeal.stage}` : undefined}
      >
        {detailDeal && (
          <div className="flex flex-col gap-4">
            {detailDeal.notes && <p className="text-sm text-cl-text-secondary">{detailDeal.notes}</p>}
            <div className="border-t border-cl-border pt-3">
              <p className="text-xs font-medium text-cl-text-secondary mb-2">Stage History</p>
              <ul className="space-y-1 text-xs text-cl-text-secondary">
                {detailDeal.history.map((h, i) => (
                  <li key={i}>
                    {h.fromStage ? `${h.fromStage} → ${h.toStage}` : `Created in ${h.toStage}`} —{' '}
                    {new Date(h.at).toLocaleString()}
                  </li>
                ))}
              </ul>
            </div>
            <InteractionPanel
              entityType="deal"
              entityId={detailDeal.id}
              entityName={detailDeal.title}
              interactions={interactions}
              onRecorded={(created) => setInteractions((prev) => [created, ...prev])}
            />
          </div>
        )}
      </Sheet>
    </div>
  );
}

export default function CrmDealsPage() {
  return (
    <CrmModuleGuard>
      <DealsInner />
    </CrmModuleGuard>
  );
}
