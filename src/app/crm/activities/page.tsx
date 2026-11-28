'use client';

import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Activity, Plus, ShieldAlert, Trash2 } from 'lucide-react';
import { CrmModuleGuard } from '@/components/crm/crm-module-guard';
import { CrmSubnav } from '@/components/crm/crm-subnav';
import { useCrmData } from '@/components/crm/crm-data-context';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { Button } from '@/components/ui/button';
import { DocumentsButton } from '@/components/ui/documents-button';
import { Badge } from '@/components/ui/badge';
import { Dialog } from '@/components/ui/dialog';
import { EmptyState } from '@/components/feedback/empty-state';
import { ErrorState } from '@/components/feedback/error-state';
import { LoadingScreen } from '@/components/feedback/loading-screen';
import { useToast } from '@/components/feedback/toast';
import { useAuth } from '@/lib/hooks/use-auth';
import { useWorkspace } from '@/lib/hooks/use-workspace';
import { usePermissions } from '@/lib/hooks/use-permissions';
import type { CrmActivityEntityType, CrmActivityType } from '@/lib/types/crm';
import { deleteCrmActivity, recordCrmActivity } from '@/lib/services/crm-activities-service';
import { getWorkspaceActivity, type ActivityLog } from '@/lib/services/activity-service';
import { downloadCsvFile } from '@/lib/utils/csv';
import { formatDateTime } from '@/lib/utils/format';

