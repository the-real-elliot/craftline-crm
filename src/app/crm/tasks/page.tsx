'use client';

import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { BellRing, CheckCircle2, CheckSquare, Circle, Edit2, Plus, Trash2 } from 'lucide-react';
import { CrmModuleGuard } from '@/components/crm/crm-module-guard';
import { CrmSubnav } from '@/components/crm/crm-subnav';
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
  type CrmContact,
  type CrmDeal,
  type CrmTask,
  type CrmTaskPriority,
} from '@/lib/types/crm';
import type { WorkspaceMember } from '@/lib/types/member';
import {
  createTask,
  deleteTask,
  getWorkspaceTasks,
  toggleTaskComplete,
  updateTask,
} from '@/lib/services/crm-tasks-service';
import { getWorkspaceContacts } from '@/lib/services/crm-contacts-service';
import { getWorkspaceDeals } from '@/lib/services/crm-deals-service';
import { getWorkspaceMembers } from '@/lib/services/member-service';
import { logActivity } from '@/lib/services/activity-service';
import { createNotification } from '@/lib/services/notification-service';
import { validateTaskInput } from '@/lib/utils/crm-validation';

type TaskFilterTab = 'open' | 'overdue' | 'today' | 'completed' | 'all';

function TasksInner() {
  const { user } = useAuth();
  const { currentWorkspace, currentOrganization } = useWorkspace();
  const { can, isAdminOrAbove } = usePermissions();
  const { addToast } = useToast();

  const [tasks, setTasks] = useState<CrmTask[]>([]);
  const [contacts, setContacts] = useState<CrmContact[]>([]);
  const [deals, setDeals] = useState<CrmDeal[]>([]);
  const [members, setMembers] = useState<WorkspaceMember[]>([]);
  const [reloadKey, setReloadKey] = useState(0);
  const [fetchState, setFetchState] = useState<{ key: string | null; error: string | null }>({
    key: null,
    error: null,
  });

  const expectedKey = currentWorkspace?.id ? `${currentWorkspace.id}:${reloadKey}` : null;
  const loading = Boolean(expectedKey) && fetchState.key !== expectedKey;
  const loadError = fetchState.key === expectedKey ? fetchState.error : null;

  const [filter, setFilter] = useState<TaskFilterTab>('open');
  const [search, setSearch] = useState('');

  const [formOpen, setFormOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<CrmTask | null>(null);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [priority, setPriority] = useState<CrmTaskPriority>('medium');
  const [dueDate, setDueDate] = useState('');
  const [assignedTo, setAssignedTo] = useState('');
  const [contactId, setContactId] = useState('');
  const [dealId, setDealId] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!currentWorkspace?.id || !expectedKey) return;
    let mounted = true;
    const wsId = currentWorkspace.id;
    const key = expectedKey;

    Promise.all([
      getWorkspaceTasks(wsId),
      getWorkspaceContacts(wsId).catch(() => []),
      getWorkspaceDeals(wsId).catch(() => []),
      getWorkspaceMembers(wsId).catch(() => []),
    ])
      .then(([t, c, d, m]) => {
        if (!mounted) return;
        setTasks(t);
        setContacts(c);
        setDeals(d);
        setMembers(m);
        setEditingTask(null);
        setFormOpen(false);
        setFetchState({ key, error: null });
      })
      .catch((err) => {
        if (!mounted) return;
        setFetchState({
          key,
          error: err instanceof Error ? err.message : 'Unable to load workspace tasks.',
        });
      });

    return () => {
      mounted = false;
    };
  }, [currentWorkspace?.id, expectedKey]);

  const memberLookup = useMemo(() => {
    const map: Record<string, string> = {};
    for (const m of members) map[m.userId] = m.displayName || m.email;
    return map;
  }, [members]);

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
        if (!q) return true;
        const contactName = t.contactId ? (contactLookup[t.contactId] ?? '').toLowerCase() : '';
        const dealTitle = t.dealId ? (dealLookup[t.dealId] ?? '').toLowerCase() : '';
        return (
          t.title.toLowerCase().includes(q) ||
          t.description.toLowerCase().includes(q) ||
          contactName.includes(q) ||
          dealTitle.includes(q)
        );
      })
      .sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  }, [tasks, filter, search, todayYmd, contactLookup, dealLookup]);

  function openCreate() {
    setEditingTask(null);
    setTitle('');
    setDescription('');
    setPriority('medium');
    setDueDate(todayYmd);
    setAssignedTo('');
    setContactId('');
    setDealId('');
    setFormOpen(true);
  }

  function openEdit(task: CrmTask) {
    setEditingTask(task);
    setTitle(task.title);
    setDescription(task.description);
    setPriority(task.priority);
    setDueDate(task.dueDate);
    setAssignedTo(task.assignedTo ?? '');
    setContactId(task.contactId ?? '');
    setDealId(task.dealId ?? '');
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
          contactId: contactId || null,
          dealId: dealId || null,
        });
        await logActivity({
          userId: user.uid,
          workspaceId: currentWorkspace.id,
          organizationId: currentOrganization.id,
          action: 'crm.task.updated',
          entityType: 'crmTask',
          entityId: editingTask.id,
          metadata: { title: title.trim() },
        });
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
                    contactId: contactId || null,
                    dealId: dealId || null,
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
          contactId: contactId || null,
          dealId: dealId || null,
        });

        await logActivity({
          userId: user.uid,
          workspaceId: currentWorkspace.id,
          organizationId: currentOrganization.id,
          action: 'crm.task.created',
          entityType: 'crmTask',
          entityId: created.id,
          metadata: { title: created.title, dueDate: created.dueDate },
        });

        if (isAdminOrAbove) {
          await createNotification({
            userId: targetUserId,
            workspaceId: currentWorkspace.id,
            organizationId: currentOrganization.id,
            type: 'info',
            title: `Follow-up task: ${created.title}`,
            message: `Due on ${created.dueDate} (${created.priority} priority).`,
            actionUrl: ROUTES.CRM.TASKS,
          }).catch(() => {
            // Non-fatal notification failure
          });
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
      });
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
      });
      setTasks((prev) => prev.filter((t) => t.id !== task.id));
      addToast('info', 'Task deleted.');
    } catch (err) {
      addToast('error', err instanceof Error ? err.message : 'Unable to delete task.');
    }
  }

  if (loading) {
    return <LoadingScreen message="Loading tasks…" />;
  }

  if (loadError) {
    return (
      <div className="flex flex-col gap-6">
        <CrmSubnav />
        <ErrorState
          title="Unable to load tasks"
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
          <h1 className="text-2xl font-semibold tracking-tight text-cl-text-primary">
            Tasks & Follow-ups
          </h1>
          <p className="text-sm text-cl-text-secondary mt-1">
            Schedule and complete follow-ups linked to contacts and deals.
          </p>
        </div>
        {can('records:create') && (
          <Button size="sm" icon={<Plus className="h-4 w-4" />} onClick={openCreate}>
            New task
          </Button>
        )}
      </div>

      <CrmSubnav />

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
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
                className={`h-7 px-3 rounded-[var(--cl-radius-sm)] text-xs font-medium whitespace-nowrap transition-[background-color,color,border-color,box-shadow] duration-150 cursor-pointer ${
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

        <div className="w-full sm:w-64">
          <Input
            placeholder="Search tasks, contacts, deals…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
      </div>

      <Card padding="none">
        <CardContent className="pt-0">
          {visibleTasks.length === 0 ? (
            <EmptyState
              icon={CheckSquare}
              title="No tasks in this view"
              description="Create follow-up tasks to stay on top of contacts and active deals."
              actionLabel={can('records:create') ? 'Create task' : undefined}
              onAction={can('records:create') ? openCreate : undefined}
            />
          ) : (
            <ul className="divide-y divide-cl-border">
              {visibleTasks.map((task) => {
                const overdue = isTaskOverdue(task, todayYmd);
                const assigneeName = task.assignedTo ? memberLookup[task.assignedTo] : undefined;
                const contactName = task.contactId ? contactLookup[task.contactId] : undefined;
                const dealTitle = task.dealId ? dealLookup[task.dealId] : undefined;
                return (
                  <li
                    key={task.id}
                    className="px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-cl-primary-10/20 transition-colors"
                  >
                    <div className="flex items-start gap-3 min-w-0">
                      <button
                        type="button"
                        onClick={() => handleToggle(task)}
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
                          {contactName && <span>Contact: {contactName}</span>}
                          {dealTitle && <span>Deal: {dealTitle}</span>}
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
                          onClick={() => handleSendReminder(task)}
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
                          onClick={() => handleDelete(task)}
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
              label="Related contact"
              value={contactId}
              onChange={(e) => setContactId(e.target.value)}
              placeholder="None"
              options={contacts.map((c) => ({ value: c.id, label: c.fullName }))}
            />
          </div>
          <Select
            label="Related deal"
            value={dealId}
            onChange={(e) => setDealId(e.target.value)}
            placeholder="None"
            options={deals.map((d) => ({ value: d.id, label: d.title }))}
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
      <TasksInner />
    </CrmModuleGuard>
  );
}
