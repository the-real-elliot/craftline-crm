'use client';

import { Suspense, useEffect, useMemo, useState, type FormEvent } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { BellRing, CheckCircle2, CheckSquare, Circle, Edit2, Plus, Trash2 } from 'lucide-react';
import { CrmModuleGuard } from '@/components/crm/crm-module-guard';
import { CrmSubnav } from '@/components/crm/crm-subnav';
import { useCrmData } from '@/components/crm/crm-data-context';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Dialog } from '@/components/ui/dialog';
import { EmptyState } from '@/components/feedback/empty-state';
import { ErrorState } from '@/components/feedback/error-state';
import { LoadingScreen } from '@/components/feedback/loading-screen';
import { useToast } from '@/components/feedback/toast';
import { useAuth } from '@/lib/hooks/use-auth';
import { useWorkspace } from '@/lib/hooks/use-workspace';
import { usePermissions } from '@/lib/hooks/use-permissions';
import { ROUTES } from '@/lib/constants/routes';
import {
  getTodayYmd,
  isTaskOverdue,
  type CrmTask,
  type CrmTaskPriority,
} from '@/lib/types/crm';
import {
  createTask,
  deleteTask,
  toggleTaskComplete,
  updateTask,
} from '@/lib/services/crm-tasks-service';
import { recordCrmActivity } from '@/lib/services/crm-activities-service';
import { logActivity } from '@/lib/services/activity-service';
import { createNotification } from '@/lib/services/notification-service';
import { validateTaskInput } from '@/lib/utils/crm-validation';

type TaskFilterTab = 'open' | 'overdue' | 'today' | 'completed' | 'all';

function TasksInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user } = useAuth();
  const { currentWorkspace, currentOrganization } = useWorkspace();
  const { can, isAdminOrAbove } = usePermissions();
  const { addToast } = useToast();
  const {
    tasks,
    accounts,
    contacts,
    deals,
    tickets,
    members,
    loading,
    error,
    refreshCrmData,
    setTasks,
  } = useCrmData();

  const [filter, setFilter] = useState<TaskFilterTab>('open');
  const [priorityFilter, setPriorityFilter] = useState('all');
  const [search, setSearch] = useState('');

  const [formOpen, setFormOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<CrmTask | null>(null);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [priority, setPriority] = useState<CrmTaskPriority>('medium');
  const [dueDate, setDueDate] = useState('');
  const [assignedTo, setAssignedTo] = useState('');
  const [accountId, setAccountId] = useState('');
  const [contactId, setContactId] = useState('');
  const [dealId, setDealId] = useState('');
  const [ticketId, setTicketId] = useState('');
  const [saving, setSaving] = useState(false);

  const qpNew = searchParams.get('new');
  useEffect(() => {
    if (qpNew === '1' && can('records:create')) {
      openCreate();
      router.replace(ROUTES.CRM.TASKS);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [qpNew]);

  const memberLookup = useMemo(() => {
    const map: Record<string, string> = {};
    for (const m of members) map[m.userId] = m.displayName || m.email;
    return map;
  }, [members]);

  const accountLookup = useMemo(() => {
    const map: Record<string, string> = {};
    for (const a of accounts) map[a.id] = a.name;
    return map;
  }, [accounts]);

  const contactLookup = useMemo(() => {
    const map: Record<string, string> = {};
    for (const c of contacts) map[c.id] = c.fullName;
    return map;
  }, [contacts]);

  const dealLookup = useMemo(() => {
    const map: Record<string, string> = {};
    for (const d of deals) map[d.id] = d.title;
    return map;
  }, [deals]);

  const ticketLookup = useMemo(() => {
    const map: Record<string, string> = {};
    for (const t of tickets) map[t.id] = `${t.ticketNumber}: ${t.subject}`;
    return map;
  }, [tickets]);

  const todayYmd = getTodayYmd();

  const overdueCount = useMemo(
    () => tasks.filter((t) => isTaskOverdue(t, todayYmd)).length,
    [tasks, todayYmd]
  );

  const visibleTasks = useMemo(() => {
    const q = search.trim().toLowerCase();
    return tasks
      .filter((t) => {
        if (filter === 'open' && t.completed) return false;
        if (filter === 'completed' && !t.completed) return false;
        if (filter === 'overdue' && !isTaskOverdue(t, todayYmd)) return false;
        if (filter === 'today' && (t.completed || t.dueDate !== todayYmd)) return false;
        if (priorityFilter !== 'all' && t.priority !== priorityFilter) return false;
        if (!q) return true;
        const contactName = t.contactId ? (contactLookup[t.contactId] ?? '').toLowerCase() : '';
        const dealTitle = t.dealId ? (dealLookup[t.dealId] ?? '').toLowerCase() : '';
        const accountName = t.accountId ? (accountLookup[t.accountId] ?? '').toLowerCase() : '';
        return (
          t.title.toLowerCase().includes(q) ||
          t.description.toLowerCase().includes(q) ||
          contactName.includes(q) ||
          dealTitle.includes(q) ||
          accountName.includes(q)
        );
      })
      .sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  }, [tasks, filter, priorityFilter, search, todayYmd, contactLookup, dealLookup, accountLookup]);

  function openCreate() {
    setEditingTask(null);
    setTitle('');
    setDescription('');
    setPriority('medium');
    setDueDate(todayYmd);
    setAssignedTo('');
    setAccountId('');
    setContactId('');
    setDealId('');
    setTicketId('');
    setFormOpen(true);
  }

  function openEdit(task: CrmTask) {
    setEditingTask(task);
    setTitle(task.title);
    setDescription(task.description);
    setPriority(task.priority);
    setDueDate(task.dueDate);
    setAssignedTo(task.assignedTo ?? '');
    setAccountId(task.accountId ?? '');
    setContactId(task.contactId ?? '');
    setDealId(task.dealId ?? '');
    setTicketId(task.ticketId ?? '');
    setFormOpen(true);
  }

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    if (!user || !currentWorkspace || !currentOrganization) return;

    const check = validateTaskInput({ title, dueDate });
    if (!check.valid) {
      addToast('error', check.error ?? 'Invalid task details.');
      return;
    }

    setSaving(true);
    try {
      if (editingTask) {
        const nextAssignee = assignedTo || null;
        await updateTask(editingTask.id, {
          title: title.trim(),
          description: description.trim(),
          priority,
          dueDate,
          assignedTo: nextAssignee,
          accountId: accountId || null,
          contactId: contactId || null,
          dealId: dealId || null,
          ticketId: ticketId || null,
        });
        await logActivity({
          userId: user.uid,
          workspaceId: currentWorkspace.id,
          organizationId: currentOrganization.id,
          action: 'crm.task.updated',
          entityType: 'crmTask',
          entityId: editingTask.id,
          metadata: { title: title.trim() },
        }).catch(() => {});
        setTasks((prev) =>
          prev
            .map((t) =>
              t.id === editingTask.id
                ? {
                    ...t,
                    title: title.trim(),
                    description: description.trim(),
                    priority,
                    dueDate,
                    assignedTo: nextAssignee,
                    accountId: accountId || null,
                    contactId: contactId || null,
                    dealId: dealId || null,
                    ticketId: ticketId || null,
                    updatedAt: new Date(),
                  }
                : t
            )
            .sort((a, b) => a.dueDate.localeCompare(b.dueDate))
        );
        addToast('success', 'Task updated.');
      } else {
        const targetUserId = assignedTo || user.uid;
        const created = await createTask({
          organizationId: currentOrganization.id,
          workspaceId: currentWorkspace.id,
          createdBy: user.uid,
          title,
          description,
          priority,
          dueDate,
          assignedTo: targetUserId,
          accountId: accountId || null,
          contactId: contactId || null,
          dealId: dealId || null,
          ticketId: ticketId || null,
        });

        await Promise.all([
          logActivity({
            userId: user.uid,
            workspaceId: currentWorkspace.id,
            organizationId: currentOrganization.id,
            action: 'crm.task.created',
            entityType: 'crmTask',
            entityId: created.id,
            metadata: { title: created.title, dueDate: created.dueDate },
          }).catch(() => {}),
          recordCrmActivity({
            organizationId: currentOrganization.id,
            workspaceId: currentWorkspace.id,
            activityType: 'task',
            entityType: 'task',
            entityId: created.id,
            entityName: created.title,
            subject: `Task scheduled: ${created.title} (Due ${created.dueDate})`,
            actorId: user.uid,
            actorName: memberLookup[user.uid] ?? user.email ?? 'Member',
          }).catch(() => {}),
        ]);

        if (isAdminOrAbove) {
          await createNotification({
            userId: targetUserId,
            workspaceId: currentWorkspace.id,
            organizationId: currentOrganization.id,
            type: 'info',
            title: `Follow-up task: ${created.title}`,
            message: `Due on ${created.dueDate} (${created.priority} priority).`,
            actionUrl: ROUTES.CRM.TASKS,
          }).catch(() => {});
        }

        setTasks((prev) => [...prev, created].sort((a, b) => a.dueDate.localeCompare(b.dueDate)));
        addToast('success', 'Follow-up task created.');
      }
      setFormOpen(false);
    } catch (err) {
      addToast('error', err instanceof Error ? err.message : 'Unable to save task.');
    } finally {
      setSaving(false);
    }
  }

  async function handleToggle(task: CrmTask) {
    if (!can('records:update') || !user || !currentWorkspace || !currentOrganization) return;
    const next = !task.completed;
    try {
      await toggleTaskComplete(task.id, next);
      await logActivity({
        userId: user.uid,
        workspaceId: currentWorkspace.id,
        organizationId: currentOrganization.id,
        action: next ? 'crm.task.completed' : 'crm.task.reopened',
        entityType: 'crmTask',
        entityId: task.id,
        metadata: { title: task.title },
      }).catch(() => {});
      setTasks((prev) =>
        prev.map((t) =>
          t.id === task.id
            ? { ...t, completed: next, completedAt: next ? new Date() : null, updatedAt: new Date() }
            : t
        )
      );
    } catch (err) {
      addToast('error', err instanceof Error ? err.message : 'Unable to update task.');
    }
  }

  async function handleSendReminder(task: CrmTask) {
    if (!currentWorkspace || !currentOrganization || !isAdminOrAbove) return;
    const targetUserId = task.assignedTo || task.createdBy;
    try {
      await createNotification({
        userId: targetUserId,
        workspaceId: currentWorkspace.id,
        organizationId: currentOrganization.id,
        type: 'warning',
        title: `Follow-up reminder: ${task.title}`,
        message: `Scheduled for ${task.dueDate}.`,
        actionUrl: ROUTES.CRM.TASKS,
      });
      addToast('success', 'In-app follow-up reminder sent.');
    } catch (err) {
      addToast('error', err instanceof Error ? err.message : 'Unable to send reminder.');
    }
  }

  async function handleDelete(task: CrmTask) {
    if (!user || !currentWorkspace || !currentOrganization) return;
    try {
      await deleteTask(task.id);
      await logActivity({
        userId: user.uid,
        workspaceId: currentWorkspace.id,
        organizationId: currentOrganization.id,
        action: 'crm.task.deleted',
        entityType: 'crmTask',
        entityId: task.id,
        metadata: { title: task.title },
      }).catch(() => {});
      setTasks((prev) => prev.filter((t) => t.id !== task.id));
      addToast('info', 'Task deleted.');
    } catch (err) {
      addToast('error', err instanceof Error ? err.message : 'Unable to delete task.');
    }
  }

  if (loading) {
    return <LoadingScreen message="Loading tasks…" />;
  }

  if (error) {
    return (
      <div className="flex flex-col gap-6">
        <CrmSubnav />
        <ErrorState
          title="Unable to load tasks"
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
            Tasks & Follow-ups
          </h1>
          <p className="text-sm text-cl-text-secondary mt-1">
            Schedule and complete follow-ups linked to accounts, contacts, deals, and support cases.
          </p>
        </div>
        {can('records:create') && (
          <Button size="sm" icon={<Plus className="h-4 w-4" />} onClick={openCreate}>
            New task
          </Button>
        )}
      </div>

      <CrmSubnav />

      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div
          role="group"
          aria-label="Filter tasks"
          className="inline-flex items-center gap-1 p-1 rounded-[var(--cl-radius-md)] bg-cl-bg/80 border border-cl-border self-start overflow-x-auto max-w-full"
        >
          {(
            [
              { id: 'open', label: 'Open' },
              {
                id: 'overdue',
                label: overdueCount > 0 ? `Overdue (${overdueCount})` : 'Overdue',
              },
              { id: 'today', label: 'Today' },
              { id: 'completed', label: 'Completed' },
              { id: 'all', label: 'All' },
            ] as const
          ).map((tab) => {
            const active = filter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                aria-pressed={active}
                className={`h-7 px-3 rounded-[var(--cl-radius-sm)] text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
                  active
                    ? 'bg-cl-surface text-cl-text-primary shadow-cl-sm border border-cl-border/80'
                    : 'text-cl-text-secondary hover:text-cl-text-primary'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        <div className="flex flex-col sm:flex-row gap-2.5">
          <div className="w-full sm:w-40">
            <Select
              aria-label="Filter by priority"
              value={priorityFilter}
              onChange={(e) => setPriorityFilter(e.target.value)}
              options={[
                { value: 'all', label: 'All priorities' },
                { value: 'urgent', label: 'Urgent' },
                { value: 'high', label: 'High' },
                { value: 'medium', label: 'Medium' },
                { value: 'low', label: 'Low' },
              ]}
            />
          </div>
          <div className="w-full sm:w-64">
            <Input
              placeholder="Search tasks, accounts, contacts…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        </div>
      </div>

      <Card padding="none">
        <CardContent className="pt-0">
          {visibleTasks.length === 0 ? (
            <EmptyState
              icon={CheckSquare}
              title="No tasks in this view"
              description="Create follow-up tasks to stay on top of accounts, contacts, and deals."
              actionLabel={can('records:create') ? 'Create task' : undefined}
              onAction={can('records:create') ? openCreate : undefined}
            />
          ) : (
            <ul className="divide-y divide-cl-border">
              {visibleTasks.map((task) => {
                const overdue = isTaskOverdue(task, todayYmd);
                const assigneeName = task.assignedTo ? memberLookup[task.assignedTo] : undefined;
                const accountName = task.accountId ? accountLookup[task.accountId] : undefined;
                const contactName = task.contactId ? contactLookup[task.contactId] : undefined;
                const dealTitle = task.dealId ? dealLookup[task.dealId] : undefined;
                const ticketTitle = task.ticketId ? ticketLookup[task.ticketId] : undefined;
                return (
                  <li
                    key={task.id}
                    className="px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-cl-primary-10/20 transition-colors"
                  >
                    <div className="flex items-start gap-3 min-w-0">
                      <button
                        type="button"
                        onClick={() => void handleToggle(task)}
                        disabled={!can('records:update')}
                        className="mt-0.5 text-cl-primary-deep cursor-pointer disabled:cursor-default disabled:opacity-60"
                        aria-label={task.completed ? 'Mark incomplete' : 'Mark complete'}
                      >
                        {task.completed ? (
                          <CheckCircle2 className="h-5 w-5 text-cl-success" />
                        ) : (
                          <Circle className="h-5 w-5" />
                        )}
                      </button>
                      <div className="min-w-0">
                        <p
                          className={`text-sm font-medium ${
                            task.completed
                              ? 'line-through text-cl-text-secondary'
                              : 'text-cl-text-primary'
                          }`}
                        >
                          {task.title}
                        </p>
                        {task.description && (
                          <p className="text-xs text-cl-text-secondary mt-0.5 whitespace-pre-wrap">
                            {task.description}
                          </p>
                        )}
                        <div className="flex flex-wrap items-center gap-2 mt-1.5 text-xs text-cl-text-secondary">
                          <span className={overdue ? 'text-cl-error font-medium' : undefined}>
                            Due: {task.dueDate}
                          </span>
                          {overdue && <Badge variant="error">Overdue</Badge>}
                          <Badge
                            variant={
                              task.priority === 'urgent'
                                ? 'error'
                                : task.priority === 'high'
                                  ? 'warning'
                                  : 'default'
                            }
                            className="capitalize"
                          >
                            {task.priority}
                          </Badge>
                          {assigneeName && <span>Owner: {assigneeName}</span>}
                          {accountName && <span>Account: {accountName}</span>}
                          {contactName && <span>Contact: {contactName}</span>}
                          {dealTitle && <span>Deal: {dealTitle}</span>}
                          {ticketTitle && <span>Case: {ticketTitle}</span>}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      {isAdminOrAbove && !task.completed && (
                        <Button
                          variant="ghost"
                          size="sm"
                          title="Send in-app reminder"
                          aria-label={`Send reminder for ${task.title}`}
                          onClick={() => void handleSendReminder(task)}
                        >
                          <BellRing className="h-4 w-4 text-cl-primary-deep" />
                        </Button>
                      )}
                      {can('records:update') && (
                        <Button
                          variant="ghost"
                          size="sm"
                          aria-label={`Edit ${task.title}`}
                          onClick={() => openEdit(task)}
                        >
                          <Edit2 className="h-4 w-4" />
                        </Button>
                      )}
                      {can('records:delete') && (
                        <Button
                          variant="ghost"
                          size="sm"
                          aria-label={`Delete ${task.title}`}
                          onClick={() => void handleDelete(task)}
                        >
                          <Trash2 className="h-4 w-4 text-cl-error" />
                        </Button>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </CardContent>
      </Card>

      <Dialog
        open={formOpen}
        onClose={() => !saving && setFormOpen(false)}
        title={editingTask ? 'Edit follow-up task' : 'New follow-up task'}
        maxWidth="lg"
      >
        <form onSubmit={handleSave} className="flex flex-col gap-3">
          <Input label="Task title" value={title} onChange={(e) => setTitle(e.target.value)} required />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input
              label="Due date"
              type="date"
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
              required
            />
            <Select
              label="Priority"
              value={priority}
              onChange={(e) => setPriority(e.target.value as CrmTaskPriority)}
              options={[
                { value: 'low', label: 'Low' },
                { value: 'medium', label: 'Medium' },
                { value: 'high', label: 'High' },
                { value: 'urgent', label: 'Urgent' },
              ]}
            />
            <Select
              label="Assign to"
              value={assignedTo}
              onChange={(e) => setAssignedTo(e.target.value)}
              placeholder={editingTask ? 'Unassigned' : 'Assign to me'}
              options={members.map((m) => ({
                value: m.userId,
                label: m.displayName || m.email,
              }))}
            />
            <Select
              label="Related account"
              value={accountId}
              onChange={(e) => setAccountId(e.target.value)}
              placeholder="None"
              options={accounts.map((a) => ({ value: a.id, label: a.name }))}
            />
            <Select
              label="Related contact"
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
          </div>
          <Select
            label="Related support case"
            value={ticketId}
            onChange={(e) => setTicketId(e.target.value)}
            placeholder="None"
            options={tickets.map((t) => ({ value: t.id, label: `${t.ticketNumber}: ${t.subject}` }))}
          />
          <Textarea label="Description" value={description} onChange={(e) => setDescription(e.target.value)} />
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setFormOpen(false)} disabled={saving}>
              Cancel
            </Button>
            <Button type="submit" loading={saving}>
              {editingTask ? 'Save changes' : 'Create task'}
            </Button>
          </div>
        </form>
      </Dialog>
    </div>
  );
}

export default function CrmTasksPage() {
  return (
    <CrmModuleGuard>
      <Suspense fallback={<LoadingScreen message="Loading tasks…" />}>
        <TasksInner />
      </Suspense>
    </CrmModuleGuard>
  );
}