function ActivitiesAndAuditInner() {
  const { user, profile } = useAuth();
  const { currentWorkspace, currentOrganization } = useWorkspace();
  const { can } = usePermissions();
  const { addToast } = useToast();
  const {
    crmActivities,
    accounts,
    contacts,
    leads,
    deals,
    tickets,
    members,
    loading,
    error,
    refreshCrmData,
    setCrmActivities,
  } = useCrmData();

  const [tab, setTab] = useState<'activities' | 'audit'>('activities');
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('all');

  const [auditResult, setAuditResult] = useState<{
    workspaceId: string;
    logs: ActivityLog[];
  } | null>(null);

  const [logOpen, setLogOpen] = useState(false);
  const [activityType, setActivityType] = useState<CrmActivityType>('call');
  const [entityType, setEntityType] = useState<CrmActivityEntityType>('account');
  const [entityId, setEntityId] = useState('');
  const [subject, setSubject] = useState('');
  const [details, setDetails] = useState('');
  const [saving, setSaving] = useState(false);

  const currentWsId = currentWorkspace?.id ?? null;

  useEffect(() => {
    if (tab !== 'audit' || !currentWsId) return;
    let active = true;
    getWorkspaceActivity(currentWsId, 120)
      .then((logs) => {
        if (active) setAuditResult({ workspaceId: currentWsId, logs });
      })
      .catch(() => {
        if (active) setAuditResult({ workspaceId: currentWsId, logs: [] });
      });
    return () => {
      active = false;
    };
  }, [tab, currentWsId]);

  const auditLogs = useMemo(
    () =>
      auditResult && currentWsId && auditResult.workspaceId === currentWsId
        ? auditResult.logs
        : [],
    [auditResult, currentWsId]
  );
  const loadingAudit =
    tab === 'audit' &&
    Boolean(currentWsId) &&
    auditResult?.workspaceId !== currentWsId;

  const memberLookup = useMemo(() => {
    const map: Record<string, string> = {};
    for (const m of members) map[m.userId] = m.displayName || m.email;
    return map;
  }, [members]);

  const entityChoices = useMemo(() => {
    if (entityType === 'account') return accounts.map((a) => ({ value: a.id, label: a.name }));
    if (entityType === 'contact') return contacts.map((c) => ({ value: c.id, label: c.fullName }));
    if (entityType === 'lead') return leads.map((l) => ({ value: l.id, label: l.fullName }));
    if (entityType === 'deal') return deals.map((d) => ({ value: d.id, label: d.title }));
    if (entityType === 'ticket') {
      return tickets.map((t) => ({ value: t.id, label: `${t.ticketNumber}: ${t.subject}` }));
    }
    return [];
  }, [entityType, accounts, contacts, leads, deals, tickets]);

  const filteredActivities = useMemo(() => {
    const q = search.trim().toLowerCase();
    return crmActivities.filter((a) => {
      if (typeFilter !== 'all' && a.activityType !== typeFilter) return false;
      if (!q) return true;
      return (
        a.subject.toLowerCase().includes(q) ||
        a.entityName.toLowerCase().includes(q) ||
        a.details.toLowerCase().includes(q) ||
        a.actorName.toLowerCase().includes(q)
      );
    });
  }, [crmActivities, typeFilter, search]);

  const filteredAudit = useMemo(() => {
    const q = search.trim().toLowerCase();
    return auditLogs.filter((l) => {
      if (!q) return true;
      return (
        l.action.toLowerCase().includes(q) ||
        l.entityType.toLowerCase().includes(q) ||
        l.entityId.toLowerCase().includes(q) ||
        (memberLookup[l.userId] ?? l.userId).toLowerCase().includes(q)
      );
    });
  }, [auditLogs, search, memberLookup]);

  async function handleLogActivity(e: FormEvent) {
    e.preventDefault();
    if (!user || !currentWorkspace || !currentOrganization) return;
    if (subject.trim().length < 2) {
      addToast('error', 'Activity subject must be at least 2 characters.');
      return;
    }
    const targetOption = entityChoices.find((e) => e.value === entityId);
    if (!targetOption) {
      addToast('error', 'Please select a CRM record.');
      return;
    }

    setSaving(true);
    try {
      const created = await recordCrmActivity({
        organizationId: currentOrganization.id,
        workspaceId: currentWorkspace.id,
        activityType,
        entityType,
        entityId: targetOption.value,
        entityName: targetOption.label,
        subject,
        details,
        actorId: user.uid,
        actorName: profile?.displayName ?? user.displayName ?? user.email ?? 'Member',
      });
      setCrmActivities((prev) => [created, ...prev]);
      setLogOpen(false);
      setSubject('');
      setDetails('');
      addToast('success', 'CRM activity logged.');
    } catch (err) {
      addToast('error', err instanceof Error ? err.message : 'Unable to log activity.');
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteActivity(id: string) {
    try {
      await deleteCrmActivity(id);
      setCrmActivities((prev) => prev.filter((a) => a.id !== id));
      addToast('info', 'Activity removed.');
    } catch (err) {
      addToast('error', err instanceof Error ? err.message : 'Unable to delete activity.');
    }
  }

  function exportAuditCsv() {
    downloadCsvFile(
      'craftline-audit-logs.csv',
      ['Timestamp', 'Actor', 'Action', 'Entity Type', 'Entity ID', 'Metadata'],
      filteredAudit.map((l) => [
        l.createdAt.toISOString(),
        memberLookup[l.userId] ?? l.userId,
        l.action,
        l.entityType,
        l.entityId,
        JSON.stringify(l.metadata),
      ])
    );
  }

  if (loading) {
    return <LoadingScreen message="Loading CRM activities…" />;
  }

  if (error) {
    return (
      <div className="flex flex-col gap-6">
        <CrmSubnav />
        <ErrorState
          title="Unable to load activities"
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
            Activities & Audit Logs
          </h1>
          <p className="text-sm text-cl-text-secondary mt-1">
            Track customer touchpoints and inspect immutable workspace security audit trails.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {tab === 'audit' && filteredAudit.length > 0 && (
            <DocumentsButton onClick={exportAuditCsv}>Export Audit CSV</DocumentsButton>
          )}
          {tab === 'activities' && can('records:create') && (
            <Button size="sm" icon={<Plus className="h-4 w-4" />} onClick={() => setLogOpen(true)}>
              Log activity
            </Button>
          )}
        </div>
      </div>

      <CrmSubnav />

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="inline-flex items-center gap-1 p-1 rounded-[var(--cl-radius-md)] bg-cl-surface border border-cl-border self-start">
          <button
            type="button"
            onClick={() => setTab('activities')}
            className={`h-7 px-3 rounded-[var(--cl-radius-sm)] text-xs font-medium cursor-pointer ${
              tab === 'activities'
                ? 'bg-cl-primary-10 text-cl-primary-deep'
                : 'text-cl-text-secondary hover:text-cl-text-primary'
            }`}
          >
            Customer Activities ({crmActivities.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('audit')}
            className={`h-7 px-3 rounded-[var(--cl-radius-sm)] text-xs font-medium cursor-pointer ${
              tab === 'audit'
                ? 'bg-cl-primary-10 text-cl-primary-deep'
                : 'text-cl-text-secondary hover:text-cl-text-primary'
            }`}
          >
            Immutable Audit Logs
          </button>
        </div>

        <div className="flex flex-col sm:flex-row gap-2.5">
          {tab === 'activities' && (
            <div className="w-full sm:w-44">
              <Select
                aria-label="Filter by activity type"
                value={typeFilter}
                onChange={(e) => setTypeFilter(e.target.value)}
                options={[
                  { value: 'all', label: 'All types' },
                  { value: 'call', label: 'Calls' },
                  { value: 'email', label: 'Emails' },
                  { value: 'meeting', label: 'Meetings' },
                  { value: 'note', label: 'Notes' },
                  { value: 'deal_stage', label: 'Deal Stage' },
                  { value: 'lead_converted', label: 'Lead Conversions' },
                  { value: 'ticket_update', label: 'Case Updates' },
                ]}
              />
            </div>
          )}
          <div className="w-full sm:w-64">
            <Input
              placeholder="Search activities, records, actors…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        </div>
      </div>

      {tab === 'activities' ? (
        <Card padding="none">
          <CardContent className="pt-0">
            {filteredActivities.length === 0 ? (
              <EmptyState
                icon={Activity}
                title="No CRM activities found"
                description="Log calls, emails, meetings, and notes across your accounts, contacts, leads, and deals."
                actionLabel={can('records:create') ? 'Log activity' : undefined}
                onAction={can('records:create') ? () => setLogOpen(true) : undefined}
              />
            ) : (
              <ul className="divide-y divide-cl-border">
                {filteredActivities.map((act) => (
                  <li key={act.id} className="px-4 py-3 flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge variant="primary" className="capitalize">
                          {act.activityType.replace('_', ' ')}
                        </Badge>
                        <p className="text-sm font-medium text-cl-text-primary">{act.subject}</p>
                      </div>
                      <p className="text-xs text-cl-text-secondary mt-1">
                        <span className="capitalize">{act.entityType}</span>: {act.entityName} ·{' '}
                        {act.actorName || memberLookup[act.actorId] || 'Member'} ·{' '}
                        {formatDateTime(act.occurredAt)}
                      </p>
                      {act.details && (
                        <p className="text-xs text-cl-text-secondary mt-1 whitespace-pre-wrap">
                          {act.details}
                        </p>
                      )}
                    </div>
                    {can('records:delete') && (
                      <Button
                        variant="ghost"
                        size="sm"
                        aria-label={`Delete activity ${act.subject}`}
                        onClick={() => void handleDeleteActivity(act.id)}
                      >
                        <Trash2 className="h-4 w-4 text-cl-error" />
                      </Button>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      ) : (
        <Card padding="none">
          <CardContent className="pt-0">
            {loadingAudit ? (
              <LoadingScreen message="Loading immutable audit logs…" />
            ) : filteredAudit.length === 0 ? (
              <EmptyState
                icon={ShieldAlert}
                title="No audit events found"
                description="All workspace and CRM mutations are recorded here as immutable audit events."
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead className="border-b border-cl-border text-xs text-cl-text-secondary bg-cl-surface">
                    <tr>
                      <th className="px-4 py-3 font-medium">Timestamp</th>
                      <th className="px-4 py-3 font-medium">Actor</th>
                      <th className="px-4 py-3 font-medium">Action</th>
                      <th className="px-4 py-3 font-medium">Entity</th>
                      <th className="px-4 py-3 font-medium">Metadata</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-cl-border">
                    {filteredAudit.map((log) => (
                      <tr key={log.id} className="hover:bg-cl-primary-10/20">
                        <td className="px-4 py-2.5 text-xs text-cl-text-secondary whitespace-nowrap font-mono">
                          {formatDateTime(log.createdAt)}
                        </td>
                        <td className="px-4 py-2.5 text-xs font-medium text-cl-text-primary">
                          {memberLookup[log.userId] ?? log.userId}
                        </td>
                        <td className="px-4 py-2.5 font-mono text-xs text-cl-primary-deep">
                          {log.action}
                        </td>
                        <td className="px-4 py-2.5 text-xs text-cl-text-secondary">
                          {log.entityType} ({log.entityId.slice(0, 8)}…)
                        </td>
                        <td className="px-4 py-2.5 text-xs text-cl-text-secondary font-mono truncate max-w-[240px]">
                          {JSON.stringify(log.metadata)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* Log Activity Modal */}
      <Dialog
        open={logOpen}
        onClose={() => !saving && setLogOpen(false)}
        title="Log CRM activity"
      >
        <form onSubmit={handleLogActivity} className="flex flex-col gap-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Select
              label="Activity type"
              value={activityType}
              onChange={(e) => setActivityType(e.target.value as CrmActivityType)}
              options={[
                { value: 'call', label: 'Call' },
                { value: 'email', label: 'Email' },
                { value: 'meeting', label: 'Meeting' },
                { value: 'note', label: 'Note' },
              ]}
            />
            <Select
              label="Record type"
              value={entityType}
              onChange={(e) => {
                setEntityType(e.target.value as CrmActivityEntityType);
                setEntityId('');
              }}
              options={[
                { value: 'account', label: 'Account' },
                { value: 'contact', label: 'Contact' },
                { value: 'lead', label: 'Lead' },
                { value: 'deal', label: 'Deal' },
                { value: 'ticket', label: 'Support Case' },
              ]}
            />
          </div>
          <Select
            label="Target record"
            value={entityId}
            onChange={(e) => setEntityId(e.target.value)}
            placeholder="Select record…"
            options={entityChoices}
          />
          <Input
            label="Summary / Subject"
            placeholder="e.g. Executive alignment call"
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            required
          />
          <Textarea
            label="Details (optional)"
            value={details}
            onChange={(e) => setDetails(e.target.value)}
          />
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setLogOpen(false)} disabled={saving}>
              Cancel
            </Button>
            <Button type="submit" loading={saving}>
              Log activity
            </Button>
          </div>
        </form>
      </Dialog>
    </div>
  );
}

export default function CrmActivitiesPage() {
  return (
    <CrmModuleGuard>
      <ActivitiesAndAuditInner />
    </CrmModuleGuard>
  );
}
