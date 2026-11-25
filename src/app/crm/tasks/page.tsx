'use client';

import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { BellRing, CheckCircle2, CheckSquare, Circle, Plus, Trash2 } from 'lucide-react';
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
import { LoadingScreen } from '@/components/feedback/loading-screen';
import { useToast } from '@/components/feedback/toast';
import { useAuth } from '@/lib/hooks/use-auth';
import { useWorkspace } from '@/lib/hooks/use-workspace';
import { usePermissions } from '@/lib/hooks/use-permissions';
import { ROUTES } from '@/lib/constants/routes';
import type { CrmContact, CrmDeal, CrmTask, CrmTaskPriority } from '@/lib/types/crm';
import type { WorkspaceMember } from '@/lib/types/member';
import {
  createTask,
  deleteTask,
  getWorkspaceTasks,
  toggleTaskComplete,
} from '@/lib/services/crm-tasks-service';
import { getWorkspaceContacts } from '@/lib/services/crm-contacts-service';
import { getWorkspaceDeals } from '@/lib/services/crm-deals-service';
import { getWorkspaceMembers } from '@/lib/services/member-service';
import { createNotification } from '@/lib/services/notification-service';
import { validateTaskInput } from '@/lib/utils/crm-validation';

function TasksInner() {
  const { user } = useAuth();
  const { currentWorkspace, currentOrganization } = useWorkspace();
  const { can, isAdminOrAbove } = usePermissions();
  const { addToast } = useToast();

  const [tasks, setTasks] = useState<CrmTask[]>([]);
  const [contacts, setContacts] = useState<CrmContact[]>([]);
  const [deals, setDeals] = useState<CrmDeal[]>([]);
  const [members, setMembers] = useState<WorkspaceMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<'open' | 'completed' | 'all'>('open');

  const [createOpen, setCreateOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [priority, setPriority] = useState<CrmTaskPriority>('medium');
  const [dueDate, setDueDate] = useState('');
  const [assignedTo, setAssignedTo] = useState('');
  const [contactId, setContactId] = useState('');
  const [dealId, setDealId] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!currentWorkspace?.id) return;
    let mounted = true;
    const wsId = currentWorkspace.id;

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
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });

    return () => {
      mounted = false;
    };
  }, [currentWorkspace?.id]);

  const visibleTasks = useMemo(() => {
    if (filter === 'open') return tasks.filter((t) => !t.completed);
    if (filter === 'completed') return tasks.filter((t) => t.completed);
    return tasks;
  }, [tasks, filter]);

  async function handleCreate(e: FormEvent) {
    e.preventDefault();
    if (!user || !currentWorkspace || !currentOrganization) return;

    const check = validateTaskInput({ title, dueDate });
    if (!check.valid) {
      addToast('error', check.error ?? 'Invalid task details.');
      return;
    }

    setSaving(true);
    try {
      const created = await createTask({
        organizationId: currentOrganization.id,
        workspaceId: currentWorkspace.id,
        createdBy: user.uid,
        title,
        description,
        priority,
        dueDate,
        assignedTo: assignedTo || user.uid,
        contactId: contactId || null,
        dealId: dealId || null,
      });

      // Notify assignee using Craftline's existing in-app notification collection (admin/owner permitted)
      const targetUserId = assignedTo || user.uid;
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

      setTasks((prev) => [...prev, created]);
      setCreateOpen(false);
      setTitle('');
      setDescription('');
      setDueDate('');
      addToast('success', 'Follow-up task created.');
    } catch (err) {
      addToast('error', err instanceof Error ? err.message : 'Unable to create task.');
    } finally {
      setSaving(false);
    }
  }

  async function handleToggle(task: CrmTask) {
    if (!can('records:update')) return;
    const next = !task.completed;
    try {
      await toggleTaskComplete(task.id, next);
      setTasks((prev) =>
        prev.map((t) => (t.id === task.id ? { ...t, completed: next } : t))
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

  async function handleDelete(taskId: string) {
    try {
      await deleteTask(taskId);
      setTasks((prev) => prev.filter((t) => t.id !== taskId));
      addToast('info', 'Task deleted.');
    } catch (err) {
      addToast('error', err instanceof Error ? err.message : 'Unable to delete task.');
    }
  }

  if (loading) {
    return <LoadingScreen message="Loading tasks…" />;
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-cl-text-primary">
            Tasks & Follow-ups
          </h1>
          <p className="text-sm text-cl-text-secondary mt-1">
            Schedule follow-ups linked to contacts and deals.
          </p>
        </div>
        {can('records:create') && (
          <Button size="sm" icon={<Plus className="h-4 w-4" />} onClick={() => setCreateOpen(true)}>
            New task
          </Button>
        )}
      </div>

      <CrmSubnav />

      <div
        role="group"
        aria-label="Filter tasks"
        className="inline-flex items-center gap-1 p-1 rounded-[var(--cl-radius-md)] bg-cl-bg/80 border border-cl-border self-start"
      >
        {(['open', 'completed', 'all'] as const).map((tab) => {
          const active = filter === tab;
          return (
            <button
              key={tab}
              type="button"
              onClick={() => setFilter(tab)}
              aria-pressed={active}
              className={`h-7 px-3 rounded-[var(--cl-radius-sm)] text-xs font-medium capitalize transition-all cursor-pointer ${
                active
                  ? 'bg-cl-surface text-cl-text-primary shadow-cl-sm border border-cl-border/80'
                  : 'text-cl-text-secondary hover:text-cl-text-primary'
              }`}
            >
              {tab}
            </button>
          );
        })}
      </div>

      <Card padding="none">
        <CardContent className="pt-0">
          {visibleTasks.length === 0 ? (
            <EmptyState
              icon={CheckSquare}
              title="No tasks in this view"
              description="Create follow-up tasks to stay on top of contacts and active deals."
              actionLabel={can('records:create') ? 'Create task' : undefined}
              onAction={can('records:create') ? () => setCreateOpen(true) : undefined}
            />
          ) : (
            <ul className="divide-y divide-cl-border">
              {visibleTasks.map((task) => (
                <li
                  key={task.id}
                  className="px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-cl-primary-10/20 transition-colors"
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <button
                      type="button"
                      onClick={() => handleToggle(task)}
                      className="mt-0.5 text-cl-primary-deep cursor-pointer"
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
                        <p className="text-xs text-cl-text-secondary mt-0.5">{task.description}</p>
                      )}
                      <div className="flex flex-wrap items-center gap-2 mt-1 text-xs text-cl-text-secondary">
                        <span>Due: {task.dueDate}</span>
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
                    {can('records:delete') && (
                      <Button
                        variant="ghost"
                        size="sm"
                        aria-label={`Delete ${task.title}`}
                        onClick={() => handleDelete(task.id)}
                      >
                        <Trash2 className="h-4 w-4 text-cl-error" />
                      </Button>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      <Dialog open={createOpen} onClose={() => setCreateOpen(false)} title="New follow-up task" maxWidth="lg">
        <form onSubmit={handleCreate} className="flex flex-col gap-3">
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
              placeholder="Assign to me"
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
            <Button variant="outline" onClick={() => setCreateOpen(false)} disabled={saving}>
              Cancel
            </Button>
            <Button type="submit" loading={saving}>
              Create task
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
